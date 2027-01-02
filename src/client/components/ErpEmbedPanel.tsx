import { useState } from 'react';
import { ExternalLink, Eye, EyeOff, Info } from 'lucide-react';
import { Card } from './ui';

interface ErpEmbedPanelProps {
  url: string;
  title: string;
}

export function ErpEmbedPanel({ url, title }: ErpEmbedPanelProps) {
  const [showEmbed, setShowEmbed] = useState(false);

  const isSameOrigin = (() => {
    try {
      return new URL(url).origin === window.location.origin;
    } catch {
      return false;
    }
  })();

  return (
    <Card className="space-y-3 border-[#DCE8FA] bg-[#F5F7FB]/80 dark:bg-slate-900/60">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#05245F] dark:text-sky-300">
            In-App Workspace
          </h3>
          <p className="text-[11px] text-[#5B6475] dark:text-slate-400">
            {isSameOrigin
              ? 'Preview this ERP page directly below or open in a full tab.'
              : 'erp.cvr.ac.in typically blocks iframe embedding (X-Frame-Options). Opening in a new tab is recommended.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowEmbed((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#05245F] hover:bg-[#E8EEF9] cursor-pointer"
          >
            {showEmbed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {showEmbed ? 'Hide Preview' : 'Try In-App Preview'}
          </button>

          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#05245F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B2A5C]"
          >
            Open in new tab
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      {showEmbed && (
        <div className="space-y-2">
          {!isSameOrigin && (
            <div className="flex items-center gap-2 rounded-xl border border-[#F3D9A4] bg-[#FFF1D6] px-3 py-2 text-[11px] text-[#7A5A00]">
              <Info className="h-3.5 w-3.5 shrink-0" />
              <span>
                If the frame below stays blank or shows a refused-to-connect message, the ERP server is blocking embedding — use <strong>Open in new tab</strong> above.
              </span>
            </div>
          )}
          <iframe
            title={title}
            src={url}
            sandbox="allow-forms allow-scripts allow-same-origin"
            className="w-full h-[520px] rounded-xl border border-[#E6EBF2] bg-white"
            referrerPolicy="no-referrer"
          />
        </div>
      )}
    </Card>
  );
}
