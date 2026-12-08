export type DisplayIssue = {
  code: string;
  severity: 'error' | 'warning';
  message: string;
  field: 'question' | 'explanation' | 'answer' | 'answer-explanation';
  answerIndex?: number;
};

export type AuditedAnswer = {
  text: string;
  explanation?: string | null;
  imageUrl?: string | null;
  isCorrect: boolean;
};

const INLINE_TAGS = 'em|i|b|strong|span|u|sub|sup|a|mark|small|label';

function stripTags(html: string): string {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function hasVisibleContent(html: string): boolean {
  if (!html || !html.trim()) return false;
  if (/<img\b/i.test(html)) return true;
  return stripTags(html).length > 0;
}

function mathIsUnbalanced(html: string): boolean {
  let cursor = 0;
  while (cursor < html.length) {
    if (html[cursor] !== '$') {
      cursor += 1;
      continue;
    }
    const isBlock = html[cursor + 1] === '$';
    const delimiter = isBlock ? '$$' : '$';
    const closeAt = html.indexOf(delimiter, cursor + delimiter.length);
    if (closeAt === -1) return true;
    cursor = closeAt + delimiter.length;
  }
  return false;
}

function latexOutsideMath(html: string): boolean {
  let rest = '';
  let cursor = 0;
  while (cursor < html.length) {
    if (html[cursor] !== '$') {
      const next = html.indexOf('$', cursor);
      const end = next === -1 ? html.length : next;
      rest += html.slice(cursor, end);
      cursor = end;
      continue;
    }
    const isBlock = html[cursor + 1] === '$';
    const delimiter = isBlock ? '$$' : '$';
    const closeAt = html.indexOf(delimiter, cursor + delimiter.length);
    if (closeAt === -1) {
      rest += html.slice(cursor);
      break;
    }
    cursor = closeAt + delimiter.length;
  }
  return /\\(?:frac|text|begin|sqrt|times|cdot|left|right)\b/.test(rest);
}

function brokenImages(html: string): string | null {
  const tags = html.match(/<img\b[^>]*>/gi) || [];
  for (const tag of tags) {
    const src = tag.match(/\ssrc\s*=\s*["']([^"']*)["']/i)?.[1] ?? null;
    if (src == null || !src.trim()) return 'Image sans adresse';
    if (/^(#|about:blank|undefined|null)$/i.test(src.trim())) return 'Image avec une adresse vide';
    if (/^data:image\//i.test(src)) return 'Image encore en base64 (souvent trop lourde pour s’afficher)';
    if (/localhost|127\.0\.0\.1/i.test(src)) return 'Image qui pointe vers un serveur local';
    if (src.startsWith('/wp-content/uploads/')) return 'Image WordPress locale, absente sur ce site';
  }
  return null;
}

function scanHtml(
  html: string,
  field: DisplayIssue['field'],
  answerIndex?: number
): DisplayIssue[] {
  const issues: DisplayIssue[] = [];
  const add = (code: string, severity: DisplayIssue['severity'], message: string) => {
    issues.push({ code, severity, message, field, answerIndex });
  };

  if (!html || !html.trim()) return issues;

  if (/&lt;\s*(?:p|em|i|b|strong|span|div|br)\b/i.test(html)) {
    add('escaped-html', 'error', 'Du HTML est affiché en texte brut (&lt;p&gt;, &lt;em&gt;)');
  }

  const openGlued = new RegExp(`(\\p{L}|\\p{N})<(?:${INLINE_TAGS})\\b`, 'iu');
  const closeGlued = new RegExp(`</(?:${INLINE_TAGS})>(\\p{L}|\\p{N})`, 'iu');
  if (openGlued.test(html) || closeGlued.test(html)) {
    add('glued-html', 'warning', 'Des mots sont collés aux balises (ex. An<em>angle</em>is)');
  }

  if (/\.[A-Z]/.test(html.replace(/<[^>]*>/g, ''))) {
    add('glued-sentence', 'warning', 'Deux phrases sont collées (ex. long.Cross-sectional)');
  }

  if (mathIsUnbalanced(html)) {
    add('broken-math', 'error', 'Une formule $ ou $$ n’est pas fermée');
  } else if (latexOutsideMath(html)) {
    add('latex-outside', 'error', 'Du LaTeX (\\frac, \\text…) est en dehors des $');
  }

  const imageProblem = brokenImages(html);
  if (imageProblem) add('broken-image', 'error', imageProblem);

  return issues;
}

export function auditQuestionDisplay(input: {
  text: string;
  explanation?: string | null;
  type?: string | null;
  answers: AuditedAnswer[];
}): DisplayIssue[] {
  const issues: DisplayIssue[] = [];

  if (!hasVisibleContent(input.text || '')) {
    issues.push({
      code: 'empty-question',
      severity: 'error',
      message: 'Énoncé vide',
      field: 'question',
    });
  } else {
    issues.push(...scanHtml(input.text, 'question'));
  }

  if (input.explanation?.trim()) {
    issues.push(...scanHtml(input.explanation, 'explanation'));
  }

  const type = (input.type || 'multiple_choice').toLowerCase();
  const isOpen = type === 'text' || type === 'text_input' || type === 'open_ended' || type === 'texte_libre';

  if (!isOpen && input.answers.length === 0) {
    issues.push({
      code: 'no-answers',
      severity: 'error',
      message: 'Aucune réponse',
      field: 'answer',
    });
  }

  if (!isOpen && input.answers.length > 0 && !input.answers.some((answer) => answer.isCorrect)) {
    issues.push({
      code: 'no-correct',
      severity: 'error',
      message: 'Aucune bonne réponse cochée',
      field: 'answer',
    });
  }

  input.answers.forEach((answer, index) => {
    const emptyText = !hasVisibleContent(answer.text || '');
    const hasImage = Boolean(answer.imageUrl && answer.imageUrl.trim());
    if (emptyText && !hasImage) {
      issues.push({
        code: 'empty-answer',
        severity: 'error',
        message: `Réponse ${index + 1} vide`,
        field: 'answer',
        answerIndex: index,
      });
    } else {
      issues.push(...scanHtml(answer.text || '', 'answer', index));
    }
    if (answer.imageUrl && /localhost|127\.0\.0\.1|^\/wp-content\/uploads\//i.test(answer.imageUrl)) {
      issues.push({
        code: 'broken-image',
        severity: 'error',
        message: `Image de la réponse ${index + 1} inaccessible`,
        field: 'answer',
        answerIndex: index,
      });
    }
    if (answer.explanation?.trim()) {
      issues.push(...scanHtml(answer.explanation, 'answer-explanation', index));
    }
  });

  return issues;
}
