import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState } from "react";
import { v4 as uuid } from "uuid";
import { db, getSettings } from "../../lib/db";
import { RetrievalIndex } from "../../lib/retrieval";
import { chatWithDocuments, ClaudeConfigError } from "../../lib/claude";
import type { ChatMessage, DocumentRecord } from "../../lib/types";

export default function ChatPanel({
  document,
  onJumpToPage,
}: {
  document: DocumentRecord;
  onJumpToPage: (page: number) => void;
}) {
  const allDocs = useLiveQuery(() => db.documents.toArray(), []) ?? [];
  const siblingDocs = useMemo(
    () => allDocs.filter((d) => (d.folderId ?? null) === (document.folderId ?? null)),
    [allDocs, document.folderId],
  );
  const otherDocs = siblingDocs.filter((d) => d.id !== document.id);

  const [selectedIds, setSelectedIds] = useState<string[]>([document.id]);
  const activeIds = useMemo(
    () => Array.from(new Set([document.id, ...selectedIds])),
    [document.id, selectedIds],
  );

  const messages = useLiveQuery(
    () => db.chatMessages.orderBy("createdAt").filter((m) => m.documentIds.includes(document.id)).toArray(),
    [document.id],
  ) ?? [];

  const chunks = useLiveQuery(
    () => db.chunks.where("documentId").anyOf(activeIds).toArray(),
    [activeIds.join(",")],
  ) ?? [];
  const docNameById = useMemo(() => {
    const map = new Map<string, string>();
    map.set(document.id, document.name);
    for (const d of siblingDocs) map.set(d.id, d.name);
    return map;
  }, [document, siblingDocs]);

  const index = useMemo(() => new RetrievalIndex(chunks), [chunks]);

  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    const question = input.trim();
    if (!question || busy) return;
    setInput("");
    setError(null);
    setBusy(true);

    const userMsg: ChatMessage = {
      id: uuid(),
      documentIds: activeIds,
      role: "user",
      content: question,
      createdAt: Date.now(),
    };
    await db.chatMessages.put(userMsg);

    try {
      const settings = await getSettings();
      if (!settings.apiKey) throw new ClaudeConfigError("Clé API manquante.");
      const topChunks = index.search(question, 6);
      const relevantChunks = topChunks.map((chunk) => ({ chunk, docName: docNameById.get(chunk.documentId) ?? "Document" }));
      const history = messages.map((m) => ({ role: m.role, content: m.content }));
      const result = await chatWithDocuments(
        { apiKey: settings.apiKey, model: settings.model },
        question,
        history,
        relevantChunks,
      );

      const citations = relevantChunks.map(({ chunk, docName }, i) => ({
        chunkId: chunk.id,
        documentId: chunk.documentId,
        page: chunk.page,
        label: `[C${i + 1}]`,
        docName,
      }));

      const assistantMsg: ChatMessage = {
        id: uuid(),
        documentIds: activeIds,
        role: "assistant",
        content: result.answer,
        citations,
        createdAt: Date.now(),
      };
      await db.chatMessages.put(assistantMsg);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur inconnue.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {otherDocs.length > 0 && (
        <div className="flex flex-wrap gap-2 border-b border-neutral-200 px-4 py-2 text-xs dark:border-neutral-800">
          <span className="text-neutral-400">Inclure aussi :</span>
          {otherDocs.map((d) => (
            <label key={d.id} className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={selectedIds.includes(d.id)}
                onChange={(e) =>
                  setSelectedIds((prev) => (e.target.checked ? [...prev, d.id] : prev.filter((id) => id !== d.id)))
                }
              />
              {d.name}
            </label>
          ))}
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4">
        {messages.length === 0 && (
          <p className="text-sm text-neutral-400">
            Pose une question sur « {document.name} ». Les réponses citeront leurs sources par page.
          </p>
        )}
        <div className="flex flex-col gap-4">
          {messages.map((m) => (
            <div key={m.id} className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${
              m.role === "user"
                ? "ml-auto bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900"
                : "bg-neutral-100 dark:bg-neutral-800"
            }`}>
              <RenderedMessage message={m} onJumpToPage={onJumpToPage} />
            </div>
          ))}
        </div>
        {error && <p className="mt-3 text-sm text-red-500">{error}</p>}
      </div>

      <div className="flex gap-2 border-t border-neutral-200 p-3 dark:border-neutral-800">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && send()}
          placeholder="Poser une question sur le document…"
          className="min-w-0 flex-1 rounded border border-neutral-300 bg-transparent px-3 py-2 text-sm dark:border-neutral-600"
        />
        <button
          onClick={send}
          disabled={busy}
          className="rounded bg-neutral-900 px-4 py-2 text-sm text-white disabled:opacity-40 dark:bg-neutral-100 dark:text-neutral-900"
        >
          {busy ? "…" : "Envoyer"}
        </button>
      </div>
    </div>
  );
}

function RenderedMessage({
  message,
  onJumpToPage,
}: {
  message: ChatMessage;
  onJumpToPage: (page: number) => void;
}) {
  if (message.role === "user" || !message.citations?.length) {
    return <p className="whitespace-pre-wrap">{message.content}</p>;
  }
  const parts = message.content.split(/(\[C\d+\])/g);
  return (
    <p className="whitespace-pre-wrap">
      {parts.map((part, i) => {
        const citation = message.citations!.find((c) => c.label === part);
        if (!citation) return <span key={i}>{part}</span>;
        return (
          <button
            key={i}
            onClick={() => onJumpToPage(citation.page)}
            className="mx-0.5 rounded bg-blue-100 px-1 text-xs font-medium text-blue-700 hover:bg-blue-200 dark:bg-blue-900/50 dark:text-blue-300"
            title={`Aller à la page ${citation.page}`}
          >
            p.{citation.page}
          </button>
        );
      })}
    </p>
  );
}
