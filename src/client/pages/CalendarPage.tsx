import { useQuery } from '@tanstack/react-query';
import { CalendarDays } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Badge, Card, EmptyState, ErrorBanner, Skeleton } from '../components/ui';
import { formatIstDate } from '../lib/time';

export function CalendarPage() {
  const { repo, activeRoll } = useAuth();

  const query = useQuery({
    queryKey: ['academic-calendar', activeRoll],
    queryFn: () => repo.getAcademicCalendar(activeRoll),
    enabled: Boolean(activeRoll),
  });

  const raw = query.data;
  const items: Array<Record<string, unknown>> = Array.isArray(raw)
    ? (raw as Array<Record<string, unknown>>)
    : raw && typeof raw === 'object'
      ? Array.isArray((raw as Record<string, unknown>).events)
        ? ((raw as Record<string, unknown>).events as Array<Record<string, unknown>>)
        : Array.isArray((raw as Record<string, unknown>).items)
          ? ((raw as Record<string, unknown>).items as Array<Record<string, unknown>>)
          : []
      : [];

  return (
    <div className="space-y-4 max-w-2xl mx-auto">
      {query.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : query.isError ? (
        <ErrorBanner error={query.error} onRetry={() => query.refetch()} />
      ) : items.length === 0 ? (
        raw && typeof raw === 'object' && Object.keys(raw as object).length > 0 ? (
          <Card className="p-4">
            <pre className="text-xs overflow-auto text-[#1F2A44] dark:text-slate-300">
              {JSON.stringify(raw, null, 2)}
            </pre>
          </Card>
        ) : (
          <EmptyState
            icon={<CalendarDays className="h-8 w-8" />}
            title="Academic calendar unavailable"
            description="Key semester dates, mid exams, and holidays will appear here once published."
          />
        )
      ) : (
        <Card className="p-0 overflow-hidden">
          {items.map((item, idx) => (
            <div
              key={idx}
              className="flex items-start justify-between gap-3 px-5 py-3.5 border-b border-[#E3E8F0] last:border-b-0 dark:border-slate-800"
            >
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[#111827] dark:text-white">
                  {String(item.title || item.event || item.label || 'Milestone')}
                </p>
                <p className="mt-0.5 text-xs text-[#5B6475] tabular-nums">
                  {item.start_date || item.date
                    ? formatIstDate(String(item.start_date || item.date))
                    : '—'}
                  {item.end_date ? ` → ${formatIstDate(String(item.end_date))}` : ''}
                </p>
              </div>
              {Boolean(item.type || item.category) && (
                <Badge variant="info">{String(item.type || item.category)}</Badge>
              )}
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
