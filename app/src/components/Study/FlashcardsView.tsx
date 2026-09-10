import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import { v4 as uuid } from "uuid";
import { db, getSettings } from "../../lib/db";
import { generateFlashcards } from "../../lib/claude";
import { createFlashcard, isDue, reviewCard, type ReviewGrade } from "../../lib/sm2";
import type { DocumentRecord, Flashcard } from "../../lib/types";

export default function FlashcardsView({ document }: { document: DocumentRecord }) {
  const cards = useLiveQuery(() => db.flashcards.where("documentId").equals(document.id).toArray(), [document.id]) ?? [];
  const [count, setCount] = useState(10);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<"list" | "review">("list");
  const [reviewIndex, setReviewIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const dueCards = cards.filter(isDue);

  const generate = async () => {
    setBusy(true);
    setError(null);
    try {
      const settings = await getSettings();
      if (!settings.apiKey) throw new Error("Ouvre les réglages pour renseigner ta clé API Anthropic.");
      const chunks = await db.chunks.where("documentId").equals(document.id).toArray();
      const raw = await generateFlashcards({ apiKey: settings.apiKey, model: settings.model }, chunks, count);
      const newCards = raw.map((c) => createFlashcard({ id: uuid(), documentId: document.id, front: c.front, back: c.back, createdAt: Date.now() }));
      await db.flashcards.bulkPut(newCards);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur inconnue.");
    } finally {
      setBusy(false);
    }
  };

  const startReview = () => {
    setReviewIndex(0);
    setRevealed(false);
    setMode("review");
  };

  const grade = async (g: ReviewGrade) => {
    const card = dueCards[reviewIndex];
    if (!card) return;
    await db.flashcards.put(reviewCard(card, g));
    setRevealed(false);
    if (reviewIndex + 1 >= dueCards.length) setMode("list");
    else setReviewIndex((i) => i + 1);
  };

  useEffect(() => {
    if (mode === "review" && !dueCards[reviewIndex]) setMode("list");
  }, [mode, reviewIndex, dueCards]);

  if (mode === "review") {
    const card = dueCards[reviewIndex];
    if (!card) return null;
    return (
      <div className="mx-auto flex max-w-xl flex-col items-center gap-6 p-6">
        <p className="text-sm text-neutral-400">
          Carte {reviewIndex + 1} / {dueCards.length}
        </p>
        <div
          onClick={() => setRevealed((r) => !r)}
          className="flex min-h-[200px] w-full cursor-pointer flex-col items-center justify-center rounded-lg border border-neutral-300 p-6 text-center dark:border-neutral-600"
        >
          <p className="text-lg">{card.front}</p>
          {revealed && (
            <>
              <hr className="my-4 w-full border-neutral-200 dark:border-neutral-700" />
              <p className="text-neutral-600 dark:text-neutral-300">{card.back}</p>
            </>
          )}
          {!revealed && <p className="mt-3 text-xs text-neutral-400">(cliquer pour révéler)</p>}
        </div>
        {revealed && (
          <div className="grid w-full grid-cols-4 gap-2">
            <button onClick={() => grade("again")} className="rounded bg-red-100 py-2 text-sm text-red-700 dark:bg-red-950/50 dark:text-red-300">Encore</button>
            <button onClick={() => grade("hard")} className="rounded bg-orange-100 py-2 text-sm text-orange-700 dark:bg-orange-950/50 dark:text-orange-300">Difficile</button>
            <button onClick={() => grade("good")} className="rounded bg-green-100 py-2 text-sm text-green-700 dark:bg-green-950/50 dark:text-green-300">Bien</button>
            <button onClick={() => grade("easy")} className="rounded bg-blue-100 py-2 text-sm text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">Facile</button>
          </div>
        )}
        <button onClick={() => setMode("list")} className="text-xs text-neutral-400 underline decoration-dotted">
          Quitter la révision
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 p-6">
      <div className="flex flex-wrap items-end gap-3 rounded border border-neutral-200 p-4 dark:border-neutral-800">
        <div>
          <label className="mb-1 block text-xs text-neutral-500">Nombre de cartes</label>
          <select value={count} onChange={(e) => setCount(Number(e.target.value))} className="rounded border border-neutral-300 bg-transparent px-2 py-1 text-sm dark:border-neutral-600">
            {[5, 10, 20, 30].map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </div>
        <button onClick={generate} disabled={busy} className="rounded bg-neutral-900 px-4 py-2 text-sm text-white disabled:opacity-40 dark:bg-neutral-100 dark:text-neutral-900">
          {busy ? "Génération…" : "Générer des flashcards"}
        </button>
        <button
          onClick={startReview}
          disabled={dueCards.length === 0}
          className="ml-auto rounded border border-neutral-300 px-4 py-2 text-sm disabled:opacity-40 dark:border-neutral-600"
        >
          Réviser ({dueCards.length} à revoir)
        </button>
      </div>

      {error && <p className="text-sm text-red-500">{error}</p>}

      <ul className="flex flex-col gap-2">
        {cards.map((c) => (
          <FlashcardRow key={c.id} card={c} editing={editingId === c.id} onEdit={() => setEditingId(c.id)} onDoneEditing={() => setEditingId(null)} />
        ))}
      </ul>
      {cards.length === 0 && <p className="text-sm text-neutral-400">Aucune flashcard pour l'instant.</p>}
    </div>
  );
}

function FlashcardRow({
  card,
  editing,
  onEdit,
  onDoneEditing,
}: {
  card: Flashcard;
  editing: boolean;
  onEdit: () => void;
  onDoneEditing: () => void;
}) {
  const [front, setFront] = useState(card.front);
  const [back, setBack] = useState(card.back);

  if (editing) {
    return (
      <li className="rounded border border-neutral-300 p-3 dark:border-neutral-600">
        <input value={front} onChange={(e) => setFront(e.target.value)} className="mb-2 w-full rounded border border-neutral-300 bg-transparent px-2 py-1 text-sm dark:border-neutral-600" />
        <textarea value={back} onChange={(e) => setBack(e.target.value)} className="mb-2 w-full rounded border border-neutral-300 bg-transparent px-2 py-1 text-sm dark:border-neutral-600" />
        <div className="flex justify-end gap-2">
          <button
            onClick={async () => {
              await db.flashcards.update(card.id, { front, back });
              onDoneEditing();
            }}
            className="rounded bg-neutral-900 px-3 py-1 text-xs text-white dark:bg-neutral-100 dark:text-neutral-900"
          >
            Enregistrer
          </button>
          <button onClick={() => db.flashcards.delete(card.id)} className="rounded border border-red-300 px-3 py-1 text-xs text-red-600">
            Supprimer
          </button>
        </div>
      </li>
    );
  }

  return (
    <li onClick={onEdit} className="cursor-pointer rounded border border-neutral-200 p-3 text-sm hover:border-neutral-400 dark:border-neutral-800">
      <p className="font-medium">{card.front}</p>
      <p className="text-neutral-500">{card.back}</p>
      <p className="mt-1 text-xs text-neutral-400">{isDue(card) ? "à revoir" : `prochaine révision le ${new Date(card.dueDate).toLocaleDateString()}`}</p>
    </li>
  );
}
