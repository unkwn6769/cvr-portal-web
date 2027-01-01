import { useQuery } from '@tanstack/react-query';
import { Clock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Badge, Card, EmptyState, ErrorBanner, Skeleton } from '../components/ui';
import { formatIstDate } from '../lib/time';

export function LateEntriesPage() {
  const { repo, activeRoll } = useAuth();

  const query = useQuery({
    queryKey: ['late-entries', activeRoll],
    queryFn: () => repo.getLateEntries(activeRoll),
    enabled: Boolean(activeRoll),
  });

  const data = query.data;
  const entries = (data?.entries || []) as Array<Record<string, unknown>>;
  const semesters = (data?.semesters || []) as Array<Record<string, unknown>>;

  return (
    <div className="space-y-5 max-w-2xl mx-auto">
      {query.isLoading ? (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-3">
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </div>
          <Skeleton className="h-40 w-full" />
        </div>
      ) : query.isError ? (
        <ErrorBanner error={query.error} onRetry={() => query.refetch()} />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3">
            <Card className="p-4 text-center">
              <p className="text-2xl font-bold tabular-nums text-[#05245F] dark:text-white">
                {data?.total ?? 0}
              </p>
              <p className="mt-1 text-xs text-[#5B6475]">Total</p>
            </Card>
            <Card className="p-4 text-center">
              <p className="text-2xl font-bold tabular-nums text-[#E8A400]">
                {data?.this_month ?? 0}
              </p>
              <p className="mt-1 text-xs text-[#5B6475]">This Month</p>
            </Card>
            <Card className="p-4 text-center">
              <p className="text-2xl font-bold tabular-nums text-[#B42318]">
                {data?.current_semester_count ?? 0}
              </p>
              <p className="mt-1 text-xs text-[#5B6475]">Current Sem</p>
            </Card>
          </div>

          {semesters.length > 0 && (
            <Card className="p-4 space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#05245F] dark:text-sky-300">
                Semester Windows
              </h3>
              <div className="flex flex-wrap gap-2">
                {semesters.map((s, idx) => (
                  <Badge key={idx} variant="info">
                    {String(s.name || s.semester || `Sem ${idx + 1}`)}:{' '}
                    {String(s.count ?? 0)}
                  </Badge>
                ))}
              </div>
            </Card>
          )}

          {entries.length === 0 ? (
            <EmptyState
              icon={<Clock className="h-8 w-8" />}
              title="No late entries recorded"
              description="Great job staying punctual! Any gate late-entry logs will appear here."
            />
          ) : (
            <Card className="p-0 overflow-hidden">
              {entries.map((entry, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[#E3E8F0] last:border-b-0 dark:border-slate-800"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#111827] dark:text-white tabular-nums">
                      {entry.date ? formatIstDate(String(entry.date)) : 'Entry'}
                    </p>
                    {Boolean(entry.reason || entry.remarks) && (
                      <p className="text-xs text-[#5B6475]">
                        {String(entry.reason || entry.remarks)}
                      </p>
                    )}
                  </div>
                  {Boolean(entry.time || entry.in_time) && (
                    <Badge variant="warning">
                      {String(entry.time || entry.in_time)}
                    </Badge>
                  )}
                </div>
              ))}
            </Card>
          )}
        </>
      )}
    </div>
  );
}
