export type SubjectId =
  | 'bangla'
  | 'english'
  | 'math'
  | 'gk'
  | 'liberation'
  | 'ict'
  | 'ansar';

export type DifficultyLevel = 'easy' | 'medium' | 'hard';

export interface SubjectInfo {
  id: SubjectId;
  labelBn: string;
  shortLabelBn: string;
  defaultWeight70: number;
  topics: string[];
  availableCount: number;
}

export interface QuestionBankStats {
  totalQuestions: number;
  staticCount: number;
  aiCount: number;
  subjects: SubjectInfo[];
}

export interface PublicQuestion {
  id: string;
  subject: SubjectId;
  subjectLabel: string;
  topic: string;
  question: string;
  options: [string, string, string, string];
  difficulty: DifficultyLevel;
  source: string;
}

export interface ModelTestSummary {
  testId: string;
  title: string;
  questionCount: number;
  duration: number;
  totalMarks: number;
  difficulty: DifficultyLevel | 'mixed';
  subjects: SubjectId[];
  createdAt: string | null;
  createdBy?: string;
}

export interface ModelTestDetail extends ModelTestSummary {
  negativeMarking: number;
  questions: PublicQuestion[];
  status: string;
  aiGeneratedCount?: number;
}

export interface GradedQuestionDetail {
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

export interface TestAttemptResult {
  attemptId: string;
  testId: string;
  testTitle: string;
  candidateName: string;
  answers: Record<string, number>;
  score: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  totalQuestions: number;
  totalMarks: number;
  negativeMarking: number;
  percentage: number;
  timeTaken: number;
  performanceLevel: string;
  gradedDetails: GradedQuestionDetail[];
  status: string;
  submittedAt: string;
}

export interface LocalHistoryItem {
  type: 'created' | 'attempt';
  testId: string;
  attemptId?: string;
  title: string;
  candidateName?: string;
  score?: number;
  totalMarks?: number;
  percentage?: number;
  questionCount: number;
  timestamp: string;
}
