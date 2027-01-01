import { DISABLED_FEATURE_FLAGS, ENABLED_FEATURE_FLAGS } from '../../../shared/endpoints';
import type {
  AttendanceDay,
  FeatureFlags,
  TimetableSlot,
  Ward,
} from '../../../shared/schemas';

export const DEMO_WARDS: Ward[] = [
  {
    student_name: 'Aditya Kumar',
    roll_number: '23CS123',
    branch_name: 'CSE',
    department_name: 'Computer Science and Engineering',
    section: 'A',
    year: 'III Year',
    sem_no: 1,
  },
  {
    student_name: 'Ananya Kumar',
    roll_number: '24EC204',
    branch_name: 'ECE',
    department_name: 'Electronics and Communication Engineering',
    section: 'B',
    year: 'II Year',
    sem_no: 1,
  },
];

export function buildDemoFeatureFlags(): FeatureFlags {
  const flags: FeatureFlags = {};
  for (const key of ENABLED_FEATURE_FLAGS) flags[key] = true;
  for (const key of DISABLED_FEATURE_FLAGS) flags[key] = false;
  return flags;
}

export const DEMO_TIMETABLE: TimetableSlot[] = [
  { day: 'Monday', period: 'P1', course_code: 'CS501', course_name: 'Data Structures', type: 'Theory', faculty: 'Dr. R. Sharma', room_label: 'CB-301', note: null, batch_name: null },
  { day: 'Monday', period: 'P2', course_code: '25EE254', course_name: 'Basic Electrical and Electronics Engineering', type: 'Theory', faculty: 'Mr Manoj Samal', room_label: 'CB-301', note: null, batch_name: null },
  { day: 'Monday', period: 'P3', course_code: '25DT251', course_name: 'Algorithms Design and Analysis', type: 'Theory', faculty: 'Dr Janbhasha Shaik', room_label: 'CB-301', note: null, batch_name: null },
  { day: 'Monday', period: 'P4', course_code: '25IT253', course_name: 'Operating Systems', type: 'Theory', faculty: 'Mr Ranadheer Kumar K S', room_label: 'CB-301', note: null, batch_name: null },
  { day: 'Monday', period: 'P5', course_code: '', course_name: 'Lunch Break', type: 'Break', faculty: '', room_label: null, note: '13:10–13:55', batch_name: null },
  { day: 'Monday', period: 'P6', course_code: '25IT251', course_name: 'Discrete Mathematics', type: 'Theory', faculty: 'Dr. Bhagath Kumar Soma', room_label: 'CB-301', note: null, batch_name: null },
  { day: 'Monday', period: 'P7', course_code: '25IT253', course_name: 'Operating Systems', type: 'Theory', faculty: 'Mr Ranadheer Kumar K S', room_label: 'CB-301', note: null, batch_name: null },

  { day: 'Tuesday', period: 'P1', course_code: '25DT281', course_name: 'Data Science Lab', type: 'Practical', faculty: 'Ms. Swathi Velugoti', room_label: 'CM-Lab 2', note: null, batch_name: 'B1' },
  { day: 'Tuesday', period: 'P2', course_code: '25DT281', course_name: 'Data Science Lab', type: 'Practical', faculty: 'Ms. Swathi Velugoti', room_label: 'CM-Lab 2', note: null, batch_name: 'B1' },
  { day: 'Tuesday', period: 'P3', course_code: '25IT251', course_name: 'Discrete Mathematics', type: 'Theory', faculty: 'Dr. Bhagath Kumar Soma', room_label: 'CB-301', note: null, batch_name: null },
  { day: 'Tuesday', period: 'P4', course_code: '25DT252', course_name: 'Introduction to Data Science', type: 'Theory', faculty: 'Ms. Swathi Velugoti', room_label: 'CB-301', note: null, batch_name: null },
  { day: 'Tuesday', period: 'P5', course_code: '', course_name: 'Lunch Break', type: 'Break', faculty: '', room_label: null, note: '13:10–13:55', batch_name: null },
  { day: 'Tuesday', period: 'P6', course_code: '25DT251', course_name: 'Algorithms Design and Analysis', type: 'Theory', faculty: 'Dr Janbhasha Shaik', room_label: 'CB-301', note: null, batch_name: null },
  { day: 'Tuesday', period: 'P7', course_code: '25IT253', course_name: 'Operating Systems', type: 'Theory', faculty: 'Mr Ranadheer Kumar K S', room_label: 'CB-301', note: null, batch_name: null },

  { day: 'Wednesday', period: 'P1', course_code: '25DT281', course_name: 'Data Science Lab', type: 'Practical', faculty: 'Ms. Swathi Velugoti', room_label: 'CM-Lab 2', note: null, batch_name: 'B1' },
  { day: 'Wednesday', period: 'P2', course_code: '25DT281', course_name: 'Data Science Lab', type: 'Practical', faculty: 'Ms. Swathi Velugoti', room_label: 'CM-Lab 2', note: null, batch_name: 'B1' },
  { day: 'Wednesday', period: 'P3', course_code: '25IT251', course_name: 'Discrete Mathematics', type: 'Theory', faculty: 'Dr. Bhagath Kumar Soma', room_label: 'CB-301', note: null, batch_name: null },
  { day: 'Wednesday', period: 'P4', course_code: '25DT252', course_name: 'Introduction to Data Science', type: 'Theory', faculty: 'Ms. Swathi Velugoti', room_label: 'CB-301', note: null, batch_name: null },
  { day: 'Wednesday', period: 'P5', course_code: '', course_name: 'Lunch Break', type: 'Break', faculty: '', room_label: null, note: '13:10–13:55', batch_name: null },
  { day: 'Wednesday', period: 'P6', course_code: '25DT251', course_name: 'Algorithms Design and Analysis', type: 'Theory', faculty: 'Dr Janbhasha Shaik', room_label: 'CB-301', note: null, batch_name: null },
  { day: 'Wednesday', period: 'P7', course_code: '25IT253', course_name: 'Operating Systems', type: 'Theory', faculty: 'Mr Ranadheer Kumar K S', room_label: 'CB-301', note: null, batch_name: null },

  { day: 'Thursday', period: 'P1', course_code: 'CS503', course_name: 'Database Mgmt', type: 'Theory', faculty: 'Dr. S. Kavitha', room_label: 'CB-301', note: null, batch_name: null },
  { day: 'Thursday', period: 'P2', course_code: 'CS504', course_name: 'Computer Networks', type: 'Theory', faculty: 'Prof. P. Ramesh', room_label: 'CB-301', note: null, batch_name: null },
  { day: 'Thursday', period: 'P3', course_code: 'CS505', course_name: 'Software Engineering', type: 'Theory', faculty: 'Dr. M. Anita', room_label: 'CB-301', note: null, batch_name: null },
  { day: 'Thursday', period: 'P4', course_code: 'CS506', course_name: 'AI & ML', type: 'Theory', faculty: 'Prof. K. Srinivas', room_label: 'CB-301', note: null, batch_name: null },
  { day: 'Thursday', period: 'P5', course_code: '', course_name: 'Lunch Break', type: 'Break', faculty: '', room_label: null, note: '13:10–13:55', batch_name: null },
  { day: 'Thursday', period: 'P6', course_code: 'CS581', course_name: 'DBMS & SQL Lab', type: 'Practical', faculty: 'Dr. S. Kavitha', room_label: 'CM-Lab 4', note: null, batch_name: 'ALL' },
  { day: 'Thursday', period: 'P7', course_code: 'CS581', course_name: 'DBMS & SQL Lab', type: 'Practical', faculty: 'Dr. S. Kavitha', room_label: 'CM-Lab 4', note: null, batch_name: 'ALL' },

  { day: 'Friday', period: 'P1', course_code: 'CS501', course_name: 'Data Structures', type: 'Theory', faculty: 'Dr. R. Sharma', room_label: 'CB-301', note: null, batch_name: null },
  { day: 'Friday', period: 'P2', course_code: 'CS502', course_name: 'Operating Systems', type: 'Theory', faculty: 'Mr Ranadheer Kumar K S', room_label: 'CB-301', note: null, batch_name: null },
  { day: 'Friday', period: 'P3', course_code: 'CS504', course_name: 'Computer Networks', type: 'Theory', faculty: 'Prof. P. Ramesh', room_label: 'CB-301', note: null, batch_name: null },
  { day: 'Friday', period: 'P4', course_code: 'CS506', course_name: 'AI & ML', type: 'Theory', faculty: 'Prof. K. Srinivas', room_label: 'CB-301', note: null, batch_name: null },
  { day: 'Friday', period: 'P5', course_code: '', course_name: 'Lunch Break', type: 'Break', faculty: '', room_label: null, note: '13:10–13:55', batch_name: null },
  { day: 'Friday', period: 'P6', course_code: 'CS505', course_name: 'Software Engineering', type: 'Theory', faculty: 'Dr. M. Anita', room_label: 'CB-301', note: null, batch_name: null },
  { day: 'Friday', period: 'P7', course_code: 'CS599', course_name: 'Mentoring / CDC', type: 'Other', faculty: 'Dr. A. Kumar', room_label: 'CB-301', note: null, batch_name: null },

  { day: 'Saturday', period: 'P1', course_code: 'CS503', course_name: 'Database Mgmt', type: 'Theory', faculty: 'Dr. S. Kavitha', room_label: 'CB-301', note: null, batch_name: null },
  { day: 'Saturday', period: 'P2', course_code: 'CS501', course_name: 'Data Structures', type: 'Theory', faculty: 'Dr. R. Sharma', room_label: 'CB-301', note: null, batch_name: null },
  { day: 'Saturday', period: 'P3', course_code: 'CS502', course_name: 'Operating Systems', type: 'Theory', faculty: 'Mr Ranadheer Kumar K S', room_label: 'CB-301', note: null, batch_name: null },
  { day: 'Saturday', period: 'P4', course_code: 'CS506', course_name: 'AI & ML', type: 'Theory', faculty: 'Prof. K. Srinivas', room_label: 'CB-301', note: null, batch_name: null },
];

export const DEMO_MID_RESULTS = {
  semesters: [
    {
      label: 'B.Tech 3rd Year - 1st Semester',
      mid1: [
        { code: 'CS501', name: 'Data Structures', mid: '24/30', status: 'Published', assign: '-', total: '24/30' },
        { code: 'CS502', name: 'Operating Systems', mid: '26/30', status: 'Published', assign: '-', total: '26/30' },
        { code: 'CS503', name: 'Database Mgmt', mid: '22/30', status: 'Published', assign: '-', total: '22/30' },
        { code: 'CS504', name: 'Computer Networks', mid: '25/30', status: 'Published', assign: '-', total: '25/30' },
        { code: 'CS505', name: 'Software Engineering', mid: '20/30', status: 'Draft', assign: '-', total: '20/30' },
        { code: 'CS506', name: 'AI & ML', mid: '27/30', status: 'Published', assign: '-', total: '27/30' },
      ],
      mid2: [
        { code: 'CS501', name: 'Data Structures', mid: '25/30', status: 'Draft', assign: '9/10', total: '34/40' },
        { code: 'CS502', name: 'Operating Systems', mid: '27/30', status: 'Published', assign: '10/10', total: '37/40' },
        { code: 'CS503', name: 'Database Mgmt', mid: '23/30', status: 'Published', assign: '8/10', total: '31/40' },
      ],
    },
  ],
};

export const DEMO_SAMPLE_ID_CARD_HTML = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  body { margin: 0; font-family: -apple-system, sans-serif; background: #f5f7fb; display: flex; align-items: center; justify-content: center; min-height: 280px; }
  .card { width: 320px; border-radius: 16px; overflow: hidden; border: 1px solid #e6ebf2; background: #fff; box-shadow: 0 4px 16px rgba(5,36,95,0.08); }
  .hdr { background: #05245F; color: #fff; padding: 14px 16px; text-align: center; }
  .hdr h2 { margin: 0; font-size: 14px; letter-spacing: 0.08em; }
  .hdr p { margin: 2px 0 0; font-size: 10px; opacity: 0.85; }
  .body { padding: 16px; display: flex; gap: 14px; align-items: center; }
  .avatar { width: 58px; height: 58px; border-radius: 999px; background: #E8EEF9; color: #05245F; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 22px; flex-shrink: 0; }
  .info h3 { margin: 0; font-size: 15px; color: #111827; }
  .info p { margin: 3px 0 0; font-size: 12px; color: #5B6475; }
  .ftr { border-top: 1px solid #E3E8F0; padding: 8px 16px; font-size: 10px; color: #8A94A6; display: flex; justify-content: space-between; }
</style>
</head>
<body>
  <div class="card">
    <div class="hdr"><h2>CVR COLLEGE OF ENGINEERING</h2><p>SAMPLE PREVIEW ID CARD</p></div>
    <div class="body">
      <div class="avatar">A</div>
      <div class="info">
        <h3>Aditya Kumar</h3>
        <p>Roll No: 23CS123</p>
        <p>III Year · CSE (Sec A)</p>
        <p>Blood Group: O+</p>
      </div>
    </div>
    <div class="ftr"><span>Valid: 2026–2027</span><span>DEMO ONLY</span></div>
  </div>
</body>
</html>`;

export function buildDemoDailyAttendance(from: string, to: string): AttendanceDay[] {
  const days: AttendanceDay[] = [];
  const start = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  const todayIso = new Date().toISOString().slice(0, 10);

  for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const iso = d.toISOString().slice(0, 10);
    const dayOfWeek = d.getUTCDay();
    if (dayOfWeek === 0) continue;
    const dom = d.getUTCDate();

    if (iso === todayIso || dom === 30) {
      days.push({
        date: iso,
        slots: [
          { period: 'P1', start_time: '9:00 AM', end_time: '10:00 AM', course_code: '25DT281', course_name: 'Data Science Lab', status: null, state: 'not_recorded', via_leave: false },
          { period: 'P2', start_time: '10:00 AM', end_time: '11:00 AM', course_code: '25DT281', course_name: 'Data Science Lab', status: null, state: 'not_recorded', via_leave: false },
          { period: 'P3', start_time: '11:00 AM', end_time: '12:10 PM', course_code: '25IT251', course_name: 'Discrete Mathematics', faculty: 'Dr. Bhagath Kumar Soma', unit: 'Unit 1', topic: 'problems on equivalence', status: 'present', state: 'present', via_leave: false },
          { period: 'P4', start_time: '12:10 PM', end_time: '1:10 PM', course_code: '25DT252', course_name: 'Introduction to Data Science', faculty: 'Ms. Swathi Velugoti', unit: 'Unit 1', topic: 'Data Collection methods', status: 'present', state: 'present', via_leave: false },
          { period: 'P6', start_time: '1:55 PM', end_time: '2:55 PM', course_code: '25DT251', course_name: 'Algorithms Design and Analysis', faculty: 'Dr Janbhasha Shaik', unit: 'Unit 1', topic: 'Introduction', status: 'present', state: 'present', via_leave: false },
          { period: 'P7', start_time: '2:55 PM', end_time: '3:55 PM', course_code: '25IT253', course_name: 'Operating Systems', faculty: 'Mr Ranadheer Kumar K S', unit: 'Unit 1', topic: 'Objectives of os', status: 'present', state: 'present', via_leave: false },
        ],
      });
      continue;
    }

    if (dom % 7 === 3) {
      days.push({
        date: iso,
        slots: [
          { period: 'P2', start_time: '10:00 AM', end_time: '11:00 AM', course_code: '25EE254', course_name: 'Basic Electrical and Electronics Engineering', faculty: 'Mr Manoj Samal', unit: 'Unit 1', topic: 'Introduction', status: 'absent', state: 'absent', via_leave: false },
          {
            period: 'P3',
            start_time: '11:00 AM',
            end_time: '12:10 PM',
            course_code: '25DT251',
            course_name: 'Algorithms Design and Analysis',
            faculty: 'Dr Janbhasha Shaik',
            unit: 'Unit 1',
            topic: 'Data Roles and Building blocks',
            status: 'absent',
            state: 'rescheduled',
            rescheduled: true,
            rescheduled_note: 'Introduction to Data Science (Absent) marked instead · given by Ms. Swathi Velugoti',
            via_leave: false,
          },
          { period: 'P4', start_time: '12:10 PM', end_time: '1:10 PM', course_code: '25IT253', course_name: 'Operating Systems', status: null, state: 'not_recorded', via_leave: false },
          {
            period: 'P6',
            start_time: '1:55 PM',
            end_time: '2:55 PM',
            course_code: '25IT251',
            course_name: 'Discrete Mathematics',
            faculty: 'Dr. Bhagath Kumar Soma',
            unit: 'Unit 1',
            topic: 'Introduction',
            status: 'absent',
            state: 'rescheduled',
            rescheduled: true,
            rescheduled_note: 'Algorithms Design and Analysis (Absent) marked instead · given by Dr Janbhasha Shaik',
            via_leave: false,
          },
          { period: 'P7', start_time: '2:55 PM', end_time: '3:55 PM', course_code: '25IT253', course_name: 'Operating Systems', faculty: 'Mr Ranadheer Kumar K S', unit: 'Unit 1', topic: 'Introduction of os', status: 'absent', state: 'absent', via_leave: false },
        ],
      });
      continue;
    }

    if (iso <= todayIso) {
      days.push({
        date: iso,
        slots: [
          { period: 'P1', start_time: '9:00 AM', end_time: '10:00 AM', course_code: 'CS501', course_name: 'Data Structures', faculty: 'Dr. R. Sharma', unit: 'Unit 2', topic: 'Trees & Traversal', status: 'present', state: 'present', via_leave: false },
          { period: 'P2', start_time: '10:00 AM', end_time: '11:00 AM', course_code: 'CS502', course_name: 'Operating Systems', faculty: 'Mr Ranadheer Kumar K S', unit: 'Unit 1', topic: 'Scheduling', status: 'present', state: 'present', via_leave: false },
          { period: 'P3', start_time: '11:00 AM', end_time: '12:10 PM', course_code: 'CS503', course_name: 'Database Mgmt', faculty: 'Dr. S. Kavitha', unit: 'Unit 2', topic: 'Normalization', status: 'present', state: 'present', via_leave: false },
        ],
      });
    }
  }

  return days;
}
