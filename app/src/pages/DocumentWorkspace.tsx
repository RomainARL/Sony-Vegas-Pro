import { useLiveQuery } from "dexie-react-hooks";
import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { v4 as uuid } from "uuid";
import { db, getSettings } from "../lib/db";
import { explainPassage } from "../lib/claude";
import PdfViewer, { type GoToRequest } from "../components/Reader/PdfViewer";
import ExplainPanel from "../components/Reader/ExplainPanel";
import ChatPanel from "../components/Chat/ChatPanel";
import QuizView from "../components/Study/QuizView";
import FlashcardsView from "../components/Study/FlashcardsView";
import TrueFalseView from "../components/Study/TrueFalseView";
import SummaryView from "../components/Study/SummaryView";
import NotesEditor from "../components/Notes/NotesEditor";
import ComingSoon from "../components/Study/ComingSoon";

const TABS = [
  { id: "lecture", label: "Lecture" },
  { id: "chat", label: "Chat" },
  { id: "resume", label: "Résumé" },
  { id: "quiz", label: "Quiz" },
  { id: "flashcards", label: "Flashcards" },
  { id: "vraifaux", label: "Vrai/Faux" },
  { id: "notes", label: "Notes" },
  { id: "video", label: "Cours vidéo" },
  { id: "audio", label: "Transcription audio" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export default function DocumentWorkspace() {
  const { id } = useParams<{ id: string }>();
  const document = useLiveQuery(() => (id ? db.documents.get(id) : undefined), [id]);
  const [tab, setTab] = useState<TabId>("lecture");
  const [goTo, setGoTo] = useState<GoToRequest | undefined>();
  const [currentPage, setCurrentPage] = useState(1);
  const [explainLoading, setExplainLoading] = useState(false);
  const [pendingExplain, setPendingExplain] = useState<{ text: string; page: number } | null>(null);
  const [explainError, setExplainError] = useState<string | null>(null);

  useEffect(() => {
    if (id) {
      db.documents.update(id, { lastOpenedAt: Date.now() });
      getSettings().then((s) => {
        if (s.lastDocumentId !== id) db.settings.update("singleton", { lastDocumentId: id });
      });
    }
  }, [id]);

  const jumpToPage = useCallback((page: number) => {
    setTab("lecture");
    setGoTo({ page, token: Date.now() });
  }, []);

  const handleExplainRequest = useCallback(
    async (text: string, page: number) => {
      if (!document) return;
      setExplainError(null);
      setPendingExplain({ text, page });
      setExplainLoading(true);
      try {
        const settings = await getSettings();
        if (!settings.apiKey) throw new Error("Ouvre les réglages pour renseigner ta clé API Anthropic.");
        const pageChunks = await db.chunks.where({ documentId: document.id, page }).toArray();
        const containing = pageChunks.find((c) => c.text.includes(text));
        const context = (containing ?? pageChunks[0])?.text ?? text;
        const explanation = await explainPassage({ apiKey: settings.apiKey, model: settings.model }, text, context, document.name);
        await db.highlights.put({ id: uuid(), documentId: document.id, page, text, explanation, createdAt: Date.now() });
      } catch (err) {
        setExplainError(err instanceof Error ? err.message : "Erreur inconnue.");
      } finally {
        setExplainLoading(false);
        setPendingExplain(null);
      }
    },
    [document],
  );

  if (id === undefined) return null;
  if (document === undefined) {
    return <div className="flex flex-1 items-center justify-center text-sm text-neutral-400">Chargement…</div>;
  }
  if (document === null) {
    return <div className="flex flex-1 items-center justify-center text-sm text-neutral-400">Document introuvable.</div>;
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div className="flex items-center gap-1 overflow-x-auto border-b border-neutral-200 px-3 py-1.5 dark:border-neutral-800">
        <h1 className="mr-3 truncate text-sm font-medium">{document.name}</h1>
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`shrink-0 rounded px-3 py-1.5 text-sm ${
              tab === t.id ? "bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900" : "text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="flex flex-1 overflow-hidden">
        {tab === "lecture" && (
          <>
            <PdfViewer file={document.file} goTo={goTo} onExplainRequest={handleExplainRequest} onVisiblePageChange={setCurrentPage} />
            <ExplainPanel documentId={document.id} loading={explainLoading} pending={pendingExplain} />
          </>
        )}
        {tab === "chat" && <ChatPanel document={document} onJumpToPage={jumpToPage} />}
        {tab === "resume" && (
          <div className="flex-1 overflow-y-auto">
            <SummaryView document={document} />
          </div>
        )}
        {tab === "quiz" && (
          <div className="flex-1 overflow-y-auto">
            <QuizView document={document} />
          </div>
        )}
        {tab === "flashcards" && (
          <div className="flex-1 overflow-y-auto">
            <FlashcardsView document={document} />
          </div>
        )}
        {tab === "vraifaux" && (
          <div className="flex-1 overflow-y-auto">
            <TrueFalseView document={document} />
          </div>
        )}
        {tab === "notes" && (
          <div className="flex-1 overflow-y-auto">
            <NotesEditor document={document} currentPage={currentPage} onJumpToPage={jumpToPage} />
          </div>
        )}
        {tab === "video" && (
          <div className="flex-1 overflow-y-auto">
            <ComingSoon
              title="Cours vidéo explicatif"
              reason="Fonctionnalité la plus lourde à développer (script IA + voix off + assemblage vidéo) : volontairement repoussée après la V1, conformément à la priorisation du cahier des charges."
            />
          </div>
        )}
        {tab === "audio" && (
          <div className="flex-1 overflow-y-auto">
            <ComingSoon
              title="Transcription audio en temps réel"
              reason="Nécessite un service de speech-to-text dédié : prévue après la consolidation du chat, des quiz, des flashcards et des notes en V1."
            />
          </div>
        )}
      </div>
      {explainError && (
        <div className="border-t border-red-200 bg-red-50 px-4 py-2 text-sm text-red-600 dark:border-red-900 dark:bg-red-950/30">
          {explainError}
        </div>
      )}
    </div>
  );
}
