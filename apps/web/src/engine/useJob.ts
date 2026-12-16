import type { CountedTool } from '@carrylet/engine/counting';
import { useEffect, useRef, useState } from 'react';
import { count } from '../counting.ts';
import type { Job, Outcome } from './engine.worker.ts';

export interface JobState<T> {
  /** The latest finished result, kept on screen while the next one is worked out. */
  data: T | undefined;
  /** True only when the result was made from the job as it is now. */
  current: boolean;
  working: boolean;
  /** True once the wait is long enough to mention. */
  slow: boolean;
  /** True once the wait is long enough to offer a way out. */
  cancellable: boolean;
  failed: boolean;
  /** The person stopped it; the next change runs again. */
  cancelled: boolean;
  cancel: () => void;
}

// Looking for which tool fits is not a use of one.
const COUNTED: Partial<Record<Job['kind'], CountedTool>> = {
  clean: 'cleanCopy',
  mask: 'safePaste',
  restore: 'safePaste',
  changed: 'whatChanged',
  json: 'fixJson',
  table: 'tableMove',
  logs: 'logTrim',
  card: 'chatCard',
};

const TYPING_PAUSE = 120;
const SHOW_PROGRESS = 300;
const OFFER_CANCEL = 2000;

/** Runs the engine off the page's thread. Pass a memoised job, or null for none. */
export function useJob<K extends Job['kind']>(
  job: Extract<Job, { kind: K }> | null,
  /** False for a demonstration, which is not a use of the tool. */
  counts = true,
): JobState<Outcome<K>> {
  const worker = useRef<Worker | null>(null);
  const busy = useRef(false);
  // One run is counted for each new text, not one for each keystroke.
  const counted = useRef(false);
  const [settled, setSettled] = useState<{ job: Job; data: Outcome<K> }>();
  const [waited, setWaited] = useState(0);
  const [failed, setFailed] = useState<Job>();
  const [cancelled, setCancelled] = useState<Job>();

  const stop = useRef(() => {
    worker.current?.terminate();
    worker.current = null;
    busy.current = false;
  });

  useEffect(() => stop.current, []);

  useEffect(() => {
    setWaited(0);
    // A reply still on its way belongs to older input.
    if (worker.current) worker.current.onmessage = null;
    if (!job) {
      counted.current = false;
      if (busy.current) stop.current();
      setSettled(undefined);
      return;
    }
    const timers = [
      setTimeout(() => {
        // A job that is still running is out of date, so it is thrown away.
        if (busy.current) stop.current();
        worker.current ??= new Worker(new URL('./engine.worker.ts', import.meta.url), {
          type: 'module',
        });
        busy.current = true;
        worker.current.onmessage = (event: MessageEvent<Outcome<K>>) => {
          busy.current = false;
          for (const timer of timers) clearTimeout(timer);
          setSettled({ job, data: event.data });
          const tool = COUNTED[job.kind];
          if (counts && tool && !counted.current) {
            counted.current = true;
            count('error' in Object(event.data) ? 'error' : 'run', tool);
          }
          setWaited(0);
        };
        worker.current.onerror = () => {
          stop.current();
          setSettled(undefined);
          setFailed(job);
          if (counts) count('error', COUNTED[job.kind]);
        };
        worker.current.postMessage(job);
      }, TYPING_PAUSE),
      setTimeout(() => setWaited(SHOW_PROGRESS), TYPING_PAUSE + SHOW_PROGRESS),
      setTimeout(() => setWaited(OFFER_CANCEL), TYPING_PAUSE + OFFER_CANCEL),
    ];
    return () => {
      for (const timer of timers) clearTimeout(timer);
    };
  }, [job, counts]);

  const current = job !== null && settled?.job === job;
  const working = job !== null && !current && failed !== job && cancelled !== job;
  return {
    data: settled?.data,
    current,
    working,
    slow: working && waited >= SHOW_PROGRESS,
    cancellable: working && waited >= OFFER_CANCEL,
    failed: job !== null && failed === job,
    cancelled: job !== null && cancelled === job,
    cancel: () => {
      if (!job) return;
      stop.current();
      setSettled(undefined);
      setCancelled(job);
      setWaited(0);
    },
  };
}
