import { count } from './counting.ts';
export async function copy(text: string, html?: string): Promise<boolean> {
  try {
    if (html !== undefined && 'ClipboardItem' in window) {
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
