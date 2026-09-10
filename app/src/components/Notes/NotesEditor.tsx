import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import Link from "@tiptap/extension-link";
import { Table, TableRow, TableCell, TableHeader } from "@tiptap/extension-table";
import { useEffect, useRef, useState } from "react";
import { db, getSettings } from "../../lib/db";
import { enrichNoteText } from "../../lib/claude";
import type { DocumentRecord } from "../../lib/types";

export default function NotesEditor({
  document,
  currentPage,
  onJumpToPage,
}: {
  document: DocumentRecord;
  currentPage: number;
  onJumpToPage: (page: number) => void;
}) {
  const [loaded, setLoaded] = useState(false);
  const [enriching, setEnriching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const editor = useEditor({
    extensions: [
      StarterKit,
      Placeholder.configure({ placeholder: "Prends tes notes ici… épingle des pages, enrichis-les avec l'IA." }),
      Link.configure({ openOnClick: false, autolink: false }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
    ],
    content: "",
    onUpdate: ({ editor }) => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        db.notes.put({ id: document.id, documentId: document.id, content: JSON.stringify(editor.getJSON()), updatedAt: Date.now() });
      }, 800);
    },
    editorProps: {
      handleClickOn: (_view, _pos, _node, _nodePos, event) => {
        const target = event.target as HTMLElement;
        const anchor = target.closest("a");
        const href = anchor?.getAttribute("href");
        if (href?.startsWith("#page-")) {
          onJumpToPage(Number(href.replace("#page-", "")));
          return true;
        }
        return false;
      },
    },
  });

  useEffect(() => {
    if (!editor) return;
    setLoaded(false);
    db.notes.get(document.id).then((note) => {
      if (note) {
        try {
          editor.commands.setContent(JSON.parse(note.content));
        } catch {
          editor.commands.setContent(note.content);
        }
      } else {
        editor.commands.setContent("");
      }
      setLoaded(true);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, document.id]);

  const pinCurrentPage = () => {
    if (!editor) return;
    editor
      .chain()
      .focus()
      .insertContent({
        type: "text",
        text: `📌 p.${currentPage}`,
        marks: [{ type: "link", attrs: { href: `#page-${currentPage}` } }],
      })
      .insertContent(" ")
      .run();
  };

  const enrich = async (mode: "reformuler" | "completer") => {
    if (!editor) return;
    const { from, to } = editor.state.selection;
    const selection = editor.state.doc.textBetween(from, to, " ");
    if (!selection.trim()) return;
    setEnriching(true);
    setError(null);
    try {
      const settings = await getSettings();
      if (!settings.apiKey) throw new Error("Ouvre les réglages pour renseigner ta clé API Anthropic.");
      const chunks = await db.chunks.where("documentId").equals(document.id).toArray();
      const context = chunks.slice(0, 6).map((c) => c.text).join("\n\n");
      const result = await enrichNoteText({ apiKey: settings.apiKey, model: settings.model }, selection, mode, context);
      editor.chain().focus().insertContentAt({ from, to }, result).run();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur inconnue.");
    } finally {
      setEnriching(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-3 p-6">
      <div className="flex flex-wrap items-center gap-2 border-b border-neutral-200 pb-3 dark:border-neutral-800">
        <ToolbarButton onClick={() => editor?.chain().focus().toggleBold().run()} active={editor?.isActive("bold")}>B</ToolbarButton>
        <ToolbarButton onClick={() => editor?.chain().focus().toggleItalic().run()} active={editor?.isActive("italic")}><em>I</em></ToolbarButton>
        <ToolbarButton onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()} active={editor?.isActive("heading", { level: 2 })}>H2</ToolbarButton>
        <ToolbarButton onClick={() => editor?.chain().focus().toggleBulletList().run()} active={editor?.isActive("bulletList")}>• Liste</ToolbarButton>
        <ToolbarButton onClick={() => editor?.chain().focus().toggleOrderedList().run()} active={editor?.isActive("orderedList")}>1. Liste</ToolbarButton>
        <ToolbarButton onClick={() => editor?.chain().focus().toggleCodeBlock().run()} active={editor?.isActive("codeBlock")}>{"</>"}</ToolbarButton>
        <ToolbarButton onClick={() => editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}>Tableau</ToolbarButton>
        <ToolbarButton onClick={pinCurrentPage}>📌 Épingler p.{currentPage}</ToolbarButton>
        <span className="mx-1 h-4 w-px bg-neutral-300 dark:bg-neutral-700" />
        <ToolbarButton onClick={() => enrich("reformuler")} disabled={enriching}>✨ Reformuler</ToolbarButton>
        <ToolbarButton onClick={() => enrich("completer")} disabled={enriching}>✨ Compléter</ToolbarButton>
      </div>
      {error && <p className="text-sm text-red-500">{error}</p>}
      {!loaded ? (
        <p className="text-sm text-neutral-400">Chargement des notes…</p>
      ) : (
        <EditorContent editor={editor} className="min-h-[50vh] text-sm" />
      )}
    </div>
  );
}

function ToolbarButton({
  children,
  onClick,
  active,
  disabled,
}: {
  children: React.ReactNode;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`rounded px-2 py-1 text-xs disabled:opacity-40 ${
        active ? "bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900" : "hover:bg-neutral-100 dark:hover:bg-neutral-800"
      }`}
    >
      {children}
    </button>
  );
}
