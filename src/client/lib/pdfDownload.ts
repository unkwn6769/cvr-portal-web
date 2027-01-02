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

export function safePdfFilename(title: string): string {
  const cleaned = title.replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^_+|_+$/g, '');
  if (!cleaned) return 'document.pdf';
  return cleaned.toLowerCase().endsWith('.pdf') ? cleaned : `${cleaned}.pdf`;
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

export async function downloadValidatedPdf(
  url: string,
  title: string
): Promise<PdfFetchError | null> {
  const result = await fetchValidatedPdfBlob(url);
  if (!result.ok) return result;
  triggerBlobDownload(result.blobUrl, title);
  window.setTimeout(() => URL.revokeObjectURL(result.blobUrl), 2000);
  return null;
}
