import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import { serveStatic } from '@hono/node-server/serve-static';
import { loadConfig, type ServerConfig } from './config.js';
import {
  clearSessionCookie,
  getOrCreateInstallId,
  getSessionToken,
  setSessionCookie,
} from './cookies.js';
import { createCsrfMiddleware } from './csrf.js';
import {
  getClientIp,
  otpIpLimiter,
  otpRollLimiter,
  otpVerifyLimiter,
  proxyIpLimiter,
} from './rate-limit.js';
import {
  buildProxyAllowlist,
  matchProxyRoute,
  sanitizeRouteForLog,
  validateUpstreamFilePath,
} from './allowlist.js';
import { buildUpstreamHeaders, fetchUpstreamJson } from './upstream.js';
import { isValidRollNumber } from '../shared/endpoints.js';
import { OtpRequestBodySchema, OtpVerifyBodySchema } from '../shared/schemas.js';

const STATIC_ROOT = resolve(process.cwd(), 'dist');
const LANDING_ROOT = resolve(process.cwd(), 'landing');
const LANDING_FILES: Readonly<Record<string, { file: string; contentType: string; cacheControl: string }>> = {
  '/landing/': { file: 'index.html', contentType: 'text/html; charset=utf-8', cacheControl: 'no-cache' },
  '/landing/index.html': { file: 'index.html', contentType: 'text/html; charset=utf-8', cacheControl: 'no-cache' },
  '/landing/styles.css': { file: 'styles.css', contentType: 'text/css; charset=utf-8', cacheControl: 'public, max-age=300' },
  '/landing/app.js': { file: 'app.js', contentType: 'application/javascript; charset=utf-8', cacheControl: 'public, max-age=300' },
  '/landing/releases.json': { file: 'releases.json', contentType: 'application/json; charset=utf-8', cacheControl: 'no-store' },
  '/landing/cvr-logo.png': { file: 'cvr-logo.png', contentType: 'image/png', cacheControl: 'public, max-age=86400' },
};
const PWA_ICON_FILES = new Set([
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png',
  'apple-touch-icon.png',
  'app-icon-1024.png',
]);

// Track 60s per-roll OTP cooldown ONLY after upstream returns HTTP 200
const rollCooldownMap = new Map<string, number>();

export function createApp(overrideConfig?: Partial<ServerConfig>): Hono {
  const config: ServerConfig = { ...loadConfig(), ...overrideConfig };
  const allowlist = buildProxyAllowlist(config.semesterResultsPath);

  const app = new Hono();

  const baseCsp = {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'"],
    styleSrc: ["'self'", "'unsafe-inline'"],
    imgSrc: ["'self'", 'data:', 'blob:'],
    fontSrc: ["'self'", 'data:'],
    connectSrc: ["'self'"],
    workerSrc: ["'self'", 'blob:'],
    objectSrc: ["'none'"],
    baseUri: ["'self'"],
    frameAncestors: ["'none'"],
    formAction: ["'self'"],
    frameSrc: ["'self'", 'about:', 'blob:'],
  };

  const defaultSecurityHeaders = secureHeaders({
    referrerPolicy: 'no-referrer',
    xContentTypeOptions: 'nosniff',
    xFrameOptions: 'DENY',
    permissionsPolicy: {
      camera: [],
      microphone: [],
      geolocation: [],
    },
    contentSecurityPolicy: baseCsp,
  });

  const fileSecurityHeaders = secureHeaders({
    referrerPolicy: 'no-referrer',
    xContentTypeOptions: 'nosniff',
    xFrameOptions: 'SAMEORIGIN',
    permissionsPolicy: {
      camera: [],
      microphone: [],
      geolocation: [],
    },
    contentSecurityPolicy: {
      ...baseCsp,
      frameAncestors: ["'self'"],
    },
  });

  // Security headers across all responses (allow same-origin iframe framing only on /api/files/*)
  app.use('*', (c, next) => {
    const pathname = new URL(c.req.url).pathname;
    if (pathname.startsWith('/api/files/')) {
      return fileSecurityHeaders(c, next);
    }
    return defaultSecurityHeaders(c, next);
  });

  // Zero-PII structured request logger: records ONLY { ts, method, routeTemplate, status, latencyMs }
  app.use('*', async (c, next) => {
    const start = Date.now();
    await next();
    const latencyMs = Date.now() - start;
    const rawPath = new URL(c.req.url).pathname;
    if (rawPath.startsWith('/api/') || rawPath === '/healthz') {
      console.log(
        JSON.stringify({
          ts: new Date().toISOString(),
          method: c.req.method,
          routeTemplate: sanitizeRouteForLog(rawPath),
          status: c.res.status,
          latencyMs,
        })
      );
    }
  });

  // CSRF & Origin protection for state-changing API routes
  app.use('/api/*', createCsrfMiddleware(config));

  // Healthcheck
  app.get('/healthz', (c) => c.json({ ok: true }));

  // Public app version check (env overrides with landing/releases.json fallback; zero PII)
  app.get('/api/app/version', async (c) => {
    c.header('Cache-Control', 'no-store');
    let latestVersion = process.env.APP_LATEST_VERSION?.trim() || '';
    let downloadUrl = process.env.APP_DOWNLOAD_URL?.trim() || '';
    let releaseNotes = process.env.APP_RELEASE_NOTES?.trim() || '';
    const envForceRaw = process.env.APP_FORCE_UPDATE?.trim() || '';
    let forceUpdate = envForceRaw ? /^(1|true|yes)$/i.test(envForceRaw) : false;

    if (!latestVersion || !downloadUrl || !releaseNotes || !envForceRaw) {
      const releasesPath = resolve(LANDING_ROOT, 'releases.json');
      if (existsSync(releasesPath)) {
        try {
          const parsed = JSON.parse(await readFile(releasesPath, 'utf8')) as {
            version?: string;
            notes?: string;
            forceUpdate?: boolean;
            platforms?: {
              android?: {
                url?: string;
                forceUpdate?: boolean;
                releaseNotes?: string;
              };
            };
          };
          const android = parsed.platforms?.android;
          if (!latestVersion && typeof parsed.version === 'string' && parsed.version.trim()) {
            latestVersion = parsed.version.trim();
          }
          if (!downloadUrl && typeof android?.url === 'string' && android.url.trim()) {
            downloadUrl = android.url.trim();
          }
          if (!releaseNotes) {
            if (typeof android?.releaseNotes === 'string' && android.releaseNotes.trim()) {
              releaseNotes = android.releaseNotes.trim();
            } else if (typeof parsed.notes === 'string' && parsed.notes.trim()) {
              releaseNotes = parsed.notes.trim();
            }
          }
          if (!envForceRaw) {
            if (typeof android?.forceUpdate === 'boolean') {
              forceUpdate = android.forceUpdate;
            } else if (typeof parsed.forceUpdate === 'boolean') {
              forceUpdate = parsed.forceUpdate;
            }
          }
        } catch {
          // Ignore malformed releases.json and fall back to defaults
        }
      }
    }

    return c.json({
      latestVersion: latestVersion || '1.0.0',
      forceUpdate,
      downloadUrl: downloadUrl || 'https://github.com/unkwn6769/cvr-portal-web/releases',
      releaseNotes,
    });
  });

  // ---- Auth Routes ----
  app.get('/api/auth/otp/channels', async (c) => {
    c.header('Cache-Control', 'no-store');
    const installId = getOrCreateInstallId(c, config);
    const token = getSessionToken(c);

    const result = await fetchUpstreamJson(config, {
      method: 'GET',
      pathWithQuery: '/api/v1/auth/otp/channels',
      installId,
      bearerToken: token,
    });

    if (result.newToken) {
      setSessionCookie(c, config, result.newToken);
    }

    if (result.accountBlocked) {
      clearSessionCookie(c, config);
      return c.json(result.error, 403);
    }

    if (!result.ok && result.error) {
      return c.json(result.error, result.status as 400 | 403 | 429 | 500 | 502 | 503 | 504);
    }

    return c.json(result.data, result.status as 200);
  });

  app.post('/api/auth/otp/request', async (c) => {
    c.header('Cache-Control', 'no-store');
    const ip = getClientIp(c, config);

    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      return c.json({ code: 'INVALID_BODY', message: 'Invalid JSON request body.' }, 400);
    }

    const parsed = OtpRequestBodySchema.safeParse(rawBody);
    if (!parsed.success) {
      return c.json(
        { code: 'VALIDATION_ERROR', message: 'Please check your roll number, account type, and channel.' },
        400
      );
    }

    const roll = parsed.data.identifier.toUpperCase();
    if (!isValidRollNumber(roll)) {
      return c.json({ code: 'INVALID_ROLL', message: 'Roll number must be 6–15 letters or digits.' }, 400);
    }

    // Check active 60s per-roll cooldown (only populated after upstream HTTP 200)
    const cooldownUntil = rollCooldownMap.get(roll) || 0;
    const now = Date.now();
    if (cooldownUntil > now) {
      const retryAfterSec = Math.ceil((cooldownUntil - now) / 1000);
      c.header('Retry-After', String(retryAfterSec));
      return c.json(
        {
          code: 'RATE_LIMITED',
          message: `Please wait ${retryAfterSec}s before requesting another OTP for this roll number.`,
          retryAfter: retryAfterSec,
        },
        429
      );
    }

    // IP-level abuse cap (5 requests / 15 min per client IP)
    const ipLimit = otpIpLimiter.check(`otp:ip:${ip}`, 5, 15 * 60 * 1000);
    if (!ipLimit.allowed) {
      c.header('Retry-After', String(ipLimit.retryAfterSec));
      return c.json(
        {
          code: 'RATE_LIMITED',
          message: 'Too many OTP requests from this network. Please wait before trying again.',
          retryAfter: ipLimit.retryAfterSec,
        },
        429
      );
    }

    const installId = getOrCreateInstallId(c, config);
    const result = await fetchUpstreamJson(config, {
      method: 'POST',
      pathWithQuery: '/api/v1/auth/otp/request',
      installId,
      body: {
        identifier: roll,
        identifier_type: 'roll_number',
        account_type: parsed.data.account_type,
        channel: parsed.data.channel,
      },
    });

    // Forward OTP metadata headers safely
    const otpExpiresIn = result.headers.get('x-otp-expires-in');
    const otpLimit = result.headers.get('x-otp-limit');
    const upstreamRetryAfter = result.headers.get('retry-after');
    if (otpExpiresIn) c.header('X-OTP-Expires-In', otpExpiresIn);
    if (otpLimit) c.header('X-OTP-Limit', otpLimit);
    if (upstreamRetryAfter) c.header('Retry-After', upstreamRetryAfter);

    if (result.accountBlocked) {
      clearSessionCookie(c, config);
      return c.json(result.error, 403);
    }

    if (!result.ok) {
      if (result.error) {
        if (result.error.retryAfter) {
          c.header('Retry-After', String(result.error.retryAfter));
        }
        return c.json(result.error, result.status as 400 | 403 | 429 | 500 | 502 | 503 | 504);
      }
      return c.json(result.data, result.status as 400 | 403 | 429 | 500);
    }

    // Record 60s per-roll cooldown ONLY when upstream returned HTTP 200
    if (result.status === 200) {
      otpRollLimiter.check(`otp:roll:${roll}`, 1, 60 * 1000);
      rollCooldownMap.set(roll, Date.now() + 60 * 1000);
    }

    return c.json(result.data, result.status as 200);
  });

  app.post('/api/auth/otp/verify', async (c) => {
    c.header('Cache-Control', 'no-store');
    const ip = getClientIp(c, config);

    const ipLimit = otpVerifyLimiter.check(`verify:ip:${ip}`, 8, 10 * 60 * 1000);
    if (!ipLimit.allowed) {
      c.header('Retry-After', String(ipLimit.retryAfterSec));
      return c.json(
        {
          code: 'RATE_LIMITED',
          message: 'Too many verification attempts. Please wait before trying again.',
          retryAfter: ipLimit.retryAfterSec,
        },
        429
      );
    }

    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      return c.json({ code: 'INVALID_BODY', message: 'Invalid JSON request body.' }, 400);
    }

    const parsed = OtpVerifyBodySchema.safeParse(rawBody);
    if (!parsed.success) {
      return c.json({ code: 'VALIDATION_ERROR', message: 'Enter a valid roll number and numeric OTP.' }, 400);
    }

    const roll = parsed.data.identifier.toUpperCase();
    if (!isValidRollNumber(roll)) {
      return c.json({ code: 'INVALID_ROLL', message: 'Invalid roll number format.' }, 400);
    }

    const installId = getOrCreateInstallId(c, config);
    const result = await fetchUpstreamJson(config, {
      method: 'POST',
      pathWithQuery: '/api/v1/auth/otp/verify',
      installId,
      body: {
        mobile: roll,
        identifier: roll,
        identifier_type: 'roll_number',
        account_type: parsed.data.account_type,
        otp: parsed.data.otp,
      },
    });

    if (result.accountBlocked) {
      clearSessionCookie(c, config);
      return c.json(result.error, 403);
    }

    if (!result.ok) {
      if (result.error) {
        return c.json(result.error, result.status as 400 | 401 | 403 | 429 | 500 | 502 | 503 | 504);
      }
      return c.json(result.data, result.status as 400 | 401 | 403);
    }

    const payload = (result.data && typeof result.data === 'object' ? result.data : {}) as Record<string, unknown>;
    const tokenCandidate =
      typeof payload.access_token === 'string'
        ? payload.access_token
        : typeof payload.token === 'string'
          ? payload.token
          : typeof payload.jwt === 'string'
            ? payload.jwt
            : null;

    if (!tokenCandidate) {
      return c.json(
        { code: 'UPSTREAM_ERROR', message: 'Upstream verification succeeded without returning a session token.' },
        502
      );
    }

    const expiresAt = setSessionCookie(c, config, tokenCandidate);
    const wards = Array.isArray(payload.wards) ? payload.wards : [];

    return c.json({
      authenticated: true,
      account_type: parsed.data.account_type,
      wards,
      expires_at: expiresAt,
    });
  });

  app.get('/api/auth/session', async (c) => {
    c.header('Cache-Control', 'no-store');
    const token = getSessionToken(c);
    if (!token) {
      return c.json({ authenticated: false, wards: [] });
    }
    if (!config.cvrAppKey) {
      return c.json({ authenticated: true, wards: [] });
    }

    const installId = getOrCreateInstallId(c, config);
    const meResult = await fetchUpstreamJson(config, {
      method: 'GET',
      pathWithQuery: '/api/v1/me/students',
      installId,
      bearerToken: token,
    });

    if (meResult.newToken) {
      setSessionCookie(c, config, meResult.newToken);
    }

    if (meResult.accountBlocked) {
      clearSessionCookie(c, config);
      return c.json(meResult.error, 403);
    }

    if (meResult.status === 401) {
      clearSessionCookie(c, config);
      return c.json({ authenticated: false, wards: [] });
    }

    const wards = Array.isArray(meResult.data)
      ? meResult.data
      : meResult.data && typeof meResult.data === 'object' && Array.isArray((meResult.data as Record<string, unknown>).wards)
        ? ((meResult.data as Record<string, unknown>).wards as unknown[])
        : [];

    return c.json({ authenticated: true, wards });
  });

  app.post('/api/auth/logout', async (c) => {
    c.header('Cache-Control', 'no-store');
    const token = getSessionToken(c);
    const installId = getOrCreateInstallId(c, config);

    if (token && config.cvrAppKey) {
      try {
        await fetchUpstreamJson(config, {
          method: 'DELETE',
          pathWithQuery: '/api/v1/device-tokens?platform=ios',
          installId,
          bearerToken: token,
        });
      } catch {
        // Ignore upstream errors on logout
      }
    }

    clearSessionCookie(c, config);
    return c.json({ ok: true });
  });

  // ---- Allow-listed Pass-Through Proxy ----
  app.all('/api/proxy/*', async (c) => {
    const ip = getClientIp(c, config);
    const rate = proxyIpLimiter.check(`proxy:ip:${ip}`, 120, 60 * 1000);
    if (!rate.allowed) {
      c.header('Retry-After', String(rate.retryAfterSec));
      return c.json(
        {
          code: 'RATE_LIMITED',
          message: 'Too many API requests. Please slow down briefly.',
          retryAfter: rate.retryAfterSec,
        },
        429
      );
    }

    const reqUrl = new URL(c.req.url);
    const upstreamPath = reqUrl.pathname.replace(/^\/api\/proxy/, '') || '/';
    const matched = matchProxyRoute(allowlist, c.req.method, upstreamPath, reqUrl.searchParams);

    if (!matched.route) {
      return c.json(
        { code: 'PROXY_DENIED', message: matched.error || 'Endpoint is not allowed.' },
        (matched.status || 403) as 400 | 403
      );
    }

    const token = getSessionToken(c);
    if (matched.route.requiresAuth && !token) {
      return c.json(
        { code: 'UNAUTHORIZED', message: 'Your session has expired. Please sign in again.' },
        401
      );
    }

    c.header('Cache-Control', matched.route.noStore ? 'no-store' : 'private, no-store');

    let requestBody: unknown = undefined;
    if (matched.route.method === 'POST') {
      try {
        requestBody = await c.req.json();
      } catch {
        requestBody = undefined;
      }
    }

    const installId = getOrCreateInstallId(c, config);
    const search = reqUrl.searchParams.toString();
    const pathWithQuery = search ? `${upstreamPath}?${search}` : upstreamPath;

    const result = await fetchUpstreamJson(config, {
      method: matched.route.method,
      pathWithQuery,
      installId,
      bearerToken: matched.route.requiresAuth ? token : undefined,
      body: requestBody,
    });

    // Transparently rotate HttpOnly session cookie if upstream returns x-new-token; NEVER expose header to JS
    if (result.newToken) {
      setSessionCookie(c, config, result.newToken);
    }

    if (result.accountBlocked) {
      clearSessionCookie(c, config);
      return c.json(result.error, 403);
    }

    if (result.status === 401 && !result.newToken) {
      clearSessionCookie(c, config);
    }

    if (!result.ok && result.error) {
      if (result.error.retryAfter) {
        c.header('Retry-After', String(result.error.retryAfter));
      }
      return c.json(result.error, result.status as 400 | 401 | 403 | 429 | 500 | 502 | 503 | 504);
    }

    const featureDisabled = result.headers.get('x-feature-disabled');
    if (featureDisabled) {
      c.header('x-feature-disabled', featureDisabled);
    }

    return c.json(result.data, result.status as 200 | 201 | 400 | 401 | 403 | 404 | 429 | 500);
  });

  // ---- Streaming Binary Pass-Through for PDFs & Event Banners ----
  // ---- Origin-pinned Student Profile Photo Proxy ----
  app.get('/api/profile/photo', async (c) => {
    c.header('Cache-Control', 'private, no-store');
    const reqUrl = new URL(c.req.url);
    const roll = (reqUrl.searchParams.get('roll') || '').trim().toUpperCase();
    if (!roll || !isValidRollNumber(roll)) {
      return c.json({ code: 'INVALID_ROLL', message: 'Invalid roll number.' }, 400);
    }
    const token = getSessionToken(c);
    if (!token) {
      return c.json({ code: 'UNAUTHORIZED', message: 'Session required.' }, 401);
    }
    if (!config.cvrAppKey) {
      return c.text('Not Found', 404);
    }
    const installId = getOrCreateInstallId(c, config);
    const headers = buildUpstreamHeaders(config, installId, token, false);
    headers.set('Accept', 'image/*,*/*;q=0.5');
    const baseOrigin = new URL(config.cvrApiBaseUrl).origin;
    const candidates = [
      `/api/v1/students/${encodeURIComponent(roll)}/photo`,
      `/student-photos/${encodeURIComponent(roll)}.jpg`,
      `/student-photos/${encodeURIComponent(roll)}.png`,
    ];
    try {
      for (const path of candidates) {
        const target = new URL(path, config.cvrApiBaseUrl);
        if (target.origin !== baseOrigin) continue;
        const res = await fetch(target.toString(), {
          method: 'GET',
          headers,
          cache: 'no-store',
          redirect: 'manual',
          signal: AbortSignal.timeout(8000),
        } as RequestInit);
        const rotated = res.headers.get('x-new-token')?.trim();
        if (rotated) setSessionCookie(c, config, rotated);
        if (!res.ok) continue;
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (!ct.startsWith('image/')) continue;
        c.header('Content-Type', ct.split(';')[0].trim());
        c.header('X-Content-Type-Options', 'nosniff');
        c.header('Cache-Control', 'private, no-store');
        return c.newResponse(res.body, 200);
      }
    } catch {
      return c.text('Not Found', 404);
    }
    return c.text('Not Found', 404);
  });

  app.get('/api/files/*', async (c) => {
    const reqUrl = new URL(c.req.url);
    const rawFilePath = reqUrl.pathname.replace(/^\/api\/files/, '') || '';
    const upstreamParams = new URLSearchParams(reqUrl.searchParams);
    const wantsDownload = upstreamParams.get('download') === '1';
    const requestedFilename = upstreamParams.get('filename') || '';
    upstreamParams.delete('download');
    upstreamParams.delete('filename');
    const validated = validateUpstreamFilePath(rawFilePath, upstreamParams);

    if (!validated.ok || !validated.pathWithQuery) {
      return c.json({ code: 'FILE_DENIED', message: validated.error || 'File path rejected.' }, 403);
    }

    if (!config.cvrAppKey) {
      return c.json(
        { code: 'CONFIG_MISSING', message: 'CVR_APP_KEY is not set in .env. Configure CVR_APP_KEY on the server to load files from the live CVR portal.' },
        503
      );
    }

    const baseOrigin = new URL(config.cvrApiBaseUrl).origin;
    const normalizedPath = rawFilePath.startsWith('/') ? rawFilePath : `/${rawFilePath}`;
    const routeKind = /\/regulations\/file$/i.test(normalizedPath)
      ? 'Regulations'
      : /\/course-files\/(file|[^/]+)/i.test(normalizedPath)
        ? 'Course File'
        : /^\/erp-notice-files\//i.test(normalizedPath)
          ? 'Circular'
          : /\/pyq\//i.test(normalizedPath)
            ? 'PYQ'
            : /^\/event-portal\//i.test(normalizedPath)
              ? 'Banner'
              : 'File';

    // Build ordered, strictly allow-listed candidate routes:
    // always try the confirmed non-student route first, then the student-scoped variant ONLY on 404.
    const candidatePaths: string[] = [];
    const studentRegMatch = /^\/api\/v1\/students\/([A-Za-z0-9]{6,15})\/regulations\/file$/i.exec(normalizedPath);
    const studentCourseMatch = /^\/api\/v1\/students\/([A-Za-z0-9]{6,15})\/course-files\/file$/i.exec(normalizedPath);
    if (studentRegMatch) {
      const primary = validateUpstreamFilePath('/api/v1/regulations/file', reqUrl.searchParams);
      if (primary.ok && primary.pathWithQuery) candidatePaths.push(primary.pathWithQuery);
      candidatePaths.push(validated.pathWithQuery);
    } else if (studentCourseMatch) {
      const primary = validateUpstreamFilePath('/api/v1/course-files/file', reqUrl.searchParams);
      if (primary.ok && primary.pathWithQuery) candidatePaths.push(primary.pathWithQuery);
      candidatePaths.push(validated.pathWithQuery);
    } else {
      candidatePaths.push(validated.pathWithQuery);
    }

    const installId = getOrCreateInstallId(c, config);
    const token = getSessionToken(c);
    const headers = buildUpstreamHeaders(config, installId, token, false);
    headers.set('Accept', validated.pdfOnly ? 'application/pdf,*/*;q=0.8' : 'application/pdf,image/*,*/*;q=0.5');

    const fetchCandidate = async (pathWithQuery: string): Promise<Response | null> => {
      const targetUrl = new URL(pathWithQuery, config.cvrApiBaseUrl);
      if (targetUrl.origin !== baseOrigin) return null;

      let res = await fetch(targetUrl.toString(), {
        method: 'GET',
        headers,
        cache: 'no-store',
        redirect: 'manual',
        signal: AbortSignal.timeout(15000),
      } as RequestInit);

      // Follow at most 1 safe HTTPS redirect (strip auth/app-key headers if cross-origin)
      if ([301, 302, 303, 307, 308].includes(res.status)) {
        const location = res.headers.get('location');
        if (location) {
          const redirUrl = new URL(location, targetUrl.toString());
          if (redirUrl.protocol === 'https:') {
            const redirHeaders =
              redirUrl.origin === baseOrigin
                ? headers
                : new Headers({ Accept: headers.get('Accept') || 'application/pdf,*/*;q=0.8' });
            res = await fetch(redirUrl.toString(), {
              method: 'GET',
              headers: redirHeaders,
              cache: 'no-store',
              redirect: 'error',
              signal: AbortSignal.timeout(15000),
            } as RequestInit);
          }
        }
      }
      return res;
    };

    let upstreamRes: Response | null = null;
    try {
      for (let i = 0; i < candidatePaths.length; i++) {
        const res = await fetchCandidate(candidatePaths[i]);
        if (!res) continue;
        upstreamRes = res;
        if (res.status !== 404 || i === candidatePaths.length - 1) {
          break;
        }
      }
    } catch {
      return c.json(
        { code: 'UPSTREAM_ERROR', message: `Could not retrieve ${routeKind} file from upstream portal.` },
        502
      );
    }

    if (!upstreamRes) {
      return c.json({ code: 'FILE_DENIED', message: 'Blocked unexpected file host.' }, 403);
    }

    const rotatedToken = upstreamRes.headers.get('x-new-token')?.trim();
    if (rotatedToken) {
      setSessionCookie(c, config, rotatedToken);
    }

    if (upstreamRes.headers.get('x-account-blocked')) {
      clearSessionCookie(c, config);
      return c.json(
        { code: 'ACCOUNT_BLOCKED', message: 'This account is currently blocked. Please contact the college office.' },
        403
      );
    }

    if (!upstreamRes.ok) {
      if (upstreamRes.status === 401 && !rotatedToken) {
        clearSessionCookie(c, config);
      }
      const statusCode = upstreamRes.status === 401 || upstreamRes.status === 403 || upstreamRes.status === 404
        ? upstreamRes.status
        : 502;
      return c.json(
        {
          code: 'FILE_ERROR',
          message: `${routeKind} file could not be loaded (upstream status ${upstreamRes.status}).`,
        },
        statusCode as 401 | 403 | 404 | 502
      );
    }

    const contentType = (upstreamRes.headers.get('content-type') || '').toLowerCase();
    const isPdf = contentType.includes('application/pdf') || contentType.includes('octet-stream');
    const isImage = !validated.pdfOnly && contentType.startsWith('image/');

    if (!isPdf && !isImage) {
      return c.json(
        { code: 'UNSUPPORTED_MEDIA_TYPE', message: validated.pdfOnly ? 'Only PDF files are permitted for this route.' : 'Only PDF and image files are allowed through this proxy.' },
        415
      );
    }

    c.header('Content-Type', isPdf ? 'application/pdf' : contentType.split(';')[0].trim());
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Cache-Control', isPdf ? 'private, no-store' : 'private, max-age=300');

    if (wantsDownload && isPdf) {
      const rawBase = requestedFilename || rawFilePath.split('/').pop() || 'document.pdf';
      const clean = rawBase.replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^_+|_+$/g, '') || 'document.pdf';
      const safeName = clean.toLowerCase().endsWith('.pdf') ? clean : `${clean}.pdf`;
      c.header('Content-Disposition', `attachment; filename="${safeName}"`);
    } else {
      const disposition = upstreamRes.headers.get('content-disposition');
      if (disposition && /^(inline|attachment)/i.test(disposition)) {
        c.header('Content-Disposition', disposition);
      }
    }

    return c.newResponse(upstreamRes.body, 200);
  });

  // Real 404 for unknown /api/* routes
  app.all('/api/*', (c) => {
    return c.json({ code: 'NOT_FOUND', message: 'API route not found.' }, 404);
  });

  // Standalone marketing & download site mounted on /landing/ (explicit allow-list, before SPA fallback)
  app.get('/landing', (c) => c.redirect('/landing/', 302));
  app.get('/landing/*', async (c) => {
    const reqPath = new URL(c.req.url).pathname;
    const entry = Object.prototype.hasOwnProperty.call(LANDING_FILES, reqPath)
      ? LANDING_FILES[reqPath]
      : undefined;
    if (!entry) {
      return c.text('Not Found', 404);
    }
    const filePath = resolve(LANDING_ROOT, entry.file);
    if (!existsSync(filePath)) {
      return c.text('Not Found', 404);
    }
    const body = await readFile(filePath);
    return c.body(body, 200, {
      'Content-Type': entry.contentType,
      'Cache-Control': entry.cacheControl,
    });
  });
  app.all('/landing/*', (c) => c.text('Not Found', 404));

  // Serve PWA manifest, service worker, and icon suite cleanly BEFORE SPA fallback
  app.get('/manifest.webmanifest', async (c) => {
    const manifestPath = resolve(STATIC_ROOT, 'manifest.webmanifest');
    if (!existsSync(manifestPath)) {
      return c.text('Not Found', 404);
    }
    const body = await readFile(manifestPath);
    return c.body(body, 200, {
      'Content-Type': 'application/manifest+json; charset=utf-8',
      'Cache-Control': 'no-cache',
    });
  });

  app.get('/sw.js', async (c) => {
    const swPath = resolve(STATIC_ROOT, 'sw.js');
    if (!existsSync(swPath)) {
      return c.text('Not Found', 404);
    }
    const body = await readFile(swPath);
    return c.body(body, 200, {
      'Content-Type': 'application/javascript; charset=utf-8',
      'Cache-Control': 'no-cache',
    });
  });

  app.get('/icons/:filename', async (c) => {
    const filename = c.req.param('filename');
    if (!PWA_ICON_FILES.has(filename)) {
      return c.text('Not Found', 404);
    }
    const iconPath = resolve(STATIC_ROOT, 'icons', filename);
    if (!existsSync(iconPath)) {
      return c.text('Not Found', 404);
    }
    const body = await readFile(iconPath);
    return c.body(body, 200, {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=86400',
    });
  });

  // Serve built SPA static assets from dist/
  if (existsSync(STATIC_ROOT)) {
    app.use('/*', serveStatic({ root: './dist' }));

    app.get('*', async (c) => {
      const reqPath = new URL(c.req.url).pathname;
      if (extname(reqPath) !== '') {
        return c.text('Not Found', 404);
      }
      const indexPath = resolve(STATIC_ROOT, 'index.html');
      if (!existsSync(indexPath)) {
        return c.text('App not built. Run npm run build first.', 503);
      }
      const html = await readFile(indexPath, 'utf8');
      return c.html(html);
    });
  }

  return app;
}
