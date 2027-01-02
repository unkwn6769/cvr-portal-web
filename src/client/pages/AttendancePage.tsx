import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ChevronLeft,
  ChevronRight,
  Info,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Undo2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { calculateAttendanceBuffer, isSubstitutionSlot } from '../lib/attendance';
import {
  clearOverrides,
  computeOverrideDeltas,
  cycleEditableStatus,
  loadOverrides,
  loadSemesterConfig,
  saveOverrides,
  slotOverrideKey,
  slotToEditableStatus,
  type EditableStatus,
  type OverridesMap,
  type SemesterConfig,
} from '../lib/attendanceOverrides';
import { formatDayHeading, getIstClock, getMonthRange } from '../lib/time';
import { Badge, Card, EmptyState, SegmentedTabs, Skeleton } from '../components/ui';

type Tab = 'overview' | 'subjects';

function AttendanceRing({
  percent,
  hasOverrides,
}: {
  percent: number;
  hasOverrides: boolean;
}) {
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
        <span className="text-[11px] text-[#5B6475]">
          {hasOverrides ? 'Effective (Edited)' : 'Overall Attendance'}
        </span>
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: EditableStatus }) {
  if (status === 'present') return <Badge variant="present">Present</Badge>;
  if (status === 'absent') return <Badge variant="absent">Absent</Badge>;
  if (status === 'rescheduled') return <Badge variant="gold">Rescheduled</Badge>;
  return <Badge variant="neutral">Not recorded</Badge>;
}

export function AttendancePage() {
  const { repo, activeRoll, showPercentagesOverride } = useAuth();
  const clock = getIstClock();
  const now = new Date();

  const [tab, setTab] = useState<Tab>('overview');
  const [monthOffset, setMonthOffset] = useState(0);
  const [selectedDate, setSelectedDate] = useState<string>(clock.dateIso);
  const [subjectDrawer, setSubjectDrawer] = useState<{ code: string; name: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [undoSnapshot, setUndoSnapshot] = useState<OverridesMap | null>(null);
  const undoTimerRef = useRef<number | null>(null);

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

  // Derive stable semester key across months so switching months doesn't orphan edits
  const semesterKey = useMemo(() => {
    const raw = semesterQ.data as Record<string, unknown> | undefined;
    if (raw && typeof raw.semester === 'string' && raw.semester.trim()) {
      return raw.semester.trim();
    }
    return 'current';
  }, [semesterQ.data]);

  const [semConfig, setSemConfig] = useState<SemesterConfig>(() =>
    loadSemesterConfig(activeRoll || 'anon', semesterKey)
  );
  const [overrides, setOverrides] = useState<OverridesMap>(() =>
    loadOverrides(activeRoll || 'anon', semesterKey)
  );

  // Sync storage when roll or semester changes
  useEffect(() => {
    setSemConfig(loadSemesterConfig(activeRoll || 'anon', semesterKey));
    setOverrides(loadOverrides(activeRoll || 'anon', semesterKey));
  }, [activeRoll, semesterKey]);

  const updateOverrides = (next: OverridesMap) => {
    setOverrides(next);
    saveOverrides(activeRoll || 'anon', semesterKey, next);
  };

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    };
  }, []);

  // Always show exact percentages unless explicitly toggled off in Settings
  const showRowPercent = showPercentagesOverride;

  // Manual fallback aggregation directly from raw API daily attendance slots
  const manualTotals = useMemo(() => {
    let present = 0;
    let total = 0;
    const bySubject = new Map<
      string,
      { course_code: string; course_name: string; attended: number; total: number }
    >();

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

  const apiPresentCount =
    ovPresent !== null && (ovTotal ?? 0) > 0
      ? ovPresent
      : semTotal > 0
        ? semPresent
        : manualTotals.present;
  const apiTotalCount =
    ovTotal !== null && ovTotal > 0
      ? ovTotal
      : semTotal > 0
        ? semTotal
        : manualTotals.total;
  const apiAbsentCount =
    typeof ovObj.absent === 'number' && ovTotal !== null && ovTotal > 0
      ? ovObj.absent
      : Math.max(0, apiTotalCount - apiPresentCount);

  const usingManualFallback =
    (ovTotal === null || ovTotal === 0) && semTotal === 0 && manualTotals.total > 0;

  // Combine known API days (month + currently selected day) for accurate override deltas
  const knownApiDays = useMemo(() => {
    const map = new Map<string, NonNullable<typeof dailyMonthQ.data>['days'][number]>();
    for (const d of dailyMonthQ.data?.days || []) map.set(d.date, d);
    for (const d of dailySelectedQ.data?.days || []) map.set(d.date, d);
    return Array.from(map.values());
  }, [dailyMonthQ.data, dailySelectedQ.data]);

  const overrideDeltas = useMemo(
    () => computeOverrideDeltas(knownApiDays, overrides, semConfig.classesPerDay),
    [knownApiDays, overrides, semConfig.classesPerDay]
  );

  const hasOverrides = overrideDeltas.modifiedCount > 0 || overrideDeltas.projectedCount > 0;

  const presentCount = Math.max(0, apiPresentCount + overrideDeltas.presentDelta);
  const totalCount = Math.max(0, apiTotalCount + overrideDeltas.totalDelta);
  const absentCount =
    overrideDeltas.presentDelta === 0 && overrideDeltas.totalDelta === 0
      ? apiAbsentCount
      : Math.max(0, totalCount - presentCount);

  const overallPct =
    totalCount > 0
      ? (presentCount / totalCount) * 100
      : typeof ovObj.percentage === 'number'
        ? ovObj.percentage
        : typeof semesterQ.data?.overall_percentage === 'number'
          ? semesterQ.data.overall_percentage
          : 0;

  const timetableSlots = useMemo(() => timetableQ.data?.slots || [], [timetableQ.data?.slots]);

  const subjectsList = useMemo(() => {
    const apiSubjects = semesterQ.data?.subjects || [];
    if (apiSubjects.length > 0) return apiSubjects;
    if (manualTotals.subjects.length > 0) {
      return manualTotals.subjects.map((m) => ({
        ...m,
        percentage: m.total > 0 ? (m.attended / m.total) * 100 : 0,
      }));
    }
    const fromTt = new Map<string, { course_code: string; course_name: string; attended: number; total: number; percentage: number }>();
    for (const s of timetableSlots) {
      if (!s.course_code || s.type === 'Break' || s.type === 'Free') continue;
      if (!fromTt.has(s.course_code)) {
        fromTt.set(s.course_code, {
          course_code: s.course_code,
          course_name: s.course_name || s.course_code,
          attended: 0,
          total: 0,
          percentage: 0,
        });
      }
    }
    return Array.from(fromTt.values());
  }, [semesterQ.data?.subjects, manualTotals.subjects, timetableSlots]);

  const shiftDate = (delta: number) => {
    const d = new Date(`${selectedDate}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + delta);
    setSelectedDate(d.toISOString().slice(0, 10));
  };

  const daySlots = dailySelectedQ.data?.days?.[0]?.slots || [];

  const monthDaysMap = useMemo(() => {
    const map = new Map<
      string,
      { status: EditableStatus; source?: 'modified' | 'projected' }
    >();
    for (const day of dailyMonthQ.data?.days || []) {
      const hasAbsent = day.slots.some((s) => s.status === 'absent');
      const hasPresent = day.slots.some((s) => s.status === 'present' || s.status === 'od');
      map.set(day.date, {
        status: hasAbsent ? 'absent' : hasPresent ? 'present' : 'not_recorded',
      });
    }
    // Apply local overrides on top of API map
    for (const [dateIso, ov] of Object.entries(overrides)) {
      if (ov.dayStatus) {
        map.set(dateIso, { status: ov.dayStatus, source: ov.source });
      } else if (ov.periodStatuses && Object.keys(ov.periodStatuses).length > 0) {
        const statuses = Object.values(ov.periodStatuses);
        const eff: EditableStatus = statuses.includes('absent')
          ? 'absent'
          : statuses.includes('present')
            ? 'present'
            : statuses.includes('rescheduled')
              ? 'rescheduled'
              : 'not_recorded';
        map.set(dateIso, { status: eff, source: ov.source });
      }
    }
    return map;
  }, [dailyMonthQ.data, overrides]);

  const calendarCells = useMemo(() => {
    const first = new Date(`${monthInfo.from}T12:00:00Z`);
    const last = new Date(`${monthInfo.to}T12:00:00Z`);
    const leadingBlanks = first.getUTCDay();
    const daysInMonth = last.getUTCDate();
    const cells: Array<{ date: string | null; num?: number }> = [];
    for (let i = 0; i < leadingBlanks; i++) cells.push({ date: null });
    for (let n = 1; n <= daysInMonth; n++) {
      cells.push({
        date: `${monthInfo.from.slice(0, 8)}${String(n).padStart(2, '0')}`,
        num: n,
      });
    }
    return cells;
  }, [monthInfo]);

  const getApiBaselineCounts = (dateIso: string): { origPresent: number; origTotal: number } | null => {
    const apiDay = knownApiDays.find((d) => d.date === dateIso);
    if (!apiDay || apiDay.slots.length === 0) return null;
    let origPresent = 0;
    let origTotal = 0;
    for (const s of apiDay.slots) {
      const st = slotToEditableStatus(s);
      if (st === 'present' || st === 'absent') {
        origTotal += 1;
        if (st === 'present') origPresent += 1;
      }
    }
    return { origPresent, origTotal };
  };

  const handleCycleDay = (dateIso: string) => {
    const existing = monthDaysMap.get(dateIso)?.status || 'not_recorded';
    const nextStatus = cycleEditableStatus(existing);
    const prevDay = overrides[dateIso];
    const baseline =
      typeof prevDay?.origPresent === 'number' && typeof prevDay?.origTotal === 'number'
        ? { origPresent: prevDay.origPresent, origTotal: prevDay.origTotal }
        : getApiBaselineCounts(dateIso);
    const next: OverridesMap = {
      ...overrides,
      [dateIso]: {
        dayStatus: nextStatus,
        ...(baseline ? { origPresent: baseline.origPresent, origTotal: baseline.origTotal } : {}),
        source: 'modified',
        updatedAt: new Date().toISOString(),
      },
    };
    updateOverrides(next);
  };

  const handleCalendarCellClick = (dateIso: string) => {
    if (dateIso === selectedDate) {
      handleCycleDay(dateIso);
    } else {
      setSelectedDate(dateIso);
    }
  };

  const handleCyclePeriod = (dateIso: string, key: string, current: EditableStatus) => {
    const nextStatus = cycleEditableStatus(current);
    const prevDay = overrides[dateIso];
    const baseline =
      typeof prevDay?.origPresent === 'number' && typeof prevDay?.origTotal === 'number'
        ? { origPresent: prevDay.origPresent, origTotal: prevDay.origTotal }
        : getApiBaselineCounts(dateIso);
    const next: OverridesMap = {
      ...overrides,
      [dateIso]: {
        dayStatus: prevDay?.dayStatus,
        periodStatuses: {
          ...(prevDay?.periodStatuses || {}),
          [key]: nextStatus,
        },
        ...(baseline ? { origPresent: baseline.origPresent, origTotal: baseline.origTotal } : {}),
        source: 'modified',
        updatedAt: new Date().toISOString(),
      },
    };
    updateOverrides(next);
  };

  const handleResetToApiData = async () => {
    setConfirmReset(false);
    if (Object.keys(overrides).length > 0) {
      setUndoSnapshot(overrides);
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = window.setTimeout(() => setUndoSnapshot(null), 8000);
    }
    clearOverrides(activeRoll || 'anon', semesterKey);
    setOverrides({});
    await Promise.all([
      overviewQ.refetch(),
      semesterQ.refetch(),
      dailyMonthQ.refetch(),
      dailySelectedQ.refetch(),
    ]);
  };

  const handleUndoReset = () => {
    if (!undoSnapshot) return;
    updateOverrides(undoSnapshot);
    setUndoSnapshot(null);
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
  };

  const selectedDayOverride = overrides[selectedDate];
  const selectedDayEffectiveStatus = monthDaysMap.get(selectedDate)?.status || 'not_recorded';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SegmentedTabs
          options={[
            { id: 'overview', label: 'Overview' },
            { id: 'subjects', label: 'Subject-wise' },
          ]}
          value={tab}
          onChange={setTab}
        />

        {/* Prominent Reset to API Data Button */}
        <div className="flex items-center gap-2">
          {hasOverrides && !confirmReset && (
            <Badge variant={overrideDeltas.projectedCount > 0 ? 'info' : 'gold'}>
              {overrideDeltas.modifiedCount > 0 && `${overrideDeltas.modifiedCount} modified`}
              {overrideDeltas.modifiedCount > 0 && overrideDeltas.projectedCount > 0 && ' · '}
              {overrideDeltas.projectedCount > 0 && `${overrideDeltas.projectedCount} projected`}
            </Badge>
          )}
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => (hasOverrides ? setConfirmReset(true) : void handleResetToApiData())}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                hasOverrides
                  ? 'bg-[#B42318] text-white hover:bg-[#991b1b]'
                  : 'border border-[#E6EBF2] bg-white text-[#05245F] hover:bg-[#E8EEF9]'
              }`}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset to API Data
            </button>
          ) : (
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#F3D1CE] bg-[#FDECEC] px-3 py-1.5 text-xs">
              <span className="font-semibold text-[#B42318]">Erase all edits?</span>
              <button
                type="button"
                onClick={() => void handleResetToApiData()}
                className="rounded-lg bg-[#B42318] px-2.5 py-1 font-bold text-white cursor-pointer"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded-lg bg-white px-2.5 py-1 font-semibold text-[#05245F] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Undo Toast */}
      {undoSnapshot && (
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#05245F] px-4 py-2.5 text-xs text-white shadow-md">
          <span>All local edits and projections were cleared and fresh API data was loaded.</span>
          <button
            type="button"
            onClick={handleUndoReset}
            className="inline-flex items-center gap-1 rounded-lg bg-white/15 hover:bg-white/25 px-2.5 py-1 font-semibold cursor-pointer shrink-0"
          >
            <Undo2 className="h-3.5 w-3.5" /> Undo
          </button>
        </div>
      )}

      {/* Link to dedicated Bunk Planner & What-If Simulator page */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#E8EEF9] px-4 py-2.5 text-xs text-[#05245F]">
        <span className="inline-flex items-center gap-2 font-medium">
          <Info className="h-4 w-4 shrink-0 text-[#0A4AA8]" />
          {usingManualFallback
            ? 'Totals derived from daily attendance logs.'
            : 'Plan end-of-semester bunks and test what-if scenarios in the dedicated simulator.'}
        </span>
        <Link
          to="/simulator"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#05245F] hover:bg-[#0B2A5C] px-3 py-1.5 text-xs font-semibold text-white shrink-0"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          Bunks &amp; Simulator
        </Link>
      </div>

      {tab === 'overview' && (
        <div className="space-y-4">
          {semesterQ.isLoading && overviewQ.isLoading && dailyMonthQ.isLoading ? (
            <Skeleton className="h-56" />
          ) : (
            <Card className="space-y-5">
              <AttendanceRing percent={overallPct} hasOverrides={hasOverrides} />
              {totalCount === 0 && overallPct > 0 ? (
                <div className="space-y-2">
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="rounded-2xl bg-[#F5F7FB] border border-[#E6EBF2] py-3">
                      <p className="text-xl font-bold text-[#168B72] tabular-nums">—</p>
                      <p className="text-[11px] font-medium text-[#5B6475]">Present</p>
                    </div>
                    <div className="rounded-2xl bg-[#F5F7FB] border border-[#E6EBF2] py-3">
                      <p className="text-xl font-bold text-[#B42318] tabular-nums">—</p>
                      <p className="text-[11px] font-medium text-[#5B6475]">Absent</p>
                    </div>
                    <div className="rounded-2xl bg-[#F5F7FB] border border-[#E6EBF2] py-3">
                      <p className="text-xl font-bold text-[#05245F] tabular-nums">—</p>
                      <p className="text-[11px] font-medium text-[#5B6475]">Total</p>
                    </div>
                  </div>
                  <p className="text-center text-[11px] text-[#5B6475]">
                    Only overall percentage ({overallPct.toFixed(1)}%) was returned by the API without class counts.
                  </p>
                </div>
              ) : (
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
              )}
            </Card>
          )}

          {/* 3. Editable Monthly Calendar */}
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
                <p className="text-[11px] text-[#5B6475]">
                  Tap a day to view · tap again to cycle status
                </p>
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
                if (info?.status === 'present')
                  ring = 'border-[#168B72] text-[#05245F] font-bold border-2';
                if (info?.status === 'absent')
                  ring = 'border-[#B42318] text-[#B42318] font-bold border-2';
                if (info?.status === 'rescheduled')
                  ring = 'border-[#E8A400] text-[#7A5A00] font-bold border-2';
                if (isToday && !info?.source)
                  ring = 'border-[#E8A400] border-dashed border-2 text-[#7A5A00] font-bold';

                return (
                  <button
                    key={cell.date}
                    type="button"
                    onClick={() => handleCalendarCellClick(cell.date!)}
                    className={`relative mx-auto h-9 w-9 rounded-full border text-xs tabular-nums flex items-center justify-center cursor-pointer transition-transform ${ring} ${
                      isSelected ? 'bg-[#E8EEF9] scale-105 ring-2 ring-[#05245F]/20' : 'bg-white'
                    }`}
                    title={
                      info?.source
                        ? `${cell.date} (${info.source}: ${info.status})`
                        : cell.date
                    }
                  >
                    {cell.num}
                    {info?.source && (
                      <span
                        className={`absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border border-white ${
                          info.source === 'projected' ? 'bg-[#0A4AA8]' : 'bg-[#E8A400]'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3.5 text-[11px] text-[#5B6475] pt-1">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#168B72]" /> Present
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#B42318]" /> Absent
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#E8A400]" /> Modified
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#0A4AA8]" /> Projected
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#CBD5E1]" /> Not recorded
              </span>
            </div>
          </Card>

          {/* Daily Date Switcher & Editable Period Rows */}
          <Card className="p-0 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[#E3E8F0]">
              <button
                type="button"
                onClick={() => shiftDate(-1)}
                className="p-1.5 rounded-full hover:bg-[#E8EEF9] text-[#05245F] cursor-pointer"
                aria-label="Previous day"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <div className="flex flex-col items-center gap-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-[#05245F] dark:text-white">
                    {formatDayHeading(selectedDate)}
                  </span>
                  {selectedDayOverride?.source === 'modified' && (
                    <Badge variant="gold">Modified</Badge>
                  )}
                  {selectedDayOverride?.source === 'projected' && (
                    <Badge variant="info">Projected</Badge>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleCycleDay(selectedDate)}
                  className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#0A4AA8] hover:underline cursor-pointer"
                >
                  Day status: <StatusBadge status={selectedDayEffectiveStatus} />
                </button>
              </div>
              <button
                type="button"
                onClick={() => shiftDate(1)}
                className="p-1.5 rounded-full hover:bg-[#E8EEF9] text-[#05245F] cursor-pointer"
                aria-label="Next day"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>

            {dailySelectedQ.isLoading ? (
              <div className="p-4">
                <Skeleton className="h-32" />
              </div>
            ) : daySlots.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  title="No periods logged for this date"
                  description="Use the Day status toggle above to mark this day as Present, Absent, Rescheduled, or Not recorded."
                />
              </div>
            ) : (
              <div className="divide-y divide-[#E3E8F0] dark:divide-slate-800">
                {daySlots.map((slot, idx) => {
                  const rawSlot = slot as Record<string, unknown>;
                  const isSub =
                    Boolean(rawSlot.rescheduled) ||
                    isSubstitutionSlot(selectedDate, slot, timetableSlots);
                  const noteText =
                    typeof rawSlot.rescheduled_note === 'string'
                      ? rawSlot.rescheduled_note
                      : isSub
                        ? 'Marked instead of scheduled weekly period'
                        : null;
                  const unit = typeof rawSlot.unit === 'string' ? rawSlot.unit : null;
                  const topic = typeof rawSlot.topic === 'string' ? rawSlot.topic : null;

                  const key = slotOverrideKey(slot, idx);
                  const periodOverride = selectedDayOverride?.periodStatuses?.[key];
                  const baseStatus: EditableStatus = isSub
                    ? 'rescheduled'
                    : slotToEditableStatus(slot);
                  const effectiveStatus: EditableStatus =
                    periodOverride || selectedDayOverride?.dayStatus || baseStatus;
                  const isEdited = Boolean(periodOverride || selectedDayOverride?.dayStatus);

                  return (
                    <div
                      key={key}
                      onClick={() => handleCyclePeriod(selectedDate, key, effectiveStatus)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleCyclePeriod(selectedDate, key, effectiveStatus);
                        }
                      }}
                      className="px-4 py-3.5 flex items-start justify-between gap-3 cursor-pointer hover:bg-[#F5F7FB] dark:hover:bg-slate-800/50 transition-colors"
                      title="Click to cycle period status"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <p className="text-sm font-bold text-[#111827] dark:text-white">
                          {slot.course_name || slot.course_code}
                        </p>
                        <p className="text-xs text-[#5B6475] tabular-nums">
                          {slot.course_code}
                          {slot.start_time && slot.end_time
                            ? ` · ${slot.start_time} - ${slot.end_time}`
                            : ` · ${slot.period}`}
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
                      <div className="shrink-0 pt-0.5 flex flex-col items-end gap-1">
                        <StatusBadge status={effectiveStatus} />
                        {isEdited && (
                          <span
                            className={`text-[10px] font-bold ${
                              selectedDayOverride?.source === 'projected'
                                ? 'text-[#0A4AA8]'
                                : 'text-[#B58100]'
                            }`}
                          >
                            {selectedDayOverride?.source === 'projected' ? 'Projected' : 'Modified'}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === 'subjects' && (
        <div className="space-y-3">
          {subjectsList.length === 0 ? (
            <div className="rounded-2xl border border-[#E6EBF2] bg-[#E8EEF9] px-4 py-3 text-xs text-[#05245F] flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 font-medium">
                <Info className="h-4 w-4 shrink-0 text-[#0A4AA8]" />
                No subject-wise totals, daily logs, or timetable courses are available yet.
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <Link
                  to="/timetable"
                  className="rounded-lg bg-white border border-[#D4DFEF] px-2.5 py-1 font-semibold text-[#05245F] hover:bg-[#F5F7FB]"
                >
                  Open Timetable
                </Link>
                <Link
                  to="/settings"
                  className="rounded-lg bg-[#05245F] px-2.5 py-1 font-semibold text-white hover:bg-[#0B2A5C]"
                >
                  View Diagnostics
                </Link>
              </div>
            </div>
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
                  onClick={() =>
                    setSubjectDrawer({ code: sub.course_code, name: sub.course_name })
                  }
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
              const calc = calculateAttendanceBuffer(
                s.attended,
                s.total,
                semConfig.targetPercent
              );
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
                      ? `Attend the next ${calc.mustAttend} consecutive classes to reach ${semConfig.targetPercent}%.`
                      : `You can miss up to ${calc.canMiss} classes and stay above ${semConfig.targetPercent}%.`}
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
