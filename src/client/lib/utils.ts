export function formatCurrencyInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatFileSize(size?: number | string | null): string {
  if (size === undefined || size === null || size === '') return '—';
  if (typeof size === 'string' && /[a-zA-Z]/.test(size)) return size;
  const bytes = Number(size);
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function safeProxyFileUrl(rawUrl?: string | null): string | null {
  if (!rawUrl) return null;
  if (rawUrl.startsWith('/api/files/')) return rawUrl;
  try {
    const parsed = new URL(rawUrl, 'https://communicator.cvr.ac.in');
    if (parsed.origin === 'https://communicator.cvr.ac.in') {
      return `/api/files${parsed.pathname}${parsed.search}`;
    }
  } catch {
    return null;
  }
  return null;
}

export function buildCourseFileProxyUrl(
  fileId?: string | number | null,
  downloadUrl?: string | null,
  roll?: string | null
): string | null {
  if (fileId !== undefined && fileId !== null && String(fileId).trim() !== '') {
    const encodedId = encodeURIComponent(String(fileId).trim());
    const cleanRoll = roll ? String(roll).trim() : '';
    if (cleanRoll && /^[A-Za-z0-9]{6,15}$/.test(cleanRoll)) {
      return `/api/files/api/v1/students/${encodeURIComponent(cleanRoll)}/course-files/file?id=${encodedId}`;
    }
    return `/api/files/api/v1/course-files/file?id=${encodedId}`;
  }
  return safeProxyFileUrl(downloadUrl);
}

export function buildRegulationFileProxyUrl(
  id?: string | number | null,
  downloadUrl?: string | null,
  roll?: string | null
): string | null {
  if (id !== undefined && id !== null && String(id).trim() !== '') {
    const encodedId = encodeURIComponent(String(id).trim());
    const cleanRoll = roll ? String(roll).trim() : '';
    if (cleanRoll && /^[A-Za-z0-9]{6,15}$/.test(cleanRoll)) {
      return `/api/files/api/v1/students/${encodeURIComponent(cleanRoll)}/regulations/file?id=${encodedId}`;
    }
    return `/api/files/api/v1/regulations/file?id=${encodedId}`;
  }
  return safeProxyFileUrl(downloadUrl);
}

export function classNames(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ');
}
