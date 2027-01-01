import type { AttendanceSlot, TimetableSlot } from '../../shared/schemas';

export interface BunkCalculation {
  currentPercent: number;
  targetPercent: number;
  status: 'safe' | 'borderline' | 'shortage';
  canMiss: number;
  mustAttend: number;
}

export function calculateAttendanceBuffer(
  attended: number,
  total: number,
  targetPercent: number
): BunkCalculation {
  const safeTotal = Math.max(0, total);
  const safeAttended = Math.max(0, Math.min(attended, safeTotal));
  const currentPercent = safeTotal === 0 ? 0 : (safeAttended / safeTotal) * 100;
  const target = Math.max(1, Math.min(99, targetPercent)) / 100;

  if (safeTotal === 0) {
    return { currentPercent: 0, targetPercent, status: 'borderline', canMiss: 0, mustAttend: 0 };
  }

  if (currentPercent >= targetPercent) {
    // Max consecutive misses x such that attended / (total + x) >= target
    const canMiss = Math.max(0, Math.floor(safeAttended / target - safeTotal));
    return {
      currentPercent,
      targetPercent,
      status: currentPercent >= targetPercent + 5 ? 'safe' : 'borderline',
      canMiss,
      mustAttend: 0,
    };
  }

  // Min consecutive classes y such that (attended + y) / (total + y) >= target
  const mustAttend = Math.max(1, Math.ceil((target * safeTotal - safeAttended) / (1 - target)));
  return {
    currentPercent,
    targetPercent,
    status: 'shortage',
    canMiss: 0,
    mustAttend,
  };
}

export function isSubstitutionSlot(
  dateIso: string,
  slot: AttendanceSlot,
  timetable: TimetableSlot[]
): boolean {
  if (!slot.course_code || !slot.period) return false;
  const parsed = new Date(`${dateIso}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return false;
  const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' }).format(parsed);
  const scheduled = timetable.find(
    (t) =>
      t.day.toLowerCase() === weekday.toLowerCase() &&
      t.period.toUpperCase() === slot.period.toUpperCase()
  );
  if (!scheduled || !scheduled.course_code || scheduled.type === 'Break' || scheduled.type === 'Free') {
    return false;
  }
  return scheduled.course_code.toUpperCase() !== slot.course_code.toUpperCase();
}
