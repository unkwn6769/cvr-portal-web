import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { LogOut, Moon, Sun, Trash2 } from 'lucide-react';
import { ALL_FEATURE_FLAGS } from '../../shared/endpoints';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  clearDiagnostics,
  getDiagnostics,
  subscribeDiagnostics,
  type DiagnosticEntry,
} from '../lib/api/diagnostics';
import { Badge, Card, PageHeader, StatusNotice } from '../components/ui';
import { classNames } from '../lib/utils';

export function SettingsPage() {
  const {
    repo,
    isDemo,
    showPercentagesOverride,
    setShowPercentagesOverride,
    signOut,
  } = useAuth();
  const { theme, setTheme } = useTheme();
  const navigate = useNavigate();

  const [diagnostics, setDiagnostics] = useState<DiagnosticEntry[]>(() => getDiagnostics());

  useEffect(() => subscribeDiagnostics(() => setDiagnostics(getDiagnostics())), []);

  const versionQ = useQuery({
    queryKey: ['app-version'],
    queryFn: () => repo.getAppVersion(),
  });

  const featuresQ = useQuery({
    queryKey: ['features'],
    queryFn: () => repo.getFeatures(),
  });

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <PageHeader
        title="Settings & Diagnostics"
        subtitle="Appearance, display preferences, feature flags, and zero-PII client request telemetry."
        action={
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#B42318] hover:bg-[#991b1b] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            {isDemo ? 'Exit Demo' : 'Sign Out'}
          </button>
        }
      />

      {/* Appearance, Preferences & App Version */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="space-y-4">
          <h2 className="text-sm font-bold text-[#05245F] dark:text-white">
            Appearance &amp; Display
          </h2>

          <div className="flex items-center justify-between gap-4">
            <div className="text-xs">
              <p className="font-semibold text-[#111827] dark:text-white">Color Theme</p>
              <p className="text-[#5B6475] dark:text-slate-400">
                Light theme is default to match the official CVR portal.
              </p>
            </div>
            <div className="inline-flex rounded-full border border-[#E6EBF2] dark:border-slate-700 bg-[#F5F7FB] dark:bg-slate-800 p-1">
              <button
                type="button"
                onClick={() => setTheme('light')}
                className={classNames(
                  'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors',
                  theme === 'light'
                    ? 'bg-[#05245F] text-white'
                    : 'text-[#5B6475] hover:text-[#05245F]'
                )}
              >
                <Sun className="h-3.5 w-3.5" />
                Light
              </button>
              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={classNames(
                  'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors',
                  theme === 'dark'
                    ? 'bg-[#05245F] text-white'
                    : 'text-[#5B6475] dark:text-slate-300 hover:text-[#05245F]'
                )}
              >
                <Moon className="h-3.5 w-3.5" />
                Dark
              </button>
            </div>
          </div>

          <label className="flex items-start justify-between gap-4 text-xs cursor-pointer pt-3 border-t border-[#E3E8F0] dark:border-slate-800">
            <span>
              <span className="font-semibold block text-[#111827] dark:text-white">
                Show subject-wise percentages
              </span>
              <span className="text-[#5B6475] dark:text-slate-400">
                Upstream may return percentages even when{' '}
                <code>attendance_subjectwise_percentage</code> is false.
              </span>
            </span>
            <input
              type="checkbox"
              checked={showPercentagesOverride}
              onChange={(e) => setShowPercentagesOverride(e.target.checked)}
              className="mt-1 h-4 w-4 accent-[#05245F]"
            />
          </label>
        </Card>

        <Card className="space-y-3 text-xs">
          <h2 className="text-sm font-bold text-[#05245F] dark:text-white">
            Upstream App Version
          </h2>
          <div className="flex justify-between py-1.5 border-b border-[#E3E8F0] dark:border-slate-800">
            <span className="text-[#5B6475]">Minimum Supported</span>
            <span className="font-mono font-semibold text-[#111827] dark:text-white tabular-nums">
              {versionQ.data?.min_version || '—'}
            </span>
          </div>
          <div className="flex justify-between py-1.5 border-b border-[#E3E8F0] dark:border-slate-800">
            <span className="text-[#5B6475]">Latest Official</span>
            <span className="font-mono font-semibold text-[#111827] dark:text-white tabular-nums">
              {versionQ.data?.latest_version || '—'}
            </span>
          </div>
          <div className="flex justify-between py-1.5">
            <span className="text-[#5B6475]">Session Mode</span>
            <Badge variant={isDemo ? 'warning' : 'present'}>
              {isDemo ? 'Demo Account' : 'Live Upstream'}
            </Badge>
          </div>
        </Card>
      </div>

      {/* Feature Flags Inspector */}
      <Card className="space-y-3">
        <h2 className="text-sm font-bold text-[#05245F] dark:text-white">
          Feature Flags Inspector ({ALL_FEATURE_FLAGS.length})
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 text-xs">
          {ALL_FEATURE_FLAGS.map((flag) => {
            const enabled = featuresQ.data?.[flag];
            return (
              <div
                key={flag}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#E6EBF2] dark:border-slate-800 bg-[#F5F7FB]/60 dark:bg-slate-900/60 px-2.5 py-2"
              >
                <span className="font-mono text-[10px] truncate text-[#1F2A44] dark:text-slate-300" title={flag}>
                  {flag}
                </span>
                <Badge variant={enabled ? 'present' : 'neutral'}>
                  {enabled === undefined ? '—' : enabled ? 'ON' : 'OFF'}
                </Badge>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Lightweight Zero-PII API Diagnostics */}
      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-[#05245F] dark:text-white">
              API Diagnostics
            </h2>
            <p className="text-[11px] text-[#5B6475]">
              Tracks endpoint template, HTTP status, response top-level keys, and latency ms only — zero tokens, headers, bodies, or PII.
            </p>
          </div>
          <button
            type="button"
            onClick={() => clearDiagnostics()}
            className="inline-flex items-center gap-1 rounded-xl border border-[#E6EBF2] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-[#05245F] dark:text-slate-200 hover:bg-[#F5F7FB] cursor-pointer"
          >
            <Trash2 className="h-3 w-3" /> Clear
          </button>
        </div>

        <StatusNotice tone="info" title="Server-side semester results path">
          To adjust the unconfirmed semester results endpoint, configure{' '}
          <code>SEMESTER_RESULTS_PATH</code> on the server. Custom URLs cannot be entered from the
          browser for SSRF protection.
        </StatusNotice>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse min-w-[560px]">
            <thead>
              <tr className="border-b border-[#E3E8F0] dark:border-slate-800 text-[#5B6475]">
                <th className="py-2 text-left">Method</th>
                <th className="py-2 text-left">Endpoint Template</th>
                <th className="py-2 text-left">Keys</th>
                <th className="py-2 text-center">Status</th>
                <th className="py-2 text-right">Latency</th>
              </tr>
            </thead>
            <tbody>
              {diagnostics.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-[#8A94A6]">
                    No requests recorded yet.
                  </td>
                </tr>
              ) : (
                diagnostics.map((d) => (
                  <tr
                    key={d.id}
                    className="border-b border-[#E3E8F0]/70 dark:border-slate-800/70 last:border-b-0"
                  >
                    <td className="py-2 font-mono font-semibold text-[#05245F] dark:text-sky-300">
                      {d.method}
                    </td>
                    <td className="py-2 font-mono text-[11px] text-[#1F2A44] dark:text-slate-300">
                      {d.endpointTemplate}
                    </td>
                    <td
                      className="py-2 font-mono text-[10px] text-[#5B6475] dark:text-slate-400 max-w-[200px] truncate"
                      title={d.topLevelKeys?.join(', ') || undefined}
                    >
                      {d.topLevelKeys?.join(', ') || '—'}
                    </td>
                    <td className="py-2 text-center">
                      <Badge
                        variant={
                          d.status >= 200 && d.status < 300
                            ? 'present'
                            : d.status === 403
                              ? 'warning'
                              : 'absent'
                        }
                      >
                        {d.status}
                      </Badge>
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums text-[#5B6475]">
                      {d.latencyMs} ms
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
