import { useState } from 'react';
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

  const semesters = semesterQ.data?.semesters || [];
  const activeSem = semesters[semIdx] || semesters[0];
  const isSem404 = semesterQ.error instanceof ApiClientError && semesterQ.error.status === 404;

  const midObj = midQ.data && typeof midQ.data === 'object' ? (midQ.data as Record<string, unknown>) : {};
  const midSemesters = Array.isArray(midObj.semesters) ? (midObj.semesters as Array<Record<string, unknown>>) : [];
  const midRows: MidRow[] = (() => {
    const first = midSemesters[0];
    if (!first) return [];
    const list = subTab === 'mid1' ? first.mid1 : first.mid2;
    return Array.isArray(list) ? (list as MidRow[]) : [];
  })();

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
                <div className="p-4"><ErrorBanner error={midQ.error} /></div>
              ) : midRows.length === 0 ? (
                <div className="p-5"><EmptyState title={`No ${subTab === 'mid1' ? 'Mid 1' : 'Mid 2'} marks published yet`} /></div>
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
                <EmptyState title="No semester end results available" />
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
                        {activeSem.courses.map((c) => (
                          <tr key={c.code}>
                            <td className="px-4 py-3">
                              <p className="font-bold">{c.name}</p>
                              <p className="text-[11px] text-[#5B6475] tabular-nums">{c.code}</p>
                            </td>
                            <td className="px-2 py-3 text-right tabular-nums">{c.internal_marks ?? '—'}</td>
                            <td className="px-2 py-3 text-right tabular-nums">{c.external_marks ?? '—'}</td>
                            <td className="px-2 py-3 text-right font-bold tabular-nums">{c.total ?? '—'}</td>
                            <td className="px-2 py-3 text-center">
                              <Badge variant={c.grade === 'F' ? 'absent' : 'present'}>{c.grade || '—'}</Badge>
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums">{c.credits}</td>
                          </tr>
                        ))}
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
