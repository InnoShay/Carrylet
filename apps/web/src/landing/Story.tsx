import { useEffect, useRef, useState } from 'react';
import {
  clamp,
  onScrollFrame,
  progressThrough,
  REDUCED,
  useMedia,
  WIDE,
} from './media.ts';
import { KEY, OUTCOME, PIECES, STAND_IN } from './story.ts';
import { landing as words } from './strings.ts';

const JUNK = PIECES.filter(
  (piece) => typeof piece === 'object' && 'junk' in piece,
).length;
const PLAY_FOR = 4200;

/** Pinned on wide screens, where scrolling cleans the message; it plays by itself elsewhere. */
export function Story() {
  const section = useRef<HTMLElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const reduced = useMedia(REDUCED);
  const wide = useMedia(WIDE);
  const [stage, setStage] = useState(0);
  const [masked, setMasked] = useState(false);

  useEffect(() => {
    const root = section.current;
    const paper = sheet.current;
    if (!root || !paper) return;
    const show = (progress: number) => {
      const fix = clamp((progress - 0.3) / 0.34);
      root.style.setProperty('--fix', String(fix));
      root.style.setProperty('--drop', String(clamp((progress - 0.7) / 0.2)));
      setStage(progress < 0.3 ? 0 : progress < 0.7 ? 1 : 2);
      setMasked(fix > 0.75);
    };
    if (reduced) {
      show(1);
      return;
    }
    if (wide) return onScrollFrame(() => show(progressThrough(root)));
    show(0);
    let frame = 0;
    const watch = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        watch.disconnect();
        const begun = performance.now();
        const step = (now: number) => {
          const progress = clamp((now - begun) / PLAY_FOR);
          show(progress);
          if (progress < 1) frame = requestAnimationFrame(step);
        };
        frame = requestAnimationFrame(step);
      },
      { threshold: 0.3 },
    );
    watch.observe(paper);
    return () => {
      watch.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [reduced, wide]);

  let junk = 0;
  return (
    <section className="story" id="how" ref={section} aria-label={words.how}>
      <div className="story-pin">
        <div className="story-steps">
          {words.steps.map((step, i) => (
            <div key={step.name} className={i === stage ? 'step on' : 'step'}>
              <h2>{step.name}</h2>
              <p>{step.line}</p>
            </div>
          ))}
        </div>
        <div className="story-stage">
          <div className="sheet glass" ref={sheet}>
            <div className="sheet-top">
              <b>{words.storyTitle}</b>
              <span>{words.steps[stage]?.stage}</span>
            </div>
            <div className="morph" style={{ ['--n' as string]: JUNK }}>
              {PIECES.map((piece, index) => {
                // The pieces never move, so their place is their name.
                const name = `piece-${index}`;
                if (typeof piece === 'string') return <span key={name}>{piece}</span>;
                if ('key' in piece)
                  return (
                    <span key={name} className={masked ? 'key done' : 'key'}>
                      {masked ? STAND_IN : KEY}
                    </span>
                  );
                const tail = piece.junk.startsWith('\n');
                return (
                  <span
                    key={name}
                    className={tail ? 'junk tail' : 'junk'}
                    style={{
                      ['--i' as string]: junk++,
                      ['--len' as string]: piece.junk.length,
                    }}
                  >
                    {piece.junk}
                  </span>
                );
              })}
            </div>
          </div>
          <div className="bubble" aria-hidden="true">
            {OUTCOME}
          </div>
        </div>
      </div>
    </section>
  );
}
