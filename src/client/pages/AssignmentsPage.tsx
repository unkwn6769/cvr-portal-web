import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Clock, FileText, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Card, EmptyState, ErrorBanner, Skeleton } from '../components/ui';
import { formatIstDate } from '../lib/time';
import { classNames } from '../lib/utils';

type AssignmentRecord = Record<string, unknown>;

function str(item: AssignmentRecord, ...keys: string[]): string {
  for (const k of keys) {
    const v = item[k];
    if (typeof v === 'string' && v.trim()) return v.trim();
    if (typeof v === 'number') return String(v);
  }
  return '';
}

function getCategory(item: AssignmentRecord): string {
  const raw = str(item, 'assessment_name', 'assessment_type', 'category', 'type', 'label');
  if (raw) return raw;
  return 'Assignment';
}

function formatDueBadge(dueRaw: string): { label: string; urgent: boolean } {
  if (!dueRaw) return { label: '', urgent: false };
  const due = new Date(dueRaw);
  if (Number.isNaN(due.getTime())) return { label: dueRaw, urgent: false };
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startDue = new Date(due.getFullYear(), due.getMonth(), due.getDate()).getTime();
  const diffDays = Math.round((startDue - startToday) / (24 * 60 * 60 * 1000));
  if (diffDays === 0) return { label: 'Due today', urgent: true };
  if (diffDays === 1) return { label: 'Due tomorrow', urgent: true };
  if (diffDays < 0) return { label: `Overdue · ${formatIstDate(dueRaw)}`, urgent: true };
  if (diffDays <= 3) return { label: `Due in ${diffDays} days`, urgent: true };
  return { label: `Due ${formatIstDate(dueRaw)}`, urgent: false };
}

export function AssignmentsPage() {
  const { repo, activeRoll } = useAuth();
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [activeItem, setActiveItem] = useState<AssignmentRecord | null>(null);

  const query = useQuery({
    queryKey: ['assignments', activeRoll],
    queryFn: () => repo.getAssignments(activeRoll),
    enabled: Boolean(activeRoll),
  });

  const assignments = useMemo<AssignmentRecord[]>(
    () => (query.data?.assignments || []) as AssignmentRecord[],
    [query.data]
  );

  const categories = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of assignments) {
      const cat = getCategory(a);
      map.set(cat, (map.get(cat) || 0) + 1);
    }
    const entries = Array.from(map.entries()).map(([label, count]) => ({ label, count }));
    if (entries.length === 0) {
      return [
        { label: 'Assignment 1', count: 0 },
        { label: 'Assignment 2', count: 0 },
        { label: 'Presentation', count: 0 },
      ];
    }
    return entries;
  }, [assignments]);

  const effectiveCategory =
    selectedCategory && categories.some((c) => c.label === selectedCategory)
      ? selectedCategory
      : categories[0]?.label || '';

  const filtered = useMemo(
    () =>
      assignments.filter((a) => {
        if (!effectiveCategory) return true;
        return getCategory(a) === effectiveCategory;
      }),
    [assignments, effectiveCategory]
  );

  const openCount = filtered.filter((a) => {
    const status = str(a, 'status').toLowerCase();
    return status !== 'submitted' && status !== 'graded' && status !== 'completed';
  }).length;

  return (
    <div className="space-y-4 max-w-2xl mx-auto">
      {/* Category filter pills with circular count badges */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        {categories.map((cat) => {
          const active = cat.label === effectiveCategory;
          return (
            <button
              key={cat.label}
              type="button"
              onClick={() => setSelectedCategory(cat.label)}
              className={classNames(
                'inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0 border',
                active
                  ? 'bg-[#DCE8FA] border-[#DCE8FA] text-[#05245F] dark:bg-sky-950/60 dark:border-sky-800 dark:text-sky-200'
                  : 'bg-[#EEF3FC] border-transparent text-[#5B6475] hover:text-[#05245F] dark:bg-slate-800/80 dark:text-slate-300'
              )}
            >
              <span>{cat.label}</span>
              <span
                className={classNames(
                  'inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold tabular-nums',
                  active
                    ? 'bg-[#05245F] text-white'
                    : 'bg-white text-[#5B6475] dark:bg-slate-900 dark:text-slate-300'
                )}
              >
                {cat.count}
              </span>
            </button>
          );
        })}
      </div>

      {query.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : query.isError ? (
        <ErrorBanner error={query.error} onRetry={() => query.refetch()} />
      ) : (
        <>
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#5B6475] dark:text-slate-400">
            {openCount} Open {openCount === 1 ? 'Assignment' : 'Assignments'}
          </p>

          {filtered.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-8 w-8" />}
              title={`No items under ${effectiveCategory || 'this category'}`}
              description="New coursework and presentations will appear here once published by faculty."
            />
          ) : (
            <div className="space-y-3">
              {filtered.map((item, idx) => {
                const courseName = str(item, 'course_name', 'subject_name', 'title') || 'Assignment';
                const courseCode = str(item, 'course_code', 'subject_code');
                const category = getCategory(item);
                const faculty = str(item, 'faculty', 'faculty_name', 'teacher');
                const dueRaw = str(item, 'due_date', 'deadline', 'submission_date');
                const due = formatDueBadge(dueRaw);
                const status = str(item, 'status');

                return (
                  <button
                    key={str(item, 'id') || `${courseCode}-${idx}`}
                    type="button"
                    onClick={() => setActiveItem(item)}
                    className="w-full cvr-card p-4 flex items-center gap-3.5 text-left hover:border-[#DCE8FA] transition-colors cursor-pointer"
                  >
                    <div className="cvr-tile h-12 w-12 shrink-0 flex items-center justify-center text-[#05245F] dark:text-sky-300">
                      <FileText className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="text-sm font-bold text-[#111827] dark:text-white truncate">
                        {courseName}
                      </p>
                      <p className="text-xs text-[#5B6475] dark:text-slate-400 truncate tabular-nums">
                        {[category, courseCode].filter(Boolean).join(' · ')}
                      </p>
                      {faculty && (
                        <p className="text-xs text-[#8A94A6] truncate">{faculty}</p>
                      )}
                      {due.label && (
                        <div className="pt-1">
                          <span
                            className={classNames(
                              'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold',
                              status.toLowerCase() === 'submitted'
                                ? 'bg-[#DDF2EC] text-[#137A63]'
                                : due.urgent
                                  ? 'bg-[#FDECEA] text-[#B42318]'
                                  : 'bg-[#F0F3F8] text-[#5B6475]'
                            )}
                          >
                            <Clock className="h-3 w-3" />
                            {status.toLowerCase() === 'submitted' ? 'Submitted' : due.label}
                          </span>
                        </div>
                      )}
                    </div>
                    <ChevronRight className="h-4.5 w-4.5 text-[#8A94A6] shrink-0" />
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Detail Drawer / Modal */}
      {activeItem && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B1F44]/40 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setActiveItem(null)}
        >
          <Card
            className="w-full sm:max-w-lg rounded-b-none sm:rounded-3xl p-6 space-y-4 max-h-[85vh] overflow-y-auto"
          >
            <div
              className="flex items-start justify-between gap-3"
              onClick={(e) => e.stopPropagation()}
            >
              <div>
                <p className="text-xs font-semibold text-[#0A4AA8] uppercase tracking-wider">
                  {getCategory(activeItem)}
                </p>
                <h3 className="mt-1 text-lg font-bold text-[#111827] dark:text-white">
                  {str(activeItem, 'course_name', 'subject_name', 'title') || 'Assignment'}
                </h3>
                {str(activeItem, 'course_code', 'subject_code') && (
                  <p className="text-xs text-[#5B6475] tabular-nums">
                    {str(activeItem, 'course_code', 'subject_code')}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setActiveItem(null)}
                aria-label="Close"
                className="h-8 w-8 rounded-full bg-[#F0F3F8] flex items-center justify-center text-[#5B6475] hover:text-[#111827] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div
              className="space-y-3 text-sm text-[#1F2A44] dark:text-slate-300"
              onClick={(e) => e.stopPropagation()}
            >
              {str(activeItem, 'title') && (
                <div>
                  <p className="text-xs text-[#8A94A6]">Topic / Title</p>
                  <p className="font-medium">{str(activeItem, 'title')}</p>
                </div>
              )}
              {str(activeItem, 'description', 'instructions') && (
                <div>
                  <p className="text-xs text-[#8A94A6]">Instructions</p>
                  <p className="whitespace-pre-wrap leading-relaxed">
                    {str(activeItem, 'description', 'instructions')}
                  </p>
                </div>
              )}
              {str(activeItem, 'faculty', 'faculty_name') && (
                <div>
                  <p className="text-xs text-[#8A94A6]">Faculty</p>
                  <p>{str(activeItem, 'faculty', 'faculty_name')}</p>
                </div>
              )}
              {str(activeItem, 'due_date', 'deadline') && (
                <div>
                  <p className="text-xs text-[#8A94A6]">Due Date</p>
                  <p className="tabular-nums">
                    {formatIstDate(str(activeItem, 'due_date', 'deadline'))}
                  </p>
                </div>
              )}
              {str(activeItem, 'marks', 'max_marks') && (
                <div>
                  <p className="text-xs text-[#8A94A6]">Marks</p>
                  <p className="tabular-nums">{str(activeItem, 'marks', 'max_marks')}</p>
                </div>
              )}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
