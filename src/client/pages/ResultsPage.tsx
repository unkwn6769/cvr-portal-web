import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import { ApiClientError } from '../lib/api';
import { Badge, Card, EmptyState, ErrorBanner, SegmentedTabs, Skeleton, StatusNotice } from '../components/ui';

type MainTab = 'semester' | 'backlogs';
type ExamSubTab = 'mid1' | 'mid2' | 'end';

interface MidRow {
  code: string;
  name: string;
  mid: string;
  status: string;
  assign: string;
  total: string;
}

function unwrapSemesters(raw: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(raw)) return raw as Array<Record<string, unknown>>;
  if (!raw || typeof raw !== 'object') return [];
  const o = raw as Record<string, unknown>;
  for (const k of ['semesters', 'results', 'data', 'items']) {
    if (Array.isArray(o[k])) return o[k] as Array<Record<string, unknown>>;
  }
  return [];
}

function normalizeMidRow(raw: unknown): MidRow | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const code = String(o.code ?? o.course_code ?? o.subject_code ?? '').trim();
  const name = String(o.name ?? o.course_name ?? o.subject_name ?? o.subject ?? code).trim();
  const mid = String(o.mid ?? o.mid_marks ?? o.marks ?? o.internal_marks ?? '—');
  const assign = String(o.assign ?? o.assignment ?? o.assignment_marks ?? '—');
  const total = String(o.total ?? o.total_marks ?? mid);
  const status = String(o.status ?? 'Published');
  if (!code && !name) return null;
  return { code: code || '—', name: name || code, mid, assign, total, status };
}

export function ResultsPage() {
  const { repo, activeRoll } = useAuth();
  const [mainTab, setMainTab] = useState<MainTab>('semester');
  const [subTab, setSubTab] = useState<ExamSubTab>('mid1');
  const [semIdx, setSemIdx] = useState(0);

  const semesterQ = useQuery({
    queryKey: ['semester-results', activeRoll],
    queryFn: () => repo.getSemesterResults(activeRoll),
    enabled: Boolean(activeRoll),
    retry: false,
  });

  const midQ = useQuery({
    queryKey: ['results-mid', activeRoll],
    queryFn: () => repo.getResultsMid(activeRoll),
    enabled: Boolean(activeRoll),
    retry: false,
  });

  const backlogsQ = useQuery({
    queryKey: ['backlogs', activeRoll],
    queryFn: () => repo.getBacklogs(activeRoll),
    enabled: Boolean(activeRoll),
  });

  const remedialQ = useQuery({
    queryKey: ['remedial', activeRoll],
    queryFn: () => repo.getRemedial(activeRoll),
    enabled: Boolean(activeRoll),
  });

  const semesters = useMemo(() => {
    const direct = semesterQ.data?.semesters;
    if (Array.isArray(direct) && direct.length > 0) return direct;
    const unwrapped = unwrapSemesters(semesterQ.data);
    return unwrapped.map((u, idx) => ({
      sem_no: (u.sem_no ?? u.semester ?? idx + 1) as string | number,
      label: typeof u.label === 'string' ? u.label : `Semester ${u.sem_no ?? u.semester ?? idx + 1}`,
      sgpa: typeof u.sgpa === 'number' ? u.sgpa : null,
      cgpa: typeof u.cgpa === 'number' ? u.cgpa : null,
      withheld: Boolean(u.withheld),
      courses: Array.isArray(u.courses)
        ? u.courses
        : Array.isArray(u.subjects)
          ? u.subjects
          : [],
    }));
  }, [semesterQ.data]);

  const activeSem = semesters[semIdx] || semesters[0];
  const isSem404 = semesterQ.error instanceof ApiClientError && semesterQ.error.status === 404;

  const midRows: MidRow[] = useMemo(() => {
    const raw = midQ.data;
    if (!raw) return [];
    const sems = unwrapSemesters(raw);
    const first = sems[0];
    if (first) {
      const list = subTab === 'mid1' ? (first.mid1 ?? first.subjects) : (first.mid2 ?? first.subjects);
      if (Array.isArray(list)) {
        return list.map(normalizeMidRow).filter((r): r is MidRow => r !== null);
      }
    }
    if (typeof raw === 'object' && !Array.isArray(raw)) {
      const o = raw as Record<string, unknown>;
      const directList = o[subTab] ?? o.subjects ?? o.items ?? o.data ?? o.results;
      if (Array.isArray(directList)) {
        return directList.map(normalizeMidRow).filter((r): r is MidRow => r !== null);
      }
    }
    if (Array.isArray(raw)) {
      return raw.map(normalizeMidRow).filter((r): r is MidRow => r !== null);
    }
    return [];
  }, [midQ.data, subTab]);

  const chartData = [...semesters]
    .reverse()
    .filter((s) => typeof s.sgpa === 'number')
    .map((s) => ({ name: `Sem ${s.sem_no}`, sgpa: s.sgpa, cgpa: s.cgpa }));

  return (
    <div className="space-y-4">
      <SegmentedTabs
        variant="soft"
        options={[
          { id: 'semester', label: 'Semester-wise' },
          { id: 'backlogs', label: 'Backlogs', count: backlogsQ.data?.pending_count ?? 0 },
        ]}
        value={mainTab}
        onChange={setMainTab}
      />

      {mainTab === 'semester' && (
        <div className="space-y-4">
          <select
            value={semIdx}
            onChange={(e) => setSemIdx(Number(e.target.value))}
            className="w-full rounded-2xl bg-[#DCE8FA] text-[#05245F] font-bold text-sm px-4 py-3 border border-[#C6DAF7] focus:outline-none"
          >
            {semesters.length > 0 ? (
              semesters.map((s, idx) => (
                <option key={String(s.sem_no)} value={idx}>
                  {s.label || `Semester ${s.sem_no}`}
                </option>
              ))
            ) : (
              <option value={0}>Current Semester</option>
            )}
          </select>

          <SegmentedTabs
            options={[
              { id: 'mid1', label: 'Mid 1' },
              { id: 'mid2', label: 'Mid 2' },
              { id: 'end', label: 'Semester End' },
            ]}
            value={subTab}
            onChange={setSubTab}
          />

          {(subTab === 'mid1' || subTab === 'mid2') && (
            <Card className="p-0 overflow-hidden">
              {midQ.isLoading ? (
                <div className="p-4"><Skeleton className="h-48" /></div>
              ) : midQ.error ? (
                <div className="p-4"><ErrorBanner error={midQ.error} onRetry={() => midQ.refetch()} /></div>
              ) : midRows.length === 0 ? (
                <div className="p-5">
                  <EmptyState
                    title={`No ${subTab === 'mid1' ? 'Mid 1' : 'Mid 2'} marks published yet`}
                    description={`Try checking ${subTab === 'mid1' ? 'Mid 2' : 'Mid 1'}, Semester End, or Diagnostics in Settings to inspect the upstream response shape.`}
                  />
                </div>
              ) : (
                <>
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-[#E3E8F0] text-[#111827] dark:text-slate-200">
                        <th className="px-4 py-3 text-left font-bold">Subject</th>
                        <th className="px-2 py-3 text-center font-bold">Mid</th>
                        <th className="px-2 py-3 text-center font-bold">Assign.</th>
                        <th className="px-4 py-3 text-right font-bold">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E3E8F0] dark:divide-slate-800">
                      {midRows.map((row) => (
                        <tr key={row.code}>
                          <td className="px-4 py-3">
                            <p className="font-bold text-[#111827] dark:text-white">{row.name}</p>
                            <p className="text-[11px] text-[#5B6475] tabular-nums">{row.code}</p>
                          </td>
                          <td className="px-2 py-3 text-center tabular-nums">
                            <p className="font-semibold text-[#111827] dark:text-white">{row.mid}</p>
                            <Badge variant={row.status === 'Draft' ? 'gold' : 'present'} className="mt-0.5 text-[10px] px-2 py-0">
                              {row.status}
                            </Badge>
                          </td>
                          <td className="px-2 py-3 text-center tabular-nums text-[#5B6475]">{row.assign}</td>
                          <td className="px-4 py-3 text-right font-bold text-[#05245F] dark:text-sky-300 tabular-nums">
                            {row.total}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="border-t border-[#E3E8F0] px-4 py-3 space-y-1.5 text-[11px] text-[#5B6475] italic">
                    <p><Badge variant="gold" className="not-italic mr-2">Draft</Badge>Not final yet, marks may still change.</p>
                    <p><Badge variant="present" className="not-italic mr-2">Published</Badge>Final marks.</p>
                  </div>
                </>
              )}
            </Card>
          )}

          {subTab === 'end' && (
            <div className="space-y-4">
              {semesterQ.isLoading ? (
                <Skeleton className="h-56" />
              ) : isSem404 ? (
                <StatusNotice tone="warning" title="Semester results endpoint not confirmed">
                  Configure <code>SEMESTER_RESULTS_PATH</code> on the server if your portal uses a different path.
                </StatusNotice>
              ) : semesterQ.error ? (
                <ErrorBanner error={semesterQ.error} onRetry={() => semesterQ.refetch()} />
              ) : !activeSem ? (
                <EmptyState
                  title="No semester end results available"
                  description="Check Mid 1, Mid 2, or Settings → Diagnostics for upstream response details."
                />
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <Card className="text-center py-4">
                      <p className="text-xs text-[#5B6475]">SGPA</p>
                      <p className="text-2xl font-bold text-[#05245F] tabular-nums">
                        {activeSem.sgpa != null ? activeSem.sgpa.toFixed(2) : '—'}
                      </p>
                    </Card>
                    <Card className="text-center py-4">
                      <p className="text-xs text-[#5B6475]">CGPA</p>
                      <p className="text-2xl font-bold text-[#168B72] tabular-nums">
                        {activeSem.cgpa != null ? activeSem.cgpa.toFixed(2) : '—'}
                      </p>
                    </Card>
                  </div>

                  {chartData.length > 1 && (
                    <Card>
                      <h3 className="text-xs font-bold text-[#05245F] mb-3">SGPA / CGPA Progression</h3>
                      <div className="h-48 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={chartData}>
                            <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                            <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                            <YAxis domain={[5, 10]} tick={{ fontSize: 11 }} />
                            <Tooltip />
                            <Line type="monotone" dataKey="sgpa" stroke="#05245F" strokeWidth={2.5} name="SGPA" />
                            <Line type="monotone" dataKey="cgpa" stroke="#168B72" strokeWidth={2} strokeDasharray="4 4" name="CGPA" />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    </Card>
                  )}

                  <Card className="p-0 overflow-x-auto">
                    <table className="w-full text-xs border-collapse min-w-[540px]">
                      <thead>
                        <tr className="border-b border-[#E3E8F0] text-[#5B6475]">
                          <th className="px-4 py-3 text-left font-semibold">Subject</th>
                          <th className="px-2 py-3 text-right font-semibold">Int</th>
                          <th className="px-2 py-3 text-right font-semibold">Ext</th>
                          <th className="px-2 py-3 text-right font-semibold">Total</th>
                          <th className="px-2 py-3 text-center font-semibold">Grade</th>
                          <th className="px-4 py-3 text-right font-semibold">Cr</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E3E8F0]">
                        {(activeSem.courses || []).map((courseRaw, idx) => {
                          const c = courseRaw as Record<string, unknown>;
                          return (
                            <tr key={String(c.code || idx)}>
                              <td className="px-4 py-3">
                                <p className="font-bold">{String(c.name ?? c.course_name ?? c.code ?? 'Course')}</p>
                                <p className="text-[11px] text-[#5B6475] tabular-nums">{String(c.code ?? c.course_code ?? '')}</p>
                              </td>
                              <td className="px-2 py-3 text-right tabular-nums">{String(c.internal_marks ?? '—')}</td>
                              <td className="px-2 py-3 text-right tabular-nums">{String(c.external_marks ?? '—')}</td>
                              <td className="px-2 py-3 text-right font-bold tabular-nums">{String(c.total ?? '—')}</td>
                              <td className="px-2 py-3 text-center">
                                <Badge variant={c.grade === 'F' ? 'absent' : 'present'}>{String(c.grade || '—')}</Badge>
                              </td>
                              <td className="px-4 py-3 text-right tabular-nums">{String(c.credits ?? '—')}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </Card>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {mainTab === 'backlogs' && (
        <div className="space-y-4">
          <Card className="space-y-3">
            <h2 className="text-sm font-bold text-[#05245F]">
              Pending Backlogs ({backlogsQ.data?.pending_count ?? 0})
            </h2>
            {(backlogsQ.data?.courses || []).length === 0 ? (
              <EmptyState title="Zero pending backlogs" />
            ) : (
              <div className="space-y-2.5">
                {(backlogsQ.data?.courses || []).map((c, idx) => {
                  const obj = c as Record<string, unknown>;
                  return (
                    <div key={idx} className="rounded-xl border border-[#F0C2BF] bg-[#FDECEA]/60 p-3.5 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <p className="font-bold text-[#111827]">{String(obj.name || obj.code || 'Course')}</p>
                        <p className="text-[#5B6475]">{String(obj.code || '')} · {String(obj.semester || '')}</p>
                      </div>
                      <Badge variant="absent">{String(obj.status || 'Pending')}</Badge>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <Card className="space-y-3">
            <h2 className="text-sm font-bold text-[#05245F]">Remedial Batches</h2>
            {(remedialQ.data?.batches || []).length === 0 ? (
              <EmptyState title="No active remedial batches" />
            ) : (
              <div className="space-y-2 text-xs">
                {(remedialQ.data?.batches || []).map((b, i) => (
                  <div key={i} className="rounded-xl border border-[#E6EBF2] p-3">
                    {JSON.stringify(b)}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
