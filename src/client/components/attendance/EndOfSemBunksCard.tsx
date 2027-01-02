import { useState } from 'react';
import { CalendarDays, ChevronDown, ChevronUp, Plus, RotateCcw, Settings2, X } from 'lucide-react';
import {
  DEFAULT_SEMESTER_CONFIG,
  calculateEndOfSemBunks,
  countWorkingDays,
  formatReadableDate,
  formatShortChipDate,
  type SemesterConfig,
} from '../../lib/attendanceOverrides';
import { Card } from '../ui';

interface EndOfSemBunksCardProps {
  present: number;
  total: number;
  todayIso: string;
  config: SemesterConfig;
  onChangeConfig: (next: SemesterConfig) => void;
  usingManualFallback?: boolean;
}

export function EndOfSemBunksCard({
  present,
  total,
  todayIso,
  config,
  onChangeConfig,
  usingManualFallback,
}: EndOfSemBunksCardProps) {
  const [expanded, setExpanded] = useState(true);
  const [showEditor, setShowEditor] = useState(false);
  const [newHolidayDate, setNewHolidayDate] = useState('');
  const [newHolidayLabel, setNewHolidayLabel] = useState('');

  const workingDaysLeft = countWorkingDays(
    todayIso,
    config.endDate,
    config.holidays,
    config.includeSaturdays
  );

  const stats = calculateEndOfSemBunks({
    present,
    total,
    targetPercent: config.targetPercent,
    workingDaysLeft,
    classesPerDay: config.classesPerDay,
  });

  const isShortage = stats.canStillMiss < 0;
  const displayBunks = Math.max(0, stats.canStillMiss);
  const displayDays = Math.abs(stats.approxDaysLeft).toFixed(1);

  const handleAddHoliday = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(newHolidayDate)) return;
    if (config.holidays.some((h) => h.date === newHolidayDate)) {
      setNewHolidayDate('');
      setNewHolidayLabel('');
      return;
    }
    const label = newHolidayLabel.trim() || formatShortChipDate(newHolidayDate);
    const updated = [...config.holidays, { date: newHolidayDate, label }].sort((a, b) =>
      a.date.localeCompare(b.date)
    );
    onChangeConfig({ ...config, holidays: updated });
    setNewHolidayDate('');
    setNewHolidayLabel('');
  };

  const handleRemoveHoliday = (date: string) => {
    onChangeConfig({
      ...config,
      holidays: config.holidays.filter((h) => h.date !== date),
    });
  };

  return (
    <Card className="p-0 overflow-hidden border border-[#E6EBF2] bg-white dark:bg-slate-900">
      {/* Header / Collapsible Toggle */}
      <div className="flex items-center justify-between gap-2 px-4 py-3 bg-[#E8EEF9]/70 dark:bg-slate-800/70">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex-1 flex items-center gap-2.5 text-left cursor-pointer min-w-0"
        >
          <span className="h-8 w-8 rounded-xl bg-[#05245F] text-white flex items-center justify-center shrink-0">
            <CalendarDays className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs sm:text-sm font-bold text-[#05245F] dark:text-white tabular-nums leading-snug">
              <span className="mr-1">End-of-Sem Bunks ({config.targetPercent}%):</span>
              {isShortage ? (
                <span className="text-[#B42318] whitespace-nowrap">
                  {stats.isImpossible
                    ? `Short by ${stats.mustAttendFromNow - stats.remainingClasses} classes`
                    : `Need ${stats.mustAttendFromNow} classes`}
                </span>
              ) : (
                <span className="text-[#168B72] whitespace-nowrap">
                  {displayBunks} classes (~{displayDays}d) left
                </span>
              )}
            </p>
            <p className="text-[11px] text-[#5B6475] dark:text-slate-400 tabular-nums leading-snug mt-0.5">
              through {formatReadableDate(config.endDate)} ({stats.workingDaysLeft} working days left)
              {usingManualFallback ? ' · Live daily totals' : ''}
            </p>
          </div>
          {expanded ? (
            <ChevronUp className="h-4 w-4 text-[#05245F] shrink-0" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[#05245F] shrink-0" />
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setExpanded(true);
            setShowEditor((v) => !v);
          }}
          className="inline-flex items-center gap-1 rounded-xl border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#05245F] hover:bg-[#F5F7FB] cursor-pointer shrink-0"
          title="Configure end date and holidays"
        >
          <Settings2 className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{showEditor ? 'Done' : 'Edit'}</span>
        </button>
      </div>

      {expanded && (
        <div className="p-4 space-y-3.5">
          {/* 3 Stat Tiles */}
          <div className="grid grid-cols-3 gap-2 text-center items-stretch">
            <div className="rounded-xl bg-[#F5F7FB] dark:bg-slate-800 border border-[#E6EBF2] dark:border-slate-700 py-2.5 px-1.5 flex flex-col justify-center min-w-0">
              <p className="text-[10px] font-bold tracking-wider text-[#5B6475] uppercase whitespace-nowrap truncate">
                REMAINING
              </p>
              <p className="text-lg font-bold text-[#05245F] dark:text-white tabular-nums mt-0.5">
                {stats.remainingClasses}
              </p>
              <p className="text-[10px] text-[#8A94A6] tabular-nums whitespace-nowrap">
                {config.classesPerDay}/day
              </p>
            </div>

            <div className="rounded-xl bg-[#F5F7FB] dark:bg-slate-800 border border-[#E6EBF2] dark:border-slate-700 py-2.5 px-1.5 flex flex-col justify-center min-w-0">
              <p className="text-[10px] font-bold tracking-wider text-[#5B6475] uppercase whitespace-nowrap truncate">
                NEED TOTAL
              </p>
              <p className="text-lg font-bold text-[#0A4AA8] dark:text-sky-300 tabular-nums mt-0.5">
                {stats.needTotal}
              </p>
              <p className="text-[10px] text-[#8A94A6] tabular-nums whitespace-nowrap">
                of {stats.finalTotal}
              </p>
            </div>

            <div className="rounded-xl bg-[#F5F7FB] dark:bg-slate-800 border border-[#E6EBF2] dark:border-slate-700 py-2.5 px-1.5 flex flex-col justify-center min-w-0">
              <p className="text-[10px] font-bold tracking-wider text-[#5B6475] uppercase whitespace-nowrap truncate">
                ABS. USED
              </p>
              <p
                className={`text-lg font-bold tabular-nums mt-0.5 ${
                  isShortage ? 'text-[#B42318]' : 'text-[#7A5A00]'
                }`}
              >
                {stats.absUsed}
              </p>
              <p className="text-[10px] text-[#8A94A6] tabular-nums whitespace-nowrap">
                {isShortage ? `${Math.abs(stats.canStillMiss)} over` : `${stats.canStillMiss} left`}
              </p>
            </div>
          </div>

          {/* Holiday Chips */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-[#5B6475] mr-1">Holidays:</span>
              {config.holidays.length === 0 ? (
                <span className="text-[11px] text-[#8A94A6]">None configured</span>
              ) : (
                config.holidays.map((h) => (
                  <span
                    key={h.date}
                    className="inline-flex items-center gap-1 rounded-full bg-[#E8EEF9] px-2.5 py-0.5 text-[11px] font-medium text-[#05245F] tabular-nums"
                  >
                    {h.label}
                    {showEditor && (
                      <button
                        type="button"
                        onClick={() => handleRemoveHoliday(h.date)}
                        className="text-[#5B6475] hover:text-[#B42318] cursor-pointer"
                        aria-label={`Remove ${h.label}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </span>
                ))
              )}
            </div>
          </div>

          {/* Inline Config Editor */}
          {showEditor && (
            <div className="rounded-2xl border border-[#E6EBF2] bg-[#F5F7FB] dark:bg-slate-800/60 p-3.5 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="font-semibold text-[#05245F] dark:text-slate-200 block">
                    Semester End Date
                  </span>
                  <input
                    type="date"
                    value={config.endDate}
                    onChange={(e) => {
                      if (e.target.value) onChangeConfig({ ...config, endDate: e.target.value });
                    }}
                    className="w-full rounded-xl border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs tabular-nums"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[#05245F] dark:text-slate-200 block">
                    Classes per Day
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={config.classesPerDay}
                    onChange={(e) => {
                      const val = Math.max(1, Math.min(12, Number(e.target.value) || 6));
                      onChangeConfig({ ...config, classesPerDay: val });
                    }}
                    className="w-full rounded-xl border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs tabular-nums"
                  />
                </label>

                <div className="space-y-1">
                  <span className="font-semibold text-[#05245F] dark:text-slate-200 block">
                    Target %
                  </span>
                  <div className="flex items-center gap-1">
                    {[65, 75, 80, 85].map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => onChangeConfig({ ...config, targetPercent: t })}
                        className={`flex-1 rounded-lg py-1.5 text-[11px] font-bold cursor-pointer tabular-nums ${
                          config.targetPercent === t
                            ? 'bg-[#05245F] text-white'
                            : 'bg-white border border-[#CBD5E1] text-[#05245F]'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-end gap-2 pt-2 border-t border-[#E3E8F0]">
                <label className="space-y-1 flex-1">
                  <span className="font-semibold text-[#05245F] dark:text-slate-200 block">
                    Add Holiday
                  </span>
                  <input
                    type="date"
                    value={newHolidayDate}
                    onChange={(e) => setNewHolidayDate(e.target.value)}
                    className="w-full rounded-xl border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs tabular-nums"
                  />
                </label>
                <label className="space-y-1 flex-1">
                  <span className="font-semibold text-[#5B6475] block">Label (optional)</span>
                  <input
                    type="text"
                    placeholder="e.g. 9 Jan (F)"
                    value={newHolidayLabel}
                    onChange={(e) => setNewHolidayLabel(e.target.value)}
                    className="w-full rounded-xl border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs"
                  />
                </label>
                <button
                  type="button"
                  onClick={handleAddHoliday}
                  disabled={!newHolidayDate}
                  className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#05245F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B2A5C] disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </button>
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="inline-flex items-center gap-2 text-[11px] text-[#5B6475] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.includeSaturdays}
                    onChange={(e) =>
                      onChangeConfig({ ...config, includeSaturdays: e.target.checked })
                    }
                    className="accent-[#05245F]"
                  />
                  Count Saturdays as working days
                </label>
                <button
                  type="button"
                  onClick={() => onChangeConfig(DEFAULT_SEMESTER_CONFIG)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0A4AA8] hover:underline cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" /> Restore defaults
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
