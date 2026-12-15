/** Keeps the site usable without a connection, and waits to be asked before changing. */
const waiting = new Set<(apply: () => void) => void>();
let ready: (() => void) | undefined;

export function onUpdateReady(listener: (apply: () => void) => void): () => void {
  waiting.add(listener);
  if (ready) listener(ready);
  return () => waiting.delete(listener);
}

export async function registerOffline(): Promise<void> {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  try {
    const registration = await navigator.serviceWorker.register('/sw.js');
    let asked = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (asked) location.reload();
    });
    const offer = (worker: ServiceWorker) => {
      ready = () => {
        asked = true;
        worker.postMessage('activate');
      };
      for (const listener of waiting) listener(ready);
    };
    // The first install has nothing to replace, so there is nothing to ask.
    const watch = (worker: ServiceWorker | null) => {
      worker?.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller)
          offer(worker);
      });
    };
    if (registration.waiting && navigator.serviceWorker.controller)
      offer(registration.waiting);
    watch(registration.installing);
    registration.addEventListener('updatefound', () => watch(registration.installing));
  } catch {
    // Storage can be blocked. The site then simply needs a connection.
  }
}
