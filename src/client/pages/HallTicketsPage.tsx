import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, FileBadge, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Card, EmptyState, ErrorBanner, PolicyDisabledCard, Skeleton } from '../components/ui';

function asRecord(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
}

export function HallTicketsPage() {
  const { repo, activeRoll } = useAuth();
  const [viewerOpen, setViewerOpen] = useState(false);

  const featuresQuery = useQuery({
    queryKey: ['features'],
    queryFn: () => repo.getFeatures(),
  });

  const enabled = featuresQuery.data?.hall_ticket !== false;

  const statusQuery = useQuery({
    queryKey: ['hall-ticket-status', activeRoll],
    queryFn: () => repo.getHallTicketStatus(activeRoll),
    enabled: Boolean(activeRoll) && enabled,
  });

  const ticketQuery = useQuery({
    queryKey: ['hall-ticket', activeRoll],
    queryFn: () => repo.getHallTicket(activeRoll),
    enabled: Boolean(activeRoll) && enabled && viewerOpen,
  });

  if (featuresQuery.isLoading) {
    return (
      <div className="space-y-3 max-w-2xl mx-auto">
        <Skeleton className="h-6 w-56" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  if (!enabled) {
    return (
      <div className="max-w-2xl mx-auto">
        <PolicyDisabledCard
          feature="hall_ticket"
          title="Hall Tickets Unavailable"
          description="Hall ticket downloads are currently turned off upstream by college exam cell policy."
        />
      </div>
    );
  }

  const raw = asRecord(statusQuery.data);
  const examsList: Array<Record<string, unknown>> = Array.isArray(raw.exams)
    ? (raw.exams as Array<Record<string, unknown>>)
    : Array.isArray(statusQuery.data)
      ? (statusQuery.data as Array<Record<string, unknown>>)
      : raw.available !== false && Object.keys(raw).length > 0
        ? [raw]
        : [];

  const ticketData = asRecord(ticketQuery.data);
  const ticketHtml = typeof ticketData.html === 'string' ? ticketData.html : '';
  const ticketUrl = typeof ticketData.url === 'string' ? ticketData.url : '';

  return (
    <div className="space-y-4 max-w-2xl mx-auto">
      <p className="text-sm text-[#5B6475] dark:text-slate-400">
        Choose an exam to view or download its hall ticket.
      </p>

      {statusQuery.isLoading ? (
        <Skeleton className="h-24 w-full" />
      ) : statusQuery.isError ? (
        <ErrorBanner error={statusQuery.error} onRetry={() => statusQuery.refetch()} />
      ) : examsList.length === 0 ? (
        <EmptyState
          icon={<FileBadge className="h-8 w-8" />}
          title="No hall tickets ready"
          description="Hall tickets will appear here once released by the Examination Branch."
        />
      ) : (
        <div className="space-y-3">
          {examsList.map((exam, idx) => {
            const title =
              String(exam.exam_name || exam.title || exam.name || 'Semester Examination');
            const subtitle =
              String(exam.status_label || (exam.ready === false ? 'Not ready yet' : 'Ready — tap to view'));

            return (
              <button
                key={String(exam.id || idx)}
                type="button"
                onClick={() => setViewerOpen(true)}
                className="w-full cvr-card p-4 flex items-center gap-3.5 text-left hover:border-[#DCE8FA] transition-colors cursor-pointer"
              >
                <div className="h-11 w-11 rounded-xl bg-[#DDF2EC] text-[#137A63] flex items-center justify-center shrink-0">
                  <FileBadge className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-[#05245F] dark:text-white truncate">
                    {title}
                  </p>
                  <p className="text-xs font-medium text-[#168B72]">{subtitle}</p>
                </div>
                <ChevronRight className="h-4.5 w-4.5 text-[#8A94A6] shrink-0" />
              </button>
            );
          })}
        </div>
      )}

      {viewerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F44]/40 backdrop-blur-xs p-4"
          onClick={() => setViewerOpen(false)}
        >
          <Card className="w-full max-w-3xl max-h-[88vh] flex flex-col p-5 space-y-4">
            <div className="flex items-center justify-between" onClick={(e) => e.stopPropagation()}>
              <h3 className="text-base font-bold text-[#05245F] dark:text-white">
                Hall Ticket Preview
              </h3>
              <button
                type="button"
                onClick={() => setViewerOpen(false)}
                aria-label="Close preview"
                className="h-8 w-8 rounded-full bg-[#F0F3F8] flex items-center justify-center text-[#5B6475] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-auto" onClick={(e) => e.stopPropagation()}>
              {ticketQuery.isLoading ? (
                <Skeleton className="h-72 w-full" />
              ) : ticketQuery.isError ? (
                <ErrorBanner error={ticketQuery.error} onRetry={() => ticketQuery.refetch()} />
              ) : ticketHtml ? (
                <iframe
                  title="Hall Ticket"
                  sandbox=""
                  srcDoc={ticketHtml}
                  className="w-full h-[65vh] rounded-2xl border border-[#E6EBF2] bg-white"
                />
              ) : ticketUrl ? (
                <div className="space-y-3 text-center py-6">
                  <p className="text-sm text-[#5B6475]">
                    Your hall ticket document is ready to open.
                  </p>
                  <a
                    href={ticketUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-flex items-center justify-center rounded-xl bg-[#05245F] px-5 py-2.5 text-sm font-semibold text-white"
                  >
                    Open Hall Ticket
                  </a>
                </div>
              ) : (
                <pre className="rounded-2xl bg-[#F5F7FB] dark:bg-slate-900 p-4 text-xs overflow-auto text-[#1F2A44] dark:text-slate-300">
                  {JSON.stringify(ticketQuery.data, null, 2)}
                </pre>
              )}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
