import { z } from 'zod';

// ---- Auth & Session ----
export const OtpChannelOptionSchema = z.object({
  id: z.enum(['whatsapp', 'sms']),
  label: z.string(),
});

export const OtpChannelsResponseSchema = z.object({
  student: z.array(OtpChannelOptionSchema),
  parent: z.array(OtpChannelOptionSchema),
});
export type OtpChannelsResponse = z.infer<typeof OtpChannelsResponseSchema>;

export const OtpRequestBodySchema = z.object({
  identifier: z.string().trim().min(6).max(15),
  identifier_type: z.literal('roll_number').default('roll_number'),
  account_type: z.enum(['student', 'parent']),
  channel: z.enum(['whatsapp', 'sms']),
});
export type OtpRequestBody = z.infer<typeof OtpRequestBodySchema>;

export const OtpRequestResponseSchema = z.object({
  message: z.string(),
  expires_in: z.number().int().positive().default(300),
  resend_after: z.number().int().nonnegative().default(120),
});
export type OtpRequestResponse = z.infer<typeof OtpRequestResponseSchema>;

export const OtpVerifyBodySchema = z.object({
  identifier: z.string().trim().min(6).max(15),
  account_type: z.enum(['student', 'parent']),
  otp: z.string().trim().regex(/^\d{4,8}$/, 'Enter a valid numeric OTP'),
});
export type OtpVerifyBody = z.infer<typeof OtpVerifyBodySchema>;

export const WardSchema = z.object({
  student_name: z.string(),
  roll_number: z.string(),
  branch_name: z.string().optional().default(''),
  department_name: z.string().optional().default(''),
  section: z.string().optional().default(''),
  year: z.union([z.number(), z.string()]).optional().default(''),
  sem_no: z.union([z.number(), z.string()]).optional().default(''),
});
export type Ward = z.infer<typeof WardSchema>;

export const SessionResponseSchema = z.object({
  authenticated: z.boolean(),
  account_type: z.enum(['student', 'parent']).optional(),
  wards: z.array(WardSchema).default([]),
  expires_at: z.string().nullable().optional(),
});
export type SessionResponse = z.infer<typeof SessionResponseSchema>;

// ---- Config & Features ----
export const AppVersionSchema = z.object({
  min_version: z.string().optional().default(''),
  latest_version: z.string().optional().default(''),
  update_url: z.string().optional().default(''),
}).passthrough();
export type AppVersion = z.infer<typeof AppVersionSchema>;

export const FeatureFlagsSchema = z.record(z.string(), z.boolean());
export type FeatureFlags = z.infer<typeof FeatureFlagsSchema>;

// ---- Profile & Mentor ----
export const BusAssignmentSchema = z.object({
  route_number: z.string().optional(),
  route_name: z.string().optional(),
  stop_name: z.string().optional(),
  bus_number: z.string().optional(),
}).passthrough().nullable().optional();

export const StudentProfileSchema = z.object({
  roll_number: z.string(),
  student_name: z.string(),
  dob: z.string().optional().default(''),
  blood_group: z.string().optional().default(''),
  father_name: z.string().optional().default(''),
  mother_name: z.string().optional().default(''),
  student_mobile: z.string().optional().default(''),
  parent_mobile: z.string().optional().default(''),
  email: z.string().optional().default(''),
  branch_name: z.string().optional().default(''),
  department_name: z.string().optional().default(''),
  section: z.string().optional().default(''),
  year: z.union([z.number(), z.string()]).optional().default(''),
  sem_no: z.union([z.number(), z.string()]).optional().default(''),
  academic_year: z.string().optional().default(''),
  regulation: z.string().optional().default(''),
  address: z.string().optional().default(''),
  bus_assignment: BusAssignmentSchema,
}).passthrough();
export type StudentProfile = z.infer<typeof StudentProfileSchema>;

export const MentorSchema = z.object({
  name: z.string().optional(),
  mentor_name: z.string().optional(),
  designation: z.string().optional(),
  department: z.string().optional(),
  phone: z.string().optional(),
  mobile: z.string().optional(),
  email: z.string().optional(),
  cabin: z.string().optional(),
}).passthrough().nullable();
export type Mentor = z.infer<typeof MentorSchema>;

export const MentorMeetingSchema = z.object({
  id: z.union([z.string(), z.number()]).optional(),
  date: z.string().optional(),
  meeting_date: z.string().optional(),
  topic: z.string().optional(),
  remarks: z.string().optional(),
  notes: z.string().optional(),
  status: z.string().optional(),
}).passthrough();
export type MentorMeeting = z.infer<typeof MentorMeetingSchema>;

// ---- Attendance ----
export const AttendanceSubjectSchema = z.object({
  course_code: z.string().optional().default(''),
  course_name: z.string().optional().default(''),
  subject_name: z.string().optional(),
  attended: z.number().nonnegative().default(0),
  present: z.number().nonnegative().optional(),
  total: z.number().nonnegative().default(0),
  percentage: z.number().optional(),
  type: z.string().optional(),
  course_type: z.string().optional(),
}).passthrough();
export type AttendanceSubject = z.infer<typeof AttendanceSubjectSchema>;

export const AttendanceSemesterSchema = z.object({
  overall_attended: z.number().nonnegative().optional().default(0),
  overall_total: z.number().nonnegative().optional().default(0),
  overall_percentage: z.number().optional(),
  as_of: z.string().optional(),
  by_course: z.array(AttendanceSubjectSchema).optional(),
  subjects: z.array(AttendanceSubjectSchema).optional().default([]),
}).passthrough();
export type AttendanceSemester = z.infer<typeof AttendanceSemesterSchema>;

export const AttendanceSlotSchema = z.object({
  period: z.string().optional().default(''),
  period_no: z.union([z.number(), z.string()]).optional(),
  start_time: z.string().optional(),
  end_time: z.string().optional(),
  course_code: z.string().optional().default(''),
  course_name: z.string().optional().default(''),
  course_type: z.string().optional(),
  faculty: z.string().optional(),
  timetable_faculty: z.string().nullable().optional(),
  given_by: z.string().nullable().optional(),
  unit_covered: z.string().nullable().optional(),
  topic_covered: z.string().nullable().optional(),
  status: z.enum(['present', 'absent', 'od', 'leave', 'holiday']).nullable().optional(),
  state: z.string().nullable().optional(),
  via_leave: z.boolean().optional().default(false),
}).passthrough();
export type AttendanceSlot = z.infer<typeof AttendanceSlotSchema>;

export const AttendanceDaySchema = z.object({
  date: z.string(),
  slots: z.array(AttendanceSlotSchema).optional().default([]),
  periods: z.array(AttendanceSlotSchema).optional(),
}).passthrough();
export type AttendanceDay = z.infer<typeof AttendanceDaySchema>;

export const AttendanceDailySchema = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
  days: z.array(AttendanceDaySchema).optional().default([]),
}).passthrough();
export type AttendanceDaily = z.infer<typeof AttendanceDailySchema>;

// ---- Timetable ----
export const TimetablePeriodSchema = z.object({
  period_no: z.union([z.number(), z.string()]).optional(),
  course_code: z.string().optional().default(''),
  course_name: z.string().optional().default(''),
  course_type: z.string().optional(),
  faculty_name: z.string().optional(),
  room_label: z.string().nullable().optional(),
  room_no: z.string().nullable().optional(),
  batch_name: z.string().nullable().optional(),
  start_time: z.string().optional(),
  end_time: z.string().optional(),
}).passthrough();
export type TimetablePeriod = z.infer<typeof TimetablePeriodSchema>;

export const TimetableDaySchema = z.object({
  day_of_week: z.union([z.number(), z.string()]).optional(),
  day_name: z.string().optional(),
  periods: z.array(TimetablePeriodSchema).optional().default([]),
}).passthrough();
export type TimetableDay = z.infer<typeof TimetableDaySchema>;

export const TimetableSlotSchema = z.object({
  day: z.string(),
  period: z.string(),
  period_no: z.number().int().optional(),
  course_code: z.string().optional().default(''),
  course_name: z.string().optional().default(''),
  type: z.enum(['Theory', 'Practical', 'Break', 'Free', 'Other']).optional().default('Theory'),
  faculty: z.string().optional().default(''),
  note: z.string().nullable().optional(),
  room_label: z.string().nullable().optional(),
  batch_name: z.string().nullable().optional(),
  start_time: z.string().optional(),
  end_time: z.string().optional(),
}).passthrough();
export type TimetableSlot = z.infer<typeof TimetableSlotSchema>;

export const TimetableResponseSchema = z.object({
  note: z.string().nullable().optional(),
  days: z.array(TimetableDaySchema).optional(),
  slots: z.array(TimetableSlotSchema).optional().default([]),
}).passthrough();
export type TimetableResponse = z.infer<typeof TimetableResponseSchema>;

// ---- Resources ----
export const CourseFileSchema = z.object({
  regulation: z.string().optional().default(''),
  course_code: z.string().optional().default(''),
  course_name: z.string().optional().default(''),
  file_id: z.union([z.string(), z.number()]).optional(),
  title: z.string().optional().default(''),
  size: z.union([z.number(), z.string()]).optional(),
  download_url: z.string().optional(),
}).passthrough();
export type CourseFile = z.infer<typeof CourseFileSchema>;

export const PyqItemSchema = z.object({
  subject_id: z.union([z.string(), z.number()]).optional(),
  course_code: z.string().optional(),
  course_name: z.string().optional(),
  title: z.string().optional(),
  page_count: z.number().optional(),
  merged_version: z.union([z.string(), z.number()]).optional(),
  updated_at: z.string().optional(),
  current: z.boolean().optional(),
  paper_count: z.number().optional(),
  latest_session: z.string().optional(),
  download_url: z.string().optional(),
}).passthrough();
export type PyqItem = z.infer<typeof PyqItemSchema>;

export const RegulationSchema = z.object({
  id: z.union([z.string(), z.number()]),
  title: z.string(),
  effective_from: z.string().optional(),
  description: z.string().optional(),
}).passthrough();
export type Regulation = z.infer<typeof RegulationSchema>;

// ---- Assignments, Exams, Library ----
export const AssignmentsResponseSchema = z.object({
  assignments: z.array(z.record(z.string(), z.unknown())).optional().default([]),
}).passthrough();
export type AssignmentsResponse = z.infer<typeof AssignmentsResponseSchema>;

export const ExamItemSchema = z.object({
  date: z.string().optional(),
  course_code: z.string().optional(),
  course_name: z.string().optional(),
  time: z.string().optional(),
  session: z.string().optional(),
  room: z.string().optional(),
  exam_type: z.string().optional(),
}).passthrough();

export const ExamsResponseSchema = z.object({
  today: z.string().optional(),
  exams: z.array(ExamItemSchema).optional().default([]),
}).passthrough();
export type ExamsResponse = z.infer<typeof ExamsResponseSchema>;

export const LibraryBookSchema = z.object({
  title: z.string().optional(),
  author: z.string().optional(),
  accession_no: z.string().optional(),
  issued_on: z.string().optional(),
  due_date: z.string().optional(),
  status: z.string().optional(),
}).passthrough();

export const LibraryResponseSchema = z.object({
  pending_count: z.number().nonnegative().default(0),
  books: z.array(LibraryBookSchema).optional().default([]),
  as_of: z.string().optional(),
  last_updated_at: z.string().optional(),
}).passthrough();
export type LibraryResponse = z.infer<typeof LibraryResponseSchema>;

// ---- Results, Backlogs, Remedial, Late Entries, Leave ----
export const SemesterCourseResultSchema = z.object({
  code: z.string(),
  name: z.string(),
  internal_marks: z.union([z.number(), z.string()]).nullable().optional(),
  external_marks: z.union([z.number(), z.string()]).nullable().optional(),
  total: z.union([z.number(), z.string()]).nullable().optional(),
  grade: z.string().optional().default(''),
  grade_points: z.union([z.number(), z.string()]).nullable().optional(),
  credits: z.number().nonnegative().optional().default(0),
  exam_type: z.string().optional().default('Regular'),
  reattempted: z.boolean().optional().default(false),
}).passthrough();

export const SemesterResultItemSchema = z.object({
  sem_no: z.union([z.number(), z.string()]),
  label: z.string().optional(),
  sgpa: z.number().nullable().optional(),
  cgpa: z.number().nullable().optional(),
  withheld: z.boolean().optional().default(false),
  courses: z.array(SemesterCourseResultSchema).optional().default([]),
}).passthrough();

export const SemesterResultsResponseSchema = z.object({
  cgpa: z.number().nullable().optional(),
  semesters: z.array(SemesterResultItemSchema).optional().default([]),
}).passthrough();
export type SemesterResultsResponse = z.infer<typeof SemesterResultsResponseSchema>;

export const BacklogsResponseSchema = z.object({
  pending_count: z.number().nonnegative().default(0),
  total_attempts: z.number().nonnegative().default(0),
  courses: z.array(z.record(z.string(), z.unknown())).optional().default([]),
}).passthrough();
export type BacklogsResponse = z.infer<typeof BacklogsResponseSchema>;

export const RemedialResponseSchema = z.object({
  batches: z.array(z.record(z.string(), z.unknown())).optional().default([]),
}).passthrough();
export type RemedialResponse = z.infer<typeof RemedialResponseSchema>;

export const LateEntriesResponseSchema = z.object({
  today: z.string().optional(),
  total: z.number().nonnegative().default(0),
  this_month: z.number().nonnegative().default(0),
  current_semester: z.string().optional(),
  current_semester_count: z.number().nonnegative().default(0),
  months: z.array(z.record(z.string(), z.unknown())).optional().default([]),
  entries: z.array(z.record(z.string(), z.unknown())).optional().default([]),
  semesters: z.array(z.record(z.string(), z.unknown())).optional().default([]),
}).passthrough();
export type LateEntriesResponse = z.infer<typeof LateEntriesResponseSchema>;

export const LeaveRequestSchema = z.object({
  id: z.union([z.string(), z.number()]).optional(),
  from_date: z.string().optional(),
  to_date: z.string().optional(),
  reason: z.string().optional(),
  status: z.string().optional(),
  type: z.string().optional(),
  applied_on: z.string().optional(),
}).passthrough();
export type LeaveRequest = z.infer<typeof LeaveRequestSchema>;

// ---- Fees & SSO ----
export const FeeBreakdownItemSchema = z.object({
  head: z.string().optional(),
  label: z.string().optional(),
  amount: z.number().optional(),
  paid: z.number().optional(),
  pending: z.number().optional(),
  due_date: z.string().optional(),
}).passthrough();

export const FeesResponseSchema = z.object({
  status: z.string().optional().default(''),
  outstanding_amount: z.number().default(0),
  due_date: z.string().nullable().optional(),
  breakdown: z.array(FeeBreakdownItemSchema).optional().default([]),
  payment_url: z.string().nullable().optional(),
}).passthrough();
export type FeesResponse = z.infer<typeof FeesResponseSchema>;

export const FeeLockResponseSchema = z.object({
  locked: z.boolean().default(false),
  pending_amount: z.number().default(0),
}).passthrough();
export type FeeLockResponse = z.infer<typeof FeeLockResponseSchema>;

export const SsoLinkResponseSchema = z.object({
  url: z.string().url(),
  expires_in: z.number().int().positive().optional().default(120),
}).passthrough();
export type SsoLinkResponse = z.infer<typeof SsoLinkResponseSchema>;

// ---- Events, Circulars & Notifications ----
export const CampusEventSchema = z.object({
  id: z.union([z.string(), z.number()]),
  code: z.string().nullable().optional(),
  title: z.string(),
  description: z.string().nullable().optional().transform((v) => v ?? ''),
  department: z.string().nullable().optional().transform((v) => v ?? ''),
  mode: z.string().nullable().optional().transform((v) => v ?? ''),
  venue: z.string().nullable().optional().transform((v) => v ?? ''),
  start_date: z.string().nullable().optional(),
  end_date: z.string().nullable().optional(),
  start_time: z.string().nullable().optional(),
  end_time: z.string().nullable().optional(),
  registration_start: z.string().nullable().optional(),
  registration_end: z.string().nullable().optional(),
  banner_url: z.string().nullable().optional(),
  registration_url: z.string().nullable().optional(),
  audience: z.string().nullable().optional(),
  association: z.string().nullable().optional(),
  capacity: z.union([z.number(), z.string()]).nullable().optional(),
  requires_approval: z.boolean().nullable().optional(),
  is_open: z.boolean().nullable().optional(),
}).passthrough();
export type CampusEvent = z.infer<typeof CampusEventSchema>;

export const CircularSchema = z.object({
  id: z.union([z.string(), z.number()]),
  notice_number: z.string().optional().default(''),
  title: z.string(),
  category: z.string().optional().default(''),
  notice_type: z.string().optional().default(''),
  priority: z.string().optional().default('normal'),
  issued_by: z.string().optional().default(''),
  published_at: z.string().optional().default(''),
  source: z.string().optional().default(''),
  attachment_url: z.string().nullable().optional(),
}).passthrough();
export type Circular = z.infer<typeof CircularSchema>;

export const NotificationItemSchema = z.object({
  id: z.union([z.string(), z.number()]),
  title: z.string().optional().default(''),
  message: z.string().optional().default(''),
  body: z.string().optional(),
  type: z.string().optional().default('info'),
  created_at: z.string().optional().default(''),
  date: z.string().optional(),
  read: z.boolean().optional().default(false),
  period: z.string().optional(),
  course_code: z.string().optional(),
}).passthrough();
export type NotificationItem = z.infer<typeof NotificationItemSchema>;

// ---- Shared API Error Shape ----
export const ApiErrorSchema = z.object({
  code: z.string(),
  message: z.string(),
  detail: z.string().optional(),
  retryAfter: z.number().optional(),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;
