import type { PointerEvent } from 'react';
import { reportAddress } from '../report.ts';
import { INFO_ROUTES, TOOL_ROUTES } from '../routes.ts';
import { strings } from '../strings.ts';
import { clamp, REDUCED, useMedia } from './media.ts';
import { landing as words } from './strings.ts';

const LETTERS = [...'Carrylet'].map((letter, at) => ({ letter, key: `${letter}-${at}` }));
const REACH = 300;

/** Letters near the pointer get lighter and rise. */
function lean(event: PointerEvent<HTMLDivElement>) {
  for (const span of event.currentTarget.querySelectorAll('span')) {
    const box = span.getBoundingClientRect();
    const near = clamp(1 - Math.abs(event.clientX - box.left - box.width / 2) / REACH);
    span.style.fontWeight = String(700 - near * 450);
    span.style.transform = `translateY(${-near * 18}px)`;
    span.style.color = near > 0.6 ? 'var(--lapis)' : '';
  }
}

function rest(event: PointerEvent<HTMLDivElement>) {
  for (const span of event.currentTarget.querySelectorAll('span'))
    span.removeAttribute('style');
}

export function Foot() {
  const reduced = useMedia(REDUCED);
  const links = [
    [words.tools, TOOL_ROUTES.app.path],
    [words.mac2, INFO_ROUTES.download.path],
    [words.extension, INFO_ROUTES.extension.path],
    [words.privacy, INFO_ROUTES.privacy.path],
    [words.changelog, INFO_ROUTES.changelog.path],
    [strings.source, 'https://github.com/InnoShay/Carrylet'],
    [strings.report, reportAddress('/')],
  ] as const;
  return (
    <footer className="land-foot">
      <div
        className="wordmark"
        aria-hidden="true"
        onPointerMove={reduced ? undefined : lean}
        onPointerLeave={rest}
      >
        {LETTERS.map(({ letter, key }) => (
          <span key={key}>{letter}</span>
        ))}
      </div>
      <nav aria-label={words.footer}>
        {links.map(([name, href]) => (
          <a key={name} href={href}>
            {name}
          </a>
        ))}
        <button type="button" onClick={() => scrollTo({ top: 0 })}>
          {words.top}
        </button>
      </nav>
    </footer>
  );
}
