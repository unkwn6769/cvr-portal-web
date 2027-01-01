import { useQuery } from '@tanstack/react-query';
import { Calendar, Mail, MapPin, Phone, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Badge, Card, EmptyState, ErrorBanner, Skeleton } from '../components/ui';
import { formatIstDate } from '../lib/time';

export function MentorPage() {
  const { repo, activeRoll } = useAuth();

  const mentorQuery = useQuery({
    queryKey: ['mentor', activeRoll],
    queryFn: () => repo.getMentor(activeRoll),
    enabled: Boolean(activeRoll),
  });

  const meetingsQuery = useQuery({
    queryKey: ['mentor-meetings', activeRoll],
    queryFn: () => repo.getMentorMeetings(activeRoll),
    enabled: Boolean(activeRoll),
  });

  const m = mentorQuery.data;
  const mentorName = m?.name || m?.mentor_name || '';
  const phone = m?.phone || m?.mobile || '';

  return (
    <div className="space-y-5 max-w-2xl mx-auto">
      {mentorQuery.isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : mentorQuery.isError ? (
        <ErrorBanner error={mentorQuery.error} onRetry={() => mentorQuery.refetch()} />
      ) : !m || !mentorName ? (
        <EmptyState
          icon={<Users className="h-8 w-8" />}
          title="No mentor assigned yet"
          description="Your faculty mentor details will appear here once updated by your department."
        />
      ) : (
        <Card className="space-y-4">
          <div className="flex items-center gap-4">
            <div className="h-14 w-14 rounded-full bg-[#05245F] text-white flex items-center justify-center text-xl font-bold shrink-0">
              {mentorName.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-bold text-[#111827] dark:text-white truncate">
                {mentorName}
              </h2>
              {(m.designation || m.department) && (
                <p className="text-sm text-[#5B6475] dark:text-slate-400">
                  {[m.designation, m.department].filter(Boolean).join(' · ')}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#E3E8F0] dark:border-slate-800 text-sm">
            {phone && (
              <a
                href={`tel:${phone}`}
                className="flex items-center gap-2.5 rounded-xl bg-[#F5F7FB] dark:bg-slate-800 px-3.5 py-2.5 text-[#05245F] dark:text-sky-300 font-medium hover:bg-[#E8EEF9]"
              >
                <Phone className="h-4 w-4 shrink-0" />
                <span className="tabular-nums">{phone}</span>
              </a>
            )}
            {m.email && (
              <a
                href={`mailto:${m.email}`}
                className="flex items-center gap-2.5 rounded-xl bg-[#F5F7FB] dark:bg-slate-800 px-3.5 py-2.5 text-[#05245F] dark:text-sky-300 font-medium hover:bg-[#E8EEF9] truncate"
              >
                <Mail className="h-4 w-4 shrink-0" />
                <span className="truncate">{m.email}</span>
              </a>
            )}
            {m.cabin && (
              <div className="flex items-center gap-2.5 rounded-xl bg-[#F5F7FB] dark:bg-slate-800 px-3.5 py-2.5 text-[#5B6475] dark:text-slate-300 sm:col-span-2">
                <MapPin className="h-4 w-4 shrink-0" />
                <span>Cabin: {m.cabin}</span>
              </div>
            )}
          </div>
        </Card>
      )}

      {/* Meetings */}
      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#05245F] dark:text-slate-400">
          Mentor Meetings
        </h3>
        {meetingsQuery.isLoading ? (
          <Skeleton className="h-28 w-full" />
        ) : meetingsQuery.isError ? (
          <ErrorBanner error={meetingsQuery.error} onRetry={() => meetingsQuery.refetch()} />
        ) : (meetingsQuery.data || []).length === 0 ? (
          <EmptyState
            icon={<Calendar className="h-7 w-7" />}
            title="No mentor meetings recorded"
            description="Scheduled counseling sessions and remarks will appear here."
          />
        ) : (
          <div className="space-y-3">
            {meetingsQuery.data!.map((meeting, idx) => (
              <Card key={String(meeting.id || idx)} className="p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-[#111827] dark:text-white">
                    {meeting.topic || 'Mentor Meeting'}
                  </p>
                  {meeting.status && (
                    <Badge
                      variant={
                        meeting.status.toLowerCase().includes('done') ||
                        meeting.status.toLowerCase().includes('completed')
                          ? 'present'
                          : 'info'
                      }
                    >
                      {meeting.status}
                    </Badge>
                  )}
                </div>
                {(meeting.date || meeting.meeting_date) && (
                  <p className="text-xs text-[#5B6475] tabular-nums">
                    {formatIstDate(meeting.date || meeting.meeting_date || '')}
                  </p>
                )}
                {(meeting.remarks || meeting.notes) && (
                  <p className="text-xs text-[#1F2A44] dark:text-slate-300 leading-relaxed pt-1">
                    {meeting.remarks || meeting.notes}
                  </p>
                )}
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
