import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { BrandLogo, CampusBackground } from '../components/Layout';
import {
  fetchLatestAppVersion,
  getCurrentAppVersion,
  isUpdateAvailable,
  openUpdateDownloadUrl,
  type AppVersionInfo,
} from '../lib/appUpdate';

type UpdateUiState =
  | 'idle'
  | 'downloading'
  | 'verifying'
  | 'permission_required'
  | 'installing'
  | 'cancelled'
  | 'error';

interface UpdateStateEventDetail {
  state?: UpdateUiState;
  progress?: number;
  downloadedBytes?: number;
  totalBytes?: number;
  message?: string;
}

interface UpdatePageProps {
  updateInfo: AppVersionInfo | null;
  onUpdateInfo: (info: AppVersionInfo) => void;
  onDismissOptional: () => void;
}

function formatBytesMb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0.0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function UpdatePage({ updateInfo, onUpdateInfo, onDismissOptional }: UpdatePageProps) {
  const navigate = useNavigate();
  const [checking, setChecking] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [uiState, setUiState] = useState<UpdateUiState>('idle');
  const [progress, setProgress] = useState<number>(-1);
  const [downloadedBytes, setDownloadedBytes] = useState<number>(0);
  const [totalBytes, setTotalBytes] = useState<number>(-1);
  const [stateMessage, setStateMessage] = useState<string>('');

  const currentVersion = getCurrentAppVersion();
  const latestVersion = updateInfo?.latestVersion || currentVersion;
  const forceUpdate = Boolean(updateInfo?.forceUpdate);
  const downloadUrl =
    updateInfo?.downloadUrl || 'https://github.com/unkwn6769/cvr-portal-web/releases';
  const releaseNotes = updateInfo?.releaseNotes || '';
  const hasNativeUpdater =
    typeof window !== 'undefined' &&
    typeof window.CVRNative?.downloadAndInstallUpdate === 'function';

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

  // Listen for native Android in-app update download/install state events
  useEffect(() => {
    const onUpdateState = (event: Event) => {
      const detail = (event as CustomEvent<UpdateStateEventDetail>).detail;
      if (!detail || !detail.state) return;
      setUiState(detail.state);
      if (typeof detail.progress === 'number') setProgress(detail.progress);
      if (typeof detail.downloadedBytes === 'number') setDownloadedBytes(detail.downloadedBytes);
      if (typeof detail.totalBytes === 'number') setTotalBytes(detail.totalBytes);
      setStateMessage(typeof detail.message === 'string' ? detail.message : '');
    };
    window.addEventListener('cvr-update-state', onUpdateState);
    return () => window.removeEventListener('cvr-update-state', onUpdateState);
  }, []);

  // Re-check install permission automatically when returning from Android Settings
  useEffect(() => {
    if (uiState !== 'permission_required') return;
    const onResume = () => {
      if (document.visibilityState === 'visible' && window.CVRNative?.canInstallPackages?.()) {
        setStateMessage('Permission enabled. Tap Install Update to finish.');
      }
    };
    document.addEventListener('visibilitychange', onResume);
    return () => document.removeEventListener('visibilitychange', onResume);
  }, [uiState]);

  const handleStartUpdate = () => {
    setStatusMessage(null);
    if (hasNativeUpdater && window.CVRNative?.downloadAndInstallUpdate) {
      setUiState('downloading');
      setProgress(-1);
      setDownloadedBytes(0);
      setTotalBytes(-1);
      setStateMessage('Starting download…');
      window.CVRNative.downloadAndInstallUpdate(downloadUrl);
      return;
    }
    openUpdateDownloadUrl(downloadUrl);
  };

  const handleCancel = () => {
    window.CVRNative?.cancelUpdateDownload?.();
  };

  const handleOpenSettings = () => {
    window.CVRNative?.openInstallPermissionSettings?.();
  };

  const handleInstallCached = () => {
    window.CVRNative?.installCachedUpdate?.();
  };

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

  const isBusy = uiState === 'downloading' || uiState === 'verifying';
  const pctLabel = progress >= 0 ? `${Math.min(100, Math.max(0, progress))}%` : '';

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

        {(uiState === 'downloading' || uiState === 'verifying') && (
          <div className="rounded-2xl border border-[#DCE8FA] bg-[#F5F8FD] dark:bg-slate-800/60 p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-semibold text-[#05245F] dark:text-sky-300">
              <span>{uiState === 'verifying' ? 'Verifying APK…' : 'Downloading update…'}</span>
              <span className="tabular-nums">{pctLabel || 'Please wait'}</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#DCE8FA] dark:bg-slate-700">
              <div
                className={`h-full rounded-full bg-[#05245F] transition-all duration-150 ${
                  progress < 0 || uiState === 'verifying' ? 'w-2/3 animate-pulse' : ''
                }`}
                style={
                  progress >= 0 && uiState === 'downloading'
                    ? { width: `${Math.min(100, Math.max(2, progress))}%` }
                    : undefined
                }
              />
            </div>
            {downloadedBytes > 0 && (
              <p className="text-[11px] text-[#5B6475] dark:text-slate-400 tabular-nums">
                {totalBytes > 0
                  ? `${formatBytesMb(downloadedBytes)} / ${formatBytesMb(totalBytes)}`
                  : `${formatBytesMb(downloadedBytes)} downloaded`}
              </p>
            )}
          </div>
        )}

        {uiState === 'permission_required' && (
          <div className="rounded-2xl border border-[#F3D9A4] bg-[#FFF8E6] p-4 space-y-2 text-xs text-[#7A5A00]">
            <div className="flex items-center gap-2 font-bold">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              Allow app installs from CVR Portal
            </div>
            <p className="leading-relaxed">
              {stateMessage ||
                'Your update is downloaded and verified. Enable "Install unknown apps" for CVR Portal in Settings, then return here to finish installing.'}
            </p>
          </div>
        )}

        {uiState === 'installing' && (
          <div className="rounded-2xl border border-[#BBE5D6] bg-[#EDF9F4] p-3.5 text-xs font-medium text-[#0E6245] flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{stateMessage || 'Opening Android installer…'}</span>
          </div>
        )}

        {uiState === 'cancelled' && (
          <p className="text-xs text-center font-medium text-[#5B6475] dark:text-slate-400">
            {stateMessage || 'Download cancelled.'}
          </p>
        )}

        {uiState === 'error' && (
          <div className="rounded-2xl border border-[#F0C2BF] bg-[#FDECEA] p-3.5 text-xs text-[#B42318] space-y-1">
            <p className="font-bold">Update failed</p>
            <p>{stateMessage || 'Could not download or verify the update.'}</p>
          </div>
        )}

        {statusMessage && (
          <p className="text-xs text-center font-medium text-[#5B6475] dark:text-slate-400">
            {statusMessage}
          </p>
        )}

        <div className="space-y-2.5">
          {uiState === 'downloading' ? (
            <button
              type="button"
              onClick={handleCancel}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl border border-[#F0C2BF] bg-[#FDECEA] hover:bg-[#FBDAD7] text-[#B42318] font-bold text-sm py-3 px-4 transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
              Cancel Download
            </button>
          ) : uiState === 'permission_required' ? (
            <>
              <button
                type="button"
                onClick={handleOpenSettings}
                className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#05245F] hover:bg-[#0A4AA8] text-white font-bold text-sm py-3.5 px-4 transition-colors cursor-pointer shadow-sm"
              >
                <ShieldCheck className="h-4 w-4" />
                Allow Installs in Settings
              </button>
              <button
                type="button"
                onClick={handleInstallCached}
                className="w-full inline-flex items-center justify-center gap-2 rounded-2xl border border-[#DCE8FA] bg-white dark:bg-slate-900 hover:bg-[#F5F7FB] text-[#05245F] font-semibold text-sm py-2.5 px-4 transition-colors cursor-pointer"
              >
                <Download className="h-4 w-4" />
                Install Downloaded Update
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={handleStartUpdate}
              disabled={isBusy}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#05245F] hover:bg-[#0A4AA8] text-white font-bold text-sm py-3.5 px-4 transition-colors cursor-pointer shadow-sm disabled:opacity-60"
            >
              <Download className="h-4 w-4" />
              {uiState === 'error' ? 'Retry Update' : 'Update Now'}
            </button>
          )}

          {uiState === 'error' && (
            <button
              type="button"
              onClick={() => openUpdateDownloadUrl(downloadUrl)}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl border border-[#DCE8FA] bg-white dark:bg-slate-900 hover:bg-[#F5F7FB] text-[#05245F] font-semibold text-sm py-2.5 px-4 transition-colors cursor-pointer"
            >
              <ExternalLink className="h-4 w-4" />
              Download in Browser
            </button>
          )}

          <button
            type="button"
            onClick={handleRecheck}
            disabled={checking || isBusy}
            className="w-full inline-flex items-center justify-center gap-2 rounded-2xl border border-[#DCE8FA] bg-white dark:bg-slate-900 hover:bg-[#F5F7FB] dark:hover:bg-slate-800 text-[#05245F] dark:text-slate-200 font-semibold text-sm py-2.5 px-4 transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} />
            {checking ? 'Checking…' : 'Check Again'}
          </button>

          {!forceUpdate && !isBusy && (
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
