import { PERIOD_SLOTS } from '../../shared/endpoints';

export interface IstClock {
  dateIso: string;
  weekday: string;
  hour: number;
  minutesSinceMidnight: number;
  timeLabel: string;
  currentPeriodId: string | null;
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function getIstClock(now = new Date()): IstClock {
  const dateFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const weekdayFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
  });
  const timeFormatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const dateIso = dateFormatter.format(now);
  const weekday = weekdayFormatter.format(now);
  const hhmm = timeFormatter.format(now);
  const [h, m] = hhmm.split(':').map(Number);
  const minutesSinceMidnight = h * 60 + m;

  let currentPeriodId: string | null = null;
  if (weekday !== 'Sunday') {
    for (const slot of PERIOD_SLOTS) {
      const start = toMinutes(slot.start);
      const end = toMinutes(slot.end);
      if (minutesSinceMidnight >= start && minutesSinceMidnight < end) {
        currentPeriodId = slot.id;
        break;
      }
    }
  }

  return {
    dateIso,
    weekday,
    hour: h,
    minutesSinceMidnight,
    timeLabel: `${hhmm} IST`,
    currentPeriodId,
  };
}

export function getIstGreeting(now = new Date()): string {
  const { hour } = getIstClock(now);
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

export function formatRetryAfter(seconds: number, now = new Date()): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return 'a moment';
  if (seconds < 60) return `${Math.ceil(seconds)}s`;

  const hours = Math.floor(seconds / 3600);
  const minutes = Math.ceil((seconds % 3600) / 60);
  const durationParts: string[] = [];
  if (hours > 0) durationParts.push(`${hours}h`);
  if (minutes > 0 && minutes < 60) durationParts.push(`${minutes}m`);
  const duration = durationParts.join(' ') || `${Math.ceil(seconds / 60)}m`;

  if (seconds >= 1800) {
    const target = new Date(now.getTime() + seconds * 1000);
    const istToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);
    const istTarget = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(target);
    const timeStr = new Intl.DateTimeFormat('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone: 'Asia/Kolkata',
    }).format(target).toUpperCase();
    const dayPrefix = istTarget === istToday ? 'today' : 'tomorrow';
    return `${duration} (${dayPrefix} around ${timeStr})`;
  }

  return duration;
}

export function getMonthRange(year: number, monthIndexZeroBased: number): { from: string; to: string; label: string } {
  const from = new Date(Date.UTC(year, monthIndexZeroBased, 1));
  const to = new Date(Date.UTC(year, monthIndexZeroBased + 1, 0));
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  const label = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(from);
  return { from: fmt(from), to: fmt(to), label };
}

export function formatShortDate(value?: string | null): string {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }).format(parsed);
}

export function formatDateTime(value?: string | null): string {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  }).format(parsed);
}

export function formatDayHeading(dateIso: string): string {
  const parsed = new Date(`${dateIso}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return dateIso;
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(parsed);
}

export const formatIstDate = formatShortDate;
export const formatIstDateTime = formatDateTime;
