import { domAnimation, LazyMotion, m } from 'motion/react';
import { useEffect, useState } from 'react';
import { read, session, write } from '../storage.ts';
import { landing as words } from './strings.ts';

const SEEN = 'carrylet.boot';
const LEAVE_AT = 2100;
const LEAVE_FOR = 0.6;
/** How long the loader is on screen, in milliseconds. */
export const LOADER_TIME = LEAVE_AT + LEAVE_FOR * 1000;
const MESS = [...words.mess].map((letter, at) => ({
  letter,
  at,
  key: `${at}-${letter}`,
}));
const NAME = [...'Carrylet'].map((letter, at) => ({
  letter,
  at,
  key: `${at}-${letter}`,
}));

/** Once a session, and never for someone who asked for less motion. */
export function wantsLoader(): boolean {
  return (
    typeof matchMedia === 'function' &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches &&
    read(session, SEEN) !== true
  );
}

/** A messy line falls into the notch, gulps, and comes out as the name. */
export function Loader({ onGone }: { onGone: () => void }) {
  const [showing, setShowing] = useState(wantsLoader);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    // The early cover in the page's head has done its job.
    document.documentElement.classList.remove('boot-cover');
    if (!showing) return;
    write(session, SEEN, true);
    const timer = setTimeout(() => setLeaving(true), LEAVE_AT);
    return () => clearTimeout(timer);
  }, [showing]);

  const gone = () => {
    setShowing(false);
    onGone();
  };

  if (!showing) return null;
  return (
    <LazyMotion features={domAnimation} strict>
      <m.div
        className="boot"
        role="status"
        aria-label={words.loading}
        initial={{ clipPath: 'inset(0% 0% 0% 0% round 0px)' }}
        animate={{
          clipPath: leaving
            ? 'inset(0% 50% 100% 50% round 60px)'
            : 'inset(0% 0% 0% 0% round 0px)',
        }}
        transition={{ duration: LEAVE_FOR, ease: [0.76, 0, 0.24, 1] }}
        onAnimationComplete={() => leaving && gone()}
      >
        <div className="boot-mess" aria-hidden="true">
          {MESS.map(({ letter, at, key }) => {
            // Each letter's way to the notch, worked out from its place in the line.
            const fromMiddle = at - MESS.length / 2;
            return (
              <m.span
                key={key}
                className={/[#*`·]/.test(letter) ? 'junk' : undefined}
                initial={{ opacity: 0, y: 16 }}
                animate={{
                  opacity: [0, 1, 1, 0],
                  x: ['0em', '0em', '0em', `${-fromMiddle * 0.6}em`],
                  y: ['16px', '0px', '0px', '-52vh'],
                  scale: [1, 1, 1, 0.1],
                }}
                transition={{
                  duration: 1.15,
                  times: [0, 0.2, 0.54, 1],
                  delay: at * 0.008,
                }}
              >
                {letter}
              </m.span>
            );
          })}
        </div>
        <m.div
          className="boot-notch"
          aria-hidden="true"
          animate={{ scaleX: [1, 1.5, 0.88, 1.07, 1], scaleY: [1, 1.53, 0.88, 1.06, 1] }}
          transition={{ duration: 0.6, delay: 1.1 }}
        />
        <div className="boot-word" aria-hidden="true">
          {NAME.map(({ letter, at, key }) => (
            <m.span
              key={key}
              initial={{ opacity: 0, y: -190, scale: 0.25 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{
                type: 'spring',
                stiffness: 260,
                damping: 19,
                delay: 1.3 + at * 0.045,
              }}
            >
              {letter}
            </m.span>
          ))}
        </div>
        <m.p
          className="boot-line"
          aria-hidden="true"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1.75, duration: 0.5 }}
        >
          {words.steps.map((step) => step.name).join(' ')}
        </m.p>
        <button type="button" className="boot-skip" onClick={gone}>
          {words.skip}
        </button>
      </m.div>
    </LazyMotion>
  );
}
