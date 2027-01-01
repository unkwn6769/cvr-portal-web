import { useQuery } from '@tanstack/react-query';
import { IdCard as IdCardIcon, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Card, EmptyState, ErrorBanner, PolicyDisabledCard, Skeleton } from '../components/ui';
import { classNames } from '../lib/utils';

function extractHtml(payload: unknown): string {
  if (typeof payload === 'string' && payload.includes('<')) return payload;
  if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    if (typeof obj.html === 'string' && obj.html.trim()) return obj.html;
    if (typeof obj.markup === 'string' && obj.markup.trim()) return obj.markup;
  }
  return '';
}

export function IdCardPage() {
  const { repo, activeRoll } = useAuth();

  const featuresQuery = useQuery({
    queryKey: ['features'],
    queryFn: () => repo.getFeatures(),
  });

  const enabled = featuresQuery.data?.id_card !== false;

  const query = useQuery({
    queryKey: ['id-card', activeRoll],
    queryFn: () => repo.getIdCard(activeRoll),
    enabled: Boolean(activeRoll) && enabled,
  });

  if (featuresQuery.isLoading) {
    return (
      <div className="max-w-xl mx-auto">
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (!enabled) {
    return (
      <div className="max-w-xl mx-auto">
        <PolicyDisabledCard
          feature="id_card"
          title="Digital ID Card Unavailable"
          description="The digital ID card feature is currently turned off upstream."
        />
      </div>
    );
  }

  const html = extractHtml(query.data);

  return (
    <div className="space-y-4 max-w-xl mx-auto">
      <div className="flex items-center justify-between">
        <p className="text-sm text-[#5B6475] dark:text-slate-400">
          Digital student identity card rendered in a strict sandbox.
        </p>
        <button
          type="button"
          onClick={() => query.refetch()}
          disabled={query.isFetching}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6EBF2] bg-white px-3 py-1.5 text-xs font-semibold text-[#05245F] hover:bg-[#F5F7FB] cursor-pointer"
        >
          <RefreshCw className={classNames('h-3.5 w-3.5', query.isFetching && 'animate-spin')} />
          Refresh
        </button>
      </div>

      {query.isLoading ? (
        <Skeleton className="h-96 w-full" />
      ) : query.isError ? (
        <ErrorBanner error={query.error} onRetry={() => query.refetch()} />
      ) : html ? (
        <Card className="p-2 overflow-hidden bg-white">
          <iframe
            title="Student Digital ID Card"
            sandbox=""
            srcDoc={html}
            className="w-full min-h-[420px] rounded-2xl border-0 bg-white"
          />
        </Card>
      ) : query.data ? (
        <Card className="p-5">
          <pre className="text-xs overflow-auto text-[#1F2A44] dark:text-slate-300">
            {JSON.stringify(query.data, null, 2)}
          </pre>
        </Card>
      ) : (
        <EmptyState
          icon={<IdCardIcon className="h-8 w-8" />}
          title="No ID card data returned"
          description="Check back later or contact the administration office."
        />
      )}
    </div>
  );
}
