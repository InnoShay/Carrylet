import { FileProblem } from '@carrylet/files/errors';
import type { QpdfReply, QpdfRequest } from './qpdf.worker.ts';

/** Its own thread, so that the page stays usable and Cancel can stop it at once. */
export function qpdf(request: QpdfRequest, signal: AbortSignal): Promise<Uint8Array> {
  signal.throwIfAborted();
  const worker = new Worker(new URL('./qpdf.worker.ts', import.meta.url), {
    type: 'module',
  });
  return new Promise<Uint8Array>((done, fail) => {
    signal.addEventListener('abort', () => fail(signal.reason), { once: true });
    worker.onmessage = ({ data }: MessageEvent<QpdfReply>) => {
      if ('pdf' in data) done(data.pdf);
      else fail(new FileProblem(data.problem));
    };
    worker.onerror = () => fail(new FileProblem('This PDF could not be worked on.'));
    worker.postMessage(request);
  }).finally(() => worker.terminate());
}
