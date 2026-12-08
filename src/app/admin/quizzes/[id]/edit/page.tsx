import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db';
import QuizForm from '@/components/Admin/QuizForm';
import PublishToFreeButton from '@/components/Admin/PublishToFreeButton';

const quizInclude = {
  module: {
    include: {
      course: true,
    },
  },
  questions: {
    include: {
      answers: true,
    },
    orderBy: {
      order: 'asc' as const,
    },
  },
};

export default async function EditQuizPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams?: { question?: string };
}) {
  const rawId = typeof params.id === 'string' ? params.id : '';
  const decodedId = decodeURIComponent(rawId);

  // Essayer d'abord par ID (cuid)
  let quiz = await prisma.quiz.findUnique({
    where: { id: decodedId },
    include: quizInclude,
  });

  // Si pas trouvé par ID, essayer par slug (exact puis variantes)
  if (!quiz) {
    quiz = await prisma.quiz.findUnique({
      where: { slug: decodedId },
      include: quizInclude,
    });
  }
  if (!quiz && decodedId.includes(' ')) {
    const slugWithHyphens = decodedId.replace(/\s+/g, '-');
    quiz = await prisma.quiz.findFirst({
      where: { slug: slugWithHyphens },
      include: quizInclude,
    });
  }
  if (!quiz) {
    const normalizedSlug = decodedId.replace(/\s+/g, '-').toLowerCase();
    quiz = await prisma.quiz.findFirst({
      where: { slug: normalizedSlug },
      include: quizInclude,
    });
  }

  if (!quiz) {
    notFound();
  }

  // Convertir au format attendu par le formulaire
  const quizData = {
    id: quiz.id,
    title: quiz.title,
    slug: quiz.slug,
    moduleId: quiz.moduleId || '',
    description: quiz.description || '',
    excerpt: quiz.excerpt || '',
    duration: quiz.duration,
    // Normaliser la difficulté : utiliser '' quand la valeur est null
    difficulty: quiz.difficulty ?? '',
    passingGrade: quiz.passingGrade,
    randomizeOrder: quiz.randomizeOrder,
    maxQuestions: quiz.maxQuestions || undefined,
    featuredImageUrl: quiz.featuredImageUrl || '',
    questions: quiz.questions.map((q) => ({
      id: q.id,
      text: q.text,
      type: q.type,
      points: q.points,
      explanation: q.explanation || '',
      timeLimit: q.timeLimit || undefined,
      order: q.order,
      answers: q.answers
        .sort((a, b) => a.order - b.order)
        .map((a) => ({
          id: a.id,
          text: a.text,
          isCorrect: a.isCorrect,
          explanation: a.explanation || '',
          imageUrl: a.imageUrl || undefined,
          order: a.order,
        })),
    })),
  };

  return (
    <div className="space-y-6 text-[#eeeaf4]">
      <div>
        <h1 className="mb-2 text-4xl font-bold tracking-tight text-[#eeeaf4]">
          Modifier le quiz
        </h1>
        <p className="text-[rgba(238,234,244,0.55)]">Modifier les informations du quiz</p>
      </div>
      <PublishToFreeButton
        quizId={quiz.id}
        quizTitle={quiz.title}
        syncPublishStatus={quiz.syncPublishStatus}
        lastSyncedAt={quiz.lastSyncedAt?.toISOString() ?? null}
        freeQuizId={quiz.freeQuizId}
      />
      <QuizForm
        initialData={quizData}
        initialOpenQuestionIndex={(() => {
          const parsed = Number(searchParams?.question);
          return Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
        })()}
      />
    </div>
  );
}
