import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Badge, Card, EmptyState, ErrorBanner, Skeleton } from '../components/ui';
import { ErpEmbedPanel } from '../components/ErpEmbedPanel';
import { formatIstDate } from '../lib/time';
import { formatCurrencyInr } from '../lib/utils';

export function FeesPage() {
  const { repo, activeRoll } = useAuth();
  const [fallbackLink, setFallbackLink] = useState<{ url: string; expiresAt: number } | null>(null);
  const [popupBlocked, setPopupBlocked] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    if (!fallbackLink) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [fallbackLink]);

  const feesQuery = useQuery({
    queryKey: ['fees', activeRoll],
    queryFn: () => repo.getFees(activeRoll),
    enabled: Boolean(activeRoll),
  });

  const lockQuery = useQuery({
    queryKey: ['fee-lock', activeRoll],
    queryFn: () => repo.getFeeLock(activeRoll),
    enabled: Boolean(activeRoll),
  });

  const payMutation = useMutation({
    mutationFn: () => repo.getFeeLink(activeRoll),
    onSuccess: (res) => {
      const expiresAt = Date.now() + (res.expires_in || 120) * 1000;
      setFallbackLink({ url: res.url, expiresAt });
      setNowMs(Date.now());
      const opened = window.open(res.url, '_blank', 'noopener,noreferrer');
      setPopupBlocked(!opened);
    },
  });

  const secondsLeft = fallbackLink
    ? Math.max(0, Math.floor((fallbackLink.expiresAt - nowMs) / 1000))
    : 0;

  const fees = feesQuery.data;
  const computedDueFromBreakdown = (fees?.breakdown || []).reduce((sum, item) => {
    if (typeof item.pending === 'number') return sum + Math.max(0, item.pending);
    if (typeof item.amount === 'number' && typeof item.paid === 'number') {
      return sum + Math.max(0, item.amount - item.paid);
    }
    return sum;
  }, 0);
  const due =
    typeof fees?.outstanding_amount === 'number' && fees.outstanding_amount > 0
      ? fees.outstanding_amount
      : computedDueFromBreakdown;
  const isLocked = lockQuery.data?.locked ?? false;

  return (
    <div className="space-y-5 max-w-3xl mx-auto">
      {feesQuery.isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      ) : feesQuery.isError ? (
        <ErrorBanner error={feesQuery.error} onRetry={() => feesQuery.refetch()} />
      ) : (
        <>
          {isLocked && (
            <div className="flex items-start gap-3 rounded-2xl border border-[#F0C2BF] bg-[#FDECEA] p-4 text-[#B42318]">
              <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-bold">Fee Clearance Required</p>
                <p className="mt-0.5 text-xs opacity-90 tabular-nums">
                  Pending amount: {formatCurrencyInr(lockQuery.data?.pending_amount || due)}. Clear dues to unlock restricted exam or portal actions.
                </p>
              </div>
            </div>
          )}

          {/* Outstanding Summary Card */}
          <Card className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-wider text-[#5B6475]">
                Outstanding Fee Balance
              </p>
              <p className="text-3xl font-bold tabular-nums text-[#05245F] dark:text-white">
                {formatCurrencyInr(due)}
              </p>
              <div className="flex items-center gap-2 flex-wrap pt-1">
                {due > 0 ? (
                  <Badge variant="warning">Pending</Badge>
                ) : (
                  <Badge variant="present">
                    <CheckCircle2 className="h-3 w-3" /> All Clear
                  </Badge>
                )}
                {fees?.due_date && (
                  <span className="text-xs text-[#5B6475]">
                    Due date: {formatIstDate(fees.due_date)}
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              disabled={payMutation.isPending}
              onClick={() => payMutation.mutate()}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#05245F] px-5 py-3 text-sm font-semibold text-white hover:bg-[#0B2A5C] transition-colors cursor-pointer disabled:opacity-60"
            >
              {payMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CreditCard className="h-4 w-4" />
              )}
              {due > 0 ? 'Pay Fee' : 'Open Fee Portal'}
            </button>
          </Card>

          {payMutation.isError && <ErrorBanner error={payMutation.error} />}
          {fallbackLink && (
            <Card className="border-[#DCE8FA] bg-[#EEF3FC]/70 dark:bg-sky-950/30 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="space-y-0.5 text-xs">
                <p className="font-bold text-[#05245F] dark:text-white">
                  {popupBlocked
                    ? 'Popup blocked — click below to open the fee portal'
                    : 'Fee portal opened in a new tab'}
                </p>
                <p className="text-[#5B6475] dark:text-slate-400">
                  One-time ERP link expires automatically for security.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Badge variant={secondsLeft > 20 ? 'info' : 'danger'}>
                  <Clock className="h-3 w-3" />
                  {secondsLeft > 0 ? `${secondsLeft}s` : 'Expired'}
                </Badge>
                {secondsLeft > 0 ? (
                  <a
                    href={fallbackLink.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#05245F] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0B2A5C]"
                  >
                    Click here to continue
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => payMutation.mutate()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE8FA] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#05245F] cursor-pointer"
                  >
                    Retry
                  </button>
                )}
              </div>
            </Card>
          )}
          {fallbackLink && secondsLeft > 0 && (
            <ErpEmbedPanel url={fallbackLink.url} title="CVR Fee Payment Portal" />
          )}

          {/* Fee Breakdown */}
          <Card className="p-0 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E3E8F0] dark:border-slate-800">
              <h2 className="text-sm font-bold text-[#05245F] dark:text-white">
                Fee Breakdown
              </h2>
            </div>
            {(fees?.breakdown || []).length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={<CreditCard className="h-7 w-7" />}
                  title="No line items returned"
                  description="Use Pay Fee / Open Fee Portal above to view full receipts and payment history."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[#E3E8F0] bg-[#F5F7FB] text-left text-xs font-semibold text-[#5B6475] dark:bg-slate-800/50 dark:border-slate-800">
                      <th className="px-5 py-2.5">Fee Head</th>
                      <th className="px-4 py-2.5 text-right">Amount</th>
                      <th className="px-4 py-2.5 text-right">Paid</th>
                      <th className="px-5 py-2.5 text-right">Pending</th>
                    </tr>
                  </thead>
                  <tbody>
                    {fees!.breakdown.map((item, idx) => (
                      <tr
                        key={item.head || item.label || idx}
                        className="border-b border-[#E3E8F0] last:border-b-0 dark:border-slate-800"
                      >
                        <td className="px-5 py-3 font-medium text-[#111827] dark:text-white">
                          {item.head || item.label || 'Fee'}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-[#5B6475]">
                          {typeof item.amount === 'number' ? formatCurrencyInr(item.amount) : '—'}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-[#168B72]">
                          {typeof item.paid === 'number' ? formatCurrencyInr(item.paid) : '—'}
                        </td>
                        <td className="px-5 py-3 text-right tabular-nums font-semibold text-[#05245F] dark:text-white">
                          {typeof item.pending === 'number' ? formatCurrencyInr(item.pending) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
