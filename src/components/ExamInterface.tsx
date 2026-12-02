import React, { useCallback, useEffect, useRef, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Grid,
  Loader2,
  Send,
  X,
} from 'lucide-react';
import { db } from '../firebase';
import type { ModelTestDetail, TestAttemptResult } from '../types';
import {
  buildShareUrl,
  difficultyLabelBn,
  formatCountdownBn,
  getOptionMarker,
  pushLocalHistory,
  toBnDigits,
} from '../utils/bengali';
import { ShareActions } from './ShareActions';

interface ExamInterfaceProps {
  testId: string;
  onNavigate: (path: string) => void;
  onExamSubmitted: (result: TestAttemptResult) => void;
}

type ExamStage = 'enter-name' | 'overview' | 'running';

export const ExamInterface: React.FC<ExamInterfaceProps> = ({
  testId,
  onNavigate,
  onExamSubmitted,
}) => {
  const [test, setTest] = useState<ModelTestDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [stage, setStage] = useState<ExamStage>('enter-name');
  const [candidateName, setCandidateName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [showNavDrawer, setShowNavDrawer] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const startedAtMsRef = useRef<number | null>(null);
  const hasAutoSubmittedRef = useRef(false);

  useEffect(() => {
    let active = true;
    const loadTest = async () => {
      try {
        setLoading(true);
        setLoadError(null);
        let loaded: ModelTestDetail | null = null;

        try {
          const res = await fetch(`/api/tests/${encodeURIComponent(testId)}`);
          if (res.ok && (res.headers.get('content-type') || '').includes('application/json')) {
            loaded = (await res.json()) as ModelTestDetail;
          } else if (res.status === 404) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData.error || 'মডেল টেস্টটি পাওয়া যায়নি।');
          }
        } catch (apiErr) {
          if (apiErr instanceof Error && apiErr.message.includes('পাওয়া যায়নি')) {
            throw apiErr;
          }
        }

        if (!loaded) {
          const snap = await getDoc(doc(db, 'tests', testId));
          if (!snap.exists()) {
            throw new Error('এই লিংকের মডেল টেস্টটি খুঁজে পাওয়া যায়নি।');
          }
          const d = snap.data();
          loaded = {
            testId: String(d.testId ?? snap.id),
            title: String(d.title ?? ''),
            questions: Array.isArray(d.questions) ? d.questions : [],
            questionCount: Number(d.questionCount ?? 0),
            duration: Number(d.duration ?? 60),
            totalMarks: Number(d.totalMarks ?? 0),
            negativeMarking: Number(d.negativeMarking ?? 0),
            difficulty: d.difficulty ?? 'mixed',
            subjects: Array.isArray(d.subjects) ? d.subjects : [],
            status: String(d.status ?? 'active'),
            createdAt: null,
          };
        }

        if (active && loaded) {
          setTest(loaded);
          setSecondsLeft(Number(loaded.duration ?? 60) * 60);
          setAnswers({});
          setCurrentIndex(0);
          setStage('enter-name');
          hasAutoSubmittedRef.current = false;
        }
      } catch (err) {
        if (active) {
          setLoadError(err instanceof Error ? err.message : 'মডেল টেস্ট লোড করতে সমস্যা হয়েছে।');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadTest();
    return () => {
      active = false;
    };
  }, [testId]);

  const performSubmit = useCallback(async () => {
    if (!test || submitting) return;
    setSubmitting(true);
    setSubmitError(null);

    const totalSec = test.duration * 60;
    const elapsedSec = startedAtMsRef.current
      ? Math.min(totalSec, Math.max(1, Math.round((Date.now() - startedAtMsRef.current) / 1000)))
      : Math.max(1, totalSec - secondsLeft);

    try {
      const res = await fetch(`/api/tests/${encodeURIComponent(test.testId)}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          candidateName: candidateName.trim(),
          answers,
          timeTaken: elapsedSec,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'উত্তরপত্র জমা দিতে সমস্যা হয়েছে।');
      }

      const result = data as TestAttemptResult;
      pushLocalHistory({
        type: 'attempt',
        testId: result.testId,
        attemptId: result.attemptId,
        title: result.testTitle,
        candidateName: result.candidateName,
        score: result.score,
        totalMarks: result.totalMarks,
        percentage: result.percentage,
        questionCount: result.totalQuestions,
        timestamp: result.submittedAt || new Date().toISOString(),
      });
      onExamSubmitted(result);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'উত্তরপত্র জমা দেওয়া যায়নি।');
      setSubmitting(false);
      setShowSubmitModal(false);
    }
  }, [answers, candidateName, onExamSubmitted, secondsLeft, submitting, test]);

  useEffect(() => {
    if (stage !== 'running' || !test) return;

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          if (!hasAutoSubmittedRef.current) {
            hasAutoSubmittedRef.current = true;
            void performSubmit();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [performSubmit, stage, test]);

  const handleNameSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!candidateName.trim()) {
      setNameError('অনুগ্রহ করে আপনার নাম লিখুন।');
      return;
    }
    setNameError(null);
    setStage('overview');
  };

  const handleStartExam = () => {
    if (!test) return;
    startedAtMsRef.current = Date.now();
    setSecondsLeft(test.duration * 60);
    setStage('running');
  };

  const handleSelectOption = (questionId: string, optionIndex: number) => {
    setAnswers((prev) => {
      if (prev[questionId] === optionIndex) {
        const copy = { ...prev };
        delete copy[questionId];
        return copy;
      }
      return { ...prev, [questionId]: optionIndex };
    });
  };

  if (loading) {
    return (
      <main className="max-w-2xl mx-auto px-4 py-16 text-center space-y-3">
        <Loader2 className="w-8 h-8 animate-spin text-[#102C54] mx-auto" />
        <p className="text-sm text-slate-600">মডেল টেস্ট লোড হচ্ছে...</p>
      </main>
    );
  }

  if (loadError || !test) {
    return (
      <main className="max-w-xl mx-auto px-4 py-14">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 text-center space-y-4">
          <AlertTriangle className="w-10 h-10 text-amber-600 mx-auto" />
          <h1 className="font-display text-xl font-bold text-[#102C54]">
            মডেল টেস্টটি পাওয়া যায়নি
          </h1>
          <p className="text-sm text-slate-600">
            {loadError || 'লিংকটি সঠিক কি না তা যাচাই করুন অথবা একটি নতুন মডেল টেস্ট তৈরি করুন।'}
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="w-full sm:w-auto px-5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              হোমপেজে ফিরুন
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/create')}
              className="w-full sm:w-auto px-5 py-2.5 min-h-[44px] rounded-xl bg-[#16834A] text-white text-sm font-semibold hover:bg-[#126B3C] cursor-pointer"
            >
              নতুন মডেল টেস্ট তৈরি করুন
            </button>
          </div>
        </div>
      </main>
    );
  }

  const shareUrl = buildShareUrl(`/test/${test.testId}`);

  // Stage 1: Simple Name Entry Page
  if (stage === 'enter-name') {
    return (
      <main className="max-w-xl mx-auto px-4 sm:px-6 py-8 sm:py-14">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="space-y-1.5">
            <div className="text-xs font-mono-num text-slate-500">টেস্ট আইডি: {test.testId}</div>
            <h1 className="font-display text-2xl font-bold text-[#102C54]">
              মডেল টেস্টে অংশগ্রহণ করুন
            </h1>
            <p className="text-sm text-slate-600">
              {test.title} · {toBnDigits(test.questionCount)} প্রশ্ন · {toBnDigits(test.duration)} মিনিট
            </p>
          </div>

          <form onSubmit={handleNameSubmit} className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="candidate-name" className="block text-sm font-semibold text-slate-800">
                আপনার নাম
              </label>
              <input
                id="candidate-name"
                type="text"
                required
                maxLength={80}
                value={candidateName}
                onChange={(e) => {
                  setCandidateName(e.target.value);
                  if (nameError) setNameError(null);
                }}
                placeholder="আপনার পূর্ণ নাম লিখুন"
                autoFocus
                className="w-full px-4 py-3 min-h-[48px] rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-[#102C54]"
              />
              {nameError && <p className="text-xs text-red-600">{nameError}</p>}
              <p className="text-xs text-slate-500">
                কোনো ইমেইল, মোবাইল নম্বর বা পাসওয়ার্ড প্রয়োজন নেই।
              </p>
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[48px] rounded-xl bg-[#16834A] text-white text-base font-semibold hover:bg-[#126B3C] transition-colors cursor-pointer"
            >
              <span>পরীক্ষা শুরু করুন</span>
              <ArrowRight className="w-5 h-5" />
            </button>
          </form>

          <div className="pt-4 border-t border-slate-100 space-y-2">
            <div className="text-xs font-medium text-slate-500">এই টেস্টের লিংক শেয়ার করুন</div>
            <ShareActions
              url={shareUrl}
              shareText={`আনসার ও ভিডিপি উপজেলা প্রশিক্ষক প্রস্তুতি — "${test.title}" মডেল টেস্টে অংশ নিন:`}
              copyLabel="লিংক কপি করুন"
            />
          </div>
        </div>
      </main>
    );
  }

  // Stage 2: Pre-exam Overview Screen
  if (stage === 'overview') {
    return (
      <main className="max-w-2xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="space-y-1">
            <div className="text-xs font-mono-num text-slate-500">টেস্ট আইডি: {test.testId}</div>
            <h1 className="font-display text-2xl font-bold text-[#102C54]">{test.title}</h1>
            <p className="text-sm text-slate-600">
              পরীক্ষা শুরু করার আগে নিচের তথ্যসমূহ দেখে নিন।
            </p>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl divide-y divide-slate-200 text-sm">
            <div className="px-4 py-3 flex justify-between items-center">
              <span className="text-slate-600">পরীক্ষার্থীর নাম</span>
              <span className="font-bold text-[#102C54]">{candidateName.trim()}</span>
            </div>
            <div className="px-4 py-3 flex justify-between items-center">
              <span className="text-slate-600">মোট প্রশ্ন</span>
              <span className="font-mono-num font-bold text-slate-900">
                {toBnDigits(test.questionCount)}টি
              </span>
            </div>
            <div className="px-4 py-3 flex justify-between items-center">
              <span className="text-slate-600">মোট নম্বর</span>
              <span className="font-mono-num font-bold text-slate-900">
                {toBnDigits(test.totalMarks)}
              </span>
            </div>
            <div className="px-4 py-3 flex justify-between items-center">
              <span className="text-slate-600">পরীক্ষার সময়</span>
              <span className="font-mono-num font-bold text-slate-900">
                {toBnDigits(test.duration)} মিনিট
              </span>
            </div>
            <div className="px-4 py-3 flex justify-between items-center">
              <span className="text-slate-600">প্রশ্নের মান ও নেগেটিভ মার্কিং</span>
              <span className="font-medium text-slate-900">
                {difficultyLabelBn(test.difficulty)} · নেগেটিভ:{' '}
                {test.negativeMarking > 0 ? toBnDigits(test.negativeMarking) : 'নেই (০)'}
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={() => setStage('enter-name')}
              className="px-5 py-3 min-h-[48px] rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 cursor-pointer"
            >
              নাম পরিবর্তন করুন
            </button>
            <button
              type="button"
              onClick={handleStartExam}
              className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[48px] rounded-xl bg-[#16834A] text-white text-base font-semibold hover:bg-[#126B3C] transition-colors cursor-pointer"
            >
              <span>পরীক্ষা শুরু করুন</span>
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      </main>
    );
  }

  // Stage 3: Active Examination Interface
  const questions = test.questions;
  const currentQ = questions[currentIndex];
  const answeredCount = Object.keys(answers).length;
  const unansweredCount = questions.length - answeredCount;
  const isCriticalTime = secondsLeft <= 60;
  const isWarningTime = secondsLeft > 60 && secondsLeft <= 300;

  return (
    <div className="min-h-screen bg-[#F4F6F9] pb-24 lg:pb-12">
      {/* Compact Sticky Exam Status Bar */}
      <div className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="font-display text-sm sm:text-base font-bold text-[#102C54] truncate">
              {test.title}
            </div>
            <div className="text-xs text-slate-500 truncate">
              {candidateName.trim()} · উত্তর: {toBnDigits(answeredCount)}/{toBnDigits(questions.length)}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-mono-num text-sm sm:text-base font-bold border ${
                isCriticalTime
                  ? 'bg-red-50 text-red-700 border-red-200'
                  : isWarningTime
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : 'bg-slate-50 text-[#102C54] border-slate-200'
              }`}
            >
              <Clock className="w-4 h-4 shrink-0" />
              <span>{formatCountdownBn(secondsLeft)}</span>
            </div>

            <button
              type="button"
              onClick={() => setShowSubmitModal(true)}
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg bg-[#16834A] text-white text-sm font-semibold hover:bg-[#126B3C] cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>জমা দিন</span>
            </button>
          </div>
        </div>
      </div>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-8">
        {submitError && (
          <div className="mb-4 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
            {submitError}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Active Question Stage */}
          <div className="lg:col-span-8 space-y-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-7 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div className="font-mono-num text-sm font-bold text-[#102C54]">
                  প্রশ্ন {toBnDigits(currentIndex + 1)} / {toBnDigits(questions.length)}
                </div>
                <div className="text-xs text-slate-500">
                  {currentQ.subjectLabel} · {currentQ.topic}
                </div>
              </div>

              <h2 className="text-lg sm:text-xl font-semibold text-slate-900 leading-relaxed">
                {currentQ.question}
              </h2>

              <div className="space-y-3">
                {currentQ.options.map((optText, optIdx) => {
                  const isSelected = answers[currentQ.id] === optIdx;
                  const marker = getOptionMarker(optIdx, currentQ.subject);
                  return (
                    <button
                      key={`${currentQ.id}-${optIdx}`}
                      type="button"
                      onClick={() => handleSelectOption(currentQ.id, optIdx)}
                      className={`w-full flex items-center gap-3.5 p-4 min-h-[54px] rounded-xl border text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-emerald-50 border-[#16834A] text-slate-900'
                          : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50 hover:border-slate-300'
                      }`}
                    >
                      <span
                        className={`w-8 h-8 rounded-lg flex items-center justify-center text-sm font-bold shrink-0 border ${
                          isSelected
                            ? 'bg-[#16834A] text-white border-[#16834A]'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        {marker}
                      </span>
                      <span className="flex-1 text-sm sm:text-base leading-snug">{optText}</span>
                      {isSelected && <Check className="w-5 h-5 text-[#16834A] shrink-0" />}
                    </button>
                  );
                })}
              </div>

              {/* Desktop Navigation Controls */}
              <div className="hidden sm:flex items-center justify-between gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  disabled={currentIndex === 0}
                  onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>পূর্ববর্তী প্রশ্ন</span>
                </button>

                <div className="flex items-center gap-2.5">
                  {currentIndex < questions.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#102C54] text-white text-sm font-semibold hover:bg-[#0B2040] cursor-pointer"
                    >
                      <span>পরবর্তী প্রশ্ন</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowSubmitModal(true)}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#16834A] text-white text-sm font-semibold hover:bg-[#126B3C] cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                      <span>পরীক্ষা জমা দিন</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Desktop Question Navigation Grid */}
          <aside className="hidden lg:block lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 space-y-4 sticky top-20">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#102C54]">প্রশ্ন নেভিগেশন</h3>
              <span className="text-xs font-mono-num text-slate-500">
                {toBnDigits(answeredCount)}/{toBnDigits(questions.length)}
              </span>
            </div>

            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-[#16834A]" /> উত্তরিত ({toBnDigits(answeredCount)})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-slate-100 border border-slate-300" /> বাকি ({toBnDigits(unansweredCount)})
              </span>
            </div>

            <div className="grid grid-cols-7 gap-1.5 max-h-[380px] overflow-y-auto pr-1">
              {questions.map((q, idx) => {
                const isAnswered = answers[q.id] !== undefined;
                const isCurrent = idx === currentIndex;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentIndex(idx)}
                    className={`h-9 rounded-lg text-xs font-mono-num font-semibold transition-colors cursor-pointer ${
                      isAnswered
                        ? 'bg-[#16834A] text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    } ${isCurrent ? 'ring-2 ring-[#102C54] ring-offset-1' : ''}`}
                  >
                    {toBnDigits(idx + 1)}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setShowSubmitModal(true)}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[44px] rounded-xl bg-[#102C54] text-white text-sm font-semibold hover:bg-[#0B2040] cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>পরীক্ষা চূড়ান্ত জমা দিন</span>
            </button>
          </aside>
        </div>
      </main>

      {/* Mobile Bottom Thumb-Zone Navigation Bar */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 px-3 py-2.5">
        <div className="max-w-xl mx-auto flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={currentIndex === 0}
            onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
            className="px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-semibold disabled:opacity-40 cursor-pointer"
          >
            পূর্ববর্তী
          </button>

          <button
            type="button"
            onClick={() => setShowNavDrawer(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[44px] rounded-xl bg-slate-100 text-slate-800 text-xs font-semibold cursor-pointer"
          >
            <Grid className="w-4 h-4" />
            <span>প্রশ্ন তালিকা</span>
          </button>

          {currentIndex < questions.length - 1 ? (
            <button
              type="button"
              onClick={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
              className="px-4 py-2.5 min-h-[44px] rounded-xl bg-[#102C54] text-white text-xs font-semibold cursor-pointer"
            >
              পরবর্তী
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowSubmitModal(true)}
              className="px-4 py-2.5 min-h-[44px] rounded-xl bg-[#16834A] text-white text-xs font-semibold cursor-pointer"
            >
              জমা দিন
            </button>
          )}
        </div>
      </div>

      {/* Mobile Question Grid Bottom Sheet */}
      {showNavDrawer && (
        <div className="lg:hidden fixed inset-0 z-40 bg-black/50 backdrop-blur-sm flex items-end">
          <div className="w-full bg-white rounded-t-3xl p-5 max-h-[80vh] flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-[#102C54]">প্রশ্ন নেভিগেশন</h3>
                <p className="text-xs text-slate-500">
                  উত্তরিত: {toBnDigits(answeredCount)} · বাকি: {toBnDigits(unansweredCount)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNavDrawer(false)}
                className="p-2 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-slate-100 text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-6 gap-2 overflow-y-auto py-1">
              {questions.map((q, idx) => {
                const isAnswered = answers[q.id] !== undefined;
                const isCurrent = idx === currentIndex;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => {
                      setCurrentIndex(idx);
                      setShowNavDrawer(false);
                    }}
                    className={`h-11 rounded-xl text-sm font-mono-num font-semibold ${
                      isAnswered
                        ? 'bg-[#16834A] text-white'
                        : 'bg-slate-100 text-slate-700'
                    } ${isCurrent ? 'ring-2 ring-[#102C54] ring-offset-1' : ''}`}
                  >
                    {toBnDigits(idx + 1)}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                setShowNavDrawer(false);
                setShowSubmitModal(true);
              }}
              className="w-full py-3 min-h-[48px] rounded-xl bg-[#16834A] text-white text-sm font-semibold"
            >
              পরীক্ষা জমা দিন
            </button>
          </div>
        </div>
      )}

      {/* Submission Confirmation Modal */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
            <div className="space-y-2">
              <h3 className="font-display text-xl font-bold text-[#102C54]">
                পরীক্ষা চূড়ান্ত জমা দিন
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                আপনি মোট <strong className="font-mono-num">{toBnDigits(questions.length)}</strong>টি প্রশ্নের মধ্যে{' '}
                <strong className="font-mono-num text-[#16834A]">{toBnDigits(answeredCount)}</strong>টির উত্তর দিয়েছেন এবং{' '}
                <strong className="font-mono-num text-amber-700">{toBnDigits(unansweredCount)}</strong>টি উত্তর দেওয়া বাকি আছে।
              </p>
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setShowSubmitModal(false)}
                className="px-4 py-2.5 min-h-[44px] rounded-xl border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                ফিরে যান
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={performSubmit}
                className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#16834A] text-white text-sm font-semibold hover:bg-[#126B3C] disabled:opacity-60 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>মূল্যায়ন হচ্ছে...</span>
                  </>
                ) : (
                  <span>হ্যাঁ, জমা দিন</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
