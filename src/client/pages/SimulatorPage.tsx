import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CalendarCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  computeOverrideDeltas,
  getNextWorkingDays,
  loadOverrides,
  loadSemesterConfig,
  saveOverrides,
  saveSemesterConfig,
  type OverridesMap,
  type SemesterConfig,
} from '../lib/attendanceOverrides';
import { getIstClock, getMonthRange } from '../lib/time';
import { PageHeader, Skeleton } from '../components/ui';
import { EndOfSemBunksCard } from '../components/attendance/EndOfSemBunksCard';
import { WhatIfSimulatorCard } from '../components/attendance/WhatIfSimulatorCard';

export function SimulatorPage() {
  const { repo, activeRoll } = useAuth();
  const navigate = useNavigate();
  const clock = getIstClock();
  const now = new Date();
  const monthInfo = useMemo(
    () => getMonthRange(now.getUTCFullYear(), now.getUTCMonth()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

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

  const dailyMonthQ = useQuery({
    queryKey: ['attendance-daily', activeRoll, monthInfo.from, monthInfo.to],
    queryFn: () => repo.getAttendanceDaily(activeRoll, monthInfo.from, monthInfo.to),
    enabled: Boolean(activeRoll),
  });

  const semesterKey = useMemo(() => {
    const raw = semesterQ.data as Record<string, unknown> | undefined;
    if (raw && typeof raw.semester === 'string' && raw.semester.trim()) {
      return raw.semester.trim();
    }
    return monthInfo.from.slice(0, 7);
  }, [semesterQ.data, monthInfo.from]);

  const [semConfig, setSemConfig] = useState<SemesterConfig>(() =>
    loadSemesterConfig(activeRoll || 'anon', semesterKey)
  );
  const [overrides, setOverrides] = useState<OverridesMap>(() =>
    loadOverrides(activeRoll || 'anon', semesterKey)
  );
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    setSemConfig(loadSemesterConfig(activeRoll || 'anon', semesterKey));
    setOverrides(loadOverrides(activeRoll || 'anon', semesterKey));
  }, [activeRoll, semesterKey]);

  const updateSemConfig = (next: SemesterConfig) => {
    setSemConfig(next);
    saveSemesterConfig(activeRoll || 'anon', semesterKey, next);
  };

  const updateOverrides = (next: OverridesMap) => {
    setOverrides(next);
    saveOverrides(activeRoll || 'anon', semesterKey, next);
  };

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
    return { present, total, subjects: Array.from(bySubject.values()) };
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

  const apiPresent =
    ovPresent !== null && (ovTotal ?? 0) > 0
      ? ovPresent
      : semTotal > 0
        ? semPresent
        : manualTotals.present;
  const apiTotal =
    ovTotal !== null && ovTotal > 0
      ? ovTotal
      : semTotal > 0
        ? semTotal
        : manualTotals.total;

  const overrideDeltas = useMemo(
    () => computeOverrideDeltas(dailyMonthQ.data?.days || [], overrides, semConfig.classesPerDay),
    [dailyMonthQ.data, overrides, semConfig.classesPerDay]
  );

  const presentCount = Math.max(0, apiPresent + overrideDeltas.presentDelta);
  const totalCount = Math.max(0, apiTotal + overrideDeltas.totalDelta);
  const hasProjections = overrideDeltas.projectedCount > 0;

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

  const handleApplySimulation = (params: {
    missDays: number;
    attendDays: number;
    sickBufferDays: number;
  }) => {
    const base: OverridesMap = {};
    for (const [d, ov] of Object.entries(overrides)) {
      if (ov.source !== 'projected') base[d] = ov;
    }
    const totalSimDays = params.missDays + params.sickBufferDays + params.attendDays;
    const targetDates = getNextWorkingDays(
      clock.dateIso,
      totalSimDays,
      semConfig.holidays,
      semConfig.includeSaturdays
    );
    const nowIso = new Date().toISOString();
    const missTotal = params.missDays + params.sickBufferDays;

    targetDates.forEach((dateIso, idx) => {
      base[dateIso] = {
        dayStatus: idx < missTotal ? 'absent' : 'present',
        source: 'projected',
        updatedAt: nowIso,
      };
    });

    updateOverrides(base);
    setToast(`Applied ${targetDates.length} projected day(s) to your Attendance Calendar.`);
    window.setTimeout(() => setToast(null), 5000);
  };

  const handleClearProjections = () => {
    const kept: OverridesMap = {};
    for (const [d, ov] of Object.entries(overrides)) {
      if (ov.source !== 'projected') kept[d] = ov;
    }
    updateOverrides(kept);
    setToast('Cleared all projected days from your calendar.');
    window.setTimeout(() => setToast(null), 4000);
  };

  const isLoading = overviewQ.isLoading && semesterQ.isLoading && dailyMonthQ.isLoading;

  return (
    <div className="space-y-4 max-w-4xl mx-auto">
      <PageHeader
        title="Bunk Planner & What-If Simulator"
        subtitle="Plan end-of-semester buffer, preview upcoming streaks, and apply projections directly to your Attendance Calendar."
        action={
          <button
            type="button"
            onClick={() => navigate('/attendance', { replace: true })}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6EBF2] bg-white hover:bg-[#E8EEF9] px-3.5 py-2 text-xs font-semibold text-[#05245F] cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Attendance
          </button>
        }
      />

      {toast && (
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#05245F] px-4 py-2.5 text-xs text-white shadow-md">
          <span className="inline-flex items-center gap-2">
            <CalendarCheck className="h-4 w-4 text-[#168B72]" />
            {toast}
          </span>
          <Link to="/attendance" className="font-bold underline shrink-0">
            View Calendar
          </Link>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-44" />
          <Skeleton className="h-80" />
        </div>
      ) : (
        <>
          <EndOfSemBunksCard
            present={presentCount}
            total={totalCount}
            todayIso={clock.dateIso}
            config={semConfig}
            onChangeConfig={updateSemConfig}
            usingManualFallback={usingManualFallback}
          />

          <WhatIfSimulatorCard
            present={presentCount}
            total={totalCount}
            targetPercent={semConfig.targetPercent}
            classesPerDay={semConfig.classesPerDay}
            subjects={subjectsList}
            hasProjections={hasProjections}
            onApplyToCalendar={handleApplySimulation}
            onClearProjections={handleClearProjections}
          />
        </>
      )}
    </div>
  );
}
