import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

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

const hasGoogleServices = existsSync(join(targetAndroidDir, 'app/google-services.json'));

// 2. Patch app/build.gradle (swiperefreshlayout, work-runtime, optional Firebase Messaging, buildToolsVersion, optional version overrides, env-gated release signing)
const appGradlePath = join(targetAndroidDir, 'app/build.gradle');
if (existsSync(appGradlePath)) {
  let gradle = readFileSync(appGradlePath, 'utf8');
  if (!gradle.includes('androidx.swiperefreshlayout:swiperefreshlayout')) {
    gradle = gradle.replace(
      /dependencies\s*\{/,
      `dependencies {\n    implementation "androidx.swiperefreshlayout:swiperefreshlayout:1.1.0"`
    );
  }
  if (!gradle.includes('androidx.work:work-runtime')) {
    gradle = gradle.replace(
      /dependencies\s*\{/,
      `dependencies {\n    implementation "androidx.work:work-runtime:2.9.1"`
    );
  }
  if (hasGoogleServices && !gradle.includes('com.google.firebase:firebase-messaging')) {
    gradle = gradle.replace(
      /dependencies\s*\{/,
      `dependencies {\n    implementation platform("com.google.firebase:firebase-bom:33.7.0")\n    implementation "com.google.firebase:firebase-messaging"`
    );
    console.log('[overrides] Added Firebase Messaging dependencies (google-services.json detected)');
  }
  if (hasGoogleServices && !gradle.includes("apply plugin: 'com.google.gms.google-services'")) {
    gradle += `\napply plugin: 'com.google.gms.google-services'\n`;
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

// 3. Pin subprojects to installed buildToolsVersion 35.0.0 in root android/build.gradle (and ensure google-services classpath when enabled)
const rootGradlePath = join(targetAndroidDir, 'build.gradle');
if (existsSync(rootGradlePath)) {
  let rootGradle = readFileSync(rootGradlePath, 'utf8');
  let changed = false;
  if (hasGoogleServices && !rootGradle.includes('com.google.gms:google-services')) {
    rootGradle = rootGradle.replace(
      /(buildscript\s*\{[\s\S]*?dependencies\s*\{)/,
      `$1\n        classpath 'com.google.gms:google-services:4.4.2'`
    );
    changed = true;
  }
  const marker = '// CVR: pin all subprojects to installed buildToolsVersion 35.0.0';
  if (!rootGradle.includes(marker)) {
    rootGradle += `\n${marker}\nsubprojects { sub ->\n    sub.plugins.withId('com.android.library') {\n        sub.android.buildToolsVersion '35.0.0'\n    }\n    sub.plugins.withId('com.android.application') {\n        sub.android.buildToolsVersion '35.0.0'\n    }\n}\n`;
    changed = true;
  }
  if (changed) {
    writeFileSync(rootGradlePath, rootGradle, 'utf8');
    console.log('[overrides] Patched root build.gradle');
  }
}

// 4. Patch AndroidManifest.xml (INTERNET, REQUEST_INSTALL_PACKAGES, POST_NOTIFICATIONS, disable Android 13+ predictive back exit, FileProvider, optional FCM service)
const manifestPath = join(targetAndroidDir, 'app/src/main/AndroidManifest.xml');
if (existsSync(manifestPath)) {
  let manifest = readFileSync(manifestPath, 'utf8');
  if (!manifest.includes('android.permission.INTERNET')) {
    manifest = manifest.replace(
      '<application',
      '    <uses-permission android:name="android.permission.INTERNET" />\n\n    <application'
    );
  }
  if (!manifest.includes('android.permission.REQUEST_INSTALL_PACKAGES')) {
    manifest = manifest.replace(
      '<application',
      '    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />\n\n    <application'
    );
  }
  if (!manifest.includes('android.permission.POST_NOTIFICATIONS')) {
    manifest = manifest.replace(
      '<application',
      '    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />\n\n    <application'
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
  if (hasGoogleServices && !manifest.includes('CvrFirebaseMessagingService')) {
    const fcmServiceXml = `
        <service
            android:name=".CvrFirebaseMessagingService"
            android:exported="false">
            <intent-filter>
                <action android:name="com.google.firebase.MESSAGING_EVENT" />
            </intent-filter>
        </service>
    </application>`;
    if (manifest.includes('</application>')) {
      manifest = manifest.replace('</application>', fcmServiceXml);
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
const javaPackageDir = dirname(mainActivityPath);

// 5a. Write BackgroundSyncWorker.java idempotently
const workerJava = `package ${packageName};

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.os.Build;
import android.webkit.CookieManager;

import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

public class BackgroundSyncWorker extends Worker {
    public static final String PREFS_NAME = "cvr_bg_alerts";
    public static final String KEY_ENABLED = "enabled";
    public static final String KEY_LAST_NOTIFIED_VERSION = "last_notified_app_version";
    public static final String KEY_NOTIF_SEEDED = "notifications_seeded";
    public static final String KEY_SEEN_IDS = "seen_notification_ids";
    public static final String CHANNEL_APP_UPDATES = "cvr_app_updates";
    public static final String CHANNEL_PORTAL_NOTIFS = "cvr_portal_notifications";
    public static final String EXTRA_TARGET_ROUTE = "cvr_target_route";
    public static final String WORK_NAME_PERIODIC = "cvr_background_sync";

    private static final String PORTAL_ORIGIN = "https://cvr-portal-m1jm.onrender.com";
    private static final String VERSION_ENDPOINT = PORTAL_ORIGIN + "/api/app/version";
    private static final String NOTIFICATIONS_ENDPOINT = PORTAL_ORIGIN + "/api/proxy/api/v1/notifications?limit=50&offset=0";
    private static final int CONNECT_TIMEOUT_MS = 20000;
    private static final int READ_TIMEOUT_MS = 75000;
    private static final int MAX_SEEN_IDS = 100;
    private static final int NOTIF_ID_APP_UPDATE = 41001;
    private static final int NOTIF_ID_PORTAL = 41002;

    public BackgroundSyncWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    public static void ensureChannels(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        NotificationChannel updatesChannel = new NotificationChannel(
            CHANNEL_APP_UPDATES,
            "App Updates",
            NotificationManager.IMPORTANCE_DEFAULT
        );
        updatesChannel.setDescription("Notifications when a new CVR Portal app update is available.");
        nm.createNotificationChannel(updatesChannel);

        NotificationChannel portalChannel = new NotificationChannel(
            CHANNEL_PORTAL_NOTIFS,
            "Portal Notifications",
            NotificationManager.IMPORTANCE_DEFAULT
        );
        portalChannel.setDescription("New alerts and notifications from CVR Portal.");
        nm.createNotificationChannel(portalChannel);
    }

    public static boolean hasNotificationPermission(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
                return false;
            }
        }
        return NotificationManagerCompat.from(context).areNotificationsEnabled();
    }

    private static int[] parseSemver(String raw) {
        int[] out = new int[]{0, 0, 0, 0};
        if (raw == null) return out;
        String cleaned = raw.trim();
        if (cleaned.startsWith("v") || cleaned.startsWith("V")) {
            cleaned = cleaned.substring(1);
        }
        int dash = cleaned.indexOf('-');
        if (dash >= 0) cleaned = cleaned.substring(0, dash);
        String[] parts = cleaned.split("\\\\.");
        for (int i = 0; i < Math.min(parts.length, 4); i++) {
            try {
                int v = Integer.parseInt(parts[i].trim());
                out[i] = Math.max(0, v);
            } catch (NumberFormatException ignored) {
                out[i] = 0;
            }
        }
        return out;
    }

    private static int compareVersions(String a, String b) {
        int[] pa = parseSemver(a);
        int[] pb = parseSemver(b);
        for (int i = 0; i < 4; i++) {
            if (pa[i] != pb[i]) return pa[i] > pb[i] ? 1 : -1;
        }
        return 0;
    }

    private String getInstalledVersionName(Context context) {
        try {
            PackageInfo info = context.getPackageManager().getPackageInfo(context.getPackageName(), 0);
            if (info != null && info.versionName != null && !info.versionName.isEmpty()) {
                return info.versionName;
            }
        } catch (Exception ignored) {
            // Fall back to default
        }
        return "1.0.0";
    }

    private static class HttpResponse {
        final int code;
        final String body;
        HttpResponse(int code, String body) {
            this.code = code;
            this.body = body;
        }
    }

    private HttpResponse httpGet(String urlStr, String cookieHeader) throws IOException {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(urlStr);
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(CONNECT_TIMEOUT_MS);
            conn.setReadTimeout(READ_TIMEOUT_MS);
            conn.setRequestProperty("Accept", "application/json");
            conn.setRequestProperty("User-Agent", "CVR-Portal-Android");
            if (cookieHeader != null && !cookieHeader.isEmpty()) {
                conn.setRequestProperty("Cookie", cookieHeader);
            }
            conn.connect();
            int code = conn.getResponseCode();
            InputStream stream = code >= 200 && code < 300 ? conn.getInputStream() : null;
            if (stream == null) {
                return new HttpResponse(code, "");
            }
            StringBuilder sb = new StringBuilder();
            try (BufferedReader reader = new BufferedReader(new InputStreamReader(stream, StandardCharsets.UTF_8))) {
                char[] buf = new char[4096];
                int n;
                while ((n = reader.read(buf)) != -1) {
                    sb.append(buf, 0, n);
                    if (sb.length() > 512 * 1024) break;
                }
            }
            return new HttpResponse(code, sb.toString());
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private void postLocalNotification(
        Context context,
        String channelId,
        int notificationId,
        String title,
        String body,
        String targetRoute
    ) {
        if (!hasNotificationPermission(context)) return;
        ensureChannels(context);

        Intent intent = new Intent(context, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        intent.putExtra(EXTRA_TARGET_ROUTE, targetRoute);

        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent pendingIntent = PendingIntent.getActivity(context, notificationId, intent, flags);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, channelId)
            .setSmallIcon(context.getApplicationInfo().icon)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setContentIntent(pendingIntent);

        try {
            NotificationManagerCompat.from(context).notify(notificationId, builder.build());
        } catch (SecurityException ignored) {
            // Permission may have been revoked between check and notify
        }
    }

    private List<String> loadSeenIds(SharedPreferences prefs) {
        List<String> list = new ArrayList<>();
        String raw = prefs.getString(KEY_SEEN_IDS, "[]");
        try {
            JSONArray arr = new JSONArray(raw);
            for (int i = 0; i < arr.length(); i++) {
                String id = arr.optString(i, "").trim();
                if (!id.isEmpty()) list.add(id);
            }
        } catch (Exception ignored) {
            // Reset if corrupt
        }
        return list;
    }

    private void saveSeenIds(SharedPreferences prefs, List<String> ids) {
        int start = Math.max(0, ids.size() - MAX_SEEN_IDS);
        JSONArray arr = new JSONArray();
        for (int i = start; i < ids.size(); i++) {
            arr.put(ids.get(i));
        }
        prefs.edit().putString(KEY_SEEN_IDS, arr.toString()).apply();
    }

    private boolean checkAppUpdate(Context context, SharedPreferences prefs) throws IOException {
        HttpResponse res = httpGet(VERSION_ENDPOINT, null);
        if (res.code >= 500) return true;
        if (res.code != 200 || res.body.isEmpty()) return false;

        try {
            JSONObject obj = new JSONObject(res.body);
            String latest = obj.optString("latestVersion", "").trim();
            String notes = obj.optString("releaseNotes", "").trim();
            if (latest.isEmpty()) return false;

            String installed = getInstalledVersionName(context);
            String lastNotified = prefs.getString(KEY_LAST_NOTIFIED_VERSION, "");
            if (compareVersions(latest, installed) > 0 && !latest.equals(lastNotified)) {
                String body = notes.isEmpty()
                    ? "Version " + latest + " is ready to install."
                    : "Version " + latest + ": " + notes;
                postLocalNotification(
                    context,
                    CHANNEL_APP_UPDATES,
                    NOTIF_ID_APP_UPDATE,
                    "CVR Portal update available",
                    body,
                    "/update"
                );
                prefs.edit().putString(KEY_LAST_NOTIFIED_VERSION, latest).apply();
            }
        } catch (Exception ignored) {
            // Ignore malformed JSON
        }
        return false;
    }

    private boolean checkPortalNotifications(Context context, SharedPreferences prefs) throws IOException {
        String cookies = CookieManager.getInstance().getCookie(PORTAL_ORIGIN);
        if (cookies == null || cookies.trim().isEmpty() || !cookies.contains("cvr_session=")) {
            return false;
        }

        HttpResponse res = httpGet(NOTIFICATIONS_ENDPOINT, cookies);
        if (res.code == 401 || res.code == 403) return false;
        if (res.code >= 500) return true;
        if (res.code != 200 || res.body.isEmpty()) return false;

        JSONArray items = null;
        try {
            String trimmed = res.body.trim();
            if (trimmed.startsWith("[")) {
                items = new JSONArray(trimmed);
            } else if (trimmed.startsWith("{")) {
                JSONObject obj = new JSONObject(trimmed);
                if (obj.has("notifications") && obj.optJSONArray("notifications") != null) {
                    items = obj.optJSONArray("notifications");
                } else if (obj.has("data") && obj.optJSONArray("data") != null) {
                    items = obj.optJSONArray("data");
                } else if (obj.has("items") && obj.optJSONArray("items") != null) {
                    items = obj.optJSONArray("items");
                }
            }
        } catch (Exception ignored) {
            return false;
        }

        if (items == null) return false;

        boolean seeded = prefs.getBoolean(KEY_NOTIF_SEEDED, false);
        List<String> seenList = loadSeenIds(prefs);
        Set<String> seenSet = new HashSet<>(seenList);

        if (!seeded) {
            for (int i = 0; i < items.length(); i++) {
                JSONObject item = items.optJSONObject(i);
                if (item == null) continue;
                String id = item.optString("id", "").trim();
                if (!id.isEmpty() && seenSet.add(id)) {
                    seenList.add(id);
                }
            }
            saveSeenIds(prefs, seenList);
            prefs.edit().putBoolean(KEY_NOTIF_SEEDED, true).apply();
            return false;
        }

        List<JSONObject> newUnread = new ArrayList<>();
        for (int i = 0; i < items.length(); i++) {
            JSONObject item = items.optJSONObject(i);
            if (item == null) continue;
            String id = item.optString("id", "").trim();
            if (id.isEmpty() || seenSet.contains(id)) continue;
            seenSet.add(id);
            seenList.add(id);
            boolean read = item.optBoolean("read", false);
            if (!read) {
                newUnread.add(item);
            }
        }

        saveSeenIds(prefs, seenList);

        if (newUnread.size() == 1) {
            JSONObject item = newUnread.get(0);
            String title = item.optString("title", "").trim();
            if (title.isEmpty()) title = "Portal Alert";
            String body = item.optString("message", "").trim();
            if (body.isEmpty()) body = item.optString("body", "").trim();
            if (body.isEmpty()) body = "Open CVR Portal to view this notification.";
            postLocalNotification(
                context,
                CHANNEL_PORTAL_NOTIFS,
                NOTIF_ID_PORTAL,
                title,
                body,
                "/notifications"
            );
        } else if (newUnread.size() > 1) {
            postLocalNotification(
                context,
                CHANNEL_PORTAL_NOTIFS,
                NOTIF_ID_PORTAL,
                "CVR Portal",
                newUnread.size() + " new portal notifications",
                "/notifications"
            );
        }
        return false;
    }

    @NonNull
    @Override
    public Result doWork() {
        Context context = getApplicationContext();
        ensureChannels(context);

        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        boolean enabled = prefs.getBoolean(KEY_ENABLED, true);
        if (!enabled || !hasNotificationPermission(context)) {
            return Result.success();
        }

        boolean shouldRetry = false;
        try {
            if (checkAppUpdate(context, prefs)) {
                shouldRetry = true;
            }
        } catch (IOException ignored) {
            shouldRetry = true;
        }

        try {
            if (checkPortalNotifications(context, prefs)) {
                shouldRetry = true;
            }
        } catch (IOException ignored) {
            shouldRetry = true;
        }

        return shouldRetry ? Result.retry() : Result.success();
    }
}
`;
const workerPath = join(javaPackageDir, 'BackgroundSyncWorker.java');
writeFileSync(workerPath, workerJava, 'utf8');
console.log('[overrides] Wrote', workerPath);

// 5a2. Write CvrFirebaseMessagingService.java idempotently when google-services.json is present
if (hasGoogleServices) {
  const fcmServiceJava = `package ${packageName};

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

import java.util.Map;

public class CvrFirebaseMessagingService extends FirebaseMessagingService {
    private static final int NOTIF_ID_FCM_UPDATE = 41003;

    @Override
    public void onNewToken(@NonNull String token) {
        // Intentionally do not log tokens or PII; topic subscription runs in MainActivity.onCreate()
    }

    @Override
    public void onMessageReceived(@NonNull RemoteMessage message) {
        Context context = getApplicationContext();
        BackgroundSyncWorker.ensureChannels(context);

        SharedPreferences prefs = context.getSharedPreferences(BackgroundSyncWorker.PREFS_NAME, Context.MODE_PRIVATE);
        boolean enabled = prefs.getBoolean(BackgroundSyncWorker.KEY_ENABLED, true);
        if (!enabled || !BackgroundSyncWorker.hasNotificationPermission(context)) {
            return;
        }

        String title = "";
        String body = "";

        RemoteMessage.Notification notif = message.getNotification();
        if (notif != null) {
            if (notif.getTitle() != null) title = notif.getTitle().trim();
            if (notif.getBody() != null) body = notif.getBody().trim();
        }

        Map<String, String> data = message.getData();
        if (title.isEmpty() && data.containsKey("title") && data.get("title") != null) {
            title = data.get("title").trim();
        }
        if (body.isEmpty() && data.containsKey("body") && data.get("body") != null) {
            body = data.get("body").trim();
        }

        String version = data.get("version") != null ? data.get("version").trim() : "";
        String releaseNotes = data.get("releaseNotes") != null ? data.get("releaseNotes").trim() : "";

        if (title.isEmpty()) {
            title = version.isEmpty()
                ? "CVR Portal update available"
                : "CVR Portal v" + version + " available";
        }
        if (body.isEmpty()) {
            if (!releaseNotes.isEmpty()) {
                body = releaseNotes;
            } else if (!version.isEmpty()) {
                body = "Version " + version + " is ready to install.";
            } else {
                body = "Open CVR Portal to install the latest update.";
            }
        }

        Intent intent = new Intent(context, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        intent.putExtra(BackgroundSyncWorker.EXTRA_TARGET_ROUTE, "/update");

        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent pendingIntent = PendingIntent.getActivity(context, NOTIF_ID_FCM_UPDATE, intent, flags);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(
            context,
            BackgroundSyncWorker.CHANNEL_APP_UPDATES
        )
            .setSmallIcon(context.getApplicationInfo().icon)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setContentIntent(pendingIntent);

        try {
            NotificationManagerCompat.from(context).notify(NOTIF_ID_FCM_UPDATE, builder.build());
        } catch (SecurityException ignored) {
            // Permission may have been revoked between check and notify
        }
    }
}
`;
  const fcmServicePath = join(javaPackageDir, 'CvrFirebaseMessagingService.java');
  writeFileSync(fcmServicePath, fcmServiceJava, 'utf8');
  console.log('[overrides] Wrote', fcmServicePath);
}

// 5b. Patch MainActivity.java idempotently
const patchedJava = `package ${packageName};

import android.Manifest;
import android.app.DownloadManager;
import android.app.PendingIntent;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.provider.Settings;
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
import androidx.annotation.NonNull;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;

import com.getcapacitor.BridgeActivity;

import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Locale;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

public class MainActivity extends BridgeActivity {
    private static final String UPDATE_DIR_NAME = "updates";
    private static final String UPDATE_APK_NAME = "cvr-portal-update.apk";
    private static final String UPDATE_PART_NAME = "cvr-portal-update.apk.part";
    private static final int MAX_REDIRECT_HOPS = 5;
    private static final int CONNECT_TIMEOUT_MS = 15000;
    private static final int READ_TIMEOUT_MS = 60000;
    private static final int REQ_POST_NOTIFICATIONS = 9021;

    private SwipeRefreshLayout swipeRefreshLayout;
    private volatile boolean refreshBlocked = false;
    private volatile String pendingNotificationRoute = "";
    private final AtomicBoolean updateDownloading = new AtomicBoolean(false);
    private final AtomicBoolean updateCancelRequested = new AtomicBoolean(false);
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

    private SharedPreferences getBgPrefs() {
        return getSharedPreferences(BackgroundSyncWorker.PREFS_NAME, Context.MODE_PRIVATE);
    }

    String getNotificationPermissionStatusCompat() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            boolean granted = ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED
                && NotificationManagerCompat.from(this).areNotificationsEnabled();
            return granted ? "granted" : "denied";
        }
        return NotificationManagerCompat.from(this).areNotificationsEnabled() ? "granted" : "denied";
    }

    void openAppNotificationSettingsCompat() {
        mainHandler.post(() -> {
            try {
                Intent intent;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                    intent.putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
                } else {
                    intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                    intent.setData(Uri.parse("package:" + getPackageName()));
                }
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(intent);
            } catch (Exception ignored) {
                Toast.makeText(this, "Unable to open notification settings.", Toast.LENGTH_SHORT).show();
            }
        });
    }

    void requestNotificationPermissionCompat() {
        mainHandler.post(() -> {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                ActivityCompat.requestPermissions(
                    this,
                    new String[]{Manifest.permission.POST_NOTIFICATIONS},
                    REQ_POST_NOTIFICATIONS
                );
            } else {
                openAppNotificationSettingsCompat();
            }
        });
    }

    boolean isBackgroundAlertsEnabledCompat() {
        return getBgPrefs().getBoolean(BackgroundSyncWorker.KEY_ENABLED, true);
    }

    void scheduleOrCancelBackgroundSync() {
        try {
            WorkManager wm = WorkManager.getInstance(this);
            boolean enabled = isBackgroundAlertsEnabledCompat();
            if (enabled && BackgroundSyncWorker.hasNotificationPermission(this)) {
                Constraints constraints = new Constraints.Builder()
                    .setRequiredNetworkType(NetworkType.CONNECTED)
                    .build();
                PeriodicWorkRequest request = new PeriodicWorkRequest.Builder(
                    BackgroundSyncWorker.class,
                    30,
                    TimeUnit.MINUTES
                )
                    .setConstraints(constraints)
                    .build();
                wm.enqueueUniquePeriodicWork(
                    BackgroundSyncWorker.WORK_NAME_PERIODIC,
                    ExistingPeriodicWorkPolicy.KEEP,
                    request
                );
            } else {
                wm.cancelUniqueWork(BackgroundSyncWorker.WORK_NAME_PERIODIC);
            }
        } catch (Exception ignored) {
            // Non-fatal WorkManager guard
        }
    }

    void setBackgroundAlertsEnabledCompat(boolean enabled) {
        getBgPrefs().edit().putBoolean(BackgroundSyncWorker.KEY_ENABLED, enabled).apply();
        scheduleOrCancelBackgroundSync();
    }

    void checkNotificationsNowCompat() {
        try {
            Constraints constraints = new Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build();
            OneTimeWorkRequest req = new OneTimeWorkRequest.Builder(BackgroundSyncWorker.class)
                .setConstraints(constraints)
                .build();
            WorkManager.getInstance(this).enqueue(req);
        } catch (Exception ignored) {
            // Non-fatal WorkManager guard
        }
    }

    boolean sendTestNotificationCompat() {
        BackgroundSyncWorker.ensureChannels(this);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
                return false;
            }
        }
        if (!NotificationManagerCompat.from(this).areNotificationsEnabled()) {
            return false;
        }
        Intent intent = new Intent(this, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        intent.putExtra(BackgroundSyncWorker.EXTRA_TARGET_ROUTE, "/notifications");
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent pendingIntent = PendingIntent.getActivity(this, 9991, intent, flags);
        NotificationCompat.Builder builder = new NotificationCompat.Builder(
            this,
            BackgroundSyncWorker.CHANNEL_PORTAL_NOTIFS
        )
            .setSmallIcon(getApplicationInfo().icon)
            .setContentTitle("CVR Portal test alert")
            .setContentText("Notifications are working on this device.")
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setContentIntent(pendingIntent);
        try {
            NotificationManagerCompat.from(this).notify(9991, builder.build());
            return true;
        } catch (SecurityException ignored) {
            return false;
        }
    }

    private void emitJsonEvent(String eventName, JSONObject detail) {
        mainHandler.post(() -> {
            WebView wv = getBridge() != null ? getBridge().getWebView() : null;
            if (wv == null) return;
            try {
                String script = "window.dispatchEvent(new CustomEvent('" + eventName + "',{detail:" + detail.toString() + "}))";
                wv.evaluateJavascript(script, null);
            } catch (Exception ignored) {
                // Ignore WebView errors
            }
        });
    }

    private void captureNotificationRoute(Intent intent) {
        if (intent == null) return;
        String raw = intent.getStringExtra(BackgroundSyncWorker.EXTRA_TARGET_ROUTE);
        if (raw == null) return;
        String route = raw.trim();
        if (!"/update".equals(route) && !"/notifications".equals(route)) return;
        pendingNotificationRoute = route;
        try {
            JSONObject detail = new JSONObject();
            detail.put("path", route);
            emitJsonEvent("cvr-navigate", detail);
        } catch (Exception ignored) {
            // Pending route remains available for consumePendingNotificationRoute()
        }
    }

    String consumePendingNotificationRouteCompat() {
        String r = pendingNotificationRoute;
        pendingNotificationRoute = "";
        return r == null ? "" : r;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        captureNotificationRoute(intent);
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions, @NonNull int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_POST_NOTIFICATIONS) {
            boolean granted = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            if (granted) {
                scheduleOrCancelBackgroundSync();
                if (!getBgPrefs().getBoolean(BackgroundSyncWorker.KEY_NOTIF_SEEDED, false)) {
                    checkNotificationsNowCompat();
                }
            }
            try {
                JSONObject detail = new JSONObject();
                detail.put("granted", granted);
                emitJsonEvent("cvr-notification-permission", detail);
            } catch (Exception ignored) {
                // Ignore
            }
        }
    }

    @SuppressWarnings("deprecation")
    private long getPackageVersionCode(PackageInfo info) {
        if (info == null) return -1L;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            return info.getLongVersionCode();
        }
        return info.versionCode;
    }

    private File getUpdatesDir() {
        File dir = new File(getCacheDir(), UPDATE_DIR_NAME);
        if (!dir.exists()) {
            dir.mkdirs();
        }
        return dir;
    }

    private void clearUpdatesDir() {
        File dir = new File(getCacheDir(), UPDATE_DIR_NAME);
        if (!dir.exists()) return;
        File[] files = dir.listFiles();
        if (files == null) return;
        for (File f : files) {
            f.delete();
        }
    }

    private void cleanupStaleCachedUpdate() {
        try {
            File apk = new File(new File(getCacheDir(), UPDATE_DIR_NAME), UPDATE_APK_NAME);
            if (!apk.exists()) return;
            PackageManager pm = getPackageManager();
            PackageInfo installed = pm.getPackageInfo(getPackageName(), 0);
            PackageInfo archived = pm.getPackageArchiveInfo(apk.getAbsolutePath(), 0);
            if (archived == null || !getPackageName().equals(archived.packageName)) {
                clearUpdatesDir();
                return;
            }
            if (getPackageVersionCode(archived) <= getPackageVersionCode(installed)) {
                clearUpdatesDir();
            }
        } catch (Exception ignored) {
            // Non-fatal cleanup
        }
    }

    boolean canInstallPackagesCompat() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return true;
        }
        return getPackageManager().canRequestPackageInstalls();
    }

    void openInstallPermissionSettingsCompat() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return;
        }
        mainHandler.post(() -> {
            try {
                Intent intent = new Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + getPackageName())
                );
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(intent);
            } catch (Exception e) {
                emitUpdateState("error", -1, 0, -1, "Could not open install permission settings.");
            }
        });
    }

    void emitUpdateState(String state, int progress, long downloadedBytes, long totalBytes, String message) {
        try {
            JSONObject detail = new JSONObject();
            detail.put("state", state);
            detail.put("progress", progress);
            detail.put("downloadedBytes", downloadedBytes);
            detail.put("totalBytes", totalBytes);
            detail.put("message", message == null ? "" : message);
            emitJsonEvent("cvr-update-state", detail);
        } catch (Exception ignored) {
            // Ignore JSON errors
        }
    }

    private boolean isAllowedUpdateUrl(String rawUrl) {
        if (rawUrl == null || rawUrl.isEmpty()) return false;
        try {
            URL url = new URL(rawUrl.trim());
            if (!"https".equalsIgnoreCase(url.getProtocol())) return false;
            if (url.getUserInfo() != null && !url.getUserInfo().isEmpty()) return false;
            String host = url.getHost();
            if (host == null || host.isEmpty()) return false;
            String lower = host.toLowerCase(Locale.US);
            return "github.com".equals(lower) || lower.endsWith(".githubusercontent.com");
        } catch (Exception e) {
            return false;
        }
    }

    private boolean verifyDownloadedApk(File apkFile) {
        if (apkFile == null || !apkFile.exists() || apkFile.length() <= 0) {
            return false;
        }
        try {
            PackageInfo info = getPackageManager().getPackageArchiveInfo(apkFile.getAbsolutePath(), 0);
            return info != null && getPackageName().equals(info.packageName);
        } catch (Exception e) {
            return false;
        }
    }

    private void launchApkInstaller(File apkFile) {
        mainHandler.post(() -> {
            try {
                Uri contentUri = FileProvider.getUriForFile(
                    this,
                    getPackageName() + ".fileprovider",
                    apkFile
                );
                Intent intent = new Intent(Intent.ACTION_VIEW);
                intent.setDataAndType(contentUri, "application/vnd.android.package-archive");
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(intent);
                emitUpdateState("installing", 100, apkFile.length(), apkFile.length(), "Opening Android installer…");
            } catch (Exception e) {
                emitUpdateState("error", -1, apkFile.length(), apkFile.length(), "Could not launch the Android package installer.");
            }
        });
    }

    void installCachedUpdateInternal() {
        File apkFile = new File(new File(getCacheDir(), UPDATE_DIR_NAME), UPDATE_APK_NAME);
        if (!verifyDownloadedApk(apkFile)) {
            clearUpdatesDir();
            emitUpdateState("error", -1, 0, -1, "No valid downloaded update was found. Please download again.");
            return;
        }
        if (!canInstallPackagesCompat()) {
            emitUpdateState(
                "permission_required",
                100,
                apkFile.length(),
                apkFile.length(),
                "Enable Install unknown apps for CVR Portal to install this update."
            );
            return;
        }
        launchApkInstaller(apkFile);
    }

    void cancelUpdateDownloadInternal() {
        updateCancelRequested.set(true);
    }

    void downloadAndInstallUpdateInternal(String rawUrl) {
        if (!isAllowedUpdateUrl(rawUrl)) {
            emitUpdateState("error", -1, 0, -1, "Invalid or untrusted update download URL.");
            return;
        }
        if (!updateDownloading.compareAndSet(false, true)) {
            return;
        }
        updateCancelRequested.set(false);

        new Thread(() -> {
            HttpURLConnection conn = null;
            File partFile = null;
            try {
                clearUpdatesDir();
                File updatesDir = getUpdatesDir();
                partFile = new File(updatesDir, UPDATE_PART_NAME);
                File finalApk = new File(updatesDir, UPDATE_APK_NAME);

                emitUpdateState("downloading", -1, 0, -1, "Connecting to GitHub Releases…");

                String currentUrl = rawUrl.trim();
                int responseCode = -1;
                for (int hop = 0; hop <= MAX_REDIRECT_HOPS; hop++) {
                    if (updateCancelRequested.get()) {
                        clearUpdatesDir();
                        emitUpdateState("cancelled", -1, 0, -1, "Download cancelled.");
                        return;
                    }
                    if (!isAllowedUpdateUrl(currentUrl)) {
                        emitUpdateState("error", -1, 0, -1, "Update redirect pointed to an untrusted host.");
                        return;
                    }
                    if (conn != null) {
                        conn.disconnect();
                    }
                    URL parsedUrl = new URL(currentUrl);
                    conn = (HttpURLConnection) parsedUrl.openConnection();
                    conn.setInstanceFollowRedirects(false);
                    conn.setConnectTimeout(CONNECT_TIMEOUT_MS);
                    conn.setReadTimeout(READ_TIMEOUT_MS);
                    conn.setRequestMethod("GET");
                    conn.setRequestProperty("User-Agent", "CVR-Portal-Android");
                    conn.setRequestProperty("Accept", "application/vnd.android.package-archive,application/octet-stream,*/*");
                    conn.connect();

                    responseCode = conn.getResponseCode();
                    if (responseCode == HttpURLConnection.HTTP_MOVED_PERM
                        || responseCode == HttpURLConnection.HTTP_MOVED_TEMP
                        || responseCode == HttpURLConnection.HTTP_SEE_OTHER
                        || responseCode == 307
                        || responseCode == 308) {
                        String location = conn.getHeaderField("Location");
                        if (location == null || location.trim().isEmpty()) {
                            emitUpdateState("error", -1, 0, -1, "Redirect response was missing a Location header.");
                            return;
                        }
                        URL resolved = new URL(parsedUrl, location.trim());
                        currentUrl = resolved.toString();
                        continue;
                    }
                    break;
                }

                if (conn == null || responseCode != HttpURLConnection.HTTP_OK) {
                    emitUpdateState("error", -1, 0, -1, "Download failed (HTTP " + responseCode + ").");
                    return;
                }

                long totalBytes;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                    totalBytes = conn.getContentLengthLong();
                } else {
                    totalBytes = conn.getContentLength();
                }

                long downloadedBytes = 0;
                int lastReportedPct = -2;
                long lastEmitMs = 0L;
                byte[] buffer = new byte[16 * 1024];

                try (InputStream is = new BufferedInputStream(conn.getInputStream());
                     FileOutputStream fos = new FileOutputStream(partFile)) {
                    int read;
                    while ((read = is.read(buffer)) != -1) {
                        if (updateCancelRequested.get()) {
                            fos.close();
                            clearUpdatesDir();
                            emitUpdateState("cancelled", -1, downloadedBytes, totalBytes, "Download cancelled.");
                            return;
                        }
                        fos.write(buffer, 0, read);
                        downloadedBytes += read;

                        long now = System.currentTimeMillis();
                        int pct = totalBytes > 0 ? (int) Math.min(100L, (downloadedBytes * 100L) / totalBytes) : -1;
                        if (pct != lastReportedPct || (now - lastEmitMs) >= 250L) {
                            lastReportedPct = pct;
                            lastEmitMs = now;
                            emitUpdateState("downloading", pct, downloadedBytes, totalBytes, "Downloading update…");
                        }
                    }
                    fos.flush();
                }

                if (downloadedBytes <= 0 || (totalBytes > 0 && downloadedBytes != totalBytes)) {
                    clearUpdatesDir();
                    emitUpdateState("error", -1, downloadedBytes, totalBytes, "Downloaded file was incomplete. Please try again.");
                    return;
                }

                emitUpdateState("verifying", 100, downloadedBytes, totalBytes, "Verifying package…");

                if (!partFile.renameTo(finalApk)) {
                    clearUpdatesDir();
                    emitUpdateState("error", -1, 0, -1, "Failed to finalize downloaded APK.");
                    return;
                }

                if (!verifyDownloadedApk(finalApk)) {
                    clearUpdatesDir();
                    emitUpdateState("error", -1, 0, -1, "Downloaded file is not a valid CVR Portal update.");
                    return;
                }

                if (!canInstallPackagesCompat()) {
                    emitUpdateState(
                        "permission_required",
                        100,
                        finalApk.length(),
                        finalApk.length(),
                        "Update verified. Allow Install unknown apps for CVR Portal to install."
                    );
                    return;
                }

                launchApkInstaller(finalApk);
            } catch (Exception e) {
                clearUpdatesDir();
                emitUpdateState("error", -1, 0, -1, "Download error. Check your connection and try again.");
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
                updateDownloading.set(false);
                updateCancelRequested.set(false);
            }
        }, "cvr-apk-updater").start();
    }

    private void subscribeToAppUpdatesTopic() {
        try {
            Class<?> fmClass = Class.forName("com.google.firebase.messaging.FirebaseMessaging");
            Object instance = fmClass.getMethod("getInstance").invoke(null);
            if (instance != null) {
                fmClass.getMethod("subscribeToTopic", String.class).invoke(instance, "app_updates");
            }
        } catch (Throwable ignored) {
            // Firebase Messaging is optional (absent in local builds without google-services.json)
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        cleanupStaleCachedUpdate();
        BackgroundSyncWorker.ensureChannels(this);
        captureNotificationRoute(getIntent());
        scheduleOrCancelBackgroundSync();
        subscribeToAppUpdatesTopic();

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
        public boolean canInstallPackages() {
            return activity.canInstallPackagesCompat();
        }

        @JavascriptInterface
        public void openInstallPermissionSettings() {
            activity.openInstallPermissionSettingsCompat();
        }

        @JavascriptInterface
        public void cancelUpdateDownload() {
            activity.cancelUpdateDownloadInternal();
        }

        @JavascriptInterface
        public void installCachedUpdate() {
            activity.installCachedUpdateInternal();
        }

        @JavascriptInterface
        public void downloadAndInstallUpdate(String rawUrl) {
            activity.downloadAndInstallUpdateInternal(rawUrl);
        }

        @JavascriptInterface
        public String getNotificationPermissionStatus() {
            return activity.getNotificationPermissionStatusCompat();
        }

        @JavascriptInterface
        public void requestNotificationPermission() {
            activity.requestNotificationPermissionCompat();
        }

        @JavascriptInterface
        public void openAppNotificationSettings() {
            activity.openAppNotificationSettingsCompat();
        }

        @JavascriptInterface
        public boolean isBackgroundAlertsEnabled() {
            return activity.isBackgroundAlertsEnabledCompat();
        }

        @JavascriptInterface
        public void setBackgroundAlertsEnabled(boolean enabled) {
            activity.setBackgroundAlertsEnabledCompat(enabled);
        }

        @JavascriptInterface
        public void checkNotificationsNow() {
            activity.checkNotificationsNowCompat();
        }

        @JavascriptInterface
        public boolean sendTestNotification() {
            return activity.sendTestNotificationCompat();
        }

        @JavascriptInterface
        public String consumePendingNotificationRoute() {
            return activity.consumePendingNotificationRouteCompat();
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
