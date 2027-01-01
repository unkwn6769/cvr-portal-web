import { type ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Info, Lock, RefreshCw, ShieldAlert } from 'lucide-react';
import { classNames } from '../lib/utils';
import { ApiClientError } from '../lib/api';
import { formatRetryAfter } from '../lib/time';

export function Card({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={classNames('cvr-card p-5', className)}>{children}</div>;
}

export function Badge({
  children,
  variant = 'neutral',
  className,
}: {
  children: ReactNode;
  variant?: 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'navy' | 'gold' | 'present' | 'absent';
  className?: string;
}) {
  const styles: Record<string, string> = {
    neutral: 'bg-[#F0F3F8] text-[#5B6475] dark:bg-slate-800 dark:text-slate-300',
    success: 'bg-[#DDF2EC] text-[#137A63] dark:bg-emerald-950/60 dark:text-emerald-300',
    present: 'bg-[#DDF2EC] text-[#137A63] dark:bg-emerald-950/60 dark:text-emerald-300',
    warning: 'bg-[#FFF1D6] text-[#7A5A00] border border-[#F3D9A4] dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60',
    gold: 'bg-[#FFF1D6] text-[#7A5A00] border border-[#E5B53A] dark:bg-amber-950/60 dark:text-amber-300',
    danger: 'bg-[#FDECEA] text-[#B42318] border border-[#F0C2BF] dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60',
    absent: 'bg-[#FDECEA] text-[#B42318] dark:bg-rose-950/60 dark:text-rose-300',
    info: 'bg-[#E8EEF9] text-[#05245F] dark:bg-sky-950/60 dark:text-sky-300',
    navy: 'bg-[#05245F] text-white',
  };

  return (
    <span
      className={classNames(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums',
        styles[variant],
        className
      )}
    >
      {children}
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={classNames(
        'animate-pulse rounded-2xl bg-[#E8EEF9]/80 dark:bg-slate-800/80',
        className
      )}
    />
  );
}

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#05245F] dark:text-white">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-0.5 text-sm text-[#5B6475] dark:text-slate-400">{subtitle}</p>
        )}
      </div>
      {action && <div className="flex items-center gap-2">{action}</div>}
    </div>
  );
}

export function SegmentedTabs<T extends string>({
  options,
  value,
  onChange,
  variant = 'navy',
}: {
  options: Array<{ id: T; label: string; count?: number }>;
  value: T;
  onChange: (next: T) => void;
  variant?: 'navy' | 'soft';
}) {
  return (
    <div
      className={classNames(
        'flex rounded-full p-1 border border-[#E6EBF2] dark:border-slate-800',
        variant === 'navy' ? 'bg-white dark:bg-slate-900 shadow-xs' : 'bg-[#EEF3FC] dark:bg-slate-800/70'
      )}
    >
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            className={classNames(
              'flex-1 rounded-full px-4 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap',
              active
                ? 'bg-[#05245F] text-white shadow-xs'
                : 'text-[#5B6475] dark:text-slate-300 hover:text-[#05245F]'
            )}
          >
            {opt.label}
            {typeof opt.count === 'number' ? ` (${opt.count})` : ''}
          </button>
        );
      })}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#DCE8FA] dark:border-slate-700 bg-white/70 dark:bg-slate-900/50 px-6 py-10 text-center">
      {icon && <div className="mb-3 text-[#8A94A6]">{icon}</div>}
      <p className="text-sm font-semibold text-[#111827] dark:text-slate-200">{title}</p>
      {description && (
        <p className="mt-1 max-w-md text-xs text-[#5B6475] dark:text-slate-400">{description}</p>
      )}
    </div>
  );
}

export function PolicyDisabledCard({
  feature,
  title,
  description,
}: {
  feature: string;
  title: string;
  description?: string;
}) {
  return (
    <Card className="flex flex-col items-center text-center py-12 space-y-3">
      <div className="h-14 w-14 rounded-2xl bg-[#E8EEF9] dark:bg-slate-800 flex items-center justify-center text-[#05245F] dark:text-sky-300">
        <Lock className="h-6 w-6" />
      </div>
      <div className="space-y-1">
        <h2 className="text-base font-bold text-[#111827] dark:text-white">{title}</h2>
        <p className="text-sm text-[#5B6475] dark:text-slate-400 max-w-md">
          {description || 'This feature is temporarily turned off upstream due to college academic policies.'}
        </p>
      </div>
      <Badge variant="neutral">Policy flag: {feature}</Badge>
    </Card>
  );
}

export function ErrorBanner({
  error,
  onRetry,
}: {
  error: unknown;
  onRetry?: () => void;
}) {
  const isApiErr = error instanceof ApiClientError;
  const status = isApiErr ? error.status : 0;
  const isRateLimited = status === 429;
  const isBlocked = isApiErr && error.code === 'ACCOUNT_BLOCKED';
  const isPolicyDisabled = status === 403 && isApiErr && Boolean(error.featureDisabled);
  const message =
    error instanceof Error ? error.message : 'Something went wrong while loading this section.';

  if (isPolicyDisabled) {
    return (
      <div className="flex items-start gap-3 rounded-2xl border border-[#DCE8FA] dark:border-sky-900/70 bg-[#E8EEF9]/90 dark:bg-sky-950/30 p-4 text-sm text-[#05245F] dark:text-sky-200">
        <Info className="h-5 w-5 shrink-0 mt-0.5 text-[#0A4AA8] dark:text-sky-400" />
        <div className="flex-1">
          <p className="font-semibold">Temporarily turned off by policy</p>
          <p className="mt-0.5 text-xs text-[#1F2A44] dark:text-sky-300">{message}</p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={classNames(
        'flex items-start gap-3 rounded-2xl border p-4 text-sm',
        isRateLimited
          ? 'border-[#F3D9A4] bg-[#FFF1D6] text-[#7A5A00]'
          : 'border-[#F0C2BF] bg-[#FDECEA] text-[#B42318]'
      )}
    >
      {isRateLimited ? (
        <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5 text-[#E8A400]" />
      ) : (
        <AlertCircle className="h-5 w-5 shrink-0 mt-0.5 text-[#B42318]" />
      )}
      <div className="flex-1">
        <p className="font-semibold">
          {isBlocked
            ? 'Account Blocked'
            : isRateLimited
              ? 'Please wait before trying again'
              : status === 503
                ? 'Server configuration required'
                : 'Unable to load data'}
        </p>
        <p className="mt-0.5 text-xs opacity-90">{message}</p>
        {isApiErr && typeof error.retryAfter === 'number' && error.retryAfter > 0 && (
          <p className="mt-1 text-xs font-semibold">
            Retry available in {formatRetryAfter(error.retryAfter)}.
          </p>
        )}
      </div>
      {onRetry && status !== 429 && status !== 401 && status !== 403 && !isBlocked && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-[#05245F] border border-[#E6EBF2] hover:bg-[#F5F7FB] cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      )}
    </div>
  );
}

export function StatusNotice({
  tone = 'info',
  title,
  children,
}: {
  tone?: 'info' | 'warning' | 'success';
  title: string;
  children?: ReactNode;
}) {
  const styles = {
    info: 'border-[#DCE8FA] bg-[#E8EEF9] text-[#05245F] dark:border-sky-900/60 dark:bg-sky-950/30 dark:text-sky-200',
    warning: 'border-[#F3D9A4] bg-[#FFF1D6] text-[#7A5A00] dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200',
    success: 'border-[#BFE4DA] bg-[#DDF2EC] text-[#137A63] dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200',
  };
  const Icon = tone === 'success' ? CheckCircle2 : tone === 'warning' ? ShieldAlert : Info;

  return (
    <div className={classNames('flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm', styles[tone])}>
      <Icon className="h-4.5 w-4.5 shrink-0 mt-0.5" />
      <div className="space-y-0.5 text-xs sm:text-sm">
        <p className="font-semibold">{title}</p>
        {children && <div className="text-xs opacity-90">{children}</div>}
      </div>
    </div>
  );
}
