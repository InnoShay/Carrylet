import {
  CommandMenu,
  Cursor,
  Dock,
  type DockItem,
  Icon,
  Logo,
  Toast,
  type ToastMessage,
} from '@carrylet/ui';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { onAction, setCountedTool } from './counting.ts';
import { receive } from './incoming.ts';
import { onUpdateReady } from './offline.ts';
import { HowToSteps } from './pages/Content.tsx';
import { Footer } from './pages/Frame.tsx';
import { reportAddress } from './report.ts';
import { HOW_TOS, INFO_ROUTES, TOOL_ROUTES } from './routes.ts';
import { local, read, write } from './storage.ts';
import { appStrings, strings } from './strings.ts';
import { switchTheme } from './theme.ts';
import { ToolBoundary } from './tools/ToolBoundary.tsx';
import type { ToolName, ToolProps } from './tools/tool.ts';
import { loadVault } from './tools/vault.ts';

const TOOLS = {
  'clean-copy': lazy(async () => ({
    default: (await import('./tools/CleanCopy.tsx')).CleanCopy,
  })),
  'safe-paste': lazy(async () => ({
    default: (await import('./tools/SafePaste.tsx')).SafePaste,
  })),
  'what-changed': lazy(async () => ({
    default: (await import('./tools/WhatChanged.tsx')).WhatChanged,
  })),
  'fix-json': lazy(async () => ({
    default: (await import('./tools/FixJson.tsx')).FixJson,
  })),
  'table-mover': lazy(async () => ({
    default: (await import('./tools/TableMover.tsx')).TableMover,
  })),
  'log-trim': lazy(async () => ({
    default: (await import('./tools/LogTrim.tsx')).LogTrim,
  })),
  'chat-card': lazy(async () => ({
    default: (await import('./tools/ChatCard.tsx')).ChatCard,
  })),
  'screenshot-shelf': lazy(async () => ({
    default: (await import('./tools/ScreenshotShelf.tsx')).ScreenshotShelf,
  })),
  'file-tools': lazy(async () => ({
    default: (await import('./tools/FileTools.tsx')).FileTools,
  })),
};

const item = (id: ToolName, name: string, icon: DockItem['icon']) => ({
  id,
  name,
  icon,
  href: TOOL_ROUTES[id].path,
});

const ITEMS: (DockItem & { id: ToolName })[] = [
  item('clean-copy', 'Clean Copy', 'clean'),
  item('safe-paste', 'Safe Paste', 'safe'),
  item('what-changed', 'What Changed', 'diff'),
  item('fix-json', 'Fix JSON', 'json'),
  item('table-mover', 'Table Mover', 'table'),
  item('log-trim', 'Log Trim', 'logs'),
  item('chat-card', 'Chat Card', 'card'),
  item('screenshot-shelf', 'Screenshot Shelf', 'shots'),
  item('file-tools', 'File Tools', 'files'),
];

const COUNTED = {
  'clean-copy': 'cleanCopy',
  'safe-paste': 'safePaste',
  'what-changed': 'whatChanged',
  'fix-json': 'fixJson',
  'table-mover': 'tableMove',
  'log-trim': 'logTrim',
  'chat-card': 'chatCard',
  'screenshot-shelf': 'shelf',
  'file-tools': 'files',
} as const satisfies Record<ToolName, string>;

interface InstallPrompt extends Event {
  prompt(): Promise<unknown>;
}

const howToAt = (path: string) =>
  HOW_TOS.find((each) => each.path === path.replace(/\/$/, ''));

const LAST_KEY = 'carrylet.tool';
const CURSOR_KEY = 'carrylet.cursor';

function toolAt(path: string): ToolName {
  const match = ITEMS.find((item) => item.href === path.replace(/\/$/, ''));
  if (match) return match.id;
  const howTo = howToAt(path);
  if (howTo) return howTo.tool;
  return ITEMS.find((item) => item.id === read(local, LAST_KEY))?.id ?? 'safe-paste';
}

export function Workspace() {
  const [tool, setTool] = useState(() => toolAt(location.pathname));
  // A tool stays in the page once opened, so it keeps what was typed.
  const [opened, setOpened] = useState<ReadonlySet<ToolName>>(() => new Set([tool]));
  const [carried, setCarried] = useState<{ to: ToolName; text: string; key: number }>();
  const [message, setMessage] = useState<ToastMessage>();
  const [menu, setMenu] = useState(false);
  const [cursor, setCursor] = useState(() => read(local, CURSOR_KEY) !== false);

  const show = useCallback((next: ToolName) => {
    setTool(next);
    setOpened((current) => new Set([...current, next]));
    write(local, LAST_KEY, next);
  }, []);

  const go = useCallback(
    (next: ToolName) => {
      history.pushState(null, '', TOOL_ROUTES[next].path);
      show(next);
    },
    [show],
  );

  useEffect(() => {
    const back = () => show(toolAt(location.pathname));
    const keys = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === 'k' && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        setMenu((open) => !open);
      }
    };
    addEventListener('popstate', back);
    addEventListener('keydown', keys);
    return () => {
      removeEventListener('popstate', back);
      removeEventListener('keydown', keys);
    };
  }, [show]);

  const found = howToAt(location.pathname);
  const howTo = found?.tool === tool ? found : undefined;
  const title = howTo?.title ?? TOOL_ROUTES[tool].title;
  setCountedTool(COUNTED[tool]);

  useEffect(() => {
    const name = () => {
      document.title = document.hidden ? strings.away : title;
    };
    name();
    document.addEventListener('visibilitychange', name);
    return () => document.removeEventListener('visibilitychange', name);
  }, [title]);

  useEffect(() => {
    // Old values are erased whichever tool is open.
    loadVault();
    const timer = setInterval(loadVault, 15_000);
    // A file dropped beside a box must not make the browser open it and leave.
    const ignore = (event: DragEvent) => {
      if (event.dataTransfer?.types.includes('Files')) event.preventDefault();
    };
    addEventListener('dragover', ignore);
    addEventListener('drop', ignore);
    return () => {
      clearInterval(timer);
      removeEventListener('dragover', ignore);
      removeEventListener('drop', ignore);
    };
  }, []);

  const latest = useRef(tool);
  latest.current = tool;
  useEffect(() => {
    receive((text) => setCarried({ to: latest.current, text, key: Date.now() }));
  }, []);

  useEffect(() => {
    let prompt: InstallPrompt | undefined;
    let used = 0;
    const offered = (event: Event) => {
      event.preventDefault();
      prompt = event as InstallPrompt;
    };
    addEventListener('beforeinstallprompt', offered);
    // Suggested once, quietly, after the second time a result was taken away.
    const stopActions = onAction((action) => {
      if (action !== 'copy' && action !== 'download') return;
      used += 1;
      if (used !== 2 || !prompt) return;
      const ask = prompt;
      setTimeout(
        () =>
          setMessage({
            text: appStrings.install,
            action: { label: appStrings.installAction, run: () => void ask.prompt() },
          }),
        4500,
      );
    });
    const stopUpdates = onUpdateReady((apply) =>
      setMessage({
        text: appStrings.update,
        action: { label: strings.reload, run: apply },
      }),
    );
    return () => {
      removeEventListener('beforeinstallprompt', offered);
      stopActions();
      stopUpdates();
    };
  }, []);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(undefined), message.action ? 8000 : 4000);
    return () => clearTimeout(timer);
  }, [message]);

  const notice = useCallback<ToolProps['onNotice']>((next) => {
    setMessage(typeof next === 'string' ? { text: next } : next);
  }, []);

  const send = useCallback(
    (to: ToolName, text: string) => {
      setCarried({ to, text, key: Date.now() });
      go(to);
    },
    [go],
  );

  const commands = [
    ...ITEMS.map((item) => ({ id: item.id, name: item.name, run: () => go(item.id) })),
    { id: 'theme', name: strings.theme, run: switchTheme },
    {
      id: 'cursor',
      name: strings.cursor,
      run: () => {
        write(local, CURSOR_KEY, !cursor);
        setCursor(!cursor);
      },
    },
    ...Object.entries(INFO_ROUTES).map(([id, page]) => ({
      id,
      name: page.heading,
      run: () => location.assign(page.path),
    })),
    {
      id: 'report',
      name: strings.report,
      run: () => location.assign(reportAddress(location.pathname)),
    },
  ];
  const current = ITEMS.find((item) => item.id === tool);

  return (
    <div className="app">
      <header className="app-top">
        <a className="brand" href="/">
          <Logo />
          {strings.name}
        </a>
        <span className="app-actions">
          <button
            type="button"
            className="icon-btn"
            aria-label={strings.search}
            onClick={() => setMenu(true)}
          >
            <Icon name="search" />
          </button>
          <a
            className="icon-btn"
            aria-label={appStrings.settings}
            href={INFO_ROUTES.settings.path}
          >
            <Icon name="gear" />
          </a>
          <button
            type="button"
            className="icon-btn"
            aria-label={strings.theme}
            onClick={switchTheme}
          >
            <Icon name="sun" />
          </button>
        </span>
      </header>
      {current && (
        <div className="notch" aria-hidden="true">
          <Icon name={current.icon} />
          {current.name}
          <em>{strings.onDevice}</em>
        </div>
      )}
      <main className="work">
        {ITEMS.filter((item) => opened.has(item.id)).map(({ id }) => {
          const Tool = TOOLS[id];
          return (
            <div key={id} className="tool" hidden={id !== tool}>
              <ToolBoundary>
                <Suspense fallback={null}>
                  <Tool
                    active={id === tool}
                    carried={carried?.to === id ? carried : undefined}
                    onNotice={notice}
                    onSend={send}
                  />
                </Suspense>
              </ToolBoundary>
            </div>
          );
        })}
        {howTo && <HowToSteps howTo={howTo} />}
        <Footer where={location.pathname} />
      </main>
      <Toast
        message={message}
        dismissLabel={strings.dismiss}
        onDismiss={() => setMessage(undefined)}
      />
      <Dock
        label={strings.tools}
        items={ITEMS}
        current={tool}
        onOpen={(event, id) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey) return;
          event.preventDefault();
          go(id as ToolName);
        }}
      />
      <CommandMenu
        label={strings.search}
        emptyLabel={strings.noMatches}
        commands={commands}
        open={menu}
        onClose={() => setMenu(false)}
      />
      {cursor && <Cursor />}
    </div>
  );
}
