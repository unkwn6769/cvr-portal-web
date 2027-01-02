import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Award,
  Bell,
  BookOpen,
  Building2,
  Calendar,
  CalendarCheck,
  CalendarDays,
  ChevronRight,
  Clock,
  CreditCard,
  FileBadge,
  FileQuestion,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  GraduationCap,
  IdCard,
  MessageSquareWarning,
  Newspaper,
  RotateCcw,
  Scale,
  ShieldAlert,
  Ticket,
  User,
  Users,
  CalendarPlus,
} from 'lucide-react';
import type { ComponentType } from 'react';
import { useAuth } from '../context/AuthContext';
import { getIstGreeting } from '../lib/time';
import { formatCurrencyInr } from '../lib/utils';
import { Card, Skeleton } from '../components/ui';

interface TileItem {
  label: string;
  to: string;
  icon: ComponentType<{ className?: string }>;
  flag?: string;
  badge?: number;
}

const STUDENT_TILES: TileItem[] = [
  { label: 'Profile', to: '/profile', icon: User },
  { label: 'Mentor', to: '/mentor', icon: Users },
  { label: 'Fee Payment', to: '/fees', icon: CreditCard, flag: 'fees' },
  { label: 'Certificates', to: '/certificates', icon: FileBadge, flag: 'certificates' },
  { label: 'Forms', to: '/forms', icon: FileSpreadsheet, flag: 'forms' },
  { label: 'Leave', to: '/leave', icon: CalendarPlus, flag: 'leave' },
  { label: 'Late Entries', to: '/late-entries', icon: Clock, flag: 'late_entry' },
  { label: 'ID Card', to: '/id-card', icon: IdCard, flag: 'id_card' },
];

const ACADEMICS_TILES: TileItem[] = [
  { label: 'Attendance', to: '/attendance', icon: CalendarCheck, flag: 'attendance_daily' },
  { label: 'Simulator', to: '/simulator', icon: RotateCcw },
  { label: 'Timetable', to: '/timetable', icon: Calendar, flag: 'class_timetable' },
  { label: 'Results', to: '/results', icon: Award, flag: 'results_semester' },
  { label: 'Assignments', to: '/assignments', icon: FileText, flag: 'assignments' },
  { label: 'Exams', to: '/exams', icon: CalendarDays, flag: 'exam_timetable' },
  { label: 'Library', to: '/library', icon: BookOpen, flag: 'library' },
  { label: 'Course Files', to: '/resources', icon: FolderOpen, flag: 'course_files' },
  { label: 'PYQs', to: '/resources', icon: FileQuestion, flag: 'pyq' },
  { label: 'Regulations', to: '/resources', icon: Scale },
  { label: 'Remedial', to: '/remedial', icon: RotateCcw, flag: 'remedial' },
  { label: 'Hall Tickets', to: '/hall-tickets', icon: Ticket, flag: 'hall_ticket' },
  { label: 'Calendar', to: '/calendar', icon: GraduationCap, flag: 'academic_calendar' },
];

const CAMPUS_TILES: TileItem[] = [
  { label: 'Hostel', to: '/hostel', icon: Building2, flag: 'hostel' },
  { label: 'Grievances', to: '/grievances', icon: MessageSquareWarning, flag: 'grievances' },
];

export function OverviewPage() {
  const { repo, activeRoll, activeWard, accountType, isDemo } = useAuth();
  const greeting = getIstGreeting();
  const [photoFailed, setPhotoFailed] = useState(false);

  useEffect(() => {
    setPhotoFailed(false);
  }, [activeRoll]);

  const profileQ = useQuery({
    queryKey: ['profile', activeRoll],
    queryFn: () => repo.getProfile(activeRoll),
    enabled: Boolean(activeRoll),
  });

  const attendanceQ = useQuery({
    queryKey: ['attendance-semester', activeRoll],
    queryFn: () => repo.getAttendanceSemester(activeRoll),
    enabled: Boolean(activeRoll),
  });

  const resultsQ = useQuery({
    queryKey: ['semester-results', activeRoll],
    queryFn: () => repo.getSemesterResults(activeRoll),
    enabled: Boolean(activeRoll),
    retry: false,
  });

  const feesQ = useQuery({
    queryKey: ['fees', activeRoll],
    queryFn: () => repo.getFees(activeRoll),
    enabled: Boolean(activeRoll),
  });

  const feeLockQ = useQuery({
    queryKey: ['fee-lock', activeRoll],
    queryFn: () => repo.getFeeLock(activeRoll),
    enabled: Boolean(activeRoll),
  });

  const notificationsQ = useQuery({
    queryKey: ['notifications'],
    queryFn: () => repo.getNotifications(50),
  });

  const unreadCount = (notificationsQ.data || []).filter((n) => !n.read).length;

  const updatesTiles: TileItem[] = [
    { label: 'Circulars', to: '/circulars', icon: Newspaper },
    { label: 'Events', to: '/events', icon: CalendarDays, flag: 'events' },
    { label: 'Notifications', to: '/notifications', icon: Bell, badge: unreadCount },
  ];

  const greetingName =
    accountType === 'parent'
      ? 'Parent'
      : profileQ.data?.student_name?.split(' ')[0] || activeWard?.student_name?.split(' ')[0] || 'Student';

  const displayName = profileQ.data?.student_name || activeWard?.student_name || 'Student';
  const displayRoll = profileQ.data?.roll_number || activeWard?.roll_number || activeRoll;
  const displayYear = profileQ.data?.year || activeWard?.year || '';
  const displayBranch = profileQ.data?.branch_name || activeWard?.branch_name || '';
  const initials = displayName.trim().charAt(0).toUpperCase();

  const overallPct =
    attendanceQ.data?.overall_percentage ??
    (attendanceQ.data && attendanceQ.data.overall_total > 0
      ? (attendanceQ.data.overall_attended / attendanceQ.data.overall_total) * 100
      : null);

  const renderTileGroup = (title: string, icon: ComponentType<{ className?: string }>, tiles: TileItem[]) => {
    const GroupIcon = icon;
    return (
      <Card className="space-y-4">
        <h2 className="text-xs font-bold uppercase tracking-wider text-[#05245F] dark:text-sky-300 inline-flex items-center gap-2">
          <GroupIcon className="h-4 w-4" />
          {title}
        </h2>
        <div className="grid grid-cols-4 sm:grid-cols-5 lg:grid-cols-6 gap-y-4 gap-x-2">
          {tiles.map((tile) => {
            const Icon = tile.icon;
            return (
              <Link
                key={`${title}-${tile.label}`}
                to={tile.to}
                className="flex flex-col items-center gap-2 group text-center"
              >
                <div className="relative h-14 w-14 rounded-2xl cvr-tile flex items-center justify-center transition-transform group-hover:scale-105">
                  <Icon className="h-6 w-6" />
                  {tile.badge && tile.badge > 0 ? (
                    <span className="absolute -top-1 -right-1 h-5 min-w-5 px-1 rounded-full bg-[#DC2626] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {tile.badge > 9 ? '9+' : tile.badge}
                    </span>
                  ) : null}
                </div>
                <span className="text-[11px] font-semibold text-[#1F2A44] dark:text-slate-200 leading-tight">
                  {tile.label}
                </span>
              </Link>
            );
          })}
        </div>
      </Card>
    );
  };

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-[#05245F] dark:text-white tracking-tight">
        {greeting}, {greetingName}!
      </h1>

      {feeLockQ.data?.locked && (
        <div className="flex items-start gap-3 rounded-2xl border border-[#F0C2BF] bg-[#FDECEA] p-4 text-sm text-[#B42318]">
          <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-bold">Fee lock active</p>
            <p className="text-xs mt-0.5">
              Pending balance of {formatCurrencyInr(feeLockQ.data.pending_amount)} must be cleared.
            </p>
          </div>
          <Link to="/fees" className="text-xs font-bold underline shrink-0">
            View
          </Link>
        </div>
      )}

      {/* Identity Card */}
      <Link
        to="/profile"
        className="cvr-card p-4 flex items-center gap-4 hover:border-[#05245F]/25 transition-colors"
      >
        {!isDemo && activeRoll && !photoFailed ? (
          <img
            src={`/api/profile/photo?roll=${encodeURIComponent(activeRoll)}`}
            alt={displayName}
            onError={() => setPhotoFailed(true)}
            className="h-14 w-14 rounded-full object-cover border-2 border-[#E8EEF9] bg-[#05245F] shrink-0"
          />
        ) : (
          <span className="h-14 w-14 rounded-full bg-[#05245F] text-white text-xl font-bold flex items-center justify-center shrink-0">
            {initials}
          </span>
        )}
        <div className="flex-1 min-w-0">
          <p className="text-base font-bold text-[#111827] dark:text-white truncate">
            {displayName}
          </p>
          <p className="text-xs text-[#5B6475] dark:text-slate-400">
            {displayYear ? `${displayYear}` : ''}{displayYear && displayBranch ? ' – ' : ''}{displayBranch}
          </p>
          <p className="text-xs text-[#5B6475] dark:text-slate-400 tabular-nums">
            Roll No: {displayRoll}
          </p>
        </div>
        <ChevronRight className="h-5 w-5 text-[#8A94A6] shrink-0" />
      </Link>

      {/* Single 3-Column KPI Strip Card */}
      <Card className="p-0 overflow-hidden">
        <div className="grid grid-cols-3 divide-x divide-[#E3E8F0] dark:divide-slate-800">
          <Link to="/results" className="p-4 hover:bg-[#F5F7FB] dark:hover:bg-slate-800/40 transition-colors">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#5B6475]">
              <Award className="h-3.5 w-3.5 text-[#05245F]" /> Results
            </div>
            {resultsQ.isLoading ? (
              <Skeleton className="h-7 w-12 mt-1.5" />
            ) : (
              <p className="text-xl sm:text-2xl font-bold text-[#05245F] dark:text-white mt-1 tabular-nums">
                {resultsQ.data?.cgpa != null ? resultsQ.data.cgpa.toFixed(2) : '—'}
              </p>
            )}
            <p className="text-[11px] text-[#8A94A6]">CGPA</p>
          </Link>

          <Link to="/attendance" className="p-4 hover:bg-[#F5F7FB] dark:hover:bg-slate-800/40 transition-colors">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#5B6475]">
              <CalendarCheck className="h-3.5 w-3.5 text-[#05245F]" /> Attendance
            </div>
            {attendanceQ.isLoading ? (
              <Skeleton className="h-7 w-14 mt-1.5" />
            ) : (
              <p className="text-xl sm:text-2xl font-bold text-[#168B72] mt-1 tabular-nums">
                {overallPct !== null ? `${overallPct.toFixed(1)}%` : '—'}
              </p>
            )}
            <p className="text-[11px] text-[#8A94A6]">Overall</p>
          </Link>

          <Link to="/fees" className="p-4 hover:bg-[#F5F7FB] dark:hover:bg-slate-800/40 transition-colors">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#5B6475]">
              <CreditCard className="h-3.5 w-3.5 text-[#05245F]" /> Fee
            </div>
            {feesQ.isLoading ? (
              <Skeleton className="h-7 w-16 mt-1.5" />
            ) : (
              <p
                className={`text-xl sm:text-2xl font-bold mt-1 tabular-nums ${
                  feesQ.data && feesQ.data.outstanding_amount > 0
                    ? 'text-[#E8A400]'
                    : 'text-[#168B72]'
                }`}
              >
                {feesQ.data
                  ? feesQ.data.outstanding_amount > 0
                    ? formatCurrencyInr(feesQ.data.outstanding_amount)
                    : 'Paid'
                  : '—'}
              </p>
            )}
            <p className="text-[11px] text-[#8A94A6]">
              {feesQ.data && feesQ.data.outstanding_amount > 0 ? 'Due' : 'Status'}
            </p>
          </Link>
        </div>
      </Card>

      {/* Feature Tile Sections */}
      {renderTileGroup('STUDENT', User, STUDENT_TILES)}
      {renderTileGroup('ACADEMICS', GraduationCap, ACADEMICS_TILES)}
      {renderTileGroup('CAMPUS', Building2, CAMPUS_TILES)}
      {renderTileGroup('UPDATES', Bell, updatesTiles)}
    </div>
  );
}
