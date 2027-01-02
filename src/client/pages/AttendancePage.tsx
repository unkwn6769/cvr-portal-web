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

interface SubjectHistoryRow {
  id: string;
  date: string;
  period: string;
  timeRange?: string;
  topic?: string;
  faculty?: string;
  status: EditableStatus;
  edited?: boolean;
  source?: 'modified' | 'projected';
}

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

function normalizeCourseKey(val?: string | null): string {
  return (val || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function normalizeHistoryStatus(raw: unknown): EditableStatus {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s === 'present' || s === 'p' || s === 'od' || s === 'attended') return 'present';
  if (s === 'absent' || s === 'a' || s === 'missed') return 'absent';
  if (s === 'rescheduled') return 'rescheduled';
  return 'not_recorded';
}

function canonicalPeriodKey(period: string, timeRange?: string): string {
  const trimmed = period.trim().toUpperCase();
  const match = /^P?(\d{1,2})$/.exec(trimmed);
  if (match) return `P${Number.parseInt(match[1], 10)}`;
  const embedded = /PERIOD\s*(\d{1,2})/.exec(trimmed) || /SLOT\s*(\d{1,2})/.exec(trimmed);
  if (embedded) return `P${Number.parseInt(embedded[1], 10)}`;
  if (timeRange) return timeRange.replace(/\s+/g, '');
  return trimmed || 'UNKNOWN';
}

function periodSortOrder(period: string): number {
  const match = /^P?(\d{1,2})$/i.exec(period.trim());
  return match ? Number.parseInt(match[1], 10) : 99;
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

  const prevMonthInfo = useMemo(() => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    return getMonthRange(d.getUTCFullYear(), d.getUTCMonth());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentMonthInfo = useMemo(() => {
    return getMonthRange(now.getUTCFullYear(), now.getUTCMonth());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  // Fetch previous & current month when Subject Detail modal opens so history isn't empty
  const drawerPrevMonthQ = useQuery({
    queryKey: ['attendance-daily', activeRoll, prevMonthInfo.from, prevMonthInfo.to],
    queryFn: () => repo.getAttendanceDaily(activeRoll, prevMonthInfo.from, prevMonthInfo.to),
    enabled: Boolean(activeRoll && subjectDrawer),
  });

  const drawerCurrentMonthQ = useQuery({
    queryKey: ['attendance-daily', activeRoll, currentMonthInfo.from, currentMonthInfo.to],
    queryFn: () => repo.getAttendanceDaily(activeRoll, currentMonthInfo.from, currentMonthInfo.to),
    enabled: Boolean(activeRoll && subjectDrawer),
  });

  const courseHistoryQ = useQuery({
    queryKey: ['attendance-course', activeRoll, subjectDrawer?.code],
    queryFn: () => repo.getAttendanceCourse(activeRoll, subjectDrawer!.code),
    enabled: Boolean(activeRoll && subjectDrawer?.code),
    retry: false,
  });

  // Close subject drawer on Android hardware back button
  useEffect(() => {
    if (!subjectDrawer) return;
    const onBack = (e: Event) => {
      e.preventDefault();
      setSubjectDrawer(null);
    };
    window.addEventListener('cvr-android-back', onBack);
    return () => window.removeEventListener('cvr-android-back', onBack);
  }, [subjectDrawer]);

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

  const showRowPercent = showPercentagesOverride;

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

  const knownApiDays = useMemo(() => {
    const map = new Map<string, NonNullable<typeof dailyMonthQ.data>['days'][number]>();
    for (const d of drawerPrevMonthQ.data?.days || []) map.set(d.date, d);
    for (const d of drawerCurrentMonthQ.data?.days || []) map.set(d.date, d);
    for (const d of dailyMonthQ.data?.days || []) map.set(d.date, d);
    for (const d of dailySelectedQ.data?.days || []) map.set(d.date, d);
    return Array.from(map.values());
  }, [drawerPrevMonthQ.data, drawerCurrentMonthQ.data, dailyMonthQ.data, dailySelectedQ.data]);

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

  const subjectHistoryRows: SubjectHistoryRow[] = useMemo(() => {
    if (!subjectDrawer) return [];
    const targetCode = normalizeCourseKey(subjectDrawer.code);
    const targetName = normalizeCourseKey(subjectDrawer.name);
    const byKey = new Map<string, SubjectHistoryRow>();

    // 1. Parse dedicated course-history endpoint if it returned records
    const rawCourse = courseHistoryQ.data;
    const rawList: unknown[] = Array.isArray(rawCourse)
      ? rawCourse
      : rawCourse && typeof rawCourse === 'object'
        ? (() => {
            const o = rawCourse as Record<string, unknown>;
            for (const k of ['classes', 'sessions', 'records', 'history', 'days', 'slots', 'periods', 'data']) {
              if (Array.isArray(o[k])) return o[k] as unknown[];
            }
            return [];
          })()
        : [];

    const upsertRow = (candidate: SubjectHistoryRow) => {
      const existing = byKey.get(candidate.id);
      if (!existing) {
        byKey.set(candidate.id, candidate);
        return;
      }
      // Preserve user edits/overrides and richest metadata across duplicate API representations
      const keepCandidateStatus =
        Boolean(candidate.edited) || (!existing.edited && existing.status === 'not_recorded');
      byKey.set(candidate.id, {
        id: candidate.id,
        date: candidate.date,
        period: existing.period || candidate.period,
        timeRange: existing.timeRange || candidate.timeRange,
        topic: existing.topic || candidate.topic,
        faculty: existing.faculty || candidate.faculty,
        status: keepCandidateStatus ? candidate.status : existing.status,
        edited: Boolean(existing.edited || candidate.edited),
        source: candidate.edited ? candidate.source : existing.source,
      });
    };

    rawList.forEach((item, idx) => {
      if (!item || typeof item !== 'object') return;
      const o = item as Record<string, unknown>;
      const dateStr = typeof o.date === 'string' ? o.date.slice(0, 10) : '';
      if (!dateStr) return;
      const rawPeriod = String(o.period ?? o.period_no ?? o.slot ?? '').trim();
      const startTime = typeof o.start_time === 'string' ? o.start_time.slice(0, 5) : '';
      const endTime = typeof o.end_time === 'string' ? o.end_time.slice(0, 5) : '';
      const timeRange = startTime && endTime ? `${startTime} - ${endTime}` : undefined;
      const canonicalPeriod = canonicalPeriodKey(rawPeriod || `P${idx + 1}`, timeRange);
      const topic = String(o.topic_covered ?? o.topic ?? '').trim() || undefined;
      const faculty = String(o.given_by ?? o.faculty ?? o.faculty_name ?? '').trim() || undefined;
      const dayOv = overrides[dateStr];
      const baseStatus = normalizeHistoryStatus(o.status ?? o.state);
      const effectiveStatus = dayOv?.dayStatus || baseStatus;
      const rowKey = `${dateStr}__${canonicalPeriod}`;
      upsertRow({
        id: rowKey,
        date: dateStr,
        period: canonicalPeriod,
        timeRange,
        topic,
        faculty,
        status: effectiveStatus,
        edited: Boolean(dayOv?.dayStatus),
        source: dayOv?.source,
      });
    });

    // 2. Cross-filter all loaded monthly daily slots by normalized code or name (merged with overrides)
    for (const day of knownApiDays) {
      const dayOv = overrides[day.date];
      day.slots.forEach((slot, idx) => {
        const sc = normalizeCourseKey(slot.course_code);
        const sn = normalizeCourseKey(slot.course_name);
        const matches =
          (targetCode && sc && sc === targetCode) ||
          (targetName && sn && sn === targetName);
        if (!matches) return;

        const ovKey = slotOverrideKey(slot, idx);
        const periodOverride = dayOv?.periodStatuses?.[ovKey];
        const baseStatus = slotToEditableStatus(slot);
        const effectiveStatus = periodOverride || dayOv?.dayStatus || baseStatus;
        const edited = Boolean(periodOverride || dayOv?.dayStatus);
        const rawSlot = slot as Record<string, unknown>;
        const timeRange =
          slot.start_time && slot.end_time ? `${slot.start_time} - ${slot.end_time}` : undefined;
        const canonicalPeriod = canonicalPeriodKey(slot.period || `P${idx + 1}`, timeRange);
        const rowKey = `${day.date}__${canonicalPeriod}`;

        upsertRow({
          id: rowKey,
          date: day.date,
          period: canonicalPeriod,
          timeRange,
          topic:
            typeof rawSlot.topic === 'string' && rawSlot.topic.trim()
              ? rawSlot.topic.trim()
              : undefined,
          faculty: slot.faculty || undefined,
          status: effectiveStatus,
          edited,
          source: edited ? dayOv?.source : undefined,
        });
      });
    }

    return Array.from(byKey.values()).sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return periodSortOrder(b.period) - periodSortOrder(a.period);
    });
  }, [subjectDrawer, courseHistoryQ.data, knownApiDays, overrides]);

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
                  <div className="grid grid-cols-3 gap-2.5 sm:gap-3 text-center">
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
                <div className="grid grid-cols-3 gap-2.5 sm:gap-3 text-center">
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

          {/* Editable Monthly Calendar — 320px-safe 7-column layout */}
          <Card className="space-y-3 px-2.5 sm:px-5 py-4">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setMonthOffset((m) => m - 1)}
                  className="p-1.5 rounded-full hover:bg-[#E8EEF9] text-[#05245F] cursor-pointer shrink-0"
                  aria-label="Previous month"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <p className="text-sm font-bold text-[#05245F] dark:text-white text-center truncate">
                  {monthInfo.label}
                </p>
                <div className="flex items-center gap-0.5 shrink-0">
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
              <p className="text-[11px] text-[#5B6475] text-center">
                Tap a day to view · tap again to cycle status
              </p>
            </div>

            <div className="grid grid-cols-7 w-full min-w-0 gap-x-0.5 gap-y-1.5 sm:gap-y-2 text-center">
              {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
                <span key={i} className="text-[11px] font-semibold text-[#8A94A6] min-w-0">
                  {d}
                </span>
              ))}
              {calendarCells.map((cell, idx) => {
                if (!cell.date) return <span key={idx} className="min-w-0" />;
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
                  <div key={cell.date} className="min-w-0 flex items-center justify-center">
                    <button
                      type="button"
                      onClick={() => handleCalendarCellClick(cell.date!)}
                      className={`relative w-full max-w-[36px] aspect-square rounded-full border text-[11px] sm:text-xs tabular-nums flex items-center justify-center cursor-pointer transition-transform ${ring} ${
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
                          className={`absolute -top-0.5 -right-0.5 h-2 w-2 sm:h-2.5 sm:w-2.5 rounded-full border border-white ${
                            info.source === 'projected' ? 'bg-[#0A4AA8]' : 'bg-[#E8A400]'
                          }`}
                        />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 text-[11px] text-[#5B6475] pt-1">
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

          {/* Daily Date Switcher — horizontal arrows never stack */}
          <Card className="p-0 overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-3 border-b border-[#E3E8F0]">
              <button
                type="button"
                onClick={() => shiftDate(-1)}
                className="p-1.5 rounded-full hover:bg-[#E8EEF9] text-[#05245F] cursor-pointer shrink-0"
                aria-label="Previous day"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <div className="flex flex-col items-center gap-1 min-w-0 flex-1 text-center">
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  <span className="text-xs sm:text-sm font-bold text-[#05245F] dark:text-white">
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
                className="p-1.5 rounded-full hover:bg-[#E8EEF9] text-[#05245F] cursor-pointer shrink-0"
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
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#05245F]/40 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={subjectDrawer.name}
          onClick={() => setSubjectDrawer(null)}
        >
          <div
            className="w-full max-w-sm bg-white dark:bg-slate-900 h-full p-5 shadow-xl flex flex-col gap-4 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E3E8F0] pb-3 shrink-0">
              <div className="min-w-0 pr-2">
                <p className="text-xs font-semibold text-[#5B6475]">{subjectDrawer.code}</p>
                <h3 className="text-base font-bold text-[#05245F] truncate">{subjectDrawer.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSubjectDrawer(null)}
                className="p-1.5 rounded-full hover:bg-[#E8EEF9] cursor-pointer shrink-0"
                aria-label="Close subject details"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-4 pr-0.5">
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
                    <div className="rounded-xl bg-[#F5F7FB] p-3.5 text-xs text-[#1F2A44]">
                      {calc.mustAttend > 0
                        ? `Attend the next ${calc.mustAttend} consecutive classes to reach ${semConfig.targetPercent}%.`
                        : `You can miss up to ${calc.canMiss} classes and stay above ${semConfig.targetPercent}%.`}
                    </div>
                  </div>
                );
              })()}

              {/* Per-Date Class History */}
              <div className="space-y-2 pt-1 border-t border-[#E3E8F0]">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#05245F]">
                    Class History ({subjectHistoryRows.length})
                  </h4>
                  {(drawerPrevMonthQ.isFetching || drawerCurrentMonthQ.isFetching || courseHistoryQ.isFetching) && (
                    <span className="text-[10px] text-[#5B6475]">Loading…</span>
                  )}
                </div>

                {subjectHistoryRows.length === 0 ? (
                  <EmptyState
                    title="No dated sessions yet"
                    description="Per-date class records will appear here once attendance logs are loaded for this subject."
                  />
                ) : (
                  <div className="divide-y divide-[#E3E8F0] rounded-xl border border-[#E6EBF2] overflow-hidden">
                    {subjectHistoryRows.map((row) => (
                      <div key={row.id} className="px-3 py-2.5 flex items-start justify-between gap-2 bg-white text-xs">
                        <div className="min-w-0 space-y-0.5">
                          <p className="font-bold text-[#111827] tabular-nums">
                            {formatDayHeading(row.date)}
                          </p>
                          <p className="text-[11px] text-[#5B6475] tabular-nums">
                            {row.period}{row.timeRange ? ` · ${row.timeRange}` : ''}
                          </p>
                          {row.topic && (
                            <p className="text-[11px] text-[#5B6475] break-words">{row.topic}</p>
                          )}
                          {row.faculty && (
                            <p className="text-[11px] text-[#8A94A6] truncate">{row.faculty}</p>
                          )}
                        </div>
                        <div className="shrink-0 flex flex-col items-end gap-1 pt-0.5">
                          <StatusBadge status={row.status} />
                          {row.edited && (
                            <Badge variant={row.source === 'projected' ? 'info' : 'gold'} className="text-[9px] px-1.5 py-0">
                              {row.source === 'projected' ? 'Projected' : 'Modified'}
                            </Badge>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
