import type {
  AppVersion,
  AssignmentsResponse,
  AttendanceDaily,
  AttendanceSemester,
  BacklogsResponse,
  CampusEvent,
  Circular,
  CourseFile,
  ExamsResponse,
  FeatureFlags,
  FeeLockResponse,
  FeesResponse,
  LateEntriesResponse,
  LeaveRequest,
  LibraryResponse,
  Mentor,
  MentorMeeting,
  NotificationItem,
  OtpChannelsResponse,
  OtpRequestBody,
  OtpRequestResponse,
  OtpVerifyBody,
  PyqItem,
  Regulation,
  RemedialResponse,
  SemesterResultsResponse,
  SessionResponse,
  SsoLinkResponse,
  StudentProfile,
  TimetableResponse,
  Ward,
} from '../../../shared/schemas';

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly detail?: string;
  readonly retryAfter?: number;
  readonly featureDisabled?: string | null;

  constructor(
    message: string,
    options: {
      status: number;
      code: string;
      detail?: string;
      retryAfter?: number;
      featureDisabled?: string | null;
    }
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = options.status;
    this.code = options.code;
    this.detail = options.detail;
    this.retryAfter = options.retryAfter;
    this.featureDisabled = options.featureDisabled;
  }
}

export interface OtpRequestResult extends OtpRequestResponse {
  otpExpiresInHeader?: string | null;
  otpLimitHeader?: string | null;
}

export interface PortalRepository {
  // Auth
  getOtpChannels(): Promise<OtpChannelsResponse>;
  requestOtp(body: OtpRequestBody): Promise<OtpRequestResult>;
  verifyOtp(body: OtpVerifyBody): Promise<SessionResponse>;
  getSession(): Promise<SessionResponse>;
  logout(): Promise<void>;

  // App Config & Features
  getAppVersion(): Promise<AppVersion>;
  getFeatures(): Promise<FeatureFlags>;
  getMyStudents(): Promise<Ward[]>;

  // Profile, Mentor, Chat, Hall Ticket, ID Card
  getProfile(roll: string): Promise<StudentProfile>;
  getMentor(roll: string): Promise<Mentor>;
  getMentorMeetings(roll: string): Promise<MentorMeeting[]>;
  getChat(roll: string): Promise<unknown>;
  getHallTicketStatus(roll: string): Promise<unknown>;
  getHallTicket(roll: string): Promise<unknown>;
  getIdCard(roll: string): Promise<unknown>;

  // Attendance
  getAttendanceOverview(roll: string): Promise<unknown>;
  getAttendanceSemester(roll: string): Promise<AttendanceSemester>;
  getAttendanceDaily(roll: string, from: string, to: string): Promise<AttendanceDaily>;
  getAttendanceCourse(roll: string, courseCode: string): Promise<unknown>;

  // Timetable & Resources
  getTimetable(roll: string): Promise<TimetableResponse>;
  getAcademicCalendar(roll: string): Promise<unknown>;
  getCourseFiles(roll: string): Promise<CourseFile[]>;
  getPyq(roll: string): Promise<PyqItem[]>;
  getRegulations(roll: string): Promise<Regulation[]>;
  getAssignments(roll: string, assessmentId?: string): Promise<AssignmentsResponse>;
  getExams(roll: string): Promise<ExamsResponse>;
  getLibrary(roll: string): Promise<LibraryResponse>;

  // Results, Remedial, Late Entries
  getResultsMid(roll: string, assessmentId?: string): Promise<unknown>;
  getResultsAssignments(roll: string, assessmentId?: string): Promise<unknown>;
  getBacklogs(roll: string): Promise<BacklogsResponse>;
  getRemedial(roll: string): Promise<RemedialResponse>;
  getRemedialErpLink(): Promise<SsoLinkResponse>;
  getLateEntries(roll: string): Promise<LateEntriesResponse>;
  getSemesterResults(roll: string): Promise<SemesterResultsResponse>;

  // Leave
  getLeaveRequests(roll: string): Promise<LeaveRequest[]>;
  getLeaveTypes(): Promise<unknown>;
  getLeaveInstructions(): Promise<unknown>;
  createLeaveRequest(body: Record<string, unknown>): Promise<unknown>;

  // Fees & ERP SSO Links
  getFees(roll: string): Promise<FeesResponse>;
  getFeeLock(roll: string): Promise<FeeLockResponse>;
  getFeeLink(roll: string): Promise<SsoLinkResponse>;
  getCertificatesLink(roll: string): Promise<SsoLinkResponse>;
  getFormsLink(roll: string): Promise<SsoLinkResponse>;

  // Events, Circulars & Notifications
  getEvents(limit?: number, offset?: number): Promise<CampusEvent[]>;
  getEventDetail(id: string | number): Promise<unknown>;
  getRegisteredEvents(roll: string): Promise<Array<string | number>>;
  getCirculars(limit?: number, offset?: number): Promise<Circular[]>;
  markCircularRead(id: string | number): Promise<unknown>;
  getNotifications(limit?: number, offset?: number): Promise<NotificationItem[]>;

  // Grievances
  getGrievanceOptions(): Promise<unknown>;
  getGrievances(limit?: number, offset?: number): Promise<unknown>;
  createGrievance(body: Record<string, unknown>): Promise<unknown>;
  getGrievanceDetail(id: string | number): Promise<unknown>;
  sendGrievanceMessage(id: string | number, body: Record<string, unknown>): Promise<unknown>;
  rateGrievance(id: string | number, body: Record<string, unknown>): Promise<unknown>;

  // Hostel (flag-gated)
  getHostelInfo(roll: string): Promise<unknown>;
  getHostelAttendance(roll: string): Promise<unknown>;
  getHostelMenu(roll: string): Promise<unknown>;
  getHostelPassTypes(roll: string): Promise<unknown>;
  getHostelPasses(roll: string): Promise<unknown>;
  createHostelPass(roll: string, body: Record<string, unknown>): Promise<unknown>;
}
