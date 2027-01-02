import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, RefreshCw, ShieldAlert, Sparkles } from 'lucide-react';
import { BrandLogo, CampusBackground } from '../components/Layout';
import {
  fetchLatestAppVersion,
  getCurrentAppVersion,
  isUpdateAvailable,
  openUpdateDownloadUrl,
  type AppVersionInfo,
} from '../lib/appUpdate';

interface UpdatePageProps {
  updateInfo: AppVersionInfo | null;
  onUpdateInfo: (info: AppVersionInfo) => void;
  onDismissOptional: () => void;
}

export function UpdatePage({ updateInfo, onUpdateInfo, onDismissOptional }: UpdatePageProps) {
  const navigate = useNavigate();
  const [checking, setChecking] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const currentVersion = getCurrentAppVersion();

  const latestVersion = updateInfo?.latestVersion || currentVersion;
  const forceUpdate = Boolean(updateInfo?.forceUpdate);
  const downloadUrl =
    updateInfo?.downloadUrl || 'https://github.com/unkwn6769/cvr-portal-web/releases';
  const releaseNotes = updateInfo?.releaseNotes || '';

  // Prevent hardware/gesture Back from escaping /update when forceUpdate is active
  useEffect(() => {
    if (!forceUpdate) return;
    const blockBack = (e: Event) => {
      e.preventDefault();
    };
    window.addEventListener('cvr-android-back', blockBack);
    window.addEventListener('cvr-back-press', blockBack);
    return () => {
      window.removeEventListener('cvr-android-back', blockBack);
      window.removeEventListener('cvr-back-press', blockBack);
    };
  }, [forceUpdate]);

  const handleRecheck = async () => {
    setChecking(true);
    setStatusMessage(null);
    const info = await fetchLatestAppVersion();
    setChecking(false);
    if (!info) {
      setStatusMessage('Unable to check for updates right now. Please try again.');
      return;
    }
    onUpdateInfo(info);
    if (!isUpdateAvailable(currentVersion, info.latestVersion)) {
      setStatusMessage('You are already on the latest version.');
      if (!info.forceUpdate) {
        onDismissOptional();
        navigate('/', { replace: true });
      }
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center relative px-4 py-10 text-[#111827] dark:text-slate-100">
      <CampusBackground />
      <div className="relative z-10 w-full max-w-md cvr-card p-6 sm:p-8 space-y-6 shadow-xl">
        <div className="flex flex-col items-center text-center space-y-3">
          <BrandLogo size="md" />
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#E8EEF9] text-[#05245F] px-3 py-1 text-xs font-bold">
            {forceUpdate ? (
              <>
                <ShieldAlert className="h-3.5 w-3.5 text-[#B42318]" />
                Update Required
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" />
                Update Available
              </>
            )}
          </div>
          <h1 className="text-2xl font-bold text-[#05245F] dark:text-white tracking-tight">
            {forceUpdate ? 'Please update CVR Portal' : 'A newer version is ready'}
          </h1>
          <p className="text-sm text-[#5B6475] dark:text-slate-400 leading-relaxed">
            {forceUpdate
              ? 'This version of the app is no longer supported. Update now to continue accessing the portal.'
              : 'Install the latest build for fixes, smoother navigation, and improved reliability.'}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 rounded-2xl border border-[#E3E8F0] dark:border-slate-800 bg-[#F5F7FB] dark:bg-slate-800/60 p-4 text-center">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5B6475] dark:text-slate-400">
              Current
            </p>
            <p className="mt-1 text-base font-bold text-[#111827] dark:text-white tabular-nums">
              v{currentVersion.replace(/^v/i, '')}
            </p>
          </div>
          <div className="border-l border-[#E3E8F0] dark:border-slate-700">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5B6475] dark:text-slate-400">
              Latest
            </p>
            <p className="mt-1 text-base font-bold text-[#05245F] dark:text-sky-300 tabular-nums">
              v{latestVersion.replace(/^v/i, '')}
            </p>
          </div>
        </div>

        {releaseNotes && (
          <div className="rounded-2xl border border-[#E3E8F0] dark:border-slate-800 p-4 space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-wide text-[#05245F] dark:text-sky-300">
              What&apos;s New
            </p>
            <p className="text-xs text-[#374151] dark:text-slate-300 whitespace-pre-line leading-relaxed">
              {releaseNotes}
            </p>
          </div>
        )}

        {statusMessage && (
          <p className="text-xs text-center font-medium text-[#5B6475] dark:text-slate-400">
            {statusMessage}
          </p>
        )}

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => openUpdateDownloadUrl(downloadUrl)}
            className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#05245F] hover:bg-[#0A4AA8] text-white font-bold text-sm py-3.5 px-4 transition-colors cursor-pointer shadow-sm"
          >
            <Download className="h-4 w-4" />
            Update Now
          </button>

          <button
            type="button"
            onClick={handleRecheck}
            disabled={checking}
            className="w-full inline-flex items-center justify-center gap-2 rounded-2xl border border-[#DCE8FA] bg-white dark:bg-slate-900 hover:bg-[#F5F7FB] dark:hover:bg-slate-800 text-[#05245F] dark:text-slate-200 font-semibold text-sm py-2.5 px-4 transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} />
            {checking ? 'Checking…' : 'Check Again'}
          </button>

          {!forceUpdate && (
            <button
              type="button"
              onClick={() => {
                onDismissOptional();
                navigate('/', { replace: true });
              }}
              className="w-full text-center text-xs font-semibold text-[#5B6475] hover:text-[#05245F] py-2 cursor-pointer"
            >
              Not now
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
