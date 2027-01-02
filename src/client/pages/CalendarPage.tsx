import { useQuery } from '@tanstack/react-query';
import { CalendarDays } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Badge, Card, EmptyState, ErrorBanner, Skeleton } from '../components/ui';
import { formatIstDate } from '../lib/time';

interface NormalizedMilestone {
  title: string;
  startDate: string | null;
  endDate: string | null;
  category: string | null;
  description: string | null;
}

function normalizeMilestone(raw: unknown, idx: number): NormalizedMilestone {
  if (typeof raw === 'string') {
    return {
      title: raw.trim() || `Calendar Entry ${idx + 1}`,
      startDate: null,
      endDate: null,
      category: null,
      description: null,
    };
  }
  if (!raw || typeof raw !== 'object') {
    return {
      title: `Calendar Entry ${idx + 1}`,
      startDate: null,
      endDate: null,
      category: null,
      description: null,
    };
  }
  const o = raw as Record<string, unknown>;
  const rawTitle =
    o.title ?? o.event ?? o.name ?? o.label ?? o.activity ?? o.occasion ?? o.milestone;
  const rawDesc = typeof o.description === 'string' ? o.description.trim() : null;
  const titleStr = typeof rawTitle === 'string' ? rawTitle.trim() : '';
  const isGeneric = titleStr.toLowerCase() === 'milestone';

  const title =
    !isGeneric && titleStr
      ? titleStr
      : rawDesc && rawDesc.length <= 80
        ? rawDesc
        : typeof o.category === 'string' && o.category.trim()
          ? o.category.trim()
          : `Academic Event ${idx + 1}`;

  const startDate =
    typeof o.start_date === 'string'
      ? o.start_date
      : typeof o.date === 'string'
        ? o.date
        : typeof o.from === 'string'
          ? o.from
          : null;
  const endDate =
    typeof o.end_date === 'string'
      ? o.end_date
      : typeof o.to === 'string'
        ? o.to
        : null;
  const category =
    typeof o.type === 'string'
      ? o.type
      : typeof o.category === 'string'
        ? o.category
        : isGeneric
          ? 'Milestone'
          : null;

  return {
    title,
    startDate,
    endDate,
    category,
    description: rawDesc && rawDesc !== title ? rawDesc : null,
  };
}

export function CalendarPage() {
  const { repo, activeRoll } = useAuth();

  const query = useQuery({
    queryKey: ['academic-calendar', activeRoll],
    queryFn: () => repo.getAcademicCalendar(activeRoll),
    enabled: Boolean(activeRoll),
  });

  const raw = query.data;
  const rawItems: unknown[] = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object'
      ? Array.isArray((raw as Record<string, unknown>).events)
        ? ((raw as Record<string, unknown>).events as unknown[])
        : Array.isArray((raw as Record<string, unknown>).items)
          ? ((raw as Record<string, unknown>).items as unknown[])
          : Array.isArray((raw as Record<string, unknown>).milestones)
            ? ((raw as Record<string, unknown>).milestones as unknown[])
            : []
      : [];

  const items = rawItems.map((it, idx) => normalizeMilestone(it, idx));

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
                  {item.title}
                </p>
                {item.description && (
                  <p className="mt-0.5 text-xs text-[#5B6475] dark:text-slate-400">
                    {item.description}
                  </p>
                )}
                <p className="mt-0.5 text-xs text-[#5B6475] tabular-nums">
                  {item.startDate ? formatIstDate(item.startDate) : 'Date TBA'}
                  {item.endDate ? ` → ${formatIstDate(item.endDate)}` : ''}
                </p>
              </div>
              {item.category && (
                <Badge
                  variant={
                    item.category.toLowerCase().includes('exam')
                      ? 'gold'
                      : item.category.toLowerCase().includes('holiday')
                        ? 'present'
                        : 'info'
                  }
                >
                  {item.category}
                </Badge>
              )}
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
