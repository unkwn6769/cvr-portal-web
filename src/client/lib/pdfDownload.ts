export interface PdfFetchError {
  ok: false;
  code: string;
  message: string;
}

export interface PdfFetchSuccess {
  ok: true;
  blob: Blob;
  blobUrl: string;
}

export type PdfFetchResult = PdfFetchSuccess | PdfFetchError;

export interface CvrNativeBridge {
  saveAndOpenPdf: (base64Data: string, filename: string, openViewer: boolean) => void;
  setRefreshBlocked?: (blocked: boolean) => void;
  onRefreshComplete?: () => void;
  getAppVersion?: () => string;
  openExternalUrl?: (url: string) => void;
  canInstallPackages?: () => boolean;
  openInstallPermissionSettings?: () => void;
  cancelUpdateDownload?: () => void;
  installCachedUpdate?: () => void;
  downloadAndInstallUpdate?: (url: string) => void;
  getNotificationPermissionStatus?: () => 'granted' | 'denied' | 'unsupported';
  requestNotificationPermission?: () => void;
  openAppNotificationSettings?: () => void;
  isBackgroundAlertsEnabled?: () => boolean;
  setBackgroundAlertsEnabled?: (enabled: boolean) => void;
  checkNotificationsNow?: () => void;
  sendTestNotification?: () => boolean;
  consumePendingNotificationRoute?: () => string;
}

declare global {
  interface Window {
    CVRNative?: CvrNativeBridge;
  }
}

export function getCvrNativeBridge(): CvrNativeBridge | null {
  if (typeof window === 'undefined') return null;
  return window.CVRNative && typeof window.CVRNative.saveAndOpenPdf === 'function'
    ? window.CVRNative
    : null;
}

export function isAndroidWebView(): boolean {
  if (typeof navigator === 'undefined') return false;
  return Boolean(getCvrNativeBridge()) || /\bwv\b|Android.*Version\/\d/i.test(navigator.userAgent);
}

export function safePdfFilename(title: string): string {
  const cleaned = title.replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^_+|_+$/g, '');
  if (!cleaned) return 'document.pdf';
  return cleaned.toLowerCase().endsWith('.pdf') ? cleaned : `${cleaned}.pdf`;
}

export function buildDownloadUrl(url: string, title: string): string {
  try {
    const parsed = new URL(url, window.location.origin);
    parsed.searchParams.set('download', '1');
    parsed.searchParams.set('filename', safePdfFilename(title));
    return parsed.origin === window.location.origin
      ? `${parsed.pathname}${parsed.search}`
      : parsed.toString();
  } catch {
    const sep = url.includes('?') ? '&' : '?';
    return `${url}${sep}download=1&filename=${encodeURIComponent(safePdfFilename(title))}`;
  }
}

export async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read PDF bytes.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Fetches a PDF from a same-origin proxy URL and verifies that it is actually a PDF
 * (rejecting HTTP errors, JSON error payloads, and non-PDF content-types).
 */
export async function fetchValidatedPdfBlob(
  url: string,
  signal?: AbortSignal
): Promise<PdfFetchResult> {
  try {
    const res = await fetch(url, {
      credentials: 'same-origin',
      cache: 'no-store',
      signal,
    });
    const contentType = (res.headers.get('content-type') || '').toLowerCase();

    if (!res.ok || contentType.includes('application/json') || !contentType.includes('pdf')) {
      let code = `HTTP_${res.status}`;
      let message = 'The requested PDF could not be loaded.';
      if (contentType.includes('application/json')) {
        try {
          const json = (await res.json()) as {
            code?: string;
            message?: string;
            detail?: string;
          };
          if (json.code) code = json.code;
          if (json.message) message = json.message;
          else if (json.detail) message = json.detail;
        } catch {
          // ignore JSON parse failure
        }
      }
      return { ok: false, code, message };
    }

    const rawBlob = await res.blob();
    const headerText = await rawBlob.slice(0, 5).text();
    if (!headerText.startsWith('%PDF-')) {
      return {
        ok: false,
        code: 'INVALID_PDF',
        message: 'The server response was not a valid PDF document.',
      };
    }

    const pdfBlob = new Blob([rawBlob], { type: 'application/pdf' });
    const blobUrl = URL.createObjectURL(pdfBlob);
    return { ok: true, blob: pdfBlob, blobUrl };
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') {
      return { ok: false, code: 'ABORTED', message: 'Request cancelled.' };
    }
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      message: 'Unable to fetch the PDF. Please check your connection and try again.',
    };
  }
}

export function triggerBlobDownload(blobUrl: string, title: string): void {
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = safePdfFilename(title);
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export async function openPdfExternallyOnNative(blob: Blob, title: string): Promise<boolean> {
  const bridge = getCvrNativeBridge();
  if (!bridge) return false;
  const base64 = await blobToBase64(blob);
  bridge.saveAndOpenPdf(base64, safePdfFilename(title), true);
  return true;
}

export async function savePdfOnNativeOrWeb(
  url: string,
  blob: Blob | null,
  blobUrl: string | null,
  title: string
): Promise<void> {
  const bridge = getCvrNativeBridge();
  if (bridge && blob) {
    try {
      const base64 = await blobToBase64(blob);
      bridge.saveAndOpenPdf(base64, safePdfFilename(title), false);
      return;
    } catch {
      // Fallback to HTTPS ?download=1 handled by Android DownloadListener
    }
  }
  if (isAndroidWebView()) {
    window.location.href = buildDownloadUrl(url, title);
    return;
  }
  if (blobUrl) {
    triggerBlobDownload(blobUrl, title);
  } else {
    window.location.href = buildDownloadUrl(url, title);
  }
}

export async function downloadValidatedPdf(
  url: string,
  title: string
): Promise<PdfFetchError | null> {
  if (isAndroidWebView() && !getCvrNativeBridge()) {
    window.location.href = buildDownloadUrl(url, title);
    return null;
  }
  const result = await fetchValidatedPdfBlob(url);
  if (!result.ok) return result;
  await savePdfOnNativeOrWeb(url, result.blob, result.blobUrl, title);
  window.setTimeout(() => URL.revokeObjectURL(result.blobUrl), 2000);
  return null;
}
