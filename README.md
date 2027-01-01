# CVR Portal (Unofficial Student & Parent Client)

A modern, stateless, publicly deployable unofficial web portal for CVR College of Engineering (`communicator.cvr.ac.in`), built as a single Docker-ready service with **Vite + React + TypeScript** and **Hono on Node.js 22 LTS**.

## Architecture

- **Frontend (`src/client/`)**: React 19, Vite, TypeScript (strict), Tailwind CSS v4, React Router, TanStack Query, Lucide Icons, Recharts, Zod.
- **Backend (`src/server/`)**: Hono on Node.js 22 LTS (`@hono/node-server`), serving `/healthz`, `/api/auth/*`, strictly allow-listed `/api/proxy/*`, streaming `/api/files/*`, and the built SPA static assets from `dist/`.
- **Shared (`src/shared/`)**: Endpoint registry (`endpoints.ts`) and Zod schemas (`schemas.ts`) shared between client and server.
- **Light-First Design**: Matches the official CVR palette (`#05245F` navy, `#FFFFFF` / `#F5F7FB` surfaces, `#E8EEF9` icon tiles, `#168B72` present teal, `#B42318` absent rose, `#E5B53A` gold/amber accents, `CGOmega` wordmark font, and subtle campus watermark). Optional Light/Dark toggle in **Settings**.

## Security Hardening

- **100% Stateless**: Zero database, zero Redis, zero disk persistence of user data.
- **Cookie-only JWTs & Token Rotation**: Upstream Bearer JWTs are stored exclusively in `HttpOnly`, `SameSite=Lax`, `Path=/` (`Secure` in production) `cvr_session` cookies and stripped from `/api/auth/otp/verify` responses. If the upstream sends `x-new-token`, the proxy transparently rotates the `HttpOnly` cookie and strips the header before replying.
- **Account-Blocked Handling**: If upstream returns `x-account-blocked`, the proxy clears `cvr_session` and returns HTTP `403` (`ACCOUNT_BLOCKED`) with zero client retries.
- **Zero-PII Request Logging**: Logs contain only `{ ts, method, routeTemplate, status, latencyMs }` with roll numbers masked as `:roll`.
- **Allow-List & SSRF Prevention**: `/api/proxy/*` matches compiled regexes for confirmed endpoints only; path traversal, unexpected query keys, and arbitrary hosts are rejected. Upstream calls enforce `cache: "no-store"`, `redirect: "error"`, and a 15s timeout.
- **File Streaming Proxy**: `/api/files/*` permits only allow-listed `communicator.cvr.ac.in` PDF/image paths (including course files, regulations, and remedial papers), enforcing `X-Content-Type-Options: nosniff` and `Cache-Control: private, no-store` for PDFs.
- **Sandboxed HTML Rendering**: Digital ID cards and hall ticket HTML previews render strictly inside `<iframe sandbox="" srcDoc={...}>` — never via `dangerouslySetInnerHTML`.
- **CSRF & Rate Limiting**: Verifies `Origin` and `Sec-Fetch-Site` on state-changing requests. In-memory sliding-window rate limits protect `/api/auth/otp/request` (1/60s per roll recorded only on HTTP `200`, 5/15m per IP), `/api/auth/otp/verify` (8/10m per IP), and `/api/proxy/*` (120/min per IP). Large `Retry-After` values are formatted human-readably in the UI.
- **Security Headers**: `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Permissions-Policy`, and strict CSP.
- **PWA Safety**: Service worker (`public/sw.js`) caches static app-shell assets (`/assets/*`, `/fonts/*`) only and strictly forces `NetworkOnly` for `/api/*` and `/healthz`.

## Temporary Demo Account (2-Step Removal)

An isolated synthetic Demo Account (`src/client/lib/demo/`) is included for previewing all screens with zero real PII and zero calls to `/api/*`. It stores session state only in `sessionStorage` (`cvr_demo_session`) and never triggers as a fallback on live errors.

It is gated behind `VITE_ENABLE_DEMO_ACCOUNT`:
- **Local dev (`.env.example`)**: `VITE_ENABLE_DEMO_ACCOUNT=true`
- **Production (`Dockerfile`, `render.yaml`)**: defaults to `false`

To remove the Demo Account completely in 2 steps:
1. Set `VITE_ENABLE_DEMO_ACCOUNT=false` in `.env` (already default in `Dockerfile` and `render.yaml`). This cleanly omits Demo buttons from the UI and bundle.
2. Delete `src/client/lib/demo/` and remove the `demo` import/helpers from `src/client/context/AuthContext.tsx` and the Demo button block in `src/client/pages/LoginPage.tsx`.

## Environment Variables

Copy `.env.example` to `.env` for local development and set `CVR_APP_KEY`.

| Variable | Scope | Default | Description |
| --- | --- | --- | --- |
| `NODE_ENV` | Server | `development` | Set to `production` in hosting (`Secure` cookies enabled) |
| `PORT` | Server | `3000` | HTTP port bound by `@hono/node-server` |
| `TRUST_PROXY` | Server | `false` | Set `true` on Render so rate limiting reads `X-Forwarded-For` |
| `CVR_API_BASE_URL` | Server | `https://communicator.cvr.ac.in` | Upstream API base URL |
| `CVR_APP_KEY` | Server | *(required)* | Required server key; returns HTTP 503 if not set in `.env` |
| `APP_ORIGIN` | Server | *(blank)* | Comma-separated allowed origins in production |
| `SEMESTER_RESULTS_PATH` | Server | `/api/v1/students/{roll}/results/semester` | Configurable path for the unconfirmed semester results endpoint |
| `VITE_APP_NAME` | Client | `CVR Portal` | Displayed app title |
| `VITE_REPO_URL` | Client | *(blank)* | Optional source link shown in the privacy notice |
| `VITE_ENABLE_DEMO_ACCOUNT` | Client | `false` (prod) / `true` (`.env.example`) | Enables the isolated temporary Demo Account preview |

## Local Development

```bash
cp .env.example .env
# Add CVR_APP_KEY to .env
npm install
npm run dev
```

- `dev:server` loads `.env` automatically and logs `"liveConfigured":true` when `CVR_APP_KEY` is present.
- Vite dev server runs on `http://localhost:5173` and proxies `/api` and `/healthz` to the Hono server on port `3000`.
- Run checks:
  ```bash
  npm run typecheck
  npm run lint
  npm run build
  ```

## Deploy on Render

1. Push this repository to GitHub/GitLab.
2. Create a new **Blueprint** on Render pointing to `render.yaml` (uses the multi-stage non-root `Dockerfile`).
3. Set the two `sync: false` secrets in the Render dashboard:
   - `CVR_APP_KEY`
   - `APP_ORIGIN` (your Render public URL, e.g. `https://<service>.onrender.com`)
4. Render monitors `/healthz` automatically.
