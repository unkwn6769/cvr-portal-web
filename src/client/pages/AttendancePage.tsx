import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Calculator, ChevronLeft, ChevronRight, Info, RefreshCw, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { calculateAttendanceBuffer, isSubstitutionSlot } from '../lib/attendance';
import { formatDayHeading, getIstClock, getMonthRange } from '../lib/time';
import { Badge, Card, EmptyState, SegmentedTabs, Skeleton } from '../components/ui';

type Tab = 'overview' | 'subjects';

function AttendanceRing({ percent }: { percent: number }) {
  const clamped = Math.max(0, Math.min(100, percent));
  const r = 52;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;
  return (
    <div className="relative h-36 w-36 mx-auto">
      <svg className="h-36 w-36 -rotate-90" viewBox="0 0 120 120">
        <circle cx="60" cy="60" r={r} fill="none" stroke="#E8EEF9" strokeWidth="10" />
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          stroke={clamped >= 75 ? '#168B72' : clamped >= 65 ? '#E8A400' : '#B42318'}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-2xl font-bold text-[#05245F] dark:text-white tabular-nums">
          {clamped.toFixed(1)}%
        </span>
        <span className="text-[11px] text-[#5B6475]">Overall Attendance</span>
      </div>
    </div>
  );
}

export function AttendancePage() {
  const { repo, activeRoll, showPercentagesOverride } = useAuth();
  const clock = getIstClock();
  const now = new Date();

  const [tab, setTab] = useState<Tab>('overview');
  const [monthOffset, setMonthOffset] = useState(0);
  const [selectedDate, setSelectedDate] = useState<string>(clock.dateIso);
  const [subjectDrawer, setSubjectDrawer] = useState<{ code: string; name: string } | null>(null);
  const [calcOpen, setCalcOpen] = useState(false);
  const [targetPercent, setTargetPercent] = useState(75);

  const monthInfo = useMemo(() => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + monthOffset, 1));
    return getMonthRange(d.getUTCFullYear(), d.getUTCMonth());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [monthOffset]);

  const overviewQ = useQuery({
    queryKey: ['attendance-overview', activeRoll],
    queryFn: () => repo.getAttendanceOverview(activeRoll),
    enabled: Boolean(activeRoll),
    retry: false,
  });

  const featuresQ = useQuery({
    queryKey: ['features'],
    queryFn: () => repo.getFeatures(),
  });

  const semesterQ = useQuery({
    queryKey: ['attendance-semester', activeRoll],
    queryFn: () => repo.getAttendanceSemester(activeRoll),
    enabled: Boolean(activeRoll),
  });

  const timetableQ = useQuery({
    queryKey: ['timetable', activeRoll],
    queryFn: () => repo.getTimetable(activeRoll),
    enabled: Boolean(activeRoll),
  });

  const dailyMonthQ = useQuery({
    queryKey: ['attendance-daily', activeRoll, monthInfo.from, monthInfo.to],
    queryFn: () => repo.getAttendanceDaily(activeRoll, monthInfo.from, monthInfo.to),
    enabled: Boolean(activeRoll),
  });

  const dailySelectedQ = useQuery({
    queryKey: ['attendance-day', activeRoll, selectedDate],
    queryFn: () => repo.getAttendanceDaily(activeRoll, selectedDate, selectedDate),
    enabled: Boolean(activeRoll),
  });

  // Always show exact percentages unless the user explicitly toggles them off in Settings
  const pctFlagDisabled = featuresQ.data?.attendance_subjectwise_percentage === false;
  const showRowPercent = showPercentagesOverride;

  // Manual fallback aggregation directly from daily attendance slots
  const manualTotals = useMemo(() => {
    let present = 0;
    let total = 0;
    const bySubject = new Map<string, { course_code: string; course_name: string; attended: number; total: number }>();

    for (const day of dailyMonthQ.data?.days || []) {
      for (const s of day.slots || []) {
        if (s.status !== 'present' && s.status !== 'absent' && s.status !== 'od') continue;
        const isPresent = s.status === 'present' || s.status === 'od';
        total += 1;
        if (isPresent) present += 1;

        const key = (s.course_code || s.course_name || 'UNKNOWN').trim();
        const prev = bySubject.get(key) || {
          course_code: s.course_code || key,
          course_name: s.course_name || s.course_code || key,
          attended: 0,
          total: 0,
        };
        prev.total += 1;
        if (isPresent) prev.attended += 1;
        bySubject.set(key, prev);
      }
    }

    return {
      present,
      total,
      absent: Math.max(0, total - present),
      subjects: Array.from(bySubject.values()),
    };
  }, [dailyMonthQ.data]);

  const ovObj =
    overviewQ.data && typeof overviewQ.data === 'object'
      ? (overviewQ.data as Record<string, unknown>)
      : {};
  const ovPresent =
    typeof ovObj.present === 'number'
      ? ovObj.present
      : typeof ovObj.attended === 'number'
        ? ovObj.attended
        : null;
  const ovTotal =
    typeof ovObj.total === 'number'
      ? ovObj.total
      : typeof ovObj.total_classes === 'number'
        ? ovObj.total_classes
        : null;

  const semPresent = semesterQ.data?.overall_attended ?? 0;
  const semTotal = semesterQ.data?.overall_total ?? 0;

  const presentCount =
    ovPresent !== null && (ovTotal ?? 0) > 0
      ? ovPresent
      : semTotal > 0
        ? semPresent
        : manualTotals.present;
  const totalCount =
    ovTotal !== null && ovTotal > 0
      ? ovTotal
      : semTotal > 0
        ? semTotal
        : manualTotals.total;
  const absentCount =
    typeof ovObj.absent === 'number' && ovTotal !== null && ovTotal > 0
      ? ovObj.absent
      : Math.max(0, totalCount - presentCount);

  const overallPct =
    totalCount > 0
      ? (presentCount / totalCount) * 100
      : typeof ovObj.percentage === 'number'
        ? ovObj.percentage
        : typeof semesterQ.data?.overall_percentage === 'number'
          ? semesterQ.data.overall_percentage
          : 0;

  const usingManualFallback =
    (ovTotal === null || ovTotal === 0) && semTotal === 0 && manualTotals.total > 0;

  const subjectsList = useMemo(() => {
    const apiSubjects = semesterQ.data?.subjects || [];
    if (apiSubjects.length > 0) return apiSubjects;
    return manualTotals.subjects.map((m) => ({
      ...m,
      percentage: m.total > 0 ? (m.attended / m.total) * 100 : 0,
    }));
  }, [semesterQ.data?.subjects, manualTotals.subjects]);

  const shiftDate = (delta: number) => {
    const d = new Date(`${selectedDate}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + delta);
    setSelectedDate(d.toISOString().slice(0, 10));
  };

  const daySlots = dailySelectedQ.data?.days?.[0]?.slots || [];
  const timetableSlots = timetableQ.data?.slots || [];
  const overallBuffer = calculateAttendanceBuffer(presentCount, totalCount, targetPercent);

  const monthDaysMap = useMemo(() => {
    const map = new Map<string, { status: 'present' | 'absent' | 'none' }>();
    for (const day of dailyMonthQ.data?.days || []) {
      const hasAbsent = day.slots.some((s) => s.status === 'absent');
      const hasPresent = day.slots.some((s) => s.status === 'present');
      map.set(day.date, { status: hasAbsent ? 'absent' : hasPresent ? 'present' : 'none' });
    }
    return map;
  }, [dailyMonthQ.data]);

  const calendarCells = useMemo(() => {
    const first = new Date(`${monthInfo.from}T12:00:00Z`);
    const last = new Date(`${monthInfo.to}T12:00:00Z`);
    const leadingBlanks = first.getUTCDay();
    const daysInMonth = last.getUTCDate();
    const cells: Array<{ date: string | null; num?: number }> = [];
    for (let i = 0; i < leadingBlanks; i++) cells.push({ date: null });
    for (let n = 1; n <= daysInMonth; n++) {
      cells.push({ date: `${monthInfo.from.slice(0, 8)}${String(n).padStart(2, '0')}`, num: n });
    }
    return cells;
  }, [monthInfo]);

  return (
    <div className="space-y-4">
      <SegmentedTabs
        options={[
          { id: 'overview', label: 'Overview' },
          { id: 'subjects', label: 'Subject-wise' },
        ]}
        value={tab}
        onChange={setTab}
      />

      {/* Non-blocking compact policy / availability info strip */}
      <div className="flex items-center gap-2.5 rounded-2xl bg-[#E8EEF9] px-4 py-2.5 text-xs text-[#05245F]">
        <Info className="h-4 w-4 shrink-0 text-[#0A4AA8]" />
        <span className="font-medium">
          Attendance is available until the 12th week of the semester.
          {usingManualFallback
            ? ' Totals below are calculated directly from daily records.'
            : pctFlagDisabled
              ? ' Showing computed percentages from available attendance records.'
              : ''}
        </span>
      </div>

      {tab === 'overview' && (
        <div className="space-y-4">
          {semesterQ.isLoading && overviewQ.isLoading && dailyMonthQ.isLoading ? (
            <Skeleton className="h-56" />
          ) : (
            <Card className="space-y-5">
              <AttendanceRing percent={overallPct} />
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-2xl bg-[#F5F7FB] border border-[#E6EBF2] py-3">
                  <p className="text-xl font-bold text-[#168B72] tabular-nums">{presentCount}</p>
                  <p className="text-[11px] font-medium text-[#5B6475]">Present</p>
                </div>
                <div className="rounded-2xl bg-[#F5F7FB] border border-[#E6EBF2] py-3">
                  <p className="text-xl font-bold text-[#B42318] tabular-nums">{absentCount}</p>
                  <p className="text-[11px] font-medium text-[#5B6475]">Absent</p>
                </div>
                <div className="rounded-2xl bg-[#F5F7FB] border border-[#E6EBF2] py-3">
                  <p className="text-xl font-bold text-[#05245F] tabular-nums">{totalCount}</p>
                  <p className="text-[11px] font-medium text-[#5B6475]">Total</p>
                </div>
              </div>
            </Card>
          )}

          {/* Monthly Calendar */}
          <Card className="space-y-4">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setMonthOffset((m) => m - 1)}
                className="p-1.5 rounded-full hover:bg-[#E8EEF9] text-[#05245F] cursor-pointer"
                aria-label="Previous month"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <div className="text-center">
                <p className="text-sm font-bold text-[#05245F] dark:text-white">{monthInfo.label}</p>
                <p className="text-[11px] text-[#5B6475]">Daily Attendance</p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setMonthOffset((m) => m + 1)}
                  className="p-1.5 rounded-full hover:bg-[#E8EEF9] text-[#05245F] cursor-pointer"
                  aria-label="Next month"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => dailyMonthQ.refetch()}
                  className="p-1.5 rounded-full hover:bg-[#E8EEF9] text-[#0A4AA8] cursor-pointer"
                  aria-label="Refresh attendance"
                >
                  <RefreshCw className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-y-2 text-center">
              {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
                <span key={i} className="text-[11px] font-semibold text-[#8A94A6]">
                  {d}
                </span>
              ))}
              {calendarCells.map((cell, idx) => {
                if (!cell.date) return <span key={idx} />;
                const info = monthDaysMap.get(cell.date);
                const isToday = cell.date === clock.dateIso;
                const isSelected = cell.date === selectedDate;
                let ring = 'border-[#E3E8F0] text-[#5B6475]';
                if (info?.status === 'present') ring = 'border-[#168B72] text-[#05245F] font-bold border-2';
                if (info?.status === 'absent') ring = 'border-[#B42318] text-[#B42318] font-bold border-2';
                if (isToday) ring = 'border-[#E8A400] border-dashed border-2 text-[#7A5A00] font-bold';
                return (
                  <button
                    key={cell.date}
                    type="button"
                    onClick={() => setSelectedDate(cell.date!)}
                    className={`mx-auto h-9 w-9 rounded-full border text-xs tabular-nums flex items-center justify-center cursor-pointer transition-transform ${ring} ${
                      isSelected ? 'bg-[#E8EEF9] scale-105' : 'bg-white'
                    }`}
                  >
                    {cell.num}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-4 text-[11px] text-[#5B6475] pt-1">
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#168B72]" /> Present</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#B42318]" /> Absent</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#E8A400]" /> Today</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#CBD5E1]" /> Not yet</span>
            </div>
          </Card>

          {/* Daily Date Switcher & Period Rows */}
          <Card className="p-0 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#E3E8F0]">
              <button type="button" onClick={() => shiftDate(-1)} className="p-1.5 rounded-full hover:bg-[#E8EEF9] text-[#05245F] cursor-pointer" aria-label="Previous day">
                <ChevronLeft className="h-5 w-5" />
              </button>
              <span className="text-sm font-bold text-[#05245F] dark:text-white">
                {formatDayHeading(selectedDate)}
              </span>
              <button type="button" onClick={() => shiftDate(1)} className="p-1.5 rounded-full hover:bg-[#E8EEF9] text-[#05245F] cursor-pointer" aria-label="Next day">
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>

            {dailySelectedQ.isLoading ? (
              <div className="p-4"><Skeleton className="h-32" /></div>
            ) : daySlots.length === 0 ? (
              <div className="p-5"><EmptyState title="No periods logged for this date" /></div>
            ) : (
              <div className="divide-y divide-[#E3E8F0] dark:divide-slate-800">
                {daySlots.map((slot, idx) => {
                  const rawSlot = slot as Record<string, unknown>;
                  const isSub = Boolean(rawSlot.rescheduled) || isSubstitutionSlot(selectedDate, slot, timetableSlots);
                  const noteText =
                    typeof rawSlot.rescheduled_note === 'string'
                      ? rawSlot.rescheduled_note
                      : isSub
                        ? 'Marked instead of scheduled weekly period'
                        : null;
                  const unit = typeof rawSlot.unit === 'string' ? rawSlot.unit : null;
                  const topic = typeof rawSlot.topic === 'string' ? rawSlot.topic : null;

                  return (
                    <div key={`${slot.period}-${idx}`} className="px-4 py-3.5 flex items-start justify-between gap-3">
                      <div className="space-y-0.5 min-w-0">
                        <p className="text-sm font-bold text-[#111827] dark:text-white">
                          {slot.course_name || slot.course_code}
                        </p>
                        <p className="text-xs text-[#5B6475] tabular-nums">
                          {slot.course_code}
                          {slot.start_time && slot.end_time ? ` · ${slot.start_time} - ${slot.end_time}` : ` · ${slot.period}`}
                        </p>
                        {(unit || topic) && (
                          <p className="text-xs text-[#8A94A6]">
                            {[unit, topic].filter(Boolean).join(' · ')}
                          </p>
                        )}
                        {slot.faculty && (
                          <p className="text-xs text-[#5B6475]">Given by {slot.faculty}</p>
                        )}
                        {isSub && noteText && (
                          <p className="text-xs text-[#B58100] font-medium pt-0.5">{noteText}</p>
                        )}
                      </div>
                      <div className="shrink-0 pt-0.5">
                        {isSub ? (
                          <Badge variant="gold">Rescheduled</Badge>
                        ) : slot.status === 'present' ? (
                          <Badge variant="present">Present</Badge>
                        ) : slot.status === 'absent' ? (
                          <Badge variant="absent">Absent</Badge>
                        ) : (
                          <Badge variant="neutral">Not recorded</Badge>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Expandable Safe-Bunk & Recovery Calculator */}
          <Card className="space-y-3">
            <button
              type="button"
              onClick={() => setCalcOpen((o) => !o)}
              className="w-full flex items-center justify-between text-sm font-bold text-[#05245F] cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Calculator className="h-4 w-4" />
                Safe-Bunk &amp; Recovery Calculator
              </span>
              <span className="text-xs text-[#0A4AA8]">{calcOpen ? 'Hide' : 'Expand'}</span>
            </button>

            {calcOpen && (
              <div className="pt-2 space-y-3">
                <div className="flex items-center gap-2">
                  {[65, 75, 80, 85].map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTargetPercent(t)}
                      className={`rounded-full px-3 py-1 text-xs font-semibold cursor-pointer ${
                        targetPercent === t ? 'bg-[#05245F] text-white' : 'bg-[#E8EEF9] text-[#05245F]'
                      }`}
                    >
                      {t}%
                    </button>
                  ))}
                </div>
                <div className="rounded-xl bg-[#F5F7FB] p-3.5 text-xs flex items-center justify-between gap-3">
                  <span>Current: <strong className="tabular-nums">{overallBuffer.currentPercent.toFixed(1)}%</strong></span>
                  {overallBuffer.mustAttend > 0 ? (
                    <span className="font-bold text-[#B42318]">
                      Attend next {overallBuffer.mustAttend} classes
                    </span>
                  ) : (
                    <span className="font-bold text-[#168B72]">
                      Can miss up to {overallBuffer.canMiss} classes
                    </span>
                  )}
                </div>
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === 'subjects' && (
        <div className="space-y-3">
          {subjectsList.length === 0 ? (
            <EmptyState
              title="No subject-wise attendance yet"
              description="Once classes are marked for this month or semester, subject counts and percentages will appear here automatically."
            />
          ) : (
            subjectsList.map((sub, i) => {
              const pct =
                sub.percentage !== undefined && sub.percentage !== null
                  ? sub.percentage
                  : sub.total > 0
                    ? (sub.attended / sub.total) * 100
                    : 0;
              return (
                <button
                  key={`${sub.course_code}-${i}`}
                  type="button"
                  onClick={() => setSubjectDrawer({ code: sub.course_code, name: sub.course_name })}
                  className="w-full cvr-card px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:border-[#05245F]/30 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#111827] dark:text-white truncate">
                      {sub.course_name || sub.course_code}
                    </p>
                    <p className="text-xs text-[#5B6475] tabular-nums">
                      {sub.course_code} · {sub.attended}/{sub.total} classes
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {showRowPercent && (
                      <Badge variant={pct >= 75 ? 'present' : pct >= 65 ? 'gold' : 'absent'}>
                        {pct.toFixed(1)}%
                      </Badge>
                    )}
                    <ChevronRight className="h-4 w-4 text-[#8A94A6]" />
                  </div>
                </button>
              );
            })
          )}
        </div>
      )}

      {subjectDrawer && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#05245F]/40 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 h-full p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E3E8F0] pb-3">
              <div>
                <p className="text-xs font-semibold text-[#5B6475]">{subjectDrawer.code}</p>
                <h3 className="text-base font-bold text-[#05245F]">{subjectDrawer.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSubjectDrawer(null)}
                className="p-1.5 rounded-full hover:bg-[#E8EEF9] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {(() => {
              const s = subjectsList.find((x) => x.course_code === subjectDrawer.code);
              if (!s) return <EmptyState title="No details available" />;
              const calc = calculateAttendanceBuffer(s.attended, s.total, 75);
              return (
                <div className="space-y-3 text-sm">
                  <div className="grid grid-cols-2 gap-3 text-center">
                    <div className="rounded-xl bg-[#DDF2EC] p-3">
                      <p className="text-xl font-bold text-[#137A63] tabular-nums">{s.attended}</p>
                      <p className="text-xs text-[#137A63]">Attended</p>
                    </div>
                    <div className="rounded-xl bg-[#E8EEF9] p-3">
                      <p className="text-xl font-bold text-[#05245F] tabular-nums">{s.total}</p>
                      <p className="text-xs text-[#05245F]">Total Held</p>
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F5F7FB] p-3.5 text-xs">
                    {calc.mustAttend > 0
                      ? `Attend the next ${calc.mustAttend} consecutive classes to reach 75%.`
                      : `You can miss up to ${calc.canMiss} classes and stay above 75%.`}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
