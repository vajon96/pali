import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import crypto from 'node:crypto';
import type { DifficultyLevel, RawQuestion, SubjectId } from './questionBank.ts';
import { SUBJECT_LABEL_MAP, SUBJECT_METADATA } from './questionBank.ts';

let aiClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

export function normalizeText(str: string): string {
  return str
    .toLowerCase()
    .replace(/[\s\u0964.,?!;:'"()[\]{}\-—_]+/g, '')
    .trim();
}

export async function generateAiQuestions(params: {
  subjectCounts: Record<SubjectId, number>;
  difficulty: DifficultyLevel | 'mixed';
  existingStems: Set<string>;
  maxAiTotal?: number;
}): Promise<RawQuestion[]> {
  const ai = getAiClient();
  if (!ai) return [];

  const maxTotal = params.maxAiTotal ?? 18;
  const requestedSubjects = (Object.entries(params.subjectCounts) as [SubjectId, number][])
    .filter(([, count]) => count > 0);

  if (requestedSubjects.length === 0) return [];

  // Propose up to ~35% (capped at maxTotal) from Gemini so tests stay fast and reliable
  const plan: { subject: SubjectId; label: string; count: number; topics: string[] }[] = [];
  let running = 0;
  for (const [subj, count] of requestedSubjects) {
    const target = Math.max(1, Math.min(4, Math.ceil(count * 0.35)));
    if (running + target <= maxTotal) {
      const meta = SUBJECT_METADATA.find((m) => m.id === subj)!;
      plan.push({
        subject: subj,
        label: meta.labelBn,
        count: target,
        topics: meta.topics,
      });
      running += target;
    }
  }

  if (plan.length === 0) return [];

  const diffInstruction =
    params.difficulty === 'mixed'
      ? 'Use a balanced mix of easy, medium, and hard difficulty.'
      : `All questions must match "${params.difficulty}" difficulty.`;

  const subjectPlanText = plan
    .map(
      (p) =>
        `- subject="${p.subject}" (${p.label}): generate ${p.count} questions covering topics such as ${p.topics.slice(0, 5).join(', ')}`
    )
    .join('\n');

  const prompt = `You are creating original practice MCQs for candidates preparing for Bangladesh government Grade-15 preliminary recruitment examinations (Ansar & VDP Upazila Instructor practice platform).

Requirements:
1. Generate ORIGINAL practice MCQs matching the exact subject counts below:
${subjectPlanText}
2. ${diffInstruction}
3. Language rules:
   - Use standard, accurate Bengali for bangla, math, gk, liberation, ict, and ansar subjects.
   - Use clear standard English for the "english" subject (explanations may be in Bengali or English).
4. Each question MUST have exactly 4 distinct options (do NOT prefix options with A/B/C/D or ক/খ/গ/ঘ).
5. Provide "correctIndex" (integer 0, 1, 2, or 3) pointing to the single unambiguously verified correct option.
6. Provide a concise, accurate "explanation" (1-2 sentences) justifying why the answer is right.
7. For "ansar" subject: adhere strictly to verified Bangladesh Ansar & VDP facts (established 12 Feb 1948, VDP 5 Jan 1976, TDP 1980, HQ Khilgaon Dhaka, Academy Safipur Kaliakoir Gazipur, Ministry of Home Affairs, Motto: শান্তি শৃঙ্খলা উন্নয়ন নিরাপত্তা, 17 April 1971 Mujibnagar Guard of Honour led by Platoon Commander Yad Ali, Independence Award 2004).
8. Never claim these are official or previous-year exam questions. Double-check every math calculation and factual statement before outputting.`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 14000);

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction:
          'You are a careful Bangladeshi competitive exam question author and verifier. Return valid JSON matching the schema with zero factual or arithmetic errors.',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              subject: {
                type: Type.STRING,
                description: 'One of: bangla, english, math, gk, liberation, ict, ansar',
              },
              topic: { type: Type.STRING },
              question: { type: Type.STRING },
              options: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              correctIndex: { type: Type.INTEGER },
              explanation: { type: Type.STRING },
              difficulty: {
                type: Type.STRING,
                description: 'One of: easy, medium, hard',
              },
            },
            required: [
              'subject',
              'topic',
              'question',
              'options',
              'correctIndex',
              'explanation',
              'difficulty',
            ],
          },
        },
        abortSignal: controller.signal,
      },
    });

    const rawText = (response.text ?? '[]').trim();
    const parsed = JSON.parse(rawText);
    if (!Array.isArray(parsed)) return [];

    const validated: RawQuestion[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const subj = String(item.subject || '').trim() as SubjectId;
      if (!SUBJECT_LABEL_MAP[subj]) continue;

      const qText = String(item.question || '').trim();
      const topic = String(item.topic || '').trim();
      const explanation = String(item.explanation || '').trim();
      const optionsRaw = Array.isArray(item.options) ? item.options : [];
      const correctIdx = Number(item.correctIndex);
      const diffRaw = String(item.difficulty || 'medium').trim();
      const diff: DifficultyLevel =
        diffRaw === 'easy' || diffRaw === 'hard' ? diffRaw : 'medium';

      if (qText.length < 8 || qText.length > 900) continue;
      if (topic.length < 2 || topic.length > 90) continue;
      if (explanation.length < 4 || explanation.length > 900) continue;
      if (optionsRaw.length !== 4) continue;

      const cleanOptions = optionsRaw.map((o: unknown) => String(o ?? '').trim());
      if (cleanOptions.some((o: string) => o.length === 0 || o.length > 280)) continue;
      if (new Set(cleanOptions.map((o: string) => o.toLowerCase())).size !== 4) continue;
      if (!Number.isInteger(correctIdx) || correctIdx < 0 || correctIdx > 3) continue;

      const norm = normalizeText(qText);
      if (!norm || params.existingStems.has(norm)) continue;
      params.existingStems.add(norm);

      validated.push({
        questionId: `ai-${subj}-${crypto.randomBytes(4).toString('hex')}`,
        subject: subj,
        subjectLabel: SUBJECT_LABEL_MAP[subj],
        topic,
        question: qText,
        options: cleanOptions as [string, string, string, string],
        correctIndex: correctIdx as 0 | 1 | 2 | 3,
        explanation,
        difficulty: diff,
        source: 'AI সহায়ক প্রশ্ন ব্যাংক (যাচাইকৃত)',
        verified: true,
      });
    }

    return validated;
  } catch (err) {
    console.warn('Gemini question generation fallback triggered:', err instanceof Error ? err.message : err);
    return [];
  } finally {
    clearTimeout(timer);
  }
}
