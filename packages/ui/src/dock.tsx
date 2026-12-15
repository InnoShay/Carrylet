import {
  domAnimation,
  LazyMotion,
  type MotionValue,
  m,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'motion/react';
import { type MouseEvent, useRef } from 'react';
import { Icon, type IconName } from './icons.tsx';
import { springs } from './springs.ts';

export interface DockItem {
  id: string;
  name: string;
  href: string;
  icon: IconName;
}

const REST = 48;
const PEAK = 74;
const REACH = 130;

function Item({
  item,
  current,
  pointer,
  onOpen,
}: {
  item: DockItem;
  current: boolean;
  pointer: MotionValue<number>;
  onOpen: (event: MouseEvent, id: string) => void;
}) {
  const ref = useRef<HTMLAnchorElement>(null);
  const distance = useTransform(pointer, (x) => {
    const box = ref.current?.getBoundingClientRect();
    return box ? Math.abs(x - box.x - box.width / 2) : REACH;
  });
  const target = useTransform(distance, [0, REACH], [PEAK, REST]);
  const size = useSpring(target, springs.snap);
  return (
    <m.a
      ref={ref}
      href={item.href}
      aria-label={item.name}
      aria-current={current ? 'page' : undefined}
      style={{ width: size, height: size }}
      onClick={(event) => onOpen(event, item.id)}
    >
      <Icon name={item.icon} />
      <span aria-hidden="true">{item.name}</span>
    </m.a>
  );
}

export function Dock({
  label,
  items,
  current,
  onOpen,
}: {
  label: string;
  items: readonly DockItem[];
  current: string;
  onOpen: (event: MouseEvent, id: string) => void;
}) {
  const reduced = useReducedMotion();
  const pointer = useMotionValue(Number.POSITIVE_INFINITY);
  return (
    <LazyMotion features={domAnimation} strict>
      <nav
        className="dock glass"
        aria-label={label}
        onPointerMove={(event) => {
          if (!reduced && event.pointerType === 'mouse') pointer.set(event.clientX);
        }}
        onPointerLeave={() => pointer.set(Number.POSITIVE_INFINITY)}
      >
        {items.map((item) => (
          <Item
            key={item.id}
            item={item}
            current={item.id === current}
            pointer={pointer}
            onOpen={onOpen}
          />
        ))}
      </nav>
    </LazyMotion>
  );
}
