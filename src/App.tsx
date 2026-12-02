import { useCallback, useEffect, useState } from 'react';
import './firebase';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExamInterface } from './components/ExamInterface';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { HomePage } from './components/HomePage';
import { ResultView } from './components/ResultView';
import { TestGenerator } from './components/TestGenerator';
import type { QuestionBankStats, SubjectId, TestAttemptResult } from './types';

function parseRoute(fullPath: string): {
  view: 'home' | 'create' | 'test' | 'result';
  paramId?: string;
  initialSubject?: SubjectId | null;
} {
  const [pathname, search] = fullPath.split('?');
  const clean = pathname.replace(/\/+$/, '') || '/';

  if (clean === '/create') {
    const params = new URLSearchParams(search || '');
    const subj = params.get('subject') as SubjectId | null;
    return { view: 'create', initialSubject: subj };
  }
  if (clean.startsWith('/test/')) {
    const testId = decodeURIComponent(clean.slice('/test/'.length));
    if (testId) return { view: 'test', paramId: testId };
  }
  if (clean.startsWith('/result/')) {
    const attemptId = decodeURIComponent(clean.slice('/result/'.length));
    if (attemptId) return { view: 'result', paramId: attemptId };
  }
  return { view: 'home' };
}

export default function App() {
  const [fullPath, setFullPath] = useState(
    () => window.location.pathname + window.location.search
  );
  const [stats, setStats] = useState<QuestionBankStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [quickStarting, setQuickStarting] = useState(false);
  const [latestResult, setLatestResult] = useState<TestAttemptResult | null>(null);

  useEffect(() => {
    const onPopState = () => {
      setFullPath(window.location.pathname + window.location.search);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    let active = true;
    const fetchStats = async () => {
      try {
        setStatsLoading(true);
        const res = await fetch('/api/question-bank/stats');
        if (!res.ok) return;
        const data = (await res.json()) as QuestionBankStats;
        if (active) setStats(data);
      } catch {
        // Non-blocking stats fetch
      } finally {
        if (active) setStatsLoading(false);
      }
    };
    void fetchStats();
    return () => {
      active = false;
    };
  }, []);

  const navigate = useCallback((nextPath: string) => {
    window.history.pushState({}, '', nextPath);
    setFullPath(nextPath);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleQuickStartDefault = async () => {
    if (quickStarting) return;
    setQuickStarting(true);
    try {
      const res = await fetch('/api/tests/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          questionCount: 70,
          duration: 60,
          difficulty: 'mixed',
          negativeMarking: 0,
          isPublic: true,
        }),
      });
      const data = await res.json();
      if (res.ok && data.testId) {
        navigate(`/test/${data.testId}`);
        return;
      }
      navigate('/create');
    } catch {
      navigate('/create');
    } finally {
      setQuickStarting(false);
    }
  };

  const handleExamSubmitted = (result: TestAttemptResult) => {
    setLatestResult(result);
    navigate(`/result/${result.attemptId}`);
  };

  const route = parseRoute(fullPath);

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col bg-[#F4F6F9] text-slate-900">
        {route.view !== 'test' && (
          <Header currentPath={fullPath.split('?')[0]} onNavigate={navigate} />
        )}

        <div className="flex-1">
          {route.view === 'home' && (
            <HomePage
              stats={stats}
              statsLoading={statsLoading}
              onNavigate={navigate}
              onQuickStartDefault={handleQuickStartDefault}
              quickStarting={quickStarting}
            />
          )}

          {route.view === 'create' && (
            <TestGenerator
              stats={stats}
              initialSubject={route.initialSubject}
              onNavigate={navigate}
            />
          )}

          {route.view === 'test' && route.paramId && (
            <ExamInterface
              testId={route.paramId}
              onNavigate={navigate}
              onExamSubmitted={handleExamSubmitted}
            />
          )}

          {route.view === 'result' && route.paramId && (
            <ResultView
              attemptId={route.paramId}
              initialResult={latestResult}
              onNavigate={navigate}
            />
          )}
        </div>

        {route.view !== 'test' && <Footer />}
      </div>
    </ErrorBoundary>
  );
}
