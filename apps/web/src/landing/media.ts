import { useEffect, useState } from 'react';

export const REDUCED = '(prefers-reduced-motion: reduce)';
export const WIDE = '(min-width: 901px)';

/** Whether the screen matches, kept up to date. False while the page is being built. */
export function useMedia(query: string): boolean {
  const [matches, setMatches] = useState(
    () => typeof matchMedia === 'function' && matchMedia(query).matches,
  );
  useEffect(() => {
    const list = matchMedia(query);
    const update = () => setMatches(list.matches);
    update();
    list.addEventListener('change', update);
    return () => list.removeEventListener('change', update);
  }, [query]);
  return matches;
}

/** Calls back at most once a frame while the page scrolls or is resized. */
export function onScrollFrame(run: () => void): () => void {
  let frame = 0;
  const ask = () => {
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      run();
    });
  };
  addEventListener('scroll', ask, { passive: true });
  addEventListener('resize', ask);
  run();
  return () => {
    removeEventListener('scroll', ask);
    removeEventListener('resize', ask);
    cancelAnimationFrame(frame);
  };
}

export const clamp = (value: number, low = 0, high = 1) =>
  Math.min(high, Math.max(low, value));

/** How far through a section that holds still while it is scrolled, from 0 to 1. */
export function progressThrough(section: Element): number {
  const box = section.getBoundingClientRect();
  return clamp(-box.top / Math.max(1, box.height - innerHeight));
}
