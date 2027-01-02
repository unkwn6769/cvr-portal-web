const TOUCH_SLOP_PX = 10;
const SCROLL_COOLDOWN_MS = 120;
const BACK_NAV_POST_PAINT_MS = 150;

let guardInstalled = false;
let touchStartX = 0;
let touchStartY = 0;
let touchMoved = false;
let lastDragOrScrollAt = 0;
let suppressScrollUntil = 0;
let pendingResetRaf: number | null = null;
let pendingResetTimer: number | null = null;

function markProgrammaticScroll(): void {
  suppressScrollUntil = Date.now() + 120;
}

/**
 * Cancels any queued rAF or post-paint scroll reset so manual user scrolling
 * is never overridden.
 */
export function cancelScheduledScrollReset(): void {
  if (typeof window === 'undefined') return;
  if (pendingResetRaf !== null) {
    window.cancelAnimationFrame(pendingResetRaf);
    pendingResetRaf = null;
  }
  if (pendingResetTimer !== null) {
    window.clearTimeout(pendingResetTimer);
    pendingResetTimer = null;
  }
}

/**
 * Resets scroll position to (0, 0) across window, root elements, and primary
 * scroll containers without triggering the user-scroll click lockout.
 */
export function resetScrollToTop(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  markProgrammaticScroll();

  try {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  } catch {
    window.scrollTo(0, 0);
  }

  document.documentElement.scrollTop = 0;
  document.documentElement.scrollLeft = 0;
  if (document.body) {
    document.body.scrollTop = 0;
    document.body.scrollLeft = 0;
  }

  const containers = document.querySelectorAll<HTMLElement>(
    '[data-scroll-container], main'
  );
  containers.forEach((el) => {
    if (el.scrollTop !== 0) el.scrollTop = 0;
    if (el.scrollLeft !== 0) el.scrollLeft = 0;
  });
}

/**
 * Runs resetScrollToTop() immediately, on the next animation frame, and
 * optionally once after a short post-paint tick (e.g. 150ms on back navigation)
 * so Android WebView / bfcache cannot restore a stale scroll offset.
 * Returns a cleanup function that cancels any pending resets.
 */
export function scheduleScrollResetToTop(postPaintMs?: number): () => void {
  if (typeof window === 'undefined') return () => {};
  cancelScheduledScrollReset();
  resetScrollToTop();

  pendingResetRaf = window.requestAnimationFrame(() => {
    pendingResetRaf = null;
    resetScrollToTop();
  });

  if (typeof postPaintMs === 'number' && postPaintMs > 0) {
    pendingResetTimer = window.setTimeout(() => {
      pendingResetTimer = null;
      resetScrollToTop();
    }, postPaintMs);
  }

  return cancelScheduledScrollReset;
}

/**
 * Global capture-phase touch-slop guard and back-navigation scroll reset hooks:
 * - Blocks accidental clicks/navigations after >10px drags or within ~120ms of scrolling.
 * - Handles popstate & pageshow (including event.persisted bfcache restores)
 *   so Android WebView back navigation always resets scroll to (0, 0).
 * - Cancels queued scroll resets immediately if the user manually touches/scrolls.
 */
export function installTouchClickGuard(): void {
  if (guardInstalled || typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }
  guardInstalled = true;

  window.addEventListener(
    'popstate',
    () => {
      scheduleScrollResetToTop(BACK_NAV_POST_PAINT_MS);
    },
    { passive: true }
  );

  window.addEventListener(
    'pageshow',
    () => {
      scheduleScrollResetToTop(BACK_NAV_POST_PAINT_MS);
    },
    { passive: true }
  );

  window.addEventListener(
    'wheel',
    () => {
      cancelScheduledScrollReset();
    },
    { capture: true, passive: true }
  );

  window.addEventListener(
    'touchstart',
    (e: TouchEvent) => {
      cancelScheduledScrollReset();
      const t = e.touches[0];
      if (!t) return;
      touchStartX = t.clientX;
      touchStartY = t.clientY;
      touchMoved = false;
    },
    { capture: true, passive: true }
  );

  window.addEventListener(
    'touchmove',
    (e: TouchEvent) => {
      const t = e.touches[0];
      if (!t) return;
      const dx = Math.abs(t.clientX - touchStartX);
      const dy = Math.abs(t.clientY - touchStartY);
      if (dx > TOUCH_SLOP_PX || dy > TOUCH_SLOP_PX) {
        touchMoved = true;
        lastDragOrScrollAt = Date.now();
        cancelScheduledScrollReset();
      }
    },
    { capture: true, passive: true }
  );

  window.addEventListener(
    'touchend',
    () => {
      if (touchMoved) {
        lastDragOrScrollAt = Date.now();
      }
      touchMoved = false;
    },
    { capture: true, passive: true }
  );

  window.addEventListener(
    'scroll',
    () => {
      if (Date.now() > suppressScrollUntil) {
        lastDragOrScrollAt = Date.now();
        cancelScheduledScrollReset();
      }
    },
    { capture: true, passive: true }
  );

  document.addEventListener(
    'click',
    (e: MouseEvent) => {
      if (touchMoved || Date.now() - lastDragOrScrollAt < SCROLL_COOLDOWN_MS) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    { capture: true }
  );
}
