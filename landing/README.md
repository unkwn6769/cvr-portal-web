# CVR Portal — Standalone Landing Page

This directory contains a self-contained static marketing and download website for **CVR Portal**. It is intentionally isolated from the authenticated React/Hono portal app so it never interferes with Hono proxy routes, auth cookies, or `dist/` leak checks.

## Files

- `index.html` — Responsive static page matching the CVR light theme (`#05245F`, `#E8EEF9`, `#FFFFFF`, `1px solid #E6EBF2`, `tabular-nums`) with zero external tracking scripts.
- `styles.css` — Standalone stylesheet with responsive grids, modal dialog, and toast styles.
- `app.js` — Vanilla JS that reads `./releases.json`, renders platform download cards safely (`textContent`), handles `Copy SHA-256`, and powers the install instructions modal.
- `releases.json` — Release metadata manifest controlling per-platform status (`"ready" | "instructions" | "upcoming"`), URLs, filenames, size labels, and SHA-256 checksums.

## Local Preview

Because `app.js` fetches `./releases.json`, preview over HTTP rather than opening `index.html` via `file://`:

```bash
python3 -m http.server 8080 --directory landing
```

Then open `http://localhost:8080`.

## Updating Releases

Do **not** commit `.apk`, `.dmg`, `.exe`, or `.ipa` binaries to Git. Attach built installers to a GitHub Release instead, then update `landing/releases.json`:

- Set `"status": "ready"`, `"url"` to the GitHub Release asset URL, `"sizeLabel"` to the file size, and `"sha256"` to the exact checksum.
- Set `"status": "instructions"` with an `"instructions"` object (`summary`, `steps[]`, optional `note`) to show the install guide modal.
- Set `"status": "upcoming"` to display a disabled `Release Pending` state linking to GitHub Releases.

## CI Release Workflow

A template workflow is included at `../.github/workflows/release-assets.yml` showing how GitHub Actions can build Tauri desktop installers (`.dmg` / `.exe`) and Capacitor Android builds (`.apk`), generate SHA-256 checksums, and upload them to a GitHub Release.
