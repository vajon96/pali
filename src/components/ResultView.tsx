import React, { useEffect, useMemo, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  PlusCircle,
  Printer,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { db } from '../firebase';
import type { TestAttemptResult } from '../types';
import {
  buildShareUrl,
  formatDurationSpentBn,
  getOptionMarker,
  toBnDigits,
} from '../utils/bengali';
import { ShareActions } from './ShareActions';

interface ResultViewProps {
  attemptId?: string;
  initialResult?: TestAttemptResult | null;
  onNavigate: (path: string) => void;
}

type ReviewFilter = 'all' | 'correct' | 'incorrect' | 'unanswered';

export const ResultView: React.FC<ResultViewProps> = ({
  attemptId,
  initialResult,
  onNavigate,
}) => {
  const [result, setResult] = useState<TestAttemptResult | null>(initialResult ?? null);
  const [loading, setLoading] = useState(!initialResult && Boolean(attemptId));
  const [error, setError] = useState<string | null>(null);
  const [showReview, setShowReview] = useState(false);
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>('all');

  useEffect(() => {
    if (initialResult && (!attemptId || initialResult.attemptId === attemptId)) {
      setResult(initialResult);
      setLoading(false);
      return;
    }
    if (!attemptId) return;

    let active = true;
    const loadAttempt = async () => {
      try {
        setLoading(true);
        setError(null);
        let loaded: TestAttemptResult | null = null;

        try {
          const res = await fetch(`/api/attempts/${encodeURIComponent(attemptId)}`);
          if (res.ok && (res.headers.get('content-type') || '').includes('application/json')) {
            loaded = (await res.json()) as TestAttemptResult;
          } else if (res.status === 404) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData.error || 'ফলাফলটি খুঁজে পাওয়া যায়নি।');
          }
        } catch (apiErr) {
          if (apiErr instanceof Error && apiErr.message.includes('পাওয়া যায়নি')) {
            throw apiErr;
          }
        }

        if (!loaded) {
          const snap = await getDoc(doc(db, 'attempts', attemptId));
          if (!snap.exists()) {
            throw new Error('ফলাফলটি খুঁজে পাওয়া যায়নি।');
          }
          loaded = snap.data() as TestAttemptResult;
        }

        if (active && loaded) {
          setResult(loaded);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'ফলাফল লোড করা যায়নি।');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadAttempt();
    return () => {
      active = false;
    };
  }, [attemptId, initialResult]);

  const subjectSummary = useMemo(() => {
    if (!result) return [];
    const map = new Map<
      string,
      { label: string; total: number; correct: number; incorrect: number; unanswered: number }
    >();
    for (const item of result.gradedDetails) {
      const existing = map.get(item.subject) ?? {
        label: item.subjectLabel,
        total: 0,
        correct: 0,
        incorrect: 0,
        unanswered: 0,
      };
      existing.total += 1;
      if (item.selectedIndex === null) existing.unanswered += 1;
      else if (item.isCorrect) existing.correct += 1;
      else existing.incorrect += 1;
      map.set(item.subject, existing);
    }
    return Array.from(map.values());
  }, [result]);

  const filteredDetails = useMemo(() => {
    if (!result) return [];
    return result.gradedDetails.filter((item) => {
      if (reviewFilter === 'correct') return item.isCorrect;
      if (reviewFilter === 'incorrect') return item.selectedIndex !== null && !item.isCorrect;
      if (reviewFilter === 'unanswered') return item.selectedIndex === null;
      return true;
    });
  }, [result, reviewFilter]);

  if (loading) {
    return (
      <main className="max-w-2xl mx-auto px-4 py-16 text-center space-y-3">
        <Loader2 className="w-8 h-8 animate-spin text-[#102C54] mx-auto" />
        <p className="text-sm text-slate-600">ফলাফল লোড হচ্ছে...</p>
      </main>
    );
  }

  if (error || !result) {
    return (
      <main className="max-w-xl mx-auto px-4 py-14">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 text-center space-y-4">
          <AlertTriangle className="w-10 h-10 text-amber-600 mx-auto" />
          <h1 className="font-display text-xl font-bold text-[#102C54]">
            ফলাফল পাওয়া যায়নি
          </h1>
          <p className="text-sm text-slate-600">
            {error || 'এই ফলাফলের লিংকটি সঠিক নয়।'}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="px-5 py-2.5 min-h-[44px] rounded-xl bg-[#102C54] text-white text-sm font-semibold cursor-pointer"
          >
            হোমপেজে ফিরুন
          </button>
        </div>
      </main>
    );
  }

  const resultShareUrl = buildShareUrl(`/result/${result.attemptId}`);

  return (
    <main className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-8">
      {/* Main Result Card */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="bg-[#102C54] text-white p-6 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs text-emerald-300 font-medium">
                আনসার ও ভিডিপি – উপজেলা প্রশিক্ষক প্রস্তুতি · পরীক্ষার ফলাফল
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold">
                {result.candidateName}
              </h1>
              <p className="text-sm text-slate-300">
                {result.testTitle} · টেস্ট আইডি: {result.testId}
              </p>
            </div>

            <div className="bg-white/10 border border-white/20 rounded-xl px-5 py-3.5 text-left sm:text-right shrink-0">
              <div className="text-xs text-slate-200">সাফল্যের হার</div>
              <div className="font-mono-num text-3xl font-bold text-emerald-300">
                {toBnDigits(result.percentage.toFixed(2))}%
              </div>
            </div>
          </div>
        </div>

        {/* Summary Metrics Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border-b border-slate-200">
          <div className="p-4 sm:p-5">
            <div className="text-xs text-slate-500">প্রাপ্ত নম্বর</div>
            <div className="font-mono-num text-xl sm:text-2xl font-bold text-[#102C54] mt-1">
              {toBnDigits(result.score)}/{toBnDigits(result.totalMarks)}
            </div>
          </div>
          <div className="p-4 sm:p-5">
            <div className="text-xs text-slate-500">সঠিক উত্তর</div>
            <div className="font-mono-num text-xl sm:text-2xl font-bold text-[#16834A] mt-1">
              {toBnDigits(result.correctCount)}
            </div>
          </div>
          <div className="p-4 sm:p-5">
            <div className="text-xs text-slate-500">ভুল উত্তর</div>
            <div className="font-mono-num text-xl sm:text-2xl font-bold text-red-600 mt-1">
              {toBnDigits(result.incorrectCount)}
            </div>
          </div>
          <div className="p-4 sm:p-5">
            <div className="text-xs text-slate-500">উত্তর দেওয়া হয়নি</div>
            <div className="font-mono-num text-xl sm:text-2xl font-bold text-slate-600 mt-1">
              {toBnDigits(result.unansweredCount)}
            </div>
          </div>
        </div>

        {/* Detailed Metadata Rows */}
        <div className="p-6 sm:p-8 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm bg-slate-50 border border-slate-200 rounded-xl p-4">
            <div className="flex justify-between">
              <span className="text-slate-600">পরীক্ষার্থীর নাম:</span>
              <span className="font-semibold text-slate-900">{result.candidateName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">মোট প্রশ্ন:</span>
              <span className="font-mono-num font-semibold text-slate-900">
                {toBnDigits(result.totalQuestions)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">ব্যয়িত সময়:</span>
              <span className="font-semibold text-slate-900">
                {formatDurationSpentBn(result.timeTaken)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">মূল্যায়ন:</span>
              <span className="font-semibold text-[#102C54]">{result.performanceLevel}</span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="no-print flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setShowReview((v) => !v)}
              className="inline-flex items-center gap-2 px-5 py-3 min-h-[46px] rounded-xl bg-[#102C54] text-white text-sm font-semibold hover:bg-[#0B2040] transition-colors cursor-pointer"
            >
              {showReview ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              <span>{showReview ? 'ব্যাখ্যা লুকান' : 'সঠিক উত্তর ও ব্যাখ্যা দেখুন'}</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate(`/test/${result.testId}`)}
              className="inline-flex items-center gap-2 px-4 py-3 min-h-[46px] rounded-xl border border-slate-300 bg-white text-slate-800 text-sm font-medium hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>পুনরায় পরীক্ষা দিন</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/create')}
              className="inline-flex items-center gap-2 px-4 py-3 min-h-[46px] rounded-xl bg-[#16834A] text-white text-sm font-semibold hover:bg-[#126B3C] transition-colors cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" />
              <span>নতুন টেস্ট তৈরি করুন</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-3 min-h-[46px] rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>প্রিন্ট করুন</span>
            </button>
          </div>

          {/* Share Result */}
          <div className="no-print pt-4 border-t border-slate-100 space-y-2.5">
            <div className="text-xs font-semibold text-slate-600">ফলাফল শেয়ার করুন</div>
            <ShareActions
              url={resultShareUrl}
              shareText={`আনসার ও ভিডিপি উপজেলা প্রশিক্ষক প্রস্তুতি মডেল টেস্টে ${result.candidateName} পেয়েছেন ${toBnDigits(result.score)}/${toBnDigits(result.totalMarks)} (${toBnDigits(result.percentage.toFixed(2))}%)! ফলাফল দেখুন:`}
              copyLabel="ফলাফলের লিংক কপি করুন"
            />
          </div>
        </div>
      </section>

      {/* Subject-wise Breakdown Table */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <h2 className="font-display text-base sm:text-lg font-bold text-[#102C54]">
            বিষয়ভিত্তিক ফলাফল বিশ্লেষণ
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="text-left font-medium px-6 py-3">বিষয়</th>
                <th className="text-right font-medium px-4 py-3">মোট</th>
                <th className="text-right font-medium px-4 py-3">সঠিক</th>
                <th className="text-right font-medium px-4 py-3">ভুল</th>
                <th className="text-right font-medium px-6 py-3">অনুত্তরিত</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {subjectSummary.map((row) => (
                <tr key={row.label}>
                  <td className="px-6 py-3 font-medium text-slate-800">{row.label}</td>
                  <td className="px-4 py-3 text-right font-mono-num text-slate-700">
                    {toBnDigits(row.total)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono-num font-semibold text-[#16834A]">
                    {toBnDigits(row.correct)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono-num font-semibold text-red-600">
                    {toBnDigits(row.incorrect)}
                  </td>
                  <td className="px-6 py-3 text-right font-mono-num text-slate-500">
                    {toBnDigits(row.unanswered)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Detailed Answers & Explanations Review */}
      {showReview && (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <h2 className="font-display text-xl font-bold text-[#102C54]">
              উত্তরপত্র ও বিস্তারিত ব্যাখ্যা
            </h2>

            <div className="no-print flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
              {(
                [
                  { id: 'all', label: `সকল (${toBnDigits(result.totalQuestions)})` },
                  { id: 'correct', label: `সঠিক (${toBnDigits(result.correctCount)})` },
                  { id: 'incorrect', label: `ভুল (${toBnDigits(result.incorrectCount)})` },
                  { id: 'unanswered', label: `অনুত্তরিত (${toBnDigits(result.unansweredCount)})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setReviewFilter(tab.id)}
                  className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    reviewFilter === tab.id
                      ? 'bg-white text-[#102C54] font-semibold shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filteredDetails.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6 text-center text-sm text-slate-500">
              এই বিভাগে কোনো প্রশ্ন নেই।
            </div>
          ) : (
            <div className="space-y-4">
              {filteredDetails.map((item, idx) => {
                const isUnanswered = item.selectedIndex === null;
                return (
                  <div
                    key={item.id}
                    className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs text-slate-500">
                        <span className="font-mono-num font-bold text-[#102C54]">
                          প্রশ্ন {toBnDigits(idx + 1)}
                        </span>{' '}
                        · {item.subjectLabel} · {item.topic}
                      </div>
                      <div className="inline-flex items-center gap-1.5 text-xs font-semibold">
                        {item.isCorrect ? (
                          <span className="inline-flex items-center gap-1 text-[#16834A]">
                            <CheckCircle2 className="w-4 h-4" /> সঠিক উত্তর
                          </span>
                        ) : isUnanswered ? (
                          <span className="text-slate-500">উত্তর দেওয়া হয়নি</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-red-600">
                            <XCircle className="w-4 h-4" /> ভুল উত্তর
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="text-base font-semibold text-slate-900 leading-relaxed">
                      {item.question}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {item.options.map((opt, optIdx) => {
                        const isCorrectOpt = optIdx === item.correctIndex;
                        const isUserOpt = optIdx === item.selectedIndex;
                        const marker = getOptionMarker(optIdx, item.subject);

                        let styleClass = 'bg-slate-50 border-slate-200 text-slate-700';
                        if (isCorrectOpt) {
                          styleClass = 'bg-emerald-50 border-[#16834A] text-emerald-950 font-medium';
                        } else if (isUserOpt && !isCorrectOpt) {
                          styleClass = 'bg-red-50 border-red-300 text-red-900';
                        }

                        return (
                          <div
                            key={optIdx}
                            className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border text-sm ${styleClass}`}
                          >
                            <span className="font-bold shrink-0">{marker}.</span>
                            <span className="flex-1">{opt}</span>
                            {isCorrectOpt && (
                              <span className="text-xs font-semibold text-[#16834A] shrink-0">
                                সঠিক
                              </span>
                            )}
                            {isUserOpt && !isCorrectOpt && (
                              <span className="text-xs font-semibold text-red-600 shrink-0">
                                আপনার উত্তর
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-sm text-slate-700 leading-relaxed">
                      <span className="font-semibold text-[#102C54]">ব্যাখ্যা: </span>
                      {item.explanation}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </main>
  );
};
