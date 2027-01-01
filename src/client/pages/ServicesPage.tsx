import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  BookOpen,
  CalendarClock,
  ExternalLink,
  IndianRupee,
  Lock,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { DISABLED_FEATURE_FLAGS } from '../../shared/endpoints';
import { useAuth } from '../context/AuthContext';
import { formatDateTime, formatShortDate } from '../lib/time';
import { formatCurrencyInr } from '../lib/utils';
import { Badge, Card, EmptyState, ErrorBanner, PageHeader, Skeleton } from '../components/ui';

type SsoKind = 'fee' | 'certificates' | 'forms';

interface ActiveSso {
  kind: SsoKind;
  label: string;
  url: string;
  expiresAt: number;
}

export function ServicesPage() {
  const { repo, activeRoll } = useAuth();
  const [activeSso, setActiveSso] = useState<ActiveSso | null>(null);
  const [ssoError, setSsoError] = useState<unknown>(null);
  const [ssoBusy, setSsoBusy] = useState<SsoKind | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);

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
  const mentorQ = useQuery({
    queryKey: ['mentor', activeRoll],
    queryFn: () => repo.getMentor(activeRoll),
    enabled: Boolean(activeRoll),
  });
  const meetingsQ = useQuery({
    queryKey: ['mentor-meetings', activeRoll],
    queryFn: () => repo.getMentorMeetings(activeRoll),
    enabled: Boolean(activeRoll),
  });
  const libraryQ = useQuery({
    queryKey: ['library', activeRoll],
    queryFn: () => repo.getLibrary(activeRoll),
    enabled: Boolean(activeRoll),
  });
  const examsQ = useQuery({
    queryKey: ['exams', activeRoll],
    queryFn: () => repo.getExams(activeRoll),
    enabled: Boolean(activeRoll),
  });
  const assignmentsQ = useQuery({
    queryKey: ['assignments', activeRoll],
    queryFn: () => repo.getAssignments(activeRoll),
    enabled: Boolean(activeRoll),
  });
  const lateEntriesQ = useQuery({
    queryKey: ['late-entries', activeRoll],
    queryFn: () => repo.getLateEntries(activeRoll),
    enabled: Boolean(activeRoll),
  });
  const leaveQ = useQuery({
    queryKey: ['leave-requests', activeRoll],
    queryFn: () => repo.getLeaveRequests(activeRoll),
    enabled: Boolean(activeRoll),
  });

  useEffect(() => {
    if (!activeSso) return;
    const tick = () => {
      const rem = Math.max(0, Math.ceil((activeSso.expiresAt - Date.now()) / 1000));
      setSecondsLeft(rem);
      if (rem === 0) setActiveSso(null);
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [activeSso]);

  const launchSso = async (kind: SsoKind, label: string) => {
    setSsoError(null);
    setSsoBusy(kind);
    try {
      const res =
        kind === 'fee'
          ? await repo.getFeeLink(activeRoll)
          : kind === 'certificates'
            ? await repo.getCertificatesLink(activeRoll)
            : await repo.getFormsLink(activeRoll);
      setActiveSso({
        kind,
        label,
        url: res.url,
        expiresAt: Date.now() + (res.expires_in || 120) * 1000,
      });
    } catch (err) {
      setSsoError(err);
    } finally {
      setSsoBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Campus Services"
        subtitle="Fees, short-lived ERP SSO launchers, mentor, library, exams, late entries, and leave."
      />

      {/* Fees & SSO Launchers */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold inline-flex items-center gap-2">
            <IndianRupee className="h-4 w-4 text-amber-500" />
            Fees &amp; ERP Single Sign-On
          </h2>
          {feeLockQ.data && (
            <Badge variant={feeLockQ.data.locked ? 'danger' : 'success'}>
              {feeLockQ.data.locked ? 'Fee Lock Active' : 'Unlocked'}
            </Badge>
          )}
        </div>

        {feesQ.isLoading ? (
          <Skeleton className="h-28" />
        ) : feesQ.error ? (
          <ErrorBanner error={feesQ.error} onRetry={() => feesQ.refetch()} />
        ) : feesQ.data ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 p-4">
              <div>
                <p className="text-xs text-slate-500">Outstanding Amount</p>
                <p className="text-2xl font-bold">{formatCurrencyInr(feesQ.data.outstanding_amount)}</p>
              </div>
              <div className="text-right text-xs">
                <p className="font-semibold">{feesQ.data.status || 'Status unavailable'}</p>
                <p className="text-slate-500">
                  Due: {feesQ.data.due_date ? formatShortDate(feesQ.data.due_date) : '—'}
                </p>
              </div>
            </div>

            {feesQ.data.breakdown.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2 text-left">Head</th>
                      <th className="py-2 text-right">Total</th>
                      <th className="py-2 text-right">Paid</th>
                      <th className="py-2 text-right">Pending</th>
                    </tr>
                  </thead>
                  <tbody>
                    {feesQ.data.breakdown.map((b, i) => (
                      <tr key={i} className="border-b border-slate-100 dark:border-slate-800/70 last:border-b-0">
                        <td className="py-2 font-medium">{b.head || b.label || 'Fee Item'}</td>
                        <td className="py-2 text-right">{b.amount != null ? formatCurrencyInr(b.amount) : '—'}</td>
                        <td className="py-2 text-right">{b.paid != null ? formatCurrencyInr(b.paid) : '—'}</td>
                        <td className="py-2 text-right font-semibold">{b.pending != null ? formatCurrencyInr(b.pending) : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : null}

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <p className="text-[11px] text-slate-500">
            SSO links are fetched fresh on click (never prefetched or cached) and expire in ~120s.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={ssoBusy !== null}
              onClick={() => launchSso('fee', 'Fee Portal')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {ssoBusy === 'fee' ? 'Generating…' : 'Open Fee Portal'}
            </button>
            <button
              type="button"
              disabled={ssoBusy !== null}
              onClick={() => launchSso('certificates', 'Certificates Portal')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold cursor-pointer"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {ssoBusy === 'certificates' ? 'Generating…' : 'Certificates'}
            </button>
            <button
              type="button"
              disabled={ssoBusy !== null}
              onClick={() => launchSso('forms', 'Forms Portal')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold cursor-pointer"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {ssoBusy === 'forms' ? 'Generating…' : 'Forms'}
            </button>
          </div>

          {ssoError !== null && <ErrorBanner error={ssoError} />}

          {activeSso && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 p-3 text-xs">
              <div>
                <p className="font-semibold text-emerald-900 dark:text-emerald-200">
                  {activeSso.label} link ready
                </p>
                <p className="text-emerald-700 dark:text-emerald-300">
                  Expires in {secondsLeft}s · Opens with <code>noopener,noreferrer</code>
                </p>
              </div>
              <a
                href={activeSso.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 font-semibold text-white"
              >
                Launch <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          )}
        </div>
      </Card>

      {/* Mentor & Library */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="space-y-3">
          <h2 className="text-sm font-semibold inline-flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-sky-500" />
            Mentor &amp; Meetings
          </h2>
          {mentorQ.isLoading ? (
            <Skeleton className="h-24" />
          ) : mentorQ.data ? (
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3.5 text-xs space-y-1">
              <p className="font-bold text-sm">{mentorQ.data.name || mentorQ.data.mentor_name || 'Assigned Mentor'}</p>
              <p className="text-slate-500">{mentorQ.data.designation} {mentorQ.data.cabin ? `· ${mentorQ.data.cabin}` : ''}</p>
              {(mentorQ.data.phone || mentorQ.data.mobile) && <p>Phone: {mentorQ.data.phone || mentorQ.data.mobile}</p>}
              {mentorQ.data.email && <p>Email: {mentorQ.data.email}</p>}
            </div>
          ) : (
            <EmptyState title="No mentor assigned yet" />
          )}

          {(meetingsQ.data || []).length > 0 && (
            <div className="space-y-2 pt-1">
              {(meetingsQ.data || []).map((m, i) => (
                <div key={String(m.id || i)} className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 text-xs">
                  <div className="flex justify-between font-semibold">
                    <span>{m.topic || 'Mentor Meeting'}</span>
                    <span className="text-slate-400">{formatShortDate(m.date || m.meeting_date)}</span>
                  </div>
                  {(m.remarks || m.notes) && <p className="text-slate-500 mt-0.5">{m.remarks || m.notes}</p>}
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold inline-flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-emerald-500" />
              Library
            </h2>
            {libraryQ.data?.last_updated_at && (
              <span className="text-[10px] text-slate-400">
                Synced {formatDateTime(libraryQ.data.last_updated_at)}
              </span>
            )}
          </div>
          {libraryQ.isLoading ? (
            <Skeleton className="h-24" />
          ) : (libraryQ.data?.books || []).length === 0 ? (
            <EmptyState title="No books currently issued" />
          ) : (
            <div className="space-y-2">
              {(libraryQ.data?.books || []).map((b, i) => (
                <div key={i} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold">{b.title}</p>
                    <Badge variant="warning">Due {formatShortDate(b.due_date)}</Badge>
                  </div>
                  <p className="text-slate-500">{b.author} · {b.accession_no}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Exams & Assignments */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="space-y-3">
          <h2 className="text-sm font-semibold inline-flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-indigo-500" />
            Upcoming Exams
          </h2>
          {(examsQ.data?.exams || []).length === 0 ? (
            <EmptyState title="No upcoming exams published" />
          ) : (
            <div className="space-y-2">
              {(examsQ.data?.exams || []).map((ex, i) => (
                <div key={i} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs flex justify-between gap-2">
                  <div>
                    <p className="font-semibold">{ex.course_code} · {ex.course_name}</p>
                    <p className="text-slate-500">{ex.exam_type} · Room {ex.room || 'TBA'}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-semibold">{formatShortDate(ex.date)}</p>
                    <p className="text-slate-500">{ex.time || ex.session}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="space-y-3">
          <h2 className="text-sm font-semibold">Assignments</h2>
          {(assignmentsQ.data?.assignments || []).length === 0 ? (
            <EmptyState title="No pending assignments" />
          ) : (
            <div className="space-y-2 text-xs">
              {(assignmentsQ.data?.assignments || []).map((a, i) => (
                <div key={i} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex justify-between gap-2">
                  <div>
                    <p className="font-semibold">{String(a.title || 'Assignment')}</p>
                    <p className="text-slate-500">{String(a.course_code || '')}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <Badge variant={String(a.status).toLowerCase() === 'submitted' ? 'success' : 'warning'}>
                      {String(a.status || 'Open')}
                    </Badge>
                    {a.due_date ? <p className="text-[10px] text-slate-400 mt-0.5">Due {String(a.due_date)}</p> : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Late Entries & Leave Requests */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="space-y-3">
          <h2 className="text-sm font-semibold">Late Entries</h2>
          {lateEntriesQ.data && (
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-2.5">
                <p className="text-lg font-bold">{lateEntriesQ.data.total}</p>
                <p className="text-[10px] text-slate-500">Total</p>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-2.5">
                <p className="text-lg font-bold">{lateEntriesQ.data.this_month}</p>
                <p className="text-[10px] text-slate-500">This Month</p>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-2.5">
                <p className="text-lg font-bold">{lateEntriesQ.data.current_semester_count}</p>
                <p className="text-[10px] text-slate-500">This Sem</p>
              </div>
            </div>
          )}
          {(lateEntriesQ.data?.semesters || []).length > 0 && (
            <div className="space-y-1.5 text-xs pt-1">
              {(lateEntriesQ.data?.semesters || []).map((s, i) => (
                <div key={i} className="flex justify-between rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2">
                  <span>{String(s.semester || 'Semester')} ({String(s.window || '')})</span>
                  <span className="font-semibold">{String(s.count ?? 0)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="space-y-3">
          <h2 className="text-sm font-semibold">Leave Requests</h2>
          {(leaveQ.data || []).length === 0 ? (
            <EmptyState title="No leave requests submitted" />
          ) : (
            <div className="space-y-2 text-xs">
              {(leaveQ.data || []).map((lr, i) => (
                <div key={String(lr.id || i)} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex justify-between gap-2">
                  <div>
                    <p className="font-semibold">{lr.type || 'Leave'} · {lr.from_date} to {lr.to_date}</p>
                    <p className="text-slate-500">{lr.reason}</p>
                  </div>
                  <Badge variant={lr.status?.toLowerCase() === 'approved' ? 'success' : 'warning'}>
                    {lr.status || 'Pending'}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Gated / Pending Feature Flags */}
      <Card className="space-y-4">
        <h2 className="text-sm font-semibold inline-flex items-center gap-2">
          <Lock className="h-4 w-4 text-slate-400" />
          Gated &amp; Pending Portal Modules
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {DISABLED_FEATURE_FLAGS.map((flag) => (
            <div key={flag} className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-3 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-semibold">{flag}</span>
                <Badge variant="neutral">Disabled</Badge>
              </div>
              <p className="text-[11px] text-slate-500">Turned off upstream by portal policy.</p>
            </div>
          ))}
          {(['academic_calendar', 'grievances', 'results_mid'] as const).map((flag) => (
            <div key={flag} className="rounded-xl border border-dashed border-amber-300 dark:border-amber-800 p-3 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-semibold">{flag}</span>
                <Badge variant="warning">No Endpoint</Badge>
              </div>
              <p className="text-[11px] text-slate-500">
                Enabled in flags, awaiting captured upstream endpoint path.
              </p>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-slate-400 inline-flex items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5" />
          This unofficial client intentionally omits push device-token registration.
        </p>
      </Card>
    </div>
  );
}
