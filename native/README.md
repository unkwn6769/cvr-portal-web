# CVR Portal — Native App Shell Scaffolding

All native desktop and mobile wrapper configuration lives inside `native/` so the root `package.json`, `Dockerfile`, and Render deployment stay fast and completely unaffected.

**Security model:** Both shells load the live remote origin `https://cvr-portal-m1jm.onrender.com`. Zero server secrets, API keys, or student records are bundled in the app installers.

## Shared Master Icon

- `native/assets/app-icon-1024.png` (1024×1024 opaque `#FFFFFF` background) is the master source for both Tauri and Capacitor icon generation.

## Local Toolchain Status

Detected on this Mac:
- **Available:** `node`, `npm`, `sips`
- **Not yet installed:** `rustc` / `cargo` (needed for Tauri), Java JDK + Android SDK / Gradle (needed for local Android APK), full `Xcode` (needed for local iOS builds; currently only Command Line Tools are installed).

Because those SDKs are not installed locally, these directories are configuration scaffolding ready to build locally once installed or in GitHub Actions CI.

## 1. Desktop App (`native/tauri/` — macOS `.dmg` & Windows `.exe`)

Uses **Tauri v2** targeting `https://cvr-portal-m1jm.onrender.com`.

### Prerequisites
- Rust toolchain: `https://rustup.rs`
- macOS: Xcode Command Line Tools (`xcode-select --install`)
- Windows: Microsoft Visual Studio C++ Build Tools + WebView2 (bundled automatically by the `downloadBootstrapper` setting)

### Steps
```bash
cd native/tauri
npm init -y
npm install -D @tauri-apps/cli@^2
npx tauri icon ../assets/app-icon-1024.png
npx tauri init --ci
# Copy/merge tauri.conf.json and capabilities/default.json into src-tauri/
npx tauri build
```

- **macOS output:** `src-tauri/target/release/bundle/dmg/*.dmg`
- **Windows output:** `src-tauri/target/release/bundle/nsis/*.exe`

### External URL Handling (`erp.cvr.ac.in` & `target="_blank"`)
Configure Tauri's `on_navigation` handler (and `tauri-plugin-opener`) so only `https://cvr-portal-m1jm.onrender.com` navigates inside the main WebView window. All external links—including `https://erp.cvr.ac.in` and `target="_blank"` portals—should open in the OS default browser via `tauri_plugin_opener::open_url(...)`.

## 2. Mobile App (`native/capacitor/` — Android `.apk` & iOS)

Uses **Capacitor 7** with `server.url: "https://cvr-portal-m1jm.onrender.com"` and `allowNavigation: ["cvr-portal-m1jm.onrender.com"]`.

> **Important:** `CapacitorHttp` is intentionally **disabled** (`enabled: false`) in `capacitor.config.ts` so the native WebView manages `HttpOnly` `cvr_session` cookies properly.

### Android APK
Prerequisites: Java 21 (Temurin) + Android Studio / Android SDK (`ANDROID_HOME`).

```bash
cd native/capacitor
npm install
npx cap add android
npx cap sync android
cd android && ./gradlew assembleRelease
```

### iOS (TestFlight / Sideload)
Prerequisites: macOS with full **Xcode** from the Mac App Store + CocoaPods.

```bash
cd native/capacitor
npm install
npx cap add ios
npx cap sync ios
npx cap open ios
```

### External Links & `blob:` PDF Downloads on Mobile
- **External links (`erp.cvr.ac.in`):** Because `allowNavigation` only lists `cvr-portal-m1jm.onrender.com`, non-portal navigations open outside the app WebView (system browser). You can also use `@capacitor/browser` for an in-app Chrome Custom Tab / `SFSafariViewController` sheet when desired.
- **`blob:` PDF downloads:** Android WebView and iOS `WKWebView` do not always trigger native file downloads for `<a download href="blob:...">` links. For reliable saving inside native shells, intercept the PDF download button in the wrapper to either:
  1. Open a direct authenticated download URL via system browser, or
  2. Convert the fetched `%PDF-` `Blob` to a temporary file via `@capacitor/filesystem` and open/share it with the native OS share sheet (`@capacitor/share`).

## 3. Cloud Builds (No Local SDKs Required)

Use GitHub Actions (`.github/workflows/release-assets.yml`) to build `.dmg`, `.exe`, and `.apk` artifacts in CI and attach them directly to a GitHub Release without installing Rust/Android/Xcode locally. Never commit binaries (`.apk`, `.aab`, `.ipa`, `.dmg`, `.exe`, `.msi`) to Git.

## 4. Generating SHA-256 Checksums for `landing/releases.json`

After downloading or building a release artifact:

```bash
shasum -a 256 path/to/installer.dmg
```

Paste the resulting 64-character hex digest into the matching platform's `"sha256"` field in `landing/releases.json` and set `"status": "ready"`.
