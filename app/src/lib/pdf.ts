import * as pdfjsLib from "pdfjs-dist";
import type { PDFDocumentProxy, PDFPageProxy, TextItem } from "pdfjs-dist/types/src/display/api";
import { v4 as uuid } from "uuid";
import type { Chunk } from "./types";

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url,
).href;

export async function loadPdf(file: Blob): Promise<PDFDocumentProxy> {
  const buffer = await file.arrayBuffer();
  const task = pdfjsLib.getDocument({ data: buffer });
  return task.promise;
}

export interface ExtractedPage {
  page: number;
  text: string;
  width: number;
  height: number;
}

async function extractPageText(pdf: PDFDocumentProxy, pageNumber: number): Promise<ExtractedPage> {
  const page: PDFPageProxy = await pdf.getPage(pageNumber);
  const viewport = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  const items = content.items.filter((item): item is TextItem => "str" in item);
  const text = items.map((item) => item.str).join(" ");
  return { page: pageNumber, text, width: viewport.width, height: viewport.height };
}

export async function extractAllText(pdf: PDFDocumentProxy): Promise<ExtractedPage[]> {
  const pages: ExtractedPage[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    pages.push(await extractPageText(pdf, i));
  }
  return pages;
}

/**
 * Splits extracted pages into overlapping chunks suitable for retrieval.
 * Chunk boundaries never cross a page so citations can point at a single page.
 */
export function chunkPages(
  documentId: string,
  pages: ExtractedPage[],
  targetChars = 2800,
  overlapChars = 400,
): Chunk[] {
  const chunks: Chunk[] = [];
  let index = 0;
  for (const p of pages) {
    const text = p.text.trim();
    if (!text) continue;
    let start = 0;
    while (start < text.length) {
      const end = Math.min(start + targetChars, text.length);
      const slice = text.slice(start, end);
      chunks.push({
        id: uuid(),
        documentId,
        index: index++,
        page: p.page,
        text: slice,
        rect: null,
      });
      if (end >= text.length) break;
      start = end - overlapChars;
    }
  }
  return chunks;
}

export async function renderPageToCanvas(
  pdf: PDFDocumentProxy,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  scale: number,
): Promise<{ width: number; height: number }> {
  const page = await pdf.getPage(pageNumber);
  const viewport = page.getViewport({ scale });
  const context = canvas.getContext("2d")!;
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  await page.render({ canvas, canvasContext: context, viewport }).promise;
  return { width: viewport.width, height: viewport.height };
}

export interface PositionedTextItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export async function getPageTextItems(
  pdf: PDFDocumentProxy,
  pageNumber: number,
  scale: number,
): Promise<PositionedTextItem[]> {
  const page = await pdf.getPage(pageNumber);
  const viewport = page.getViewport({ scale });
  const content = await page.getTextContent();
  const items = content.items.filter((item): item is TextItem => "str" in item);
  return items.map((item) => {
    const transform = pdfjsLib.Util.transform(viewport.transform, item.transform);
    const fontHeight = Math.hypot(transform[2], transform[3]);
    return {
      str: item.str,
      x: transform[4],
      y: transform[5] - fontHeight,
      width: item.width * scale,
      height: fontHeight,
    };
  });
}
