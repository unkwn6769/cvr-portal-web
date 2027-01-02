import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

/**
 * Idempotently applies CVR Portal Android customizations onto a freshly
 * generated Capacitor Android project (native/capacitor/android/).
 *
 * Usage:
 *   node scripts/apply-android-overrides.mjs [path/to/android]
 */
const targetAndroidDir = resolve(process.argv[2] || 'android');
const scriptDir = new URL('.', import.meta.url).pathname;
const overridesResDir = resolve(scriptDir, '../android-overrides/res');
const targetResDir = join(targetAndroidDir, 'app/src/main/res');

if (!existsSync(targetAndroidDir)) {
  console.error(`Android directory not found: ${targetAndroidDir}`);
  process.exit(1);
}

// 1. Copy launcher icons, adaptive XML, background color, and FileProvider paths
if (!existsSync(overridesResDir)) {
  console.error(`Overrides res directory not found: ${overridesResDir}`);
  process.exit(1);
}
mkdirSync(targetResDir, { recursive: true });
cpSync(overridesResDir, targetResDir, { recursive: true, force: true });
console.log('[overrides] Copied res/ assets into', targetResDir);

// 2. Patch app/build.gradle (swiperefreshlayout, buildToolsVersion, optional version overrides, env-gated release signing)
const appGradlePath = join(targetAndroidDir, 'app/build.gradle');
if (existsSync(appGradlePath)) {
  let gradle = readFileSync(appGradlePath, 'utf8');
  if (!gradle.includes('androidx.swiperefreshlayout:swiperefreshlayout')) {
    gradle = gradle.replace(
      /dependencies\s*\{/,
      `dependencies {\n    implementation "androidx.swiperefreshlayout:swiperefreshlayout:1.1.0"`
    );
  }
  if (!gradle.includes('buildToolsVersion')) {
    gradle = gradle.replace(
      'compileSdk rootProject.ext.compileSdkVersion',
      "compileSdk rootProject.ext.compileSdkVersion\n    buildToolsVersion '35.0.0'"
    );
  }

  // Optional CI version overrides (leave untouched when env vars are unset)
  const rawVersionCode = process.env.APP_VERSION_CODE?.trim();
  const rawVersionName = process.env.APP_VERSION_NAME?.trim();
  if (rawVersionCode && rawVersionName) {
    if (!/^[1-9]\d*$/.test(rawVersionCode)) {
      console.error(`[overrides] Invalid APP_VERSION_CODE: "${rawVersionCode}" (must be a positive integer)`);
      process.exit(1);
    }
    const safeVersionName = rawVersionName.replace(/["\\]/g, '');
    if (!safeVersionName) {
      console.error('[overrides] Invalid APP_VERSION_NAME: empty after sanitization');
      process.exit(1);
    }
    gradle = gradle.replace(/(\bversionCode\s+)\d+/, `$1${rawVersionCode}`);
    gradle = gradle.replace(/(\bversionName\s+)"[^"]*"/, `$1"${safeVersionName}"`);
    console.log(`[overrides] Set versionCode=${rawVersionCode}, versionName="${safeVersionName}"`);
  }

  // Conditional env-driven release signing (never hardcodes credentials, keeps applicationId & minifyEnabled untouched)
  const signingMarker = '// CVR: env-gated release signing';
  if (!gradle.includes(signingMarker)) {
    const signingBlock = `
    ${signingMarker}
    signingConfigs {
        release {
            def ksPath = System.getenv("ANDROID_KEYSTORE_PATH")
            def ksPass = System.getenv("ANDROID_KEYSTORE_PASSWORD")
            def kAlias = System.getenv("ANDROID_KEY_ALIAS")
            def kPass = System.getenv("ANDROID_KEY_PASSWORD")
            if (ksPath && ksPass && kAlias && kPass) {
                storeFile file(ksPath)
                storePassword ksPass
                keyAlias kAlias
                keyPassword kPass
            }
        }
    }
    buildTypes {`;
    if (gradle.includes('    buildTypes {')) {
      gradle = gradle.replace('    buildTypes {', signingBlock);
    }
  }
  const releaseSigningLine =
    'if (System.getenv("ANDROID_KEYSTORE_PATH")) { signingConfig signingConfigs.release }';
  if (!gradle.includes('signingConfig signingConfigs.release')) {
    gradle = gradle.replace(
      /(buildTypes\s*\{[\s\S]*?release\s*\{)/,
      `$1\n            ${releaseSigningLine}`
    );
  }

  writeFileSync(appGradlePath, gradle, 'utf8');
  console.log('[overrides] Patched app/build.gradle');
}

// 3. Pin subprojects to installed buildToolsVersion 35.0.0 in root android/build.gradle
const rootGradlePath = join(targetAndroidDir, 'build.gradle');
if (existsSync(rootGradlePath)) {
  let rootGradle = readFileSync(rootGradlePath, 'utf8');
  const marker = '// CVR: pin all subprojects to installed buildToolsVersion 35.0.0';
  if (!rootGradle.includes(marker)) {
    rootGradle += `\n${marker}\nsubprojects { sub ->\n    sub.plugins.withId('com.android.library') {\n        sub.android.buildToolsVersion '35.0.0'\n    }\n    sub.plugins.withId('com.android.application') {\n        sub.android.buildToolsVersion '35.0.0'\n    }\n}\n`;
    writeFileSync(rootGradlePath, rootGradle, 'utf8');
    console.log('[overrides] Patched root build.gradle');
  }
}

// 4. Patch AndroidManifest.xml (INTERNET permission, disable Android 13+ predictive back exit, FileProvider)
const manifestPath = join(targetAndroidDir, 'app/src/main/AndroidManifest.xml');
if (existsSync(manifestPath)) {
  let manifest = readFileSync(manifestPath, 'utf8');
  if (!manifest.includes('android.permission.INTERNET')) {
    manifest = manifest.replace(
      '<application',
      '    <uses-permission android:name="android.permission.INTERNET" />\n\n    <application'
    );
  }
  if (!manifest.includes('android:enableOnBackInvokedCallback=')) {
    manifest = manifest.replace(
      '<application',
      '<application\n        android:enableOnBackInvokedCallback="false"'
    );
  } else {
    manifest = manifest.replace(
      /android:enableOnBackInvokedCallback="[^"]*"/,
      'android:enableOnBackInvokedCallback="false"'
    );
  }
  if (!manifest.includes('androidx.core.content.FileProvider')) {
    const providerXml = `
        <provider
            android:name="androidx.core.content.FileProvider"
            android:authorities="\${applicationId}.fileprovider"
            android:exported="false"
            android:grantUriPermissions="true">
            <meta-data
                android:name="android.support.FILE_PROVIDER_PATHS"
                android:resource="@xml/file_paths" />
        </provider>
    </application>`;
    if (manifest.includes('</application>')) {
      manifest = manifest.replace('</application>', providerXml);
    }
  }
  writeFileSync(manifestPath, manifest, 'utf8');
  console.log('[overrides] Patched AndroidManifest.xml');
} else {
  console.warn('[overrides] AndroidManifest.xml not found, skipped');
}

// 5. Locate MainActivity.java inside android/app/src/main/java/
function findFileRecursive(dir, filename) {
  if (!existsSync(dir)) return null;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      const found = findFileRecursive(full, filename);
      if (found) return found;
    } else if (entry === filename) {
      return full;
    }
  }
  return null;
}

const javaRoot = join(targetAndroidDir, 'app/src/main/java');
const mainActivityPath = findFileRecursive(javaRoot, 'MainActivity.java');
if (!mainActivityPath) {
  console.warn('[overrides] MainActivity.java not found under', javaRoot);
  process.exit(0);
}

const originalJava = readFileSync(mainActivityPath, 'utf8');
const pkgMatch = /^\s*package\s+([A-Za-z0-9_.]+)\s*;/m.exec(originalJava);
const packageName = pkgMatch ? pkgMatch[1] : 'com.cvrportal.student';

const patchedJava = `package ${packageName};

import android.app.DownloadManager;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.URLUtil;
import android.webkit.WebView;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.core.content.FileProvider;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout;

import com.getcapacitor.BridgeActivity;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

public class MainActivity extends BridgeActivity {
    private SwipeRefreshLayout swipeRefreshLayout;
    private volatile boolean refreshBlocked = false;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final Runnable stopRefreshRunnable = () -> {
        if (swipeRefreshLayout != null && swipeRefreshLayout.isRefreshing()) {
            swipeRefreshLayout.setRefreshing(false);
        }
    };

    void setRefreshBlocked(boolean blocked) {
        this.refreshBlocked = blocked;
        mainHandler.post(() -> {
            if (swipeRefreshLayout != null) {
                swipeRefreshLayout.setEnabled(!blocked);
            }
        });
    }

    void completeRefresh() {
        mainHandler.removeCallbacks(stopRefreshRunnable);
        mainHandler.post(() -> {
            if (swipeRefreshLayout != null) {
                swipeRefreshLayout.setRefreshing(false);
            }
        });
    }

    String resolveAppVersion() {
        try {
            PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
            if (info != null && info.versionName != null && !info.versionName.isEmpty()) {
                return info.versionName;
            }
        } catch (Exception ignored) {
            // Fall back to default version string
        }
        return "1.0.0";
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Edge-to-edge safe areas with light status/nav bars on #FFFFFF background
        Window window = getWindow();
        WindowCompat.setDecorFitsSystemWindows(window, false);
        window.setStatusBarColor(Color.WHITE);
        window.setNavigationBarColor(Color.WHITE);

        View decorView = window.getDecorView();
        WindowInsetsControllerCompat insetsController =
            WindowCompat.getInsetsController(window, decorView);
        if (insetsController != null) {
            insetsController.setAppearanceLightStatusBars(true);
            insetsController.setAppearanceLightNavigationBars(true);
        }

        View rootContent = findViewById(android.R.id.content);
        if (rootContent != null) {
            rootContent.setBackgroundColor(Color.WHITE);
            ViewCompat.setOnApplyWindowInsetsListener(rootContent, (v, insets) -> {
                Insets bars = insets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsetsCompat.CONSUMED;
            });
        }

        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView != null) {
            webView.addJavascriptInterface(new CvrNativeBridge(this), "CVRNative");

            // Guarded SwipeRefreshLayout wrapping WebView (dispatches cvr-pull-refresh event instead of hard reload)
            if (webView.getParent() instanceof ViewGroup && !(webView.getParent() instanceof SwipeRefreshLayout)) {
                ViewGroup parent = (ViewGroup) webView.getParent();
                int idx = parent.indexOfChild(webView);
                ViewGroup.LayoutParams lp = webView.getLayoutParams();
                parent.removeView(webView);

                SwipeRefreshLayout srl = new SwipeRefreshLayout(this);
                srl.setColorSchemeColors(Color.parseColor("#05245F"), Color.parseColor("#0A4AA8"));
                srl.setOnChildScrollUpCallback((parentLayout, child) ->
                    refreshBlocked || webView.getScrollY() > 0
                );
                srl.setOnRefreshListener(() -> {
                    mainHandler.removeCallbacks(stopRefreshRunnable);
                    mainHandler.postDelayed(stopRefreshRunnable, 3000);
                    webView.evaluateJavascript(
                        "window.dispatchEvent(new CustomEvent('cvr-pull-refresh'))",
                        null
                    );
                });

                srl.addView(
                    webView,
                    new ViewGroup.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT
                    )
                );
                parent.addView(srl, idx, lp);
                this.swipeRefreshLayout = srl;
            }

            // Authenticated HTTPS file downloads via DownloadManager copying cvr_session cookie
            webView.setDownloadListener((url, userAgent, contentDisposition, mimeType, contentLength) -> {
                if (url == null || !url.startsWith("https://")) {
                    Toast.makeText(this, "Unsupported download URL.", Toast.LENGTH_SHORT).show();
                    return;
                }
                try {
                    DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
                    String cookies = CookieManager.getInstance().getCookie(url);
                    if (cookies != null && !cookies.isEmpty()) {
                        request.addRequestHeader("Cookie", cookies);
                    }
                    if (userAgent != null && !userAgent.isEmpty()) {
                        request.addRequestHeader("User-Agent", userAgent);
                    }
                    String fileName = URLUtil.guessFileName(url, contentDisposition, mimeType);
                    if (fileName == null || fileName.isEmpty()) {
                        fileName = "document.pdf";
                    }
                    request.setTitle(fileName);
                    request.setDescription("Downloading CVR Portal file...");
                    request.setMimeType(mimeType != null && !mimeType.isEmpty() ? mimeType : "application/pdf");
                    request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                    request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName);

                    DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                    if (dm != null) {
                        dm.enqueue(request);
                        Toast.makeText(this, "Downloading " + fileName, Toast.LENGTH_SHORT).show();
                    }
                } catch (Exception e) {
                    Toast.makeText(this, "Could not start download.", Toast.LENGTH_SHORT).show();
                }
            });
        }

        // Hardware/gesture Back button:
        // 1. Dispatch cvr-android-back and cvr-back-press to the web layer (modals, force-update lock, SPA nav)
        // 2. If not consumed, check SPA route / WebView history before minimizing app on Home (/)
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView wv = getBridge() != null ? getBridge().getWebView() : null;
                if (wv == null) {
                    moveTaskToBack(true);
                    return;
                }
                String backScript =
                    "(function(){" +
                    "var ev1=new CustomEvent('cvr-android-back',{cancelable:true});" +
                    "if(!window.dispatchEvent(ev1)) return 'CONSUMED';" +
                    "var ev2=new CustomEvent('cvr-back-press',{cancelable:true});" +
                    "if(!window.dispatchEvent(ev2)) return 'CONSUMED';" +
                    "if(document.querySelector('[role=\\"dialog\\"]')) return 'CONSUMED';" +
                    "var p=window.location.pathname||'/';" +
                    "if(p!=='/' && p!=='/index.html') return 'NAV_BACK';" +
                    "return 'EXIT';" +
                    "})()";
                wv.evaluateJavascript(backScript, rawResult -> {
                    String result = rawResult == null ? "" : rawResult.replace(String.valueOf((char) 34), "").trim();
                    if ("CONSUMED".equals(result)) {
                        return;
                    }
                    if ("NAV_BACK".equals(result)) {
                        if (wv.canGoBack()) {
                            wv.goBack();
                        } else {
                            wv.evaluateJavascript("window.history.replaceState(null,'','/');window.dispatchEvent(new PopStateEvent('popstate'));", null);
                        }
                        return;
                    }
                    if (wv.canGoBack()) {
                        // Guard against stale history on Home: only exit when explicitly EXIT
                        moveTaskToBack(true);
                    } else {
                        moveTaskToBack(true);
                    }
                });
            }
        });
    }

    private static class CvrNativeBridge {
        private final MainActivity activity;

        CvrNativeBridge(MainActivity activity) {
            this.activity = activity;
        }

        @JavascriptInterface
        public String getAppVersion() {
            return activity.resolveAppVersion();
        }

        @JavascriptInterface
        public void openExternalUrl(String url) {
            if (url == null || (!url.startsWith("https://") && !url.startsWith("http://"))) {
                return;
            }
            activity.runOnUiThread(() -> {
                try {
                    Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    activity.startActivity(intent);
                } catch (Exception e) {
                    Toast.makeText(activity, "Unable to open link.", Toast.LENGTH_SHORT).show();
                }
            });
        }

        @JavascriptInterface
        public void setRefreshBlocked(boolean blocked) {
            activity.setRefreshBlocked(blocked);
        }

        @JavascriptInterface
        public void onRefreshComplete() {
            activity.completeRefresh();
        }

        private String sanitizeFilename(String raw) {
            String base = raw == null ? "document.pdf" : raw.replaceAll("[^A-Za-z0-9._-]", "_");
            base = base.replaceAll("^_+|_+$", "");
            if (base.isEmpty()) base = "document.pdf";
            return base.toLowerCase().endsWith(".pdf") ? base : base + ".pdf";
        }

        @JavascriptInterface
        public void saveAndOpenPdf(String base64Data, String rawFilename, boolean openViewer) {
            try {
                if (base64Data == null || base64Data.isEmpty()) {
                    throw new IllegalArgumentException("Empty PDF data");
                }
                byte[] bytes = Base64.decode(base64Data, Base64.DEFAULT);
                if (bytes.length < 5 || bytes[0] != '%' || bytes[1] != 'P' || bytes[2] != 'D' || bytes[3] != 'F' || bytes[4] != '-') {
                    throw new IllegalArgumentException("Invalid PDF header");
                }
                String fileName = sanitizeFilename(rawFilename);

                if (openViewer) {
                    File cacheDir = new File(activity.getCacheDir(), "pdfs");
                    if (!cacheDir.exists()) cacheDir.mkdirs();
                    File outFile = new File(cacheDir, fileName);
                    try (FileOutputStream fos = new FileOutputStream(outFile)) {
                        fos.write(bytes);
                    }
                    Uri contentUri = FileProvider.getUriForFile(
                        activity,
                        activity.getPackageName() + ".fileprovider",
                        outFile
                    );
                    Intent viewIntent = new Intent(Intent.ACTION_VIEW);
                    viewIntent.setDataAndType(contentUri, "application/pdf");
                    viewIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                    activity.runOnUiThread(() -> {
                        try {
                            activity.startActivity(viewIntent);
                        } catch (Exception ex) {
                            Toast.makeText(activity, "No PDF viewer app found.", Toast.LENGTH_SHORT).show();
                        }
                    });
                    return;
                }

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, fileName);
                    values.put(MediaStore.Downloads.MIME_TYPE, "application/pdf");
                    values.put(MediaStore.Downloads.IS_PENDING, 1);
                    Uri uri = activity.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (uri == null) throw new IllegalStateException("MediaStore insert failed");
                    try (OutputStream os = activity.getContentResolver().openOutputStream(uri)) {
                        if (os == null) throw new IllegalStateException("OutputStream unavailable");
                        os.write(bytes);
                    }
                    values.clear();
                    values.put(MediaStore.Downloads.IS_PENDING, 0);
                    activity.getContentResolver().update(uri, values, null, null);
                } else {
                    File dlDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                    if (!dlDir.exists()) dlDir.mkdirs();
                    File outFile = new File(dlDir, fileName);
                    try (FileOutputStream fos = new FileOutputStream(outFile)) {
                        fos.write(bytes);
                    }
                }
                activity.runOnUiThread(() ->
                    Toast.makeText(activity, "Saved " + fileName + " to Downloads", Toast.LENGTH_SHORT).show()
                );
            } catch (Exception e) {
                activity.runOnUiThread(() ->
                    Toast.makeText(activity, "Unable to save PDF.", Toast.LENGTH_SHORT).show()
                );
            }
        }
    }
}
`;

writeFileSync(mainActivityPath, patchedJava, 'utf8');
console.log('[overrides] Patched', mainActivityPath);
