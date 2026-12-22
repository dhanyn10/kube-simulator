import { useEffect, useRef, useState } from 'react';

/**
 * Tracks a scroll container's rendered width so the chart SVG viewBox can match
 * its CSS pixels and avoid non-uniform horizontal/vertical scaling.
 */
export function useChartContainerWidth(fallbackWidth: number) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(fallbackWidth);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;

    const measure = () => {
      const measured = element.clientWidth;
      if (measured > 0) setWidth(measured);
    };

    measure();
    if (typeof ResizeObserver === 'undefined') {
      globalThis.addEventListener('resize', measure);
      return () => globalThis.removeEventListener('resize', measure);
    }

    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return { containerRef, width };
}
