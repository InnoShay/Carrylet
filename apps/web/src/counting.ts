import type { Action, CountEvent, CountedTool } from '@carrylet/engine/counting';
import { inMacApp } from './native.ts';
import { local, read, write } from './storage.ts';

// Anonymous totals only: which tool, which action, how often.
export const COUNTS_KEY = 'carrylet.counts';
const FIRST_KEY = 'carrylet.first';
const SEND_EVERY = 3 * 60 * 1000;
const DAY = 24 * 60 * 60 * 1000;
const MOST = 50;

let tool: CountedTool = 'safePaste';
const queue: CountEvent[] = [];
const listeners = new Set<(action: Action) => void>();

export const countsEnabled = (): boolean => read(local, COUNTS_KEY) !== false;
export const setCountedTool = (next: CountedTool): void => {
  tool = next;
};
/** Lets the page react to what the person does, whether or not it is counted. */
export function onAction(listener: (action: Action) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function send(): void {
  const events = queue.splice(0, MOST);
  if (events.length === 0 || !countsEnabled()) return;
  // A count that cannot be sent is dropped. Nothing waits for it.
  void fetch('/api/v1/count', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ events }),
    keepalive: true,
  }).catch(() => {});
}

export function count(action: Action, of: CountedTool = tool): void {
  if (inMacApp()) return;
  for (const listener of listeners) listener(action);
  if (!countsEnabled()) return;
  queue.push({ surface: 'web', tool: of, action });
  if (queue.length >= MOST) send();
}

/** "New" once for a browser, and "returned" once if it comes back within a week. */
export function visit(now = Date.now()): void {
  if (!countsEnabled()) return;
  const saved = read(local, FIRST_KEY) as { at?: unknown; returned?: unknown } | null;
  if (typeof saved?.at !== 'number') {
    write(local, FIRST_KEY, { at: now, returned: false });
    count('new');
    return;
  }
  const days = Math.floor(now / DAY) - Math.floor(saved.at / DAY);
  if (saved.returned !== true && days >= 1 && days <= 7) {
    write(local, FIRST_KEY, { at: saved.at, returned: true });
    count('returned');
  }
}

export function startCounting(): () => void {
  visit();
  const hidden = () => {
    if (document.visibilityState === 'hidden') send();
  };
  document.addEventListener('visibilitychange', hidden);
  const timer = setInterval(send, SEND_EVERY);
  return () => {
    document.removeEventListener('visibilitychange', hidden);
    clearInterval(timer);
  };
}
