import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Clock, Info, MapPin, Search, User, Users, X } from 'lucide-react';
import { DAYS_OF_WEEK, PERIOD_SLOTS } from '../../shared/endpoints';
import type { TimetableSlot } from '../../shared/schemas';
import { useAuth } from '../context/AuthContext';
import { getIstClock } from '../lib/time';
import { Badge, Card, EmptyState, ErrorBanner, PageHeader, Skeleton } from '../components/ui';

function slotTimeRange(cell: TimetableSlot, fallbackStart: string, fallbackEnd: string): string {
  const start = cell.start_time || fallbackStart;
  const end = cell.end_time || fallbackEnd;
  return `${start}–${end}`;
}

export function TimetablePage() {
  const { repo, activeRoll } = useAuth();
  const clock = getIstClock();

  const initialDay = DAYS_OF_WEEK.includes(clock.weekday as (typeof DAYS_OF_WEEK)[number])
    ? clock.weekday
    : 'Monday';
  const [mobileDay, setMobileDay] = useState<string>(initialDay);
  const [facultyQuery, setFacultyQuery] = useState('');
  const [selectedCell, setSelectedCell] = useState<{
    slot: TimetableSlot;
    periodLabel: string;
    timeRange: string;
  } | null>(null);

  const timetableQ = useQuery({
    queryKey: ['timetable', activeRoll],
    queryFn: () => repo.getTimetable(activeRoll),
    enabled: Boolean(activeRoll),
  });

  const slots = useMemo(() => timetableQ.data?.slots || [], [timetableQ.data?.slots]);
  const apiNote =
    typeof timetableQ.data?.note === 'string' && timetableQ.data.note.trim()
      ? timetableQ.data.note.trim()
      : null;
  const rawFallback = (timetableQ.data as Record<string, unknown> | undefined)?.raw_fallback;

  const facultyDirectory = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        courseCode: string;
        courseName: string;
        courseType: TimetableSlot['type'];
        faculty: string;
        rooms: Set<string>;
      }
    >();
    for (const s of slots) {
      if (s.type === 'Break' || s.type === 'Free') continue;
      if (!s.faculty && !s.course_code && !s.course_name) continue;
      const faculty = s.faculty || '—';
      const courseCode = s.course_code || '—';
      const courseName = s.course_name || s.course_code || '—';
      const courseType = s.type || 'Theory';
      const key = `${courseCode}::${faculty}::${courseType}`.toLowerCase();
      const existing = map.get(key) || {
        key,
        courseCode,
        courseName,
        courseType,
        faculty,
        rooms: new Set<string>(),
      };
      if (s.room_label) existing.rooms.add(s.room_label);
      map.set(key, existing);
    }
    const q = facultyQuery.trim().toLowerCase();
    return Array.from(map.values())
      .filter(
        (entry) =>
          !q ||
          entry.faculty.toLowerCase().includes(q) ||
          entry.courseCode.toLowerCase().includes(q) ||
          entry.courseName.toLowerCase().includes(q) ||
          entry.courseType.toLowerCase().includes(q)
      )
      .sort((a, b) => a.faculty.localeCompare(b.faculty) || a.courseCode.localeCompare(b.courseCode));
  }, [slots, facultyQuery]);

  const getCell = (day: string, periodId: string) =>
    slots.find((s) => s.day.toLowerCase() === day.toLowerCase() && s.period.toUpperCase() === periodId);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Timetable"
        subtitle={`Weekly Mon–Sat grid (P1–P7, Asia/Kolkata) · Live time: ${clock.timeLabel}`}
      />

      {apiNote && (
        <div className="flex items-start gap-2 rounded-2xl bg-[#E8EEF9] px-4 py-2.5 text-xs text-[#05245F]">
          <Info className="h-4 w-4 shrink-0 mt-0.5 text-[#0A4AA8]" />
          <span>{apiNote}</span>
        </div>
      )}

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
            <table className="w-full text-xs border-collapse min-w-[960px]">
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
                      <div>{p.isBreak ? 'Lunch' : p.label}</div>
                      <div className="text-[10px] font-normal text-[#5B6475] tabular-nums">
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
                        if (cell?.type === 'Break' || (p.isBreak && !cell)) {
                          return (
                            <td
                              key={p.id}
                              className="p-2 text-center text-[10px] font-medium text-[#8A94A6] bg-[#F5F7FB]/80 dark:bg-slate-900/60"
                            >
                              Lunch
                            </td>
                          );
                        }
                        if (!cell || cell.type === 'Free') {
                          return (
                            <td key={p.id} className="p-2 text-[#CBD5E1] dark:text-slate-700 align-top">
                              —
                            </td>
                          );
                        }
                        const timeRange = slotTimeRange(cell, p.start, p.end);
                        return (
                          <td
                            key={p.id}
                            className={`p-2 align-top ${
                              isLive ? 'bg-[#E8EEF9] dark:bg-sky-950/60 ring-1 ring-inset ring-[#0A4AA8]' : ''
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedCell({
                                  slot: cell,
                                  periodLabel: p.isBreak ? 'Lunch' : p.label,
                                  timeRange,
                                })
                              }
                              className={`w-full text-left rounded-lg p-2 border h-full cursor-pointer transition-colors hover:border-[#05245F]/40 ${
                                cell.type === 'Practical'
                                  ? 'border-[#DCE8FA] dark:border-indigo-900 bg-[#EEF3FC] dark:bg-indigo-950/30'
                                  : 'border-[#E6EBF2] dark:border-slate-800 bg-white dark:bg-slate-900'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-bold text-[11px] text-[#05245F] dark:text-white truncate">
                                  {cell.course_code || '—'}
                                </span>
                                <span
                                  className={`shrink-0 rounded px-1 py-0.5 text-[9px] font-semibold uppercase ${
                                    cell.type === 'Practical'
                                      ? 'bg-[#DCE8FA] text-[#05245F]'
                                      : 'bg-[#F1F5F9] text-[#5B6475]'
                                  }`}
                                >
                                  {cell.type}
                                </span>
                              </div>
                              <p className="mt-0.5 font-medium text-[#111827] dark:text-slate-100 line-clamp-2">
                                {cell.course_name || '—'}
                              </p>
                              {cell.faculty && (
                                <p className="mt-1 text-[10px] text-[#5B6475] truncate">{cell.faculty}</p>
                              )}
                              <p className="text-[10px] text-[#8A94A6] truncate">
                                {cell.room_label || '—'}
                                {cell.batch_name ? ` · ${cell.batch_name}` : ''}
                              </p>
                            </button>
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
                const isBreak = cell?.type === 'Break' || (p.isBreak && !cell);
                const timeRange = cell ? slotTimeRange(cell, p.start, p.end) : `${p.start}–${p.end}`;
                return (
                  <Card
                    key={p.id}
                    className={`p-3.5 ${isLive ? 'ring-2 ring-[#0A4AA8]' : ''} ${
                      cell && !isBreak ? 'hover:border-[#05245F]/30' : ''
                    }`}
                  >
                    {cell && !isBreak ? (
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedCell({
                            slot: cell,
                            periodLabel: p.isBreak ? 'Lunch' : p.label,
                            timeRange,
                          })
                        }
                        className="w-full text-left flex items-start justify-between gap-3 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#5B6475] tabular-nums">
                            {p.isBreak ? 'Lunch' : p.label} · {timeRange}
                          </p>
                          <p className="text-sm font-semibold mt-0.5 text-[#111827] dark:text-white">
                            {cell.course_name || '—'}
                          </p>
                          <p className="text-xs text-[#5B6475] mt-0.5">
                            {[cell.course_code, cell.faculty].filter(Boolean).join(' · ') || '—'}
                          </p>
                        </div>
                        <div className="flex flex-col items-end gap-1 shrink-0">
                          {isLive && <Badge variant="info">LIVE</Badge>}
                          <Badge variant={cell.type === 'Practical' ? 'info' : 'neutral'}>
                            {cell.type}
                          </Badge>
                          {cell.room_label && <Badge variant="neutral">{cell.room_label}</Badge>}
                        </div>
                      </button>
                    ) : (
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#5B6475] tabular-nums">
                            {p.isBreak ? 'Lunch' : p.label} · {timeRange}
                          </p>
                          <p className="text-sm font-semibold mt-0.5 text-[#111827] dark:text-white">
                            {isBreak ? 'Lunch Break' : 'Free Period'}
                          </p>
                        </div>
                        <div className="flex flex-col items-end gap-1 shrink-0">
                          {isLive && <Badge variant="info">LIVE</Badge>}
                        </div>
                      </div>
                    )}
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
                    key={entry.key}
                    className="rounded-xl border border-[#E6EBF2] dark:border-slate-800 p-3.5 space-y-1.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold inline-flex items-center gap-1.5 text-[#111827] dark:text-slate-100">
                        <User className="h-3.5 w-3.5 text-[#0A4AA8] shrink-0" />
                        <span>{entry.faculty}</span>
                      </p>
                      <Badge variant={entry.courseType === 'Practical' ? 'info' : 'neutral'}>
                        {entry.courseType}
                      </Badge>
                    </div>
                    <p className="text-[#5B6475] dark:text-slate-400">
                      <span className="font-semibold text-[#05245F] dark:text-slate-200">
                        {entry.courseCode}
                      </span>{' '}
                      · {entry.courseName}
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

      {/* Cell Detail Modal */}
      {selectedCell && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#05245F]/40 backdrop-blur-xs p-4"
          onClick={() => setSelectedCell(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-[#E6EBF2] dark:border-slate-800 shadow-xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-[#0A4AA8] tabular-nums">
                    {selectedCell.slot.course_code || '—'}
                  </span>
                  <Badge variant={selectedCell.slot.type === 'Practical' ? 'info' : 'neutral'}>
                    {selectedCell.slot.type}
                  </Badge>
                </div>
                <h3 className="text-base font-bold text-[#05245F] dark:text-white">
                  {selectedCell.slot.course_name || '—'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCell(null)}
                className="p-1.5 rounded-full hover:bg-[#E8EEF9] text-[#5B6475] cursor-pointer"
                aria-label="Close details"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs text-[#1F2A44] dark:text-slate-200">
              <div className="flex items-center gap-2.5">
                <Clock className="h-4 w-4 text-[#0A4AA8] shrink-0" />
                <span>
                  {selectedCell.slot.day} · {selectedCell.periodLabel} ·{' '}
                  <span className="tabular-nums font-medium">{selectedCell.timeRange}</span>
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <User className="h-4 w-4 text-[#0A4AA8] shrink-0" />
                <span>{selectedCell.slot.faculty || '—'}</span>
              </div>
              <div className="flex items-center gap-2.5">
                <MapPin className="h-4 w-4 text-[#0A4AA8] shrink-0" />
                <span>Room: {selectedCell.slot.room_label || '—'}</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Users className="h-4 w-4 text-[#0A4AA8] shrink-0" />
                <span>Batch: {selectedCell.slot.batch_name || '—'}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
