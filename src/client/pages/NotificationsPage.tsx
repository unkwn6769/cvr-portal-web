import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bell, BellRing, CalendarCheck, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatDateTime } from '../lib/time';
import { Badge, Card, EmptyState, ErrorBanner, PageHeader, Skeleton, StatusNotice } from '../components/ui';

type PermStatus = 'granted' | 'denied' | 'unsupported';

export function NotificationsPage() {
  const { repo } = useAuth();
  const hasNativeAlerts =
    typeof window !== 'undefined' &&
    typeof window.CVRNative?.getNotificationPermissionStatus === 'function';

  const [permStatus, setPermStatus] = useState<PermStatus>(() =>
    hasNativeAlerts ? window.CVRNative?.getNotificationPermissionStatus?.() || 'unsupported' : 'unsupported'
  );
  const [alertsEnabled, setAlertsEnabled] = useState<boolean>(() =>
    hasNativeAlerts ? Boolean(window.CVRNative?.isBackgroundAlertsEnabled?.()) : false
  );
  const [checkNotice, setCheckNotice] = useState<string | null>(null);
  const [requestedOnce, setRequestedOnce] = useState(false);

  const syncNativeAlertState = () => {
    if (!hasNativeAlerts) return;
    setPermStatus(window.CVRNative?.getNotificationPermissionStatus?.() || 'unsupported');
    setAlertsEnabled(Boolean(window.CVRNative?.isBackgroundAlertsEnabled?.()));
  };

  useEffect(() => {
    if (!hasNativeAlerts) return;
    syncNativeAlertState();

    const onPermission = (event: Event) => {
      const detail = (event as CustomEvent<{ granted?: boolean }>).detail;
      if (typeof detail?.granted === 'boolean') {
        setPermStatus(detail.granted ? 'granted' : 'denied');
        setAlertsEnabled(Boolean(window.CVRNative?.isBackgroundAlertsEnabled?.()));
      } else {
        syncNativeAlertState();
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncNativeAlertState();
      }
    };

    window.addEventListener('cvr-notification-permission', onPermission);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('cvr-notification-permission', onPermission);
      document.removeEventListener('visibilitychange', onVisibility);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasNativeAlerts]);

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

  const handleEnableAlerts = () => {
    setCheckNotice(null);
    if (requestedOnce && permStatus === 'denied' && window.CVRNative?.openAppNotificationSettings) {
      window.CVRNative.openAppNotificationSettings();
      return;
    }
    setRequestedOnce(true);
    window.CVRNative?.requestNotificationPermission?.();
  };

  const handleToggleAlerts = () => {
    const next = !alertsEnabled;
    window.CVRNative?.setBackgroundAlertsEnabled?.(next);
    setAlertsEnabled(next);
    setCheckNotice(next ? 'Background alerts turned on.' : 'Background alerts paused.');
  };

  const handleCheckNow = () => {
    window.CVRNative?.checkNotificationsNow?.();
    setCheckNotice('Background check queued.');
    window.setTimeout(() => setCheckNotice(null), 4000);
  };

  const handleSendTest = () => {
    const ok = Boolean(window.CVRNative?.sendTestNotification?.());
    setCheckNotice(
      ok ? 'Test notification sent.' : 'Notifications are blocked in Android Settings.'
    );
    window.setTimeout(() => setCheckNotice(null), 4000);
  };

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

      {hasNativeAlerts && permStatus !== 'unsupported' && (
        <Card className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <BellRing className="h-5 w-5 text-[#05245F] dark:text-sky-300 shrink-0 mt-0.5" />
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm font-semibold text-[#111827] dark:text-white">
                Background Alerts
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {permStatus === 'denied'
                  ? 'Allow Android notifications to get alerted for new app updates and portal notices.'
                  : alertsEnabled
                    ? 'Checks for new portal notices and app updates every 30 minutes.'
                    : 'Paused. Turn on to receive background alerts while the app is closed.'}
              </p>
              {checkNotice && (
                <p className="text-[11px] font-medium text-[#05245F] dark:text-sky-300">
                  {checkNotice}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {permStatus === 'denied' ? (
              <button
                type="button"
                onClick={handleEnableAlerts}
                className="rounded-xl bg-[#05245F] hover:bg-[#0A4AA8] text-white px-3.5 py-2 text-xs font-bold cursor-pointer transition-colors"
              >
                Enable Alerts
              </button>
            ) : (
              <>
                {typeof window.CVRNative?.sendTestNotification === 'function' && (
                  <button
                    type="button"
                    onClick={handleSendTest}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#DCE8FA] bg-[#F5F8FD] dark:bg-slate-800 hover:bg-[#E8EEF9] dark:hover:bg-slate-700 text-[#05245F] dark:text-sky-300 px-3 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    <BellRing className="h-3.5 w-3.5" />
                    Send Test
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCheckNow}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Check Now
                </button>
                <button
                  type="button"
                  onClick={handleToggleAlerts}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                    alertsEnabled
                      ? 'bg-[#E8EEF9] text-[#05245F] hover:bg-[#DCE8FA]'
                      : 'bg-[#05245F] text-white hover:bg-[#0A4AA8]'
                  }`}
                >
                  {alertsEnabled ? 'On' : 'Off'}
                </button>
              </>
            )}
          </div>
        </Card>
      )}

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
