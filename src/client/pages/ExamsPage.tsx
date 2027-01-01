import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, CheckCircle2, Clock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { EmptyState, ErrorBanner, Skeleton } from '../components/ui';
import { classNames } from '../lib/utils';

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function parseDateParts(dateStr?: string) {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return null;
  return {
    date: d,
    day: d.getDate(),
    month: MONTHS[d.getMonth()],
    weekday: WEEKDAYS[d.getDay()],
  };
}

function daysFromToday(target: Date, todayStr?: string): number {
  const ref = todayStr ? new Date(todayStr) : new Date();
  const a = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate()).getTime();
  const b = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  return Math.round((b - a) / (24 * 60 * 60 * 1000));
}

export function ExamsPage() {
  const { repo, activeRoll } = useAuth();

  const query = useQuery({
    queryKey: ['exams', activeRoll],
    queryFn: () => repo.getExams(activeRoll),
    enabled: Boolean(activeRoll),
  });

  const { upcoming, completed } = useMemo(() => {
    const list = query.data?.exams || [];
    const todayStr = query.data?.today;
    const up: Array<{ item: (typeof list)[number]; diff: number; parts: ReturnType<typeof parseDateParts> }> = [];
    const done: Array<{ item: (typeof list)[number]; diff: number; parts: ReturnType<typeof parseDateParts> }> = [];

    for (const item of list) {
      const parts = parseDateParts(item.date);
      const diff = parts ? daysFromToday(parts.date, todayStr) : 999;
      if (diff < 0) done.push({ item, diff, parts });
      else up.push({ item, diff, parts });
    }
    up.sort((a, b) => a.diff - b.diff);
    done.sort((a, b) => b.diff - a.diff);
    return { upcoming: up, completed: done };
  }, [query.data]);

  return (
    <div className="space-y-5 max-w-2xl mx-auto">
      {query.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : query.isError ? (
        <ErrorBanner error={query.error} onRetry={() => query.refetch()} />
      ) : upcoming.length === 0 && completed.length === 0 ? (
        <EmptyState
          icon={<CalendarDays className="h-8 w-8" />}
          title="No exam timetable published"
          description="Upcoming mid-semester and end-semester exam schedules will appear here."
        />
      ) : (
        <>
          {upcoming.length > 0 && (
            <div className="space-y-3">
              {upcoming.map(({ item, diff, parts }, idx) => {
                const isNext = idx === 0 && diff <= 1;
                const isSupply = String(item.exam_type || '').toLowerCase().includes('supply');
                const tag =
                  diff === 0
                    ? 'TODAY'
                    : diff === 1
                      ? 'TOMORROW'
                      : diff < 999
                        ? `IN ${diff} DAYS`
                        : 'UPCOMING';

                return (
                  <div
                    key={`${item.course_code}-${item.date}-${idx}`}
                    className={classNames(
                      'cvr-card flex items-stretch overflow-hidden',
                      isNext && 'border-[#E5B53A] ring-1 ring-[#E5B53A]/30'
                    )}
                  >
                    {/* Date column */}
                    <div className="w-20 shrink-0 flex flex-col items-center justify-center py-4 px-2 border-r border-[#E3E8F0] dark:border-slate-800 text-center tabular-nums">
                      <span className="text-2xl font-bold leading-none text-[#05245F] dark:text-white">
                        {parts ? parts.day : '—'}
                      </span>
                      <span className="mt-1 text-[11px] font-bold tracking-wider text-[#05245F] dark:text-sky-300">
                        {parts ? parts.month : ''}
                      </span>
                      <span className="text-[11px] text-[#8A94A6]">
                        {parts ? parts.weekday : ''}
                      </span>
                    </div>

                    {/* Details */}
                    <div className="flex-1 min-w-0 p-4 space-y-1">
                      <p
                        className={classNames(
                          'text-[11px] font-bold tracking-wider uppercase',
                          isNext ? 'text-[#7A5A00]' : 'text-[#5B6475]'
                        )}
                      >
                        {tag}
                      </p>
                      {(item.time || item.session) && (
                        <p className="inline-flex items-center gap-1 text-xs text-[#5B6475] dark:text-slate-400 tabular-nums">
                          <Clock className="h-3.5 w-3.5 text-[#8A94A6]" />
                          {[item.time, item.session].filter(Boolean).join(' · ')}
                        </p>
                      )}
                      <p className="text-sm font-bold text-[#05245F] dark:text-white leading-snug">
                        {item.course_name || 'Examination'}
                      </p>
                      <div className="flex items-center gap-2 flex-wrap pt-0.5">
                        {item.course_code && (
                          <span className="text-xs text-[#5B6475] dark:text-slate-400 tabular-nums">
                            {item.course_code}
                          </span>
                        )}
                        {isSupply && (
                          <span className="inline-flex items-center rounded-md border border-[#F0C2BF] bg-[#FDECEA] px-2 py-0.5 text-[11px] font-semibold text-[#B42318]">
                            Supply
                          </span>
                        )}
                        {item.room && (
                          <span className="text-xs text-[#8A94A6]">Room {item.room}</span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {completed.length > 0 && (
            <div className="space-y-2.5 pt-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#05245F] dark:text-slate-400">
                Completed
              </p>
              {completed.map(({ item, parts }, idx) => (
                <div
                  key={`done-${item.course_code}-${item.date}-${idx}`}
                  className="cvr-card flex items-stretch overflow-hidden opacity-60"
                >
                  <div className="w-20 shrink-0 flex flex-col items-center justify-center py-3 px-2 border-r border-[#E3E8F0] dark:border-slate-800 text-center tabular-nums">
                    <span className="text-xl font-bold leading-none text-[#8A94A6]">
                      {parts ? parts.day : '—'}
                    </span>
                    <span className="mt-0.5 text-[10px] font-bold tracking-wider text-[#8A94A6]">
                      {parts ? parts.month : ''}
                    </span>
                    <span className="text-[10px] text-[#8A94A6]">
                      {parts ? parts.weekday : ''}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0 p-3.5 flex flex-col justify-center">
                    <p className="text-sm font-semibold text-[#5B6475] dark:text-slate-300 truncate">
                      {item.course_name || 'Examination'}
                    </p>
                    <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs text-[#8A94A6] tabular-nums">
                      <span>{item.course_code}</span>
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#168B72]" />
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
