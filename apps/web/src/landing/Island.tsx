import { Icon, type IconName, springs } from '@carrylet/ui';
import { domAnimation, LazyMotion, m, useReducedMotion } from 'motion/react';
import type { ReactNode } from 'react';
import { ITEMS } from '../toolList.ts';
import { landing as words } from './strings.ts';

export type TileId = keyof typeof words.tiles;
export type Kind = 'text' | 'image' | 'doc';

export type Panel =
  | { name: 'closed' }
  | { name: 'open' }
  | { name: 'drag'; kind: Kind; file: string; over?: TileId }
  | { name: 'working'; title: string }
  | { name: 'done'; title: string; sub: string; failed?: boolean; href?: string };

const TILES: Record<Kind, [TileId, IconName][]> = {
  text: [
    ['clean', 'clean'],
    ['safe', 'safe'],
    ['card', 'card'],
  ],
  image: [
    ['shots', 'shots'],
    ['convert', 'convert'],
    ['compress', 'compress'],
    ['lock', 'lock'],
  ],
  doc: [
    ['convert', 'convert'],
    ['compress', 'compress'],
    ['merge', 'merge'],
    ['lock', 'lock'],
  ],
};

/** Width, height and corner of each state, in the sizes of the design. */
const SIZES: Record<Panel['name'], [number, number, number]> = {
  closed: [196, 32, 18],
  open: [640, 150, 34],
  drag: [600, 172, 34],
  working: [420, 92, 30],
  done: [600, 92, 30],
};

/** How tall the tiles are once they wrap. */
export const DRAG_HEIGHT = 270;

/** Narrow screens get a taller panel with wrapped rows, so it stays readable. */
function sizeFor(panel: Panel, room: number): [number, number, number] {
  const [width, height, corner] = SIZES[panel.name];
  if (width <= room) return [width, height, corner];
  const tall =
    panel.name === 'open'
      ? 300
      : panel.name === 'drag'
        ? DRAG_HEIGHT
        : panel.name === 'done' && panel.href
          ? 180
          : height;
  return [Math.max(196, room), tall, corner];
}

export interface IslandProps {
  panel: Panel;
  /** How wide the drawn screen is. */
  room: number;
  onOpen: (byKeyboard: boolean) => void;
  onClose: () => void;
  onTile: (id: TileId) => void;
  onRead: () => void;
}

function contents({ panel, onClose, onTile, onRead }: IslandProps): ReactNode {
  switch (panel.name) {
    case 'closed':
      return null;
    case 'open':
      return (
        <>
          <div className="isl-head">
            <span>
              <b>Carrylet</b>
            </span>
            <button type="button" onClick={onClose}>
              {words.closePanel}
            </button>
          </div>
          <div className="i-card i-clip">
            <Icon name="clip" />
            <span>{words.clip}</span>
            <button type="button" className="i-pill" onClick={onRead}>
              {words.read}
            </button>
          </div>
          <div className="i-tools">
            {ITEMS.map((item) => (
              <a key={item.id} className="i-tool" href={item.href}>
                <i>
                  <Icon name={item.icon} />
                </i>
                {item.name.replace('Screenshot ', '')}
              </a>
            ))}
          </div>
        </>
      );
    case 'drag':
      return (
        <>
          <div className="isl-head">
            <span>
              <b>{words.dropOn}</b>
            </span>
            <span>
              {panel.file}
              <button type="button" onClick={onClose}>
                {words.closePanel}
              </button>
            </span>
          </div>
          <div className="tiles">
            {TILES[panel.kind].map(([id, icon]) => (
              <button
                key={id}
                type="button"
                className={id === panel.over ? 'i-card tile hot' : 'i-card tile'}
                data-tile={id}
                onClick={() => onTile(id)}
              >
                <Icon name={icon} />
                <span>{words.tiles[id][0]}</span>
                <small>{words.tiles[id][1]}</small>
              </button>
            ))}
          </div>
        </>
      );
    case 'working':
      return (
        <div className="i-status">
          <i className="spinner" />
          <div>
            <b>{panel.title}</b>
            <small>{words.onMac}</small>
          </div>
        </div>
      );
    case 'done':
      return (
        <div className="i-status">
          <span className={panel.failed ? 'done-dot failed' : 'done-dot'}>
            <Icon name={panel.failed ? 'x' : 'check'} />
          </span>
          <div>
            <b>{panel.title}</b>
            <small>{panel.sub}</small>
          </div>
          {panel.href && (
            <>
              <a className="i-pill" href={panel.href}>
                {words.inBrowser}
              </a>
              <button type="button" className="i-close" onClick={onClose}>
                {words.closePanel}
              </button>
            </>
          )}
        </div>
      );
  }
}

/** The notch panel: one black shape that springs between its states. */
export function Island(props: IslandProps) {
  const { panel, room, onOpen } = props;
  const reduced = useReducedMotion();
  const [width, height, corner] = sizeFor(panel, room);
  return (
    <LazyMotion features={domAnimation} strict>
      <m.section
        className={panel.name === 'closed' ? 'island' : 'island big'}
        aria-label={words.panel}
        initial={false}
        animate={{
          width,
          height,
          borderBottomLeftRadius: corner,
          borderBottomRightRadius: corner,
        }}
        transition={reduced ? { duration: 0 } : { type: 'spring', ...springs.panel }}
      >
        {panel.name === 'closed' ? (
          <button
            type="button"
            className="isl-open"
            aria-label={words.openPanel}
            onClick={(event) => onOpen(event.detail === 0)}
          >
            <i />
          </button>
        ) : (
          <m.div
            key={panel.name}
            className="isl-view"
            style={{ width, height }}
            initial={reduced ? false : { opacity: 0, filter: 'blur(10px)' }}
            animate={{ opacity: 1, filter: 'blur(0px)' }}
            transition={{ duration: 0.34, delay: 0.05 }}
          >
            {contents(props)}
          </m.div>
        )}
      </m.section>
    </LazyMotion>
  );
}
