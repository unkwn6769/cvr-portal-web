import type { PortalRepository } from '../api/repository';
import {
  buildDemoDailyAttendance,
  buildDemoFeatureFlags,
  DEMO_MID_RESULTS,
  DEMO_SAMPLE_ID_CARD_HTML,
  DEMO_TIMETABLE,
  DEMO_WARDS,
} from './fixtures';

const delay = <T,>(val: T, ms = 100): Promise<T> =>
  new Promise((resolve) => setTimeout(() => resolve(val), ms));

export const demoRepository: PortalRepository = {
  getOtpChannels: () =>
    delay({
      student: [{ id: 'whatsapp', label: 'WhatsApp' }],
      parent: [{ id: 'sms', label: 'SMS' }],
    }),
  requestOtp: () =>
    delay({
      message: 'Demo mode only — no OTP was sent.',
      expires_in: 300,
      resend_after: 120,
    }),
  verifyOtp: (body) =>
    delay({
      authenticated: true,
      account_type: body.account_type,
      wards: body.account_type === 'parent' ? DEMO_WARDS : [DEMO_WARDS[0]],
      expires_at: new Date(Date.now() + 8 * 3600 * 1000).toISOString(),
    }),
  getSession: () =>
    delay({
      authenticated: true,
      account_type: 'student',
      wards: [DEMO_WARDS[0]],
      expires_at: null,
    }),
  logout: async () => {},

  getAppVersion: () =>
    delay({ min_version: '1.0.8', latest_version: '1.0.11', update_url: '' }),
  getFeatures: () => delay(buildDemoFeatureFlags()),
  getMyStudents: () => delay(DEMO_WARDS),

  getProfile: (roll) => {
    const ward = DEMO_WARDS.find((w) => w.roll_number === roll) || DEMO_WARDS[0];
    return delay({
      roll_number: ward.roll_number,
      student_name: ward.student_name,
      dob: '14-08-2005',
      blood_group: 'O+',
      father_name: 'Rajesh Kumar',
      mother_name: 'Sunita Kumar',
      student_mobile: '+91 90000 00000',
      parent_mobile: '+91 90000 00001',
      email: 'demo.student@example.invalid',
      branch_name: ward.branch_name,
      department_name: ward.department_name,
      section: ward.section,
      year: ward.year,
      sem_no: ward.sem_no,
      academic_year: '2026-27',
      regulation: 'R22',
      address: 'Sample Address, Ibrahimpatnam, Hyderabad',
      bus_assignment: {
        route_number: 'R-14',
        route_name: 'Dilsukhnagar – Vastunagar',
        stop_name: 'LB Nagar',
        bus_number: 'TS00-0000',
      },
    });
  },
  getMentor: () =>
    delay({
      name: 'Dr. A. Kumar',
      designation: 'Associate Professor, CSE',
      department: 'Computer Science and Engineering',
      phone: '+91 90000 00099',
      email: 'mentor.demo@example.invalid',
      cabin: 'CB-214',
    }),
  getMentorMeetings: () =>
    delay([
      { id: 1, date: '2026-12-10', topic: 'Mid-1 performance review', remarks: 'Consistent attendance and strong lab scores.', status: 'Completed' },
      { id: 2, date: '2026-11-12', topic: 'Semester planning', remarks: 'Confirmed AI/ML elective track.', status: 'Completed' },
    ]),
  getChat: () =>
    delay({
      enabled: true,
      note: 'Demo preview of mentor & support chat status.',
    }),
  getHallTicketStatus: () =>
    delay({
      available: true,
      exams: [{ id: 'ht-1', title: 'Sample Examination', status: 'Ready — tap to view' }],
    }),
  getHallTicket: () =>
    delay({
      exams: [{ id: 'ht-1', title: 'Sample Examination', status: 'Ready — tap to view' }],
    }),
  getIdCard: () => delay({ html: DEMO_SAMPLE_ID_CARD_HTML }),

  getAttendanceOverview: () =>
    delay({
      overall_percentage: 92.4,
      present: 136,
      absent: 8,
      total: 148,
    }),
  getAttendanceSemester: () =>
    delay({
      overall_attended: 136,
      overall_total: 148,
      overall_percentage: 92.4,
      as_of: new Date().toISOString(),
      subjects: [
        { course_code: '25CS281', course_name: 'Algorithms and Operating Systems Lab', attended: 18, total: 18, percentage: 100, type: 'Practical' },
        { course_code: '25DT251', course_name: 'Algorithms Design and Analysis', attended: 22, total: 24, percentage: 91.7, type: 'Theory' },
        { course_code: '25DT252', course_name: 'Introduction to Data Science', attended: 20, total: 22, percentage: 90.9, type: 'Theory' },
        { course_code: '25EE254', course_name: 'Basic Electrical and Electronics Engineering', attended: 19, total: 22, percentage: 86.4, type: 'Theory' },
        { course_code: '25HS251', course_name: 'Innovation and Entrepreneurship', attended: 14, total: 14, percentage: 100, type: 'Theory' },
        { course_code: '25IT251', course_name: 'Discrete Mathematics', attended: 21, total: 23, percentage: 91.3, type: 'Theory' },
        { course_code: '25IT253', course_name: 'Operating Systems', attended: 22, total: 25, percentage: 88.0, type: 'Theory' },
      ],
    }),
  getAttendanceDaily: (_roll, from, to) =>
    delay({ from, to, days: buildDemoDailyAttendance(from, to) }),
  getAttendanceCourse: (_roll, code) =>
    delay({ course_code: code, present: 21, absent: 2, total: 23 }),

  getTimetable: () => delay({ slots: DEMO_TIMETABLE }),
  getAcademicCalendar: () =>
    delay({
      semester: '2026-27 Odd Semester',
      events: [
        { date: '2026-08-10', title: 'Commencement of Classwork' },
        { date: '2026-10-12', title: 'Mid I Examinations' },
        { date: '2026-12-18', title: 'Mid II Examinations' },
        { date: '2027-01-05', title: 'Semester End Examinations' },
      ],
    }),
  getCourseFiles: () =>
    delay([
      { regulation: 'R22', course_code: 'CS501', course_name: 'Data Structures', file_id: 'cf-1', title: 'Unit 2 — Trees & Graphs Notes', size: 2457600 },
      { regulation: 'R22', course_code: 'CS502', course_name: 'Operating Systems', file_id: 'cf-2', title: 'CPU Scheduling & Deadlocks', size: 1843200 },
      { regulation: 'R22', course_code: 'CS503', course_name: 'Database Mgmt', file_id: 'cf-3', title: 'Normalization & B+ Trees', size: 1320960 },
    ]),
  getPyq: () =>
    delay([
      { subject_id: 'pyq-1', course_code: 'CS501', course_name: 'Data Structures', page_count: 28, merged_version: 'v3', updated_at: '2026-11-20T10:00:00Z', current: true, paper_count: 6, latest_session: 'May 2026' },
      { subject_id: 'pyq-2', course_code: 'CS502', course_name: 'Operating Systems', page_count: 22, merged_version: 'v2', updated_at: '2026-10-28T14:15:00Z', current: true, paper_count: 5, latest_session: 'Dec 2025' },
    ]),
  getRegulations: () =>
    delay([
      { id: 'R22', title: 'R22 Academic Regulations (B.Tech)', effective_from: '2022-23', description: 'Autonomous credit-based regulation with 65% condonation threshold and 75% regular requirement.' },
    ]),
  getAssignments: () =>
    delay({
      assignments: [
        { id: 'as-1', category: 'Assignment 2', title: 'Web Technologies', subtitle: 'Assignment 2 · 22IT301', faculty: 'Dr. A. Kumar', due_label: 'Due tomorrow', status: 'open', description: 'Build a responsive REST-backed CRUD page and submit source PDF.' },
      ],
    }),
  getExams: () =>
    delay({
      today: '2026-11-07',
      exams: [
        { date: '2026-11-08', day_label: 'Sun', countdown: 'TOMORROW', time: '10:00 AM - 1:00 PM', course_name: 'Computer Networks', course_code: 'CS502', exam_type: 'Regular', highlight: true, completed: false },
        { date: '2026-11-10', day_label: 'Tue', countdown: 'IN 3 DAYS', time: '10:00 AM - 1:00 PM', course_name: 'Software Engineering', course_code: 'CS503', exam_type: 'Regular', completed: false },
        { date: '2026-11-12', day_label: 'Thu', countdown: 'IN 5 DAYS', time: '10:00 AM - 1:00 PM', course_name: 'Data Communications', course_code: 'CS404', exam_type: 'Supply', completed: false },
        { date: '2026-11-04', day_label: 'Wed', countdown: '', time: '10:00 AM - 1:00 PM', course_name: 'Design and Analysis of Algorithms', course_code: 'CS501', exam_type: 'Regular', completed: true },
      ],
    }),
  getLibrary: () =>
    delay({
      pending_count: 2,
      books: [
        { title: 'Introduction to Algorithms', author: 'Cormen, Leiserson, Rivest, Stein', accession_no: 'DEMO-10231', issued_on: '2026-10-26', due_date: '2027-01-12', status: 'Checked Out' },
        { title: 'Computer Networks', author: 'Andrew S. Tanenbaum', accession_no: 'DEMO-20417', issued_on: '2026-11-02', due_date: '2027-01-18', status: 'Checked Out' },
      ],
      as_of: '2026-12-31',
      last_updated_at: '2026-12-31T15:30:00Z',
    }),

  getResultsMid: () => delay(DEMO_MID_RESULTS),
  getResultsAssignments: () => delay({ items: [] }),
  getBacklogs: () =>
    delay({
      pending_count: 2,
      total_attempts: 3,
      courses: [
        { code: 'CS404', name: 'Data Communications', semester: 'II Year - II Sem', attempts: 1, status: 'Pending' },
        { code: 'MA301', name: 'Probability & Statistics', semester: 'II Year - I Sem', attempts: 2, status: 'Pending' },
      ],
    }),
  getRemedial: () => delay({ batches: [] }),
  getRemedialErpLink: () => delay({ url: 'https://communicator.cvr.ac.in/', expires_in: 120 }),
  getLateEntries: () =>
    delay({
      today: new Date().toISOString().slice(0, 10),
      total: 3,
      this_month: 1,
      current_semester: '2026-27 Sem 1',
      current_semester_count: 2,
      months: [{ month: '2026-12', count: 1 }],
      entries: [{ date: '2026-12-14', time: '09:12', reason: 'Traffic delay' }],
      semesters: [{ semester: '2026-27 Sem 1', window: 'Aug 2026 – Jan 2027', count: 2 }],
    }),
  getSemesterResults: () =>
    delay({
      cgpa: 8.72,
      semesters: [
        {
          sem_no: 5,
          label: 'B.Tech 3rd Year - 1st Semester',
          sgpa: 8.85,
          cgpa: 8.72,
          withheld: false,
          courses: [
            { code: 'CS501', name: 'Data Structures', internal_marks: 24, external_marks: 56, total: 80, grade: 'A+', grade_points: 9, credits: 3, exam_type: 'Regular', reattempted: false },
            { code: 'CS502', name: 'Operating Systems', internal_marks: 26, external_marks: 60, total: 86, grade: 'A+', grade_points: 9, credits: 3, exam_type: 'Regular', reattempted: false },
            { code: 'CS503', name: 'Database Mgmt', internal_marks: 22, external_marks: 52, total: 74, grade: 'A', grade_points: 8, credits: 3, exam_type: 'Regular', reattempted: false },
            { code: 'CS504', name: 'Computer Networks', internal_marks: 25, external_marks: 58, total: 83, grade: 'A+', grade_points: 9, credits: 3, exam_type: 'Regular', reattempted: false },
            { code: 'CS506', name: 'AI & ML', internal_marks: 27, external_marks: 64, total: 91, grade: 'O', grade_points: 10, credits: 3, exam_type: 'Regular', reattempted: false },
          ],
        },
        {
          sem_no: 4,
          label: 'B.Tech 2nd Year - 2nd Semester',
          sgpa: 8.59,
          cgpa: 8.65,
          withheld: false,
          courses: [
            { code: 'CS401', name: 'Discrete Mathematics', internal_marks: 25, external_marks: 55, total: 80, grade: 'A+', grade_points: 9, credits: 3, exam_type: 'Regular', reattempted: false },
            { code: 'CS402', name: 'Computer Organization', internal_marks: 24, external_marks: 50, total: 74, grade: 'A', grade_points: 8, credits: 3, exam_type: 'Regular', reattempted: false },
          ],
        },
      ],
    }),

  getLeaveRequests: () =>
    delay([
      { id: 'lv-1', from_date: '2026-12-22', to_date: '2026-12-22', type: 'Medical', reason: 'Clinic follow-up', status: 'Approved', applied_on: '2026-12-21' },
    ]),
  getLeaveTypes: () => delay(['Medical', 'Personal', 'On-Duty']),
  getLeaveInstructions: () =>
    delay({ text: 'Submit leave requests at least 24 hours in advance where possible. Attach medical proof for multi-day absence.' }),
  createLeaveRequest: () => delay({ ok: true, id: 'lv-demo' }),

  getFees: () =>
    delay({
      status: 'Due',
      outstanding_amount: 24500,
      due_date: '2027-01-25',
      breakdown: [
        { head: 'Tuition Fee Balance', amount: 115000, paid: 93000, pending: 22000, due_date: '2027-01-25' },
        { head: 'Examination & Library Fee', amount: 4500, paid: 2000, pending: 2500, due_date: '2027-01-25' },
      ],
      payment_url: null,
    }),
  getFeeLock: () => delay({ locked: false, pending_amount: 24500 }),
  getFeeLink: () => delay({ url: 'https://communicator.cvr.ac.in/', expires_in: 120 }),
  getCertificatesLink: () => delay({ url: 'https://communicator.cvr.ac.in/', expires_in: 120 }),
  getFormsLink: () => delay({ url: 'https://communicator.cvr.ac.in/', expires_in: 120 }),

  getEvents: () =>
    delay([
      {
        id: 'ev-101',
        title: 'CVR Winter Hackathon 2027',
        description: '24-hour student build sprint at Main Auditorium.',
        department: 'CSE',
        mode: 'Offline',
        venue: 'Main Auditorium',
        start_date: '2027-01-18T09:00:00Z',
        end_date: '2027-01-19T09:00:00Z',
        registration_start: '2026-12-20T09:00:00Z',
        registration_end: '2027-01-15T18:00:00Z',
        banner_url: null,
      },
      {
        id: 'ev-102',
        title: 'CVR Winter Hackathon 2027',
        description: 'Duplicate entry demonstrating anomaly badge handling.',
        department: 'CSE',
        mode: 'Offline',
        venue: 'Seminar Hall A',
        start_date: '2027-01-18T09:00:00Z',
        end_date: '2027-01-18T18:00:00Z',
        registration_start: '2026-12-20T09:00:00Z',
        registration_end: '2027-01-15T18:00:00Z',
        banner_url: null,
      },
      {
        id: 'ev-103',
        title: 'Cloud Systems Workshop',
        description: 'Containers and stateless services lab.',
        department: 'IT',
        mode: 'Hybrid',
        venue: 'CM-Lab 3',
        start_date: '2027-01-24T10:00:00Z',
        end_date: '2027-01-24T16:00:00Z',
        registration_start: '2027-01-20T09:00:00Z',
        registration_end: '2027-01-10T18:00:00Z',
        banner_url: null,
      },
    ]),
  getEventDetail: (id) => delay({ id, title: 'Event Detail' }),
  getRegisteredEvents: () => delay(['ev-101']),
  getCirculars: () =>
    delay([
      {
        id: 'cir-1',
        notice_number: 'CVR/ACAD/2027/001',
        title: 'Mid-II Examination Schedule & Hall Instructions',
        category: 'Examinations',
        notice_type: 'Academic',
        priority: 'high',
        issued_by: 'Controller of Examinations',
        published_at: '2026-12-30T11:00:00Z',
        source: 'ERP Notice Board',
        attachment_url: null,
      },
      {
        id: 'cir-2',
        notice_number: 'CVR/LIB/2026/088',
        title: 'Extended Library Hours During Examinations',
        category: 'Library',
        notice_type: 'Circular',
        priority: 'normal',
        issued_by: 'Central Library',
        published_at: '2026-12-27T09:30:00Z',
        source: 'ERP Notice Board',
        attachment_url: null,
      },
    ]),
  markCircularRead: () => delay({ ok: true }),
  getNotifications: () =>
    delay([
      { id: 'n-1', title: 'Absence Alert — CS502', message: 'Marked absent for Operating Systems (P2).', type: 'absence', created_at: '2027-01-01T05:30:00Z', date: '2027-01-01', read: false },
      { id: 'n-2', title: 'Assignment 2 Due Tomorrow', message: 'Web Technologies (22IT301) closes tomorrow.', type: 'assignment', created_at: '2027-01-01T04:00:00Z', date: '2027-01-01', read: false },
      { id: 'n-3', title: 'Mid-1 Results Published', message: '5 subjects published for B.Tech 3rd Year - 1st Sem.', type: 'results', created_at: '2026-12-31T12:00:00Z', date: '2026-12-31', read: false },
      { id: 'n-4', title: 'Circular Posted', message: 'Mid-II Examination Schedule & Hall Instructions.', type: 'circular', created_at: '2026-12-30T11:05:00Z', date: '2026-12-30', read: false },
      { id: 'n-5', title: 'Fee Reminder', message: 'Outstanding fee balance ₹24,500 due 25 Jan 2027.', type: 'fees', created_at: '2026-12-29T09:00:00Z', date: '2026-12-29', read: false },
      { id: 'n-6', title: 'Library Book Reminder', message: '2 books currently checked out.', type: 'library', created_at: '2026-12-28T08:00:00Z', date: '2026-12-28', read: false },
      { id: 'n-7', title: 'Event Registration Confirmed', message: 'CVR Winter Hackathon 2027.', type: 'event', created_at: '2026-12-27T14:00:00Z', date: '2026-12-27', read: false },
    ]),

  getGrievanceOptions: () => delay({ categories: ['Academics', 'Hostel', 'Transport', 'Library', 'Other'] }),
  getGrievances: () =>
    delay([
      { id: 'gr-1', subject: 'Lab PC projector flicker in CM-Lab 2', category: 'Academics', status: 'Open', created_at: '2026-12-20' },
    ]),
  createGrievance: () => delay({ ok: true, id: 'gr-demo' }),
  getGrievanceDetail: (id) => delay({ id, subject: 'Lab PC projector flicker in CM-Lab 2', messages: [] }),
  sendGrievanceMessage: () => delay({ ok: true }),
  rateGrievance: () => delay({ ok: true }),

  getHostelInfo: () =>
    delay({ block: 'Block B', room: 'B-204', warden: 'Mr. S. Reddy (Demo)' }),
  getHostelAttendance: () => delay({ present: 40, absent: 1 }),
  getHostelMenu: () =>
    delay({
      today: { breakfast: 'Idli & Sambar', lunch: 'Dal, Rice, Curry & Curd', dinner: 'Chapati & Veg Kurma' },
    }),
  getHostelPassTypes: () => delay(['Outing', 'Home Visit']),
  getHostelPasses: () =>
    delay([{ id: 'hp-1', type: 'Outing', out_date: '2027-01-03', status: 'Approved' }]),
  createHostelPass: () => delay({ ok: true, id: 'hp-demo' }),
};
