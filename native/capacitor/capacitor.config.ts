import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.cvrportal.student',
  appName: 'CVR Portal',
  webDir: 'www',
  server: {
    // Load the live stateless portal directly — zero server secrets or API keys bundled.
    url: 'https://cvr-portal-m1jm.onrender.com',
    cleartext: false,
    // Keep only the portal host inside the WebView. External links such as erp.cvr.ac.in
    // and target="_blank" URLs should open in the OS browser / Custom Tabs / SFSafariViewController.
    allowNavigation: ['cvr-portal-m1jm.onrender.com'],
  },
  plugins: {
    // CRITICAL: Keep CapacitorHttp disabled so Android WebView and iOS WKWebView
    // natively manage the HttpOnly cvr_session cookie across redirects and requests.
    CapacitorHttp: {
      enabled: false,
    },
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#FFFFFF',
  },
  ios: {
    contentInset: 'automatic',
    backgroundColor: '#FFFFFF',
    limitsNavigationsToAppBoundDomains: false,
  },
};

export default config;
