import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ExternalLink, Loader2, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Badge, Card, EmptyState, ErrorBanner, Skeleton } from '../components/ui';

export function RemedialPage() {
  const { repo, activeRoll } = useAuth();
  const [erpUrl, setErpUrl] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['remedial', activeRoll],
    queryFn: () => repo.getRemedial(activeRoll),
    enabled: Boolean(activeRoll),
  });

  const erpMutation = useMutation({
    mutationFn: () => repo.getRemedialErpLink(),
    onSuccess: (res) => setErpUrl(res.url),
  });

  const batches = (query.data?.batches || []) as Array<Record<string, unknown>>;

  return (
    <div className="space-y-5 max-w-2xl mx-auto">
      <Card className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-[#05245F] dark:text-white">
            Remedial Portal
          </h2>
          <p className="text-xs text-[#5B6475] dark:text-slate-400">
            View assigned remedial batches or launch the ERP portal on demand.
          </p>
        </div>
        <button
          type="button"
          disabled={erpMutation.isPending}
          onClick={() => erpMutation.mutate()}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#05245F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B2A5C] cursor-pointer disabled:opacity-60 shrink-0"
        >
          {erpMutation.isPending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <ExternalLink className="h-3.5 w-3.5" />
          )}
          Open Remedial ERP
        </button>
      </Card>

      {erpMutation.isError && <ErrorBanner error={erpMutation.error} />}
      {erpUrl && (
        <Card className="bg-[#EEF3FC] border-[#DCE8FA] flex items-center justify-between gap-3">
          <span className="text-xs font-semibold text-[#05245F]">
            Temporary ERP link ready.
          </span>
          <a
            href={erpUrl}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#05245F] px-3 py-1.5 text-xs font-semibold text-white"
          >
            Continue
            <ExternalLink className="h-3 w-3" />
          </a>
        </Card>
      )}

      {query.isLoading ? (
        <Skeleton className="h-36 w-full" />
      ) : query.isError ? (
        <ErrorBanner error={query.error} onRetry={() => query.refetch()} />
      ) : batches.length === 0 ? (
        <EmptyState
          icon={<RefreshCw className="h-8 w-8" />}
          title="No remedial batches assigned"
          description="You are not enrolled in any remedial classes right now."
        />
      ) : (
        <div className="space-y-3">
          {batches.map((b, idx) => (
            <Card key={idx} className="p-4 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-[#111827] dark:text-white">
                  {String(b.course_name || b.subject || b.name || `Batch ${idx + 1}`)}
                </p>
                {Boolean(b.status) && <Badge variant="info">{String(b.status)}</Badge>}
              </div>
              {Boolean(b.course_code || b.faculty || b.schedule) && (
                <p className="text-xs text-[#5B6475]">
                  {[b.course_code, b.faculty, b.schedule].filter(Boolean).join(' · ')}
                </p>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
