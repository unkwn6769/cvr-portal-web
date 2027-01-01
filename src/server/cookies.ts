import { randomUUID } from 'node:crypto';
import type { Context } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import type { ServerConfig } from './config.js';

export const SESSION_COOKIE_NAME = 'cvr_session';
export const INSTALL_ID_COOKIE_NAME = 'cvr_install_id';
export const DEFAULT_SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60; // 7 days fallback

/**
 * Reads only the `exp` claim from an unverified JWT payload solely to cap the
 * HttpOnly cookie Max-Age. NEVER used for authorization — only the upstream
 * server's 200/401 response determines session validity.
 */
export function parseJwtExpSeconds(token: string): { maxAge: number; expiresAt: string | null } {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) {
      return { maxAge: DEFAULT_SESSION_MAX_AGE_SECONDS, expiresAt: null };
    }
    const payloadJson = Buffer.from(parts[1], 'base64url').toString('utf8');
    const payload = JSON.parse(payloadJson) as { exp?: unknown };
    if (typeof payload.exp === 'number' && Number.isFinite(payload.exp)) {
      const nowSec = Math.floor(Date.now() / 1000);
      const remaining = payload.exp - nowSec;
      if (remaining > 0) {
        // Cap at 30 days defensively
        const capped = Math.min(remaining, 30 * 24 * 60 * 60);
        return { maxAge: capped, expiresAt: new Date(payload.exp * 1000).toISOString() };
      }
    }
  } catch {
    // Fall back to default Max-Age if token cannot be parsed
  }
  return { maxAge: DEFAULT_SESSION_MAX_AGE_SECONDS, expiresAt: null };
}

export function getSessionToken(c: Context): string | null {
  const token = getCookie(c, SESSION_COOKIE_NAME);
  return token && token.trim().length > 0 ? token.trim() : null;
}

export function setSessionCookie(c: Context, config: ServerConfig, token: string): string | null {
  const { maxAge, expiresAt } = parseJwtExpSeconds(token);
  setCookie(c, SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'Lax',
    path: '/',
    secure: config.isProd,
    maxAge,
  });
  return expiresAt;
}

export function clearSessionCookie(c: Context, config: ServerConfig): void {
  deleteCookie(c, SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'Lax',
    path: '/',
    secure: config.isProd,
  });
}

export function getOrCreateInstallId(c: Context, config: ServerConfig): string {
  const existing = getCookie(c, INSTALL_ID_COOKIE_NAME);
  if (existing && /^[0-9a-f-]{36}$/i.test(existing)) {
    return existing;
  }
  const fresh = randomUUID();
  setCookie(c, INSTALL_ID_COOKIE_NAME, fresh, {
    httpOnly: true,
    sameSite: 'Lax',
    path: '/',
    secure: config.isProd,
    maxAge: 365 * 24 * 60 * 60,
  });
  return fresh;
}
