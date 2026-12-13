import { useEffect, useRef, useState } from 'react';
import type { Job, Outcome } from './engine.worker.ts';

export interface JobState<T> {
  /** The latest finished result, kept while the next one is worked out. */
  data: T | undefined;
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

const TYPING_PAUSE = 120;
const SHOW_PROGRESS = 300;
const OFFER_CANCEL = 2000;

/** Runs the engine off the page's thread. Pass a memoised job, or null for none. */
export function useJob<K extends Job['kind']>(
  job: Extract<Job, { kind: K }> | null,
): JobState<Outcome<K>> {
  const worker = useRef<Worker | null>(null);
  const busy = useRef(false);
  const [data, setData] = useState<Outcome<K>>();
  const [working, setWorking] = useState(false);
  const [waited, setWaited] = useState(0);
  const [failed, setFailed] = useState(false);
  const [cancelled, setCancelled] = useState(false);

  const stop = useRef(() => {
    worker.current?.terminate();
    worker.current = null;
    busy.current = false;
  });

  useEffect(() => stop.current, []);

  useEffect(() => {
    setWaited(0);
    setFailed(false);
    setCancelled(false);
    if (!job) {
      if (busy.current) stop.current();
      setData(undefined);
      setWorking(false);
      return;
    }
    setWorking(true);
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
          setData(event.data);
          setWorking(false);
          setWaited(0);
        };
        worker.current.onerror = () => {
          stop.current();
          setWorking(false);
          setFailed(true);
        };
        worker.current.postMessage(job);
      }, TYPING_PAUSE),
      setTimeout(() => setWaited(SHOW_PROGRESS), TYPING_PAUSE + SHOW_PROGRESS),
      setTimeout(() => setWaited(OFFER_CANCEL), TYPING_PAUSE + OFFER_CANCEL),
    ];
    return () => {
      for (const timer of timers) clearTimeout(timer);
    };
  }, [job]);

  return {
    data,
    working,
    slow: working && waited >= SHOW_PROGRESS,
    cancellable: working && waited >= OFFER_CANCEL,
    failed,
    cancelled,
    cancel: () => {
      stop.current();
      setData(undefined);
      setCancelled(true);
      setWorking(false);
      setWaited(0);
    },
  };
}
