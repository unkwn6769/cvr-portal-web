import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  FileSpreadsheet,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Badge, Card, EmptyState, ErrorBanner, Skeleton } from '../components/ui';
import { formatIstDate } from '../lib/time';
import { formatCurrencyInr } from '../lib/utils';

type SsoKind = 'fee' | 'certificates' | 'forms';

export function FeesPage() {
  const { repo, activeRoll } = useAuth();
  const [ssoState, setSsoState] = useState<{
    kind: SsoKind;
    url: string;
    expiresAt: number;
  } | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    if (!ssoState) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [ssoState]);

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

  const ssoMutation = useMutation({
    mutationFn: async (kind: SsoKind) => {
      if (kind === 'fee') return { kind, res: await repo.getFeeLink(activeRoll) };
      if (kind === 'certificates') return { kind, res: await repo.getCertificatesLink(activeRoll) };
      return { kind, res: await repo.getFormsLink(activeRoll) };
    },
    onSuccess: ({ kind, res }) => {
      setSsoState({
        kind,
        url: res.url,
        expiresAt: Date.now() + (res.expires_in || 120) * 1000,
      });
      setNowMs(Date.now());
    },
  });

  const secondsLeft = ssoState
    ? Math.max(0, Math.floor((ssoState.expiresAt - nowMs) / 1000))
    : 0;

  const fees = feesQuery.data;
  const due = fees?.outstanding_amount ?? 0;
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
              disabled={ssoMutation.isPending}
              onClick={() => ssoMutation.mutate('fee')}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#05245F] px-5 py-3 text-sm font-semibold text-white hover:bg-[#0B2A5C] transition-colors cursor-pointer disabled:opacity-60"
            >
              {ssoMutation.isPending && ssoMutation.variables === 'fee' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CreditCard className="h-4 w-4" />
              )}
              Open Fee Portal
            </button>
          </Card>

          {/* On-demand 120s SSO link result */}
          {ssoMutation.isError && <ErrorBanner error={ssoMutation.error} />}
          {ssoState && (
            <Card className="border-[#DCE8FA] bg-[#EEF3FC]/70 dark:bg-sky-950/30 space-y-3">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <p className="text-sm font-bold text-[#05245F] dark:text-white">
                    {ssoState.kind === 'fee'
                      ? 'Fee Payment SSO Link Ready'
                      : ssoState.kind === 'certificates'
                        ? 'Certificates Portal SSO Link Ready'
                        : 'Forms Portal SSO Link Ready'}
                  </p>
                  <p className="text-xs text-[#5B6475] dark:text-slate-400">
                    One-time ERP link. Expires automatically for security.
                  </p>
                </div>
                <Badge variant={secondsLeft > 20 ? 'info' : 'danger'}>
                  <Clock className="h-3 w-3" />
                  {secondsLeft > 0 ? `${secondsLeft}s left` : 'Expired'}
                </Badge>
              </div>
              {secondsLeft > 0 ? (
                <a
                  href={ssoState.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#05245F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B2A5C]"
                >
                  Continue to ERP
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => ssoMutation.mutate(ssoState.kind)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE8FA] bg-white px-4 py-2 text-xs font-semibold text-[#05245F] cursor-pointer"
                >
                  Generate fresh link
                </button>
              )}
            </Card>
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
                  description="Open the Fee Portal above to view full receipts and payment history."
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

          {/* Other ERP SSO Launchers */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              disabled={ssoMutation.isPending}
              onClick={() => ssoMutation.mutate('certificates')}
              className="cvr-card p-4 flex items-center gap-3 text-left hover:border-[#DCE8FA] transition-colors cursor-pointer"
            >
              <div className="cvr-tile h-11 w-11 shrink-0 flex items-center justify-center text-[#05245F]">
                <Award className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-[#111827] dark:text-white">Certificates</p>
                <p className="text-xs text-[#5B6475]">Bonafide &amp; official requests</p>
              </div>
              <ExternalLink className="h-4 w-4 text-[#8A94A6]" />
            </button>

            <button
              type="button"
              disabled={ssoMutation.isPending}
              onClick={() => ssoMutation.mutate('forms')}
              className="cvr-card p-4 flex items-center gap-3 text-left hover:border-[#DCE8FA] transition-colors cursor-pointer"
            >
              <div className="cvr-tile h-11 w-11 shrink-0 flex items-center justify-center text-[#05245F]">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-[#111827] dark:text-white">Forms &amp; Applications</p>
                <p className="text-xs text-[#5B6475]">ERP student services</p>
              </div>
              <ExternalLink className="h-4 w-4 text-[#8A94A6]" />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
