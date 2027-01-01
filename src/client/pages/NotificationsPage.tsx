import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bell, CalendarCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatDateTime } from '../lib/time';
import { Badge, Card, EmptyState, ErrorBanner, PageHeader, Skeleton, StatusNotice } from '../components/ui';

export function NotificationsPage() {
  const { repo } = useAuth();

  const notificationsQ = useQuery({
    queryKey: ['notifications'],
    queryFn: () => repo.getNotifications(50),
  });

  const grouped = useMemo(() => {
    const map = new Map<string, NonNullable<typeof notificationsQ.data>>();
    for (const item of notificationsQ.data || []) {
      const dayKey = (item.date || item.created_at || 'Other').slice(0, 10);
      const list = map.get(dayKey) || [];
      list.push(item);
      map.set(dayKey, list);
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [notificationsQ.data]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications & Alerts"
        subtitle="Latest 50 portal notifications grouped by day."
        action={
          <Link
            to="/attendance"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <CalendarCheck className="h-4 w-4 text-sky-500" />
            Daily Attendance
          </Link>
        }
      />

      <StatusNotice tone="info" title="Absence alert reconciliation">
        Upstream notification feeds can omit older recorded absences. Always cross-check the Daily
        Attendance tab for the authoritative period-by-period record.
      </StatusNotice>

      {notificationsQ.isLoading ? (
        <Skeleton className="h-64" />
      ) : notificationsQ.error ? (
        <ErrorBanner error={notificationsQ.error} onRetry={() => notificationsQ.refetch()} />
      ) : grouped.length === 0 ? (
        <EmptyState icon={<Bell className="h-7 w-7" />} title="No notifications yet" />
      ) : (
        <div className="space-y-5">
          {grouped.map(([day, items]) => (
            <div key={day} className="space-y-2.5">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">{day}</h2>
              {items.map((item) => (
                <Card key={String(item.id)} className="flex items-start justify-between gap-4 py-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Badge variant={item.type.toLowerCase().includes('absen') ? 'danger' : 'info'}>
                        {item.type}
                      </Badge>
                      {!item.read && <Badge variant="warning">Unread</Badge>}
                    </div>
                    <p className="text-sm font-semibold">{item.title || 'Portal Alert'}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {item.message || item.body}
                    </p>
                  </div>
                  <span className="text-[11px] text-slate-400 shrink-0">
                    {formatDateTime(item.created_at)}
                  </span>
                </Card>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
