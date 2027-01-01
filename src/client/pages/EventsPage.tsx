import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Calendar, CheckCircle2, MapPin, Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatShortDate } from '../lib/time';
import { safeProxyFileUrl } from '../lib/utils';
import { Badge, Card, EmptyState, ErrorBanner, PageHeader, Skeleton } from '../components/ui';

export function EventsPage() {
  const { repo, activeRoll } = useAuth();
  const [query, setQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [modeFilter, setModeFilter] = useState('ALL');

  const eventsQ = useQuery({
    queryKey: ['events'],
    queryFn: () => repo.getEvents(),
  });

  const registeredQ = useQuery({
    queryKey: ['events-registered', activeRoll],
    queryFn: () => repo.getRegisteredEvents(activeRoll),
    enabled: Boolean(activeRoll),
  });

  const registeredSet = useMemo(
    () => new Set((registeredQ.data || []).map((id) => String(id))),
    [registeredQ.data]
  );

  const departments = useMemo(() => {
    const s = new Set<string>();
    for (const ev of eventsQ.data || []) if (ev.department) s.add(ev.department);
    return ['ALL', ...Array.from(s).sort()];
  }, [eventsQ.data]);

  const modes = useMemo(() => {
    const s = new Set<string>();
    for (const ev of eventsQ.data || []) if (ev.mode) s.add(ev.mode);
    return ['ALL', ...Array.from(s).sort()];
  }, [eventsQ.data]);

  const titleCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const ev of eventsQ.data || []) {
      const k = ev.title.trim().toLowerCase();
      map.set(k, (map.get(k) || 0) + 1);
    }
    return map;
  }, [eventsQ.data]);

  const filteredEvents = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (eventsQ.data || []).filter((ev) => {
      if (deptFilter !== 'ALL' && ev.department !== deptFilter) return false;
      if (modeFilter !== 'ALL' && ev.mode !== modeFilter) return false;
      if (!q) return true;
      return (
        ev.title.toLowerCase().includes(q) ||
        ev.description.toLowerCase().includes(q) ||
        ev.venue.toLowerCase().includes(q)
      );
    });
  }, [eventsQ.data, query, deptFilter, modeFilter]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Campus Events"
        subtitle="Workshops, hackathons, and fests with registration tracking and anomaly checks."
      />

      <Card className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search events or venue…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-9 pr-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>
        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-medium"
        >
          {departments.map((d) => (
            <option key={d} value={d}>{d === 'ALL' ? 'All Departments' : d}</option>
          ))}
        </select>
        <select
          value={modeFilter}
          onChange={(e) => setModeFilter(e.target.value)}
          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-medium"
        >
          {modes.map((m) => (
            <option key={m} value={m}>{m === 'ALL' ? 'All Modes' : m}</option>
          ))}
        </select>
      </Card>

      {eventsQ.isLoading ? (
        <Skeleton className="h-64" />
      ) : eventsQ.error ? (
        <ErrorBanner error={eventsQ.error} onRetry={() => eventsQ.refetch()} />
      ) : filteredEvents.length === 0 ? (
        <EmptyState title="No events match your filters" />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredEvents.map((ev) => {
            const isRegistered = registeredSet.has(String(ev.id));
            const isDuplicate = (titleCounts.get(ev.title.trim().toLowerCase()) || 0) > 1;
            const invertedWindow =
              Boolean(ev.registration_start && ev.registration_end) &&
              Date.parse(ev.registration_start!) > Date.parse(ev.registration_end!);
            const safeBanner = safeProxyFileUrl(ev.banner_url);

            return (
              <Card key={String(ev.id)} className="flex flex-col gap-3 p-0 overflow-hidden">
                {safeBanner ? (
                  <img
                    src={safeBanner}
                    alt={ev.title}
                    className="h-36 w-full object-cover bg-slate-100 dark:bg-slate-800"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.display = 'none';
                    }}
                  />
                ) : (
                  <div className="h-24 w-full bg-gradient-to-br from-sky-600/15 via-indigo-500/10 to-slate-200/40 dark:from-sky-900/40 dark:via-indigo-950/30 dark:to-slate-900 px-5 flex items-end pb-3">
                    <Badge variant="neutral">{ev.department || 'Campus'}</Badge>
                  </div>
                )}

                <div className="px-5 pb-5 pt-2 flex-1 flex flex-col gap-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {ev.mode && <Badge variant="info">{ev.mode}</Badge>}
                    {isRegistered && (
                      <Badge variant="success">
                        <CheckCircle2 className="h-3 w-3" /> Registered
                      </Badge>
                    )}
                    {isDuplicate && (
                      <Badge variant="warning">
                        <AlertTriangle className="h-3 w-3" /> Duplicate title
                      </Badge>
                    )}
                    {invertedWindow && (
                      <Badge variant="danger">
                        <AlertTriangle className="h-3 w-3" /> Window inverted
                      </Badge>
                    )}
                  </div>

                  <h3 className="font-bold text-base">{ev.title}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 flex-1">
                    {ev.description}
                  </p>

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    <p className="inline-flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-slate-400" />
                      {formatShortDate(ev.start_date)}
                      {ev.end_date && ` – ${formatShortDate(ev.end_date)}`}
                    </p>
                    {ev.venue && (
                      <p className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-slate-400" />
                        {ev.venue}
                      </p>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
