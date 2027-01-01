import type { ServerConfig } from './config.js';

export interface UpstreamResult {
  ok: boolean;
  status: number;
  contentType: string;
  data?: unknown;
  newToken?: string | null;
  accountBlocked?: boolean;
  error?: {
    code: 'CONFIG_MISSING' | 'UPSTREAM_BLOCKED' | 'UPSTREAM_RATE_LIMITED' | 'UPSTREAM_ERROR' | 'UPSTREAM_TIMEOUT' | 'ACCOUNT_BLOCKED';
    message: string;
    detail?: string;
    retryAfter?: number;
  };
  headers: Headers;
}

export function buildUpstreamHeaders(
  config: ServerConfig,
  installId: string,
  bearerToken?: string | null,
  hasJsonBody = false
): Headers {
  const headers = new Headers();
  headers.set('x-platform', 'ios');
  headers.set('x-os-version', '27.3');
  headers.set('x-app-version', '1.0.11');
  headers.set('x-app-build', '9');
  headers.set('x-install-id', installId);
  headers.set('x-app-key', config.cvrAppKey);
  headers.set('Accept-Language', 'en-IN,en;q=0.9');
  headers.set('Accept', 'application/json');
  headers.set('User-Agent', 'CVRCollegeofEngineering/9 CFNetwork/3896.300.71.1.4 Darwin/27.3.0');

  if (bearerToken) {
    headers.set('Authorization', `Bearer ${bearerToken}`);
  }
  if (hasJsonBody) {
    headers.set('Content-Type', 'application/json');
  }

  return headers;
}

export async function fetchUpstreamJson(
  config: ServerConfig,
  options: {
    method: 'GET' | 'POST' | 'DELETE';
    pathWithQuery: string;
    installId: string;
    bearerToken?: string | null;
    body?: unknown;
  }
): Promise<UpstreamResult> {
  if (!config.cvrAppKey) {
    return {
      ok: false,
      status: 503,
      contentType: 'application/json',
      headers: new Headers(),
      error: {
        code: 'CONFIG_MISSING',
        message: 'CVR_APP_KEY is not set in .env. Configure CVR_APP_KEY on the server to connect to the live CVR portal.',
      },
    };
  }

  const targetUrl = new URL(options.pathWithQuery, config.cvrApiBaseUrl);
  const baseOrigin = new URL(config.cvrApiBaseUrl).origin;
  if (targetUrl.origin !== baseOrigin) {
    return {
      ok: false,
      status: 403,
      contentType: 'application/json',
      headers: new Headers(),
      error: {
        code: 'UPSTREAM_BLOCKED',
        message: 'Blocked unexpected upstream host.',
      },
    };
  }

  const hasBody = options.body !== undefined && options.method !== 'GET';
  const headers = buildUpstreamHeaders(config, options.installId, options.bearerToken, hasBody);

  let response: Response;
  try {
    response = await fetch(targetUrl.toString(), {
      method: options.method,
      headers,
      body: hasBody ? JSON.stringify(options.body) : undefined,
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    } as RequestInit);
  } catch (err) {
    const isTimeout = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
    return {
      ok: false,
      status: isTimeout ? 504 : 502,
      contentType: 'application/json',
      headers: new Headers(),
      error: {
        code: isTimeout ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_ERROR',
        message: isTimeout
          ? 'The college portal took too long to respond. Please try again.'
          : 'Unable to reach the college portal right now.',
      },
    };
  }

  const newToken = response.headers.get('x-new-token')?.trim() || null;
  const accountBlocked = Boolean(response.headers.get('x-account-blocked'));
  if (accountBlocked) {
    return {
      ok: false,
      status: 403,
      contentType: 'application/json',
      headers: response.headers,
      accountBlocked: true,
      error: {
        code: 'ACCOUNT_BLOCKED',
        message: 'This account is currently blocked. Please contact the college office.',
      },
    };
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase();

  // Always inspect Content-Type BEFORE parsing JSON (guards against Cloudflare HTML challenges)
  if (!contentType.includes('application/json')) {
    if (response.status === 429) {
      const retryRaw = response.headers.get('retry-after');
      const retryAfter = retryRaw ? Number.parseInt(retryRaw, 10) : undefined;
      return {
        ok: false,
        status: 429,
        contentType,
        headers: response.headers,
        newToken,
        error: {
          code: 'UPSTREAM_RATE_LIMITED',
          message: 'Upstream portal rate-limited this request. Please wait before trying again.',
          retryAfter: Number.isFinite(retryAfter) ? retryAfter : undefined,
        },
      };
    }

    if (contentType.includes('text/html') || response.status === 403 || response.status === 503) {
      return {
        ok: false,
        status: response.status >= 400 ? response.status : 502,
        contentType,
        headers: response.headers,
        newToken,
        error: {
          code: 'UPSTREAM_BLOCKED',
          message: 'The upstream portal returned an unexpected verification page or blocked this request.',
        },
      };
    }

    return {
      ok: false,
      status: response.status >= 400 ? response.status : 502,
      contentType,
      headers: response.headers,
      newToken,
      error: {
        code: 'UPSTREAM_ERROR',
        message: 'Received an unexpected non-JSON response from the college portal.',
      },
    };
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    return {
      ok: false,
      status: 502,
      contentType,
      headers: response.headers,
      newToken,
      error: {
        code: 'UPSTREAM_ERROR',
        message: 'Upstream portal returned malformed JSON.',
      },
    };
  }

  if (response.status === 429) {
    const retryRaw = response.headers.get('retry-after');
    const retryAfter = retryRaw ? Number.parseInt(retryRaw, 10) : undefined;
    const obj = data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
    const detail = typeof obj.detail === 'string' ? obj.detail : typeof obj.message === 'string' ? obj.message : undefined;
    return {
      ok: false,
      status: 429,
      contentType,
      headers: response.headers,
      newToken,
      data,
      error: {
        code: 'UPSTREAM_RATE_LIMITED',
        message: detail || 'Too many requests to the college portal. Please wait before trying again.',
        retryAfter: Number.isFinite(retryAfter) ? retryAfter : undefined,
      },
    };
  }

  return {
    ok: response.ok,
    status: response.status,
    contentType,
    data,
    newToken,
    headers: response.headers,
  };
}
