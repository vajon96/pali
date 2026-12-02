const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toBnDigits(value: number | string): string {
  return String(value).replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

export function formatCountdownBn(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return toBnDigits(`${mm}:${ss}`);
}

export function formatDurationSpentBn(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins === 0) {
    return `${toBnDigits(secs)} সেকেন্ড`;
  }
  return `${toBnDigits(mins)} মিনিট ${toBnDigits(secs)} সেকেন্ড`;
}

export function formatDateBn(isoString: string | null | undefined): string {
  if (!isoString) return 'সাম্প্রতিক';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'সাম্প্রতিক';
  try {
    return new Intl.DateTimeFormat('bn-BD', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(date);
  } catch {
    return date.toLocaleDateString();
  }
}

export function difficultyLabelBn(diff: string): string {
  switch (diff) {
    case 'easy':
      return 'সহজ';
    case 'medium':
      return 'মধ্যম';
    case 'hard':
      return 'কঠিন';
    default:
      return 'মিশ্র';
  }
}

export const OPTION_LABELS_BN = ['ক', 'খ', 'গ', 'ঘ'];
export const OPTION_LABELS_EN = ['A', 'B', 'C', 'D'];

export function getOptionMarker(index: number, subject: string): string {
  if (subject === 'english') {
    return OPTION_LABELS_EN[index] ?? String(index + 1);
  }
  return OPTION_LABELS_BN[index] ?? toBnDigits(index + 1);
}

const HISTORY_KEY = 'avd_upazila_instructor_history_v1';

export function getLocalHistory(): Array<{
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
}> {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function pushLocalHistory(entry: {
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
}): void {
  try {
    const current = getLocalHistory();
    const filtered = current.filter(
      (item) =>
        !(
          item.type === entry.type &&
          item.testId === entry.testId &&
          item.attemptId === entry.attemptId
        )
    );
    const updated = [entry, ...filtered].slice(0, 15);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage errors
  }
}

export function buildShareUrl(path: string): string {
  const origin = window.location.origin;
  return `${origin}${path.startsWith('/') ? path : `/${path}`}`;
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'absolute';
    el.style.left = '-9999px';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}
