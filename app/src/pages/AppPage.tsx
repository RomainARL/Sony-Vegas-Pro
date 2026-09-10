import { useState } from "react";
import { Route, Routes } from "react-router-dom";
import Sidebar from "../components/Layout/Sidebar";
import SettingsModal from "../components/Settings/SettingsModal";
import DropZone from "../components/Documents/DropZone";
import DocumentWorkspace from "./DocumentWorkspace";
import { useNavigate } from "react-router-dom";

function EmptyState() {
  const navigate = useNavigate();
  return (
    <div className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
      <h1 className="text-xl font-medium">Aucun document ouvert</h1>
      <p className="text-sm text-neutral-500">
        Importe un PDF pour commencer : chat avec le document, quiz, flashcards, résumé et notes.
      </p>
      <div className="w-full">
        <DropZone folderId={null} onImported={(id) => navigate(`/app/document/${id}`)} />
      </div>
    </div>
  );
}

export default function AppPage() {
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <div className="flex h-screen">
      <Sidebar />
      <div className="flex flex-1 flex-col">
        <div className="flex items-center justify-end border-b border-neutral-200 px-4 py-2 dark:border-neutral-800">
          <button
            onClick={() => setSettingsOpen(true)}
            className="text-sm text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"
          >
            ⚙ Réglages
          </button>
        </div>
        <Routes>
          <Route path="/" element={<EmptyState />} />
          <Route path="/document/:id/*" element={<DocumentWorkspace />} />
        </Routes>
      </div>
      {settingsOpen && <SettingsModal onClose={() => setSettingsOpen(false)} />}
    </div>
  );
}
