import { type RefObject, useEffect, useLayoutEffect } from 'react';

/** Keyboard insets smaller than this are browser chrome / toolbar movement. */
const KEYBOARD_INSET_THRESHOLD = 120;
/** Extra breathing room kept between a focused field and the scroller edge. */
const REVEAL_MARGIN = 8;
/** Give the keyboard open/close animation (and our height transition) time to settle. */
const REVEAL_SETTLE_MS = 240;

export interface VisualViewportFrame {
  height: number;
  width: number;
  top: number;
  left: number;
  keyboardOpen: boolean;
}

export function readVisualViewportFrame(): VisualViewportFrame {
  const viewport = typeof window === 'undefined' ? null : window.visualViewport;
  if (viewport) {
    const height = viewport.height;
    const width = viewport.width;
    return {
      height,
      width,
      top: viewport.offsetTop,
      left: viewport.offsetLeft,
      keyboardOpen: Math.max(0, window.innerHeight - height) > KEYBOARD_INSET_THRESHOLD,
    };
  }
  if (typeof window === 'undefined') {
    return { height: 0, width: 0, top: 0, left: 0, keyboardOpen: false };
  }
  return {
    height: window.innerHeight,
    width: window.innerWidth,
    top: 0,
    left: 0,
    keyboardOpen: false,
  };
}

function sameFrame(a: VisualViewportFrame, b: VisualViewportFrame) {
  return (
    a.height === b.height &&
    a.width === b.width &&
    a.top === b.top &&
    a.left === b.left &&
    a.keyboardOpen === b.keyboardOpen
  );
}

function applyVisualViewportFrame(element: HTMLElement, frame: VisualViewportFrame) {
  element.style.height = `${frame.height}px`;
  element.style.width = `${frame.width}px`;
  element.style.top = `${frame.top}px`;
  element.style.left = `${frame.left}px`;
  element.dataset.keyboardOpen = frame.keyboardOpen ? 'true' : 'false';
}

/**
 * Keeps a fixed panel aligned with the *visible* viewport while the mobile keyboard
 * opens, closes or pans it. Updating top and height together avoids the classic
 * double shift of combining browser viewport resizing with an extra translation.
 * CSS owns the easing so `prefers-reduced-motion` can disable it.
 */
export function useVisualViewportFrame(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || typeof window === 'undefined') return;

    let lastFrame: VisualViewportFrame | null = null;
    const update = () => {
      const frame = readVisualViewportFrame();
      if (lastFrame && sameFrame(lastFrame, frame)) return;
      lastFrame = frame;
      applyVisualViewportFrame(element, frame);
    };

    update();
    const viewport = window.visualViewport;
    viewport?.addEventListener('resize', update);
    viewport?.addEventListener('scroll', update);
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);

    return () => {
      viewport?.removeEventListener('resize', update);
      viewport?.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, [ref]);
}

function isEditableField(target: EventTarget | null): target is HTMLElement {
  if (!(target instanceof HTMLElement)) return false;
  if (target.tagName === 'TEXTAREA') return !target.hasAttribute('disabled');
  if (target.tagName !== 'INPUT') return false;
  const type = (target as HTMLInputElement).type;
  return (
    !target.hasAttribute('disabled') &&
    !target.hasAttribute('readonly') &&
    !['button', 'checkbox', 'file', 'hidden', 'radio', 'reset', 'submit'].includes(type)
  );
}

/**
 * Re-centres the scroll position just enough to keep the focused text field
 * inside its scroll container. Only the scroller moves; the viewport panel itself
 * is never shifted a second time.
 */
export function revealFocusedField(scroller: HTMLElement): boolean {
  const active = document.activeElement;
  if (!isEditableField(active) || !scroller.contains(active)) return false;

  const scrollerRect = scroller.getBoundingClientRect();
  const fieldRect = active.getBoundingClientRect();
  if (scrollerRect.height <= 0 || fieldRect.height <= 0) return false;

  const topLimit = scrollerRect.top + REVEAL_MARGIN;
  const bottomLimit = scrollerRect.bottom - REVEAL_MARGIN;
  let delta = 0;
  if (fieldRect.top < topLimit) delta = fieldRect.top - topLimit;
  else if (fieldRect.bottom > bottomLimit) delta = fieldRect.bottom - bottomLimit;

  if (delta === 0) return false;
  scroller.scrollTop += delta;
  return true;
}

/**
 * Keeps the focused field visible when the keyboard opens/closes, the visual
 * viewport pans, or the field receives focus. The delayed pass runs after the
 * panel height transition has settled.
 */
export function useRevealFocusedField(scrollerRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || typeof window === 'undefined') return;

    let raf = 0;
    let settleTimer = 0;
    const run = () => {
      raf = 0;
      revealFocusedField(scroller);
    };
    const scheduleFrame = () => {
      if (typeof requestAnimationFrame === 'function') {
        if (raf) cancelAnimationFrame(raf);
        raf = requestAnimationFrame(run);
      } else {
        run();
      }
    };
    const scheduleReveal = () => {
      scheduleFrame();
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(scheduleFrame, REVEAL_SETTLE_MS);
    };

    const onFocusIn = (event: FocusEvent) => {
      const target = event.target;
      if (!isEditableField(target) || !scroller.contains(target)) return;
      scheduleReveal();
    };

    scroller.addEventListener('focusin', onFocusIn);
    const viewport = window.visualViewport;
    viewport?.addEventListener('resize', scheduleReveal);
    viewport?.addEventListener('scroll', scheduleReveal);
    window.addEventListener('resize', scheduleReveal);

    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.clearTimeout(settleTimer);
      scroller.removeEventListener('focusin', onFocusIn);
      viewport?.removeEventListener('resize', scheduleReveal);
      viewport?.removeEventListener('scroll', scheduleReveal);
      window.removeEventListener('resize', scheduleReveal);
    };
  }, [scrollerRef]);
}
