import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { v4 as uuid } from "uuid";
import DropZone from "../Documents/DropZone";
import { db } from "../../lib/db";
import type { Folder } from "../../lib/types";

export default function Sidebar() {
  const navigate = useNavigate();
  const { id: activeId } = useParams();
  const folders = useLiveQuery(() => db.folders.toArray(), []) ?? [];
  const documents = useLiveQuery(() => db.documents.orderBy("lastOpenedAt").reverse().toArray(), []) ?? [];
  const [newFolderName, setNewFolderName] = useState("");
  const [addingTo, setAddingTo] = useState<string | null>(null);

  const addFolder = async () => {
    const name = newFolderName.trim();
    if (!name) return;
    const folder: Folder = { id: uuid(), name, createdAt: Date.now() };
    await db.folders.put(folder);
    setNewFolderName("");
  };

  const removeFolder = async (id: string) => {
    await db.transaction("rw", db.folders, db.documents, async () => {
      await db.documents.where("folderId").equals(id).modify({ folderId: null });
      await db.folders.delete(id);
    });
  };

  const groups: { folder: Folder | null; docs: typeof documents }[] = [
    ...folders.map((folder) => ({ folder, docs: documents.filter((d) => d.folderId === folder.id) })),
    { folder: null, docs: documents.filter((d) => !d.folderId || !folders.some((f) => f.id === d.folderId)) },
  ];

  return (
    <aside className="flex h-screen w-72 shrink-0 flex-col gap-4 overflow-y-auto border-r border-neutral-200 p-4 dark:border-neutral-800">
      <Link to="/" className="text-sm font-medium text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200">
        ← Accueil
      </Link>

      <div className="flex gap-2">
        <input
          value={newFolderName}
          onChange={(e) => setNewFolderName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addFolder()}
          placeholder="Nouvelle matière (ex : UE1)"
          className="min-w-0 flex-1 rounded border border-neutral-300 bg-transparent px-2 py-1 text-sm dark:border-neutral-600"
        />
        <button onClick={addFolder} className="rounded bg-neutral-900 px-2 text-sm text-white dark:bg-neutral-100 dark:text-neutral-900">
          +
        </button>
      </div>

      {groups.map(({ folder, docs }) => (
        <div key={folder?.id ?? "root"}>
          <div className="mb-1 flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
              {folder ? folder.name : "Sans dossier"}
            </p>
            {folder && (
              <button onClick={() => removeFolder(folder.id)} className="text-neutral-400 hover:text-red-500" title="Supprimer le dossier">
                ×
              </button>
            )}
          </div>
          <ul className="flex flex-col gap-0.5">
            {docs.map((doc) => (
              <li key={doc.id}>
                <button
                  onClick={() => {
                    db.documents.update(doc.id, { lastOpenedAt: Date.now() });
                    navigate(`/app/document/${doc.id}`);
                  }}
                  className={`w-full truncate rounded px-2 py-1 text-left text-sm ${
                    activeId === doc.id
                      ? "bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900"
                      : "hover:bg-neutral-100 dark:hover:bg-neutral-800"
                  }`}
                  title={doc.name}
                >
                  {doc.name}
                </button>
              </li>
            ))}
          </ul>
          {addingTo === (folder?.id ?? "root") ? (
            <div className="mt-1">
              <DropZone
                folderId={folder?.id ?? null}
                onImported={(docId) => {
                  setAddingTo(null);
                  navigate(`/app/document/${docId}`);
                }}
              />
            </div>
          ) : (
            <button
              onClick={() => setAddingTo(folder?.id ?? "root")}
              className="mt-1 text-xs text-neutral-400 underline decoration-dotted hover:text-neutral-600"
            >
              + importer un PDF
            </button>
          )}
        </div>
      ))}
    </aside>
  );
}
