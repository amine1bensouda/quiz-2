import { typedAnswersMatch } from '@/lib/typed-question';

export const TYPED_GRADE_SYSTEM_PROMPT =
  'You grade typed math answers. For each item answer only yes or no: correct is true when the student value is the same as the expected value, including equivalent forms (1/2 and 0.5, 2 and 2.0, latex and plain text). correct is false when the value is different, incomplete, or blank. Do not grade multiple choice. Reply with JSON only: [{"id":"...","correct":true}].';

const GROQ_FALLBACK_MODEL = 'openai/gpt-oss-120b';
const RETIRED_GROQ_MODELS = new Set([
  'llama3-8b-8192',
  'llama3-70b-8192',
  'mixtral-8x7b-32768',
  'gemma-7b-it',
  'gemma2-9b-it',
  'llama-3.1-70b-versatile',
  'llama-3.1-8b-instant',
  'llama-3.2-1b-preview',
  'llama-3.2-3b-preview',
  'llama-3.2-11b-vision-preview',
  'llama-3.2-90b-vision-preview',
]);

export type TypedGradeItem = {
  id: string;
  prompt: string;
  expected: string;
  student: string;
};

export type TypedGrade = { id: string; correct: boolean };

function isGroq(baseUrl: string): boolean {
  return baseUrl.includes('groq.com');
}

export function resolveQuizAiModel(baseUrl: string, configured: string | undefined): string {
  const model = (configured || '').trim();
  if (isGroq(baseUrl) && (!model || model === 'gpt-4o-mini' || RETIRED_GROQ_MODELS.has(model))) {
    return GROQ_FALLBACK_MODEL;
  }
  return model || 'gpt-4o-mini';
}

function parseGradePayload(content: string): Map<string, boolean> | null {
  const start = content.indexOf('[');
  const end = content.lastIndexOf(']');
  if (start === -1 || end <= start) return null;
  try {
    const parsed = JSON.parse(content.slice(start, end + 1));
    if (!Array.isArray(parsed)) return null;
    const grades = new Map<string, boolean>();
    for (const row of parsed) {
      if (!row || typeof row !== 'object' || row.id == null || typeof row.correct !== 'boolean') continue;
      grades.set(String(row.id), row.correct);
    }
    return grades;
  } catch {
    return null;
  }
}

async function requestGrades(
  baseUrl: string,
  apiKey: string,
  model: string,
  items: TypedGradeItem[]
): Promise<Map<string, boolean> | null> {
  const response = await fetch(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      messages: [
        { role: 'system', content: TYPED_GRADE_SYSTEM_PROMPT },
        {
          role: 'user',
          content: JSON.stringify(
            items.map((item) => ({
              id: item.id,
              prompt: item.prompt,
              expected: item.expected,
              student: item.student,
            }))
          ),
        },
      ],
    }),
    signal: AbortSignal.timeout(25000),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    const retired = /decommission|model_not_found|does not exist|no longer supported|unknown model/i.test(body);
    if (isGroq(baseUrl) && model !== GROQ_FALLBACK_MODEL && retired) {
      return requestGrades(baseUrl, apiKey, GROQ_FALLBACK_MODEL, items);
    }
    return null;
  }

  const payload = await response.json().catch(() => null);
  const content = payload?.choices?.[0]?.message?.content;
  if (typeof content !== 'string') return null;
  return parseGradePayload(content);
}

function fallbackGrade(item: TypedGradeItem): boolean {
  const alternatives = item.expected.split('\n').map((part) => part.trim()).filter(Boolean);
  return typedAnswersMatch(item.student, alternatives.length > 0 ? alternatives : [item.expected]);
}

export async function gradeTypedAnswers(items: TypedGradeItem[]): Promise<TypedGrade[]> {
  const apiKey = process.env.QUIZ_AI_API_KEY?.trim() || '';
  const baseUrl = (process.env.QUIZ_AI_BASE_URL || 'https://api.openai.com/v1').trim();
  const model = resolveQuizAiModel(baseUrl, process.env.QUIZ_AI_MODEL);
  const grades = new Map<string, boolean>();

  for (let offset = 0; offset < items.length; offset += 40) {
    const chunk = items.slice(offset, offset + 40);
    const blank = chunk.filter((item) => !item.student.trim());
    const gradable = chunk.filter((item) => item.student.trim());
    for (const item of blank) grades.set(item.id, false);

    let aiGrades: Map<string, boolean> | null = null;
    if (apiKey && gradable.length > 0) {
      try {
        aiGrades = await requestGrades(baseUrl, apiKey, model, gradable);
      } catch (error) {
        console.error('Typed answer grading failed:', error);
        aiGrades = null;
      }
    }

    for (const item of gradable) {
      const fromAi = aiGrades?.get(item.id);
      grades.set(item.id, typeof fromAi === 'boolean' ? fromAi : fallbackGrade(item));
    }
  }

  return items.map((item) => ({
    id: item.id,
    correct: grades.get(item.id) ?? false,
  }));
}
