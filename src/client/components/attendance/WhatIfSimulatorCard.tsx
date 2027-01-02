import { useMemo, useState } from 'react';
import { CalendarCheck, RotateCcw, SlidersHorizontal, Trash2 } from 'lucide-react';
import { calculateAttendanceBuffer } from '../../lib/attendance';
import { Badge, Card } from '../ui';

export interface SubjectAttendanceItem {
  course_code: string;
  course_name: string;
  attended: number;
  total: number;
  percentage?: number | null;
}

interface WhatIfSimulatorCardProps {
  present: number;
  total: number;
  targetPercent: number;
  classesPerDay: number;
  subjects: SubjectAttendanceItem[];
  hasProjections: boolean;
  onApplyToCalendar: (params: {
    mode: 'days' | 'classes';
    missDays: number;
    attendDays: number;
    sickBufferDays: number;
    lifePacePercent: number;
  }) => void;
  onClearProjections: () => void;
}

type SimMode = 'days' | 'classes';

export function WhatIfSimulatorCard({
  present,
  total,
  targetPercent,
  classesPerDay,
  subjects,
  hasProjections,
  onApplyToCalendar,
  onClearProjections,
}: WhatIfSimulatorCardProps) {
  const [mode, setMode] = useState<SimMode>('days');
  const [missNext, setMissNext] = useState(0);
  const [attendAfter, setAttendAfter] = useState(5);
  const [sickBuffer, setSickBuffer] = useState(0);
  const [lifePace, setLifePace] = useState(85); // % realistic attendance rate on "attend after"

  const multiplier = mode === 'days' ? Math.max(1, classesPerDay) : 1;
  const maxMiss = mode === 'days' ? 20 : 60;
  const maxAttend = mode === 'days' ? 40 : 120;
  const maxSick = mode === 'days' ? 10 : 30;
  const unitShort = mode === 'days' ? 'd' : 'c';
  const unitLabel = mode === 'days' ? 'days' : 'classes';

  const currentPct = total > 0 ? (present / total) * 100 : 0;

  const projection = useMemo(() => {
    const missedClasses = missNext * multiplier;
    const sickClasses = sickBuffer * multiplier;
    const attendPool = attendAfter * multiplier;
    const effectiveAttendedFromPool = Math.round(attendPool * (lifePace / 100));

    const addedTotal = missedClasses + sickClasses + attendPool;
    const addedPresent = effectiveAttendedFromPool;

    const projPresent = present + addedPresent;
    const projTotal = total + addedTotal;
    const projPct = projTotal > 0 ? (projPresent / projTotal) * 100 : currentPct;
    const deltaPct = projPct - currentPct;

    const buffer = calculateAttendanceBuffer(projPresent, projTotal, targetPercent);

    return {
      missedClasses,
      sickClasses,
      attendPool,
      effectiveAttendedFromPool,
      projPresent,
      projTotal,
      projPct,
      deltaPct,
      buffer,
    };
  }, [present, total, currentPct, missNext, attendAfter, sickBuffer, lifePace, multiplier, targetPercent]);

  // Subject-wise proportional projection across subjects
  const subjectProjections = useMemo(() => {
    if (subjects.length === 0) return [];
    const totalSubClasses = subjects.reduce((acc, s) => acc + Math.max(0, s.total), 0);
    const weightCount = totalSubClasses > 0 ? totalSubClasses : subjects.length;

    const addedMiss = missNext * multiplier + sickBuffer * multiplier;
    const addedAttend = attendAfter * multiplier;

    return subjects.map((sub) => {
      const share = totalSubClasses > 0 ? sub.total / weightCount : 1 / subjects.length;
      const subMiss = Math.round(addedMiss * share);
      const subAttendPool = Math.round(addedAttend * share);
      const subAttendEffective = Math.round(subAttendPool * (lifePace / 100));

      const basePct = sub.total > 0 ? (sub.attended / sub.total) * 100 : 0;
      const newAttended = sub.attended + subAttendEffective;
      const newTotal = sub.total + subMiss + subAttendPool;
      const newPct = newTotal > 0 ? (newAttended / newTotal) * 100 : basePct;

      return {
        ...sub,
        basePct,
        newAttended,
        newTotal,
        newPct,
        delta: newPct - basePct,
      };
    });
  }, [subjects, missNext, sickBuffer, attendAfter, lifePace, multiplier]);

  const applyQuickChip = (miss: number, attend: number) => {
    setMissNext(miss);
    setAttendAfter(attend);
    setSickBuffer(0);
  };

  const handleReset = () => {
    setMissNext(0);
    setAttendAfter(0);
    setSickBuffer(0);
    setLifePace(85);
  };

  const handleApply = () => {
    const missDays = mode === 'days' ? missNext : Math.ceil(missNext / Math.max(1, classesPerDay));
    const attendDays =
      mode === 'days' ? attendAfter : Math.ceil(attendAfter / Math.max(1, classesPerDay));
    const sickBufferDays =
      mode === 'days' ? sickBuffer : Math.ceil(sickBuffer / Math.max(1, classesPerDay));
    onApplyToCalendar({
      mode,
      missDays,
      attendDays,
      sickBufferDays,
      lifePacePercent: lifePace,
    });
  };

  const pctBarWidth = Math.max(0, Math.min(100, projection.projPct));
  const barColor =
    projection.projPct >= targetPercent
      ? 'bg-[#168B72]'
      : projection.projPct >= targetPercent - 10
        ? 'bg-[#E8A400]'
        : 'bg-[#B42318]';

  return (
    <Card className="space-y-4 border border-[#E6EBF2] bg-white dark:bg-slate-900">
      {/* Header + Days | Classes Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="h-8 w-8 rounded-xl bg-[#E8EEF9] text-[#05245F] flex items-center justify-center shrink-0">
            <SlidersHorizontal className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-[#05245F] dark:text-white">
              What-If Simulator
            </h3>
            <p className="text-[11px] text-[#5B6475]">
              Preview misses, recovery streaks, and realistic pace before applying.
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-full border border-[#E6EBF2] bg-[#F5F7FB] p-0.5 text-xs">
          {(['days', 'classes'] as SimMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setMode(m);
                setMissNext(0);
                setAttendAfter(m === 'days' ? 5 : 10);
                setSickBuffer(0);
              }}
              className={`rounded-full px-3 py-1 font-semibold capitalize cursor-pointer transition-colors ${
                mode === m ? 'bg-[#05245F] text-white' : 'text-[#5B6475] hover:text-[#05245F]'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {/* Quick Chips */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => applyQuickChip(0, mode === 'days' ? 5 : 5)}
          className="rounded-full border border-[#E6EBF2] bg-[#E8EEF9] hover:bg-[#DCE8FA] px-3 py-1 text-xs font-semibold text-[#05245F] cursor-pointer tabular-nums"
        >
          +5{unitShort} P
        </button>
        <button
          type="button"
          onClick={() => applyQuickChip(mode === 'days' ? 2 : 2, 0)}
          className="rounded-full border border-[#F3D1CE] bg-[#FDECEC] hover:bg-[#FBD9D7] px-3 py-1 text-xs font-semibold text-[#B42318] cursor-pointer tabular-nums"
        >
          Skip 2{unitShort}
        </button>
        <button
          type="button"
          onClick={() => applyQuickChip(0, mode === 'days' ? 20 : 20)}
          className="rounded-full border border-[#BFE6DC] bg-[#DDF2EC] hover:bg-[#CBEBE2] px-3 py-1 text-xs font-semibold text-[#137A63] cursor-pointer tabular-nums"
        >
          +20{unitShort} P
        </button>
      </div>

      {/* Live Projected Attendance Readout */}
      <div className="rounded-2xl border border-[#E6EBF2] bg-[#F5F7FB] dark:bg-slate-800/70 p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-[10px] font-bold tracking-wider text-[#5B6475] uppercase">
              PROJECTED ATTENDANCE (EFFECTIVE)
            </p>
            <div className="flex items-baseline gap-2.5 mt-0.5">
              <span className="text-3xl font-bold text-[#05245F] dark:text-white tabular-nums">
                {projection.projPct.toFixed(1)}%
              </span>
              <span
                className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${
                  projection.deltaPct > 0.05
                    ? 'bg-[#DDF2EC] text-[#137A63]'
                    : projection.deltaPct < -0.05
                      ? 'bg-[#FDECEC] text-[#B42318]'
                      : 'bg-[#E8EEF9] text-[#05245F]'
                }`}
              >
                {projection.deltaPct >= 0 ? '+' : ''}
                {projection.deltaPct.toFixed(1)}%
              </span>
            </div>
          </div>

          <div className="text-right text-[11px] text-[#5B6475] tabular-nums">
            <p className="font-semibold text-[#111827] dark:text-white">
              {projection.projPresent} / {projection.projTotal} classes
            </p>
            <p>
              from {present} / {total}
            </p>
          </div>
        </div>

        {/* Progress Bar with Target Threshold Marker */}
        <div className="relative h-3 w-full rounded-full bg-[#DCE4F0] overflow-visible">
          <div
            className={`h-full rounded-full transition-all duration-200 ${barColor}`}
            style={{ width: `${pctBarWidth}%` }}
          />
          <div
            className="absolute -top-1 bottom-[-4px] w-0.5 bg-[#05245F]"
            style={{ left: `${Math.min(99, Math.max(1, targetPercent))}%` }}
            title={`${targetPercent}% target`}
          />
        </div>

        <div className="flex items-center justify-between gap-2 text-xs">
          <span
            className={`font-semibold ${
              projection.buffer.mustAttend > 0 ? 'text-[#B42318]' : 'text-[#168B72]'
            }`}
          >
            {projection.buffer.mustAttend > 0
              ? `Still need ${projection.buffer.mustAttend} more for ${targetPercent}%`
              : `Safe buffer: can miss ${projection.buffer.canMiss} more and stay ≥ ${targetPercent}%`}
          </span>
          <span className="text-[11px] text-[#5B6475] tabular-nums shrink-0">
            Target {targetPercent}%
          </span>
        </div>
      </div>

      {/* Sliders */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
        <label className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[#111827] dark:text-slate-200">
              Miss next ({unitLabel})
            </span>
            <span className="font-bold text-[#B42318] tabular-nums">
              {missNext}
              {unitShort}
              {mode === 'days' && ` (${missNext * multiplier} cls)`}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={maxMiss}
            value={missNext}
            onChange={(e) => setMissNext(Number(e.target.value))}
            className="w-full accent-[#B42318] cursor-pointer"
          />
        </label>

        <label className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[#111827] dark:text-slate-200">
              Attend after ({unitLabel})
            </span>
            <span className="font-bold text-[#168B72] tabular-nums">
              {attendAfter}
              {unitShort}
              {mode === 'days' && ` (${attendAfter * multiplier} cls)`}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={maxAttend}
            value={attendAfter}
            onChange={(e) => setAttendAfter(Number(e.target.value))}
            className="w-full accent-[#168B72] cursor-pointer"
          />
        </label>

        <label className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[#111827] dark:text-slate-200">
              Sick-day buffer ({unitLabel})
            </span>
            <span className="font-bold text-[#7A5A00] tabular-nums">
              {sickBuffer}
              {unitShort}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={maxSick}
            value={sickBuffer}
            onChange={(e) => setSickBuffer(Number(e.target.value))}
            className="w-full accent-[#E8A400] cursor-pointer"
          />
        </label>

        <label className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[#111827] dark:text-slate-200">
              Realistic life pace
            </span>
            <span className="font-bold text-[#05245F] dark:text-sky-300 tabular-nums">
              {lifePace}% rate
            </span>
          </div>
          <input
            type="range"
            min={50}
            max={100}
            step={5}
            value={lifePace}
            onChange={(e) => setLifePace(Number(e.target.value))}
            className="w-full accent-[#05245F] cursor-pointer"
          />
        </label>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          onClick={handleApply}
          disabled={missNext === 0 && attendAfter === 0 && sickBuffer === 0}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#05245F] hover:bg-[#0B2A5C] px-4 py-2 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
        >
          <CalendarCheck className="h-3.5 w-3.5" />
          Apply to Calendar
        </button>

        {hasProjections && (
          <button
            type="button"
            onClick={onClearProjections}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#F3D1CE] bg-[#FDECEC] hover:bg-[#FBD9D7] px-3.5 py-2 text-xs font-semibold text-[#B42318] cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear Projections
          </button>
        )}

        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6EBF2] bg-white hover:bg-[#F5F7FB] px-3.5 py-2 text-xs font-semibold text-[#05245F] cursor-pointer ml-auto"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset
        </button>
      </div>

      {/* Subject-wise Projected Breakdown */}
      {subjectProjections.length > 0 && (
        <div className="space-y-2.5 pt-2 border-t border-[#E3E8F0]">
          <p className="text-[11px] font-bold tracking-wider text-[#5B6475] uppercase">
            Subject-wise Projected Breakdown
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {subjectProjections.map((sub, idx) => (
              <div
                key={`${sub.course_code}-${idx}`}
                className="rounded-xl border border-[#E6EBF2] bg-[#F5F7FB]/70 dark:bg-slate-800/50 p-3 space-y-1 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-bold text-[#111827] dark:text-white truncate">
                    {sub.course_name || sub.course_code}
                  </p>
                  <Badge
                    variant={
                      sub.newPct >= targetPercent
                        ? 'present'
                        : sub.newPct >= targetPercent - 10
                          ? 'gold'
                          : 'absent'
                    }
                  >
                    {sub.newPct.toFixed(0)}%
                  </Badge>
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#5B6475] tabular-nums">
                  <span>{sub.course_code}</span>
                  <span>
                    {sub.basePct.toFixed(0)}% →{' '}
                    <strong
                      className={
                        sub.delta > 0.05
                          ? 'text-[#168B72]'
                          : sub.delta < -0.05
                            ? 'text-[#B42318]'
                            : 'text-[#05245F]'
                      }
                    >
                      {sub.newPct.toFixed(0)}%
                    </strong>
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}
