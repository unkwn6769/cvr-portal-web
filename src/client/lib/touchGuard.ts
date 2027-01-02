const TOUCH_SLOP_PX = 10;
const SCROLL_COOLDOWN_MS = 120;

let guardInstalled = false;
let touchStartX = 0;
let touchStartY = 0;
let touchMoved = false;
let lastDragOrScrollAt = 0;
let suppressScrollUntil = 0;

function markProgrammaticScroll(): void {
  suppressScrollUntil = Date.now() + 120;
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
 * Global capture-phase touch-slop guard so vertical or horizontal touch drags
 * (>10px movement or within ~120ms of scrolling) never accidentally fire clicks
 * or route navigations on cards, rows, or links.
 */
export function installTouchClickGuard(): void {
  if (guardInstalled || typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }
  guardInstalled = true;

  window.addEventListener(
    'touchstart',
    (e: TouchEvent) => {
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
