import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Download,
  ExternalLink,
  RefreshCw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  fetchValidatedPdfBlob,
  getCvrNativeBridge,
  openPdfExternallyOnNative,
  safePdfFilename,
  savePdfOnNativeOrWeb,
} from '../lib/pdfDownload';
import { Card } from './ui';

GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfErrorState {
  code: string;
  message: string;
}

function PdfCanvasViewer({
  blob,
  zoom,
  onLoaded,
}: {
  blob: Blob;
  zoom: number;
  onLoaded: (pageCount: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadingTaskRef: { current: ReturnType<typeof getDocument> | null } = { current: null };
    async function load() {
      try {
        const buffer = await blob.arrayBuffer();
        const loadingTask = getDocument({ data: new Uint8Array(buffer) });
        loadingTaskRef.current = loadingTask;
        const doc = await loadingTask.promise;
        if (!active) {
          void loadingTask.destroy();
          return;
        }
        setPdfDoc(doc);
        onLoaded(doc.numPages);
      } catch (err) {
        if (!active) return;
        setRenderError(err instanceof Error ? err.message : 'Unable to render PDF pages.');
      }
    }
    void load();
    return () => {
      active = false;
      if (loadingTaskRef.current) void loadingTaskRef.current.destroy();
    };
  }, [blob, onLoaded]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !pdfDoc) return;
    let cancelled = false;

    async function renderPages() {
      if (!container || !pdfDoc) return;
      container.replaceChildren();
      const baseWidth = Math.max(240, container.clientWidth - 16);
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);

      for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
        if (cancelled) return;
        const page = await pdfDoc.getPage(pageNum);
        const unscaled = page.getViewport({ scale: 1 });
        const targetCssWidth = baseWidth * zoom;
        const scale = (targetCssWidth / unscaled.width) * dpr;
        const viewport = page.getViewport({ scale });

        const wrap = document.createElement('div');
        wrap.className = 'mx-auto mb-3 rounded-lg overflow-hidden bg-white shadow-sm border border-[#E6EBF2]';
        wrap.style.width = `${Math.round(targetCssWidth)}px`;

        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = '100%';
        canvas.style.height = 'auto';
        canvas.style.display = 'block';

        wrap.appendChild(canvas);
        container.appendChild(wrap);

        const ctx = canvas.getContext('2d');
        if (ctx) {
          await page.render({ canvasContext: ctx, canvas, viewport }).promise;
        }
      }
    }

    void renderPages();
    return () => {
      cancelled = true;
    };
  }, [pdfDoc, zoom]);

  if (renderError) {
    return (
      <div className="flex-1 rounded-2xl border border-[#F3D1CE] bg-[#FDECEC] p-6 flex items-center justify-center text-xs text-[#B42318]">
        {renderError}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="flex-1 overflow-auto rounded-2xl border border-[#E6EBF2] bg-[#EEF2F7] p-2 sm:p-3"
    />
  );
}

export function PdfPreviewModal({
  url,
  title,
  onClose,
}: {
  url: string;
  title: string;
  onClose: () => void;
}) {
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<PdfErrorState | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [pageCount, setPageCount] = useState<number>(0);
  const [zoom, setZoom] = useState<number>(1);
  const hasNativeBridge = Boolean(getCvrNativeBridge());

  // Close modal on Android hardware back button
  useEffect(() => {
    const onBack = (e: Event) => {
      e.preventDefault();
      onClose();
    };
    window.addEventListener('cvr-android-back', onBack);
    return () => window.removeEventListener('cvr-android-back', onBack);
  }, [onClose]);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;
    const controller = new AbortController();

    async function loadPdf() {
      setLoading(true);
      setError(null);
      setPdfBlob(null);
      setBlobUrl(null);
      setPageCount(0);
      const result = await fetchValidatedPdfBlob(url, controller.signal);
      if (!active) {
        if (result.ok) URL.revokeObjectURL(result.blobUrl);
        return;
      }
      if (!result.ok) {
        if (result.code === 'ABORTED') return;
        setError({ code: result.code, message: result.message });
        setLoading(false);
        return;
      }
      createdUrl = result.blobUrl;
      setPdfBlob(result.blob);
      setBlobUrl(createdUrl);
      setLoading(false);
    }

    void loadPdf();

    return () => {
      active = false;
      controller.abort();
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [url, attempt]);

  const handleOpenExternal = () => {
    if (!pdfBlob) return;
    if (hasNativeBridge) {
      void openPdfExternallyOnNative(pdfBlob, title);
    } else if (blobUrl) {
      window.open(blobUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const handleDownload = () => {
    void savePdfOnNativeOrWeb(url, pdfBlob, blobUrl, title);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F44]/50 backdrop-blur-xs p-2 sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <Card className="w-full max-w-4xl h-[90vh] flex flex-col p-3 sm:p-5 gap-2.5">
        <div
          className="flex items-start justify-between gap-2 shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#0A4AA8] dark:text-sky-400">
              PDF Preview {pageCount > 0 ? `· ${pageCount} ${pageCount === 1 ? 'page' : 'pages'}` : ''}
            </p>
            <h3 className="text-sm sm:text-base font-bold text-[#05245F] dark:text-white truncate">
              {title}
            </h3>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {pdfBlob && (
              <button
                type="button"
                onClick={handleOpenExternal}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-[#DCE8FA] bg-[#E8EEF9] px-3 py-1.5 text-xs font-semibold text-[#05245F] hover:bg-[#DCE8FA] cursor-pointer"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                {hasNativeBridge ? 'Open in PDF app' : 'Open in new tab'}
              </button>
            )}
            {pdfBlob && (
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#05245F] px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B2A5C] cursor-pointer"
                aria-label={`Download ${safePdfFilename(title)}`}
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden xs:inline">Download</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="h-8 w-8 rounded-full bg-[#F0F3F8] flex items-center justify-center text-[#5B6475] hover:text-[#111827] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {pdfBlob && !loading && !error && (
          <div
            className="flex items-center justify-between gap-2 text-xs text-[#5B6475] shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.2).toFixed(1))))}
                className="p-1.5 rounded-lg border border-[#E6EBF2] bg-white hover:bg-[#F5F7FB] cursor-pointer"
                aria-label="Zoom out"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                className="px-2 py-1 rounded-lg border border-[#E6EBF2] bg-white hover:bg-[#F5F7FB] text-[11px] font-semibold tabular-nums cursor-pointer"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.2).toFixed(1))))}
                className="p-1.5 rounded-lg border border-[#E6EBF2] bg-white hover:bg-[#F5F7FB] cursor-pointer"
                aria-label="Zoom in"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>
            <button
              type="button"
              onClick={handleOpenExternal}
              className="sm:hidden inline-flex items-center gap-1 text-[11px] font-semibold text-[#0A4AA8] cursor-pointer"
            >
              <ExternalLink className="h-3 w-3" />
              {hasNativeBridge ? 'Open externally' : 'Open tab'}
            </button>
          </div>
        )}

        <div
          className="flex-1 min-h-0 flex flex-col gap-2"
          onClick={(e) => e.stopPropagation()}
        >
          {loading ? (
            <div className="flex-1 rounded-2xl border border-[#E6EBF2] bg-[#F5F7FB] flex items-center justify-center text-xs text-[#5B6475]">
              Loading PDF preview…
            </div>
          ) : error ? (
            <div className="flex-1 rounded-2xl border border-[#F3D1CE] bg-[#FDECEC] p-6 flex flex-col items-center justify-center text-center gap-3">
              <AlertCircle className="h-8 w-8 text-[#B42318]" />
              <div className="space-y-1 max-w-md">
                <p className="text-xs font-bold uppercase tracking-wider text-[#B42318]">
                  {error.code}
                </p>
                <p className="text-sm font-medium text-[#111827]">{error.message}</p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setAttempt((a) => a + 1)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#05245F] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0B2A5C] cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Retry
                </button>
              </div>
            </div>
          ) : pdfBlob ? (
            <PdfCanvasViewer blob={pdfBlob} zoom={zoom} onLoaded={setPageCount} />
          ) : null}
        </div>
      </Card>
    </div>
  );
}
