import { useEffect, useRef, useState } from 'react';

const WANTED =
  '(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)';

/** A dot with a trailing ring, for a mouse or trackpad only. */
export function Cursor({ dragLabel }: { dragLabel?: string }) {
  const dot = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const [wanted, setWanted] = useState(false);

  useEffect(() => {
    const query = matchMedia(WANTED);
    const update = () => setWanted(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (!wanted) return;
    let x = -100;
    let y = -100;
    let ringX = x;
    let ringY = y;
    let frame = 0;
    const follow = () => {
      ringX += (x - ringX) * 0.2;
      ringY += (y - ringY) * 0.2;
      if (ring.current)
        ring.current.style.transform = `translate(${ringX}px, ${ringY}px)`;
      // Stops once the ring has caught up, so an idle page does no work.
      frame =
        Math.abs(x - ringX) + Math.abs(y - ringY) > 0.3
          ? requestAnimationFrame(follow)
          : 0;
    };
    const move = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      document.documentElement.classList.add('has-cursor');
      x = event.clientX;
      y = event.clientY;
      if (dot.current) dot.current.style.transform = `translate(${x}px, ${y}px)`;
      const target = event.target as Element;
      const grab = !!target.closest('[data-cursor="grab"]');
      ring.current?.classList.toggle('on-grab', grab);
      ring.current?.classList.toggle(
        'on-link',
        !grab && !!target.closest('a, button, label, summary'),
      );
      frame ||= requestAnimationFrame(follow);
    };
    addEventListener('pointermove', move);
    return () => {
      removeEventListener('pointermove', move);
      cancelAnimationFrame(frame);
      document.documentElement.classList.remove('has-cursor');
    };
  }, [wanted]);

  if (!wanted) return null;
  return (
    <div aria-hidden="true">
      <div className="cur" ref={dot} style={{ transform: 'translate(-100px, -100px)' }} />
      <div
        className="cur-ring"
        ref={ring}
        style={{ transform: 'translate(-100px, -100px)' }}
      >
        {dragLabel && <span>{dragLabel}</span>}
      </div>
    </div>
  );
}
