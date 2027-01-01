import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Loader2, Plus, Utensils } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  Badge,
  Card,
  EmptyState,
  ErrorBanner,
  PolicyDisabledCard,
  SegmentedTabs,
  Skeleton,
} from '../components/ui';

type HostelTab = 'overview' | 'menu' | 'passes';

export function HostelPage() {
  const { repo, activeRoll } = useAuth();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<HostelTab>('overview');
  const [passReason, setPassReason] = useState('');
  const [passFrom, setPassFrom] = useState('');
  const [passTo, setPassTo] = useState('');

  const featuresQuery = useQuery({
    queryKey: ['features'],
    queryFn: () => repo.getFeatures(),
  });

  const enabled = featuresQuery.data?.hostel !== false;

  const infoQuery = useQuery({
    queryKey: ['hostel-info', activeRoll],
    queryFn: () => repo.getHostelInfo(activeRoll),
    enabled: Boolean(activeRoll) && enabled,
  });

  const menuQuery = useQuery({
    queryKey: ['hostel-menu', activeRoll],
    queryFn: () => repo.getHostelMenu(activeRoll),
    enabled: Boolean(activeRoll) && enabled && tab === 'menu',
  });

  const passesQuery = useQuery({
    queryKey: ['hostel-passes', activeRoll],
    queryFn: () => repo.getHostelPasses(activeRoll),
    enabled: Boolean(activeRoll) && enabled && tab === 'passes',
  });

  const createPassMutation = useMutation({
    mutationFn: () =>
      repo.createHostelPass(activeRoll, {
        from_date: passFrom,
        to_date: passTo,
        reason: passReason.trim(),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hostel-passes', activeRoll] });
      setPassFrom('');
      setPassTo('');
      setPassReason('');
    },
  });

  if (featuresQuery.isLoading) {
    return (
      <div className="max-w-2xl mx-auto">
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (!enabled) {
    return (
      <div className="max-w-2xl mx-auto">
        <PolicyDisabledCard
          feature="hostel"
          title="Hostel Module Unavailable"
          description="Hostel attendance, mess menu, and out-pass features are currently disabled upstream."
        />
      </div>
    );
  }

  const info = (infoQuery.data || {}) as Record<string, unknown>;
  const passes = Array.isArray(passesQuery.data)
    ? (passesQuery.data as Array<Record<string, unknown>>)
    : Array.isArray((passesQuery.data as Record<string, unknown>)?.passes)
      ? (((passesQuery.data as Record<string, unknown>).passes) as Array<Record<string, unknown>>)
      : [];

  return (
    <div className="space-y-5 max-w-2xl mx-auto">
      <SegmentedTabs<HostelTab>
        options={[
          { id: 'overview', label: 'Overview' },
          { id: 'menu', label: 'Mess Menu' },
          { id: 'passes', label: 'Out-Passes' },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === 'overview' && (
        infoQuery.isLoading ? (
          <Skeleton className="h-40 w-full" />
        ) : infoQuery.isError ? (
          <ErrorBanner error={infoQuery.error} onRetry={() => infoQuery.refetch()} />
        ) : Object.keys(info).length === 0 ? (
          <EmptyState
            icon={<Building2 className="h-8 w-8" />}
            title="No hostel allocation found"
            description="Day scholars or unassigned students do not have hostel room details."
          />
        ) : (
          <Card className="space-y-2.5 text-sm">
            {Object.entries(info).map(([k, v]) => (
              <div
                key={k}
                className="flex items-center justify-between border-b border-[#E3E8F0] last:border-b-0 pb-2 last:pb-0 dark:border-slate-800"
              >
                <span className="text-xs text-[#5B6475] capitalize">
                  {k.replace(/_/g, ' ')}
                </span>
                <span className="font-medium text-[#111827] dark:text-white">
                  {typeof v === 'object' ? JSON.stringify(v) : String(v ?? '—')}
                </span>
              </div>
            ))}
          </Card>
        )
      )}

      {tab === 'menu' && (
        menuQuery.isLoading ? (
          <Skeleton className="h-40 w-full" />
        ) : menuQuery.isError ? (
          <ErrorBanner error={menuQuery.error} onRetry={() => menuQuery.refetch()} />
        ) : !menuQuery.data ? (
          <EmptyState
            icon={<Utensils className="h-8 w-8" />}
            title="Mess menu unavailable"
            description="Check back once the hostel committee publishes this week's menu."
          />
        ) : (
          <Card className="p-4">
            <pre className="text-xs overflow-auto text-[#1F2A44] dark:text-slate-300">
              {JSON.stringify(menuQuery.data, null, 2)}
            </pre>
          </Card>
        )
      )}

      {tab === 'passes' && (
        <div className="space-y-4">
          <Card className="space-y-3">
            <h3 className="text-sm font-bold text-[#05245F] dark:text-white flex items-center gap-1.5">
              <Plus className="h-4 w-4" /> Request Out-Pass
            </h3>
            {createPassMutation.isError && <ErrorBanner error={createPassMutation.error} />}
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                createPassMutation.mutate();
              }}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="date"
                  required
                  value={passFrom}
                  onChange={(e) => setPassFrom(e.target.value)}
                  className="rounded-xl border border-[#E6EBF2] bg-white px-3 py-2 text-sm text-[#111827] dark:bg-slate-900 dark:border-slate-700 dark:text-white"
                />
                <input
                  type="date"
                  required
                  value={passTo}
                  onChange={(e) => setPassTo(e.target.value)}
                  className="rounded-xl border border-[#E6EBF2] bg-white px-3 py-2 text-sm text-[#111827] dark:bg-slate-900 dark:border-slate-700 dark:text-white"
                />
              </div>
              <input
                type="text"
                required
                value={passReason}
                onChange={(e) => setPassReason(e.target.value)}
                placeholder="Reason for out-pass"
                className="w-full rounded-xl border border-[#E6EBF2] bg-white px-3 py-2 text-sm text-[#111827] dark:bg-slate-900 dark:border-slate-700 dark:text-white"
              />
              <button
                type="submit"
                disabled={createPassMutation.isPending}
                className="inline-flex items-center gap-2 rounded-xl bg-[#05245F] px-4 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
              >
                {createPassMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Submit Out-Pass
              </button>
            </form>
          </Card>

          {passesQuery.isLoading ? (
            <Skeleton className="h-28 w-full" />
          ) : passesQuery.isError ? (
            <ErrorBanner error={passesQuery.error} />
          ) : passes.length === 0 ? (
            <EmptyState
              icon={<Building2 className="h-7 w-7" />}
              title="No out-passes requested"
            />
          ) : (
            <div className="space-y-2.5">
              {passes.map((p, idx) => (
                <Card key={idx} className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#111827] dark:text-white">
                      {String(p.reason || 'Out-Pass')}
                    </p>
                    <p className="text-xs text-[#5B6475] tabular-nums">
                      {String(p.from_date || '')} → {String(p.to_date || '')}
                    </p>
                  </div>
                  <Badge variant="info">{String(p.status || 'Pending')}</Badge>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
