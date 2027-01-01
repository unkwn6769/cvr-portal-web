import { Download, ExternalLink, X } from 'lucide-react';
import { Card } from './ui';

export function PdfPreviewModal({
  url,
  title,
  onClose,
}: {
  url: string;
  title: string;
  onClose: () => void;
}) {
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
            <a
              href={url}
              download
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#05245F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B2A5C]"
            >
              <Download className="h-3.5 w-3.5" />
              Download
            </a>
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
          <iframe
            src={url}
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
              Open in new tab / Download
            </a>
          </p>
        </div>
      </Card>
    </div>
  );
}
