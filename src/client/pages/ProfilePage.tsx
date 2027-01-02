import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Building2,
  Bus,
  Calendar,
  Check,
  CreditCard,
  Droplets,
  GitBranch,
  GraduationCap,
  Layers,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  User,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Badge, Card, ErrorBanner, SegmentedTabs, Skeleton } from '../components/ui';
import { formatIstDate } from '../lib/time';
import { classNames } from '../lib/utils';

type ProfileTab = 'student' | 'parent';

function Row({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value?: string | number | null;
}) {
  if (value === undefined || value === null || String(value).trim() === '') return null;
  return (
    <div className="flex items-start gap-3.5 px-5 py-3.5 border-b border-[#E3E8F0] last:border-b-0 dark:border-slate-800">
      <div className="mt-0.5 text-[#8A94A6] shrink-0">{icon}</div>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-[#5B6475] dark:text-slate-400">{label}</p>
        <p className="mt-0.5 text-sm font-medium text-[#111827] dark:text-white break-words tabular-nums">
          {value}
        </p>
      </div>
    </div>
  );
}

export function ProfilePage() {
  const { repo, activeRoll, activeWard, wards, setActiveRoll, accountType, isDemo } = useAuth();
  const [tab, setTab] = useState<ProfileTab>(accountType === 'parent' ? 'parent' : 'student');
  const [photoFailed, setPhotoFailed] = useState(false);

  const profileQuery = useQuery({
    queryKey: ['profile', activeRoll],
    queryFn: () => repo.getProfile(activeRoll),
    enabled: Boolean(activeRoll),
  });

  const p = profileQuery.data;
  const displayName = p?.student_name || activeWard?.student_name || 'Student';
  const initial = displayName.trim().charAt(0).toUpperCase() || 'S';
  const yearLabel = p?.year || activeWard?.year;
  const branchLabel = p?.branch_name || activeWard?.branch_name;
  const subtitleLine = [
    yearLabel ? `${yearLabel} Year` : null,
    branchLabel || null,
  ]
    .filter(Boolean)
    .join(' - ');

  return (
    <div className="space-y-5 max-w-2xl mx-auto">
      {profileQuery.isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-56 w-full" />
          <Skeleton className="h-12 w-full rounded-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      ) : profileQuery.isError ? (
        <ErrorBanner error={profileQuery.error} onRetry={() => profileQuery.refetch()} />
      ) : (
        <>
          {/* Hero identity card */}
          <Card className="relative text-center py-7 px-6">
            <button
              type="button"
              onClick={() => profileQuery.refetch()}
              disabled={profileQuery.isFetching}
              aria-label="Refresh profile"
              className="absolute right-4 top-4 h-9 w-9 rounded-full border border-[#E6EBF2] dark:border-slate-700 bg-white dark:bg-slate-800 flex items-center justify-center text-[#5B6475] hover:text-[#05245F] hover:bg-[#F5F7FB] transition-colors cursor-pointer"
            >
              <RefreshCw
                className={classNames('h-4 w-4', profileQuery.isFetching && 'animate-spin')}
              />
            </button>

            {!isDemo && activeRoll && !photoFailed ? (
              <img
                src={`/api/profile/photo?roll=${encodeURIComponent(activeRoll)}`}
                alt={displayName}
                onError={() => setPhotoFailed(true)}
                className="mx-auto h-20 w-20 rounded-full object-cover border-2 border-[#E8EEF9] shadow-sm bg-[#05245F]"
              />
            ) : (
              <div className="mx-auto h-20 w-20 rounded-full bg-[#05245F] text-white flex items-center justify-center text-3xl font-bold shadow-sm">
                {initial}
              </div>
            )}

            <h2 className="mt-4 text-xl font-bold text-[#111827] dark:text-white">
              {displayName}
            </h2>
            {subtitleLine && (
              <p className="mt-0.5 text-sm text-[#5B6475] dark:text-slate-400">
                {subtitleLine}
              </p>
            )}
            <p className="mt-0.5 text-sm text-[#5B6475] dark:text-slate-400 tabular-nums">
              Roll No: {p?.roll_number || activeRoll}
            </p>
            <div className="mt-3">
              <Badge variant="info">
                <span className="h-1.5 w-1.5 rounded-full bg-[#0A4AA8]" />
                Active
              </Badge>
            </div>
          </Card>

          {/* Student | Parent segmented switch */}
          <SegmentedTabs<ProfileTab>
            options={[
              { id: 'student', label: 'Student' },
              { id: 'parent', label: 'Parent' },
            ]}
            value={tab}
            onChange={setTab}
          />

          {tab === 'student' ? (
            <Card className="p-0 overflow-hidden">
              <Row
                icon={<CreditCard className="h-4.5 w-4.5" />}
                label="Roll Number"
                value={p?.roll_number || activeRoll}
              />
              <Row
                icon={<Layers className="h-4.5 w-4.5" />}
                label="Year & Semester"
                value={[
                  p?.year ? `${p.year} Year` : null,
                  p?.sem_no ? `Semester ${p.sem_no}` : null,
                  p?.section ? `Section ${p.section}` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              />
              <Row
                icon={<GitBranch className="h-4.5 w-4.5" />}
                label="Branch"
                value={p?.branch_name}
              />
              <Row
                icon={<Calendar className="h-4.5 w-4.5" />}
                label="Date of Birth"
                value={p?.dob ? formatIstDate(p.dob) : undefined}
              />
              <Row
                icon={<GraduationCap className="h-4.5 w-4.5" />}
                label="Department"
                value={p?.department_name}
              />
              <Row
                icon={<Building2 className="h-4.5 w-4.5" />}
                label="Regulation / Academic Year"
                value={[p?.regulation, p?.academic_year].filter(Boolean).join(' · ')}
              />
              <Row
                icon={<Droplets className="h-4.5 w-4.5" />}
                label="Blood Group"
                value={p?.blood_group}
              />
              <Row
                icon={<Mail className="h-4.5 w-4.5" />}
                label="Email"
                value={p?.email}
              />
              <Row
                icon={<Phone className="h-4.5 w-4.5" />}
                label="Mobile"
                value={p?.student_mobile}
              />
              <Row
                icon={<MapPin className="h-4.5 w-4.5" />}
                label="Address"
                value={p?.address}
              />
              {p?.bus_assignment && (
                <Row
                  icon={<Bus className="h-4.5 w-4.5" />}
                  label="Bus Route"
                  value={[
                    p.bus_assignment.route_number
                      ? `Route ${p.bus_assignment.route_number}`
                      : null,
                    p.bus_assignment.route_name,
                    p.bus_assignment.stop_name ? `Stop: ${p.bus_assignment.stop_name}` : null,
                    p.bus_assignment.bus_number ? `Bus: ${p.bus_assignment.bus_number}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                />
              )}
            </Card>
          ) : (
            <div className="space-y-4">
              <Card className="p-0 overflow-hidden">
                <Row
                  icon={<User className="h-4.5 w-4.5" />}
                  label="Father's Name"
                  value={p?.father_name}
                />
                <Row
                  icon={<Users className="h-4.5 w-4.5" />}
                  label="Mother's Name"
                  value={p?.mother_name}
                />
                <Row
                  icon={<Phone className="h-4.5 w-4.5" />}
                  label="Parent Mobile"
                  value={p?.parent_mobile}
                />
                <Row
                  icon={<MapPin className="h-4.5 w-4.5" />}
                  label="Address"
                  value={p?.address}
                />
              </Card>

              {wards.length > 0 && (
                <Card className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#05245F] dark:text-sky-300">
                      Linked Wards ({wards.length})
                    </h3>
                    {wards.length > 1 && (
                      <span className="text-xs text-[#5B6475]">Tap to switch</span>
                    )}
                  </div>
                  <div className="space-y-2">
                    {wards.map((ward) => {
                      const selected = ward.roll_number === activeRoll;
                      return (
                        <button
                          key={ward.roll_number}
                          type="button"
                          onClick={() => setActiveRoll(ward.roll_number)}
                          className={classNames(
                            'w-full flex items-center gap-3 rounded-2xl border p-3.5 text-left transition-colors cursor-pointer',
                            selected
                              ? 'border-[#05245F] bg-[#EEF3FC] dark:border-sky-500 dark:bg-sky-950/40'
                              : 'border-[#E6EBF2] bg-white hover:bg-[#F5F7FB] dark:border-slate-800 dark:bg-slate-900'
                          )}
                        >
                          <div className="h-10 w-10 rounded-full bg-[#05245F] text-white flex items-center justify-center font-bold text-sm shrink-0">
                            {ward.student_name.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-[#111827] dark:text-white truncate">
                              {ward.student_name}
                            </p>
                            <p className="text-xs text-[#5B6475] dark:text-slate-400 tabular-nums">
                              {ward.roll_number}
                              {ward.branch_name ? ` · ${ward.branch_name}` : ''}
                              {ward.year ? ` · ${ward.year} Year` : ''}
                            </p>
                          </div>
                          {selected && (
                            <span className="h-6 w-6 rounded-full bg-[#05245F] text-white flex items-center justify-center shrink-0">
                              <Check className="h-3.5 w-3.5" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </Card>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
