import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Loader2, SlidersHorizontal } from 'lucide-react';
import type { DifficultyLevel, ModelTestDetail, QuestionBankStats, SubjectId } from '../types';
import {
  buildShareUrl,
  difficultyLabelBn,
  pushLocalHistory,
  toBnDigits,
} from '../utils/bengali';
import { ShareActions } from './ShareActions';

interface TestGeneratorProps {
  stats: QuestionBankStats | null;
  initialSubject?: SubjectId | null;
  onNavigate: (path: string) => void;
}

const QUESTION_COUNTS = [20, 30, 50, 70, 100] as const;
const DURATIONS = [15, 20, 30, 45, 60] as const;
const DIFFICULTIES: Array<{ value: DifficultyLevel | 'mixed'; label: string }> = [
  { value: 'mixed', label: 'মিশ্র (সকল মান)' },
  { value: 'easy', label: 'সহজ' },
  { value: 'medium', label: 'মধ্যম' },
  { value: 'hard', label: 'কঠিন' },
];

const DEFAULT_SUBJECTS: Array<{ id: SubjectId; labelBn: string; weight: number }> = [
  { id: 'bangla', labelBn: 'বাংলা', weight: 15 },
  { id: 'english', labelBn: 'English', weight: 15 },
  { id: 'math', labelBn: 'গণিত (Mathematics)', weight: 15 },
  { id: 'gk', labelBn: 'সাধারণ জ্ঞান', weight: 10 },
  { id: 'liberation', labelBn: 'বাংলাদেশ ও মুক্তিযুদ্ধ', weight: 5 },
  { id: 'ict', labelBn: 'তথ্য ও যোগাযোগ প্রযুক্তি (ICT)', weight: 5 },
  { id: 'ansar', labelBn: 'আনসার ও ভিডিপি', weight: 5 },
];

export const TestGenerator: React.FC<TestGeneratorProps> = ({
  stats,
  initialSubject,
  onNavigate,
}) => {
  const [title, setTitle] = useState('');
  const [createdBy, setCreatedBy] = useState('');
  const [questionCount, setQuestionCount] = useState<number>(initialSubject ? 20 : 70);
  const [duration, setDuration] = useState<number>(initialSubject ? 20 : 60);
  const [difficulty, setDifficulty] = useState<DifficultyLevel | 'mixed'>('mixed');
  const [subjectMode, setSubjectMode] = useState<'all' | 'selected'>(
    initialSubject ? 'selected' : 'all'
  );
  const [selectedSubjects, setSelectedSubjects] = useState<SubjectId[]>(
    initialSubject ? [initialSubject] : DEFAULT_SUBJECTS.map((s) => s.id)
  );
  const [negativeMarking, setNegativeMarking] = useState<number>(0);
  const [isPublic, setIsPublic] = useState<boolean>(true);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdTest, setCreatedTest] = useState<ModelTestDetail | null>(null);

  const subjectsList = stats?.subjects?.length
    ? stats.subjects.map((s) => ({
        id: s.id,
        labelBn: s.labelBn,
        weight: s.defaultWeight70,
        available: s.availableCount,
      }))
    : DEFAULT_SUBJECTS.map((s) => ({ ...s, available: 25 }));

  const activeSubjects: SubjectId[] =
    subjectMode === 'all'
      ? subjectsList.map((s) => s.id)
      : selectedSubjects.length > 0
      ? selectedSubjects
      : ['bangla'];

  const distributionPreview = useMemo(() => {
    const active = subjectsList.filter((s) => activeSubjects.includes(s.id));
    const totalWeight = active.reduce((acc, s) => acc + s.weight, 0) || 1;
    const rows = active.map((s) => {
      const exact = (s.weight / totalWeight) * questionCount;
      const base = Math.floor(exact);
      return { ...s, count: base, rem: exact - base };
    });
    let rem = questionCount - rows.reduce((a, r) => a + r.count, 0);
    const sorted = [...rows].sort((a, b) => b.rem - a.rem);
    let idx = 0;
    while (rem > 0 && sorted.length > 0) {
      const target = rows.find((r) => r.id === sorted[idx % sorted.length].id);
      if (target) target.count += 1;
      rem -= 1;
      idx += 1;
    }
    return rows;
  }, [activeSubjects, questionCount, subjectsList]);

  const toggleSubject = (id: SubjectId) => {
    setSelectedSubjects((prev) => {
      if (prev.includes(id)) {
        if (prev.length === 1) return prev; // keep at least 1
        return prev.filter((s) => s !== id);
      }
      return [...prev, id];
    });
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch('/api/tests/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim() || undefined,
          createdBy: createdBy.trim() || undefined,
          questionCount,
          duration,
          difficulty,
          subjects: activeSubjects,
          negativeMarking,
          isPublic,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'মডেল টেস্ট তৈরি করা যায়নি');
      }

      setCreatedTest(data as ModelTestDetail);
      pushLocalHistory({
        type: 'created',
        testId: data.testId,
        title: data.title,
        questionCount: data.questionCount,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'মডেল টেস্ট তৈরি করতে সমস্যা হয়েছে।');
    } finally {
      setSubmitting(false);
    }
  };

  if (createdTest) {
    const shareUrl = buildShareUrl(`/test/${createdTest.testId}`);
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-7 h-7 text-[#16834A] shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-mono-num text-slate-500">
                টেস্ট আইডি: {createdTest.testId}
              </div>
              <h1 className="font-display text-2xl font-bold text-[#102C54] mt-1">
                মডেল টেস্ট সফলভাবে তৈরি হয়েছে
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                নিচের স্থায়ী লিংকটি যে কারো সাথে শেয়ার করুন। যে কেউ শুধু নিজের নাম লিখেই এই পরীক্ষায় অংশ নিতে পারবেন।
              </p>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
            <div className="font-display text-lg font-bold text-slate-900">
              {createdTest.title}
            </div>
            <div className="text-sm text-slate-600">
              মোট প্রশ্ন: <span className="font-mono-num font-semibold">{toBnDigits(createdTest.questionCount)}</span>টি ·
              সময়: <span className="font-mono-num font-semibold">{toBnDigits(createdTest.duration)}</span> মিনিট ·
              মান: <span className="font-semibold">{difficultyLabelBn(createdTest.difficulty)}</span> ·
              নেগেটিভ মার্কিং: <span className="font-mono-num font-semibold">{toBnDigits(createdTest.negativeMarking)}</span>
            </div>
            <div className="pt-2 border-t border-slate-200">
              <div className="text-xs font-medium text-slate-500 mb-1.5">শেয়ারযোগ্য স্থায়ী লিংক</div>
              <div className="bg-white border border-slate-200 rounded-lg px-3 py-2.5 text-xs sm:text-sm font-mono-num text-slate-800 break-all select-all">
                {shareUrl}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-600">টেস্টটি শেয়ার করুন</div>
            <ShareActions
              url={shareUrl}
              shareText={`আনসার ও ভিডিপি উপজেলা প্রশিক্ষক প্রস্তুতি — "${createdTest.title}" (${toBnDigits(createdTest.questionCount)} প্রশ্ন, ${toBnDigits(createdTest.duration)} মিনিট) মডেল টেস্টে অংশ নিন:`}
              copyLabel="টেস্টের লিংক কপি করুন"
            />
          </div>

          <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate(`/test/${createdTest.testId}`)}
              className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[48px] rounded-xl bg-[#16834A] text-white text-base font-semibold hover:bg-[#126B3C] transition-colors cursor-pointer"
            >
              <span>এখনই পরীক্ষায় অংশগ্রহণ করুন</span>
              <ArrowRight className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setCreatedTest(null)}
              className="inline-flex items-center justify-center px-5 py-3.5 min-h-[48px] rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 transition-colors cursor-pointer"
            >
              আরেকটি টেস্ট তৈরি করুন
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#102C54] cursor-pointer min-h-[40px]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>হোমপেজে ফিরুন</span>
        </button>
      </div>

      <div className="space-y-1">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#102C54]">
          নতুন মডেল টেস্ট তৈরি করুন
        </h1>
        <p className="text-sm text-slate-600">
          আপনার পছন্দমতো প্রশ্ন সংখ্যা, সময়, কঠিন্য ও বিষয় নির্বাচন করুন। তৈরি হওয়ার পর একটি অনন্য শেয়ারযোগ্য লিংক পাবেন।
        </p>
      </div>

      <form onSubmit={handleGenerate} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-5 sm:p-7 space-y-6">
          {/* Question Count */}
          <div className="space-y-2.5">
            <label className="block text-sm font-semibold text-slate-800">
              মোট প্রশ্ন সংখ্যা
            </label>
            <div className="grid grid-cols-5 gap-2">
              {QUESTION_COUNTS.map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => setQuestionCount(cnt)}
                  className={`py-2.5 min-h-[44px] rounded-xl text-sm font-mono-num font-semibold border transition-colors cursor-pointer ${
                    questionCount === cnt
                      ? 'bg-[#102C54] text-white border-[#102C54]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {toBnDigits(cnt)}
                </button>
              ))}
            </div>
          </div>

          {/* Duration */}
          <div className="space-y-2.5">
            <label className="block text-sm font-semibold text-slate-800">
              পরীক্ষার সময় (মিনিট)
            </label>
            <div className="grid grid-cols-5 gap-2">
              {DURATIONS.map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => setDuration(mins)}
                  className={`py-2.5 min-h-[44px] rounded-xl text-sm font-mono-num font-semibold border transition-colors cursor-pointer ${
                    duration === mins
                      ? 'bg-[#102C54] text-white border-[#102C54]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {toBnDigits(mins)} মি.
                </button>
              ))}
            </div>
          </div>

          {/* Difficulty */}
          <div className="space-y-2.5">
            <label className="block text-sm font-semibold text-slate-800">
              প্রশ্নের মান (Difficulty)
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {DIFFICULTIES.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setDifficulty(item.value)}
                  className={`py-2.5 px-3 min-h-[44px] rounded-xl text-sm font-medium border transition-colors cursor-pointer ${
                    difficulty === item.value
                      ? 'bg-[#102C54] text-white border-[#102C54]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Subject Mode */}
          <div className="space-y-3">
            <label className="block text-sm font-semibold text-slate-800">
              বিষয় নির্বাচন
            </label>
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setSubjectMode('all')}
                className={`py-2.5 min-h-[44px] rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  subjectMode === 'all'
                    ? 'bg-white text-[#102C54] font-semibold shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                সকল বিষয় (৭টি)
              </button>
              <button
                type="button"
                onClick={() => setSubjectMode('selected')}
                className={`py-2.5 min-h-[44px] rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  subjectMode === 'selected'
                    ? 'bg-white text-[#102C54] font-semibold shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                নির্বাচিত বিষয়সমূহ
              </button>
            </div>

            {subjectMode === 'selected' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                {subjectsList.map((s) => {
                  const checked = selectedSubjects.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => toggleSubject(s.id)}
                      className={`flex items-center justify-between px-4 py-3 min-h-[46px] rounded-xl border text-left text-sm transition-colors cursor-pointer ${
                        checked
                          ? 'bg-emerald-50/70 border-[#16834A] text-[#102C54] font-semibold'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span>{s.labelBn}</span>
                      <span className="text-xs font-mono-num text-slate-500">
                        {checked ? '✓ নির্বাচিত' : `${toBnDigits(s.available)} প্রশ্ন`}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Negative Marking & Optional Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div className="space-y-2">
              <label className="block text-sm font-semibold text-slate-800">
                নেগেটিভ মার্কিং (প্রতি ভুল উত্তরে)
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { val: 0, label: 'নেই (০)' },
                  { val: 0.25, label: '০.২৫' },
                  { val: 0.5, label: '০.৫০' },
                ].map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => setNegativeMarking(opt.val)}
                    className={`py-2 min-h-[42px] rounded-xl text-xs sm:text-sm font-medium border transition-colors cursor-pointer ${
                      negativeMarking === opt.val
                        ? 'bg-[#102C54] text-white border-[#102C54]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="custom-title" className="block text-sm font-semibold text-slate-800">
                টেস্টের শিরোনাম (ঐচ্ছিক)
              </label>
              <input
                id="custom-title"
                type="text"
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="যেমন: সাপ্তাহিক প্রস্তুতি মডেল টেস্ট"
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#102C54]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div className="space-y-1.5">
              <label htmlFor="creator-name" className="block text-xs font-medium text-slate-600">
                প্রস্তুতকারকের নাম (ঐচ্ছিক)
              </label>
              <input
                id="creator-name"
                type="text"
                maxLength={60}
                value={createdBy}
                onChange={(e) => setCreatedBy(e.target.value)}
                placeholder="আপনার নাম (ঐচ্ছিক)"
                className="w-full px-3.5 py-2 min-h-[42px] rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#102C54]"
              />
            </div>

            <label className="flex items-center gap-2.5 pt-4 sm:pt-5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isPublic}
                onChange={(e) => setIsPublic(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-[#16834A] focus:ring-[#16834A]"
              />
              <span className="text-sm text-slate-700">
                হোমপেজের সাম্প্রতিক পাবলিক তালিকায় প্রদর্শন করুন
              </span>
            </label>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[50px] rounded-xl bg-[#16834A] text-white text-base font-semibold hover:bg-[#126B3C] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {submitting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>প্রশ্নপত্র ও শেয়ারযোগ্য লিংক প্রস্তুত হচ্ছে...</span>
              </>
            ) : (
              <span>মডেল টেস্ট তৈরি করুন ও লিংক পান</span>
            )}
          </button>
        </div>

        {/* Live Distribution Summary Sidebar */}
        <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 text-[#102C54]">
            <SlidersHorizontal className="w-4 h-4" />
            <h2 className="font-display text-base font-bold">প্রশ্ন বণ্টন সারসংক্ষেপ</h2>
          </div>

          <p className="text-xs text-slate-500 leading-relaxed">
            আপনার নির্বাচিত মোট প্রশ্ন অনুযায়ী নিচের আনুপাতিক হারে প্রশ্ন নির্বাচন করা হবে (এটি অনুশীলনের জন্য প্রস্তাবিত বণ্টন)।
          </p>

          <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
            {distributionPreview.map((row) => (
              <div key={row.id} className="py-2.5 flex items-center justify-between text-sm">
                <span className="text-slate-700">{row.labelBn}</span>
                <span className="font-mono-num font-semibold text-[#102C54]">
                  {toBnDigits(row.count)}টি
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-1.5 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-600">মোট প্রশ্ন</span>
              <span className="font-mono-num font-bold text-[#102C54]">
                {toBnDigits(questionCount)}টি
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">সময়সীমা</span>
              <span className="font-mono-num font-semibold text-slate-800">
                {toBnDigits(duration)} মিনিট
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">প্রশ্নের মান</span>
              <span className="font-semibold text-slate-800">
                {difficultyLabelBn(difficulty)}
              </span>
            </div>
          </div>
        </aside>
      </form>
    </main>
  );
};
