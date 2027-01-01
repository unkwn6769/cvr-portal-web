import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, Download, FileText, Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatFileSize, safeProxyFileUrl } from '../lib/utils';
import { formatShortDate } from '../lib/time';
import { Badge, Card, EmptyState, ErrorBanner, PageHeader, Skeleton } from '../components/ui';

export function ResourcesPage() {
  const { repo, activeRoll } = useAuth();
  const [query, setQuery] = useState('');
  const [regFilter, setRegFilter] = useState('ALL');

  const filesQ = useQuery({
    queryKey: ['course-files', activeRoll],
    queryFn: () => repo.getCourseFiles(activeRoll),
    enabled: Boolean(activeRoll),
  });

  const pyqQ = useQuery({
    queryKey: ['pyq', activeRoll],
    queryFn: () => repo.getPyq(activeRoll),
    enabled: Boolean(activeRoll),
  });

  const regulationsQ = useQuery({
    queryKey: ['regulations', activeRoll],
    queryFn: () => repo.getRegulations(activeRoll),
    enabled: Boolean(activeRoll),
  });

  const regulationsList = useMemo(() => {
    const set = new Set<string>();
    for (const f of filesQ.data || []) {
      if (f.regulation) set.add(f.regulation);
    }
    return ['ALL', ...Array.from(set).sort()];
  }, [filesQ.data]);

  const filteredFiles = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (filesQ.data || []).filter((f) => {
      if (regFilter !== 'ALL' && f.regulation !== regFilter) return false;
      if (!q) return true;
      return (
        f.title.toLowerCase().includes(q) ||
        f.course_code.toLowerCase().includes(q) ||
        f.course_name.toLowerCase().includes(q)
      );
    });
  }, [filesQ.data, query, regFilter]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Resources"
        subtitle="Course files, previous year question papers (PYQ), and academic regulations."
      />

      {/* Regulations */}
      {regulationsQ.data && regulationsQ.data.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {regulationsQ.data.map((reg) => (
            <Card key={String(reg.id)} className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <p className="font-bold text-sm">{reg.title}</p>
                <Badge variant="info">{reg.id}</Badge>
              </div>
              {reg.description && (
                <p className="text-xs text-slate-500 dark:text-slate-400">{reg.description}</p>
              )}
            </Card>
          ))}
        </div>
      )}

      {/* Course Files */}
      <Card className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold">Course Files</h2>
            <p className="text-[11px] text-slate-500">
              Note: upstream responses may include prior-semester courses alongside current ones.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={regFilter}
              onChange={(e) => setRegFilter(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-medium"
            >
              {regulationsList.map((r) => (
                <option key={r} value={r}>
                  {r === 'ALL' ? 'All Regulations' : r}
                </option>
              ))}
            </select>
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search title or code…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-9 pr-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
          </div>
        </div>

        {filesQ.isLoading ? (
          <Skeleton className="h-48" />
        ) : filesQ.error ? (
          <ErrorBanner error={filesQ.error} onRetry={() => filesQ.refetch()} />
        ) : filteredFiles.length === 0 ? (
          <EmptyState icon={<FileText className="h-7 w-7" />} title="No matching course files" />
        ) : (
          <div className="space-y-2.5">
            {filteredFiles.map((file, idx) => {
              const safeUrl = safeProxyFileUrl(file.download_url);
              return (
                <div
                  key={`${file.file_id || idx}`}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-3 text-xs"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                        {file.course_code}
                      </span>
                      {file.regulation && <Badge variant="neutral">{file.regulation}</Badge>}
                      <span className="text-[11px] text-slate-400">{formatFileSize(file.size)}</span>
                    </div>
                    <p className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                      {file.title}
                    </p>
                    <p className="text-slate-500">{file.course_name}</p>
                  </div>
                  {safeUrl ? (
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-sky-50 dark:bg-sky-950/60 px-3 py-1.5 text-xs font-semibold text-sky-700 dark:text-sky-300 hover:bg-sky-100 shrink-0"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Open PDF
                    </a>
                  ) : (
                    <span className="text-[11px] text-slate-400 shrink-0">Unavailable</span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* PYQ */}
      <Card className="space-y-4">
        <h2 className="text-sm font-semibold inline-flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-indigo-500" />
          Previous Year Question Papers (PYQ)
        </h2>
        {pyqQ.isLoading ? (
          <Skeleton className="h-40" />
        ) : pyqQ.error ? (
          <ErrorBanner error={pyqQ.error} onRetry={() => pyqQ.refetch()} />
        ) : (pyqQ.data || []).length === 0 ? (
          <EmptyState title="No PYQ bundles available" />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {(pyqQ.data || []).map((item, idx) => (
              <div
                key={`${item.subject_id || idx}`}
                className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-sky-600 dark:text-sky-400">
                    {item.course_code || `ID ${item.subject_id}`}
                  </span>
                  {item.merged_version && <Badge variant="neutral">v{String(item.merged_version).replace(/^v/, '')}</Badge>}
                </div>
                <p className="font-semibold text-slate-800 dark:text-slate-100">
                  {item.course_name || item.title || 'Question Paper Bundle'}
                </p>
                <div className="text-[11px] text-slate-500 space-y-0.5">
                  <p>
                    {item.paper_count ?? '—'} papers · {item.page_count ?? '—'} pages
                  </p>
                  <p>Latest: {item.latest_session || '—'}</p>
                  <p>Updated: {formatShortDate(item.updated_at)}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
