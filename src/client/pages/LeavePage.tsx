import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarPlus, Info, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Badge, Card, EmptyState, ErrorBanner, Skeleton, StatusNotice } from '../components/ui';
import { formatIstDate } from '../lib/time';

function parseTypes(raw: unknown): Array<{ id: string; label: string }> {
  if (!raw) return [];
  const arr = Array.isArray(raw)
    ? raw
    : typeof raw === 'object' && Array.isArray((raw as Record<string, unknown>).types)
      ? ((raw as Record<string, unknown>).types as unknown[])
      : [];
  return arr
    .map((item) => {
      if (typeof item === 'string') return { id: item, label: item };
      if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        const id = String(obj.id ?? obj.code ?? obj.value ?? obj.name ?? '');
        const label = String(obj.label ?? obj.name ?? id);
        return id ? { id, label } : null;
      }
      return null;
    })
    .filter((x): x is { id: string; label: string } => Boolean(x));
}

function parseInstructions(raw: unknown): string {
  if (typeof raw === 'string') return raw;
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if (typeof obj.instructions === 'string') return obj.instructions;
    if (typeof obj.message === 'string') return obj.message;
  }
  return '';
}

export function LeavePage() {
  const { repo, activeRoll } = useAuth();
  const queryClient = useQueryClient();
  const [leaveType, setLeaveType] = useState('medical');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [reason, setReason] = useState('');
  const [formOpen, setFormOpen] = useState(false);

  const requestsQuery = useQuery({
    queryKey: ['leave-requests', activeRoll],
    queryFn: () => repo.getLeaveRequests(activeRoll),
    enabled: Boolean(activeRoll),
  });

  const typesQuery = useQuery({
    queryKey: ['leave-types'],
    queryFn: () => repo.getLeaveTypes(),
  });

  const instructionsQuery = useQuery({
    queryKey: ['leave-instructions'],
    queryFn: () => repo.getLeaveInstructions(),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      repo.createLeaveRequest({
        roll_number: activeRoll,
        type: leaveType,
        from_date: fromDate,
        to_date: toDate,
        reason: reason.trim(),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leave-requests', activeRoll] });
      setFromDate('');
      setToDate('');
      setReason('');
      setFormOpen(false);
    },
  });

  const types = parseTypes(typesQuery.data);
  const instructions = parseInstructions(instructionsQuery.data);

  return (
    <div className="space-y-5 max-w-2xl mx-auto">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-[#5B6475] dark:text-slate-400">
          Track submitted requests and apply for new leave.
        </p>
        <button
          type="button"
          onClick={() => setFormOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#05245F] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0B2A5C] cursor-pointer shrink-0"
        >
          <CalendarPlus className="h-4 w-4" />
          {formOpen ? 'Close' : 'New Request'}
        </button>
      </div>

      {instructions && (
        <StatusNotice tone="info" title="Leave Guidelines">
          <p className="whitespace-pre-wrap">{instructions}</p>
        </StatusNotice>
      )}

      {formOpen && (
        <Card className="space-y-4">
          <h3 className="text-sm font-bold text-[#05245F] dark:text-white">
            Apply for Leave
          </h3>
          {createMutation.isError && <ErrorBanner error={createMutation.error} />}
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate();
            }}
          >
            <div>
              <label className="block text-xs font-semibold text-[#5B6475] mb-1">
                Leave Type
              </label>
              <select
                value={leaveType}
                onChange={(e) => setLeaveType(e.target.value)}
                className="w-full rounded-xl border border-[#E6EBF2] bg-white px-3 py-2 text-sm text-[#111827] dark:bg-slate-900 dark:border-slate-700 dark:text-white"
              >
                {(types.length > 0
                  ? types
                  : [
                      { id: 'medical', label: 'Medical' },
                      { id: 'personal', label: 'Personal' },
                      { id: 'od', label: 'On Duty (OD)' },
                    ]
                ).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#5B6475] mb-1">
                  From Date
                </label>
                <input
                  type="date"
                  required
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="w-full rounded-xl border border-[#E6EBF2] bg-white px-3 py-2 text-sm text-[#111827] dark:bg-slate-900 dark:border-slate-700 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#5B6475] mb-1">
                  To Date
                </label>
                <input
                  type="date"
                  required
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="w-full rounded-xl border border-[#E6EBF2] bg-white px-3 py-2 text-sm text-[#111827] dark:bg-slate-900 dark:border-slate-700 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#5B6475] mb-1">
                Reason
              </label>
              <textarea
                required
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Briefly state the reason for leave"
                className="w-full rounded-xl border border-[#E6EBF2] bg-white px-3 py-2 text-sm text-[#111827] dark:bg-slate-900 dark:border-slate-700 dark:text-white"
              />
            </div>

            <button
              type="submit"
              disabled={createMutation.isPending}
              className="inline-flex items-center gap-2 rounded-xl bg-[#05245F] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0B2A5C] cursor-pointer disabled:opacity-60"
            >
              {createMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Submit Request
            </button>
          </form>
        </Card>
      )}

      {requestsQuery.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : requestsQuery.isError ? (
        <ErrorBanner error={requestsQuery.error} onRetry={() => requestsQuery.refetch()} />
      ) : (requestsQuery.data || []).length === 0 ? (
        <EmptyState
          icon={<Info className="h-7 w-7" />}
          title="No leave requests yet"
          description="Use the New Request button above to apply for leave."
        />
      ) : (
        <div className="space-y-3">
          {requestsQuery.data!.map((req, idx) => {
            const st = String(req.status || 'Pending').toLowerCase();
            const badgeVariant = st.includes('approv')
              ? 'present'
              : st.includes('reject')
                ? 'absent'
                : 'warning';
            return (
              <Card key={String(req.id || idx)} className="p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-[#111827] dark:text-white capitalize">
                    {req.type || 'Leave'}
                  </p>
                  <Badge variant={badgeVariant}>{req.status || 'Pending'}</Badge>
                </div>
                <p className="text-xs text-[#5B6475] tabular-nums">
                  {req.from_date ? formatIstDate(req.from_date) : '—'}
                  {req.to_date ? ` → ${formatIstDate(req.to_date)}` : ''}
                </p>
                {req.reason && (
                  <p className="text-xs text-[#1F2A44] dark:text-slate-300 pt-1">{req.reason}</p>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
