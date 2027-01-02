import { useEffect, useState } from 'react';
import { AlertCircle, Download, ExternalLink, RefreshCw, X } from 'lucide-react';
import { Card } from './ui';

interface PdfErrorState {
  code: string;
  message: string;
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
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<PdfErrorState | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;
    const controller = new AbortController();

    async function loadPdf() {
      setLoading(true);
      setError(null);
      setBlobUrl(null);
      try {
        const res = await fetch(url, {
          credentials: 'same-origin',
          cache: 'no-store',
          signal: controller.signal,
        });
        const contentType = (res.headers.get('content-type') || '').toLowerCase();

        if (!res.ok || contentType.includes('application/json') || !contentType.includes('pdf')) {
          let code = `HTTP_${res.status}`;
          let message = 'The requested PDF could not be loaded.';
          if (contentType.includes('application/json')) {
            try {
              const json = (await res.json()) as { code?: string; message?: string; detail?: string };
              if (json.code) code = json.code;
              if (json.message) message = json.message;
              else if (json.detail) message = json.detail;
            } catch {
              // ignore JSON parse failure
            }
          }
          if (active) {
            setError({ code, message });
            setLoading(false);
          }
          return;
        }

        const blob = await res.blob();
        createdUrl = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
        if (active) {
          setBlobUrl(createdUrl);
          setLoading(false);
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        if (active) {
          setError({
            code: 'NETWORK_ERROR',
            message: 'Unable to fetch the PDF preview. Please retry or open in a new tab.',
          });
          setLoading(false);
        }
      }
    }

    void loadPdf();

    return () => {
      active = false;
      controller.abort();
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [url, attempt]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F44]/50 backdrop-blur-xs p-3 sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <Card className="w-full max-w-4xl h-[88vh] flex flex-col p-4 sm:p-5 gap-3">
        <div
          className="flex items-start justify-between gap-3 shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#0A4AA8] dark:text-sky-400">
              PDF Preview
            </p>
            <h3 className="text-sm sm:text-base font-bold text-[#05245F] dark:text-white truncate">
              {title}
            </h3>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-[#DCE8FA] bg-[#E8EEF9] px-3 py-1.5 text-xs font-semibold text-[#05245F] hover:bg-[#DCE8FA]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open in new tab
            </a>
            {blobUrl && (
              <a
                href={blobUrl}
                download={`${title.replace(/[^A-Za-z0-9._-]+/g, '_') || 'document'}.pdf`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#05245F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B2A5C]"
              >
                <Download className="h-3.5 w-3.5" />
                Download
              </a>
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
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE8FA] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#05245F] hover:bg-[#E8EEF9]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open in new tab
                </a>
              </div>
            </div>
          ) : (
            <>
              <iframe
                src={blobUrl || undefined}
                title={title}
                className="w-full flex-1 rounded-2xl border border-[#E6EBF2] bg-white"
              />
              <p className="text-[11px] text-center text-[#5B6475] dark:text-slate-400">
                PDF preview not displaying on your browser?{' '}
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#0A4AA8] underline hover:text-[#05245F]"
                >
                  Open in new tab
                </a>
              </p>
            </>
          )}
        </div>
      </Card>
    </div>
  );
}
