import { v4 as uuid } from "uuid";
import { db } from "./db";
import { chunkPages, extractAllText, loadPdf } from "./pdf";
import type { DocumentRecord } from "./types";

export async function importPdfFile(file: File, folderId: string | null): Promise<DocumentRecord> {
  const pdf = await loadPdf(file);
  const pages = await extractAllText(pdf);
  const id = uuid();
  const record: DocumentRecord = {
    id,
    folderId,
    name: file.name.replace(/\.pdf$/i, ""),
    kind: "pdf",
    pageCount: pdf.numPages,
    file,
    createdAt: Date.now(),
    lastOpenedAt: Date.now(),
  };
  const chunks = chunkPages(id, pages);
  await db.transaction("rw", db.documents, db.chunks, async () => {
    await db.documents.put(record);
    await db.chunks.bulkPut(chunks);
  });
  return record;
}
