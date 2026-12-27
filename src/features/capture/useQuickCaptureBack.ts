import { createContext, useCallback, useContext, useEffect, useRef } from 'react';
import type { NavigateFunction } from 'react-router-dom';

const GUARD_KEY = '__openbinQuickCaptureGuard';
let nextGuardToken = 0;

export type RegisterCaptureBackLayer = (onBack: () => void) => () => void;

/** Lets nested layers (area picker, create-area dialog) join the QuickCapture back stack. */
export const CaptureBackContext = createContext<RegisterCaptureBackLayer | null>(null);

/** Register a topmost-layer back handler while `active` is true. */
export function useCaptureBackLayer(active: boolean, onBack: () => void): void {
  const register = useContext(CaptureBackContext);
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    if (!active || !register) return;
    return register(() => onBackRef.current());
  }, [active, register]);
}

interface BackLayer {
  id: symbol;
  onBack: () => void;
}

interface UseQuickCaptureBackOptions {
  dirty: boolean;
  confirmDiscard: () => boolean;
  navigate: NavigateFunction;
}

type HistoryState = Record<string, unknown> | null;

function readHistoryState(): HistoryState {
  const state = window.history.state;
  return state && typeof state === 'object' && !Array.isArray(state)
    ? (state as Record<string, unknown>)
    : null;
}

function isEditableElement(element: Element | null): element is HTMLElement {
  if (!(element instanceof HTMLElement)) return false;
  const tag = element.tagName;
  if (tag === 'TEXTAREA') {
    return !element.hasAttribute('disabled') && !element.hasAttribute('readonly');
  }
  if (tag === 'INPUT') {
    const type = (element as HTMLInputElement).type;
    return ![
      'button',
      'checkbox',
      'color',
      'file',
      'hidden',
      'radio',
      'range',
      'reset',
      'submit',
    ].includes(type);
  }
  return element.isContentEditable;
}

const KEYBOARD_MIN_INSET_PX = 120;

/**
 * Android closes the soft keyboard without a popstate and leaves focus on the
 * input. Only consume a back press for blur when the visual viewport shows a
 * keyboard actually open; otherwise focus alone must not block closing a layer.
 */
function hasOpenSoftKeyboard(): boolean {
  const viewport = window.visualViewport;
  if (!viewport) return true;
  return window.innerHeight - viewport.height > KEYBOARD_MIN_INSET_PX;
}

/**
 * Android/browser back handling for QuickCapture.
 *
 * One sentinel history entry is kept above the capture page whenever a layer is
 * open or unsaved photos/text exist. Back pops the sentinel and closes exactly
 * one topmost layer; if more guarding is needed the sentinel is pushed again.
 * Closing via UI or navigating away (`leaveBack` / `leaveReplace`) removes the
 * sentinel first so no stale capture entry or trap remains in history.
 */
export function useQuickCaptureBack({
  dirty,
  confirmDiscard,
  navigate,
}: UseQuickCaptureBackOptions) {
  const tokenRef = useRef<string | null>(null);
  if (!tokenRef.current) tokenRef.current = `quick-capture-${++nextGuardToken}`;
  const token = tokenRef.current;

  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const confirmRef = useRef(confirmDiscard);
  confirmRef.current = confirmDiscard;

  const layersRef = useRef<BackLayer[]>([]);
  const sentinelActiveRef = useRef(false);
  const ownPopPendingRef = useRef(false);
  const afterPopRef = useRef<Array<() => void>>([]);
  const exitingRef = useRef(false);
  const unmountedRef = useRef(false);

  const currentEntryIsSentinel = useCallback(() => {
    return readHistoryState()?.[GUARD_KEY] === token;
  }, [token]);

  const pushSentinel = useCallback(() => {
    if (exitingRef.current || unmountedRef.current || ownPopPendingRef.current) return;
    if (currentEntryIsSentinel()) {
      sentinelActiveRef.current = true;
      return;
    }
    const currentState = readHistoryState();
    window.history.pushState(
      { ...(currentState ?? {}), [GUARD_KEY]: token },
      '',
      window.location.href,
    );
    sentinelActiveRef.current = true;
  }, [currentEntryIsSentinel, token]);

  const removeSentinelThen = useCallback(
    (action?: () => void) => {
      if (ownPopPendingRef.current) {
        if (action) afterPopRef.current.push(action);
        return;
      }
      if (!currentEntryIsSentinel()) {
        sentinelActiveRef.current = false;
        action?.();
        return;
      }
      ownPopPendingRef.current = true;
      afterPopRef.current = action ? [action] : [];
      sentinelActiveRef.current = false;
      // Synchronous in happy-dom; asynchronous in real browsers. The popstate
      // handler continues with the queued action once the entry is gone.
      window.history.back();
    },
    [currentEntryIsSentinel],
  );

  const syncGuard = useCallback(() => {
    if (unmountedRef.current || exitingRef.current) return;
    const needed = layersRef.current.length > 0 || dirtyRef.current;
    if (needed) {
      if (ownPopPendingRef.current) return;
      if (currentEntryIsSentinel()) sentinelActiveRef.current = true;
      else pushSentinel();
      return;
    }
    if (ownPopPendingRef.current) return;
    if (currentEntryIsSentinel()) {
      removeSentinelThen();
    } else {
      sentinelActiveRef.current = false;
    }
  }, [currentEntryIsSentinel, pushSentinel, removeSentinelThen]);

  const leaveBack = useCallback(() => {
    if (exitingRef.current) return;
    exitingRef.current = true;
    const run = () => navigateRef.current(-1);
    if (currentEntryIsSentinel()) {
      removeSentinelThen(run);
    } else {
      sentinelActiveRef.current = false;
      run();
    }
  }, [currentEntryIsSentinel, removeSentinelThen]);

  const leaveReplace = useCallback(
    (to: string, options?: { state?: unknown }) => {
      if (exitingRef.current) return;
      exitingRef.current = true;
      const run = () => {
        navigateRef.current(to, {
          replace: true,
          ...(options && 'state' in options ? { state: options.state } : {}),
        });
      };
      if (currentEntryIsSentinel()) {
        removeSentinelThen(run);
      } else {
        sentinelActiveRef.current = false;
        run();
      }
    },
    [currentEntryIsSentinel, removeSentinelThen],
  );

  const registerLayer = useCallback<RegisterCaptureBackLayer>(
    (onBack) => {
      const entry: BackLayer = { id: Symbol('capture-back-layer'), onBack };
      layersRef.current.push(entry);
      syncGuard();
      return () => {
        const index = layersRef.current.findIndex((item) => item.id === entry.id);
        if (index === -1) return;
        layersRef.current.splice(index, 1);
        syncGuard();
      };
    },
    [syncGuard],
  );

  const handlePopState = useCallback((event: PopStateEvent) => {
    if (unmountedRef.current) return;
    if (ownPopPendingRef.current) {
      ownPopPendingRef.current = false;
      sentinelActiveRef.current = false;
      const actions = afterPopRef.current;
      afterPopRef.current = [];
      for (const action of actions) action();
      if (!exitingRef.current) syncGuard();
      return;
    }
    if (!sentinelActiveRef.current) return;
    const poppedState = event.state as Record<string, unknown> | null;
    if (
      poppedState &&
      typeof poppedState === 'object' &&
      poppedState[GUARD_KEY] === token
    ) {
      return;
    }
    sentinelActiveRef.current = false;

    // Android back while the native keyboard is visibly open should only
    // dismiss it; an already-closed keyboard (focus only) must not block.
    const activeElement = document.activeElement;
    if (isEditableElement(activeElement) && hasOpenSoftKeyboard()) {
      activeElement.blur();
      pushSentinel();
      return;
    }

    const topLayer = layersRef.current[layersRef.current.length - 1];
    if (topLayer) {
      topLayer.onBack();
      if (!exitingRef.current) {
        if (layersRef.current.length > 0 || dirtyRef.current) pushSentinel();
        else syncGuard();
      }
      return;
    }

    if (confirmRef.current()) {
      leaveBack();
    } else {
      // Cancelled: restore the guard and keep all data.
      pushSentinel();
    }
  }, [leaveBack, pushSentinel, syncGuard, token]);

  useEffect(() => {
    unmountedRef.current = false;
    window.addEventListener('popstate', handlePopState);
    return () => {
      unmountedRef.current = true;
      window.removeEventListener('popstate', handlePopState);
      const shouldRemoveSentinel =
        !ownPopPendingRef.current && currentEntryIsSentinel();
      sentinelActiveRef.current = false;
      if (shouldRemoveSentinel) {
        window.history.back();
      }
    };
  }, [currentEntryIsSentinel, handlePopState]);

  useEffect(() => {
    dirtyRef.current = dirty;
    syncGuard();
  }, [dirty, syncGuard]);

  return { registerLayer, leaveBack, leaveReplace };
}
