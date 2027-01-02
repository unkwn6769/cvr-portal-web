import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  RotateCcw,
  Search,
  Settings,
  Users,
  X,
} from 'lucide-react';
import type { CampusEvent } from '../../shared/schemas';
import { useAuth } from '../context/AuthContext';
import { formatShortDate } from '../lib/time';
import { safeProxyFileUrl } from '../lib/utils';
import { Badge, Card, EmptyState, ErrorBanner, PageHeader, Skeleton } from '../components/ui';

function safeExternalUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function formatEventTimeRange(startTime?: string | null, endTime?: string | null): string | null {
  if (!startTime && !endTime) return null;
  if (startTime && endTime) return `${startTime} – ${endTime}`;
  return startTime || endTime || null;
}

export function EventsPage() {
  const { repo, activeRoll } = useAuth();
  const [query, setQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [modeFilter, setModeFilter] = useState('ALL');
  const [selectedEvent, setSelectedEvent] = useState<CampusEvent | null>(null);

  const eventsQ = useQuery({
    queryKey: ['events'],
    queryFn: () => repo.getEvents(),
  });

  const registeredQ = useQuery({
    queryKey: ['events-registered', activeRoll],
    queryFn: () => repo.getRegisteredEvents(activeRoll),
    enabled: Boolean(activeRoll),
  });

  useEffect(() => {
    if (!selectedEvent) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedEvent(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedEvent]);

  const rawEvents = eventsQ.data || [];
  const hasActiveFilters = query.trim() !== '' || deptFilter !== 'ALL' || modeFilter !== 'ALL';

  const resetFilters = () => {
    setQuery('');
    setDeptFilter('ALL');
    setModeFilter('ALL');
  };

  const registeredSet = useMemo(
    () => new Set((registeredQ.data || []).map((id) => String(id))),
    [registeredQ.data]
  );

  const departments = useMemo(() => {
    const s = new Set<string>();
    for (const ev of rawEvents) if (ev.department) s.add(ev.department);
    return ['ALL', ...Array.from(s).sort()];
  }, [rawEvents]);

  const modes = useMemo(() => {
    const s = new Set<string>();
    for (const ev of rawEvents) if (ev.mode) s.add(ev.mode);
    return ['ALL', ...Array.from(s).sort()];
  }, [rawEvents]);

  const titleCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const ev of rawEvents) {
      const k = ev.title.trim().toLowerCase();
      map.set(k, (map.get(k) || 0) + 1);
    }
    return map;
  }, [rawEvents]);

  const filteredEvents = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rawEvents.filter((ev) => {
      if (deptFilter !== 'ALL' && ev.department !== deptFilter) return false;
      if (modeFilter !== 'ALL' && ev.mode !== modeFilter) return false;
      if (!q) return true;
      return (
        ev.title.toLowerCase().includes(q) ||
        ev.description.toLowerCase().includes(q) ||
        ev.venue.toLowerCase().includes(q) ||
        (ev.code || '').toLowerCase().includes(q)
      );
    });
  }, [rawEvents, query, deptFilter, modeFilter]);

  const selectedIsRegistered = selectedEvent
    ? registeredSet.has(String(selectedEvent.id))
    : false;
  const selectedIsDuplicate = selectedEvent
    ? (titleCounts.get(selectedEvent.title.trim().toLowerCase()) || 0) > 1
    : false;
  const selectedInvertedWindow = selectedEvent
    ? Boolean(selectedEvent.registration_start && selectedEvent.registration_end) &&
      Date.parse(selectedEvent.registration_start!) >
        Date.parse(selectedEvent.registration_end!)
    : false;
  const selectedBanner = selectedEvent ? safeProxyFileUrl(selectedEvent.banner_url) : null;
  const selectedRegUrl = selectedEvent ? safeExternalUrl(selectedEvent.registration_url) : null;
  const selectedTimeRange = selectedEvent
    ? formatEventTimeRange(selectedEvent.start_time, selectedEvent.end_time)
    : null;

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
            placeholder="Search events, code, or venue…"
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
            <option key={d} value={d}>
              {d === 'ALL' ? 'All Departments' : d}
            </option>
          ))}
        </select>
        <select
          value={modeFilter}
          onChange={(e) => setModeFilter(e.target.value)}
          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-medium"
        >
          {modes.map((m) => (
            <option key={m} value={m}>
              {m === 'ALL' ? 'All Modes' : m}
            </option>
          ))}
        </select>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Filters
          </button>
        )}
      </Card>

      {eventsQ.isLoading ? (
        <Skeleton className="h-64" />
      ) : eventsQ.error ? (
        <ErrorBanner error={eventsQ.error} onRetry={() => eventsQ.refetch()} />
      ) : rawEvents.length === 0 ? (
        <div className="space-y-3">
          <EmptyState
            title="No campus events returned"
            description="The CVR events endpoint returned zero records right now."
          />
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6EBF2] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-[#1F2A44] dark:text-slate-200 hover:bg-[#F5F7FB] dark:hover:bg-slate-800 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Filters
            </button>
            <button
              type="button"
              onClick={() => eventsQ.refetch()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#05245F] hover:bg-[#0B2A5C] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              Retry
            </button>
            <Link
              to="/settings"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6EBF2] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-[#05245F] dark:text-sky-300 hover:bg-[#E8EEF9]/60 dark:hover:bg-slate-800"
            >
              <Settings className="h-3.5 w-3.5" />
              Settings → Diagnostics
            </Link>
          </div>
        </div>
      ) : filteredEvents.length === 0 ? (
        <div className="space-y-3">
          <EmptyState
            title="No events match your filters"
            description={`Showing 0 of ${rawEvents.length} loaded events. Try clearing your search or dropdown filters.`}
          />
          <div className="flex justify-center">
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#05245F] hover:bg-[#0B2A5C] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Filters
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredEvents.map((ev) => {
            const isRegistered = registeredSet.has(String(ev.id));
            const isDuplicate = (titleCounts.get(ev.title.trim().toLowerCase()) || 0) > 1;
            const invertedWindow =
              Boolean(ev.registration_start && ev.registration_end) &&
              Date.parse(ev.registration_start!) > Date.parse(ev.registration_end!);
            const safeBanner = safeProxyFileUrl(ev.banner_url);
            const regUrl = safeExternalUrl(ev.registration_url);
            const timeRange = formatEventTimeRange(ev.start_time, ev.end_time);

            return (
              <div
                key={String(ev.id)}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedEvent(ev)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedEvent(ev);
                  }
                }}
                className="flex flex-col gap-3 p-0 overflow-hidden rounded-2xl border border-[#E6EBF2] dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm cursor-pointer text-left transition-shadow hover:shadow-md focus:outline-none focus:ring-2 focus:ring-[#0A4AA8]"
              >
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
                    {ev.is_open === true && <Badge variant="success">Open</Badge>}
                    {ev.is_open === false && <Badge variant="neutral">Closed</Badge>}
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

                  <h3 className="font-bold text-base text-[#05245F] dark:text-white">
                    {ev.title}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 flex-1">
                    {ev.description || 'Click to view event details.'}
                  </p>

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-end justify-between gap-3">
                    <div className="space-y-1 text-xs text-slate-600 dark:text-slate-300 min-w-0">
                      <p className="inline-flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        <span className="tabular-nums">
                          {ev.start_date ? formatShortDate(ev.start_date) : 'TBA'}
                          {ev.end_date && ev.end_date !== ev.start_date
                            ? ` – ${formatShortDate(ev.end_date)}`
                            : ''}
                          {timeRange ? ` · ${timeRange}` : ''}
                        </span>
                      </p>
                      {ev.venue && (
                        <p className="flex items-center gap-1.5 truncate">
                          <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{ev.venue}</span>
                        </p>
                      )}
                    </div>

                    {regUrl && (
                      <a
                        href={regUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#05245F] hover:bg-[#0B2A5C] px-3 py-1.5 text-xs font-semibold text-white shrink-0"
                      >
                        Register
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Event Detail Modal */}
      {selectedEvent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
          onClick={() => setSelectedEvent(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="event-detail-title"
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-[#E6EBF2] dark:border-slate-800 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {selectedBanner ? (
              <div className="relative">
                <img
                  src={selectedBanner}
                  alt={selectedEvent.title}
                  className="h-56 w-full object-cover bg-slate-100 dark:bg-slate-800"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = 'none';
                  }}
                />
                <button
                  type="button"
                  onClick={() => setSelectedEvent(null)}
                  aria-label="Close event details"
                  className="absolute top-3 right-3 rounded-full bg-slate-900/70 hover:bg-slate-900 p-1.5 text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between px-6 pt-5 pb-3 border-b border-[#E3E8F0] dark:border-slate-800">
                <Badge variant="neutral">{selectedEvent.department || 'Campus'}</Badge>
                <button
                  type="button"
                  onClick={() => setSelectedEvent(null)}
                  aria-label="Close event details"
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            <div className="p-6 space-y-5">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {selectedEvent.code && <Badge variant="neutral">{selectedEvent.code}</Badge>}
                  {selectedEvent.department && (
                    <Badge variant="neutral">{selectedEvent.department}</Badge>
                  )}
                  {selectedEvent.mode && <Badge variant="info">{selectedEvent.mode}</Badge>}
                  {selectedEvent.is_open === true && <Badge variant="success">Open</Badge>}
                  {selectedEvent.is_open === false && <Badge variant="neutral">Closed</Badge>}
                  {selectedIsRegistered ? (
                    <Badge variant="success">
                      <CheckCircle2 className="h-3 w-3" /> Registered
                    </Badge>
                  ) : (
                    <Badge variant="neutral">Not registered</Badge>
                  )}
                  {selectedIsDuplicate && (
                    <Badge variant="warning">
                      <AlertTriangle className="h-3 w-3" /> Duplicate title
                    </Badge>
                  )}
                  {selectedInvertedWindow && (
                    <Badge variant="danger">
                      <AlertTriangle className="h-3 w-3" /> Registration window inverted
                    </Badge>
                  )}
                </div>

                <h2
                  id="event-detail-title"
                  className="text-xl font-bold text-[#05245F] dark:text-white"
                >
                  {selectedEvent.title}
                </h2>
              </div>

              {selectedEvent.description && (
                <p className="text-sm text-[#1F2A44] dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                  {selectedEvent.description}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs rounded-2xl border border-[#E6EBF2] dark:border-slate-800 bg-[#F5F7FB]/70 dark:bg-slate-800/50 p-4">
                <div className="space-y-1">
                  <p className="text-[#5B6475] font-medium inline-flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5" /> Event Dates
                  </p>
                  <p className="font-semibold text-[#111827] dark:text-white tabular-nums">
                    {selectedEvent.start_date ? formatShortDate(selectedEvent.start_date) : 'TBA'}
                    {selectedEvent.end_date && selectedEvent.end_date !== selectedEvent.start_date
                      ? ` – ${formatShortDate(selectedEvent.end_date)}`
                      : ''}
                    {selectedTimeRange ? ` · ${selectedTimeRange}` : ''}
                  </p>
                </div>

                <div className="space-y-1">
                  <p className="text-[#5B6475] font-medium inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5" /> Venue
                  </p>
                  <p className="font-semibold text-[#111827] dark:text-white">
                    {selectedEvent.venue || '—'}
                  </p>
                </div>

                {(selectedEvent.audience || selectedEvent.association) && (
                  <div className="space-y-1">
                    <p className="text-[#5B6475] font-medium inline-flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5" /> Audience / Association
                    </p>
                    <p className="font-semibold text-[#111827] dark:text-white">
                      {[selectedEvent.audience, selectedEvent.association]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                )}

                {((selectedEvent.capacity !== null && selectedEvent.capacity !== undefined) ||
                  selectedEvent.requires_approval !== null) && (
                  <div className="space-y-1">
                    <p className="text-[#5B6475] font-medium">Registration Policy</p>
                    <p className="font-semibold text-[#111827] dark:text-white tabular-nums">
                      {[
                        selectedEvent.capacity !== null && selectedEvent.capacity !== undefined
                          ? `Capacity: ${selectedEvent.capacity}`
                          : null,
                        selectedEvent.requires_approval === true
                          ? 'Approval required'
                          : selectedEvent.requires_approval === false
                            ? 'Open entry'
                            : null,
                      ]
                        .filter(Boolean)
                        .join(' · ') || '—'}
                    </p>
                  </div>
                )}

                {(selectedEvent.registration_start || selectedEvent.registration_end) && (
                  <div className="space-y-1 sm:col-span-2 pt-2 border-t border-[#E3E8F0] dark:border-slate-700">
                    <p className="text-[#5B6475] font-medium inline-flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5" /> Registration Window
                    </p>
                    <p className="font-semibold text-[#111827] dark:text-white tabular-nums">
                      {selectedEvent.registration_start
                        ? formatShortDate(selectedEvent.registration_start)
                        : '—'}{' '}
                      –{' '}
                      {selectedEvent.registration_end
                        ? formatShortDate(selectedEvent.registration_end)
                        : '—'}
                    </p>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#E3E8F0] dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setSelectedEvent(null)}
                  className="rounded-xl border border-[#E6EBF2] dark:border-slate-700 px-4 py-2 text-xs font-semibold text-[#1F2A44] dark:text-slate-200 hover:bg-[#F5F7FB] dark:hover:bg-slate-800 cursor-pointer"
                >
                  Close
                </button>
                {selectedRegUrl ? (
                  <a
                    href={selectedRegUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#05245F] hover:bg-[#0B2A5C] px-4 py-2 text-xs font-semibold text-white"
                  >
                    Register
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ) : (
                  <Badge variant="neutral">No registration link provided</Badge>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
