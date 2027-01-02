import { isValidIsoDate, isValidRollNumber } from '../shared/endpoints.js';

export interface CompiledRoute {
  id: string;
  method: 'GET' | 'POST' | 'DELETE';
  regex: RegExp;
  template: string;
  requiresAuth: boolean;
  allowedQueryKeys: string[];
  noStore?: boolean;
  validateQuery?: (params: URLSearchParams) => { ok: boolean; reason?: string };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function templateToRegex(template: string): RegExp {
  const escaped = escapeRegex(template)
    .replace(/\\\{roll\\\}/g, '([A-Za-z0-9]{6,15})')
    .replace(/\\\{code\\\}/g, '([A-Za-z0-9_-]{2,24})')
    .replace(/\\\{id\\\}/g, '([A-Za-z0-9_-]{1,64})');
  return new RegExp(`^${escaped}$`);
}

export function hasPathTraversal(rawPath: string): boolean {
  const lower = rawPath.toLowerCase();
  if (
    rawPath.includes('..') ||
    rawPath.includes('\\') ||
    lower.includes('%2e') ||
    lower.includes('%2f') ||
    lower.includes('%5c') ||
    lower.includes('\0')
  ) {
    return true;
  }
  try {
    const decoded = decodeURIComponent(rawPath);
    if (decoded.includes('..') || decoded.includes('\\') || decoded.includes('\0')) {
      return true;
    }
  } catch {
    return true;
  }
  return false;
}

const validatePagination = (params: URLSearchParams): { ok: boolean; reason?: string } => {
  const limit = params.get('limit');
  if (limit !== null) {
    const parsed = Number.parseInt(limit, 10);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 100) {
      return { ok: false, reason: 'limit must be between 1 and 100.' };
    }
  }
  const offset = params.get('offset');
  if (offset !== null) {
    const parsed = Number.parseInt(offset, 10);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 10000) {
      return { ok: false, reason: 'offset must be a non-negative integer.' };
    }
  }
  return { ok: true };
};

const validateAssessmentId = (params: URLSearchParams): { ok: boolean; reason?: string } => {
  const aid = params.get('assessment_id');
  if (aid !== null && !/^[A-Za-z0-9_-]{1,64}$/.test(aid)) {
    return { ok: false, reason: 'Invalid assessment_id.' };
  }
  return { ok: true };
};

export function buildProxyAllowlist(semesterResultsPath: string): CompiledRoute[] {
  const semPath = semesterResultsPath.startsWith('/') ? semesterResultsPath : `/${semesterResultsPath}`;

  return [
    // Config & Identity
    {
      id: 'app_version',
      method: 'GET',
      regex: templateToRegex('/api/v1/app/version'),
      template: '/api/v1/app/version',
      requiresAuth: false,
      allowedQueryKeys: ['platform'],
    },
    {
      id: 'features',
      method: 'GET',
      regex: templateToRegex('/api/v1/features'),
      template: '/api/v1/features',
      requiresAuth: true,
      allowedQueryKeys: [],
    },
    {
      id: 'me_students',
      method: 'GET',
      regex: templateToRegex('/api/v1/me/students'),
      template: '/api/v1/me/students',
      requiresAuth: true,
      allowedQueryKeys: [],
    },

    // Profile, Mentor, Chat, ID Card, Hall Ticket
    {
      id: 'student_profile',
      method: 'GET',
      regex: templateToRegex('/api/v1/students/{roll}'),
      template: '/api/v1/students/:roll',
      requiresAuth: true,
      allowedQueryKeys: [],
    },
    {
      id: 'student_mentor',
      method: 'GET',
      regex: templateToRegex('/api/v1/students/{roll}/mentor'),
      template: '/api/v1/students/:roll/mentor',
      requiresAuth: true,
      allowedQueryKeys: [],
    },
    {
      id: 'student_mentor_meetings',
      method: 'GET',
      regex: templateToRegex('/api/v1/students/{roll}/mentor/meetings'),
      template: '/api/v1/students/:roll/mentor/meetings',
      requiresAuth: true,
      allowedQueryKeys: [],
    },
    {
      id: 'student_chat',
      method: 'GET',
      regex: templateToRegex('/api/v1/students/{roll}/chat'),
      template: '/api/v1/students/:roll/chat',
      requiresAuth: true,
      allowedQueryKeys: [],
    },
    {
      id: 'student_id_card',
      method: 'GET',
      regex: templateToRegex('/api/v1/students/{roll}/id-card'),
      template: '/api/v1/students/:roll/id-card',
      requiresAuth: true,
      allowedQueryKeys: [],
      noStore: true,
    },
    {
      id: 'student_hall_ticket_status',
      method: 'GET',
      regex: templateToRegex('/api/v1/students/{roll}/hall-ticket/status'),
      template: '/api/v1/students/:roll/hall-ticket/status',
      requiresAuth: true,
      allowedQueryKeys: [],
    },
    {
      id: 'student_hall_ticket',
      method: 'GET',
      regex: templateToRegex('/api/v1/students/{roll}/hall-ticket'),
      template: '/api/v1/students/:roll/hall-ticket',
      requiresAuth: true,
      allowedQueryKeys: [],
      noStore: true,
    },

    // Attendance
    {
      id: 'attendance_overview',
      method: 'GET',
      regex: templateToRegex('/api/v1/students/{roll}/attendance/overview'),
      template: '/api/v1/students/:roll/attendance/overview',
      requiresAuth: true,
      allowedQueryKeys: [],
    },
    {
      id: 'attendance_course',
      method: 'GET',
      regex: templateToRegex('/api/v1/students/{roll}/attendance/course/{code}'),
      template: '/api/v1/students/:roll/attendance/course/:code',
      requiresAuth: true,
      allowedQueryKeys: ['range', 'from', 'to'],
    },
    {
      id: 'attendance',
      method: 'GET',
      regex: templateToRegex('/api/v1/students/{roll}/attendance'),
      template: '/api/v1/students/:roll/attendance',
      requiresAuth: true,
      allowedQueryKeys: ['range', 'from', 'to'],
      validateQuery: (params) => {
        const range = params.get('range');
        if (range === 'semester') {
          if (params.has('from') || params.has('to')) {
            return { ok: false, reason: 'Unexpected date params for semester range.' };
          }
          return { ok: true };
        }
        if (range === 'daily') {
          const from = params.get('from');
          const to = params.get('to');
          if (!from || !to || !isValidIsoDate(from) || !isValidIsoDate(to)) {
            return { ok: false, reason: 'Daily attendance requires valid YYYY-MM-DD from and to params.' };
          }
          if (from > to) {
            return { ok: false, reason: 'from date must not be after to date.' };
          }
          return { ok: true };
        }
        return { ok: false, reason: 'range must be semester or daily.' };
      },
    },

    // Timetable, Academics & Resources
    {
      id: 'timetable',
      method: 'GET',
      regex: templateToRegex('/api/v1/students/{roll}/timetable'),
      template: '/api/v1/students/:roll/timetable',
      requiresAuth: true,
      allowedQueryKeys: [],
    },
    {
      id: 'academic_calendar',
      method: 'GET',
      regex: templateToRegex('/api/v1/students/{roll}/academic-calendar'),
      template: '/api/v1/students/:roll/academic-calendar',
      requiresAuth: true,
      allowedQueryKeys: [],
    },
    {
      id: 'course_files',
      method: 'GET',
      regex: templateToRegex('/api/v1/students/{roll}/course-files'),
      template: '/api/v1/students/:roll/course-files',
      requiresAuth: true,
      allowedQueryKeys: [],
    },
    {
      id: 'pyq',
      method: 'GET',
      regex: templateToRegex('/api/v1/students/{roll}/pyq'),
      template: '/api/v1/students/:roll/pyq',
      requiresAuth: true,
      allowedQueryKeys: [],
    },
    {
      id: 'regulations',
      method: 'GET',
      regex: templateToRegex('/api/v1/students/{roll}/regulations'),
      template: '/api/v1/students/:roll/regulations',
      requiresAuth: true,
      allowedQueryKeys: [],
    },
    {
      id: 'assignments',
      method: 'GET',
      regex: templateToRegex('/api/v1/students/{roll}/assignments'),
      template: '/api/v1/students/:roll/assignments',
      requiresAuth: true,
      allowedQueryKeys: ['assessment_id'],
      validateQuery: validateAssessmentId,
    },
    {
      id: 'exams',
      method: 'GET',
      regex: templateToRegex('/api/v1/students/{roll}/exams'),
      template: '/api/v1/students/:roll/exams',
      requiresAuth: true,
      allowedQueryKeys: [],
    },
    {
      id: 'library',
      method: 'GET',
      regex: templateToRegex('/api/v1/students/{roll}/library'),
      template: '/api/v1/students/:roll/library',
      requiresAuth: true,
      allowedQueryKeys: [],
    },

    // Results, Remedial, Late Entries
    {
      id: 'results_mid',
      method: 'GET',
      regex: templateToRegex('/api/v1/students/{roll}/results/mid'),
      template: '/api/v1/students/:roll/results/mid',
      requiresAuth: true,
      allowedQueryKeys: ['assessment_id'],
      validateQuery: validateAssessmentId,
    },
    {
      id: 'results_assignments',
      method: 'GET',
      regex: templateToRegex('/api/v1/students/{roll}/results/assignments'),
      template: '/api/v1/students/:roll/results/assignments',
      requiresAuth: true,
      allowedQueryKeys: ['assessment_id'],
      validateQuery: validateAssessmentId,
    },
    {
      id: 'backlogs',
      method: 'GET',
      regex: templateToRegex('/api/v1/students/{roll}/results/backlogs'),
      template: '/api/v1/students/:roll/results/backlogs',
      requiresAuth: true,
      allowedQueryKeys: [],
    },
    {
      id: 'semester_results',
      method: 'GET',
      regex: templateToRegex(semPath),
      template: semPath.replace('{roll}', ':roll'),
      requiresAuth: true,
      allowedQueryKeys: [],
    },
    {
      id: 'remedial',
      method: 'GET',
      regex: templateToRegex('/api/v1/students/{roll}/remedial'),
      template: '/api/v1/students/:roll/remedial',
      requiresAuth: true,
      allowedQueryKeys: [],
    },
    {
      id: 'remedial_erp_link',
      method: 'GET',
      regex: templateToRegex('/api/v1/remedial/erp-link'),
      template: '/api/v1/remedial/erp-link',
      requiresAuth: true,
      allowedQueryKeys: [],
      noStore: true,
    },
    {
      id: 'late_entries',
      method: 'GET',
      regex: templateToRegex('/api/v1/students/{roll}/late-entries'),
      template: '/api/v1/students/:roll/late-entries',
      requiresAuth: true,
      allowedQueryKeys: [],
    },

    // Leave
    {
      id: 'leave_students_requests',
      method: 'GET',
      regex: templateToRegex('/api/v1/leave/students/{roll}/requests'),
      template: '/api/v1/leave/students/:roll/requests',
      requiresAuth: true,
      allowedQueryKeys: [],
    },
    {
      id: 'leave_types',
      method: 'GET',
      regex: templateToRegex('/api/v1/leave/types'),
      template: '/api/v1/leave/types',
      requiresAuth: true,
      allowedQueryKeys: [],
    },
    {
      id: 'leave_instructions',
      method: 'GET',
      regex: templateToRegex('/api/v1/leave/instructions'),
      template: '/api/v1/leave/instructions',
      requiresAuth: true,
      allowedQueryKeys: [],
    },
    {
      id: 'leave_requests_list',
      method: 'GET',
      regex: templateToRegex('/api/v1/leave/requests'),
      template: '/api/v1/leave/requests',
      requiresAuth: true,
      allowedQueryKeys: ['limit', 'offset'],
      validateQuery: validatePagination,
    },
    {
      id: 'leave_requests_create',
      method: 'POST',
      regex: templateToRegex('/api/v1/leave/requests'),
      template: '/api/v1/leave/requests',
      requiresAuth: true,
      allowedQueryKeys: [],
    },
    {
      id: 'leave_request_detail',
      method: 'GET',
      regex: templateToRegex('/api/v1/leave/requests/{id}'),
      template: '/api/v1/leave/requests/:id',
      requiresAuth: true,
      allowedQueryKeys: [],
    },

    // Fees & ERP SSO Links
    {
      id: 'fees',
      method: 'GET',
      regex: templateToRegex('/api/v1/students/{roll}/fees'),
      template: '/api/v1/students/:roll/fees',
      requiresAuth: true,
      allowedQueryKeys: [],
      noStore: true,
    },
    {
      id: 'fee_lock',
      method: 'GET',
      regex: templateToRegex('/api/v1/students/{roll}/fee-lock'),
      template: '/api/v1/students/:roll/fee-lock',
      requiresAuth: true,
      allowedQueryKeys: [],
      noStore: true,
    },
    {
      id: 'fee_link',
      method: 'GET',
      regex: templateToRegex('/api/v1/students/{roll}/fee-link'),
      template: '/api/v1/students/:roll/fee-link',
      requiresAuth: true,
      allowedQueryKeys: [],
      noStore: true,
    },
    {
      id: 'certificates_link',
      method: 'GET',
      regex: templateToRegex('/api/v1/students/{roll}/certificates-link'),
      template: '/api/v1/students/:roll/certificates-link',
      requiresAuth: true,
      allowedQueryKeys: [],
      noStore: true,
    },
    {
      id: 'forms_link',
      method: 'GET',
      regex: templateToRegex('/api/v1/students/{roll}/forms-link'),
      template: '/api/v1/students/:roll/forms-link',
      requiresAuth: true,
      allowedQueryKeys: [],
      noStore: true,
    },

    // Events, Circulars, Notifications
    {
      id: 'events',
      method: 'GET',
      regex: templateToRegex('/api/v1/events'),
      template: '/api/v1/events',
      requiresAuth: true,
      allowedQueryKeys: ['limit', 'offset'],
      validateQuery: validatePagination,
    },
    {
      id: 'event_detail',
      method: 'GET',
      regex: templateToRegex('/api/v1/events/{id}'),
      template: '/api/v1/events/:id',
      requiresAuth: true,
      allowedQueryKeys: [],
    },
    {
      id: 'event_attendance',
      method: 'GET',
      regex: templateToRegex('/api/v1/events/{id}/attendance'),
      template: '/api/v1/events/:id/attendance',
      requiresAuth: true,
      allowedQueryKeys: [],
    },
    {
      id: 'event_registration_status',
      method: 'GET',
      regex: templateToRegex('/api/v1/events/{id}/registration-status'),
      template: '/api/v1/events/:id/registration-status',
      requiresAuth: true,
      allowedQueryKeys: [],
    },
    {
      id: 'events_registered',
      method: 'GET',
      regex: templateToRegex('/api/v1/students/{roll}/events/registered'),
      template: '/api/v1/students/:roll/events/registered',
      requiresAuth: true,
      allowedQueryKeys: [],
    },
    {
      id: 'circulars',
      method: 'GET',
      regex: templateToRegex('/api/v1/circulars'),
      template: '/api/v1/circulars',
      requiresAuth: true,
      allowedQueryKeys: ['limit', 'offset'],
      validateQuery: validatePagination,
    },
    {
      id: 'circular_read',
      method: 'POST',
      regex: templateToRegex('/api/v1/circulars/{id}/read'),
      template: '/api/v1/circulars/:id/read',
      requiresAuth: true,
      allowedQueryKeys: [],
    },
    {
      id: 'notifications',
      method: 'GET',
      regex: templateToRegex('/api/v1/notifications'),
      template: '/api/v1/notifications',
      requiresAuth: true,
      allowedQueryKeys: ['limit', 'offset'],
      validateQuery: validatePagination,
    },

    // Grievances
    {
      id: 'grievances_options',
      method: 'GET',
      regex: templateToRegex('/api/v1/grievances/options'),
      template: '/api/v1/grievances/options',
      requiresAuth: true,
      allowedQueryKeys: [],
    },
    {
      id: 'grievances_list',
      method: 'GET',
      regex: templateToRegex('/api/v1/grievances'),
      template: '/api/v1/grievances',
      requiresAuth: true,
      allowedQueryKeys: ['limit', 'offset'],
      validateQuery: validatePagination,
    },
    {
      id: 'grievances_create',
      method: 'POST',
      regex: templateToRegex('/api/v1/grievances'),
      template: '/api/v1/grievances',
      requiresAuth: true,
      allowedQueryKeys: [],
    },
    {
      id: 'grievance_detail',
      method: 'GET',
      regex: templateToRegex('/api/v1/grievances/{id}'),
      template: '/api/v1/grievances/:id',
      requiresAuth: true,
      allowedQueryKeys: [],
    },
    {
      id: 'grievance_messages_create',
      method: 'POST',
      regex: templateToRegex('/api/v1/grievances/{id}/messages'),
      template: '/api/v1/grievances/:id/messages',
      requiresAuth: true,
      allowedQueryKeys: [],
    },
    {
      id: 'grievance_rating_create',
      method: 'POST',
      regex: templateToRegex('/api/v1/grievances/{id}/rating'),
      template: '/api/v1/grievances/:id/rating',
      requiresAuth: true,
      allowedQueryKeys: [],
    },

    // Hostel (flag-gated upstream)
    {
      id: 'hostel_info',
      method: 'GET',
      regex: templateToRegex('/api/v1/students/{roll}/hostel'),
      template: '/api/v1/students/:roll/hostel',
      requiresAuth: true,
      allowedQueryKeys: [],
    },
    {
      id: 'hostel_attendance',
      method: 'GET',
      regex: templateToRegex('/api/v1/students/{roll}/hostel/attendance'),
      template: '/api/v1/students/:roll/hostel/attendance',
      requiresAuth: true,
      allowedQueryKeys: ['from', 'to'],
    },
    {
      id: 'hostel_menu',
      method: 'GET',
      regex: templateToRegex('/api/v1/students/{roll}/hostel/menu'),
      template: '/api/v1/students/:roll/hostel/menu',
      requiresAuth: true,
      allowedQueryKeys: [],
    },
    {
      id: 'hostel_pass_types',
      method: 'GET',
      regex: templateToRegex('/api/v1/students/{roll}/hostel/pass-types'),
      template: '/api/v1/students/:roll/hostel/pass-types',
      requiresAuth: true,
      allowedQueryKeys: [],
    },
    {
      id: 'hostel_passes_list',
      method: 'GET',
      regex: templateToRegex('/api/v1/students/{roll}/hostel/passes'),
      template: '/api/v1/students/:roll/hostel/passes',
      requiresAuth: true,
      allowedQueryKeys: [],
    },
    {
      id: 'hostel_passes_create',
      method: 'POST',
      regex: templateToRegex('/api/v1/students/{roll}/hostel/passes'),
      template: '/api/v1/students/:roll/hostel/passes',
      requiresAuth: true,
      allowedQueryKeys: [],
    },
    {
      id: 'hostel_pass_cancel',
      method: 'POST',
      regex: templateToRegex('/api/v1/students/{roll}/hostel/passes/{id}/cancel'),
      template: '/api/v1/students/:roll/hostel/passes/:id/cancel',
      requiresAuth: true,
      allowedQueryKeys: [],
    },
    {
      id: 'hostel_pass_otp_resend',
      method: 'POST',
      regex: templateToRegex('/api/v1/students/{roll}/hostel/passes/{id}/otp/resend'),
      template: '/api/v1/students/:roll/hostel/passes/:id/otp/resend',
      requiresAuth: true,
      allowedQueryKeys: [],
    },
    {
      id: 'hostel_pass_otp_verify',
      method: 'POST',
      regex: templateToRegex('/api/v1/students/{roll}/hostel/passes/{id}/otp/verify'),
      template: '/api/v1/students/:roll/hostel/passes/:id/otp/verify',
      requiresAuth: true,
      allowedQueryKeys: [],
    },
  ];
}

export function matchProxyRoute(
  routes: CompiledRoute[],
  method: string,
  upstreamPath: string,
  searchParams: URLSearchParams
): { route?: CompiledRoute; error?: string; status?: number } {
  if (hasPathTraversal(upstreamPath)) {
    return { error: 'Path traversal or encoded slash is not allowed.', status: 400 };
  }

  for (const route of routes) {
    if (route.method !== method.toUpperCase()) continue;
    const match = route.regex.exec(upstreamPath);
    if (!match) continue;

    if (route.template.includes(':roll') && match[1] && !isValidRollNumber(match[1])) {
      return { error: 'Invalid roll number format.', status: 400 };
    }

    for (const key of searchParams.keys()) {
      if (!route.allowedQueryKeys.includes(key)) {
        return { error: `Unexpected query parameter: ${key}`, status: 400 };
      }
    }

    if (route.validateQuery) {
      const check = route.validateQuery(searchParams);
      if (!check.ok) {
        return { error: check.reason || 'Invalid query parameters.', status: 400 };
      }
    }

    return { route };
  }

  return { error: 'Endpoint is not in the proxy allow-list.', status: 403 };
}

/**
 * Allowed upstream file path patterns for `/api/files/*` streaming pass-through.
 * Excludes unconfirmed fragments (/photo, /pdf, /acknowledgement, /viewer/session, /attachments/, /payment/link).
 */
const ALLOWED_FILE_PATH_REGEXES: Array<{
  regex: RegExp;
  allowedQueryKeys: string[];
  pdfOnly?: boolean;
  idPattern?: RegExp;
}> = [
  { regex: /^\/erp-notice-files\/[A-Za-z0-9._-]+\.pdf$/i, allowedQueryKeys: [], pdfOnly: true },
  { regex: /^\/event-portal\/uploads\/banners\/[A-Za-z0-9._-]+\.(png|jpe?g|webp|gif)$/i, allowedQueryKeys: [] },
  {
    regex: /^\/api\/v1\/course-files\/file$/i,
    allowedQueryKeys: ['id'],
    pdfOnly: true,
    idPattern: /^[A-Za-z0-9_-]{1,128}$/,
  },
  {
    regex: /^\/api\/v1\/students\/[A-Za-z0-9]{6,15}\/course-files\/file$/i,
    allowedQueryKeys: ['id'],
    pdfOnly: true,
    idPattern: /^[A-Za-z0-9_-]{1,128}$/,
  },
  {
    regex: /^\/api\/v1\/regulations\/file$/i,
    allowedQueryKeys: ['id'],
    pdfOnly: true,
    // Confirmed HAR format: e.g. "R25/BTech.pdf" (relative PDF path, no traversal or leading slash)
    idPattern: /^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9._-]+)*\.pdf$/i,
  },
  {
    regex: /^\/api\/v1\/students\/[A-Za-z0-9]{6,15}\/regulations\/file$/i,
    allowedQueryKeys: ['id'],
    pdfOnly: true,
    idPattern: /^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9._-]+)*\.pdf$/i,
  },
  { regex: /^\/api\/v1\/remedial\/files\/[A-Za-z0-9._-]+$/i, allowedQueryKeys: [], pdfOnly: true },
  { regex: /^\/api\/v1\/remedial\/papers\/[A-Za-z0-9._-]+$/i, allowedQueryKeys: [], pdfOnly: true },
  { regex: /^\/api\/v1\/students\/[A-Za-z0-9]{6,15}\/course-files\/[A-Za-z0-9._-]+(\/download)?$/i, allowedQueryKeys: [], pdfOnly: true },
  { regex: /^\/api\/v1\/students\/[A-Za-z0-9]{6,15}\/pyq\/[A-Za-z0-9._-]+(\/download)?$/i, allowedQueryKeys: [], pdfOnly: true },
];

export function validateUpstreamFilePath(
  rawPath: string,
  searchParams: URLSearchParams
): { ok: boolean; pathWithQuery?: string; pdfOnly?: boolean; error?: string } {
  if (!rawPath || hasPathTraversal(rawPath)) {
    return { ok: false, error: 'Invalid or unsafe file path.' };
  }

  const normalized = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
  if (normalized.includes('#')) {
    return { ok: false, error: 'Fragments are not permitted in file paths.' };
  }

  for (const rule of ALLOWED_FILE_PATH_REGEXES) {
    if (!rule.regex.test(normalized)) continue;
    for (const key of searchParams.keys()) {
      if (!rule.allowedQueryKeys.includes(key)) {
        return { ok: false, error: `Unexpected query parameter: ${key}` };
      }
    }
    if (rule.allowedQueryKeys.includes('id')) {
      const id = (searchParams.get('id') || '').trim();
      const pattern = rule.idPattern ?? /^[A-Za-z0-9_-]{1,128}$/;
      if (
        !id ||
        id.length > 160 ||
        id.includes('..') ||
        id.includes('\\') ||
        id.includes('\0') ||
        !pattern.test(id)
      ) {
        return { ok: false, error: 'Invalid or missing file id.' };
      }
    }
    const qs = searchParams.toString();
    return {
      ok: true,
      pathWithQuery: qs ? `${normalized}?${qs}` : normalized,
      pdfOnly: rule.pdfOnly,
    };
  }

  return { ok: false, error: 'File path is not permitted by allow-list.' };
}

export function sanitizeRouteForLog(rawPath: string): string {
  return rawPath
    .replace(/\/students\/[A-Za-z0-9]{6,15}/gi, '/students/:roll')
    .replace(/\/leave\/students\/[A-Za-z0-9]{6,15}/gi, '/leave/students/:roll');
}
