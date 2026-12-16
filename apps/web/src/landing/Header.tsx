import { Icon, Logo } from '@carrylet/ui';
import { useEffect, useRef, useState } from 'react';
import { TOOL_ROUTES } from '../routes.ts';
import { strings } from '../strings.ts';
import { switchTheme } from '../theme.ts';
import { clamp, onScrollFrame } from './media.ts';
import { landing as words } from './strings.ts';

const SECTIONS = [
  ['#how', words.how],
  ['#tools', words.tools],
  ['#privacy', words.privacy],
  ['#places', words.places],
  ['#get', words.download],
] as const;

/** The notch is the navigation. It steps aside while the demo's own notch is near. */
export function Header({ onSearch }: { onSearch: () => void }) {
  const bar = useRef<HTMLElement>(null);
  const progress = useRef<HTMLElement>(null);
  const [away, setAway] = useState(false);
  const [pill, setPill] = useState<{ left: number; width: number }>();

  useEffect(
    () =>
      onScrollFrame(() => {
        const room = document.documentElement.scrollHeight - innerHeight;
        if (progress.current)
          progress.current.style.scale = `${clamp(room > 0 ? scrollY / room : 0)} 1`;
        const stage = document.querySelector('.hero-stage')?.getBoundingClientRect();
        // Never while the keyboard is inside it.
        const inside = !!bar.current?.querySelector(':focus-visible');
        setAway(!inside && !!stage && stage.top < 74 && stage.bottom > 320);
      }),
    [],
  );

  return (
    <header className={away ? 'land-nav away' : 'land-nav'} ref={bar}>
      <a className="brand" href="/">
        <Logo />
        {strings.name}
      </a>
      <nav
        className="nav-island"
        aria-label={words.sections}
        onPointerLeave={() => setPill(undefined)}
      >
        {pill && (
          <i
            className="pill"
            style={{ translate: `${pill.left}px`, width: pill.width }}
          />
        )}
        {SECTIONS.map(([href, name]) => (
          <a
            key={href}
            href={href}
            onPointerEnter={(event) =>
              setPill({
                left: event.currentTarget.offsetLeft,
                width: event.currentTarget.offsetWidth,
              })
            }
          >
            {name}
          </a>
        ))}
        <i className="prog" ref={progress} />
      </nav>
      <div className="nav-r">
        <button
          type="button"
          className="icon-btn"
          aria-label={strings.search}
          onClick={onSearch}
        >
          <Icon name="search" />
        </button>
        <button
          type="button"
          className="icon-btn"
          aria-label={strings.theme}
          onClick={switchTheme}
        >
          <Icon name="sun" />
        </button>
        <a className="btn btn-glass btn-sm" href={TOOL_ROUTES.app.path}>
          {words.open}
        </a>
      </div>
    </header>
  );
}
