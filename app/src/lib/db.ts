import Dexie, { type Table } from "dexie";
import type {
  AppSettings,
  ChatMessage,
  Chunk,
  DocumentRecord,
  Flashcard,
  Folder,
  Highlight,
  Note,
  Quiz,
  ScheduleEntry,
  Summary,
  TrueFalseSet,
} from "./types";

class StudyDatabase extends Dexie {
  folders!: Table<Folder, string>;
  documents!: Table<DocumentRecord, string>;
  chunks!: Table<Chunk, string>;
  highlights!: Table<Highlight, string>;
  chatMessages!: Table<ChatMessage, string>;
  quizzes!: Table<Quiz, string>;
  flashcards!: Table<Flashcard, string>;
  trueFalseSets!: Table<TrueFalseSet, string>;
  summaries!: Table<Summary, string>;
  notes!: Table<Note, string>;
  schedule!: Table<ScheduleEntry, string>;
  settings!: Table<AppSettings, string>;

  constructor() {
    super("etude-ia");
    this.version(1).stores({
      folders: "id, name",
      documents: "id, folderId, createdAt, lastOpenedAt",
      chunks: "id, documentId, [documentId+index], page",
      highlights: "id, documentId, createdAt",
      chatMessages: "id, createdAt",
      quizzes: "id, documentId, createdAt",
      flashcards: "id, documentId, dueDate",
      trueFalseSets: "id, documentId, createdAt",
      summaries: "id, documentId, createdAt",
      notes: "id, documentId",
      schedule: "id, day",
      settings: "id",
    });
  }
}

export const db = new StudyDatabase();

export async function getSettings(): Promise<AppSettings> {
  const existing = await db.settings.get("singleton");
  if (existing) return existing;
  const defaults: AppSettings = {
    id: "singleton",
    examDate: null,
    apiKey: null,
    model: "claude-sonnet-5",
    lastDocumentId: null,
  };
  await db.settings.put(defaults);
  return defaults;
}

export async function updateSettings(patch: Partial<AppSettings>) {
  const current = await getSettings();
  const next = { ...current, ...patch };
  await db.settings.put(next);
  return next;
}
