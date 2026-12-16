import { Icon } from '@carrylet/ui';
import { type PointerEvent, type ReactNode, useEffect, useRef } from 'react';
import type { ToolName } from '../routes.ts';
import { TOOL_ROUTES } from '../routes.ts';
import { ITEMS } from '../toolList.ts';
import { onScrollFrame, progressThrough, REDUCED, useMedia, WIDE } from './media.ts';
import { Shot } from './Shot.tsx';
import { landing as words } from './strings.ts';

const LOG = [70, 88, 64, 92, 76, 58, 84, 69, 90, 60, 80, 73];
const CELLS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l'];

/** A miniature of each tool doing its job. */
const DEMOS: Record<ToolName, ReactNode> = {
  'clean-copy': (
    <div className="d-clean">
      <s>## </s>Ship it today
      <br />
      <s>**</s>Run<s>**</s> the build
      <br />
      <s>- </s>set the env file
      <br />
      <s>```</s>
    </div>
  ),
  'safe-paste': (
    <div className="d-safe">
      API_KEY=<b>sk-9f2kQx7LmP</b>
      <br />
      owner: <b>lakshay@x.dev</b>
      <br />
      region: ap-south-1
    </div>
  ),
  'what-changed': (
    <div className="d-diff">
      <div>function save(u) {'{'}</div>
      <div className="del">- validate(u)</div>
      <div className="add">{'+ // rest unchanged'}</div>
      <div> return db.put(u)</div>
      <div>{'}'}</div>
    </div>
  ),
  'fix-json': (
    <div className="d-json">
      {'{'}
      <br />
      <span>"</span>name<span>"</span>: <span>"</span>carry<span>"</span>
      <span>,</span>
      <br />
      <span>"</span>ok<span>"</span>: true
      <br />
      {'}'}
    </div>
  ),
  'log-trim': (
    <div className="d-log">
      {LOG.map((width, i) => (
        <i
          key={width}
          style={{ width: `${width}%` }}
          className={i === 4 ? 'err' : i === 5 || i === 11 ? 'keep' : ''}
        />
      ))}
    </div>
  ),
  'table-mover': (
    <div className="d-table">
      {CELLS.map((cell) => (
        <i key={cell} />
      ))}
    </div>
  ),
  'chat-card': (
    <div className="d-card">
      <i style={{ width: '60%' }} />
      <i />
      <i />
      <i style={{ width: '76%' }} />
      <i style={{ width: '40%' }} />
    </div>
  ),
  'screenshot-shelf': (
    <div className="d-shelf">
      <span>
        <Shot kind={0} />
      </span>
      <span>
        <Shot kind={1} />
      </span>
      <span>
        <Shot kind={2} />
      </span>
    </div>
  ),
  'file-tools': (
    <div className="d-files">
      <span>.md</span>
      <Icon name="convert" />
      <span>PDF</span>
    </div>
  ),
};

function tilt(event: PointerEvent<HTMLAnchorElement>) {
  if (event.pointerType !== 'mouse') return;
  const card = event.currentTarget;
  const box = card.getBoundingClientRect();
  const x = (event.clientX - box.left) / box.width - 0.5;
  const y = (event.clientY - box.top) / box.height - 0.5;
  card.style.transform = `perspective(900px) rotateX(${-y * 7}deg) rotateY(${x * 9}deg) translateY(-6px)`;
}

/** The nine tools. On wide screens scrolling down moves them sideways. */
export function Rail() {
  const section = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const reduced = useMedia(REDUCED);
  const wide = useMedia(WIDE);
  const moving = wide && !reduced;

  useEffect(() => {
    const root = section.current;
    const row = track.current;
    if (!root || !row || !moving) return;
    const stop = onScrollFrame(() => {
      const travel = Math.max(0, row.scrollWidth - innerWidth);
      row.style.translate = `${-progressThrough(root) * travel}px 0`;
      const pinned = root.getBoundingClientRect().top <= 0;
      for (const card of row.children) {
        const box = card.getBoundingClientRect();
        const middle = Math.abs(box.left + box.width / 2 - innerWidth / 2);
        card.classList.toggle('play', pinned && middle < box.width * 0.55);
      }
    });
    return () => {
      stop();
      row.style.translate = '';
    };
  }, [moving]);

  // Without the pinned scroll, a card plays when most of it can be seen.
  useEffect(() => {
    const row = track.current;
    if (!row || moving || reduced) return;
    const watch = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          entry.target.classList.toggle('play', entry.intersectionRatio > 0.75);
      },
      { threshold: [0.2, 0.75, 1] },
    );
    for (const card of row.children) watch.observe(card);
    return () => watch.disconnect();
  }, [moving, reduced]);

  /** A card reached by keyboard is scrolled into the middle. */
  const bring = (card: HTMLElement) => {
    const root = section.current;
    const row = track.current;
    if (!root || !row || !moving || !card.matches(':focus-visible')) return;
    const travel = Math.max(1, row.scrollWidth - innerWidth);
    const wanted = card.offsetLeft + card.offsetWidth / 2 - innerWidth / 2;
    const at = Math.min(1, Math.max(0, wanted / travel));
    const top = root.getBoundingClientRect().top + scrollY;
    scrollTo({ top: top + at * (root.offsetHeight - innerHeight) });
  };

  return (
    <section className="rail" id="tools" ref={section} aria-label={words.railName}>
      <div className="rail-pin">
        <div className="sec-head">
          <h2>{words.railTitle}</h2>
          <p>{words.railLine}</p>
        </div>
        <div className="rail-scroll">
          <div className="track" ref={track}>
            {ITEMS.map((item) => (
              <a
                key={item.id}
                className="tcard glass"
                href={item.href}
                onPointerMove={reduced ? undefined : tilt}
                onPointerEnter={(event) => event.currentTarget.classList.add('play')}
                onPointerLeave={(event) => {
                  event.currentTarget.classList.remove('play');
                  event.currentTarget.style.transform = '';
                }}
                onFocus={(event) => bring(event.currentTarget)}
              >
                <span className="demo" aria-hidden="true">
                  {DEMOS[item.id]}
                </span>
                <span className="tmeta">
                  <i>
                    <Icon name={item.icon} />
                  </i>
                  <span>
                    <b>{item.name}</b>
                    <small>{TOOL_ROUTES[item.id].description}</small>
                  </span>
                </span>
              </a>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
