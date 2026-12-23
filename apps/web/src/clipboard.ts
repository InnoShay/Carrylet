import { count } from './counting.ts';
import { inMacApp, macRead, macWrite, macWriteImage } from './native.ts';
/** `aside` marks a copy of something other than the result, which is never pasted for you. */
export async function copy(text: string, html?: string, aside = false): Promise<boolean> {
  try {
    if (inMacApp()) {
      if (!(await macWrite(text, html, aside))) return false;
    } else if (html !== undefined && 'ClipboardItem' in window) {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/plain': new Blob([text], { type: 'text/plain' }),
          'text/html': new Blob([html], { type: 'text/html' }),
        }),
      ]);
    } else {
      await navigator.clipboard.writeText(text);
    }
    count('copy');
    return true;
  } catch {
    return false;
  }
}

export async function pasteFromClipboard(): Promise<{
  text: string;
  html?: string;
} | null> {
  try {
    if (inMacApp()) return await macRead();
    if (!navigator.clipboard.read) return { text: await navigator.clipboard.readText() };
    const [item] = await navigator.clipboard.read();
    if (!item) return null;
    const of = async (type: string) =>
      item.types.includes(type) ? await (await item.getType(type)).text() : undefined;
    const html = await of('text/html');
    const text = (await of('text/plain')) ?? '';
    return html === undefined ? { text } : { text, html };
  } catch {
    return null;
  }
}

/** Puts a picture on the clipboard. It throws if that is not allowed. */
export async function copyImage(image: Blob): Promise<void> {
  if (!inMacApp()) {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': image })]);
  } else if (!(await macWriteImage(image))) {
    throw new Error('The picture was not copied.');
  }
}

/** For when the browser will not copy: the person presses the keys themselves. */
export function selectAll(element: HTMLElement | null): void {
  if (!element) return;
  getSelection()?.selectAllChildren(element);
}

export function download(name: string, text: string, type: string): void {
  const address = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = address;
  link.download = name;
  link.click();
  count('download');
  setTimeout(() => URL.revokeObjectURL(address), 1000);
}
