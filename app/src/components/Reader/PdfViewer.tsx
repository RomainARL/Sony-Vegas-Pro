import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist/types/src/display/api";
import { loadPdf } from "../../lib/pdf";
import PdfPage from "./PdfPage";

export interface GoToRequest {
  page: number;
  token: number;
}

export default function PdfViewer({
  file,
  goTo,
  onExplainRequest,
  onVisiblePageChange,
}: {
  file: Blob;
  goTo?: GoToRequest;
  onExplainRequest: (selectedText: string, page: number) => void;
  onVisiblePageChange?: (page: number) => void;
}) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [scale, setScale] = useState(1.25);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const visibilityObserver = useRef<IntersectionObserver | null>(null);
  const [flashPage, setFlashPage] = useState<number | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; text: string; page: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadPdf(file).then((doc) => {
      if (!cancelled) setPdf(doc);
    });
    return () => {
      cancelled = true;
    };
  }, [file]);

  useEffect(() => {
    if (!goTo || !pdf) return;
    const el = pageRefs.current.get(goTo.page);
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
    setFlashPage(goTo.page);
    const t = setTimeout(() => setFlashPage(null), 1800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goTo?.token, pdf]);

  const handleMouseUp = () => {
    const selection = window.getSelection();
    const text = selection?.toString().trim();
    if (!text || !selection || selection.rangeCount === 0) {
      setMenu(null);
      return;
    }
    const range = selection.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    const containerRect = containerRef.current?.getBoundingClientRect();
    if (!containerRect) return;
    let node: Node | null = range.startContainer;
    let page: number | null = null;
    while (node) {
      if (node instanceof HTMLElement && node.dataset.page) {
        page = Number(node.dataset.page);
        break;
      }
      node = node.parentNode;
    }
    if (!page) return;
    setMenu({
      x: rect.left - containerRect.left + rect.width / 2,
      y: rect.top - containerRect.top - 8,
      text,
      page,
    });
  };

  useEffect(() => {
    if (!containerRef.current || !onVisiblePageChange) return;
    const ratios = new Map<number, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const page = Number((entry.target as HTMLElement).dataset.page);
          ratios.set(page, entry.intersectionRatio);
        }
        let best: number | null = null;
        let bestRatio = 0;
        for (const [page, ratio] of ratios) {
          if (ratio > bestRatio) {
            bestRatio = ratio;
            best = page;
          }
        }
        if (best !== null) onVisiblePageChange(best);
      },
      { root: containerRef.current, threshold: [0.1, 0.25, 0.5, 0.75] },
    );
    visibilityObserver.current = observer;
    for (const el of pageRefs.current.values()) observer.observe(el);
    return () => observer.disconnect();
  }, [pdf, onVisiblePageChange]);

  if (!pdf) {
    return <div className="flex flex-1 items-center justify-center text-sm text-neutral-400">Chargement du PDF…</div>;
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div className="flex items-center justify-center gap-3 border-b border-neutral-200 py-1.5 text-sm dark:border-neutral-800">
        <button onClick={() => setScale((s) => Math.max(0.6, s - 0.15))} className="text-neutral-500 hover:text-neutral-800">
          −
        </button>
        <span className="text-neutral-400">{Math.round(scale * 100)}%</span>
        <button onClick={() => setScale((s) => Math.min(2.5, s + 0.15))} className="text-neutral-500 hover:text-neutral-800">
          +
        </button>
      </div>
      <div
        ref={containerRef}
        onMouseUp={handleMouseUp}
        className="relative flex-1 overflow-y-auto bg-neutral-100 p-4 dark:bg-neutral-950"
      >
        {Array.from({ length: pdf.numPages }, (_, i) => i + 1).map((n) => (
          <PdfPage
            key={n}
            pdf={pdf}
            pageNumber={n}
            scale={scale}
            flash={flashPage === n}
            registerRef={(el) => {
              const previous = pageRefs.current.get(n);
              if (previous && visibilityObserver.current) visibilityObserver.current.unobserve(previous);
              if (el) {
                pageRefs.current.set(n, el);
                visibilityObserver.current?.observe(el);
              } else {
                pageRefs.current.delete(n);
              }
            }}
          />
        ))}
        {menu && (
          <div
            style={{ left: menu.x, top: menu.y, transform: "translate(-50%, -100%)" }}
            className="absolute z-10 flex gap-1 rounded bg-neutral-900 px-2 py-1 text-xs text-white shadow-lg"
          >
            <button
              onClick={() => {
                onExplainRequest(menu.text, menu.page);
                setMenu(null);
                window.getSelection()?.removeAllRanges();
              }}
            >
              💡 Expliquer
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
