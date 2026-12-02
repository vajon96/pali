import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import {
  decryptAnswerKey,
  encryptAnswerKey,
  type AnswerKeyEntry,
  type AnswerKeyPayload,
} from './server/crypto.ts';
import {
  commitFirestoreDocument,
  getFirestoreDocument,
  queryPublicRecentTests,
} from './server/firestoreRest.ts';
import { generateAiQuestions, normalizeText } from './server/geminiGenerator.ts';
import {
  allocateSubjectCounts,
  SUBJECT_LABEL_MAP,
  SUBJECT_METADATA,
  VERIFIED_QUESTION_BANK,
  type DifficultyLevel,
  type RawQuestion,
  type SubjectId,
} from './server/questionBank.ts';

const PORT = Number(process.env.PORT) || 3000;

interface PublicQuestion {
  id: string;
  subject: SubjectId;
  subjectLabel: string;
  topic: string;
  question: string;
  options: [string, string, string, string];
  difficulty: DifficultyLevel;
  source: string;
}

interface StoredTestRecord {
  testId: string;
  title: string;
  questions: PublicQuestion[];
  questionCount: number;
  duration: number;
  totalMarks: number;
  negativeMarking: number;
  difficulty: DifficultyLevel | 'mixed';
  subjects: SubjectId[];
  encryptedAnswerKey: string;
  isPublic: boolean;
  status: 'active';
  createdAt?: string;
  createdBy?: string;
}

interface GradedQuestionDetail {
  id: string;
  subject: SubjectId;
  subjectLabel: string;
  topic: string;
  question: string;
  options: string[];
  selectedIndex: number | null;
  correctIndex: number;
  isCorrect: boolean;
  explanation: string;
}

const aiQuestionPool: RawQuestion[] = [];
const recentStems = new Set<string>(
  VERIFIED_QUESTION_BANK.map((q) => normalizeText(q.question))
);
const localTestsCache = new Map<string, StoredTestRecord>();
const localAttemptsCache = new Map<string, Record<string, unknown>>();

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function getPerformanceLevel(percentage: number): string {
  if (percentage >= 80) return 'অসাধারণ প্রস্তুতি (উচ্চ মানের ফলাফল)';
  if (percentage >= 65) return 'উত্তম প্রস্তুতি (ধারাবাহিকতা বজায় রাখুন)';
  if (percentage >= 50) return 'সন্তোষজনক প্রস্তুতি (দুর্বল অধ্যায় ঝালাই করুন)';
  if (percentage >= 33) return 'মোটামুটি প্রস্তুতি (আরও অনুশীলন প্রয়োজন)';
  return 'প্রাথমিক পর্যায় (মৌলিক বিষয়ে মনোযোগ দিন)';
}

function generateTestId(): string {
  const year = new Date().getFullYear();
  const num = crypto.randomInt(1000, 9999);
  const suffix = crypto.randomBytes(1).toString('hex').toUpperCase();
  return `AVD-${year}-${num}${suffix}`;
}

function sanitizeQuestionsAndBuildKey(selected: RawQuestion[]): {
  publicQuestions: PublicQuestion[];
  answerKey: AnswerKeyPayload;
} {
  const publicQuestions: PublicQuestion[] = [];
  const answers: Record<string, AnswerKeyEntry> = {};

  for (const q of selected) {
    const correctText = q.options[q.correctIndex];
    const shuffledOptions = shuffleArray([...q.options]) as [string, string, string, string];
    const newCorrectIndex = shuffledOptions.indexOf(correctText);
    const safeCorrectIndex = newCorrectIndex >= 0 ? newCorrectIndex : q.correctIndex;

    publicQuestions.push({
      id: q.questionId,
      subject: q.subject,
      subjectLabel: q.subjectLabel,
      topic: q.topic,
      question: q.question,
      options: shuffledOptions,
      difficulty: q.difficulty,
      source: q.source,
    });

    answers[q.questionId] = {
      correctIndex: safeCorrectIndex,
      explanation: q.explanation,
    };
  }

  return {
    publicQuestions,
    answerKey: { answers },
  };
}

function selectQuestionsForSubject(params: {
  subject: SubjectId;
  count: number;
  difficulty: DifficultyLevel | 'mixed';
  aiQuestions: RawQuestion[];
  usedStemsInTest: Set<string>;
}): RawQuestion[] {
  const { subject, count, difficulty, aiQuestions, usedStemsInTest } = params;
  if (count <= 0) return [];

  const allFromSubject = [
    ...aiQuestions.filter((q) => q.subject === subject),
    ...shuffleArray(aiQuestionPool.filter((q) => q.subject === subject)),
    ...shuffleArray(VERIFIED_QUESTION_BANK.filter((q) => q.subject === subject)),
  ];

  const matchingDiff =
    difficulty === 'mixed'
      ? allFromSubject
      : allFromSubject.filter((q) => q.difficulty === difficulty);

  const fallbackPool =
    difficulty === 'mixed'
      ? []
      : allFromSubject.filter((q) => q.difficulty !== difficulty);

  const orderedPool = [...matchingDiff, ...fallbackPool];
  const chosen: RawQuestion[] = [];

  for (const q of orderedPool) {
    if (chosen.length >= count) break;
    const norm = normalizeText(q.question);
    if (usedStemsInTest.has(norm)) continue;
    usedStemsInTest.add(norm);
    chosen.push(q);
  }

  return chosen;
}

async function persistAiQuestionsToBank(aiQuestions: RawQuestion[]): Promise<void> {
  for (const q of aiQuestions.slice(0, 8)) {
    try {
      const encryptedAnswer = encryptAnswerKey(q.questionId, {
        correctIndex: q.correctIndex,
        explanation: q.explanation,
      });
      await commitFirestoreDocument({
        collection: 'questionBank',
        docId: q.questionId,
        data: {
          questionId: q.questionId,
          subject: q.subjectLabel,
          topic: q.topic,
          question: q.question,
          options: q.options,
          encryptedAnswer,
          difficulty: q.difficulty,
          source: q.source,
          verified: true,
        },
        serverTimestampField: 'createdAt',
      });
    } catch {
      // Non-critical background sync
    }
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      staticBankCount: VERIFIED_QUESTION_BANK.length,
      totalAvailableCount: VERIFIED_QUESTION_BANK.length + aiQuestionPool.length,
    });
  });

  // Question bank stats & subject breakdown
  app.get('/api/question-bank/stats', (_req, res) => {
    const subjectCounts: Record<string, number> = {};
    for (const meta of SUBJECT_METADATA) {
      const staticCount = VERIFIED_QUESTION_BANK.filter((q) => q.subject === meta.id).length;
      const aiCount = aiQuestionPool.filter((q) => q.subject === meta.id).length;
      subjectCounts[meta.id] = staticCount + aiCount;
    }

    res.json({
      totalQuestions: VERIFIED_QUESTION_BANK.length + aiQuestionPool.length,
      staticCount: VERIFIED_QUESTION_BANK.length,
      aiCount: aiQuestionPool.length,
      subjects: SUBJECT_METADATA.map((meta) => ({
        ...meta,
        availableCount: subjectCounts[meta.id] ?? 0,
      })),
    });
  });

  // Recent public model tests
  app.get('/api/tests/recent', async (_req, res) => {
    try {
      const docs = await queryPublicRecentTests(12);
      const list = docs.map((d) => ({
        testId: String(d.testId ?? ''),
        title: String(d.title ?? ''),
        questionCount: Number(d.questionCount ?? 0),
        duration: Number(d.duration ?? 60),
        totalMarks: Number(d.totalMarks ?? 0),
        difficulty: String(d.difficulty ?? 'mixed'),
        subjects: Array.isArray(d.subjects) ? d.subjects : [],
        createdAt: d.createdAt ?? null,
        createdBy: typeof d.createdBy === 'string' ? d.createdBy : undefined,
      }));
      res.json({ tests: list });
    } catch (err) {
      // Fallback to local cache if Firestore query fails transiently
      const list = Array.from(localTestsCache.values())
        .filter((t) => t.isPublic)
        .reverse()
        .slice(0, 12)
        .map((t) => ({
          testId: t.testId,
          title: t.title,
          questionCount: t.questionCount,
          duration: t.duration,
          totalMarks: t.totalMarks,
          difficulty: t.difficulty,
          subjects: t.subjects,
          createdAt: t.createdAt ?? new Date().toISOString(),
          createdBy: t.createdBy,
        }));
      res.json({
        tests: list,
        warning: err instanceof Error ? err.message : 'Could not fetch recent tests',
      });
    }
  });

  // Generate & store a new model test
  app.post('/api/tests/create', async (req, res) => {
    try {
      const body = req.body ?? {};
      const allowedCounts = [20, 30, 50, 70, 100];
      const requestedCount = Number(body.questionCount ?? 70);
      const questionCount = allowedCounts.includes(requestedCount) ? requestedCount : 70;

      const allowedDurations = [15, 20, 30, 45, 60];
      const requestedDuration = Number(body.duration ?? 60);
      const duration = allowedDurations.includes(requestedDuration) ? requestedDuration : 60;

      const diffRaw = String(body.difficulty ?? 'mixed');
      const difficulty: DifficultyLevel | 'mixed' =
        diffRaw === 'easy' || diffRaw === 'medium' || diffRaw === 'hard' || diffRaw === 'mixed'
          ? diffRaw
          : 'mixed';

      const validSubjectIds = new Set<string>(SUBJECT_METADATA.map((m) => m.id));
      const rawSubjects = Array.isArray(body.subjects)
        ? body.subjects.map((s: unknown) => String(s)).filter((s: string) => validSubjectIds.has(s))
        : [];
      const subjects: SubjectId[] =
        rawSubjects.length > 0
          ? (Array.from(new Set(rawSubjects)) as SubjectId[])
          : SUBJECT_METADATA.map((m) => m.id);

      const rawNeg = Number(body.negativeMarking ?? 0);
      const negativeMarking = rawNeg === 0.25 || rawNeg === 0.5 ? rawNeg : 0;

      const isPublic = body.isPublic !== false;
      const createdBy =
        typeof body.createdBy === 'string' && body.createdBy.trim().length > 0
          ? body.createdBy.trim().slice(0, 75)
          : undefined;

      const customTitle =
        typeof body.title === 'string' && body.title.trim().length >= 2
          ? body.title.trim().slice(0, 180)
          : '';

      const subjectAllocation = allocateSubjectCounts(subjects, questionCount);

      // Hybrid AI generation (fast, non-blocking fallback to static bank)
      const aiGenerated = await generateAiQuestions({
        subjectCounts: subjectAllocation,
        difficulty,
        existingStems: recentStems,
        maxAiTotal: subjects.length === 1 ? 12 : 18,
      });

      if (aiGenerated.length > 0) {
        aiQuestionPool.unshift(...aiGenerated);
        if (aiQuestionPool.length > 250) {
          aiQuestionPool.length = 250;
        }
        void persistAiQuestionsToBank(aiGenerated);
      }

      const usedStemsInTest = new Set<string>();
      const selectedQuestions: RawQuestion[] = [];

      for (const meta of SUBJECT_METADATA) {
        const needed = subjectAllocation[meta.id] ?? 0;
        if (needed <= 0) continue;
        const picked = selectQuestionsForSubject({
          subject: meta.id,
          count: needed,
          difficulty,
          aiQuestions: aiGenerated,
          usedStemsInTest,
        });
        selectedQuestions.push(...picked);
      }

      // If single-subject requested more questions than available in that single subject,
      // keep strictly unique questions (never duplicate)
      const finalPool = shuffleArray(selectedQuestions);
      if (finalPool.length === 0) {
        res.status(400).json({ error: 'নির্বাচিত বিষয়ের জন্য পর্যাপ্ত প্রশ্ন পাওয়া যায়নি।' });
        return;
      }

      const testId = generateTestId();
      const actualCount = finalPool.length;
      const defaultTitle =
        subjects.length === SUBJECT_METADATA.length
          ? `প্রিলিমিনারি মডেল টেস্ট (${actualCount} প্রশ্ন)`
          : `${subjects.map((s) => SUBJECT_LABEL_MAP[s]).slice(0, 2).join(' ও ')}${subjects.length > 2 ? ' ও অন্যান্য' : ''} মডেল টেস্ট (${actualCount} প্রশ্ন)`;
      const title = customTitle || defaultTitle;

      const { publicQuestions, answerKey } = sanitizeQuestionsAndBuildKey(finalPool);
      const encryptedAnswerKey = encryptAnswerKey(testId, answerKey);

      const testDoc: StoredTestRecord = {
        testId,
        title,
        questions: publicQuestions,
        questionCount: actualCount,
        duration,
        totalMarks: actualCount,
        negativeMarking,
        difficulty,
        subjects,
        encryptedAnswerKey,
        isPublic,
        status: 'active',
        ...(createdBy ? { createdBy } : {}),
      };

      localTestsCache.set(testId, {
        ...testDoc,
        createdAt: new Date().toISOString(),
      });

      await commitFirestoreDocument({
        collection: 'tests',
        docId: testId,
        data: testDoc as unknown as Record<string, unknown>,
        serverTimestampField: 'createdAt',
      });

      res.status(201).json({
        testId,
        title,
        questionCount: actualCount,
        duration,
        totalMarks: actualCount,
        negativeMarking,
        difficulty,
        subjects,
        questions: publicQuestions,
        aiGeneratedCount: finalPool.filter((q) => q.questionId.startsWith('ai-')).length,
        isPublic,
      });
    } catch (err) {
      console.error('Error creating test:', err);
      res.status(500).json({
        error: 'মডেল টেস্ট তৈরি করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।',
      });
    }
  });

  // Fetch sanitized test (NEVER returns encryptedAnswerKey or correct answers)
  app.get('/api/tests/:testId', async (req, res) => {
    try {
      const testId = String(req.params.testId || '').trim();
      if (!/^[a-zA-Z0-9_-]{3,128}$/.test(testId)) {
        res.status(400).json({ error: 'অবৈধ টেস্ট আইডি।' });
        return;
      }

      let doc = await getFirestoreDocument('tests', testId).catch(() => null);
      if (!doc && localTestsCache.has(testId)) {
        doc = localTestsCache.get(testId) as unknown as Record<string, unknown>;
      }

      if (!doc) {
        res.status(404).json({ error: 'এই লিংকের মডেল টেস্টটি খুঁজে পাওয়া যায়নি।' });
        return;
      }

      res.json({
        testId: doc.testId,
        title: doc.title,
        questions: doc.questions,
        questionCount: doc.questionCount,
        duration: doc.duration,
        totalMarks: doc.totalMarks,
        negativeMarking: doc.negativeMarking ?? 0,
        difficulty: doc.difficulty,
        subjects: doc.subjects,
        isPublic: doc.isPublic,
        status: doc.status,
        createdAt: doc.createdAt ?? null,
        createdBy: doc.createdBy ?? null,
      });
    } catch (err) {
      console.error('Error fetching test:', err);
      res.status(500).json({ error: 'মডেল টেস্ট লোড করতে সমস্যা হয়েছে।' });
    }
  });

  // Grade submitted answers securely on server & save attempt to Firestore
  app.post('/api/tests/:testId/submit', async (req, res) => {
    try {
      const testId = String(req.params.testId || '').trim();
      if (!/^[a-zA-Z0-9_-]{3,128}$/.test(testId)) {
        res.status(400).json({ error: 'অবৈধ টেস্ট আইডি।' });
        return;
      }

      const body = req.body ?? {};
      const candidateName = String(body.candidateName ?? '').trim().slice(0, 100);
      if (!candidateName) {
        res.status(400).json({ error: 'অনুগ্রহ করে আপনার নাম লিখুন।' });
        return;
      }

      const rawAnswers =
        body.answers && typeof body.answers === 'object' && !Array.isArray(body.answers)
          ? (body.answers as Record<string, unknown>)
          : {};
      const timeTaken = Math.max(0, Math.min(14400, Math.round(Number(body.timeTaken ?? 0))));

      let testDoc = await getFirestoreDocument('tests', testId).catch(() => null);
      if (!testDoc && localTestsCache.has(testId)) {
        testDoc = localTestsCache.get(testId) as unknown as Record<string, unknown>;
      }

      if (!testDoc) {
        res.status(404).json({ error: 'মডেল টেস্টটি খুঁজে পাওয়া যায়নি।' });
        return;
      }

      const encryptedAnswerKey = String(testDoc.encryptedAnswerKey ?? '');
      const answerKey = decryptAnswerKey<AnswerKeyPayload>(testId, encryptedAnswerKey);

      const questions = Array.isArray(testDoc.questions)
        ? (testDoc.questions as PublicQuestion[])
        : [];
      const negativeMarking = Number(testDoc.negativeMarking ?? 0);

      let correctCount = 0;
      let incorrectCount = 0;
      let unansweredCount = 0;
      const sanitizedAnswers: Record<string, number> = {};
      const gradedDetails: GradedQuestionDetail[] = [];

      for (const q of questions) {
        const keyEntry = answerKey.answers[q.id];
        if (!keyEntry) continue;

        const rawSel = rawAnswers[q.id];
        const hasSelection =
          rawSel !== undefined &&
          rawSel !== null &&
          Number.isInteger(Number(rawSel)) &&
          Number(rawSel) >= 0 &&
          Number(rawSel) <= 3;

        const selectedIndex = hasSelection ? Number(rawSel) : null;
        if (selectedIndex !== null) {
          sanitizedAnswers[q.id] = selectedIndex;
        }

        const isCorrect = selectedIndex !== null && selectedIndex === keyEntry.correctIndex;
        if (selectedIndex === null) {
          unansweredCount += 1;
        } else if (isCorrect) {
          correctCount += 1;
        } else {
          incorrectCount += 1;
        }

        gradedDetails.push({
          id: q.id,
          subject: q.subject,
          subjectLabel: q.subjectLabel,
          topic: q.topic,
          question: q.question,
          options: q.options,
          selectedIndex,
          correctIndex: keyEntry.correctIndex,
          isCorrect,
          explanation: keyEntry.explanation,
        });
      }

      const totalQuestions = gradedDetails.length;
      const totalMarks = Number(testDoc.totalMarks ?? totalQuestions);
      const rawScore = correctCount - incorrectCount * negativeMarking;
      const score = Math.round(rawScore * 100) / 100;
      const percentage =
        totalMarks > 0 ? Math.max(0, Math.round((score / totalMarks) * 10000) / 100) : 0;
      const performanceLevel = getPerformanceLevel(percentage);

      const attemptId = `ATT-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const attemptRecord = {
        attemptId,
        testId,
        testTitle: String(testDoc.title ?? 'প্রিলিমিনারি মডেল টেস্ট'),
        candidateName,
        answers: sanitizedAnswers,
        score,
        correctCount,
        incorrectCount,
        unansweredCount,
        totalQuestions,
        totalMarks,
        negativeMarking,
        percentage,
        timeTaken,
        performanceLevel,
        gradedDetails,
        status: 'submitted',
      };

      localAttemptsCache.set(attemptId, {
        ...attemptRecord,
        submittedAt: new Date().toISOString(),
      });

      await commitFirestoreDocument({
        collection: 'attempts',
        docId: attemptId,
        data: attemptRecord,
        serverTimestampField: 'submittedAt',
      });

      res.status(201).json({
        ...attemptRecord,
        submittedAt: new Date().toISOString(),
      });
    } catch (err) {
      console.error('Error submitting test:', err);
      res.status(500).json({ error: 'উত্তরপত্র মূল্যায়ন করতে সমস্যা হয়েছে।' });
    }
  });

  // Retrieve a saved attempt for shareable result links
  app.get('/api/attempts/:attemptId', async (req, res) => {
    try {
      const attemptId = String(req.params.attemptId || '').trim();
      if (!/^[a-zA-Z0-9_-]{3,128}$/.test(attemptId)) {
        res.status(400).json({ error: 'অবৈধ ফলাফল আইডি।' });
        return;
      }

      let doc = await getFirestoreDocument('attempts', attemptId).catch(() => null);
      if (!doc && localAttemptsCache.has(attemptId)) {
        doc = localAttemptsCache.get(attemptId)!;
      }

      if (!doc) {
        res.status(404).json({ error: 'ফলাফলটি খুঁজে পাওয়া যায়নি।' });
        return;
      }

      res.json(doc);
    } catch (err) {
      console.error('Error fetching attempt:', err);
      res.status(500).json({ error: 'ফলাফল লোড করতে সমস্যা হয়েছে।' });
    }
  });

  const httpServer = http.createServer(app);

  // Vite dev middleware or production static build
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, ws: { server: httpServer }, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
