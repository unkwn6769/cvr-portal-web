(function () {
  'use strict';

  const RELEASES_FALLBACK_URL = 'https://github.com/unkwn6769/cvr-portal-web/releases';
  const WEB_APP_URL = 'https://cvr-portal-m1jm.onrender.com';

  const PLATFORM_META = {
    web: {
      name: 'Web App (Live)',
      subtitle: 'Any modern browser (Desktop & Mobile)',
      svg: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>'
    },
    android: {
      name: 'Android',
      subtitle: 'Capacitor APK (Android 10+)',
      svg: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/></svg>'
    },
    ios: {
      name: 'iOS / iPadOS',
      subtitle: 'Safari Add to Home Screen (PWA)',
      svg: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/></svg>'
    },
    macos: {
      name: 'macOS',
      subtitle: 'Tauri desktop build (Apple Silicon & Intel)',
      svg: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/></svg>'
    },
    windows: {
      name: 'Windows',
      subtitle: 'Tauri desktop build (Windows 10/11)',
      svg: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/></svg>'
    }
  };

  const STATUS_LABELS = {
    ready: { text: 'Available', className: 'status-ready' },
    instructions: { text: 'Install Guide', className: 'status-instructions' },
    upcoming: { text: 'Upcoming', className: 'status-upcoming' }
  };

  const DEFAULT_INSTALL_GUIDE = {
    summary: 'Follow these steps to install CVR Portal as a standalone app on your device.',
    steps: [
      'Open the live web app at https://cvr-portal-m1jm.onrender.com.',
      'Use your browser menu to add it to your Home Screen or install as an app.',
      'Launch it from your Home Screen for a full-screen, distraction-free experience.'
    ],
    note: 'No credentials or academic records are stored outside your active session.'
  };

  const gridEl = document.getElementById('downloads-grid');
  const versionEl = document.getElementById('release-version');
  const dateEl = document.getElementById('release-date');
  const modalEl = document.getElementById('install-modal');
  const modalEyebrowEl = document.getElementById('modal-eyebrow');
  const modalTitleEl = document.getElementById('modal-title');
  const modalSummaryEl = document.getElementById('modal-summary');
  const modalStepsEl = document.getElementById('modal-steps');
  const modalNoteEl = document.getElementById('modal-note');
  const modalPrimaryLinkEl = document.getElementById('modal-primary-link');
  const modalCloseBtn = document.getElementById('modal-close');
  const modalDoneBtn = document.getElementById('modal-done');
  const toastEl = document.getElementById('toast');

  let lastFocusedElement = null;
  let toastTimer = null;

  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toastEl.hidden = true;
    }, 2400);
  }

  function isSafeHttpUrl(rawUrl) {
    if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
    try {
      const parsed = new URL(rawUrl, window.location.href);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch (_err) {
      return false;
    }
  }

  function formatDate(rawDate) {
    if (!rawDate) return 'Check GitHub Releases';
    const parsed = new Date(rawDate);
    if (Number.isNaN(parsed.getTime())) return String(rawDate);
    return parsed.toLocaleDateString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  }

  function openModal(platformName, entry) {
    if (!modalEl) return;
    lastFocusedElement = document.activeElement;

    const guide = entry.instructions || DEFAULT_INSTALL_GUIDE;
    modalEyebrowEl.textContent = 'Install Guide';
    modalTitleEl.textContent = platformName;
    modalSummaryEl.textContent = guide.summary || DEFAULT_INSTALL_GUIDE.summary;

    modalStepsEl.replaceChildren();
    const steps = Array.isArray(guide.steps) && guide.steps.length > 0
      ? guide.steps
      : DEFAULT_INSTALL_GUIDE.steps;
    steps.forEach(function (step) {
      const li = document.createElement('li');
      li.textContent = step;
      modalStepsEl.appendChild(li);
    });

    if (guide.note) {
      modalNoteEl.textContent = guide.note;
      modalNoteEl.hidden = false;
    } else {
      modalNoteEl.hidden = true;
    }

    const linkUrl = isSafeHttpUrl(entry.url) ? entry.url : WEB_APP_URL;
    modalPrimaryLinkEl.href = linkUrl;
    modalPrimaryLinkEl.textContent = entry.ctaLabel || 'Open Web App';

    modalEl.hidden = false;
    modalCloseBtn.focus();
  }

  function closeModal() {
    if (!modalEl || modalEl.hidden) return;
    modalEl.hidden = true;
    if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
      lastFocusedElement.focus();
    }
  }

  async function copySha256(hash) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(hash);
      } else {
        const temp = document.createElement('textarea');
        temp.value = hash;
        temp.setAttribute('readonly', '');
        temp.style.position = 'absolute';
        temp.style.left = '-9999px';
        document.body.appendChild(temp);
        temp.select();
        document.execCommand('copy');
        document.body.removeChild(temp);
      }
      showToast('SHA-256 copied to clipboard');
    } catch (_err) {
      showToast('Unable to copy automatically');
    }
  }

  function createDetailRow(label, value) {
    const row = document.createElement('div');
    row.className = 'detail-row';

    const labelEl = document.createElement('span');
    labelEl.textContent = label;

    const valueEl = document.createElement('span');
    valueEl.className = 'detail-value tabular-nums';
    valueEl.textContent = value;

    row.append(labelEl, valueEl);
    return row;
  }

  function createPlatformCard(key, entry) {
    const meta = PLATFORM_META[key] || {
      name: key.toUpperCase(),
      subtitle: 'Release artifact',
      svg: PLATFORM_META.web.svg
    };
    const statusKey = STATUS_LABELS[entry.status] ? entry.status : 'upcoming';
    const statusInfo = STATUS_LABELS[statusKey];

    const card = document.createElement('article');
    card.className = 'card download-card';

    const head = document.createElement('div');
    head.className = 'download-card-head';

    const platformId = document.createElement('div');
    platformId.className = 'platform-id';

    const iconTile = document.createElement('div');
    iconTile.className = 'icon-tile icon-tile-sm';
    iconTile.setAttribute('aria-hidden', 'true');
    iconTile.innerHTML = meta.svg;

    const titleWrap = document.createElement('div');
    const title = document.createElement('h3');
    title.textContent = entry.label || meta.name;
    const sub = document.createElement('span');
    sub.textContent = entry.subtitle || meta.subtitle;
    titleWrap.append(title, sub);

    platformId.append(iconTile, titleWrap);

    const badge = document.createElement('span');
    badge.className = 'status-badge ' + statusInfo.className;
    badge.textContent = statusInfo.text;

    head.append(platformId, badge);
    card.appendChild(head);

    const details = document.createElement('div');
    details.className = 'download-details';
    if (entry.filename) {
      details.appendChild(createDetailRow('File', entry.filename));
    }
    if (entry.sizeLabel) {
      details.appendChild(createDetailRow('Size', entry.sizeLabel));
    }
    if (entry.sha256) {
      const shaBox = document.createElement('div');
      shaBox.className = 'sha-preview';
      shaBox.title = entry.sha256;
      const truncated = entry.sha256.length > 28
        ? entry.sha256.slice(0, 14) + '…' + entry.sha256.slice(-10)
        : entry.sha256;
      shaBox.textContent = 'SHA-256: ' + truncated;
      details.appendChild(shaBox);
    }
    if (details.childNodes.length > 0) {
      card.appendChild(details);
    }

    const actions = document.createElement('div');
    actions.className = 'download-actions';

    if (statusKey === 'ready') {
      const href = isSafeHttpUrl(entry.url) ? entry.url : WEB_APP_URL;
      const link = document.createElement('a');
      link.className = 'btn btn-primary btn-sm';
      link.href = href;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      if (key !== 'web' && entry.filename) {
        link.setAttribute('download', entry.filename);
      }
      link.textContent = entry.ctaLabel || (key === 'web' ? 'Open Web App' : 'Download');
      actions.appendChild(link);

      if (entry.sha256) {
        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'btn btn-subtle btn-sm';
        copyBtn.textContent = 'Copy SHA-256';
        copyBtn.addEventListener('click', function () {
          copySha256(entry.sha256);
        });
        actions.appendChild(copyBtn);
      }
    } else if (statusKey === 'instructions') {
      const guideBtn = document.createElement('button');
      guideBtn.type = 'button';
      guideBtn.className = 'btn btn-secondary btn-sm';
      guideBtn.textContent = entry.ctaLabel || 'View Install Steps';
      guideBtn.addEventListener('click', function () {
        openModal(entry.label || meta.name, entry);
      });
      actions.appendChild(guideBtn);
    } else {
      const pendingBtn = document.createElement('button');
      pendingBtn.type = 'button';
      pendingBtn.className = 'btn btn-sm';
      pendingBtn.disabled = true;
      pendingBtn.textContent = 'Release Pending';
      actions.appendChild(pendingBtn);

      const releasesLink = document.createElement('a');
      releasesLink.className = 'downloads-link';
      releasesLink.href = isSafeHttpUrl(entry.url) ? entry.url : RELEASES_FALLBACK_URL;
      releasesLink.target = '_blank';
      releasesLink.rel = 'noopener noreferrer';
      releasesLink.textContent = 'View Releases →';
      actions.appendChild(releasesLink);
    }

    card.appendChild(actions);
    return card;
  }

  function renderErrorState() {
    versionEl.textContent = 'Unavailable';
    dateEl.textContent = 'Serve over HTTP to load releases.json';
    gridEl.replaceChildren();

    const box = document.createElement('div');
    box.className = 'card download-loading';
    box.textContent =
      'Could not load releases.json directly. You can still open the live web app or visit GitHub Releases.';
    gridEl.appendChild(box);
  }

  async function initDownloads() {
    if (!gridEl) return;
    try {
      const res = await fetch('./releases.json', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();

      versionEl.textContent = data.version ? 'v' + String(data.version).replace(/^v/, '') : 'Latest';
      dateEl.textContent = data.published_at ? 'Updated ' + formatDate(data.published_at) : 'Active release';

      const platforms = data.platforms && typeof data.platforms === 'object' ? data.platforms : {};
      const order = ['web', 'android', 'ios', 'macos', 'windows'];
      const keys = order.filter(function (k) {
        return Object.prototype.hasOwnProperty.call(platforms, k);
      });

      gridEl.replaceChildren();
      keys.forEach(function (key) {
        gridEl.appendChild(createPlatformCard(key, platforms[key] || {}));
      });
    } catch (_err) {
      renderErrorState();
    }
  }

  if (modalCloseBtn) modalCloseBtn.addEventListener('click', closeModal);
  if (modalDoneBtn) modalDoneBtn.addEventListener('click', closeModal);
  if (modalEl) {
    modalEl.addEventListener('click', function (event) {
      if (event.target === modalEl) closeModal();
    });
  }
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') closeModal();
  });

  initDownloads();
})();
