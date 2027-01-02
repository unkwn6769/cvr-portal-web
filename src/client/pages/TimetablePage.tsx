import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, User } from 'lucide-react';
import { DAYS_OF_WEEK, PERIOD_SLOTS } from '../../shared/endpoints';
import { useAuth } from '../context/AuthContext';
import { getIstClock } from '../lib/time';
import { Badge, Card, EmptyState, ErrorBanner, PageHeader, Skeleton } from '../components/ui';

export function TimetablePage() {
  const { repo, activeRoll } = useAuth();
  const clock = getIstClock();

  const initialDay = DAYS_OF_WEEK.includes(clock.weekday as (typeof DAYS_OF_WEEK)[number])
    ? clock.weekday
    : 'Monday';
  const [mobileDay, setMobileDay] = useState<string>(initialDay);
  const [facultyQuery, setFacultyQuery] = useState('');

  const timetableQ = useQuery({
    queryKey: ['timetable', activeRoll],
    queryFn: () => repo.getTimetable(activeRoll),
    enabled: Boolean(activeRoll),
  });

  const slots = useMemo(() => timetableQ.data?.slots || [], [timetableQ.data?.slots]);
  const rawFallback = (timetableQ.data as Record<string, unknown> | undefined)?.raw_fallback;

  const facultyDirectory = useMemo(() => {
    const map = new Map<string, { faculty: string; courses: Set<string>; rooms: Set<string> }>();
    for (const s of slots) {
      if (!s.faculty || s.type === 'Break') continue;
      const existing = map.get(s.faculty) || {
        faculty: s.faculty,
        courses: new Set<string>(),
        rooms: new Set<string>(),
      };
      if (s.course_code || s.course_name) {
        existing.courses.add(`${s.course_code} ${s.course_name}`.trim());
      }
      if (s.room_label) existing.rooms.add(s.room_label);
      map.set(s.faculty, existing);
    }
    const q = facultyQuery.trim().toLowerCase();
    return Array.from(map.values())
      .filter(
        (entry) =>
          !q ||
          entry.faculty.toLowerCase().includes(q) ||
          Array.from(entry.courses).some((c) => c.toLowerCase().includes(q))
      )
      .sort((a, b) => a.faculty.localeCompare(b.faculty));
  }, [slots, facultyQuery]);

  const getCell = (day: string, periodId: string) =>
    slots.find((s) => s.day.toLowerCase() === day.toLowerCase() && s.period.toUpperCase() === periodId);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Timetable"
        subtitle={`Weekly Mon–Sat grid (P1–P7, Asia/Kolkata) · Live time: ${clock.timeLabel}`}
      />

      {timetableQ.isLoading ? (
        <Skeleton className="h-96" />
      ) : timetableQ.error ? (
        <ErrorBanner error={timetableQ.error} onRetry={() => timetableQ.refetch()} />
      ) : slots.length === 0 && rawFallback ? (
        <Card className="space-y-3">
          <h2 className="text-sm font-bold text-[#05245F] dark:text-white">
            Timetable Data Received (Unmapped Format)
          </h2>
          <p className="text-xs text-[#5B6475]">
            The live server returned a schedule shape that couldn&apos;t be mapped into the P1–P7 grid yet. Top-level keys are also logged in Settings → Diagnostics.
          </p>
          <pre className="rounded-xl bg-[#F5F7FB] dark:bg-slate-900 p-4 text-[11px] overflow-auto max-h-96 text-[#1F2A44] dark:text-slate-300">
            {JSON.stringify(rawFallback, null, 2)}
          </pre>
        </Card>
      ) : slots.length === 0 ? (
        <EmptyState
          title="No timetable published yet"
          description="Your weekly class schedule will appear here once updated by your department."
        />
      ) : (
        <>
          {/* Desktop Grid */}
          <Card className="hidden lg:block overflow-x-auto p-0">
            <table className="w-full text-xs border-collapse min-w-[920px]">
              <thead>
                <tr className="border-b border-[#E3E8F0] dark:border-slate-800 bg-[#F5F7FB] dark:bg-slate-800/50">
                  <th className="p-3 text-left font-semibold w-28">Day</th>
                  {PERIOD_SLOTS.map((p) => (
                    <th
                      key={p.id}
                      className={`p-3 text-left font-semibold ${
                        clock.currentPeriodId === p.id ? 'text-[#0A4AA8] dark:text-sky-400' : ''
                      }`}
                    >
                      <div>{p.label}</div>
                      <div className="text-[10px] font-normal text-[#5B6475]">
                        {p.start}–{p.end}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {DAYS_OF_WEEK.map((day) => {
                  const isToday = clock.weekday.toLowerCase() === day.toLowerCase();
                  return (
                    <tr
                      key={day}
                      className={`border-b border-[#E3E8F0]/70 dark:border-slate-800/80 last:border-b-0 ${
                        isToday ? 'bg-[#EEF3FC]/40 dark:bg-sky-950/10' : ''
                      }`}
                    >
                      <td className="p-3 font-semibold align-top">
                        <div>{day}</div>
                        {isToday && <Badge variant="info" className="mt-1">Today</Badge>}
                      </td>
                      {PERIOD_SLOTS.map((p) => {
                        const cell = getCell(day, p.id);
                        const isLive = isToday && clock.currentPeriodId === p.id;
                        if (p.isBreak || cell?.type === 'Break') {
                          return (
                            <td
                              key={p.id}
                              className="p-2 text-center text-[10px] font-medium text-[#8A94A6] bg-[#F5F7FB]/80 dark:bg-slate-900/60"
                            >
                              Lunch
                            </td>
                          );
                        }
                        if (!cell) {
                          return (
                            <td key={p.id} className="p-2 text-[#CBD5E1] dark:text-slate-700 align-top">
                              —
                            </td>
                          );
                        }
                        return (
                          <td
                            key={p.id}
                            className={`p-2 align-top ${
                              isLive ? 'bg-[#E8EEF9] dark:bg-sky-950/60 ring-1 ring-inset ring-[#0A4AA8]' : ''
                            }`}
                          >
                            <div
                              className={`rounded-lg p-2 border h-full ${
                                cell.type === 'Practical'
                                  ? 'border-[#DCE8FA] dark:border-indigo-900 bg-[#EEF3FC] dark:bg-indigo-950/30'
                                  : 'border-[#E6EBF2] dark:border-slate-800 bg-white dark:bg-slate-900'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-bold text-[11px] text-[#05245F] dark:text-white">
                                  {cell.course_code}
                                </span>
                                <span className="text-[9px] uppercase text-[#8A94A6]">{cell.type}</span>
                              </div>
                              <p className="mt-0.5 font-medium text-[#111827] dark:text-slate-100 line-clamp-2">
                                {cell.course_name}
                              </p>
                              {cell.faculty && (
                                <p className="mt-1 text-[10px] text-[#5B6475] truncate">{cell.faculty}</p>
                              )}
                              {cell.room_label && (
                                <p className="text-[10px] text-[#8A94A6]">{cell.room_label}</p>
                              )}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>

          {/* Mobile Day Tabs */}
          <div className="lg:hidden space-y-4">
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {DAYS_OF_WEEK.map((day) => (
                <button
                  key={day}
                  type="button"
                  onClick={() => setMobileDay(day)}
                  className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                    mobileDay === day
                      ? 'bg-[#05245F] text-white'
                      : 'bg-white dark:bg-slate-900 border border-[#E6EBF2] dark:border-slate-800 text-[#5B6475] dark:text-slate-300'
                  }`}
                >
                  {day.slice(0, 3)}
                </button>
              ))}
            </div>
            <div className="space-y-2.5">
              {PERIOD_SLOTS.map((p) => {
                const cell = getCell(mobileDay, p.id);
                const isLive = mobileDay === clock.weekday && clock.currentPeriodId === p.id;
                return (
                  <Card key={p.id} className={`p-3.5 ${isLive ? 'ring-2 ring-[#0A4AA8]' : ''}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold text-[#5B6475]">
                          {p.label} · {p.start}–{p.end}
                        </p>
                        <p className="text-sm font-semibold mt-0.5 text-[#111827] dark:text-white">
                          {p.isBreak ? 'Lunch Break' : cell?.course_name || 'Free Period'}
                        </p>
                        {cell?.faculty && (
                          <p className="text-xs text-[#5B6475] mt-0.5">{cell.faculty}</p>
                        )}
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        {isLive && <Badge variant="info">LIVE</Badge>}
                        {cell?.room_label && <Badge variant="neutral">{cell.room_label}</Badge>}
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          </div>

          {/* Searchable Faculty Directory */}
          {facultyDirectory.length > 0 && (
            <Card className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <h2 className="text-sm font-bold text-[#05245F] dark:text-white">
                  Faculty Directory (from Timetable)
                </h2>
                <div className="relative w-full sm:w-64">
                  <Search className="h-4 w-4 text-[#8A94A6] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search faculty or course…"
                    value={facultyQuery}
                    onChange={(e) => setFacultyQuery(e.target.value)}
                    className="w-full rounded-xl border border-[#E6EBF2] dark:border-slate-700 bg-[#F5F7FB] dark:bg-slate-800 pl-9 pr-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#0A4AA8]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {facultyDirectory.map((entry) => (
                  <div
                    key={entry.faculty}
                    className="rounded-xl border border-[#E6EBF2] dark:border-slate-800 p-3.5 space-y-1.5 text-xs"
                  >
                    <p className="font-semibold inline-flex items-center gap-1.5 text-[#111827] dark:text-slate-100">
                      <User className="h-3.5 w-3.5 text-[#0A4AA8]" />
                      {entry.faculty}
                    </p>
                    <p className="text-[#5B6475] dark:text-slate-400">
                      {Array.from(entry.courses).join(', ')}
                    </p>
                    {entry.rooms.size > 0 && (
                      <p className="text-[11px] text-[#8A94A6]">
                        Rooms: {Array.from(entry.rooms).join(', ')}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
