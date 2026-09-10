import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist/types/src/display/api";
import { getPageTextItems, renderPageToCanvas, type PositionedTextItem } from "../../lib/pdf";

export default function PdfPage({
  pdf,
  pageNumber,
  scale,
  flash,
  registerRef,
}: {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  flash: boolean;
  registerRef: (el: HTMLDivElement | null) => void;
}) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [visible, setVisible] = useState(false);
  const [rendered, setRendered] = useState(false);
  const [textItems, setTextItems] = useState<PositionedTextItem[]>([]);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) setVisible(true);
      },
      { rootMargin: "600px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || rendered || !canvasRef.current) return;
    let cancelled = false;
    (async () => {
      const dims = await renderPageToCanvas(pdf, pageNumber, canvasRef.current!, scale);
      if (cancelled) return;
      setSize(dims);
      const items = await getPageTextItems(pdf, pageNumber, scale);
      if (cancelled) return;
      setTextItems(items);
      setRendered(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [visible, rendered, pdf, pageNumber, scale]);

  return (
    <div
      ref={(el) => {
        wrapperRef.current = el;
        registerRef(el);
      }}
      data-page={pageNumber}
      className={`relative mx-auto mb-4 shadow-sm ${flash ? "chunk-highlight" : ""}`}
      style={size ? { width: size.width, height: size.height } : { minHeight: 800, width: "80%" }}
    >
      <canvas ref={canvasRef} className="block" />
      {rendered && size && (
        <div className="pdf-text-layer" style={{ width: size.width, height: size.height }}>
          {textItems.map((item, i) => (
            <span
              key={i}
              style={{
                left: item.x,
                top: item.y,
                height: item.height,
                fontSize: item.height,
              }}
            >
              {item.str}
            </span>
          ))}
        </div>
      )}
      <span className="absolute -top-5 right-0 text-xs text-neutral-400">p.{pageNumber}</span>
    </div>
  );
}
