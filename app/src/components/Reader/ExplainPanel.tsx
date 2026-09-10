import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../../lib/db";

export default function ExplainPanel({
  documentId,
  loading,
  pending,
}: {
  documentId: string;
  loading: boolean;
  pending: { text: string; page: number } | null;
}) {
  const highlights = useLiveQuery(
    () => db.highlights.where("documentId").equals(documentId).reverse().sortBy("createdAt"),
    [documentId],
  ) ?? [];

  return (
    <div className="flex w-96 shrink-0 flex-col overflow-y-auto border-l border-neutral-200 p-4 dark:border-neutral-800">
      <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-neutral-500">Explications</h3>
      {loading && pending && (
        <div className="mb-3 animate-pulse rounded border border-neutral-200 p-3 text-sm dark:border-neutral-700">
          <p className="mb-1 italic text-neutral-500">« {pending.text.slice(0, 120)}{pending.text.length > 120 ? "…" : ""} »</p>
          <p className="text-neutral-400">Génération de l'explication…</p>
        </div>
      )}
      {highlights.length === 0 && !loading && (
        <p className="text-sm text-neutral-400">
          Sélectionne un passage dans le document puis clique sur « Expliquer » pour voir apparaître une explication ici.
        </p>
      )}
      <ul className="flex flex-col gap-3">
        {highlights.map((h) => (
          <li key={h.id} className="rounded border border-neutral-200 p-3 text-sm dark:border-neutral-700">
            <p className="mb-2 border-l-2 border-amber-400 pl-2 italic text-neutral-500">
              p.{h.page} — « {h.text.slice(0, 140)}{h.text.length > 140 ? "…" : ""} »
            </p>
            <p className="whitespace-pre-wrap">{h.explanation}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
