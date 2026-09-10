import type { Chunk, QuizQuestion, TrueFalseItem } from "./types";

/**
 * Thin client for the Anthropic Messages API, called directly from the browser.
 * This app is for personal use only (see cahier des charges): the API key is
 * entered by the user, kept in local IndexedDB/localStorage, and never sent
 * anywhere except https://api.anthropic.com.
 */

export class ClaudeConfigError extends Error {}
export class ClaudeApiError extends Error {}

export interface ClaudeCallOptions {
  apiKey: string;
  model: string;
  maxTokens?: number;
}

async function callClaude(
  opts: ClaudeCallOptions,
  system: string,
  userContent: string,
): Promise<string> {
  if (!opts.apiKey) {
    throw new ClaudeConfigError(
      "Aucune clé API configurée. Ouvre les réglages pour renseigner ta clé Anthropic.",
    );
  }
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": opts.apiKey,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true",
    },
    body: JSON.stringify({
      model: opts.model,
      max_tokens: opts.maxTokens ?? 2048,
      system,
      messages: [{ role: "user", content: userContent }],
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new ClaudeApiError(`Erreur API Claude (${res.status}) : ${body.slice(0, 300)}`);
  }
  const data = await res.json();
  const text = data.content?.filter((b: { type: string }) => b.type === "text")
    .map((b: { text: string }) => b.text)
    .join("\n");
  if (!text) throw new ClaudeApiError("Réponse vide de l'API Claude.");
  return text;
}

function extractJson(text: string): string {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return fenced[1].trim();
  const start = text.indexOf("{");
  const startArr = text.indexOf("[");
  const first = start === -1 ? startArr : startArr === -1 ? start : Math.min(start, startArr);
  if (first === -1) return text.trim();
  const lastCurly = text.lastIndexOf("}");
  const lastSquare = text.lastIndexOf("]");
  const last = Math.max(lastCurly, lastSquare);
  return text.slice(first, last + 1).trim();
}

async function callClaudeJSON<T>(
  opts: ClaudeCallOptions,
  system: string,
  userContent: string,
  validate: (value: unknown) => T,
): Promise<T> {
  let lastError = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const prompt =
      attempt === 0
        ? userContent
        : `${userContent}\n\nTa précédente réponse n'était pas un JSON valide (${lastError}). Réponds uniquement avec un JSON valide, sans texte autour.`;
    const text = await callClaude(opts, system, prompt);
    try {
      const json = JSON.parse(extractJson(text));
      return validate(json);
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }
  throw new ClaudeApiError(`Impossible d'obtenir un JSON valide : ${lastError}`);
}

function formatChunkLabel(chunk: Chunk, docName: string, index: number): string {
  return `[C${index + 1}] (${docName}, p.${chunk.page})`;
}

// ---------- 2. Surlignage → explication ----------

export async function explainPassage(
  opts: ClaudeCallOptions,
  passage: string,
  surroundingContext: string,
  documentName: string,
): Promise<string> {
  const system =
    "Tu es un tuteur pédagogique qui aide un étudiant à réviser pour un examen. " +
    "Explique le passage sélectionné de façon claire et concise, en t'appuyant sur le contexte du document fourni. " +
    "Donne des exemples concrets si utile. Réponds en français, sans préambule inutile.";
  const user = `Document : "${documentName}"

Contexte environnant :
"""
${surroundingContext}
"""

Passage sélectionné à expliquer :
"""
${passage}
"""

Explique ce passage à un étudiant qui prépare son examen.`;
  return callClaude(opts, system, user);
}

// ---------- 3. Chat RAG avec citations ----------

export interface ChatAnswer {
  answer: string;
  usedLabels: string[];
}

export async function chatWithDocuments(
  opts: ClaudeCallOptions,
  question: string,
  history: { role: "user" | "assistant"; content: string }[],
  relevantChunks: { chunk: Chunk; docName: string }[],
): Promise<ChatAnswer> {
  const context = relevantChunks
    .map(({ chunk, docName }, i) => `${formatChunkLabel(chunk, docName, i)}\n${chunk.text}`)
    .join("\n\n---\n\n");

  const system =
    "Tu es un assistant de révision qui répond UNIQUEMENT à partir des extraits de document fournis. " +
    "Si la réponse ne se trouve pas dans les extraits, dis-le clairement plutôt que d'inventer. " +
    "Cite tes sources en utilisant les repères entre crochets fournis, par exemple [C1], à la fin des phrases concernées. " +
    "Réponds en français.";

  const historyText = history
    .slice(-6)
    .map((m) => `${m.role === "user" ? "Étudiant" : "Assistant"}: ${m.content}`)
    .join("\n");

  const user = `Extraits du document disponibles :
${context}

${historyText ? `Historique récent :\n${historyText}\n` : ""}
Question de l'étudiant : ${question}`;

  const text = await callClaude(opts, system, user);
  const usedLabels = Array.from(new Set(Array.from(text.matchAll(/\[C(\d+)\]/g)).map((m) => m[0])));
  return { answer: text, usedLabels };
}

// ---------- 4. Quiz ----------

function isQuizQuestionArray(value: unknown): QuizQuestion[] {
  if (!Array.isArray(value)) throw new Error("attendu un tableau");
  return value.map((raw) => {
    const q = raw as Record<string, unknown>;
    if (
      typeof q.question !== "string" ||
      !Array.isArray(q.options) ||
      q.options.length !== 4 ||
      typeof q.correctIndex !== "number" ||
      typeof q.justification !== "string"
    ) {
      throw new Error("forme de question invalide");
    }
    return q as unknown as QuizQuestion;
  });
}

export async function generateQuiz(
  opts: ClaudeCallOptions,
  chunks: Chunk[],
  count: number,
  difficulty: "facile" | "moyen" | "difficile",
): Promise<QuizQuestion[]> {
  const difficultyPrompt = {
    facile: "questions de rappel simple sur des faits directement présents dans le texte",
    moyen: "questions demandant de relier ou d'appliquer deux notions du texte",
    difficile: "questions nécessitant de comparer, déduire ou appliquer plusieurs notions du texte à un cas nouveau",
  }[difficulty];

  const system =
    "Tu génères des QCM de révision à partir d'un contenu de cours. " +
    "Réponds STRICTEMENT avec un JSON: un tableau d'objets {question, options (4 chaînes), correctIndex (0-3), justification}. " +
    "Aucun texte hors du JSON.";
  const user = `Contenu du document :
"""
${chunks.map((c) => c.text).join("\n\n")}
"""

Génère ${count} questions de niveau "${difficulty}" (${difficultyPrompt}), au format JSON demandé, en français, la justification expliquant pourquoi la bonne réponse est correcte.`;

  return callClaudeJSON(opts, system, user, isQuizQuestionArray);
}

// ---------- 5. Flashcards ----------

interface RawFlashcard {
  front: string;
  back: string;
}

function isFlashcardArray(value: unknown): RawFlashcard[] {
  if (!Array.isArray(value)) throw new Error("attendu un tableau");
  return value.map((raw) => {
    const c = raw as Record<string, unknown>;
    if (typeof c.front !== "string" || typeof c.back !== "string") {
      throw new Error("forme de carte invalide");
    }
    return c as unknown as RawFlashcard;
  });
}

export async function generateFlashcards(
  opts: ClaudeCallOptions,
  chunks: Chunk[],
  count: number,
): Promise<RawFlashcard[]> {
  const system =
    "Tu génères des flashcards de révision (recto/verso) à partir d'un contenu de cours, " +
    "en ciblant les définitions, dates, mécanismes et formules importants. " +
    "Réponds STRICTEMENT avec un JSON: un tableau d'objets {front, back}. Aucun texte hors du JSON.";
  const user = `Contenu du document :
"""
${chunks.map((c) => c.text).join("\n\n")}
"""

Génère ${count} flashcards en français, au format JSON demandé. Le recto est une question ou un terme, le verso la réponse concise.`;

  return callClaudeJSON(opts, system, user, isFlashcardArray);
}

// ---------- 7. Vrai ou Faux ----------

function isTrueFalseArray(value: unknown): TrueFalseItem[] {
  if (!Array.isArray(value)) throw new Error("attendu un tableau");
  return value.map((raw) => {
    const i = raw as Record<string, unknown>;
    if (typeof i.statement !== "string" || typeof i.isTrue !== "boolean" || typeof i.justification !== "string") {
      throw new Error("forme d'item invalide");
    }
    return i as unknown as TrueFalseItem;
  });
}

export async function generateTrueFalse(
  opts: ClaudeCallOptions,
  chunks: Chunk[],
  count: number,
): Promise<TrueFalseItem[]> {
  const system =
    "Tu génères des affirmations vraies ou fausses pour une révision rapide, à partir d'un contenu de cours. " +
    "Réponds STRICTEMENT avec un JSON: un tableau d'objets {statement, isTrue (booléen), justification (courte)}. Aucun texte hors du JSON.";
  const user = `Contenu du document :
"""
${chunks.map((c) => c.text).join("\n\n")}
"""

Génère ${count} affirmations en français (mélange de vraies et de fausses), au format JSON demandé.`;

  return callClaudeJSON(opts, system, user, isTrueFalseArray);
}

// ---------- 6. Résumé + points clés (map-reduce) ----------

async function summarizeChunkGroup(opts: ClaudeCallOptions, text: string): Promise<string> {
  const system = "Tu résumes un extrait de cours de façon condensée et fidèle, en français.";
  return callClaude(opts, system, `Résume cet extrait en quelques phrases denses :\n"""\n${text}\n"""`);
}

export interface SummaryResult {
  summary: string;
  keyPoints: string[];
}

function isKeyPointArray(value: unknown): string[] {
  if (!Array.isArray(value)) throw new Error("attendu un tableau");
  return value.map((v) => {
    if (typeof v !== "string") throw new Error("point clé invalide");
    return v;
  });
}

export async function summarizeDocument(
  opts: ClaudeCallOptions,
  chunks: Chunk[],
  onProgress?: (done: number, total: number) => void,
): Promise<SummaryResult> {
  const GROUP_SIZE = 4;
  let combinedText: string;

  if (chunks.length <= GROUP_SIZE) {
    combinedText = chunks.map((c) => c.text).join("\n\n");
  } else {
    const groups: Chunk[][] = [];
    for (let i = 0; i < chunks.length; i += GROUP_SIZE) groups.push(chunks.slice(i, i + GROUP_SIZE));
    const partials: string[] = [];
    for (const group of groups) {
      partials.push(await summarizeChunkGroup(opts, group.map((c) => c.text).join("\n\n")));
      onProgress?.(partials.length, groups.length);
    }
    combinedText = partials.join("\n\n");
  }

  const system =
    "Tu produis un résumé de révision structuré à partir de résumés partiels d'un cours, en français. " +
    "Réponds en JSON strict: {\"summary\": string, \"keyPoints\": string[]}. " +
    "\"summary\" est un résumé condensé en 1-2 paragraphes. " +
    "\"keyPoints\" liste les éléments à fort enjeu d'examen (définitions précises, chiffres, exceptions, mécanismes) — " +
    "présente-les comme une aide, pas une garantie d'exhaustivité.";
  const user = `Résumés partiels du document :
"""
${combinedText}
"""

Produis le résumé final au format JSON demandé.`;

  const result = await callClaudeJSON(opts, system, user, (value) => {
    const v = value as { summary?: unknown; keyPoints?: unknown };
    if (typeof v.summary !== "string") throw new Error("summary manquant");
    return { summary: v.summary, keyPoints: isKeyPointArray(v.keyPoints) };
  });
  return result;
}

// ---------- 10. Enrichissement des notes ----------

export async function enrichNoteText(
  opts: ClaudeCallOptions,
  selection: string,
  instruction: "reformuler" | "completer",
  documentContext: string,
): Promise<string> {
  const system =
    "Tu aides un étudiant à améliorer ses notes de révision, en t'appuyant sur le contexte du document source. " +
    "Réponds uniquement avec le texte de remplacement/ajout, sans commentaire ni guillemets.";
  const action =
    instruction === "reformuler"
      ? "Reformule ce passage de note pour qu'il soit plus clair et plus concis"
      : "Complète cette note avec les informations pertinentes manquantes issues du contexte du document";
  const user = `Contexte du document :
"""
${documentContext}
"""

Passage de note :
"""
${selection}
"""

${action}.`;
  return callClaude(opts, system, user);
}
