let lockCount = 0;
let savedHtmlOverflow = "";
let savedHtmlOverscroll = "";
let savedBodyOverflow = "";
let savedBodyOverscroll = "";
let savedBodyPaddingRight = "";

type ScrollLockListener = (locked: boolean) => void;
const listeners = new Set<ScrollLockListener>();

let touchStartY = 0;
let touchStartX = 0;
let guardsAttached = false;

const MODAL_SELECTOR = '[aria-modal="true"]:not([data-modal-closing="true"])';

function notifyListeners(locked: boolean) {
  listeners.forEach((listener) => {
    try {
      listener(locked);
    } catch {
      // Ignore individual subscriber errors so lock state always stays consistent
    }
  });
}

function isScrollableAxis(overflowValue: string): boolean {
  return overflowValue === "auto" || overflowValue === "scroll" || overflowValue === "overlay";
}

/**
 * Finds the nearest scrollable element inside an active modal container (if any)
 * starting from the event target. Returns null if the target is outside a modal
 * or inside non-scrollable modal chrome (backdrop, pinned header, pinned footer).
 */
function findScrollableAncestorInModal(
  target: EventTarget | null,
  deltaY: number,
  deltaX: number
): HTMLElement | null {
  if (!(target instanceof Element)) return null;

  const modalRoot = target.closest(MODAL_SELECTOR);
  if (!modalRoot) return null;

  let current: Element | null = target;
  while (current && current !== modalRoot.parentElement) {
    if (current instanceof HTMLElement) {
      const style = window.getComputedStyle(current);
      const canScrollY =
        isScrollableAxis(style.overflowY) && current.scrollHeight > current.clientHeight + 1;
      const canScrollX =
        isScrollableAxis(style.overflowX) && current.scrollWidth > current.clientWidth + 1;

      if (canScrollY && Math.abs(deltaY) >= Math.abs(deltaX)) {
        const atTop = current.scrollTop <= 0;
        const atBottom =
          Math.ceil(current.scrollTop + current.clientHeight) >= current.scrollHeight;
        if ((deltaY < 0 && !atTop) || (deltaY > 0 && !atBottom)) {
          return current;
        }
        // Keep walking up in case a parent container inside the modal can still scroll
      } else if (canScrollX && Math.abs(deltaX) > Math.abs(deltaY)) {
        const atLeft = current.scrollLeft <= 0;
        const atRight =
          Math.ceil(current.scrollLeft + current.clientWidth) >= current.scrollWidth;
        if ((deltaX < 0 && !atLeft) || (deltaX > 0 && !atRight)) {
          return current;
        }
      }
    }
    if (current === modalRoot) break;
    current = current.parentElement;
  }

  return null;
}

function handleLockedWheel(e: WheelEvent) {
  if (lockCount <= 0) return;
  // Allow pinch-to-zoom (Ctrl + wheel on trackpads/mice)
  if (e.ctrlKey) return;

  const scrollable = findScrollableAncestorInModal(e.target, e.deltaY, e.deltaX);
  if (!scrollable) {
    e.preventDefault();
  }
}

function handleLockedTouchStart(e: TouchEvent) {
  if (lockCount <= 0 || e.touches.length !== 1) return;
  touchStartY = e.touches[0].clientY;
  touchStartX = e.touches[0].clientX;
}

function handleLockedTouchMove(e: TouchEvent) {
  if (lockCount <= 0) return;
  // Allow multi-touch gestures (e.g., pinch-zoom in scan lightbox)
  if (e.touches.length > 1) return;

  // Allow native range sliders inside modals
  if (e.target instanceof HTMLInputElement && e.target.type === "range") {
    return;
  }

  const touch = e.touches[0];
  if (!touch) return;

  // Scrolling finger UP moves content DOWN (positive deltaY), matching WheelEvent sign
  const deltaY = touchStartY - touch.clientY;
  const deltaX = touchStartX - touch.clientX;
  touchStartY = touch.clientY;
  touchStartX = touch.clientX;

  const scrollable = findScrollableAncestorInModal(e.target, deltaY, deltaX);
  if (!scrollable && e.cancelable) {
    e.preventDefault();
  }
}

function attachInputGuards() {
  if (guardsAttached || typeof window === "undefined") return;
  guardsAttached = true;
  window.addEventListener("wheel", handleLockedWheel, { capture: true, passive: false });
  window.addEventListener("touchstart", handleLockedTouchStart, { capture: true, passive: true });
  window.addEventListener("touchmove", handleLockedTouchMove, { capture: true, passive: false });
}

function detachInputGuards() {
  if (!guardsAttached || typeof window === "undefined") return;
  guardsAttached = false;
  window.removeEventListener("wheel", handleLockedWheel, { capture: true });
  window.removeEventListener("touchstart", handleLockedTouchStart, { capture: true });
  window.removeEventListener("touchmove", handleLockedTouchMove, { capture: true });
}

export function isScrollLocked(): boolean {
  return lockCount > 0;
}

/**
 * Subscribe to global scroll-lock state transitions (used by SmoothScrolling/Lenis).
 */
export function subscribeScrollLock(listener: ScrollLockListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Acquires a reference-counted scroll lock across `<html>`, `<body>`, Lenis smooth scroll,
 * and wheel/touch scroll-chaining outside open modals, while compensating for any classic
 * vertical scrollbar width so the page never jumps horizontally (including stacked modals).
 */
export function acquireScrollLock(): () => void {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return () => {};
  }

  if (lockCount === 0) {
    const html = document.documentElement;
    const body = document.body;

    savedHtmlOverflow = html.style.overflow;
    savedHtmlOverscroll = html.style.overscrollBehavior;
    savedBodyOverflow = body.style.overflow;
    savedBodyOverscroll = body.style.overscrollBehavior;
    savedBodyPaddingRight = body.style.paddingRight;

    const scrollbarWidth = window.innerWidth - html.clientWidth;
    if (scrollbarWidth > 0) {
      const currentPaddingRight = parseFloat(window.getComputedStyle(body).paddingRight) || 0;
      body.style.paddingRight = `${currentPaddingRight + scrollbarWidth}px`;
    }

    html.style.overflow = "hidden";
    html.style.overscrollBehavior = "none";
    body.style.overflow = "hidden";
    body.style.overscrollBehavior = "none";
    html.setAttribute("data-scroll-locked", "true");

    attachInputGuards();
  }

  lockCount += 1;
  if (lockCount === 1) {
    notifyListeners(true);
  }

  let released = false;

  return () => {
    if (released) return;
    released = true;
    lockCount = Math.max(0, lockCount - 1);
    if (lockCount === 0 && typeof document !== "undefined") {
      const html = document.documentElement;
      const body = document.body;

      html.style.overflow = savedHtmlOverflow;
      html.style.overscrollBehavior = savedHtmlOverscroll;
      body.style.overflow = savedBodyOverflow;
      body.style.overscrollBehavior = savedBodyOverscroll;
      body.style.paddingRight = savedBodyPaddingRight;
      html.removeAttribute("data-scroll-locked");

      detachInputGuards();
      notifyListeners(false);
    }
  };
}
