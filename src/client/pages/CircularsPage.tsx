import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Download, Eye, FileText, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { downloadValidatedPdf } from '../lib/pdfDownload';
import { formatShortDate } from '../lib/time';
import { safeProxyFileUrl } from '../lib/utils';
import { Badge, Card, EmptyState, ErrorBanner, PageHeader, Skeleton } from '../components/ui';
import { PdfPreviewModal } from '../components/PdfPreviewModal';

export function CircularsPage() {
  const { repo, isDemo } = useAuth();
  const [preview, setPreview] = useState<{ url: string; title: string } | null>(null);
  const [downloadError, setDownloadError] = useState<{ code: string; message: string } | null>(null);
  const [downloadingUrl, setDownloadingUrl] = useState<string | null>(null);

  const handleDownload = async (url: string, title: string) => {
    setDownloadError(null);
    setDownloadingUrl(url);
    const err = await downloadValidatedPdf(url, title);
    if (err && err.code !== 'ABORTED') {
      setDownloadError({ code: err.code, message: err.message });
    }
    setDownloadingUrl(null);
  };

  const circularsQ = useQuery({
    queryKey: ['circulars'],
    queryFn: () => repo.getCirculars(),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Circulars"
        subtitle="Official notices and PDF attachments streamed securely with no-store caching."
      />

      {downloadError && (
        <div className="flex items-start justify-between gap-3 rounded-2xl border border-[#F3D1CE] bg-[#FDECEC] px-4 py-3 text-xs text-[#B42318]">
          <div className="flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold mr-1.5">{downloadError.code}:</span>
              <span>{downloadError.message}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDownloadError(null)}
            className="p-0.5 rounded hover:bg-[#F8D7D4] cursor-pointer"
            aria-label="Dismiss error"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {circularsQ.isLoading ? (
        <Skeleton className="h-64" />
      ) : circularsQ.error ? (
        <ErrorBanner error={circularsQ.error} onRetry={() => circularsQ.refetch()} />
      ) : (circularsQ.data || []).length === 0 ? (
        <EmptyState icon={<FileText className="h-7 w-7" />} title="No circulars posted" />
      ) : (
        <div className="space-y-3">
          {(circularsQ.data || []).map((item) => {
            const safePdf = isDemo ? null : safeProxyFileUrl(item.attachment_url);
            const priorityVariant =
              item.priority.toLowerCase() === 'high' || item.priority.toLowerCase() === 'urgent'
                ? 'danger'
                : 'neutral';

            return (
              <Card
                key={String(item.id)}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={priorityVariant}>{item.priority}</Badge>
                    {item.category && <Badge variant="info">{item.category}</Badge>}
                    <span className="text-[11px] font-mono text-[#8A94A6]">
                      {item.notice_number}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-[#05245F] dark:text-white">{item.title}</h3>
                  <p className="text-xs text-[#5B6475] dark:text-slate-400">
                    Issued by {item.issued_by || 'Administration'} ·{' '}
                    {formatShortDate(item.published_at)}
                    {item.source ? ` · ${item.source}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {isDemo ? (
                    <Badge variant="warning">Demo only — real PDFs load when signed in</Badge>
                  ) : safePdf ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setPreview({ url: safePdf, title: item.title })}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#E8EEF9] px-3.5 py-2 text-xs font-semibold text-[#05245F] hover:bg-[#DCE8FA] cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Preview
                      </button>
                      <button
                        type="button"
                        disabled={downloadingUrl === safePdf}
                        onClick={() => void handleDownload(safePdf, item.title)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#05245F] hover:bg-[#0B2A5C] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {downloadingUrl === safePdf ? 'Downloading…' : 'Download'}
                      </button>
                    </>
                  ) : (
                    <span className="text-[11px] text-[#8A94A6]">No PDF attached</span>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {preview && (
        <PdfPreviewModal
          url={preview.url}
          title={preview.title}
          onClose={() => setPreview(null)}
        />
      )}
    </div>
  );
}
