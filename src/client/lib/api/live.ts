import { z } from 'zod';
import {
  AppVersionSchema,
  AssignmentsResponseSchema,
  BacklogsResponseSchema,
  CampusEventSchema,
  CircularSchema,
  CourseFileSchema,
  ExamsResponseSchema,
  FeatureFlagsSchema,
  FeeLockResponseSchema,
  FeesResponseSchema,
  LateEntriesResponseSchema,
  LeaveRequestSchema,
  LibraryResponseSchema,
  MentorMeetingSchema,
  MentorSchema,
  NotificationItemSchema,
  OtpChannelsResponseSchema,
  OtpRequestResponseSchema,
  PyqItemSchema,
  RegulationSchema,
  RemedialResponseSchema,
  SemesterResultsResponseSchema,
  SessionResponseSchema,
  SsoLinkResponseSchema,
  StudentProfileSchema,
  WardSchema,
  type AttendanceDaily,
  type AttendanceDay,
  type AttendanceSemester,
  type AttendanceSlot,
  type AttendanceSubject,
  type TimetableResponse,
  type TimetableSlot,
} from '../../../shared/schemas';
import { recordDiagnostic } from './diagnostics';
import { ApiClientError, type OtpRequestResult, type PortalRepository } from './repository';

const DAY_ALIASES: Record<string, string> = {
  mon: 'Monday',
  monday: 'Monday',
  '1': 'Monday',
  tue: 'Tuesday',
  tues: 'Tuesday',
  tuesday: 'Tuesday',
  '2': 'Tuesday',
  wed: 'Wednesday',
  wednesday: 'Wednesday',
  '3': 'Wednesday',
  thu: 'Thursday',
  thur: 'Thursday',
  thurs: 'Thursday',
  thursday: 'Thursday',
  '4': 'Thursday',
  fri: 'Friday',
  friday: 'Friday',
  '5': 'Friday',
  sat: 'Saturday',
  saturday: 'Saturday',
  '6': 'Saturday',
};

function normalizeDay(raw: unknown): string {
  const s = String(raw ?? '').trim().toLowerCase();
  return DAY_ALIASES[s] || (raw ? String(raw).trim() : '');
}

function normalizePeriod(raw: unknown): string {
  const s = String(raw ?? '').trim().toUpperCase();
  if (/^P[1-7]$/.test(s)) return s;
  const num = /^(\d)$/.exec(s) || /PERIOD\s*(\d)/i.exec(s) || /^SLOT\s*(\d)/i.exec(s);
  if (num) return `P${num[1]}`;
  return s || '';
}

function formatTimeHHMM(raw: unknown): string | undefined {
  if (raw === null || raw === undefined) return undefined;
  const s = String(raw).trim();
  if (!s) return undefined;
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(s);
  if (!match) return s;
  return `${match[1].padStart(2, '0')}:${match[2]}`;
}

function normalizeSlotObject(raw: unknown, fallbackDay?: string): TimetableSlot | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const day = normalizeDay(o.day ?? o.day_name ?? o.day_of_week ?? o.weekday ?? fallbackDay);
  const period = normalizePeriod(o.period ?? o.period_no ?? o.slot ?? o.slot_no ?? o.hour);
  const periodNoMatch = /^P([1-7])$/.exec(period);
  const periodNo = periodNoMatch ? Number.parseInt(periodNoMatch[1], 10) : undefined;
  const courseCode = String(o.course_code ?? o.subject_code ?? o.code ?? '').trim();
  const courseName = String(o.course_name ?? o.subject_name ?? o.subject ?? o.title ?? '').trim();
  const faculty = String(o.faculty ?? o.faculty_name ?? o.teacher ?? o.staff ?? '').trim();
  const room = o.room_label ?? o.room_no ?? o.room ?? o.venue ?? null;
  const batch = o.batch_name ?? o.batch ?? null;
  const startTime = formatTimeHHMM(o.start_time);
  const endTime = formatTimeHHMM(o.end_time);
  const rawType = String(
    o.course_type ?? o.type ?? o.class_type ?? o.session_type ?? ''
  ).toLowerCase();
  const nameLower = courseName.toLowerCase();
  const isLunchSlot =
    rawType.includes('break') ||
    rawType.includes('lunch') ||
    nameLower === 'lunch' ||
    nameLower.includes('lunch break') ||
    (period === 'P5' && !courseCode && !courseName) ||
    (startTime === '13:10' && endTime === '13:55' && !courseCode);

  const type: TimetableSlot['type'] = isLunchSlot
    ? 'Break'
    : rawType.includes('lab') || rawType.includes('practical')
      ? 'Practical'
      : rawType.includes('free')
        ? 'Free'
        : 'Theory';

  if (!day && !period && !courseCode && !courseName) return null;
  return {
    day: day || 'Monday',
    period: period || 'P1',
    ...(periodNo !== undefined ? { period_no: periodNo } : {}),
    course_code: courseCode,
    course_name: courseName || courseCode || (type === 'Break' ? 'Lunch' : ''),
    type,
    faculty,
    note: typeof o.note === 'string' ? o.note : null,
    room_label: room !== null && String(room).trim() ? String(room).trim() : null,
    batch_name: batch !== null && String(batch).trim() ? String(batch).trim() : null,
    ...(startTime ? { start_time: startTime } : {}),
    ...(endTime ? { end_time: endTime } : {}),
  };
}

export function normalizeTimetablePayload(payload: unknown): TimetableResponse {
  const slots: TimetableSlot[] = [];
  let note: string | null = null;
  let hasDaysArray = false;

  const pushArray = (arr: unknown[], fallbackDay?: string) => {
    for (const item of arr) {
      const slot = normalizeSlotObject(item, fallbackDay);
      if (slot) slots.push(slot);
    }
  };

  if (Array.isArray(payload)) {
    pushArray(payload);
  } else if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    if (typeof obj.note === 'string' && obj.note.trim()) {
      note = obj.note.trim();
    }

    // First-class CVR live shape: { note, days: [{ day_of_week, day_name, periods: [...] }] }
    if (Array.isArray(obj.days)) {
      hasDaysArray = true;
      for (const dayEntry of obj.days) {
        if (!dayEntry || typeof dayEntry !== 'object') continue;
        const d = dayEntry as Record<string, unknown>;
        const dayLabel = normalizeDay(d.day_name ?? d.day_of_week ?? d.day ?? d.weekday);
        const periods = Array.isArray(d.periods)
          ? d.periods
          : Array.isArray(d.slots)
            ? d.slots
            : [];
        pushArray(periods, dayLabel);
      }
    } else {
      const candidate = obj.slots ?? obj.timetable ?? obj.schedule ?? obj.data ?? obj.items;
      if (Array.isArray(candidate)) {
        pushArray(candidate);
      } else if (candidate && typeof candidate === 'object') {
        const nested = candidate as Record<string, unknown>;
        for (const [key, val] of Object.entries(nested)) {
          const dayName = normalizeDay(key);
          if (Array.isArray(val)) {
            pushArray(val, dayName || key);
          }
        }
      } else {
        for (const [key, val] of Object.entries(obj)) {
          if (DAY_ALIASES[key.trim().toLowerCase()] && Array.isArray(val)) {
            pushArray(val, normalizeDay(key));
          }
        }
      }
    }
  }

  return {
    note,
    slots,
    ...(payload && typeof payload === 'object' ? { raw_keys: Object.keys(payload as object) } : {}),
    ...(!hasDaysArray && slots.length === 0 && payload ? { raw_fallback: payload } : {}),
  } as TimetableResponse;
}

function toNumberOrNull(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const cleaned = val.replace('%', '').trim();
    if (!cleaned) return null;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function normalizeAttendanceStatus(raw: unknown): AttendanceSlot['status'] {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim().toLowerCase();
  if (!s || s === 'not_recorded' || s === 'not recorded' || s === 'unmarked' || s === 'null') {
    return null;
  }
  if (s === 'present' || s === 'p' || s === 'attended') return 'present';
  if (s === 'absent' || s === 'a' || s === 'missed') return 'absent';
  if (s === 'od' || s === 'on duty' || s === 'on_duty') return 'od';
  if (s === 'leave' || s === 'l') return 'leave';
  if (s === 'holiday' || s === 'h') return 'holiday';
  return null;
}

export function normalizeAttendanceSemesterPayload(payload: unknown): AttendanceSemester {
  const root =
    payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
  const data =
    root.data && typeof root.data === 'object' && !Array.isArray(root.data)
      ? (root.data as Record<string, unknown>)
      : root.attendance && typeof root.attendance === 'object' && !Array.isArray(root.attendance)
        ? (root.attendance as Record<string, unknown>)
        : root;

  const rawCourses =
    Array.isArray(data.by_course)
      ? data.by_course
      : Array.isArray(data.subjects)
        ? data.subjects
        : Array.isArray(data.courses)
          ? data.courses
          : Array.isArray(root.by_course)
            ? root.by_course
            : [];

  const subjects: AttendanceSubject[] = rawCourses
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((c) => {
      const attended = toNumberOrNull(c.present ?? c.attended ?? c.present_count) ?? 0;
      const total = toNumberOrNull(c.total ?? c.total_classes ?? c.conducted) ?? 0;
      const rawPct = toNumberOrNull(c.percentage ?? c.pct);
      const percentage =
        rawPct !== null ? rawPct : total > 0 ? Number(((attended / total) * 100).toFixed(2)) : 0;
      return {
        ...c,
        course_code: String(c.course_code ?? c.subject_code ?? c.code ?? '').trim(),
        course_name: String(c.course_name ?? c.subject_name ?? c.subject ?? c.name ?? '').trim(),
        attended,
        present: attended,
        total,
        percentage,
        ...(typeof (c.course_type ?? c.type) === 'string'
          ? { type: String(c.course_type ?? c.type) }
          : {}),
      };
    });

  const sumAttended = subjects.reduce((acc, s) => acc + s.attended, 0);
  const sumTotal = subjects.reduce((acc, s) => acc + s.total, 0);

  const summary =
    data.summary && typeof data.summary === 'object'
      ? (data.summary as Record<string, unknown>)
      : data;

  const overallAttended =
    toNumberOrNull(summary.overall_attended ?? summary.present ?? summary.attended) ??
    (sumTotal > 0 ? sumAttended : 0);
  const overallTotal =
    toNumberOrNull(summary.overall_total ?? summary.total ?? summary.total_classes) ??
    (sumTotal > 0 ? sumTotal : 0);
  const overallPctRaw = toNumberOrNull(
    summary.overall_percentage ?? summary.percentage ?? root.overall_percentage
  );
  const overallPercentage =
    overallPctRaw !== null
      ? overallPctRaw
      : overallTotal > 0
        ? Number(((overallAttended / overallTotal) * 100).toFixed(2))
        : undefined;

  return {
    ...data,
    overall_attended: overallAttended,
    overall_total: overallTotal,
    ...(overallPercentage !== undefined ? { overall_percentage: overallPercentage } : {}),
    by_course: subjects,
    subjects,
  };
}

function normalizeAttendanceSlot(raw: unknown): AttendanceSlot | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const periodStr = normalizePeriod(o.period ?? o.period_no ?? o.slot ?? o.slot_no);
  const startTime = formatTimeHHMM(o.start_time);
  const endTime = formatTimeHHMM(o.end_time);
  const faculty = String(
    o.given_by ?? o.timetable_faculty ?? o.faculty ?? o.faculty_name ?? ''
  ).trim();
  const unit = o.unit_covered ?? o.unit ?? null;
  const topic = o.topic_covered ?? o.topic ?? null;
  const rawState = typeof o.state === 'string' ? o.state : null;
  const normalizedStatus = normalizeAttendanceStatus(o.status ?? rawState);

  return {
    ...o,
    period: periodStr,
    ...(o.period_no !== undefined ? { period_no: o.period_no as string | number } : {}),
    ...(startTime ? { start_time: startTime } : {}),
    ...(endTime ? { end_time: endTime } : {}),
    course_code: String(o.course_code ?? o.subject_code ?? o.code ?? '').trim(),
    course_name: String(o.course_name ?? o.subject_name ?? o.subject ?? '').trim(),
    ...(faculty ? { faculty } : {}),
    status: normalizedStatus,
    state: rawState,
    via_leave: Boolean(o.via_leave),
    ...(unit ? { unit: String(unit), unit_covered: String(unit) } : {}),
    ...(topic ? { topic: String(topic), topic_covered: String(topic) } : {}),
  };
}

function normalizeAttendanceDay(raw: unknown): AttendanceDay | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as Record<string, unknown>;
  const date = typeof d.date === 'string' ? d.date.slice(0, 10) : '';
  if (!date) return null;

  // Single-day response may have empty `periods: []` and populated `slots: [...]`,
  // while multi-day range response has populated `periods: [...]`.
  const rawSlots = Array.isArray(d.slots) && d.slots.length > 0
    ? d.slots
    : Array.isArray(d.periods) && d.periods.length > 0
      ? d.periods
      : [];

  const slots = rawSlots
    .map(normalizeAttendanceSlot)
    .filter((s): s is AttendanceSlot => Boolean(s));

  return {
    ...d,
    date,
    slots,
    periods: slots,
  };
}

export function normalizeAttendanceDailyPayload(
  payload: unknown,
  from?: string,
  to?: string
): AttendanceDaily {
  const days: AttendanceDay[] = [];

  if (Array.isArray(payload)) {
    // Multi-day HAR shape: [{ date, periods: [...] }, ...]
    for (const item of payload) {
      const day = normalizeAttendanceDay(item);
      if (day) days.push(day);
    }
  } else if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    if (typeof obj.date === 'string' && (Array.isArray(obj.slots) || Array.isArray(obj.periods))) {
      // Single-day HAR shape: { date, periods: [], slots: [...] }
      const day = normalizeAttendanceDay(obj);
      if (day) days.push(day);
    } else {
      const list = Array.isArray(obj.days)
        ? obj.days
        : Array.isArray(obj.records)
          ? obj.records
          : Array.isArray(obj.dates)
            ? obj.dates
            : Array.isArray(obj.data)
              ? obj.data
              : [];
      for (const item of list) {
        const day = normalizeAttendanceDay(item);
        if (day) days.push(day);
      }
    }
  }

  return {
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    days,
  };
}

function unwrapArray(payload: unknown, keys: string[]): unknown[] {
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    for (const k of keys) {
      if (Array.isArray(obj[k])) return obj[k] as unknown[];
    }
  }
  return [];
}

function extractTopLevelKeys(payload: unknown): string[] | undefined {
  if (!payload || typeof payload !== 'object') return undefined;
  if (Array.isArray(payload)) {
    const first = payload[0];
    return first && typeof first === 'object'
      ? ['[array]', ...Object.keys(first as object).slice(0, 8)]
      : ['[array]'];
  }
  return Object.keys(payload as object).slice(0, 10);
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeRequestKey(url: string): string {
  try {
    const parsed = new URL(url, window.location.origin);
    parsed.searchParams.sort();
    return `${parsed.pathname}?${parsed.searchParams.toString()}`;
  } catch {
    return url;
  }
}

let manualRefreshActive = false;

export function setManualRefreshActive(active: boolean): void {
  manualRefreshActive = active;
}

// Coalesce identical concurrent GET requests (e.g. burst of attendance/overview calls on mount/resume)
const inFlightGetRequests = new Map<string, Promise<{ data: unknown; headers: Headers }>>();

function jitteredBackoffMs(endpointTemplate: string): number {
  if (endpointTemplate.includes('/otp/channels')) {
    return 220;
  }
  return 200 + Math.floor(Math.random() * 100);
}

async function executeRequestJsonWithHeaders<T>(
  url: string,
  endpointTemplate: string,
  schema?: z.ZodType<T, z.ZodTypeDef, unknown>,
  init?: RequestInit,
  attempt = 0
): Promise<{ data: T; headers: Headers }> {
  const start = performance.now();
  const method = (init?.method || 'GET').toUpperCase();
  const isSafeGet = method === 'GET' && !endpointTemplate.includes('/otp/request') && !endpointTemplate.includes('/otp/verify');
  const maxRetries = !isSafeGet || manualRefreshActive ? 0 : 1;

  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init?.headers || {}),
      },
    });
  } catch {
    if (isSafeGet && attempt < maxRetries) {
      await sleep(jitteredBackoffMs(endpointTemplate));
      return executeRequestJsonWithHeaders(url, endpointTemplate, schema, init, attempt + 1);
    }
    const latencyMs = Math.round(performance.now() - start);
    recordDiagnostic({ method, endpointTemplate, status: 0, latencyMs });
    throw new ApiClientError('Network error. Please check your connection and try again.', {
      status: 0,
      code: 'NETWORK_ERROR',
    });
  }

  const latencyMs = Math.round(performance.now() - start);
  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  const featureDisabled = response.headers.get('x-feature-disabled');

  let payload: unknown = null;
  if (contentType.includes('application/json')) {
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
  }

  recordDiagnostic({
    method,
    endpointTemplate,
    status: response.status,
    latencyMs,
    topLevelKeys: extractTopLevelKeys(payload),
  });

  if (!response.ok) {
    const obj = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
    const code = typeof obj.code === 'string' ? obj.code : `HTTP_${response.status}`;

    // Jittered retry on transient 403/upstream/Cloudflare bursts for idempotent GETs ONLY.
    // Never retry ACCOUNT_BLOCKED, 401, or 429.
    const isTransient =
      (response.status === 403 && code !== 'ACCOUNT_BLOCKED') ||
      code === 'UPSTREAM_BLOCKED' ||
      response.status === 502 ||
      response.status === 503 ||
      response.status === 504 ||
      (!contentType.includes('application/json') && response.status >= 500);
    if (isSafeGet && attempt < maxRetries && isTransient) {
      await sleep(jitteredBackoffMs(endpointTemplate));
      return executeRequestJsonWithHeaders(url, endpointTemplate, schema, init, attempt + 1);
    }

    const message =
      typeof obj.message === 'string'
        ? obj.message
        : typeof obj.detail === 'string'
          ? obj.detail
          : `Request failed with status ${response.status}.`;
    const headerRetry = response.headers.get('retry-after');
    const retryAfter =
      typeof obj.retryAfter === 'number'
        ? obj.retryAfter
        : headerRetry && Number.isFinite(Number.parseInt(headerRetry, 10))
          ? Number.parseInt(headerRetry, 10)
          : undefined;

    throw new ApiClientError(message, {
      status: response.status,
      code,
      detail: typeof obj.detail === 'string' ? obj.detail : undefined,
      retryAfter,
      featureDisabled,
    });
  }

  // Unexpected non-JSON 200 HTML (e.g. Cloudflare challenge)
  if (!contentType.includes('application/json')) {
    if (isSafeGet && attempt < maxRetries) {
      await sleep(jitteredBackoffMs(endpointTemplate));
      return executeRequestJsonWithHeaders(url, endpointTemplate, schema, init, attempt + 1);
    }
    throw new ApiClientError('Received an unexpected response from the portal. Please retry.', {
      status: response.status,
      code: 'UPSTREAM_BLOCKED',
    });
  }

  if (!schema) {
    return { data: payload as T, headers: response.headers };
  }

  const parsed = schema.safeParse(payload);
  return {
    data: parsed.success ? parsed.data : (payload as T),
    headers: response.headers,
  };
}

async function requestJsonWithHeaders<T>(
  url: string,
  endpointTemplate: string,
  schema?: z.ZodType<T, z.ZodTypeDef, unknown>,
  init?: RequestInit
): Promise<{ data: T; headers: Headers }> {
  const method = (init?.method || 'GET').toUpperCase();
  const canCoalesce = method === 'GET' && !endpointTemplate.includes('/otp/');
  if (!canCoalesce) {
    return executeRequestJsonWithHeaders(url, endpointTemplate, schema, init, 0);
  }

  const key = normalizeRequestKey(url);
  const existing = inFlightGetRequests.get(key);
  if (existing) {
    return existing as Promise<{ data: T; headers: Headers }>;
  }

  const promise = executeRequestJsonWithHeaders(url, endpointTemplate, schema, init, 0).finally(
    () => {
      inFlightGetRequests.delete(key);
    }
  );
  inFlightGetRequests.set(key, promise as Promise<{ data: unknown; headers: Headers }>);
  return promise;
}

async function requestJson<T>(
  url: string,
  endpointTemplate: string,
  schema?: z.ZodType<T, z.ZodTypeDef, unknown>,
  init?: RequestInit
): Promise<T> {
  const res = await requestJsonWithHeaders(url, endpointTemplate, schema, init);
  return res.data;
}

export const liveRepository: PortalRepository = {
  getOtpChannels() {
    return requestJson('/api/auth/otp/channels', '/api/v1/auth/otp/channels', OtpChannelsResponseSchema);
  },

  async requestOtp(body): Promise<OtpRequestResult> {
    const res = await requestJsonWithHeaders(
      '/api/auth/otp/request',
      '/api/v1/auth/otp/request',
      OtpRequestResponseSchema,
      { method: 'POST', body: JSON.stringify(body) }
    );
    return {
      ...res.data,
      otpExpiresInHeader: res.headers.get('x-otp-expires-in'),
      otpLimitHeader: res.headers.get('x-otp-limit'),
    };
  },

  verifyOtp(body) {
    return requestJson('/api/auth/otp/verify', '/api/v1/auth/otp/verify', SessionResponseSchema, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  getSession() {
    return requestJson('/api/auth/session', '/api/auth/session', SessionResponseSchema);
  },

  async logout() {
    await requestJson('/api/auth/logout', '/api/auth/logout', undefined, { method: 'POST' });
  },

  getAppVersion() {
    return requestJson('/api/proxy/api/v1/app/version?platform=ios', '/api/v1/app/version', AppVersionSchema);
  },

  getFeatures() {
    return requestJson('/api/proxy/api/v1/features', '/api/v1/features', FeatureFlagsSchema);
  },

  async getMyStudents() {
    const data = await requestJson<unknown>('/api/proxy/api/v1/me/students', '/api/v1/me/students');
    const arr = unwrapArray(data, ['wards', 'students', 'data', 'items']);
    const parsed = z.array(WardSchema).safeParse(arr);
    return parsed.success ? parsed.data : [];
  },

  getProfile(roll) {
    return requestJson(`/api/proxy/api/v1/students/${encodeURIComponent(roll)}`, '/api/v1/students/:roll', StudentProfileSchema);
  },

  getMentor(roll) {
    return requestJson(`/api/proxy/api/v1/students/${encodeURIComponent(roll)}/mentor`, '/api/v1/students/:roll/mentor', MentorSchema);
  },

  getMentorMeetings(roll) {
    return requestJson(`/api/proxy/api/v1/students/${encodeURIComponent(roll)}/mentor/meetings`, '/api/v1/students/:roll/mentor/meetings', z.array(MentorMeetingSchema));
  },

  getChat(roll) {
    return requestJson(`/api/proxy/api/v1/students/${encodeURIComponent(roll)}/chat`, '/api/v1/students/:roll/chat');
  },

  getHallTicketStatus(roll) {
    return requestJson(`/api/proxy/api/v1/students/${encodeURIComponent(roll)}/hall-ticket/status`, '/api/v1/students/:roll/hall-ticket/status');
  },

  getHallTicket(roll) {
    return requestJson(`/api/proxy/api/v1/students/${encodeURIComponent(roll)}/hall-ticket`, '/api/v1/students/:roll/hall-ticket');
  },

  getIdCard(roll) {
    return requestJson(`/api/proxy/api/v1/students/${encodeURIComponent(roll)}/id-card`, '/api/v1/students/:roll/id-card');
  },

  getAttendanceOverview(roll) {
    return requestJson(`/api/proxy/api/v1/students/${encodeURIComponent(roll)}/attendance/overview`, '/api/v1/students/:roll/attendance/overview');
  },

  async getAttendanceSemester(roll) {
    const raw = await requestJson<unknown>(
      `/api/proxy/api/v1/students/${encodeURIComponent(roll)}/attendance?range=semester`,
      '/api/v1/students/:roll/attendance?range=semester'
    );
    return normalizeAttendanceSemesterPayload(raw);
  },

  async getAttendanceDaily(roll, from, to) {
    const qs = new URLSearchParams({ range: 'daily', from, to }).toString();
    const raw = await requestJson<unknown>(
      `/api/proxy/api/v1/students/${encodeURIComponent(roll)}/attendance?${qs}`,
      '/api/v1/students/:roll/attendance?range=daily'
    );
    return normalizeAttendanceDailyPayload(raw, from, to);
  },

  getAttendanceCourse(roll, courseCode) {
    return requestJson(
      `/api/proxy/api/v1/students/${encodeURIComponent(roll)}/attendance/course/${encodeURIComponent(courseCode)}`,
      '/api/v1/students/:roll/attendance/course/:code'
    );
  },

  async getTimetable(roll) {
    const raw = await requestJson<unknown>(
      `/api/proxy/api/v1/students/${encodeURIComponent(roll)}/timetable`,
      '/api/v1/students/:roll/timetable'
    );
    return normalizeTimetablePayload(raw);
  },

  getAcademicCalendar(roll) {
    return requestJson(`/api/proxy/api/v1/students/${encodeURIComponent(roll)}/academic-calendar`, '/api/v1/students/:roll/academic-calendar');
  },

  async getCourseFiles(roll) {
    const raw = await requestJson<unknown>(
      `/api/proxy/api/v1/students/${encodeURIComponent(roll)}/course-files`,
      '/api/v1/students/:roll/course-files'
    );
    // Confirmed HAR shape: { courses: [{ regulation, course_code, course_name, files: [{ id, title, size }] }] }
    if (raw && typeof raw === 'object' && Array.isArray((raw as Record<string, unknown>).courses)) {
      const flattened: Array<Record<string, unknown>> = [];
      for (const courseRaw of (raw as Record<string, unknown>).courses as unknown[]) {
        if (!courseRaw || typeof courseRaw !== 'object') continue;
        const c = courseRaw as Record<string, unknown>;
        const files = Array.isArray(c.files) ? c.files : [];
        for (const fRaw of files) {
          if (!fRaw || typeof fRaw !== 'object') continue;
          const f = fRaw as Record<string, unknown>;
          flattened.push({
            ...f,
            regulation: String(c.regulation ?? f.regulation ?? '').trim(),
            course_code: String(c.course_code ?? f.course_code ?? '').trim(),
            course_name: String(c.course_name ?? f.course_name ?? '').trim(),
            file_id: f.file_id ?? f.id,
            title: String(f.title ?? c.course_name ?? 'Course File').trim(),
            size: f.size,
            download_url: typeof f.download_url === 'string' ? f.download_url : undefined,
          });
        }
      }
      const parsedFlat = z.array(CourseFileSchema).safeParse(flattened);
      return parsedFlat.success ? parsedFlat.data : (flattened as z.infer<typeof CourseFileSchema>[]);
    }
    const arr = unwrapArray(raw, ['files', 'course_files', 'data', 'items']);
    const parsed = z.array(CourseFileSchema).safeParse(arr);
    return parsed.success ? parsed.data : [];
  },

  async getPyq(roll) {
    const raw = await requestJson<unknown>(
      `/api/proxy/api/v1/students/${encodeURIComponent(roll)}/pyq`,
      '/api/v1/students/:roll/pyq'
    );
    // Confirmed HAR shape: { subjects: [{ subject_id, name, paper_count, page_count, latest_session, merged_version, updated_at, current }] }
    const arr = unwrapArray(raw, ['subjects', 'pyq', 'papers', 'bundles', 'data', 'items']).map(
      (item) => {
        if (!item || typeof item !== 'object') return item;
        const o = item as Record<string, unknown>;
        const name = typeof o.name === 'string' ? o.name : undefined;
        return {
          ...o,
          course_name: o.course_name ?? name,
          title: o.title ?? name,
          paper_count: typeof o.paper_count === 'number' ? o.paper_count : undefined,
          latest_session: typeof o.latest_session === 'string' ? o.latest_session : undefined,
        };
      }
    );
    const parsed = z.array(PyqItemSchema).safeParse(arr);
    return parsed.success ? parsed.data : [];
  },

  async getRegulations(roll) {
    const raw = await requestJson<unknown>(
      `/api/proxy/api/v1/students/${encodeURIComponent(roll)}/regulations`,
      '/api/v1/students/:roll/regulations'
    );
    // Confirmed HAR shape: single object { id, title }
    if (
      raw &&
      typeof raw === 'object' &&
      !Array.isArray(raw) &&
      'id' in (raw as Record<string, unknown>) &&
      'title' in (raw as Record<string, unknown>)
    ) {
      const parsedSingle = RegulationSchema.safeParse(raw);
      return parsedSingle.success ? [parsedSingle.data] : [];
    }
    const arr = unwrapArray(raw, ['regulations', 'data', 'items']);
    const parsed = z.array(RegulationSchema).safeParse(arr);
    return parsed.success ? parsed.data : [];
  },

  getAssignments(roll, assessmentId) {
    const qs = assessmentId ? `?${new URLSearchParams({ assessment_id: assessmentId }).toString()}` : '';
    return requestJson(`/api/proxy/api/v1/students/${encodeURIComponent(roll)}/assignments${qs}`, '/api/v1/students/:roll/assignments', AssignmentsResponseSchema);
  },

  getExams(roll) {
    return requestJson(`/api/proxy/api/v1/students/${encodeURIComponent(roll)}/exams`, '/api/v1/students/:roll/exams', ExamsResponseSchema);
  },

  getLibrary(roll) {
    return requestJson(`/api/proxy/api/v1/students/${encodeURIComponent(roll)}/library`, '/api/v1/students/:roll/library', LibraryResponseSchema);
  },

  getResultsMid(roll, assessmentId) {
    const qs = assessmentId ? `?${new URLSearchParams({ assessment_id: assessmentId }).toString()}` : '';
    return requestJson(`/api/proxy/api/v1/students/${encodeURIComponent(roll)}/results/mid${qs}`, '/api/v1/students/:roll/results/mid');
  },

  getResultsAssignments(roll, assessmentId) {
    const qs = assessmentId ? `?${new URLSearchParams({ assessment_id: assessmentId }).toString()}` : '';
    return requestJson(`/api/proxy/api/v1/students/${encodeURIComponent(roll)}/results/assignments${qs}`, '/api/v1/students/:roll/results/assignments');
  },

  getBacklogs(roll) {
    return requestJson(`/api/proxy/api/v1/students/${encodeURIComponent(roll)}/results/backlogs`, '/api/v1/students/:roll/results/backlogs', BacklogsResponseSchema);
  },

  getRemedial(roll) {
    return requestJson(`/api/proxy/api/v1/students/${encodeURIComponent(roll)}/remedial`, '/api/v1/students/:roll/remedial', RemedialResponseSchema);
  },

  getRemedialErpLink() {
    return requestJson('/api/proxy/api/v1/remedial/erp-link', '/api/v1/remedial/erp-link', SsoLinkResponseSchema);
  },

  getLateEntries(roll) {
    return requestJson(`/api/proxy/api/v1/students/${encodeURIComponent(roll)}/late-entries`, '/api/v1/students/:roll/late-entries', LateEntriesResponseSchema);
  },

  async getSemesterResults(roll) {
    const raw = await requestJson<unknown>(
      `/api/proxy/api/v1/students/${encodeURIComponent(roll)}/results/semester`,
      '/api/v1/students/:roll/results/semester'
    );
    // Confirmed HAR shape: bare array [{ semester, sgpa: "9.05", cgpa: "9.12", courses: [...], withheld: [] }]
    const list = Array.isArray(raw)
      ? raw
      : unwrapArray(raw, ['semesters', 'results', 'data', 'items']);
    const semesters = list
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((s, idx) => {
        const semNo = (s.sem_no ?? s.semester ?? idx + 1) as string | number;
        const coursesRaw = Array.isArray(s.courses) ? s.courses : [];
        const courses = coursesRaw
          .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
          .map((c) => ({
            ...c,
            code: String(c.code ?? c.course_code ?? '').trim(),
            name: String(c.name ?? c.course_name ?? c.code ?? c.course_code ?? '').trim(),
            internal_marks: c.internal_marks as string | number | null | undefined,
            external_marks: c.external_marks as string | number | null | undefined,
            total: (c.total ?? c.total_marks) as string | number | null | undefined,
            grade: String(c.grade ?? '').trim(),
            grade_points: (c.grade_points ?? c.grade_point) as string | number | null | undefined,
            credits: toNumberOrNull(c.credits) ?? 0,
            exam_type: String(c.exam_type ?? 'Regular'),
            reattempted: Boolean(c.reattempted),
          }));
        const withheldVal = Array.isArray(s.withheld) ? s.withheld.length > 0 : Boolean(s.withheld);
        return {
          ...s,
          sem_no: semNo,
          label: typeof s.label === 'string' ? s.label : `Semester ${semNo}`,
          sgpa: toNumberOrNull(s.sgpa),
          cgpa: toNumberOrNull(s.cgpa),
          withheld: withheldVal,
          courses,
        };
      });
    const rootCgpa =
      raw && typeof raw === 'object' && !Array.isArray(raw)
        ? toNumberOrNull((raw as Record<string, unknown>).cgpa)
        : null;
    const latestCgpa =
      rootCgpa ??
      [...semesters]
        .sort((a, b) => (toNumberOrNull(b.sem_no) ?? 0) - (toNumberOrNull(a.sem_no) ?? 0))
        .find((s) => s.cgpa !== null)?.cgpa ??
      null;
    const normalized = { cgpa: latestCgpa, semesters };
    const parsed = SemesterResultsResponseSchema.safeParse(normalized);
    return parsed.success ? parsed.data : normalized;
  },

  getLeaveRequests(roll) {
    return requestJson(`/api/proxy/api/v1/leave/students/${encodeURIComponent(roll)}/requests`, '/api/v1/leave/students/:roll/requests', z.array(LeaveRequestSchema));
  },

  getLeaveTypes() {
    return requestJson('/api/proxy/api/v1/leave/types', '/api/v1/leave/types');
  },

  getLeaveInstructions() {
    return requestJson('/api/proxy/api/v1/leave/instructions', '/api/v1/leave/instructions');
  },

  createLeaveRequest(body) {
    return requestJson('/api/proxy/api/v1/leave/requests', '/api/v1/leave/requests', undefined, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  getFees(roll) {
    return requestJson(`/api/proxy/api/v1/students/${encodeURIComponent(roll)}/fees`, '/api/v1/students/:roll/fees', FeesResponseSchema);
  },

  getFeeLock(roll) {
    return requestJson(`/api/proxy/api/v1/students/${encodeURIComponent(roll)}/fee-lock`, '/api/v1/students/:roll/fee-lock', FeeLockResponseSchema);
  },

  getFeeLink(roll) {
    return requestJson(`/api/proxy/api/v1/students/${encodeURIComponent(roll)}/fee-link`, '/api/v1/students/:roll/fee-link', SsoLinkResponseSchema);
  },

  getCertificatesLink(roll) {
    return requestJson(`/api/proxy/api/v1/students/${encodeURIComponent(roll)}/certificates-link`, '/api/v1/students/:roll/certificates-link', SsoLinkResponseSchema);
  },

  getFormsLink(roll) {
    return requestJson(`/api/proxy/api/v1/students/${encodeURIComponent(roll)}/forms-link`, '/api/v1/students/:roll/forms-link', SsoLinkResponseSchema);
  },

  async getEvents(limit = 50, offset = 0) {
    const qs = new URLSearchParams({ limit: String(limit), offset: String(offset) }).toString();
    const raw = await requestJson<unknown>(`/api/proxy/api/v1/events?${qs}`, '/api/v1/events');

    let arr: unknown[] = [];
    if (Array.isArray(raw)) {
      arr = raw;
    } else if (raw && typeof raw === 'object') {
      const obj = raw as Record<string, unknown>;
      if (Array.isArray(obj.upcoming) || Array.isArray(obj.past)) {
        arr = [
          ...(Array.isArray(obj.upcoming) ? obj.upcoming : []),
          ...(Array.isArray(obj.past) ? obj.past : []),
        ];
      } else {
        arr = unwrapArray(raw, ['events', 'data', 'items']);
      }
    }

    const out: z.infer<typeof CampusEventSchema>[] = [];
    for (const item of arr) {
      if (!item || typeof item !== 'object') continue;
      const o = item as Record<string, unknown>;
      const id = o.id;
      const title = typeof o.title === 'string' ? o.title.trim() : '';
      if ((typeof id !== 'string' && typeof id !== 'number') || !title) continue;

      const normalized = {
        ...o,
        id,
        title,
        code: typeof o.code === 'string' && o.code.trim() ? o.code.trim() : null,
        description: typeof o.description === 'string' ? o.description : '',
        department: typeof o.department === 'string' ? o.department.trim() : '',
        mode: typeof o.mode === 'string' ? o.mode.trim() : '',
        venue: typeof o.venue === 'string' ? o.venue.trim() : '',
        start_date: typeof o.start_date === 'string' ? o.start_date : null,
        end_date: typeof o.end_date === 'string' ? o.end_date : null,
        start_time: formatTimeHHMM(o.start_time) ?? null,
        end_time: formatTimeHHMM(o.end_time) ?? null,
        registration_start: typeof o.registration_start === 'string' ? o.registration_start : null,
        registration_end: typeof o.registration_end === 'string' ? o.registration_end : null,
        banner_url: typeof o.banner_url === 'string' && o.banner_url.trim() ? o.banner_url.trim() : null,
        registration_url:
          typeof o.registration_url === 'string' && o.registration_url.trim()
            ? o.registration_url.trim()
            : null,
        audience: typeof o.audience === 'string' && o.audience.trim() ? o.audience.trim() : null,
        association:
          typeof o.association === 'string' && o.association.trim() ? o.association.trim() : null,
        capacity:
          typeof o.capacity === 'number' || typeof o.capacity === 'string' ? o.capacity : null,
        requires_approval: typeof o.requires_approval === 'boolean' ? o.requires_approval : null,
        is_open: typeof o.is_open === 'boolean' ? o.is_open : null,
      };
      const parsed = CampusEventSchema.safeParse(normalized);
      if (parsed.success) {
        out.push(parsed.data);
      } else {
        out.push(normalized as z.infer<typeof CampusEventSchema>);
      }
    }
    return out;
  },

  getEventDetail(id) {
    return requestJson(`/api/proxy/api/v1/events/${encodeURIComponent(String(id))}`, '/api/v1/events/:id');
  },

  getRegisteredEvents(roll) {
    return requestJson(`/api/proxy/api/v1/students/${encodeURIComponent(roll)}/events/registered`, '/api/v1/students/:roll/events/registered', z.array(z.union([z.string(), z.number()])));
  },

  async getCirculars(limit = 50, offset = 0) {
    const qs = new URLSearchParams({ limit: String(limit), offset: String(offset) }).toString();
    const raw = await requestJson<unknown>(`/api/proxy/api/v1/circulars?${qs}`, '/api/v1/circulars');
    const arr = unwrapArray(raw, ['circulars', 'notices', 'data', 'items']);
    const parsed = z.array(CircularSchema).safeParse(arr);
    return parsed.success ? parsed.data : [];
  },

  markCircularRead(id) {
    return requestJson(`/api/proxy/api/v1/circulars/${encodeURIComponent(String(id))}/read`, '/api/v1/circulars/:id/read', undefined, {
      method: 'POST',
    });
  },

  async getNotifications(limit = 50, offset = 0) {
    const qs = new URLSearchParams({ limit: String(limit), offset: String(offset) }).toString();
    const raw = await requestJson<unknown>(`/api/proxy/api/v1/notifications?${qs}`, '/api/v1/notifications');
    const arr = unwrapArray(raw, ['notifications', 'data', 'items']);
    const parsed = z.array(NotificationItemSchema).safeParse(arr);
    return parsed.success ? parsed.data : [];
  },

  getGrievanceOptions() {
    return requestJson('/api/proxy/api/v1/grievances/options', '/api/v1/grievances/options');
  },

  getGrievances(limit = 50, offset = 0) {
    const qs = new URLSearchParams({ limit: String(limit), offset: String(offset) }).toString();
    return requestJson(`/api/proxy/api/v1/grievances?${qs}`, '/api/v1/grievances');
  },

  createGrievance(body) {
    return requestJson('/api/proxy/api/v1/grievances', '/api/v1/grievances', undefined, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  getGrievanceDetail(id) {
    return requestJson(`/api/proxy/api/v1/grievances/${encodeURIComponent(String(id))}`, '/api/v1/grievances/:id');
  },

  sendGrievanceMessage(id, body) {
    return requestJson(`/api/proxy/api/v1/grievances/${encodeURIComponent(String(id))}/messages`, '/api/v1/grievances/:id/messages', undefined, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  rateGrievance(id, body) {
    return requestJson(`/api/proxy/api/v1/grievances/${encodeURIComponent(String(id))}/rating`, '/api/v1/grievances/:id/rating', undefined, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  getHostelInfo(roll) {
    return requestJson(`/api/proxy/api/v1/students/${encodeURIComponent(roll)}/hostel`, '/api/v1/students/:roll/hostel');
  },

  getHostelAttendance(roll) {
    return requestJson(`/api/proxy/api/v1/students/${encodeURIComponent(roll)}/hostel/attendance`, '/api/v1/students/:roll/hostel/attendance');
  },

  getHostelMenu(roll) {
    return requestJson(`/api/proxy/api/v1/students/${encodeURIComponent(roll)}/hostel/menu`, '/api/v1/students/:roll/hostel/menu');
  },

  getHostelPassTypes(roll) {
    return requestJson(`/api/proxy/api/v1/students/${encodeURIComponent(roll)}/hostel/pass-types`, '/api/v1/students/:roll/hostel/pass-types');
  },

  getHostelPasses(roll) {
    return requestJson(`/api/proxy/api/v1/students/${encodeURIComponent(roll)}/hostel/passes`, '/api/v1/students/:roll/hostel/passes');
  },

  createHostelPass(roll, body) {
    return requestJson(`/api/proxy/api/v1/students/${encodeURIComponent(roll)}/hostel/passes`, '/api/v1/students/:roll/hostel/passes', undefined, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
};
