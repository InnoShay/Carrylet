import type { Result } from '@carrylet/engine';
import { Icon, Logo } from '@carrylet/ui';
import {
  type PointerEvent,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { Job } from '../engine/engine.worker.ts';
import { useJob } from '../engine/useJob.ts';
import { TOOL_ROUTES, type ToolName } from '../routes.ts';
import { DEMO_DESTINATION, emptyVault, SAMPLE_ANSWER, SAMPLE_ENV } from './demo.ts';
import { DRAG_HEIGHT, Island, type Kind, type Panel, type TileId } from './Island.tsx';
import { Shot } from './Shot.tsx';
import { landing as words } from './strings.ts';

interface Thing {
  id: string;
  name: string;
  kind: Kind;
  side: 'left' | 'right';
  x: number;
  y: number;
  text?: string;
  face: ReactNode;
}

const THINGS: Thing[] = [
  {
    id: 'answer',
    name: 'AI answer',
    kind: 'text',
    side: 'left',
    x: 6,
    y: 28,
    text: SAMPLE_ANSWER,
    face: <pre>{SAMPLE_ANSWER}</pre>,
  },
  {
    id: 'env',
    name: '.env',
    kind: 'text',
    side: 'right',
    x: 12,
    y: 24,
    text: SAMPLE_ENV,
    face: <pre>{SAMPLE_ENV}</pre>,
  },
  {
    id: 'shot',
    name: 'Screenshot 9.41.png',
    kind: 'image',
    side: 'left',
    x: 9,
    y: 66,
    face: <Shot kind={1} />,
  },
  {
    id: 'pdf',
    name: 'report.pdf',
    kind: 'doc',
    side: 'right',
    x: 11,
    y: 62,
    face: (
      <span className="pdfico">
        <i />
        <i />
        <i />
        <i />
      </span>
    ),
  },
];

/** A pointer that barely moved was a tap, not a drag. */
const TAP = 6;
/** The web tool that does what each of the Mac app's other tiles does. */
const WEB: Record<Exclude<TileId, 'clean' | 'safe'>, ToolName> = {
  card: 'chat-card',
  shots: 'screenshot-shelf',
  convert: 'file-tools',
  compress: 'file-tools',
  merge: 'file-tools',
  lock: 'file-tools',
};
const WORKING_FOR = 900;
const DONE_FOR = 4200;

/** The tile under a point on the screen, if any. */
const tileAt = (x: number, y: number) =>
  document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-tile]')?.dataset.tile as
    | TileId
    | undefined;

function Carried({
  thing,
  onStart,
  onMove,
  onDrop,
  onPick,
}: {
  thing: Thing;
  onStart: () => void;
  onMove: (x: number, y: number) => void;
  onDrop: (x: number, y: number) => void;
  onPick: (byKeyboard: boolean) => void;
}) {
  const from = useRef<{ x: number; y: number } | null>(null);
  const [offset, setOffset] = useState<{ x: number; y: number } | null>(null);

  const end = (event: PointerEvent, dropped: boolean) => {
    const start = from.current;
    if (!start) return;
    from.current = null;
    setOffset(null);
    const moved = Math.hypot(event.clientX - start.x, event.clientY - start.y) > TAP;
    if (!moved) onPick(false);
    else if (dropped) onDrop(event.clientX, event.clientY);
  };

  return (
    <button
      type="button"
      className={offset ? 'obj carry' : 'obj'}
      data-cursor="grab"
      style={{
        [thing.side]: `${thing.x}%`,
        top: `${thing.y}%`,
        ...(offset && { translate: `${offset.x}px ${offset.y}px` }),
      }}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        from.current = { x: event.clientX, y: event.clientY };
        onStart();
      }}
      onPointerMove={(event) => {
        const start = from.current;
        if (!start) return;
        setOffset({ x: event.clientX - start.x, y: event.clientY - start.y });
        onMove(event.clientX, event.clientY);
      }}
      onPointerUp={(event) => end(event, true)}
      onPointerCancel={(event) => end(event, false)}
      // Pointers are handled above; this is the keyboard.
      onClick={(event) => {
        if (event.detail === 0) onPick(true);
      }}
    >
      <span className="face" aria-hidden="true">
        {thing.face}
      </span>
      <span className="sr-only">{words.carry[0]} </span>
      <span className="obj-name">{thing.name}</span>
      <span className="sr-only"> {words.carry[1]}</span>
    </button>
  );
}

interface Task {
  tile: 'clean' | 'safe';
  text: string;
}

const jobFor = (task: Task): Extract<Job, { kind: 'clean' | 'mask' }> =>
  task.tile === 'clean'
    ? {
        kind: 'clean',
        input: {
          text: task.text,
          options: { tool: 'cleanCopy', destination: DEMO_DESTINATION },
        },
      }
    : {
        kind: 'mask',
        input: { text: task.text, options: { tool: 'safePaste' } },
        vault: emptyVault(),
      };

/** A Mac desktop to try the panel on. The text tools do their real work here. */
export function Desktop() {
  const screen = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(640);
  const [panel, setPanel] = useState<Panel>({ name: 'closed' });
  const [task, setTask] = useState<Task | null>(null);
  const [shown, setShown] = useState(false);
  const [time, setTime] = useState('9:41');
  const carried = useRef<Thing | null>(null);
  const last = useRef<Thing>(THINGS[0] as Thing);
  /** True while the panel is being worked with from the keyboard. */
  const keys = useRef(false);
  /** Where the keyboard was before it went into the panel. */
  const cameFrom = useRef<HTMLElement | null>(null);

  const job = useMemo(() => (task ? jobFor(task) : null), [task]);
  const answer = useJob(job, false);
  const out = answer.current ? answer.data : undefined;
  // Cleaning gives the result itself; masking gives it with the values it set aside.
  const result: Result | undefined =
    out && 'result' in out ? out.result : out && 'changes' in out ? out : undefined;

  useEffect(() => {
    const element = screen.current;
    if (!element) return;
    const watch = new ResizeObserver(() => setRoom(element.clientWidth - 24));
    watch.observe(element);
    const tick = () =>
      setTime(new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
    tick();
    const clock = setInterval(tick, 15_000);
    return () => {
      watch.disconnect();
      clearInterval(clock);
    };
  }, []);

  useEffect(() => {
    if (panel.name !== 'working') return;
    if (answer.failed) {
      setPanel({
        name: 'done',
        title: words.failed,
        sub: words.stillThere,
        failed: true,
      });
      return;
    }
    if (!task || !result) return;
    const count = result.changes.length;
    const timer = setTimeout(() => {
      setShown(true);
      setPanel({
        name: 'done',
        title: task.tile === 'clean' ? words.cleaned(count) : words.masked(count),
        sub: task.tile === 'clean' ? words.forWhatsapp : words.realStay,
      });
    }, WORKING_FOR);
    return () => clearTimeout(timer);
  }, [panel.name, task, result, answer.failed]);

  // The keyboard goes into the panel as it opens.
  useEffect(() => {
    if (!keys.current || (panel.name !== 'drag' && panel.name !== 'open')) return;
    const inside = screen.current?.querySelector('.isl-view');
    // A tile first; the way out is only the first stop where there are none.
    inside
      ?.querySelector<HTMLElement>(inside.querySelector('.tile') ? '.tile' : 'a, button')
      ?.focus();
  }, [panel.name]);

  const close = () => {
    setPanel({ name: 'closed' });
    setShown(false);
    if (keys.current) cameFrom.current?.focus();
  };

  const closeOnEscape = useRef(close);
  closeOnEscape.current = close;
  const anythingOpen = panel.name !== 'closed' || shown;
  useEffect(() => {
    if (!anythingOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeOnEscape.current();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [anythingOpen]);

  useEffect(() => {
    // One with a link in it stays until it is closed.
    if (panel.name !== 'done' || panel.href) return;
    const timer = setTimeout(() => setPanel({ name: 'closed' }), DONE_FOR);
    return () => clearTimeout(timer);
  }, [panel]);

  const work = (tile: 'clean' | 'safe', text: string) => {
    setShown(false);
    // A new object each time, so the same sample can be run again.
    setTask({ tile, text });
    setPanel({ name: 'working', title: words.working });
  };

  const onTile = (tile: TileId) => {
    const thing = last.current;
    // The tile is about to go, so the keyboard goes back to the thing it picked.
    if (keys.current) cameFrom.current?.focus();
    if (tile === 'clean' || tile === 'safe') {
      if (thing.text) work(tile, thing.text);
      return;
    }
    setPanel({
      name: 'done',
      title: words.macOnly,
      sub: words.inMac[tile],
      href: TOOL_ROUTES[WEB[tile]].path,
    });
  };

  const start = (thing: Thing) => {
    carried.current = thing;
    last.current = thing;
    setShown(false);
  };

  /** Near the top of the screen the panel opens its tiles. */
  const move = (x: number, y: number) => {
    const thing = carried.current;
    const box = screen.current?.getBoundingClientRect();
    if (!thing || !box) return;
    // Far enough down to reach the last row of tiles where they wrap.
    const near = y - box.top < (room < 600 ? DRAG_HEIGHT + 30 : 240);
    const over = tileAt(x, y);
    setPanel(
      near
        ? { name: 'drag', kind: thing.kind, file: thing.name, ...(over && { over }) }
        : { name: 'closed' },
    );
  };

  return (
    <section className="scene" aria-label={words.demo}>
      <div className="screen" ref={screen}>
        <div className="wall" />
        <div className="menubar" aria-hidden="true">
          {words.menu.map((item) => (
            <span key={item}>{item}</span>
          ))}
          <span className="r">
            <Logo size={17} />
            <Icon name="wifi" />
            <span>{time}</span>
          </span>
        </div>
        <Island
          panel={panel}
          room={room}
          onOpen={(byKeyboard) => {
            keys.current = byKeyboard;
            cameFrom.current = null;
            setPanel({ name: 'open' });
          }}
          onClose={close}
          onTile={onTile}
          onRead={() => work('safe', SAMPLE_ENV)}
        />
        <output className="sr-only">
          {panel.name === 'working' && panel.title}
          {panel.name === 'done' && `${panel.title}. ${panel.sub}`}
        </output>
        {panel.name === 'closed' && !shown && <p className="hint">{words.hint}</p>}
        {THINGS.map((thing) => (
          <Carried
            key={thing.id}
            thing={thing}
            onStart={() => {
              keys.current = false;
              start(thing);
            }}
            onMove={move}
            onDrop={(x, y) => {
              const tile = tileAt(x, y);
              if (tile) onTile(tile);
              else setPanel({ name: 'closed' });
            }}
            onPick={(byKeyboard) => {
              keys.current = byKeyboard;
              cameFrom.current =
                document.activeElement instanceof HTMLElement
                  ? document.activeElement
                  : null;
              start(thing);
              setPanel({ name: 'drag', kind: thing.kind, file: thing.name });
            }}
          />
        ))}
        {shown && result && task && (
          <section
            className="outchip"
            aria-label={task.tile === 'clean' ? words.pastedClean : words.safeToPaste}
          >
            <h2>
              {task.tile === 'clean' ? words.pastedClean : words.safeToPaste}
              <button
                type="button"
                aria-label={words.closePanel}
                onClick={() => setShown(false)}
              >
                <Icon name="x" />
              </button>
            </h2>
            <pre>{result.text}</pre>
          </section>
        )}
      </div>
    </section>
  );
}
