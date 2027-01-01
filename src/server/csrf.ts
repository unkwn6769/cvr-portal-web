import type { Context, Next } from 'hono';
import type { ServerConfig } from './config.js';

export function createCsrfMiddleware(config: ServerConfig) {
  return async (c: Context, next: Next) => {
    const method = c.req.method.toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      return next();
    }

    const secFetchSite = c.req.header('sec-fetch-site')?.toLowerCase();
    if (secFetchSite === 'cross-site') {
      return c.json(
        { code: 'CSRF_BLOCKED', message: 'Cross-site state-changing requests are not permitted.' },
        403
      );
    }

    const origin = c.req.header('origin')?.trim().replace(/\/+$/, '');
    if (origin) {
      if (config.isProd && config.appOrigins.length > 0) {
        if (!config.appOrigins.includes(origin)) {
          return c.json(
            { code: 'ORIGIN_BLOCKED', message: 'Request origin is not permitted.' },
            403
          );
        }
      } else {
        try {
          const originHost = new URL(origin).host;
          const requestHost = c.req.header('x-forwarded-host') || c.req.header('host') || '';
          const allowedLocal =
            originHost === requestHost ||
            (!config.isProd && (originHost.startsWith('localhost:') || originHost.startsWith('127.0.0.1:')));
          if (!allowedLocal && !config.appOrigins.includes(origin)) {
            return c.json(
              { code: 'ORIGIN_BLOCKED', message: 'Request origin does not match host.' },
              403
            );
          }
        } catch {
          return c.json({ code: 'ORIGIN_BLOCKED', message: 'Invalid Origin header.' }, 403);
        }
      }
    }

    return next();
  };
}
