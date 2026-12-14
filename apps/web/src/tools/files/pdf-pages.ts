import { FileProblem } from '@carrylet/files/errors';
import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

GlobalWorkerOptions.workerSrc = workerUrl;

type Document = Awaited<ReturnType<typeof getDocument>['promise']>;
type Page = Awaited<ReturnType<Document['getPage']>>;

async function withPages<T>(
  file: Blob,
  signal: AbortSignal,
  work: (page: Page, number: number, total: number) => Promise<T>,
): Promise<T[]> {
  const task = getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    cMapUrl: '/pdfjs/cmaps/',
    cMapPacked: true,
    standardFontDataUrl: '/pdfjs/standard_fonts/',
    wasmUrl: '/pdfjs/wasm/',
  });
  try {
    const pdf = await task.promise.catch((cause: Error) => {
      throw new FileProblem(
        cause.name === 'PasswordException'
          ? 'This PDF has a password. Unlock it first.'
          : 'This PDF could not be read. It may be damaged.',
      );
    });
    const results: T[] = [];
    for (let number = 1; number <= pdf.numPages; number++) {
      signal.throwIfAborted();
      const page = await pdf.getPage(number);
      results.push(await work(page, number, pdf.numPages));
      page.cleanup();
    }
    return results;
  } finally {
    await task.destroy();
  }
}

export interface Drawn {
  blob: Blob;
  /** The page's own size in points. */
  width: number;
  height: number;
}

export const drawPages = (
  file: Blob,
  type: 'png' | 'jpg',
  scale: number,
  quality: number,
  signal: AbortSignal,
  progress: (done: number) => void,
): Promise<Drawn[]> =>
  withPages(file, signal, async (page, number, total) => {
    const size = page.getViewport({ scale: 1 });
    // A poster-sized page is drawn smaller rather than failing.
    const fitted = Math.min(scale, Math.sqrt(40_000_000 / (size.width * size.height)));
    const viewport = page.getViewport({ scale: fitted });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    await page.render({ canvas, viewport }).promise;
    const blob = await new Promise<Blob | null>((done) =>
      canvas.toBlob(done, type === 'png' ? 'image/png' : 'image/jpeg', quality),
    );
    if (!blob) throw new FileProblem('A page could not be drawn.');
    progress(number / total);
    return { blob, width: size.width, height: size.height };
  });

interface Line {
  text: string;
  size: number;
  y: number;
}

async function linesOf(page: Page): Promise<Line[]> {
  const { items } = await page.getTextContent();
  const lines: Line[] = [];
  let line: Line = { text: '', size: 0, y: 0 };
  for (const item of items) {
    if (!('str' in item)) continue;
    if (!line.text.trim()) line.y = item.transform[5] as number;
    line.text += item.str;
    if (item.str.trim()) line.size = Math.max(line.size, item.height);
    if (item.hasEOL) {
      if (line.text.trim()) lines.push(line);
      line = { text: '', size: 0, y: 0 };
    }
  }
  if (line.text.trim()) lines.push(line);
  return lines;
}

/** The words of a PDF, plainly or with headings and lists guessed from their sizes. */
export async function pdfText(
  file: Blob,
  markdown: boolean,
  signal: AbortSignal,
): Promise<string> {
  const pages = await withPages(file, signal, linesOf);
  const sizes = pages
    .flat()
    .map((line) => line.size)
    .sort((a, b) => a - b);
  const usual = sizes[Math.floor(sizes.length / 2)] ?? 0;
  if (sizes.length === 0) {
    throw new FileProblem('There is no text in this PDF. It may be a scan.');
  }
  const written = pages.map((lines) => {
    let previous: Line | undefined;
    let out = '';
    for (const line of lines) {
      let text = line.text.trim();
      if (markdown) {
        if (line.size > usual * 1.6) text = `# ${text}`;
        else if (line.size > usual * 1.25) text = `## ${text}`;
        else text = text.replace(/^[•◦▪‣]\s*/, '- ');
      }
      // A wider gap than a line's own height starts a new paragraph.
      const gap = previous ? previous.y - line.y : 0;
      const apart = gap > line.size * 1.8 || (markdown && text.startsWith('#'));
      out += previous ? `${apart || previous.text.startsWith('#') ? '\n\n' : '\n'}` : '';
      out += text;
      previous = { ...line, text };
    }
    return out;
  });
  return `${written.filter(Boolean).join('\n\n')}\n`;
}
