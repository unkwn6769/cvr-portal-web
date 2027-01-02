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

// 2. Patch AndroidManifest.xml to ensure FileProvider for content:// PDF viewer intents
const manifestPath = join(targetAndroidDir, 'app/src/main/AndroidManifest.xml');
if (existsSync(manifestPath)) {
  let manifest = readFileSync(manifestPath, 'utf8');
  if (!manifest.includes('android.permission.INTERNET')) {
    manifest = manifest.replace(
      '<application',
      '    <uses-permission android:name="android.permission.INTERNET" />\n\n    <application'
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

// 3. Locate MainActivity.java inside android/app/src/main/java/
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
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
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

import com.getcapacitor.BridgeActivity;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

public class MainActivity extends BridgeActivity {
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

        // Hardware/gesture Back button: close open modals first via JS event, else navigate WebView back
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView wv = getBridge() != null ? getBridge().getWebView() : null;
                if (wv == null) {
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                    return;
                }
                wv.evaluateJavascript(
                    "(function(){var ev=new CustomEvent('cvr-android-back',{cancelable:true});return !window.dispatchEvent(ev);})()",
                    result -> {
                        if ("true".equals(result)) {
                            return;
                        }
                        if (wv.canGoBack()) {
                            wv.goBack();
                        } else {
                            setEnabled(false);
                            getOnBackPressedDispatcher().onBackPressed();
                        }
                    }
                );
            }
        });
    }

    private static class CvrNativeBridge {
        private final MainActivity activity;

        CvrNativeBridge(MainActivity activity) {
            this.activity = activity;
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
