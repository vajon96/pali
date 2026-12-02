import React, { useCallback, useEffect, useState } from 'react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import {
  ArrowRight,
  BookOpen,
  Check,
  Clock,
  Copy,
  FileCheck2,
  ListChecks,
  PlusCircle,
  RefreshCw,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { db } from '../firebase';
import type { LocalHistoryItem, ModelTestSummary, QuestionBankStats, SubjectId } from '../types';
import {
  buildShareUrl,
  copyToClipboard,
  difficultyLabelBn,
  formatDateBn,
  getLocalHistory,
  toBnDigits,
} from '../utils/bengali';

interface HomePageProps {
  stats: QuestionBankStats | null;
  statsLoading: boolean;
  onNavigate: (path: string) => void;
  onQuickStartDefault: () => void;
  quickStarting: boolean;
}

export const HomePage: React.FC<HomePageProps> = ({
  stats,
  statsLoading,
  onNavigate,
  onQuickStartDefault,
  quickStarting,
}) => {
  const [recentTests, setRecentTests] = useState<ModelTestSummary[]>([]);
  const [recentLoading, setRecentLoading] = useState(true);
  const [recentError, setRecentError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [localHistory, setLocalHistory] = useState<LocalHistoryItem[]>([]);

  const loadRecent = useCallback(async () => {
    setRecentLoading(true);
    setRecentError(null);

    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const res = await fetch('/api/tests/recent');
        if (res.ok) {
          const contentType = res.headers.get('content-type') || '';
          if (contentType.includes('application/json')) {
            const data = await res.json();
            if (Array.isArray(data.tests)) {
              setRecentTests(data.tests);
              setRecentLoading(false);
              return;
            }
          }
        }
      } catch {
        // Retry or fall back to Firestore SDK
      }
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 600));
      }
    }

    try {
      const q = query(
        collection(db, 'tests'),
        where('isPublic', '==', true),
        where('status', '==', 'active'),
        limit(20)
      );
      const snap = await getDocs(q);
      const items: ModelTestSummary[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        const ts =
          d.createdAt && typeof d.createdAt.toDate === 'function'
            ? (d.createdAt.toDate() as Date).toISOString()
            : typeof d.createdAt === 'string'
            ? d.createdAt
            : null;
        return {
          testId: String(d.testId ?? docSnap.id),
          title: String(d.title ?? ''),
          questionCount: Number(d.questionCount ?? 0),
          duration: Number(d.duration ?? 60),
          totalMarks: Number(d.totalMarks ?? 0),
          difficulty: (d.difficulty ?? 'mixed') as ModelTestSummary['difficulty'],
          subjects: Array.isArray(d.subjects) ? (d.subjects as SubjectId[]) : [],
          createdAt: ts,
          createdBy: typeof d.createdBy === 'string' ? d.createdBy : undefined,
        };
      });
      items.sort((a, b) => {
        const ta = a.createdAt ? Date.parse(a.createdAt) : 0;
        const tb = b.createdAt ? Date.parse(b.createdAt) : 0;
        return tb - ta;
      });
      setRecentTests(items.slice(0, 12));
    } catch {
      setRecentError('সাম্প্রতিক টেস্ট লোড করা যায়নি');
    } finally {
      setRecentLoading(false);
    }
  }, []);

  useEffect(() => {
    setLocalHistory(getLocalHistory());
    void loadRecent();
  }, [loadRecent]);

  const handleCopyTestLink = async (testId: string) => {
    const url = buildShareUrl(`/test/${testId}`);
    const ok = await copyToClipboard(url);
    if (ok) {
      setCopiedId(testId);
      setTimeout(() => setCopiedId(null), 2000);
    }
  };

  const totalBank = stats?.totalQuestions ?? 170;

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-12">
      {/* Hero Banner */}
      <section className="bg-[#102C54] text-white rounded-2xl p-6 sm:p-10 lg:p-12 border border-[#1B3D6E]">
        <div className="max-w-3xl space-y-5">
          <div className="text-xs sm:text-sm font-medium text-emerald-300 tracking-wide">
            বাংলাদেশ আনসার ও গ্রাম প্রতিরক্ষা বাহিনী · থানা/উপজেলা প্রশিক্ষক (গ্রেড-১৫) প্রস্তুতি
          </div>

          <h1 className="font-display text-2xl sm:text-4xl lg:text-[42px] font-bold leading-tight text-balance">
            আনসার ও ভিডিপি – উপজেলা প্রশিক্ষক প্রস্তুতি
          </h1>

          <p className="text-base sm:text-lg text-slate-200 font-medium">
            অনলাইন প্রিলিমিনারি মডেল টেস্ট ও স্ব-মূল্যায়ন প্ল্যাটফর্ম
          </p>

          <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
            কোনো নিবন্ধন, ইমেইল বা পাসওয়ার্ড ছাড়াই মাত্র আপনার নাম লিখে অসীম সংখ্যক প্রিলিমিনারি মডেল টেস্ট দিন। প্রতিবার নতুন ও যাচাইকৃত এমসিকিউ প্রশ্নপত্রে পরীক্ষা দিয়ে তাৎক্ষণিক নম্বর, সঠিক উত্তর ও ব্যাখ্যা পান এবং অনন্য লিংকের মাধ্যমে সহপাঠীদের সাথে শেয়ার করুন।
          </p>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('/create')}
              className="inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[48px] rounded-xl bg-[#16834A] text-white text-base font-semibold hover:bg-[#126B3C] transition-colors cursor-pointer whitespace-nowrap"
            >
              <PlusCircle className="w-5 h-5 shrink-0" />
              <span>নতুন মডেল টেস্ট তৈরি করুন</span>
            </button>

            <button
              type="button"
              onClick={onQuickStartDefault}
              disabled={quickStarting}
              className="inline-flex items-center justify-center gap-2 px-5 py-3.5 min-h-[48px] rounded-xl bg-white/10 border border-white/20 text-white text-sm sm:text-base font-medium hover:bg-white/15 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>{quickStarting ? 'প্রশ্নপত্র তৈরি হচ্ছে...' : 'তাৎক্ষণিক ৭০ প্রশ্নের টেস্ট শুরু করুন'}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </div>
        </div>
      </section>

      {/* Full-width 4-column summary strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500 mb-1">মোট প্রশ্ন ব্যাংক</div>
          <div className="font-mono-num text-2xl sm:text-3xl font-bold text-[#102C54]">
            {statsLoading ? '...' : `${toBnDigits(totalBank)}+`}
          </div>
          <div className="text-xs text-slate-600 mt-1">যাচাইকৃত ও এআই-সহায়ক প্রশ্ন</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500 mb-1">নির্ধারিত বিষয়</div>
          <div className="font-mono-num text-2xl sm:text-3xl font-bold text-[#102C54]">
            {toBnDigits(7)}টি
          </div>
          <div className="text-xs text-slate-600 mt-1">বাংলা, ইংরেজি, গণিত, সাধারণ জ্ঞান ও আনসার</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500 mb-1">অংশগ্রহণের শর্ত</div>
          <div className="font-display text-xl sm:text-2xl font-bold text-[#16834A]">
            শুধুমাত্র নাম
          </div>
          <div className="text-xs text-slate-600 mt-1">কোনো অ্যাকাউন্ট বা লগইন নেই</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500 mb-1">শেয়ারযোগ্য লিংক</div>
          <div className="font-display text-xl sm:text-2xl font-bold text-[#102C54]">
            তাৎক্ষণিক URL
          </div>
          <div className="text-xs text-slate-600 mt-1">যে কেউ লিংকে প্রবেশ করে পরীক্ষা দিতে পারবেন</div>
        </div>
      </section>

      {/* Independence Notice */}
      <section className="bg-amber-50/70 border border-amber-200 rounded-xl p-4 sm:p-5 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <p className="text-sm text-amber-950 leading-relaxed">
          <strong>গুরুত্বপূর্ণ তথ্য:</strong> এটি একটি স্বাধীন শিক্ষামূলক মডেল টেস্ট প্ল্যাটফর্ম। এটি বাংলাদেশ আনসার ও ভিডিপির সরকারি ওয়েবসাইট নয়। এখানে ব্যবহৃত প্রশ্নবণ্টন কেবল অনুশীলনের সুবিধার্থে প্রস্তাবিত একটি কাঠামো।
        </p>
      </section>

      {/* Subjects & Suggested 70-Question Distribution */}
      <section id="subjects-section" className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#102C54]">
              পাঠ্যসূচি ও বিষয়ভিত্তিক অনুশীলন বণ্টন
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              ৭০ নম্বরের একটি আদর্শ অনুশীলন মডেল টেস্টের প্রস্তাবিত বিষয়ভিত্তিক কাঠামো (কম বা বেশি প্রশ্নের ক্ষেত্রে আনুপাতিকভাবে সমন্বয় হয়)।
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/create')}
            className="text-sm font-semibold text-[#16834A] hover:underline underline-offset-4 cursor-pointer whitespace-nowrap self-start sm:self-auto"
          >
            কাস্টম বিষয় নির্বাচন করুন →
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Distribution table */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70">
              <h3 className="font-display text-base font-bold text-[#102C54]">
                প্রস্তাবিত ৭০ প্রশ্নের অনুশীলন কাঠামো
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                আনুষ্ঠানিক সরকারি সিলেবাস নয় · অনুশীলনের মানদণ্ড
              </p>
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 text-xs">
                  <th className="text-left font-medium px-5 py-3">বিষয়</th>
                  <th className="text-right font-medium px-5 py-3">প্রশ্ন সংখ্যা</th>
                  <th className="text-right font-medium px-5 py-3">ব্যাংকে মজুত</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(stats?.subjects ?? []).map((subj) => (
                  <tr key={subj.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-5 py-3 font-medium text-slate-800">{subj.labelBn}</td>
                    <td className="px-5 py-3 text-right font-mono-num font-semibold text-[#102C54]">
                      {toBnDigits(subj.defaultWeight70)}
                    </td>
                    <td className="px-5 py-3 text-right font-mono-num text-slate-600">
                      {toBnDigits(subj.availableCount)}টি
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-200 bg-slate-50 font-bold text-[#102C54]">
                  <td className="px-5 py-3">মোট প্রশ্ন (ডিফল্ট)</td>
                  <td className="px-5 py-3 text-right font-mono-num">{toBnDigits(70)}</td>
                  <td className="px-5 py-3 text-right font-mono-num">{toBnDigits(totalBank)}+</td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Subject Cards */}
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {(stats?.subjects ?? []).map((subj) => (
              <div
                key={subj.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <h3 className="font-display text-base font-bold text-[#102C54]">
                      {subj.labelBn}
                    </h3>
                    <span className="text-xs font-mono-num text-slate-500">
                      {toBnDigits(subj.availableCount)} প্রশ্ন
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {subj.topics.slice(0, 6).join(' · ')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate(`/create?subject=${subj.id}`)}
                  className="text-xs font-semibold text-[#16834A] hover:underline underline-offset-4 text-left cursor-pointer"
                >
                  এই বিষয়ে অনুশীলন টেস্ট তৈরি করুন →
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Practice Instructions */}
      <section id="instructions-section" className="space-y-5">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#102C54]">
            পরীক্ষায় অংশগ্রহণ নির্দেশিকা
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            সহজ ৪টি ধাপে আপনার প্রস্তুতি যাচাই করুন এবং বন্ধুদের সাথে শেয়ার করুন।
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
            <BookOpen className="w-5 h-5 text-[#102C54]" />
            <h3 className="font-display text-base font-bold text-[#102C54]">
              ১. মডেল টেস্ট তৈরি বা লিংক খুলুন
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              প্রশ্ন সংখ্যা (২০–১০০), সময় ও বিষয় নির্বাচন করে নতুন টেস্ট তৈরি করুন অথবা কারো পাঠানো লিংক খুলুন।
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
            <Users className="w-5 h-5 text-[#102C54]" />
            <h3 className="font-display text-base font-bold text-[#102C54]">
              ২. শুধু আপনার নাম লিখুন
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              কোনো ইমেইল, মোবাইল নম্বর বা নিবন্ধনের প্রয়োজন নেই। কেবল আপনার নাম লিখেই পরীক্ষা শুরু করা যাবে।
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
            <Clock className="w-5 h-5 text-[#102C54]" />
            <h3 className="font-display text-base font-bold text-[#102C54]">
              ৩. নির্ধারিত সময়ে উত্তর দিন
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              প্রতিটি প্রশ্নে ৪টি বিকল্প থাকবে। সময় শেষ হওয়ার আগে যেকোনো সময় উত্তর পরিবর্তন বা জমা দিতে পারবেন।
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
            <FileCheck2 className="w-5 h-5 text-[#16834A]" />
            <h3 className="font-display text-base font-bold text-[#102C54]">
              ৪. তাৎক্ষণিক ফলাফল ও ব্যাখ্যা
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              জমা দেওয়ার সাথে সাথে স্বয়ংক্রিয় স্কোর, সাফল্যের হার এবং প্রতিটি প্রশ্নের সঠিক উত্তর ও ব্যাখ্যা দেখতে পাবেন।
            </p>
          </div>
        </div>
      </section>

      {/* Recently Generated Public Tests */}
      <section id="recent-tests-section" className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#102C54]">
              সাম্প্রতিক পাবলিক মডেল টেস্ট
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              সর্বজনীনভাবে তৈরি করা সাম্প্রতিক মডেল টেস্টগুলোতে সরাসরি অংশগ্রহণ করুন।
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/create')}
            className="text-sm font-semibold text-[#102C54] hover:underline underline-offset-4 cursor-pointer self-start sm:self-auto"
          >
            + আপনার নিজের টেস্ট তৈরি করুন
          </button>
        </div>

        {recentLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-white border border-slate-200 rounded-xl p-5 h-40 animate-pulse">
                <div className="h-4 bg-slate-200 rounded w-1/3 mb-3" />
                <div className="h-5 bg-slate-200 rounded w-4/5 mb-2" />
                <div className="h-4 bg-slate-100 rounded w-2/3" />
              </div>
            ))}
          </div>
        ) : recentError ? (
          <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-sm text-slate-600">
            <span>{recentError}</span>
            <button
              type="button"
              onClick={() => void loadRecent()}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg border border-slate-300 bg-white text-[#102C54] font-medium hover:bg-slate-50 cursor-pointer self-start sm:self-auto"
            >
              <RefreshCw className="w-4 h-4" />
              <span>পুনরায় চেষ্টা করুন</span>
            </button>
          </div>
        ) : recentTests.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
            <ListChecks className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-sm text-slate-600">
              এখনো কোনো পাবলিক মডেল টেস্ট তৈরি করা হয়নি। প্রথম মডেল টেস্টটি তৈরি করে অনুশীলন শুরু করুন।
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/create')}
              className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#16834A] text-white text-sm font-semibold hover:bg-[#126B3C] transition-colors cursor-pointer"
            >
              নতুন মডেল টেস্ট তৈরি করুন
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {recentTests.map((t) => (
              <div
                key={t.testId}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
              >
                <div className="space-y-1.5">
                  <div className="text-xs font-mono-num text-slate-500">
                    {t.testId} · {formatDateBn(t.createdAt)}
                  </div>
                  <h3 className="font-display text-base font-bold text-[#102C54] leading-snug">
                    {t.title}
                  </h3>
                  <div className="text-xs text-slate-600">
                    {toBnDigits(t.questionCount)} প্রশ্ন · {toBnDigits(t.duration)} মিনিট · মান:{' '}
                    {difficultyLabelBn(t.difficulty)}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => onNavigate(`/test/${t.testId}`)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-[#102C54] text-white text-xs sm:text-sm font-medium hover:bg-[#0B2040] transition-colors cursor-pointer"
                  >
                    <span>অংশগ্রহণ করুন</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyTestLink(t.testId)}
                    title="লিংক কপি করুন"
                    className="inline-flex items-center justify-center px-3 py-2 min-h-[40px] min-w-[40px] rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    {copiedId === t.testId ? (
                      <Check className="w-4 h-4 text-[#16834A]" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Browser Local History (no account required) */}
      {localHistory.length > 0 && (
        <section className="space-y-4">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#102C54]">
              আপনার সাম্প্রতিক অনুশীলন (এই ব্রাউজারে সংরক্ষিত)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              অ্যাকাউন্ট ছাড়াই আপনার পূর্ববর্তী টেস্ট ও ফলাফলের দ্রুত তালিকা।
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {localHistory.slice(0, 6).map((item, idx) => (
              <div
                key={`${item.testId}-${item.attemptId ?? idx}`}
                className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
              >
                <div className="space-y-0.5">
                  <div className="text-sm font-semibold text-slate-900">{item.title}</div>
                  <div className="text-xs text-slate-500">
                    {item.type === 'attempt'
                      ? `পরীক্ষার্থী: ${item.candidateName} · প্রাপ্ত নম্বর: ${toBnDigits(item.score ?? 0)}/${toBnDigits(item.totalMarks ?? item.questionCount)} (${toBnDigits(item.percentage ?? 0)}%)`
                      : `তৈরিকৃত টেস্ট · ${toBnDigits(item.questionCount)} প্রশ্ন · আইডি: ${item.testId}`}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {item.attemptId && (
                    <button
                      type="button"
                      onClick={() => onNavigate(`/result/${item.attemptId}`)}
                      className="px-3.5 py-2 min-h-[40px] rounded-lg border border-slate-200 text-xs font-medium text-[#102C54] hover:bg-slate-50 cursor-pointer"
                    >
                      ফলাফল দেখুন
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onNavigate(`/test/${item.testId}`)}
                    className="px-3.5 py-2 min-h-[40px] rounded-lg bg-slate-100 text-xs font-medium text-slate-800 hover:bg-slate-200 cursor-pointer"
                  >
                    {item.attemptId ? 'পুনরায় দিন' : 'পরীক্ষা দিন'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
};
