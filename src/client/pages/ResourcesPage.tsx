import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, BookOpen, Download, Eye, FileText, Search, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  buildCourseFileProxyUrl,
  buildRegulationFileProxyUrl,
  formatFileSize,
  safeProxyFileUrl,
} from '../lib/utils';
import { formatShortDate } from '../lib/time';
import { Badge, Card, EmptyState, ErrorBanner, PageHeader, Skeleton } from '../components/ui';
import { PdfPreviewModal } from '../components/PdfPreviewModal';

export function ResourcesPage() {
  const { repo, activeRoll, isDemo } = useAuth();
  const [query, setQuery] = useState('');
  const [regFilter, setRegFilter] = useState('ALL');
  const [preview, setPreview] = useState<{ url: string; title: string } | null>(null);
  const [downloadError, setDownloadError] = useState<{ code: string; message: string } | null>(null);
  const [downloadingUrl, setDownloadingUrl] = useState<string | null>(null);

  const handleDownload = async (url: string, title: string) => {
    setDownloadError(null);
    setDownloadingUrl(url);
    try {
      const res = await fetch(url, { credentials: 'same-origin', cache: 'no-store' });
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (!res.ok || contentType.includes('application/json') || !contentType.includes('pdf')) {
        let code = `HTTP_${res.status}`;
        let message = 'Requested file could not be downloaded.';
        if (contentType.includes('application/json')) {
          try {
            const json = (await res.json()) as { code?: string; message?: string; detail?: string };
            if (json.code) code = json.code;
            if (json.message) message = json.message;
            else if (json.detail) message = json.detail;
          } catch {
            // ignore
          }
        }
        setDownloadError({ code, message });
        return;
      }
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = `${title.replace(/[^A-Za-z0-9._-]+/g, '_') || 'document'}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(objUrl), 2000);
    } catch {
      setDownloadError({
        code: 'NETWORK_ERROR',
        message: 'Network error while downloading file. Please try again.',
      });
    } finally {
      setDownloadingUrl(null);
    }
  };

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

      {downloadError && (
        <div className="flex items-start justify-between gap-3 rounded-2xl border border-[#F3D1CE] bg-[#FDECEC] px-4 py-3 text-xs text-[#B42318]">
          <div className="flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold mr-1.5">{downloadError.code}:</span>
              <span>{downloadError.message}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDownloadError(null)}
            className="p-0.5 rounded hover:bg-[#F8D7D4] cursor-pointer"
            aria-label="Dismiss error"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Regulations */}
      {regulationsQ.error && (
        <ErrorBanner error={regulationsQ.error} onRetry={() => regulationsQ.refetch()} />
      )}
      {regulationsQ.data && regulationsQ.data.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {regulationsQ.data.map((reg) => {
            const pdfUrl = isDemo
              ? null
              : buildRegulationFileProxyUrl(
                  reg.id,
                  typeof reg.download_url === 'string' ? reg.download_url : null
                );

            return (
              <Card key={String(reg.id)} className="flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-sm text-[#05245F] dark:text-white">{reg.title}</p>
                    <Badge variant="info">{reg.id}</Badge>
                  </div>
                  {reg.description && (
                    <p className="text-xs text-[#5B6475] dark:text-slate-400">{reg.description}</p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {isDemo ? (
                    <Badge variant="warning">Demo only — real PDFs load when signed in</Badge>
                  ) : pdfUrl ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setPreview({ url: pdfUrl, title: reg.title })}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#E8EEF9] px-3 py-1.5 text-xs font-semibold text-[#05245F] hover:bg-[#DCE8FA] cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Preview
                      </button>
                      <button
                        type="button"
                        disabled={downloadingUrl === pdfUrl}
                        onClick={() => void handleDownload(pdfUrl, reg.title)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#05245F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B2A5C] cursor-pointer disabled:opacity-60"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {downloadingUrl === pdfUrl ? 'Downloading…' : 'Download'}
                      </button>
                    </>
                  ) : (
                    <Badge variant="neutral">File link unavailable</Badge>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Course Files */}
      <Card className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[#05245F] dark:text-white">Course Files</h2>
            <p className="text-[11px] text-[#5B6475]">
              Note: upstream responses may include prior-semester courses alongside current ones.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={regFilter}
              onChange={(e) => setRegFilter(e.target.value)}
              className="rounded-xl border border-[#E6EBF2] dark:border-slate-700 bg-[#F5F7FB] dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-[#111827] dark:text-white"
            >
              {regulationsList.map((r) => (
                <option key={r} value={r}>
                  {r === 'ALL' ? 'All Regulations' : r}
                </option>
              ))}
            </select>
            <div className="relative">
              <Search className="h-4 w-4 text-[#8A94A6] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search title or code…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="rounded-xl border border-[#E6EBF2] dark:border-slate-700 bg-[#F5F7FB] dark:bg-slate-800 pl-9 pr-3 py-1.5 text-xs text-[#111827] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0A4AA8]"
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
              const safeUrl = isDemo
                ? null
                : buildCourseFileProxyUrl(file.file_id, file.download_url);
              return (
                <div
                  key={`${file.file_id || idx}`}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#E6EBF2] dark:border-slate-800 px-4 py-3 text-xs"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-[11px] font-semibold text-[#0A4AA8] dark:text-sky-400">
                        {file.course_code}
                      </span>
                      {file.regulation && <Badge variant="neutral">{file.regulation}</Badge>}
                      <span className="text-[11px] text-[#8A94A6] tabular-nums">
                        {formatFileSize(file.size)}
                      </span>
                    </div>
                    <p className="font-semibold text-[#111827] dark:text-slate-100 truncate">
                      {file.title}
                    </p>
                    <p className="text-[#5B6475]">{file.course_name}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isDemo ? (
                      <Badge variant="warning">Demo only — real PDFs load when signed in</Badge>
                    ) : safeUrl ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setPreview({ url: safeUrl, title: file.title })}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#E8EEF9] px-3 py-1.5 text-xs font-semibold text-[#05245F] hover:bg-[#DCE8FA] cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Preview
                        </button>
                        <button
                          type="button"
                          disabled={downloadingUrl === safeUrl}
                          onClick={() => void handleDownload(safeUrl, file.title)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#05245F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B2A5C] cursor-pointer disabled:opacity-60"
                        >
                          <Download className="h-3.5 w-3.5" />
                          {downloadingUrl === safeUrl ? 'Downloading…' : 'Download'}
                        </button>
                      </>
                    ) : (
                      <Badge variant="neutral">No file link in response</Badge>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* PYQ */}
      <Card className="space-y-4">
        <h2 className="text-sm font-bold text-[#05245F] dark:text-white inline-flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-[#0A4AA8]" />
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
            {(pyqQ.data || []).map((item, idx) => {
              const pyqUrl = isDemo
                ? null
                : safeProxyFileUrl(
                    item.download_url || (typeof item.url === 'string' ? item.url : null)
                  );
              const title = item.course_name || item.title || 'Question Paper Bundle';
              return (
                <div
                  key={`${item.subject_id || idx}`}
                  className="rounded-2xl border border-[#E6EBF2] dark:border-slate-800 p-4 space-y-2 text-xs flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-[#0A4AA8] dark:text-sky-400">
                        {item.course_code || `ID ${item.subject_id}`}
                      </span>
                      {item.merged_version && (
                        <Badge variant="neutral">
                          v{String(item.merged_version).replace(/^v/, '')}
                        </Badge>
                      )}
                    </div>
                    <p className="font-semibold text-[#111827] dark:text-slate-100">{title}</p>
                    <div className="text-[11px] text-[#5B6475] space-y-0.5 tabular-nums">
                      <p>
                        {item.paper_count ?? '—'} papers · {item.page_count ?? '—'} pages
                      </p>
                      <p>Latest: {item.latest_session || '—'}</p>
                      <p>Updated: {formatShortDate(item.updated_at)}</p>
                    </div>
                  </div>
                  <div className="pt-2 flex flex-wrap items-center gap-2">
                    {isDemo ? (
                      <Badge variant="warning">Demo only — real PDFs load when signed in</Badge>
                    ) : pyqUrl ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setPreview({ url: pyqUrl, title })}
                          className="inline-flex items-center gap-1 rounded-xl bg-[#E8EEF9] px-2.5 py-1.5 text-xs font-semibold text-[#05245F] hover:bg-[#DCE8FA] cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Preview
                        </button>
                        <button
                          type="button"
                          disabled={downloadingUrl === pyqUrl}
                          onClick={() => void handleDownload(pyqUrl, title)}
                          className="inline-flex items-center gap-1 rounded-xl bg-[#05245F] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0B2A5C] cursor-pointer disabled:opacity-60"
                        >
                          <Download className="h-3.5 w-3.5" />
                          {downloadingUrl === pyqUrl ? 'Downloading…' : 'Download'}
                        </button>
                      </>
                    ) : (
                      <Badge variant="neutral">No file link in response</Badge>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {preview && (
        <PdfPreviewModal
          url={preview.url}
          title={preview.title}
          onClose={() => setPreview(null)}
        />
      )}
    </div>
  );
}
