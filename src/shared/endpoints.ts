export const ROLL_NUMBER_REGEX = /^[A-Z0-9]{6,15}$/i;
export const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function isValidRollNumber(roll: string): boolean {
  return ROLL_NUMBER_REGEX.test(roll);
}

export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_REGEX.test(value)) return false;
  const parsed = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed);
}

export const ENABLED_FEATURE_FLAGS = [
  'academic_calendar',
  'assignments',
  'attendance_calendar',
  'attendance_daily',
  'attendance_subjectwise',
  'certificates',
  'class_timetable',
  'course_files',
  'events',
  'exam_timetable',
  'fees',
  'forms',
  'grievances',
  'late_entry',
  'leave',
  'library',
  'pyq',
  'remedial',
  'results_mid',
  'results_semester',
] as const;

export const DISABLED_FEATURE_FLAGS = [
  'attendance_overview',
  'attendance_subjectwise_percentage',
  'hall_ticket',
  'hostel',
  'hostel_attendance',
  'hostel_menu',
  'id_card',
] as const;

export const ALL_FEATURE_FLAGS = [
  ...ENABLED_FEATURE_FLAGS,
  ...DISABLED_FEATURE_FLAGS,
] as const;

export type FeatureFlagKey = (typeof ALL_FEATURE_FLAGS)[number];

export interface EndpointDefinition {
  id: string;
  method: 'GET' | 'POST' | 'DELETE';
  /** Upstream path template (relative to CVR_API_BASE_URL) */
  pathTemplate: string;
  /** Whether a session cookie (Bearer JWT) is required */
  auth: boolean;
  /** Allowed query parameter keys */
  allowedQueryKeys?: string[];
  /** Human-readable group for diagnostics & docs */
  group: string;
  /** Whether this endpoint path is confirmed from capture */
  confirmed: boolean;
}

export const PERIOD_SLOTS = [
  { id: 'P1', label: 'P1', start: '09:00', end: '10:00', isBreak: false },
  { id: 'P2', label: 'P2', start: '10:00', end: '11:00', isBreak: false },
  { id: 'P3', label: 'P3', start: '11:00', end: '12:10', isBreak: false },
  { id: 'P4', label: 'P4', start: '12:10', end: '13:10', isBreak: false },
  { id: 'P5', label: 'P5', start: '13:10', end: '13:55', isBreak: true },
  { id: 'P6', label: 'P6', start: '13:55', end: '14:55', isBreak: false },
  { id: 'P7', label: 'P7', start: '14:55', end: '15:55', isBreak: false },
] as const;

export const DAYS_OF_WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

export const ENDPOINT_REGISTRY: EndpointDefinition[] = [
  // Auth & Session (4)
  { id: 'otp_channels', method: 'GET', pathTemplate: '/api/v1/auth/otp/channels', auth: false, group: 'Auth', confirmed: true },
  { id: 'otp_request', method: 'POST', pathTemplate: '/api/v1/auth/otp/request', auth: false, group: 'Auth', confirmed: true },
  { id: 'otp_verify', method: 'POST', pathTemplate: '/api/v1/auth/otp/verify', auth: false, group: 'Auth', confirmed: true },
  { id: 'device_tokens_delete', method: 'DELETE', pathTemplate: '/api/v1/device-tokens', auth: true, allowedQueryKeys: ['platform'], group: 'Auth', confirmed: true },

  // App Config & Feature Flags (2)
  { id: 'app_version', method: 'GET', pathTemplate: '/api/v1/app/version', auth: false, allowedQueryKeys: ['platform'], group: 'Config', confirmed: true },
  { id: 'features', method: 'GET', pathTemplate: '/api/v1/features', auth: true, group: 'Config', confirmed: true },

  // Profile & Mentor (3)
  { id: 'student_profile', method: 'GET', pathTemplate: '/api/v1/students/{roll}', auth: true, group: 'Profile', confirmed: true },
  { id: 'student_mentor', method: 'GET', pathTemplate: '/api/v1/students/{roll}/mentor', auth: true, group: 'Profile', confirmed: true },
  { id: 'student_mentor_meetings', method: 'GET', pathTemplate: '/api/v1/students/{roll}/mentor/meetings', auth: true, group: 'Profile', confirmed: true },

  // Attendance (3: overview, semester, daily query variant)
  { id: 'attendance_overview', method: 'GET', pathTemplate: '/api/v1/students/{roll}/attendance/overview', auth: true, group: 'Attendance', confirmed: true },
  { id: 'attendance_semester', method: 'GET', pathTemplate: '/api/v1/students/{roll}/attendance', auth: true, allowedQueryKeys: ['range'], group: 'Attendance', confirmed: true },
  { id: 'attendance_daily', method: 'GET', pathTemplate: '/api/v1/students/{roll}/attendance', auth: true, allowedQueryKeys: ['range', 'from', 'to'], group: 'Attendance', confirmed: true },

  // Timetable, Academics & Resources (7)
  { id: 'timetable', method: 'GET', pathTemplate: '/api/v1/students/{roll}/timetable', auth: true, group: 'Academics', confirmed: true },
  { id: 'course_files', method: 'GET', pathTemplate: '/api/v1/students/{roll}/course-files', auth: true, group: 'Academics', confirmed: true },
  { id: 'pyq', method: 'GET', pathTemplate: '/api/v1/students/{roll}/pyq', auth: true, group: 'Academics', confirmed: true },
  { id: 'regulations', method: 'GET', pathTemplate: '/api/v1/students/{roll}/regulations', auth: true, group: 'Academics', confirmed: true },
  { id: 'assignments', method: 'GET', pathTemplate: '/api/v1/students/{roll}/assignments', auth: true, group: 'Academics', confirmed: true },
  { id: 'exams', method: 'GET', pathTemplate: '/api/v1/students/{roll}/exams', auth: true, group: 'Academics', confirmed: true },
  { id: 'library', method: 'GET', pathTemplate: '/api/v1/students/{roll}/library', auth: true, group: 'Academics', confirmed: true },

  // Status, Leave & Results (5: 4 confirmed + 1 configurable unconfirmed)
  { id: 'backlogs', method: 'GET', pathTemplate: '/api/v1/students/{roll}/results/backlogs', auth: true, group: 'Results', confirmed: true },
  { id: 'remedial', method: 'GET', pathTemplate: '/api/v1/students/{roll}/remedial', auth: true, group: 'Results', confirmed: true },
  { id: 'late_entries', method: 'GET', pathTemplate: '/api/v1/students/{roll}/late-entries', auth: true, group: 'Status', confirmed: true },
  { id: 'leave_requests', method: 'GET', pathTemplate: '/api/v1/leave/students/{roll}/requests', auth: true, group: 'Status', confirmed: true },
  { id: 'semester_results', method: 'GET', pathTemplate: '/api/v1/students/{roll}/results/semester', auth: true, group: 'Results', confirmed: false },

  // Fees & ERP SSO Links (5)
  { id: 'fees', method: 'GET', pathTemplate: '/api/v1/students/{roll}/fees', auth: true, group: 'Fees', confirmed: true },
  { id: 'fee_lock', method: 'GET', pathTemplate: '/api/v1/students/{roll}/fee-lock', auth: true, group: 'Fees', confirmed: true },
  { id: 'fee_link', method: 'GET', pathTemplate: '/api/v1/students/{roll}/fee-link', auth: true, group: 'SSO', confirmed: true },
  { id: 'certificates_link', method: 'GET', pathTemplate: '/api/v1/students/{roll}/certificates-link', auth: true, group: 'SSO', confirmed: true },
  { id: 'forms_link', method: 'GET', pathTemplate: '/api/v1/students/{roll}/forms-link', auth: true, group: 'SSO', confirmed: true },

  // Events, Circulars & Notifications (4)
  { id: 'events', method: 'GET', pathTemplate: '/api/v1/events', auth: true, group: 'Campus', confirmed: true },
  { id: 'events_registered', method: 'GET', pathTemplate: '/api/v1/students/{roll}/events/registered', auth: true, group: 'Campus', confirmed: true },
  { id: 'circulars', method: 'GET', pathTemplate: '/api/v1/circulars', auth: true, group: 'Campus', confirmed: true },
  { id: 'notifications', method: 'GET', pathTemplate: '/api/v1/notifications', auth: true, allowedQueryKeys: ['limit'], group: 'Campus', confirmed: true },
];
