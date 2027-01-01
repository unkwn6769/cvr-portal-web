import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, MessageSquarePlus, Send, Star, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Badge, Card, EmptyState, ErrorBanner, Skeleton } from '../components/ui';
import { formatIstDateTime } from '../lib/time';

function asList(raw: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(raw)) return raw as Array<Record<string, unknown>>;
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.grievances)) return obj.grievances as Array<Record<string, unknown>>;
    if (Array.isArray(obj.items)) return obj.items as Array<Record<string, unknown>>;
  }
  return [];
}

function asCategories(raw: unknown): string[] {
  if (!raw || typeof raw !== 'object') return [];
  const obj = raw as Record<string, unknown>;
  if (Array.isArray(obj.categories)) {
    return obj.categories.map((c) =>
      typeof c === 'string' ? c : String((c as Record<string, unknown>).label || (c as Record<string, unknown>).name || '')
    ).filter(Boolean);
  }
  return [];
}

export function GrievancesPage() {
  const { repo } = useAuth();
  const queryClient = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | number | null>(null);
  const [category, setCategory] = useState('Academics');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [replyText, setReplyText] = useState('');

  const optionsQuery = useQuery({
    queryKey: ['grievance-options'],
    queryFn: () => repo.getGrievanceOptions(),
  });

  const listQuery = useQuery({
    queryKey: ['grievances'],
    queryFn: () => repo.getGrievances(20, 0),
  });

  const detailQuery = useQuery({
    queryKey: ['grievance-detail', selectedId],
    queryFn: () => repo.getGrievanceDetail(selectedId!),
    enabled: selectedId !== null,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      repo.createGrievance({
        category,
        subject: subject.trim(),
        description: description.trim(),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['grievances'] });
      setSubject('');
      setDescription('');
      setFormOpen(false);
    },
  });

  const replyMutation = useMutation({
    mutationFn: () =>
      repo.sendGrievanceMessage(selectedId!, { message: replyText.trim() }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['grievance-detail', selectedId] });
      setReplyText('');
    },
  });

  const rateMutation = useMutation({
    mutationFn: (rating: number) => repo.rateGrievance(selectedId!, { rating }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['grievance-detail', selectedId] });
      queryClient.invalidateQueries({ queryKey: ['grievances'] });
    },
  });

  const categories = asCategories(optionsQuery.data);
  const list = asList(listQuery.data);
  const detail = (detailQuery.data || {}) as Record<string, unknown>;
  const messages = Array.isArray(detail.messages)
    ? (detail.messages as Array<Record<string, unknown>>)
    : [];

  return (
    <div className="space-y-5 max-w-2xl mx-auto">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-[#5B6475] dark:text-slate-400">
          Raise a concern and follow responses from the college desk.
        </p>
        <button
          type="button"
          onClick={() => setFormOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#05245F] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0B2A5C] cursor-pointer shrink-0"
        >
          <MessageSquarePlus className="h-4 w-4" />
          {formOpen ? 'Close' : 'Raise Grievance'}
        </button>
      </div>

      {formOpen && (
        <Card className="space-y-3">
          <h3 className="text-sm font-bold text-[#05245F] dark:text-white">
            New Grievance
          </h3>
          {createMutation.isError && <ErrorBanner error={createMutation.error} />}
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate();
            }}
          >
            <div>
              <label className="block text-xs font-semibold text-[#5B6475] mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-[#E6EBF2] bg-white px-3 py-2 text-sm text-[#111827] dark:bg-slate-900 dark:border-slate-700 dark:text-white"
              >
                {(categories.length > 0
                  ? categories
                  : ['Academics', 'Hostel', 'Transport', 'Fees', 'Other']
                ).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5B6475] mb-1">
                Subject
              </label>
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Short summary"
                className="w-full rounded-xl border border-[#E6EBF2] bg-white px-3 py-2 text-sm text-[#111827] dark:bg-slate-900 dark:border-slate-700 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5B6475] mb-1">
                Description
              </label>
              <textarea
                required
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Provide clear details to help resolve this faster"
                className="w-full rounded-xl border border-[#E6EBF2] bg-white px-3 py-2 text-sm text-[#111827] dark:bg-slate-900 dark:border-slate-700 dark:text-white"
              />
            </div>
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="inline-flex items-center gap-2 rounded-xl bg-[#05245F] px-5 py-2.5 text-sm font-semibold text-white cursor-pointer disabled:opacity-60"
            >
              {createMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Submit
            </button>
          </form>
        </Card>
      )}

      {listQuery.isLoading ? (
        <Skeleton className="h-36 w-full" />
      ) : listQuery.isError ? (
        <ErrorBanner error={listQuery.error} onRetry={() => listQuery.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState
          icon={<MessageSquarePlus className="h-8 w-8" />}
          title="No grievances filed"
          description="Use the button above if you need assistance from the college administration."
        />
      ) : (
        <div className="space-y-3">
          {list.map((g, idx) => {
            const id = (g.id ?? idx) as string | number;
            const status = String(g.status || 'Open');
            return (
              <button
                key={String(id)}
                type="button"
                onClick={() => setSelectedId(id)}
                className="w-full cvr-card p-4 text-left space-y-1.5 hover:border-[#DCE8FA] transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-[#111827] dark:text-white truncate">
                    {String(g.subject || g.title || 'Grievance')}
                  </p>
                  <Badge
                    variant={
                      status.toLowerCase().includes('resolv') || status.toLowerCase().includes('clos')
                        ? 'present'
                        : 'info'
                    }
                  >
                    {status}
                  </Badge>
                </div>
                <p className="text-xs text-[#5B6475]">
                  {[g.category, g.created_at ? formatIstDateTime(String(g.created_at)) : null]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </button>
            );
          })}
        </div>
      )}

      {selectedId !== null && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B1F44]/40 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setSelectedId(null)}
        >
          <Card className="w-full sm:max-w-lg rounded-b-none sm:rounded-3xl p-5 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-2" onClick={(e) => e.stopPropagation()}>
              <div>
                <h3 className="text-base font-bold text-[#05245F] dark:text-white">
                  {String(detail.subject || detail.title || 'Grievance Details')}
                </h3>
                {Boolean(detail.category) && (
                  <p className="text-xs text-[#5B6475]">{String(detail.category)}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                aria-label="Close"
                className="h-8 w-8 rounded-full bg-[#F0F3F8] flex items-center justify-center text-[#5B6475] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3" onClick={(e) => e.stopPropagation()}>
              {detailQuery.isLoading ? (
                <Skeleton className="h-28 w-full" />
              ) : detailQuery.isError ? (
                <ErrorBanner error={detailQuery.error} />
              ) : (
                <>
                  {Boolean(detail.description) && (
                    <p className="text-sm text-[#1F2A44] dark:text-slate-300 whitespace-pre-wrap">
                      {String(detail.description)}
                    </p>
                  )}

                  {messages.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-[#E3E8F0] dark:border-slate-800">
                      {messages.map((m, i) => (
                        <div
                          key={i}
                          className="rounded-xl bg-[#F5F7FB] dark:bg-slate-800 p-3 text-xs space-y-1"
                        >
                          <p className="font-semibold text-[#05245F] dark:text-sky-300">
                            {String(m.sender || m.role || 'Update')}
                          </p>
                          <p className="text-[#1F2A44] dark:text-slate-200">
                            {String(m.message || m.text || '')}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  <form
                    className="flex items-center gap-2 pt-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!replyText.trim()) return;
                      replyMutation.mutate();
                    }}
                  >
                    <input
                      type="text"
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Write a reply..."
                      className="flex-1 rounded-xl border border-[#E6EBF2] bg-white px-3 py-2 text-xs text-[#111827] dark:bg-slate-900 dark:border-slate-700 dark:text-white"
                    />
                    <button
                      type="submit"
                      disabled={replyMutation.isPending || !replyText.trim()}
                      className="h-9 w-9 rounded-xl bg-[#05245F] text-white flex items-center justify-center cursor-pointer disabled:opacity-50"
                      aria-label="Send reply"
                    >
                      <Send className="h-4 w-4" />
                    </button>
                  </form>

                  <div className="flex items-center gap-2 pt-2 border-t border-[#E3E8F0] dark:border-slate-800">
                    <span className="text-xs text-[#5B6475]">Rate resolution:</span>
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => rateMutation.mutate(star)}
                        className="text-[#E8A400] hover:scale-110 transition-transform cursor-pointer"
                        aria-label={`Rate ${star} stars`}
                      >
                        <Star className="h-4 w-4" />
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
