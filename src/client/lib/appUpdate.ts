export interface AppVersionInfo {
  latestVersion: string;
  forceUpdate: boolean;
  downloadUrl: string;
  releaseNotes: string;
}

const DEFAULT_FALLBACK_URL = 'https://github.com/unkwn6769/cvr-portal-web/releases';

function parseSemverParts(version: string): number[] {
  const cleaned = version.trim().replace(/^v/i, '').split('-')[0] || '';
  if (!cleaned) return [0, 0, 0];
  const parts = cleaned.split('.').map((p) => {
    const n = Number.parseInt(p, 10);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  });
  while (parts.length < 3) parts.push(0);
  return parts.slice(0, 4);
}

/**
 * Returns >0 if a > b, <0 if a < b, 0 if equal (treating "1.0" == "1.0.0").
 */
export function compareVersions(a: string, b: string): number {
  const pa = parseSemverParts(a);
  const pb = parseSemverParts(b);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const av = pa[i] ?? 0;
    const bv = pb[i] ?? 0;
    if (av !== bv) return av > bv ? 1 : -1;
  }
  return 0;
}

export function getCurrentAppVersion(): string {
  if (typeof window !== 'undefined') {
    try {
      const nativeVersion = window.CVRNative?.getAppVersion?.();
      if (nativeVersion && nativeVersion.trim()) {
        return nativeVersion.trim();
      }
    } catch {
      // Ignore bridge errors and fall back
    }
  }
  const envVersion = import.meta.env.VITE_APP_VERSION;
  return typeof envVersion === 'string' && envVersion.trim() ? envVersion.trim() : '1.0.0';
}

export function isUpdateAvailable(currentVersion: string, latestVersion: string): boolean {
  if (!latestVersion.trim()) return false;
  return compareVersions(latestVersion, currentVersion) > 0;
}

export async function fetchLatestAppVersion(signal?: AbortSignal): Promise<AppVersionInfo | null> {
  try {
    const res = await fetch('/api/app/version', {
      method: 'GET',
      cache: 'no-store',
      credentials: 'same-origin',
      signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<AppVersionInfo>;
    const latestVersion =
      typeof data.latestVersion === 'string' && data.latestVersion.trim()
        ? data.latestVersion.trim()
        : '';
    if (!latestVersion) return null;
    const downloadUrl =
      typeof data.downloadUrl === 'string' && /^https?:\/\//i.test(data.downloadUrl.trim())
        ? data.downloadUrl.trim()
        : DEFAULT_FALLBACK_URL;
    return {
      latestVersion,
      forceUpdate: Boolean(data.forceUpdate),
      downloadUrl,
      releaseNotes: typeof data.releaseNotes === 'string' ? data.releaseNotes.trim() : '',
    };
  } catch {
    return null;
  }
}

export function openUpdateDownloadUrl(url: string): void {
  const safeUrl = /^https?:\/\//i.test(url.trim()) ? url.trim() : DEFAULT_FALLBACK_URL;
  if (typeof window === 'undefined') return;
  if (window.CVRNative?.openExternalUrl) {
    window.CVRNative.openExternalUrl(safeUrl);
    return;
  }
  window.open(safeUrl, '_blank', 'noopener,noreferrer');
}
