import { useQuery } from '@tanstack/react-query';
import { BookOpen, CheckCircle2, Library as LibraryIcon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { EmptyState, ErrorBanner, Skeleton } from '../components/ui';
import { formatIstDate, formatIstDateTime } from '../lib/time';

export function LibraryPage() {
  const { repo, activeRoll } = useAuth();

  const query = useQuery({
    queryKey: ['library', activeRoll],
    queryFn: () => repo.getLibrary(activeRoll),
    enabled: Boolean(activeRoll),
  });

  const data = query.data;
  const books = data?.books || [];
  const count = data?.pending_count ?? books.length;
  const syncedRaw = data?.last_updated_at || data?.as_of;

  return (
    <div className="space-y-4 max-w-2xl mx-auto">
      {query.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : query.isError ? (
        <ErrorBanner error={query.error} onRetry={() => query.refetch()} />
      ) : (
        <>
          {/* Summary Banner */}
          {count > 0 ? (
            <div className="flex items-center gap-3 rounded-2xl border border-[#F0C2BF] bg-[#FDECEA] px-4 py-3.5 text-[#B42318]">
              <LibraryIcon className="h-5 w-5 shrink-0" />
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="text-xl font-bold tabular-nums">{count}</span>
                <span className="text-sm font-semibold">
                  {count === 1 ? 'Book Checked Out' : 'Books Checked Out'}
                </span>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3 rounded-2xl border border-[#BFE4DA] bg-[#DDF2EC] px-4 py-3.5 text-[#137A63]">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <span className="text-sm font-semibold">No pending library books</span>
            </div>
          )}

          {syncedRaw && (
            <p className="text-xs text-[#8A94A6] px-1">
              Last synced: {formatIstDateTime(syncedRaw)}
            </p>
          )}

          {books.length === 0 ? (
            <EmptyState
              icon={<BookOpen className="h-8 w-8" />}
              title="All clear!"
              description="You currently have no books checked out from the college library."
            />
          ) : (
            <div className="space-y-3">
              {books.map((book, idx) => (
                <div
                  key={book.accession_no || `${book.title}-${idx}`}
                  className="cvr-card p-4 flex items-start gap-3.5"
                >
                  <div className="cvr-tile h-12 w-12 shrink-0 flex items-center justify-center text-[#05245F] dark:text-sky-300">
                    <BookOpen className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-sm font-bold text-[#111827] dark:text-white leading-snug">
                      {book.title || 'Untitled Book'}
                    </p>
                    {book.author && (
                      <p className="text-xs text-[#5B6475] dark:text-slate-400">
                        {book.author}
                      </p>
                    )}
                    <p className="text-[11px] text-[#8A94A6] tabular-nums flex flex-wrap gap-x-3 gap-y-0.5 pt-0.5">
                      {book.accession_no && <span>Acc. No: {book.accession_no}</span>}
                      {book.issued_on && <span>Checked out: {formatIstDate(book.issued_on)}</span>}
                      {book.due_date && (
                        <span className="text-[#B42318] font-medium">
                          Due: {formatIstDate(book.due_date)}
                        </span>
                      )}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
