import Link from 'next/link';
import { prisma } from '@/lib/db';
import { auditQuestionDisplay, type DisplayIssue } from '@/lib/quiz-display-audit';
import { stripHtml } from '@/lib/utils';

export const dynamic = 'force-dynamic';

type Search = {
  courseId?: string;
  severity?: string;
  q?: string;
};

function snippet(html: string): string {
  const text = stripHtml(html || '');
  if (!text) return '—';
  return text.length > 140 ? `${text.slice(0, 140)}…` : text;
}

export default async function QuestionReviewPage({
  searchParams,
}: {
  searchParams?: Search;
}) {
  const courseId = searchParams?.courseId?.trim() || '';
  const severity = searchParams?.severity === 'error' ? 'error' : 'all';
  const query = (searchParams?.q || '').trim().toLowerCase();

  const [courses, questions] = await Promise.all([
    prisma.course.findMany({
      select: { id: true, title: true },
      orderBy: { title: 'asc' },
    }),
    prisma.question.findMany({
      where: courseId
        ? { quiz: { module: { courseId } } }
        : undefined,
      select: {
        id: true,
        text: true,
        explanation: true,
        type: true,
        order: true,
        answers: {
          select: {
            text: true,
            explanation: true,
            imageUrl: true,
            isCorrect: true,
            order: true,
          },
          orderBy: { order: 'asc' },
        },
        quiz: {
          select: {
            id: true,
            title: true,
            module: {
              select: {
                title: true,
                course: { select: { id: true, title: true } },
              },
            },
          },
        },
      },
      orderBy: [{ quizId: 'asc' }, { order: 'asc' }],
    }),
  ]);

  const indexByQuiz = new Map<string, number>();
  const rows: Array<{
    questionId: string;
    quizId: string;
    quizTitle: string;
    courseTitle: string;
    index: number;
    preview: string;
    issues: DisplayIssue[];
  }> = [];

  for (const question of questions) {
    const quizKey = question.quiz.id;
    const index = indexByQuiz.get(quizKey) ?? 0;
    indexByQuiz.set(quizKey, index + 1);
    const issues = auditQuestionDisplay({
      text: question.text,
      explanation: question.explanation,
      type: question.type,
      answers: question.answers,
    }).filter((issue) => severity === 'all' || issue.severity === 'error');

    if (issues.length === 0) continue;

    const courseTitle = question.quiz.module?.course?.title || 'Sans cours';
    const haystack = `${courseTitle} ${question.quiz.title} ${stripHtml(question.text)}`.toLowerCase();
    if (query && !haystack.includes(query)) continue;

    rows.push({
      questionId: question.id,
      quizId: question.quiz.id,
      quizTitle: question.quiz.title,
      courseTitle,
      index,
      preview: snippet(question.text),
      issues,
    });
  }

  const errorCount = rows.reduce(
    (sum, row) => sum + row.issues.filter((issue) => issue.severity === 'error').length,
    0
  );
  const warningCount = rows.reduce(
    (sum, row) => sum + row.issues.filter((issue) => issue.severity === 'warning').length,
    0
  );
  const visible = rows.slice(0, 300);

  return (
    <div className="space-y-6 text-[#eeeaf4]">
      <div>
        <h1 className="mb-2 text-4xl font-bold tracking-tight">Contrôle des questions</h1>
        <p className="max-w-3xl text-[rgba(238,234,244,0.55)]">
          Repère les questions qui s’affichent mal : HTML collé, formule non fermée, image cassée,
          énoncé vide ou réponse manquante. Ouvre la question pour la corriger.
        </p>
      </div>

      <form method="get" className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#12121f] p-4 md:flex-row md:items-end">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
          <span className="text-[rgba(238,234,244,0.55)]">Cours</span>
          <select
            name="courseId"
            defaultValue={courseId}
            className="rounded-xl border border-white/10 bg-[#0e0e1a] px-3 py-2 text-[#eeeaf4]"
          >
            <option value="">Tous les cours</option>
            {courses.map((course) => (
              <option key={course.id} value={course.id}>
                {course.title}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-[rgba(238,234,244,0.55)]">Gravité</span>
          <select
            name="severity"
            defaultValue={severity}
            className="rounded-xl border border-white/10 bg-[#0e0e1a] px-3 py-2 text-[#eeeaf4]"
          >
            <option value="all">Erreurs et avertissements</option>
            <option value="error">Erreurs seulement</option>
          </select>
        </label>
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
          <span className="text-[rgba(238,234,244,0.55)]">Recherche</span>
          <input
            name="q"
            defaultValue={searchParams?.q || ''}
            placeholder="Cours, quiz ou extrait"
            className="rounded-xl border border-white/10 bg-[#0e0e1a] px-3 py-2 text-[#eeeaf4] placeholder:text-[rgba(238,234,244,0.35)]"
          />
        </label>
        <button
          type="submit"
          className="rounded-lg bg-[#f5c14a] px-4 py-2 text-sm font-semibold text-[#0c0a00]"
        >
          Filtrer
        </button>
      </form>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-white/10 bg-[#12121f] p-4">
          <p className="text-sm text-[rgba(238,234,244,0.55)]">Questions contrôlées</p>
          <p className="mt-1 text-3xl font-bold">{questions.length}</p>
        </div>
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4">
          <p className="text-sm text-red-200">Questions à corriger</p>
          <p className="mt-1 text-3xl font-bold text-red-100">{rows.length}</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#12121f] p-4">
          <p className="text-sm text-[rgba(238,234,244,0.55)]">Erreurs / avertissements</p>
          <p className="mt-1 text-3xl font-bold">
            {errorCount}
            <span className="ml-2 text-lg font-medium text-amber-200">{warningCount}</span>
          </p>
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="rounded-2xl border border-white/10 bg-[#12121f] px-4 py-8 text-center text-[rgba(238,234,244,0.55)]">
          Aucun problème trouvé avec ces filtres.
        </p>
      ) : (
        <div className="space-y-3">
          {rows.length > visible.length && (
            <p className="text-sm text-amber-200">
              {rows.length} questions trouvées. Les 300 premières sont affichées. Filtre par cours pour le reste.
            </p>
          )}
          {visible.map((row) => (
            <article
              key={row.questionId}
              className="rounded-2xl border border-white/10 bg-[#12121f] p-4"
            >
              <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                <div className="min-w-0">
                  <p className="text-xs text-[rgba(238,234,244,0.45)]">
                    {row.courseTitle} · {row.quizTitle}
                  </p>
                  <p className="mt-1 text-sm text-[#eeeaf4]">
                    Question {row.index + 1}. {row.preview}
                  </p>
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {row.issues.map((issue, issueIndex) => (
                      <li
                        key={`${row.questionId}-${issue.code}-${issueIndex}`}
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                          issue.severity === 'error'
                            ? 'bg-red-500/15 text-red-200'
                            : 'bg-amber-500/15 text-amber-100'
                        }`}
                      >
                        {issue.message}
                      </li>
                    ))}
                  </ul>
                </div>
                <Link
                  href={`/admin/quizzes/${row.quizId}/edit?question=${row.index}#admin-question-${row.index}`}
                  className="shrink-0 rounded-lg bg-[#f5c14a] px-4 py-2 text-center text-sm font-semibold text-[#0c0a00]"
                >
                  Corriger
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
