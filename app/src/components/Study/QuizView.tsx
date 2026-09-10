import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { v4 as uuid } from "uuid";
import { db, getSettings } from "../../lib/db";
import { generateQuiz } from "../../lib/claude";
import type { DocumentRecord, Quiz } from "../../lib/types";

export default function QuizView({ document }: { document: DocumentRecord }) {
  const quizzes = useLiveQuery(
    () => db.quizzes.where("documentId").equals(document.id).reverse().sortBy("createdAt"),
    [document.id],
  ) ?? [];

  const [count, setCount] = useState(5);
  const [difficulty, setDifficulty] = useState<"facile" | "moyen" | "difficile">("moyen");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);

  const active = quizzes.find((q) => q.id === activeId) ?? quizzes[0] ?? null;

  const generate = async () => {
    setBusy(true);
    setError(null);
    try {
      const settings = await getSettings();
      if (!settings.apiKey) throw new Error("Ouvre les réglages pour renseigner ta clé API Anthropic.");
      const chunks = await db.chunks.where("documentId").equals(document.id).toArray();
      const questions = await generateQuiz({ apiKey: settings.apiKey, model: settings.model }, chunks, count, difficulty);
      const quiz: Quiz = {
        id: uuid(),
        documentId: document.id,
        difficulty,
        questions,
        answers: new Array(questions.length).fill(null),
        score: null,
        createdAt: Date.now(),
        completedAt: null,
      };
      await db.quizzes.put(quiz);
      setActiveId(quiz.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur inconnue.");
    } finally {
      setBusy(false);
    }
  };

  const answer = async (quiz: Quiz, qIndex: number, optionIndex: number) => {
    if (quiz.answers[qIndex] !== null) return;
    const nextAnswers = [...quiz.answers];
    nextAnswers[qIndex] = optionIndex;
    const allAnswered = nextAnswers.every((a) => a !== null);
    const score = allAnswered
      ? nextAnswers.reduce((acc, a, i) => acc + (a === quiz.questions[i].correctIndex ? 1 : 0), 0)
      : null;
    await db.quizzes.update(quiz.id, {
      answers: nextAnswers,
      score,
      completedAt: allAnswered ? Date.now() : null,
    });
  };

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 p-6">
      <div className="flex flex-wrap items-end gap-3 rounded border border-neutral-200 p-4 dark:border-neutral-800">
        <div>
          <label className="mb-1 block text-xs text-neutral-500">Nombre de questions</label>
          <select value={count} onChange={(e) => setCount(Number(e.target.value))} className="rounded border border-neutral-300 bg-transparent px-2 py-1 text-sm dark:border-neutral-600">
            {[3, 5, 8, 10].map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs text-neutral-500">Difficulté</label>
          <select value={difficulty} onChange={(e) => setDifficulty(e.target.value as typeof difficulty)} className="rounded border border-neutral-300 bg-transparent px-2 py-1 text-sm dark:border-neutral-600">
            <option value="facile">Facile</option>
            <option value="moyen">Moyen</option>
            <option value="difficile">Difficile</option>
          </select>
        </div>
        <button onClick={generate} disabled={busy} className="ml-auto rounded bg-neutral-900 px-4 py-2 text-sm text-white disabled:opacity-40 dark:bg-neutral-100 dark:text-neutral-900">
          {busy ? "Génération…" : "Générer un quiz"}
        </button>
      </div>

      {error && <p className="text-sm text-red-500">{error}</p>}

      {quizzes.length > 0 && (
        <div className="flex flex-wrap gap-2 text-xs">
          {quizzes.map((q) => (
            <button
              key={q.id}
              onClick={() => setActiveId(q.id)}
              className={`rounded-full px-3 py-1 ${
                active?.id === q.id ? "bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900" : "bg-neutral-100 dark:bg-neutral-800"
              }`}
            >
              {new Date(q.createdAt).toLocaleDateString()} · {q.difficulty} · {q.score !== null ? `${q.score}/${q.questions.length}` : "en cours"}
            </button>
          ))}
        </div>
      )}

      {active && (
        <div className="flex flex-col gap-5">
          {active.score !== null && (
            <p className="text-center text-lg font-medium">
              Score : {active.score} / {active.questions.length}
            </p>
          )}
          {active.questions.map((q, qi) => {
            const userAnswer = active.answers[qi];
            return (
              <div key={qi} className="rounded border border-neutral-200 p-4 dark:border-neutral-800">
                <p className="mb-3 font-medium">{qi + 1}. {q.question}</p>
                <div className="flex flex-col gap-2">
                  {q.options.map((opt, oi) => {
                    const isCorrect = oi === q.correctIndex;
                    const isChosen = userAnswer === oi;
                    let style = "border-neutral-300 dark:border-neutral-600";
                    if (userAnswer !== null) {
                      if (isCorrect) style = "border-green-500 bg-green-50 dark:bg-green-950/40";
                      else if (isChosen) style = "border-red-500 bg-red-50 dark:bg-red-950/40";
                    }
                    return (
                      <button
                        key={oi}
                        disabled={userAnswer !== null}
                        onClick={() => answer(active, qi, oi)}
                        className={`rounded border px-3 py-2 text-left text-sm ${style}`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
                {userAnswer !== null && (
                  <p className="mt-2 text-sm text-neutral-500">{q.justification}</p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
