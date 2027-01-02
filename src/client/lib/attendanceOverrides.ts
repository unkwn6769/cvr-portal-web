import type { AttendanceDay, AttendanceSlot } from '../../shared/schemas';

export type EditableStatus = 'present' | 'absent' | 'rescheduled' | 'not_recorded';

export const STATUS_CYCLE: EditableStatus[] = [
  'present',
  'absent',
  'rescheduled',
  'not_recorded',
];

export interface HolidayItem {
  date: string; // YYYY-MM-DD
  label: string;
}

export interface SemesterConfig {
  endDate: string; // YYYY-MM-DD
  targetPercent: number;
  classesPerDay: number;
  includeSaturdays: boolean;
  holidays: HolidayItem[];
}

export interface DayOverride {
  dayStatus?: EditableStatus;
  periodStatuses?: Record<string, EditableStatus>; // keyed by `${period}-${idx}` or slot key
  /** Baseline API counts captured when a modification is made so switching months cannot drift totals. */
  origPresent?: number;
  origTotal?: number;
  source: 'modified' | 'projected';
  updatedAt: string;
}

export type OverridesMap = Record<string, DayOverride>; // keyed by YYYY-MM-DD

export const DEFAULT_HOLIDAYS: HolidayItem[] = [
  { date: '2027-01-09', label: '9 Jan (S)' },
  { date: '2027-01-14', label: 'Bhogi' },
  { date: '2027-01-15', label: 'Sankranti' },
  { date: '2027-01-26', label: 'Republic Day' },
  { date: '2027-02-13', label: '13 Feb (S)' },
  { date: '2027-03-08', label: 'Holi' },
  { date: '2027-04-06', label: 'Ugadi' },
];

export const DEFAULT_SEMESTER_CONFIG: SemesterConfig = {
  endDate: '2027-04-30',
  targetPercent: 75,
  classesPerDay: 6,
  includeSaturdays: false,
  holidays: DEFAULT_HOLIDAYS,
};

const WEEKDAY_SHORT = ['Su', 'M', 'T', 'W', 'Th', 'F', 'S'];
const MONTH_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export function formatShortChipDate(dateIso: string): string {
  const d = new Date(`${dateIso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateIso;
  return `${d.getUTCDate()} ${MONTH_SHORT[d.getUTCMonth()]} (${WEEKDAY_SHORT[d.getUTCDay()]})`;
}

export function formatReadableDate(dateIso: string): string {
  const d = new Date(`${dateIso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateIso;
  return `${d.getUTCDate()} ${MONTH_SHORT[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function cycleEditableStatus(current: EditableStatus): EditableStatus {
  const idx = STATUS_CYCLE.indexOf(current);
  return STATUS_CYCLE[(idx + 1) % STATUS_CYCLE.length];
}

export function slotToEditableStatus(slot: AttendanceSlot): EditableStatus {
  const raw = slot as Record<string, unknown>;
  if (raw.rescheduled) return 'rescheduled';
  if (slot.status === 'present' || slot.status === 'od') return 'present';
  if (slot.status === 'absent') return 'absent';
  return 'not_recorded';
}

export function slotOverrideKey(slot: AttendanceSlot, index: number): string {
  return `${slot.period || 'p'}-${index}`;
}

export function countWorkingDays(
  fromIso: string,
  toIso: string,
  holidays: HolidayItem[],
  includeSaturdays = false
): number {
  const start = new Date(`${fromIso}T12:00:00Z`);
  const end = new Date(`${toIso}T12:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) {
    return 0;
  }
  const holidaySet = new Set(holidays.map((h) => h.date));
  let count = 0;
  const cursor = new Date(start.getTime());
  // Safety cap: max 400 days
  for (let i = 0; i < 400 && cursor <= end; i++) {
    const dow = cursor.getUTCDay();
    const iso = cursor.toISOString().slice(0, 10);
    const isWeekend = dow === 0 || (!includeSaturdays && dow === 6);
    if (!isWeekend && !holidaySet.has(iso)) {
      count += 1;
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return count;
}

export function getNextWorkingDays(
  startAfterIso: string,
  count: number,
  holidays: HolidayItem[],
  includeSaturdays = false
): string[] {
  const start = new Date(`${startAfterIso}T12:00:00Z`);
  if (Number.isNaN(start.getTime()) || count <= 0) return [];
  const holidaySet = new Set(holidays.map((h) => h.date));
  const result: string[] = [];
  const cursor = new Date(start.getTime());
  cursor.setUTCDate(cursor.getUTCDate() + 1);

  for (let i = 0; i < 400 && result.length < count; i++) {
    const dow = cursor.getUTCDay();
    const iso = cursor.toISOString().slice(0, 10);
    const isWeekend = dow === 0 || (!includeSaturdays && dow === 6);
    if (!isWeekend && !holidaySet.has(iso)) {
      result.push(iso);
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return result;
}

export interface EndOfSemResult {
  workingDaysLeft: number;
  remainingClasses: number;
  finalTotal: number;
  needTotal: number;
  absUsed: number;
  canStillMiss: number;
  approxDaysLeft: number;
  mustAttendFromNow: number;
  isImpossible: boolean;
}

export function calculateEndOfSemBunks(params: {
  present: number;
  total: number;
  targetPercent: number;
  workingDaysLeft: number;
  classesPerDay: number;
}): EndOfSemResult {
  const present = Math.max(0, params.present);
  const total = Math.max(0, params.total);
  const target = Math.max(1, Math.min(99, params.targetPercent)) / 100;
  const classesPerDay = Math.max(1, Math.round(params.classesPerDay));
  const workingDaysLeft = Math.max(0, Math.round(params.workingDaysLeft));

  const remainingClasses = workingDaysLeft * classesPerDay;
  const finalTotal = total + remainingClasses;
  const needTotal = Math.ceil(target * finalTotal);
  const absUsed = Math.max(0, total - present);
  const maxAllowedAbsences = Math.max(0, finalTotal - needTotal);
  const canStillMiss = maxAllowedAbsences - absUsed;
  const approxDaysLeft = canStillMiss / classesPerDay;
  const mustAttendFromNow = Math.max(0, needTotal - present);
  const isImpossible = mustAttendFromNow > remainingClasses;

  return {
    workingDaysLeft,
    remainingClasses,
    finalTotal,
    needTotal,
    absUsed,
    canStillMiss,
    approxDaysLeft,
    mustAttendFromNow,
    isImpossible,
  };
}

function getStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    try {
      return window.sessionStorage;
    } catch {
      return null;
    }
  }
}

export function overridesStorageKey(roll: string, semesterKey: string): string {
  return `cvr_att_overrides:${roll || 'anon'}:${semesterKey || 'current'}`;
}

export function semConfigStorageKey(roll: string, semesterKey: string): string {
  return `cvr_sem_config:${roll || 'anon'}:${semesterKey || 'current'}`;
}

export function loadOverrides(roll: string, semesterKey: string): OverridesMap {
  const store = getStorage();
  if (!store) return {};
  try {
    const raw = store.getItem(overridesStorageKey(roll, semesterKey));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as OverridesMap) : {};
  } catch {
    return {};
  }
}

export function saveOverrides(roll: string, semesterKey: string, overrides: OverridesMap): void {
  const store = getStorage();
  if (!store) return;
  try {
    if (Object.keys(overrides).length === 0) {
      store.removeItem(overridesStorageKey(roll, semesterKey));
    } else {
      store.setItem(overridesStorageKey(roll, semesterKey), JSON.stringify(overrides));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function clearOverrides(roll: string, semesterKey: string): void {
  const store = getStorage();
  if (!store) return;
  try {
    store.removeItem(overridesStorageKey(roll, semesterKey));
  } catch {
    // ignore
  }
}

export function loadSemesterConfig(roll: string, semesterKey: string): SemesterConfig {
  const store = getStorage();
  if (!store) return DEFAULT_SEMESTER_CONFIG;
  try {
    const raw = store.getItem(semConfigStorageKey(roll, semesterKey));
    if (!raw) return DEFAULT_SEMESTER_CONFIG;
    const parsed = JSON.parse(raw) as Partial<SemesterConfig>;
    return {
      endDate:
        typeof parsed.endDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.endDate)
          ? parsed.endDate
          : DEFAULT_SEMESTER_CONFIG.endDate,
      targetPercent:
        typeof parsed.targetPercent === 'number' && parsed.targetPercent >= 50 && parsed.targetPercent <= 95
          ? parsed.targetPercent
          : DEFAULT_SEMESTER_CONFIG.targetPercent,
      classesPerDay:
        typeof parsed.classesPerDay === 'number' && parsed.classesPerDay >= 1 && parsed.classesPerDay <= 12
          ? Math.round(parsed.classesPerDay)
          : DEFAULT_SEMESTER_CONFIG.classesPerDay,
      includeSaturdays: Boolean(parsed.includeSaturdays),
      holidays: Array.isArray(parsed.holidays)
        ? parsed.holidays.filter(
            (h): h is HolidayItem =>
              Boolean(h && typeof h.date === 'string' && typeof h.label === 'string')
          )
        : DEFAULT_HOLIDAYS,
    };
  } catch {
    return DEFAULT_SEMESTER_CONFIG;
  }
}

export function saveSemesterConfig(
  roll: string,
  semesterKey: string,
  config: SemesterConfig
): void {
  const store = getStorage();
  if (!store) return;
  try {
    store.setItem(semConfigStorageKey(roll, semesterKey), JSON.stringify(config));
  } catch {
    // ignore
  }
}

/**
 * Computes net (presentDelta, totalDelta) contributed by local overrides
 * relative to raw API daily records.
 */
export function computeOverrideDeltas(
  apiDays: AttendanceDay[],
  overrides: OverridesMap,
  classesPerDay: number
): { presentDelta: number; totalDelta: number; modifiedCount: number; projectedCount: number } {
  const apiByDate = new Map<string, AttendanceDay>();
  for (const d of apiDays) apiByDate.set(d.date, d);

  let presentDelta = 0;
  let totalDelta = 0;
  let modifiedCount = 0;
  let projectedCount = 0;

  for (const [dateIso, ov] of Object.entries(overrides)) {
    if (ov.source === 'projected') projectedCount += 1;
    else modifiedCount += 1;

    const apiDay = apiByDate.get(dateIso);
    const apiSlots = apiDay?.slots || [];

    if (ov.periodStatuses && Object.keys(ov.periodStatuses).length > 0 && apiSlots.length > 0) {
      apiSlots.forEach((slot, idx) => {
        const key = slotOverrideKey(slot, idx);
        const nextStatus = ov.periodStatuses?.[key];
        if (!nextStatus) return;

        const orig = slotToEditableStatus(slot);
        if (orig === nextStatus) return;

        const origCounts = orig === 'present' || orig === 'absent';
        const nextCounts = nextStatus === 'present' || nextStatus === 'absent';

        if (origCounts) {
          totalDelta -= 1;
          if (orig === 'present') presentDelta -= 1;
        }
        if (nextCounts) {
          totalDelta += 1;
          if (nextStatus === 'present') presentDelta += 1;
        }
      });
    } else if (ov.dayStatus) {
      // Subtract original counted slots on this date.
      // When the override's month is NOT currently loaded (e.g. edited Dec, viewing Feb),
      // use the captured baseline origPresent/origTotal on the override instead of assuming 0.
      const hasLoadedSlots = apiSlots.length > 0;
      const hasSavedBaseline =
        typeof ov.origPresent === 'number' && typeof ov.origTotal === 'number';

      if (!hasLoadedSlots && !hasSavedBaseline && ov.source !== 'projected') {
        // Unloaded past modified date without saved baseline — skip mutating totals to avoid drift.
        continue;
      }

      let origPresent = 0;
      let origTotal = 0;
      if (hasLoadedSlots) {
        for (const slot of apiSlots) {
          const st = slotToEditableStatus(slot);
          if (st === 'present' || st === 'absent') {
            origTotal += 1;
            if (st === 'present') origPresent += 1;
          }
        }
      } else if (hasSavedBaseline) {
        origPresent = ov.origPresent!;
        origTotal = ov.origTotal!;
      }

      const daySize = origTotal > 0 ? origTotal : Math.max(1, classesPerDay);
      if (ov.dayStatus === 'present') {
        presentDelta += daySize - origPresent;
        totalDelta += daySize - origTotal;
      } else if (ov.dayStatus === 'absent') {
        presentDelta += 0 - origPresent;
        totalDelta += daySize - origTotal;
      } else {
        // rescheduled / not_recorded removes from counted totals
        presentDelta -= origPresent;
        totalDelta -= origTotal;
      }
    }
  }

  return { presentDelta, totalDelta, modifiedCount, projectedCount };
}
