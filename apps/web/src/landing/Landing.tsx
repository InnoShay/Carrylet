import { CommandMenu, Cursor, Icon } from '@carrylet/ui';
import { useEffect, useRef, useState } from 'react';
import { reportAddress } from '../report.ts';
import { INFO_ROUTES, TOOL_ROUTES } from '../routes.ts';
import { local, read } from '../storage.ts';
import { strings } from '../strings.ts';
import { switchTheme } from '../theme.ts';
import { ITEMS } from '../toolList.ts';
import { Desktop } from './Desktop.tsx';
import { Foot } from './Foot.tsx';
import { GetBlock } from './GetBlock.tsx';
import { Header } from './Header.tsx';
import { LOADER_TIME, Loader, wantsLoader } from './Loader.tsx';
import { drawLight } from './light.ts';
import { clamp, onScrollFrame, REDUCED, useMedia, WIDE } from './media.ts';
import { Offline } from './Offline.tsx';
import { Places } from './Places.tsx';
import { Rail } from './Rail.tsx';
import { Story } from './Story.tsx';
import { landing as words } from './strings.ts';

function Hero() {
  const stage = useRef<HTMLDivElement>(null);
  const reduced = useMedia(REDUCED);
  const wide = useMedia(WIDE);

  // The desktop starts flat and tilts back as the page moves past it.
  useEffect(() => {
    const element = stage.current;
    const scene = element?.firstElementChild;
    if (!element || !(scene instanceof HTMLElement) || reduced || !wide) return;
    const stop = onScrollFrame(() => {
      const top = element.getBoundingClientRect().top;
      const t = clamp((top - innerHeight * 0.12) / (innerHeight * 0.7));
      scene.style.transform = `rotateX(${t * 15}deg) scale(${1 - t * 0.07})`;
    });
    return () => {
      stop();
      scene.style.transform = '';
    };
  }, [reduced, wide]);

  return (
    <div className="hero">
      <h1>
        {words.steps.map((step) => (
          <span key={step.name}>{step.name} </span>
        ))}
      </h1>
      <p>{words.intro}</p>
      <div className="hero-cta">
        <a className="btn btn-primary" href={TOOL_ROUTES.app.path}>
          <Icon name="globe" />
          {words.open}
        </a>
        <a className="btn btn-glass" href="#get">
          {words.getMac}
        </a>
      </div>
      <p className="hero-note">{words.note}</p>
      <div className="hero-stage" ref={stage}>
        <Desktop />
      </div>
    </div>
  );
}

/** The home page: what Carrylet is, tried out before it is installed. */
export function Landing() {
  const light = useRef<HTMLCanvasElement>(null);
  const [menu, setMenu] = useState(false);
  const reduced = useMedia(REDUCED);
  const [cursor] = useState(() => read(local, 'carrylet.cursor') !== false);

  const [waited] = useState(wantsLoader);
  // Nothing behind the loader can be reached while it is there.
  const [booting, setBooting] = useState(waited);

  // The light is decoration, so it waits until the words are on screen.
  useEffect(() => {
    let stop = () => {};
    // Behind the loader it could not be seen, and would only slow it down.
    const timer = setTimeout(
      () => {
        if (light.current) stop = drawLight(light.current, reduced);
      },
      waited ? LOADER_TIME : 200,
    );
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [reduced, waited]);

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setMenu(true);
      }
    };
    const title = document.title;
    const away = () => {
      document.title = document.hidden ? strings.away : title;
    };
    addEventListener('keydown', key);
    document.addEventListener('visibilitychange', away);
    return () => {
      removeEventListener('keydown', key);
      document.removeEventListener('visibilitychange', away);
    };
  }, []);

  const commands = [
    ...ITEMS.map((item) => ({
      id: item.id,
      name: item.name,
      run: () => location.assign(item.href),
    })),
    { id: 'theme', name: strings.theme, run: switchTheme },
    ...Object.entries(INFO_ROUTES).map(([id, page]) => ({
      id,
      name: page.heading,
      run: () => location.assign(page.path),
    })),
    {
      id: 'report',
      name: strings.report,
      run: () => location.assign(reportAddress('/')),
    },
  ];

  return (
    <div className="landing">
      <Loader onGone={() => setBooting(false)} />
      <div inert={booting}>
        <Header onSearch={() => setMenu(true)} />
        <main>
          <canvas className="light" ref={light} />
          <Hero />
          <Story />
          <Rail />
          <Offline />
          <Places />
          <GetBlock />
        </main>
        <Foot />
      </div>
      <CommandMenu
        label={strings.search}
        emptyLabel={strings.noMatches}
        commands={commands}
        open={menu}
        onClose={() => setMenu(false)}
      />
      {cursor && <Cursor dragLabel={words.dragWord} />}
    </div>
  );
}
