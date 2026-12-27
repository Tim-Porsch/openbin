import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Events } from '@/lib/eventBus';
import type { Bin } from '@/types';

interface Page {
  key: string;
  bins: Bin[];
  totalCount: number;
  savedAt: number;
}

interface GalleryMemory {
  page?: Page;
  returnTo?: { path: string; top: number };
  photo?: { id: string; rect: DOMRect; time: number; direction: 'in' | 'out' };
}

const Memory = createContext<GalleryMemory | null>(null);

/** One page, in memory only, scoped to the current account and location. */
export function GalleryProvider({ children, scope }: { children: React.ReactNode; scope: string }) {
  const memory = useMemo<GalleryMemory & { scope: string }>(() => ({ scope }), [scope]);
  const { pathname } = useLocation();
  useEffect(() => {
    const invalidate = () => { memory.page = undefined; };
    const events = [Events.BINS, Events.PHOTOS, Events.PINS, Events.LOCATIONS];
    for (const event of events) window.addEventListener(event, invalidate);
    return () => { for (const event of events) window.removeEventListener(event, invalidate); };
  }, [memory]);
  useLayoutEffect(() => {
    if (pathname.startsWith('/bin/') && memory.returnTo) window.scrollTo(0, 0);
    if (!pathname.startsWith('/bin/')) memory.returnTo = undefined;
  }, [memory, pathname]);
  return <Memory.Provider value={memory}>{children}</Memory.Provider>;
}

export function useRememberGallery() {
  const memory = useContext(Memory);
  return (path: string, binId: string) => {
    if (!memory || !window.matchMedia('(max-width: 1023px)').matches) return;
    memory.returnTo = { path, top: window.scrollY };
    const img = document.getElementById(`gallery-photo-${binId}`);
    if (img?.dataset.photo) {
      memory.photo = { id: img.dataset.photo, rect: img.getBoundingClientRect(), time: performance.now(), direction: 'in' };
    }
  };
}

export function useGalleryReturn(key: string, bins: Bin[], totalCount: number, loading: boolean, error: string | null) {
  const memory = useContext(Memory);
  const { pathname, search } = useLocation();
  const [target] = useState(() => memory?.returnTo?.path === pathname + search ? memory.returnTo : undefined);
  const restored = useRef(false);
  const cached = target && loading && memory?.page?.key === key && Date.now() - memory.page.savedAt < 30000
    ? memory.page : undefined;
  useLayoutEffect(() => {
    if (memory && !loading && !error) memory.page = { key, bins, totalCount, savedAt: Date.now() };
    if (!target || restored.current || (loading && !cached)) return;
    restored.current = true;
    window.scrollTo(0, target.top);
  }, [memory, target, key, bins, totalCount, loading, error, cached]);
  return { bins: cached?.bins ?? bins, totalCount: cached?.totalCount ?? totalCount, returning: !!target };
}

/** Animate only the matching photo, never an old frame from a different bin. */
export function useGalleryPhoto(id: string | undefined, detail: boolean) {
  const memory = useContext(Memory);
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!memory || !id || !el?.animate || !window.matchMedia('(max-width: 1023px) and (prefers-reduced-motion: no-preference)').matches) return;
    const source = memory.photo;
    let frame = 0;
    if (source?.id === id && source.direction === (detail ? 'in' : 'out') && performance.now() - source.time < 900) {
      frame = requestAnimationFrame(() => {
        const from = source.rect;
        const to = el.getBoundingClientRect();
        if (!to.width || !from.width || to.bottom < 0 || to.top > window.innerHeight) return;
        const dx = from.x - to.x + (from.width - to.width) / 2;
        const dy = from.y - to.y + (from.height - to.height) / 2;
        el.animate([
          { transform: `translate(${dx}px, ${dy}px) scale(${from.width / to.width}, ${from.height / to.height})` },
          { transform: 'none' },
        ], { duration: 230, easing: 'cubic-bezier(.2,.8,.2,1)' });
        memory.photo = undefined;
      });
    }
    return () => {
      cancelAnimationFrame(frame);
      if (detail) memory.photo = { id, rect: el.getBoundingClientRect(), time: performance.now(), direction: 'out' };
    };
  }, [memory, id, detail]);
  return ref;
}
