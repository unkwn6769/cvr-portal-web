import { useQuery } from '@tanstack/react-query';
import { Download, FileText } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatShortDate } from '../lib/time';
import { safeProxyFileUrl } from '../lib/utils';
import { Badge, Card, EmptyState, ErrorBanner, PageHeader, Skeleton } from '../components/ui';

export function CircularsPage() {
  const { repo } = useAuth();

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

      {circularsQ.isLoading ? (
        <Skeleton className="h-64" />
      ) : circularsQ.error ? (
        <ErrorBanner error={circularsQ.error} onRetry={() => circularsQ.refetch()} />
      ) : (circularsQ.data || []).length === 0 ? (
        <EmptyState icon={<FileText className="h-7 w-7" />} title="No circulars posted" />
      ) : (
        <div className="space-y-3">
          {(circularsQ.data || []).map((item) => {
            const safePdf = safeProxyFileUrl(item.attachment_url);
            const priorityVariant =
              item.priority.toLowerCase() === 'high' || item.priority.toLowerCase() === 'urgent'
                ? 'danger'
                : 'neutral';

            return (
              <Card key={String(item.id)} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={priorityVariant}>{item.priority}</Badge>
                    {item.category && <Badge variant="info">{item.category}</Badge>}
                    <span className="text-[11px] font-mono text-slate-400">
                      {item.notice_number}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">{item.title}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Issued by {item.issued_by || 'Administration'} · {formatShortDate(item.published_at)}
                    {item.source ? ` · ${item.source}` : ''}
                  </p>
                </div>

                {safePdf ? (
                  <a
                    href={safePdf}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white shrink-0"
                  >
                    <Download className="h-4 w-4" />
                    Preview PDF
                  </a>
                ) : (
                  <span className="text-[11px] text-slate-400 shrink-0">No PDF attached</span>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
