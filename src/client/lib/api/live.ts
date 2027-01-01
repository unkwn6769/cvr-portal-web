import { z } from 'zod';
import {
  AppVersionSchema,
  AssignmentsResponseSchema,
  AttendanceDailySchema,
  AttendanceSemesterSchema,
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
  TimetableResponseSchema,
  WardSchema,
} from '../../../shared/schemas';
import { recordDiagnostic } from './diagnostics';
import { ApiClientError, type OtpRequestResult, type PortalRepository } from './repository';

async function requestJsonWithHeaders<T>(
  url: string,
  endpointTemplate: string,
  schema?: z.ZodType<T, z.ZodTypeDef, unknown>,
  init?: RequestInit
): Promise<{ data: T; headers: Headers }> {
  const start = performance.now();
  const method = (init?.method || 'GET').toUpperCase();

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
    const latencyMs = Math.round(performance.now() - start);
    recordDiagnostic({ method, endpointTemplate, status: 0, latencyMs });
    throw new ApiClientError('Network error. Please check your connection and try again.', {
      status: 0,
      code: 'NETWORK_ERROR',
    });
  }

  const latencyMs = Math.round(performance.now() - start);
  recordDiagnostic({ method, endpointTemplate, status: response.status, latencyMs });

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

  if (!response.ok) {
    const obj = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
    const message =
      typeof obj.message === 'string'
        ? obj.message
        : typeof obj.detail === 'string'
          ? obj.detail
          : `Request failed with status ${response.status}.`;
    const code = typeof obj.code === 'string' ? obj.code : `HTTP_${response.status}`;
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

  if (!schema) {
    return { data: payload as T, headers: response.headers };
  }

  const parsed = schema.safeParse(payload);
  return {
    data: parsed.success ? parsed.data : (payload as T),
    headers: response.headers,
  };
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
    const arr = Array.isArray(data)
      ? data
      : data && typeof data === 'object' && Array.isArray((data as Record<string, unknown>).wards)
        ? (data as Record<string, unknown>).wards
        : [];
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

  getAttendanceSemester(roll) {
    return requestJson(`/api/proxy/api/v1/students/${encodeURIComponent(roll)}/attendance?range=semester`, '/api/v1/students/:roll/attendance?range=semester', AttendanceSemesterSchema);
  },

  getAttendanceDaily(roll, from, to) {
    const qs = new URLSearchParams({ range: 'daily', from, to }).toString();
    return requestJson(`/api/proxy/api/v1/students/${encodeURIComponent(roll)}/attendance?${qs}`, '/api/v1/students/:roll/attendance?range=daily', AttendanceDailySchema);
  },

  getAttendanceCourse(roll, courseCode) {
    return requestJson(
      `/api/proxy/api/v1/students/${encodeURIComponent(roll)}/attendance/course/${encodeURIComponent(courseCode)}`,
      '/api/v1/students/:roll/attendance/course/:code'
    );
  },

  getTimetable(roll) {
    return requestJson(`/api/proxy/api/v1/students/${encodeURIComponent(roll)}/timetable`, '/api/v1/students/:roll/timetable', TimetableResponseSchema);
  },

  getAcademicCalendar(roll) {
    return requestJson(`/api/proxy/api/v1/students/${encodeURIComponent(roll)}/academic-calendar`, '/api/v1/students/:roll/academic-calendar');
  },

  getCourseFiles(roll) {
    return requestJson(`/api/proxy/api/v1/students/${encodeURIComponent(roll)}/course-files`, '/api/v1/students/:roll/course-files', z.array(CourseFileSchema));
  },

  getPyq(roll) {
    return requestJson(`/api/proxy/api/v1/students/${encodeURIComponent(roll)}/pyq`, '/api/v1/students/:roll/pyq', z.array(PyqItemSchema));
  },

  getRegulations(roll) {
    return requestJson(`/api/proxy/api/v1/students/${encodeURIComponent(roll)}/regulations`, '/api/v1/students/:roll/regulations', z.array(RegulationSchema));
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

  getSemesterResults(roll) {
    return requestJson(`/api/proxy/api/v1/students/${encodeURIComponent(roll)}/results/semester`, '/api/v1/students/:roll/results/semester', SemesterResultsResponseSchema);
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

  getEvents(limit = 50, offset = 0) {
    const qs = new URLSearchParams({ limit: String(limit), offset: String(offset) }).toString();
    return requestJson(`/api/proxy/api/v1/events?${qs}`, '/api/v1/events', z.array(CampusEventSchema));
  },

  getEventDetail(id) {
    return requestJson(`/api/proxy/api/v1/events/${encodeURIComponent(String(id))}`, '/api/v1/events/:id');
  },

  getRegisteredEvents(roll) {
    return requestJson(`/api/proxy/api/v1/students/${encodeURIComponent(roll)}/events/registered`, '/api/v1/students/:roll/events/registered', z.array(z.union([z.string(), z.number()])));
  },

  getCirculars(limit = 50, offset = 0) {
    const qs = new URLSearchParams({ limit: String(limit), offset: String(offset) }).toString();
    return requestJson(`/api/proxy/api/v1/circulars?${qs}`, '/api/v1/circulars', z.array(CircularSchema));
  },

  markCircularRead(id) {
    return requestJson(`/api/proxy/api/v1/circulars/${encodeURIComponent(String(id))}/read`, '/api/v1/circulars/:id/read', undefined, {
      method: 'POST',
    });
  },

  getNotifications(limit = 50, offset = 0) {
    const qs = new URLSearchParams({ limit: String(limit), offset: String(offset) }).toString();
    return requestJson(`/api/proxy/api/v1/notifications?${qs}`, '/api/v1/notifications', z.array(NotificationItemSchema));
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
