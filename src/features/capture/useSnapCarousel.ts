import { useCallback, useLayoutEffect, useRef, useState } from 'react';

interface UseSnapCarouselOptions {
  slideCount: number;
  initialIndex?: number;
}

function clampIndex(index: number, count: number): number {
  if (count <= 0) return 0;
  return Math.max(0, Math.min(count - 1, index));
}

/**
 * Native horizontal scroll-snap carousel state. Slides must be full-width
 * (`w-full shrink-0`) so scrollLeft / clientWidth maps directly to an index.
 */
export function useSnapCarousel({ slideCount, initialIndex = 0 }: UseSnapCarouselOptions) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(() => clampIndex(initialIndex, slideCount));
  const activeIndexRef = useRef(activeIndex);
  activeIndexRef.current = activeIndex;
  const slideCountRef = useRef(slideCount);
  slideCountRef.current = slideCount;

  const scrollToIndex = useCallback((index: number, behavior: ScrollBehavior = 'auto') => {
    const count = slideCountRef.current;
    const clamped = clampIndex(index, count);
    setActiveIndex(clamped);
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const left = clamped * scroller.clientWidth;
    if (behavior === 'smooth' && typeof scroller.scrollTo === 'function') {
      scroller.scrollTo({ left, behavior });
    } else {
      scroller.scrollLeft = left;
    }
  }, []);

  const handleScroll = useCallback(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const width = scroller.clientWidth;
    const count = slideCountRef.current;
    if (width <= 0 || count <= 0) return;
    const next = clampIndex(Math.round(scroller.scrollLeft / width), count);
    setActiveIndex((current) => (current === next ? current : next));
  }, []);

  useLayoutEffect(() => {
    scrollToIndex(activeIndexRef.current, 'auto');
  }, [scrollToIndex]);

  return { scrollerRef, activeIndex, setActiveIndex, scrollToIndex, handleScroll };
}
