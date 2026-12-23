/** What the runner needs of a worker. */
export interface Port {
  onmessage: ((event: { data: unknown }) => void) | null;
  onerror: (() => void) | null;
  postMessage(job: unknown): void;
  terminate(): void;
}

interface Task<J> {
  job: J;
  done: (data: unknown) => void;
  failed: () => void;
}

/**
 * One worker for every caller, given one job at a time. The waiting line is kept here, so
 * that stopping the running job can end the worker without losing what waits behind it.
 */
export function createRunner<J>(make: () => Port) {
  const line: Task<J>[] = [];
  let port: Port | null = null;
  let running: Task<J> | null = null;

  const drop = () => {
    port?.terminate();
    port = null;
  };

  const next = () => {
    if (running) return;
    running = line.shift() ?? null;
    if (!running) return;
    port ??= make();
    port.onmessage = ({ data }) => {
      const task = running;
      running = null;
      task?.done(data);
      next();
    };
    port.onerror = () => {
      const task = running;
      running = null;
      drop();
      task?.failed();
      next();
    };
    port.postMessage(running.job);
  };

  return {
    /** Returns a function that stops this job, whether it is waiting or running. */
    run(job: J, done: Task<J>['done'], failed: Task<J>['failed']): () => void {
      const task = { job, done, failed };
      line.push(task);
      next();
      return () => {
        const at = line.indexOf(task);
        if (at >= 0) line.splice(at, 1);
        else if (running === task) {
          running = null;
          drop();
          next();
        }
      };
    },
  };
}
