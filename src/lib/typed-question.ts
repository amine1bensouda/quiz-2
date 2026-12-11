/** Types saisis par l’élève. « TexteLibre ».toLowerCase() vaut « textelibre ». */
const TYPED_QUESTION_TYPES = new Set([
  'textelibre',
  'text_input',
  'open_ended',
  'short_answer',
  'fill_in_the_blank',
  'fill_in_blank',
  'fill_blank',
  'essay',
  'single_line',
  'text',
]);

export function isTypedQuestion(type: unknown): boolean {
  const normalized = String(type ?? '').trim().toLowerCase();
  return TYPED_QUESTION_TYPES.has(normalized);
}

export function displayQuestionType(type: unknown): 'VraiFaux' | 'TexteLibre' | 'QCM' {
  const normalized = String(type ?? '').trim().toLowerCase();
  if (normalized === 'true_false' || normalized === 'vraifaux') return 'VraiFaux';
  if (isTypedQuestion(type)) return 'TexteLibre';
  return 'QCM';
}

/** Comparaison de secours : balises, dollars et espaces retirés. Pas de correspondance partielle. */
export function normalizeTypedAnswer(value: string): string {
  return String(value ?? '')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, '')
    .replace(/&amp;/gi, '&')
    .replace(/\$/g, '')
    .replace(/\s+/g, '')
    .toLowerCase();
}

export function typedAnswersMatch(student: string, expectedAnswers: string[]): boolean {
  const left = normalizeTypedAnswer(student);
  if (!left) return false;
  return expectedAnswers.some((expected) => {
    const right = normalizeTypedAnswer(expected);
    return right.length > 0 && left === right;
  });
}

export function expectedTypedAnswers(answers: Array<{ texte?: string; correcte?: unknown; is_correct?: unknown; correct?: unknown }>): string[] {
  const marked = answers.filter((answer) => {
    const value = answer.correcte ?? answer.is_correct ?? answer.correct;
    return value === true || value === 1 || value === 'yes' || value === '1';
  });
  const pool = marked.length > 0 ? marked : answers;
  return pool.map((answer) => answer.texte || '').filter((text) => text.trim().length > 0);
}

export function studentTypedText(selectedAnswerKey: string | undefined): string {
  if (!selectedAnswerKey) return '';
  const raw = selectedAnswerKey.startsWith('text:')
    ? selectedAnswerKey.slice('text:'.length)
    : selectedAnswerKey;
  return raw.trim();
}
