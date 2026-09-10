import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { v4 as uuid } from "uuid";
import { db, getSettings } from "../../lib/db";
import { generateTrueFalse } from "../../lib/claude";
import type { DocumentRecord, TrueFalseSet } from "../../lib/types";

export default function TrueFalseView({ document }: { document: DocumentRecord }) {
  const sets = useLiveQuery(
    () => db.trueFalseSets.where("documentId").equals(document.id).reverse().sortBy("createdAt"),
    [document.id],
  ) ?? [];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [revealedIndex, setRevealedIndex] = useState<Record<number, boolean>>({});
  const [choice, setChoice] = useState<Record<number, boolean>>({});

  const active = sets.find((s) => s.id === activeId) ?? sets[0] ?? null;

  const generate = async () => {
    setBusy(true);
    setError(null);
    try {
      const settings = await getSettings();
      if (!settings.apiKey) throw new Error("Ouvre les réglages pour renseigner ta clé API Anthropic.");
      const chunks = await db.chunks.where("documentId").equals(document.id).toArray();
      const items = await generateTrueFalse({ apiKey: settings.apiKey, model: settings.model }, chunks, 8);
      const set: TrueFalseSet = { id: uuid(), documentId: document.id, items, createdAt: Date.now() };
      await db.trueFalseSets.put(set);
      setActiveId(set.id);
      setRevealedIndex({});
      setChoice({});
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur inconnue.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-6 p-6">
      <div className="flex items-center gap-3 rounded border border-neutral-200 p-4 dark:border-neutral-800">
        <p className="text-sm text-neutral-500">Format rapide pour une révision de 5 minutes.</p>
        <button onClick={generate} disabled={busy} className="ml-auto rounded bg-neutral-900 px-4 py-2 text-sm text-white disabled:opacity-40 dark:bg-neutral-100 dark:text-neutral-900">
          {busy ? "Génération…" : "Générer une série"}
        </button>
      </div>

      {error && <p className="text-sm text-red-500">{error}</p>}

      {sets.length > 1 && (
        <div className="flex flex-wrap gap-2 text-xs">
          {sets.map((s) => (
            <button
              key={s.id}
              onClick={() => {
                setActiveId(s.id);
                setRevealedIndex({});
                setChoice({});
              }}
              className={`rounded-full px-3 py-1 ${
                active?.id === s.id ? "bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900" : "bg-neutral-100 dark:bg-neutral-800"
              }`}
            >
              {new Date(s.createdAt).toLocaleString()}
            </button>
          ))}
        </div>
      )}

      {active && (
        <ul className="flex flex-col gap-3">
          {active.items.map((item, i) => {
            const revealed = revealedIndex[i];
            const chosen = choice[i];
            return (
              <li key={i} className="rounded border border-neutral-200 p-4 dark:border-neutral-800">
                <p className="mb-3">{item.statement}</p>
                {!revealed ? (
                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        setChoice((c) => ({ ...c, [i]: true }));
                        setRevealedIndex((r) => ({ ...r, [i]: true }));
                      }}
                      className="rounded border border-neutral-300 px-4 py-1.5 text-sm dark:border-neutral-600"
                    >
                      Vrai
                    </button>
                    <button
                      onClick={() => {
                        setChoice((c) => ({ ...c, [i]: false }));
                        setRevealedIndex((r) => ({ ...r, [i]: true }));
                      }}
                      className="rounded border border-neutral-300 px-4 py-1.5 text-sm dark:border-neutral-600"
                    >
                      Faux
                    </button>
                  </div>
                ) : (
                  <div className={`rounded p-2 text-sm ${chosen === item.isTrue ? "bg-green-50 dark:bg-green-950/40" : "bg-red-50 dark:bg-red-950/40"}`}>
                    <p className="font-medium">{item.isTrue ? "Vrai" : "Faux"} — {chosen === item.isTrue ? "bonne réponse" : "raté"}</p>
                    <p className="text-neutral-600 dark:text-neutral-300">{item.justification}</p>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
