import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { v4 as uuid } from "uuid";
import { db, getSettings } from "../../lib/db";
import { summarizeDocument } from "../../lib/claude";
import type { DocumentRecord, Summary } from "../../lib/types";

export default function SummaryView({ document }: { document: DocumentRecord }) {
  const summaries = useLiveQuery(
    () => db.summaries.where("documentId").equals(document.id).reverse().sortBy("createdAt"),
    [document.id],
  ) ?? [];
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const generate = async () => {
    setBusy(true);
    setError(null);
    setProgress(null);
    try {
      const settings = await getSettings();
      if (!settings.apiKey) throw new Error("Ouvre les réglages pour renseigner ta clé API Anthropic.");
      const chunks = await db.chunks.where("documentId").equals(document.id).toArray();
      const result = await summarizeDocument({ apiKey: settings.apiKey, model: settings.model }, chunks, (done, total) =>
        setProgress(`Résumé des sections (${done}/${total})…`),
      );
      const record: Summary = { id: uuid(), documentId: document.id, summary: result.summary, keyPoints: result.keyPoints, createdAt: Date.now() };
      await db.summaries.put(record);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur inconnue.");
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const latest = summaries[0];

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 p-6">
      <button onClick={generate} disabled={busy} className="self-start rounded bg-neutral-900 px-4 py-2 text-sm text-white disabled:opacity-40 dark:bg-neutral-100 dark:text-neutral-900">
        {busy ? progress ?? "Génération…" : "Générer le résumé"}
      </button>
      {error && <p className="text-sm text-red-500">{error}</p>}

      {latest ? (
        <div className="flex flex-col gap-4">
          <div>
            <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-neutral-500">Résumé</h3>
            <p className="whitespace-pre-wrap text-sm leading-relaxed">{latest.summary}</p>
          </div>
          <div>
            <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-neutral-500">
              Points à fort enjeu d'examen <span className="normal-case text-neutral-400">(aide, pas une garantie)</span>
            </h3>
            <ul className="flex flex-col gap-1.5">
              {latest.keyPoints.map((p, i) => (
                <li key={i} className="rounded border-l-2 border-amber-400 bg-amber-50 px-3 py-1.5 text-sm dark:bg-amber-950/20">
                  {p}
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : (
        !busy && <p className="text-sm text-neutral-400">Pas encore de résumé généré pour ce document.</p>
      )}
    </div>
  );
}
