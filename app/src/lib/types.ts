export interface Folder {
  id: string;
  name: string;
  createdAt: number;
}

export interface DocumentRecord {
  id: string;
  folderId: string | null;
  name: string;
  kind: "pdf";
  pageCount: number;
  file: Blob;
  createdAt: number;
  lastOpenedAt: number;
}

export interface Chunk {
  id: string;
  documentId: string;
  index: number;
  page: number;
  text: string;
  /** Approximate bounding box on the page, in PDF user-space units, for scroll/highlight. */
  rect: { x: number; y: number; width: number; height: number } | null;
}

export interface Highlight {
  id: string;
  documentId: string;
  page: number;
  text: string;
  explanation: string;
  createdAt: number;
}

export interface ChatMessage {
  id: string;
  documentIds: string[];
  role: "user" | "assistant";
  content: string;
  citations?: { chunkId: string; documentId: string; page: number; label: string }[];
  createdAt: number;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  justification: string;
}

export interface Quiz {
  id: string;
  documentId: string;
  difficulty: "facile" | "moyen" | "difficile";
  questions: QuizQuestion[];
  answers: (number | null)[];
  score: number | null;
  createdAt: number;
  completedAt: number | null;
}

export interface Flashcard {
  id: string;
  documentId: string;
  front: string;
  back: string;
  interval: number;
  easeFactor: number;
  repetitions: number;
  dueDate: number;
  createdAt: number;
}

export interface TrueFalseItem {
  statement: string;
  isTrue: boolean;
  justification: string;
}

export interface TrueFalseSet {
  id: string;
  documentId: string;
  items: TrueFalseItem[];
  createdAt: number;
}

export interface Summary {
  id: string;
  documentId: string;
  summary: string;
  keyPoints: string[];
  createdAt: number;
}

export interface Note {
  id: string;
  documentId: string;
  content: string; // Tiptap JSON serialized as string
  updatedAt: number;
}

export interface ScheduleEntry {
  id: string;
  day: number; // 0 = Monday .. 6 = Sunday
  startTime: string; // "HH:MM"
  endTime: string; // "HH:MM"
  label: string;
}

export interface AppSettings {
  id: "singleton";
  examDate: string | null; // ISO date
  apiKey: string | null;
  model: string;
  lastDocumentId: string | null;
}
