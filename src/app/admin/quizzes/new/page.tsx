import QuizForm from '@/components/Admin/QuizForm';

export default function NewQuizPage() {
  return (
    <div className="space-y-6 text-[#eeeaf4]">
      <div>
        <h1 className="mb-2 text-4xl font-bold tracking-tight text-[#eeeaf4]">
          Nouveau quiz
        </h1>
        <p className="text-[rgba(238,234,244,0.55)]">Remplissez le formulaire pour créer un quiz</p>
      </div>
      <QuizForm />
    </div>
  );
}
