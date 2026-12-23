/** Inside the Mac app, the app itself handles the clipboard. */
interface Handler {
  postMessage(message: unknown): Promise<unknown>;
}

const handler = (): Handler | undefined =>
  (globalThis as { webkit?: { messageHandlers?: { carrylet?: Handler } } }).webkit
    ?.messageHandlers?.carrylet;

export const inMacApp = (): boolean => handler() !== undefined;

const textOf = (reply: unknown): { text: string; html?: string } | null => {
  const { text, html } = (reply ?? {}) as { text?: unknown; html?: unknown };
  if (typeof text !== 'string') return null;
  return typeof html === 'string' ? { text, html } : { text };
};

export const macRead = async () =>
  textOf(await handler()?.postMessage({ type: 'readClipboard' }));

/** Text the app was holding for the tool that has just opened. */
export const macIncoming = async () =>
  textOf(await handler()?.postMessage({ type: 'incoming' }));

export async function macWrite(
  text: string,
  html?: string,
  aside = false,
): Promise<boolean> {
  const message = {
    type: 'writeClipboard',
    text,
    ...(html !== undefined && { html }),
    ...(aside && { aside }),
  };
  return (await handler()?.postMessage(message)) === true;
}

export async function macWriteImage(image: Blob): Promise<boolean> {
  const bytes = new Uint8Array(await image.arrayBuffer());
  let binary = '';
  // In slices: a whole picture is too many arguments for one call.
  for (let at = 0; at < bytes.length; at += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return (
    (await handler()?.postMessage({ type: 'writeImage', png: btoa(binary) })) === true
  );
}
