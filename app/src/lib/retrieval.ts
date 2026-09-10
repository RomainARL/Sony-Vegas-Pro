import type { Chunk } from "./types";

/**
 * Minimal local retrieval layer standing in for a vector database (pgvector/Pinecone).
 * For a personal, single-user document set this TF-IDF + cosine similarity index is
 * enough to find relevant passages without an embeddings API call per chunk.
 */

const STOPWORDS = new Set([
  "le", "la", "les", "de", "des", "du", "un", "une", "et", "en", "à", "au", "aux",
  "ce", "ces", "cette", "que", "qui", "quoi", "dont", "où", "est", "sont", "sur",
  "pour", "par", "dans", "avec", "sans", "ne", "pas", "plus", "moins", "il", "elle",
  "ils", "elles", "on", "se", "sa", "son", "ses", "leur", "leurs", "d", "l", "s",
  "the", "a", "an", "of", "to", "and", "in", "on", "for", "is", "are",
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOPWORDS.has(w));
}

interface IndexedChunk {
  chunk: Chunk;
  termFreq: Map<string, number>;
  norm: number;
}

export class RetrievalIndex {
  private docFreq = new Map<string, number>();
  private indexed: IndexedChunk[] = [];
  private totalChunks = 0;

  constructor(chunks: Chunk[]) {
    this.build(chunks);
  }

  private build(chunks: Chunk[]) {
    this.totalChunks = chunks.length;
    const rawTermFreqs: Map<string, number>[] = [];
    for (const chunk of chunks) {
      const tokens = tokenize(chunk.text);
      const tf = new Map<string, number>();
      for (const tok of tokens) tf.set(tok, (tf.get(tok) ?? 0) + 1);
      rawTermFreqs.push(tf);
      for (const term of tf.keys()) {
        this.docFreq.set(term, (this.docFreq.get(term) ?? 0) + 1);
      }
    }
    chunks.forEach((chunk, i) => {
      const tf = rawTermFreqs[i];
      const weighted = new Map<string, number>();
      let normSq = 0;
      for (const [term, count] of tf) {
        const idf = Math.log((1 + this.totalChunks) / (1 + (this.docFreq.get(term) ?? 0))) + 1;
        const weight = count * idf;
        weighted.set(term, weight);
        normSq += weight * weight;
      }
      this.indexed.push({ chunk, termFreq: weighted, norm: Math.sqrt(normSq) || 1 });
    });
  }

  search(query: string, topK = 6): Chunk[] {
    const queryTokens = tokenize(query);
    if (queryTokens.length === 0) return this.indexed.slice(0, topK).map((c) => c.chunk);
    const qtf = new Map<string, number>();
    for (const tok of queryTokens) qtf.set(tok, (qtf.get(tok) ?? 0) + 1);
    const qWeighted = new Map<string, number>();
    let qNormSq = 0;
    for (const [term, count] of qtf) {
      const idf = Math.log((1 + this.totalChunks) / (1 + (this.docFreq.get(term) ?? 0))) + 1;
      const weight = count * idf;
      qWeighted.set(term, weight);
      qNormSq += weight * weight;
    }
    const qNorm = Math.sqrt(qNormSq) || 1;

    const scored = this.indexed.map(({ chunk, termFreq, norm }) => {
      let dot = 0;
      for (const [term, weight] of qWeighted) {
        const w = termFreq.get(term);
        if (w) dot += w * weight;
      }
      const score = dot / (norm * qNorm);
      return { chunk, score };
    });

    return scored
      .filter((s) => s.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, topK)
      .map((s) => s.chunk);
  }
}
