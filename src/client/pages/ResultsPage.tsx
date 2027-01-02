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

const GRADE_POINT_MAP: Record<string, number> = {
  O: 10,
  S: 10,
  'A+': 9,
  A: 8,
  'B+': 7,
  B: 6,
  C: 5,
  P: 4,
  D: 4,
  F: 0,
  AB: 0,
  ABSENT: 0,
};

function toNum(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function getYearNumber(semNo: string | number): number {
  const m = /(\d+)/.exec(String(semNo));
  const n = m ? Number(m[1]) : 1;
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.ceil(n / 2);
}

function formatYearSemLabel(semNo: string | number, rawLabel?: string): string {
  const year = getYearNumber(semNo);
  const m = /(\d+)/.exec(String(semNo));
  const n = m ? Number(m[1]) : null;
  if (rawLabel && rawLabel.toLowerCase().includes('year')) return rawLabel;
  return `Year ${year} • ${rawLabel || (n ? `Semester ${n}` : `Semester ${semNo}`)}`;
}

function computeCourseTotal(c: Record<string, unknown>): { value: string; calc: boolean } {
  const direct = toNum(c.total);
  if (direct !== null) return { value: String(direct), calc: false };
  const internal = toNum(c.internal_marks);
  const external = toNum(c.external_marks);
  if (internal !== null || external !== null) {
    return { value: String((internal ?? 0) + (external ?? 0)), calc: true };
  }
  return { value: '—', calc: false };
}

function computeSgpa(courses: unknown[]): number | null {
  let weightedSum = 0;
  let totalCredits = 0;
  for (const raw of courses) {
    if (!raw || typeof raw !== 'object') continue;
    const c = raw as Record<string, unknown>;
    const credits = toNum(c.credits) ?? 0;
    if (credits <= 0) continue;
    const gpDirect = toNum(c.grade_points ?? c.grade_point);
    const gradeKey = String(c.grade ?? '').trim().toUpperCase();
    const gp = gpDirect !== null ? gpDirect : GRADE_POINT_MAP[gradeKey];
    if (typeof gp === 'number' && Number.isFinite(gp)) {
      weightedSum += credits * gp;
      totalCredits += credits;
    }
  }
  if (totalCredits <= 0) return null;
  return weightedSum / totalCredits;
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
  const midNum = toNum(o.mid ?? o.mid_marks ?? o.marks ?? o.internal_marks);
  const assignNum = toNum(o.assign ?? o.assignment ?? o.assignment_marks);
  const totalNum = toNum(o.total ?? o.total_marks);
  const mid = midNum !== null ? String(midNum) : String(o.mid ?? o.mid_marks ?? o.marks ?? '—');
  const assign = assignNum !== null ? String(assignNum) : String(o.assign ?? o.assignment ?? '—');
  const total =
    totalNum !== null
      ? String(totalNum)
      : midNum !== null || assignNum !== null
        ? String((midNum ?? 0) + (assignNum ?? 0))
        : mid;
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
    const rawList =
      Array.isArray(semesterQ.data?.semesters) && semesterQ.data.semesters.length > 0
        ? (semesterQ.data.semesters as Array<Record<string, unknown>>)
        : unwrapSemesters(semesterQ.data);

    return rawList.map((u, idx) => {
      const semNo = (u.sem_no ?? u.semester ?? idx + 1) as string | number;
      const courses = Array.isArray(u.courses)
        ? u.courses
        : Array.isArray(u.subjects)
          ? u.subjects
          : [];
      const apiSgpa = toNum(u.sgpa);
      const calcSgpa = apiSgpa === null ? computeSgpa(courses) : null;
      const apiCgpa = toNum(u.cgpa);
      return {
        sem_no: semNo,
        year: getYearNumber(semNo),
        label: formatYearSemLabel(
          semNo,
          typeof u.label === 'string' ? u.label : undefined
        ),
        sgpa: apiSgpa ?? calcSgpa,
        sgpaIsCalc: apiSgpa === null && calcSgpa !== null,
        cgpa: apiCgpa,
        withheld: Boolean(u.withheld),
        courses,
      };
    });
  }, [semesterQ.data]);

  const derivedCgpa = useMemo(() => {
    if (toNum(semesterQ.data?.cgpa) !== null) {
      return { value: toNum(semesterQ.data?.cgpa)!, calc: false };
    }
    const allCourses = semesters.flatMap((s) => s.courses);
    const val = computeSgpa(allCourses);
    return val !== null ? { value: val, calc: true } : null;
  }, [semesterQ.data?.cgpa, semesters]);

  const activeSem = semesters[semIdx] || semesters[0];
  const activeCgpa =
    activeSem?.cgpa != null
      ? { value: activeSem.cgpa, calc: false }
      : derivedCgpa;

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

  const derivedBacklogCount = useMemo(() => {
    const apiCount = backlogsQ.data?.pending_count;
    if (typeof apiCount === 'number' && apiCount > 0) return apiCount;
    let failed = 0;
    for (const s of semesters) {
      for (const raw of s.courses) {
        if (!raw || typeof raw !== 'object') continue;
        const g = String((raw as Record<string, unknown>).grade ?? '').trim().toUpperCase();
        if (g === 'F' || g === 'AB' || g === 'ABSENT') failed += 1;
      }
    }
    return apiCount ?? failed;
  }, [backlogsQ.data?.pending_count, semesters]);

  const chartData = [...semesters]
    .reverse()
    .filter((s) => typeof s.sgpa === 'number')
    .map((s) => ({ name: `Y${s.year} S${s.sem_no}`, sgpa: s.sgpa, cgpa: s.cgpa }));

  return (
    <div className="space-y-4">
      <SegmentedTabs
        variant="soft"
        options={[
          { id: 'semester', label: 'Semester-wise' },
          { id: 'backlogs', label: 'Backlogs', count: derivedBacklogCount },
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
                  {s.label}
                </option>
              ))
            ) : (
              <option value={0}>Year 1 • Current Semester</option>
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
                  {/* Mobile stacked cards (< 768px) */}
                  <div className="md:hidden divide-y divide-[#E3E8F0] dark:divide-slate-800">
                    {midRows.map((row) => (
                      <div key={row.code} className="p-3.5 space-y-2 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-bold text-[#111827] dark:text-white break-words">{row.name}</p>
                            <p className="text-[11px] text-[#5B6475] tabular-nums">{row.code}</p>
                          </div>
                          <Badge variant={row.status === 'Draft' ? 'gold' : 'present'} className="text-[10px] px-2 py-0.5 shrink-0">
                            {row.status}
                          </Badge>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5B6475] tabular-nums">
                          <span>Mid: <strong className="text-[#111827] dark:text-white">{row.mid}</strong></span>
                          <span>Assign: <strong className="text-[#111827] dark:text-white">{row.assign}</strong></span>
                          <span>Total: <strong className="text-[#05245F] dark:text-sky-300">{row.total}</strong></span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Desktop multi-column table (>= 768px) */}
                  <div className="hidden md:block">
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
                  </div>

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
                  description="No Year 2 / Semester 3+ results returned by CVR API yet. Check Mid 1, Mid 2, or Settings → Diagnostics."
                />
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <Card className="text-center py-4 space-y-1">
                      <div className="flex items-center justify-center gap-1.5">
                        <p className="text-xs text-[#5B6475]">SGPA</p>
                        {activeSem.sgpaIsCalc && (
                          <Badge variant="info" className="text-[9px] px-1.5 py-0">Calc.</Badge>
                        )}
                      </div>
                      <p className="text-2xl font-bold text-[#05245F] tabular-nums">
                        {activeSem.sgpa != null ? activeSem.sgpa.toFixed(2) : '—'}
                      </p>
                    </Card>
                    <Card className="text-center py-4 space-y-1">
                      <div className="flex items-center justify-center gap-1.5">
                        <p className="text-xs text-[#5B6475]">CGPA</p>
                        {activeCgpa?.calc && (
                          <Badge variant="info" className="text-[9px] px-1.5 py-0">Calc.</Badge>
                        )}
                      </div>
                      <p className="text-2xl font-bold text-[#168B72] tabular-nums">
                        {activeCgpa != null ? activeCgpa.value.toFixed(2) : '—'}
                      </p>
                    </Card>
                  </div>

                  {chartData.length > 1 && (
                    <Card className="w-full overflow-hidden">
                      <h3 className="text-xs font-bold text-[#05245F] mb-3">SGPA / CGPA Progression</h3>
                      <div className="h-48 w-full overflow-hidden">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 4 }}>
                            <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                            <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                            <YAxis domain={[5, 10]} tick={{ fontSize: 10 }} width={38} />
                            <Tooltip />
                            <Line type="monotone" dataKey="sgpa" stroke="#05245F" strokeWidth={2.5} name="SGPA" />
                            <Line type="monotone" dataKey="cgpa" stroke="#168B72" strokeWidth={2} strokeDasharray="4 4" name="CGPA" />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    </Card>
                  )}

                  {/* Mobile stacked card list (< 768px) — zero horizontal scroll */}
                  <div className="md:hidden space-y-2.5">
                    {(activeSem.courses || []).map((courseRaw, idx) => {
                      const c = courseRaw as Record<string, unknown>;
                      const computedTotal = computeCourseTotal(c);
                      const gradeStr = String(c.grade || '—');
                      const isFail = gradeStr === 'F' || gradeStr === 'AB' || gradeStr === 'ABSENT';
                      return (
                        <Card key={String(c.code || idx)} className="p-3.5 space-y-2 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-bold text-[#111827] dark:text-white break-words">
                                {String(c.name ?? c.course_name ?? c.code ?? 'Course')}
                              </p>
                              <p className="text-[11px] text-[#5B6475] tabular-nums">
                                {String(c.code ?? c.course_code ?? '')}
                              </p>
                            </div>
                            <Badge variant={isFail ? 'absent' : 'present'} className="shrink-0 font-bold">
                              {gradeStr}
                            </Badge>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-[#5B6475] tabular-nums border-t border-[#E6EBF2] pt-2">
                            <span>Cr: <strong className="text-[#111827] dark:text-white">{String(c.credits ?? '—')}</strong></span>
                            <span>Int/Ext: <strong className="text-[#111827] dark:text-white">{String(c.internal_marks ?? '—')}/{String(c.external_marks ?? '—')}</strong></span>
                            <span>
                              Total: <strong className="text-[#05245F] dark:text-sky-300">{computedTotal.value}</strong>
                              {computedTotal.calc && <span className="ml-1 text-[9px] font-semibold text-[#0A4AA8]">Calc.</span>}
                            </span>
                            {c.grade_points != null && (
                              <span>GP: <strong className="text-[#111827] dark:text-white">{String(c.grade_points)}</strong></span>
                            )}
                          </div>
                        </Card>
                      );
                    })}
                  </div>

                  {/* Desktop multi-column table (>= 768px) */}
                  <Card className="hidden md:block p-0 overflow-x-auto">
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
                          const computedTotal = computeCourseTotal(c);
                          return (
                            <tr key={String(c.code || idx)}>
                              <td className="px-4 py-3">
                                <p className="font-bold">{String(c.name ?? c.course_name ?? c.code ?? 'Course')}</p>
                                <p className="text-[11px] text-[#5B6475] tabular-nums">{String(c.code ?? c.course_code ?? '')}</p>
                              </td>
                              <td className="px-2 py-3 text-right tabular-nums">{String(c.internal_marks ?? '—')}</td>
                              <td className="px-2 py-3 text-right tabular-nums">{String(c.external_marks ?? '—')}</td>
                              <td className="px-2 py-3 text-right font-bold tabular-nums">
                                <span>{computedTotal.value}</span>
                                {computedTotal.calc && (
                                  <span className="ml-1 text-[9px] font-semibold text-[#0A4AA8]">Calc.</span>
                                )}
                              </td>
                              <td className="px-2 py-3 text-center">
                                <Badge variant={c.grade === 'F' || c.grade === 'AB' ? 'absent' : 'present'}>
                                  {String(c.grade || '—')}
                                </Badge>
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
              Pending Backlogs ({derivedBacklogCount})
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
