import { MAX_INPUT_BYTES } from './limits.ts';
import { inMacApp, macIncoming } from './native.ts';

export const SHARED_CACHE = 'carrylet-shared';

interface LaunchQueue {
  setConsumer(
    consumer: (launch: { files: { getFile(): Promise<File> }[] }) => void,
  ): void;
}

/** Text shared to the installed app, or a file it was asked to open. */
export function receive(onText: (text: string) => void): void {
  if (inMacApp()) {
    void macIncoming().then((found) => {
      if (found) onText(found.text);
    });
  }
  const address = new URL(location.href);
  if (address.searchParams.has('shared')) {
    history.replaceState(null, '', address.pathname);
    void (async () => {
      const cache = await caches.open(SHARED_CACHE);
      const found = await cache.match('/shared');
      // Read once, then gone.
      await cache.delete('/shared');
      const text = await found?.text();
      if (text) onText(text);
    })().catch(() => {});
  }
  const queue = (window as { launchQueue?: LaunchQueue }).launchQueue;
  queue?.setConsumer(async ({ files }) => {
    const file = await files[0]?.getFile();
    if (file && file.size <= MAX_INPUT_BYTES) onText(await file.text());
  });
}
