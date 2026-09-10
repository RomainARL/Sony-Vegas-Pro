import { useRef, useState } from "react";
import { importPdfFile } from "../../lib/importDocument";

export default function DropZone({
  folderId,
  onImported,
}: {
  folderId: string | null;
  onImported?: (documentId: string) => void;
}) {
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      let lastId: string | undefined;
      for (const file of Array.from(files)) {
        if (!file.type.includes("pdf") && !file.name.toLowerCase().endsWith(".pdf")) continue;
        const record = await importPdfFile(file, folderId);
        lastId = record.id;
      }
      if (lastId) onImported?.(lastId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Échec de l'import.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        void handleFiles(e.dataTransfer.files);
      }}
      onClick={() => inputRef.current?.click()}
      className={`cursor-pointer rounded-lg border-2 border-dashed p-4 text-center text-sm transition ${
        dragging
          ? "border-blue-400 bg-blue-50 dark:bg-blue-950/30"
          : "border-neutral-300 text-neutral-500 dark:border-neutral-700"
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf"
        multiple
        className="hidden"
        onChange={(e) => void handleFiles(e.target.files)}
      />
      {busy ? "Import en cours…" : "Glisser un PDF ici, ou cliquer pour choisir un fichier"}
      {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
    </div>
  );
}
