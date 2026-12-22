import { tallPages } from '@carrylet/engine/shelf';
import { convertData, type DataFormat } from '@carrylet/files/data';
import {
  markdownBlocks,
  markdownToHtml,
  readDocx,
  type TextFormat,
  writeBlocks,
} from '@carrylet/files/documents';
import { blocksToDocx } from '@carrylet/files/docx-write';
import { FileProblem } from '@carrylet/files/errors';
import { isPicture, jpegTurn, type Kind } from '@carrylet/files/kinds';
import { mergeCsv, mergeJson, mergeMarkdown, mergeText } from '@carrylet/files/merge';
import { outputName, unique } from '@carrylet/files/names';
import { mergePdfs, picturesToPdf } from '@carrylet/files/pdf';
import { type Entry, makeZip, openZip } from '@carrylet/files/zip';
import type { MediaType } from './media.ts';
import {
  canvasOf,
  convertPicture,
  openPicture,
  type PictureType,
  textPages,
  writePicture,
} from './pictures.ts';
import { qpdf } from './qpdf.ts';
import type { Level, Outcome, Settings, Source } from './types.ts';

const SAME = 'This is as small as we can make it. Your file is unchanged.';
const QUALITY: Record<Level, number> = { light: 0.9, balanced: 0.75, small: 0.55 };
const SCALE: Record<Level, number> = { light: 2.5, balanced: 2, small: 1.3 };

// At the Small level big photos also get fewer pixels.
const SMALL_SIDE = 1536;

const blobOf = (bytes: Uint8Array | string, type: string) =>
  new Blob([typeof bytes === 'string' ? bytes : new Uint8Array(bytes)], { type });
const bytesOf = async (file: Blob) => new Uint8Array(await file.arrayBuffer());
const pdfBlob = (bytes: Uint8Array) => blobOf(bytes, 'application/pdf');

interface Task {
  settings: Settings;
  signal: AbortSignal;
  progress: (done: number) => void;
  notes: string[];
}

/** A smaller file, or none when the original cannot be beaten. */
function onlyIfSmaller(source: Source, made: Blob, name: string, task: Task): Entry[] {
  if (made.size < source.file.size) return [{ name, blob: made }];
  task.notes.push(`${source.file.name}: ${SAME}`);
  return [];
}

async function pdfPictures(source: Source, type: 'png' | 'jpg', task: Task) {
  const { drawPages } = await import('./pdf-pages.ts');
  const pages = await drawPages(
    source.file,
    type,
    SCALE[task.settings.level],
    0.92,
    task.signal,
    task.progress,
  );
  return pages.map(({ blob }, i) => ({
    name: outputName(source.file.name, type, `page ${i + 1}`),
    blob,
  }));
}

/** One file in, its results out. */
async function one(id: string, source: Source, task: Task): Promise<Entry[]> {
  const { file, kind } = source;
  const { settings, signal } = task;
  const named = (extension: string, blob: Blob, what = ''): Entry[] => [
    { name: outputName(file.name, extension, what), blob },
  ];
  const quality = QUALITY[settings.level];
  switch (id) {
    case 'to-png':
    case 'to-jpg':
    case 'to-webp':
    case 'to-avif': {
      const to = id.slice(3) as PictureType;
      return named(to, await convertPicture(file, kind, to, 0.92));
    }
    case 'to-pdf':
      try {
        return named('pdf', pdfBlob(await picturesToPdf([await forPdf(source)])));
      } catch (cause) {
        if (cause instanceof FileProblem) throw cause;
        throw new FileProblem('This picture could not be opened.');
      }
    case 'shrink-picture': {
      // PNG cannot lose quality, so only a fresh save is tried.
      const to = kind as PictureType;
      const side = settings.level === 'small' ? SMALL_SIDE : undefined;
      let shrunk = false;
      const made = await convertPicture(file, kind, to, quality, side, () => {
        shrunk = true;
      });
      if (shrunk && made.size < file.size)
        task.notes.push(`${file.name}: the shorter side is now ${side} pixels.`);
      return onlyIfSmaller(source, made, outputName(file.name, to, 'compressed'), task);
    }
    case 'pdf-png':
      return pdfPictures(source, 'png', task);
    case 'pdf-jpg':
      return pdfPictures(source, 'jpg', task);
    case 'pdf-text':
    case 'pdf-markdown':
    case 'pdf-docx': {
      const { pdfText } = await import('./pdf-pages.ts');
      const text = await pdfText(file, id !== 'pdf-text', signal);
      if (id === 'pdf-text') return named('txt', blobOf(text, 'text/plain'));
      if (id === 'pdf-markdown') return named('md', blobOf(text, 'text/markdown'));
      return named('docx', await blocksToDocx(markdownBlocks(text)));
    }
    case 'pdf-tidy': {
      const made = await qpdf(
        { op: 'tidy', pdf: await bytesOf(file), password: '' },
        signal,
      );
      const name = outputName(file.name, 'pdf', 'compressed');
      return onlyIfSmaller(source, pdfBlob(made), name, task);
    }
    case 'pdf-smallest': {
      const { drawPages } = await import('./pdf-pages.ts');
      const scale = settings.level === 'small' ? 1 : SCALE[settings.level] - 0.5;
      const pages = await drawPages(file, 'jpg', scale, quality, signal, task.progress);
      const pictures = await Promise.all(
        pages.map(async ({ blob, width, height }) => ({
          bytes: await bytesOf(blob),
          type: 'jpg' as const,
          size: [width, height] as [number, number],
        })),
      );
      const name = outputName(file.name, 'pdf', 'compressed');
      return onlyIfSmaller(source, pdfBlob(await picturesToPdf(pictures)), name, task);
    }
    case 'docx-html':
    case 'docx-markdown':
    case 'docx-text': {
      const to = id.slice(5) as TextFormat;
      const extension = { html: 'html', markdown: 'md', text: 'txt' }[to];
      const blocks = await readDocx(await bytesOf(file));
      return named(extension, blobOf(writeBlocks(blocks, to, file.name), 'text/plain'));
    }
    case 'md-html':
      return named(
        'html',
        blobOf(markdownToHtml(await file.text(), file.name), 'text/html'),
      );
    case 'md-docx':
      return named('docx', await blocksToDocx(markdownBlocks(await file.text())));
    case 'csv-json':
    case 'csv-yaml':
    case 'csv-markdown':
    case 'json-csv':
    case 'json-yaml':
    case 'json-markdown':
    case 'yaml-json':
    case 'yaml-csv':
    case 'yaml-markdown': {
      const [from, to] = id.split('-') as [DataFormat, DataFormat];
      const extension = to === 'markdown' ? 'md' : to;
      return named(
        extension,
        blobOf(convertData(await file.text(), from, to), 'text/plain'),
      );
    }
    case 'to-mp3':
    case 'to-wav':
    case 'to-m4a':
    case 'to-mp4':
    case 'to-webm':
    case 'shrink-audio':
    case 'shrink-video': {
      const shrink = id.startsWith('shrink');
      const to = (
        id === 'shrink-audio' ? 'mp3' : id === 'shrink-video' ? 'mp4' : id.slice(3)
      ) as MediaType;
      const { convertMedia } = await import('./media.ts');
      const level = shrink ? settings.level : 'light';
      const made = await convertMedia(file, to, level, signal, task.progress);
      if (!shrink) return named(to, made);
      return onlyIfSmaller(source, made, outputName(file.name, to, 'compressed'), task);
    }
    case 'lock-pdf':
    case 'unlock-pdf': {
      const op = id === 'lock-pdf' ? 'lock' : 'unlock';
      const made = await qpdf(
        { op, pdf: await bytesOf(file), password: settings.password },
        signal,
      );
      return named('pdf', pdfBlob(made), `${op}ed`);
    }
    default:
      throw new FileProblem('That is not something this page can do.');
  }
}

async function tallPicture(sources: Source[], signal: AbortSignal): Promise<Entry[]> {
  const bitmaps: ImageBitmap[] = [];
  try {
    for (const { file, kind } of sources) {
      signal.throwIfAborted();
      bitmaps.push(await openPicture(file, kind));
    }
    const entries: Entry[] = [];
    for (const [number, page] of tallPages(bitmaps).entries()) {
      const { canvas, context } = canvasOf(page.width, page.height, false);
      for (const item of page.items) {
        const bitmap = bitmaps[item.index];
        if (bitmap) context.drawImage(bitmap, item.x, item.y, item.width, item.height);
      }
      entries.push({
        name: number === 0 ? 'joined.png' : `joined ${number + 1}.png`,
        blob: await writePicture(canvas, 'png', 1),
      });
    }
    return entries;
  } finally {
    for (const bitmap of bitmaps) bitmap.close();
  }
}

/** A picture in a form that a PDF can hold, the right way up. */
async function forPdf({ file, kind }: Source) {
  if (kind === 'jpg' || kind === 'png') {
    const bytes = await bytesOf(file);
    // Kept byte for byte, unless a PDF would show it lying on its side.
    if (kind === 'png' || jpegTurn(bytes) === 1) return { bytes, type: kind };
  }
  const made = await convertPicture(file, kind, 'png', 1);
  return { bytes: await bytesOf(made), type: 'png' as const };
}

async function mixedPdf(sources: Source[], signal: AbortSignal): Promise<Entry[]> {
  const parts: { name: string; bytes: Uint8Array }[] = [];
  for (const source of sources) {
    signal.throwIfAborted();
    const { name } = source.file;
    if (source.kind === 'pdf') parts.push({ name, bytes: await bytesOf(source.file) });
    else if (isPicture(source.kind)) {
      parts.push({ name, bytes: await picturesToPdf([await forPdf(source)]) });
    } else {
      const pages = await textPages(await source.file.text());
      const pictures = await Promise.all(
        pages.map(async (page) => ({ bytes: await bytesOf(page), type: 'png' as const })),
      );
      parts.push({ name, bytes: await picturesToPdf(pictures) });
    }
  }
  return [{ name: 'joined.pdf', blob: pdfBlob((await mergePdfs(parts)).bytes) }];
}

/** Many files in, one result out. Returns undefined for a job done file by file. */
async function many(id: string, sources: Source[], task: Task, outcome: Outcome) {
  const { settings, signal } = task;
  const texts = () =>
    Promise.all(
      sources.map(async ({ file }) => ({ name: file.name, text: await file.text() })),
    );
  const text = (name: string, content: string) => [
    { name, blob: blobOf(content, 'text/plain') },
  ];
  const entries = sources.map(({ file }) => ({ name: file.name, blob: file }));
  const names = unique(entries.map((entry) => entry.name));
  const distinct = entries.map((entry, i) => ({
    ...entry,
    name: names[i] ?? entry.name,
  }));
  const zipName = (what: string) => {
    const [only, ...rest] = sources;
    return only && rest.length === 0
      ? outputName(only.file.name, 'zip', what)
      : `${what}.zip`;
  };
  switch (id) {
    case 'zip':
      return [
        { name: zipName('compressed'), blob: await makeZip(distinct, undefined, signal) },
      ];
    case 'lock-zip':
      return [
        {
          name: zipName('locked'),
          blob: await makeZip(distinct, settings.password, signal),
        },
      ];
    case 'unlock-zip': {
      const [archive] = sources;
      if (!archive) return [];
      const opened = await openZip(archive.file, settings.password || undefined, signal);
      // A download cannot make folders, so the path becomes part of the name.
      return opened.map(({ name, blob }) => ({
        name: name.replace(/[\\/]+/g, ' - '),
        blob,
      }));
    }
    case 'merge-pdf': {
      const files = await Promise.all(
        sources.map(async ({ file }) => ({
          name: file.name,
          bytes: await bytesOf(file),
        })),
      );
      const { bytes, pages } = await mergePdfs(files);
      outcome.notes.push(`${pages} pages.`);
      return [{ name: 'joined.pdf', blob: pdfBlob(bytes) }];
    }
    case 'merge-pictures-pdf': {
      const pictures = [];
      for (const source of sources) {
        signal.throwIfAborted();
        pictures.push(await forPdf(source));
      }
      return [{ name: 'joined.pdf', blob: pdfBlob(await picturesToPdf(pictures)) }];
    }
    case 'merge-tall':
      return tallPicture(sources, signal);
    case 'merge-mixed':
      return mixedPdf(sources, signal);
    case 'merge-text':
      return text('joined.txt', mergeText(await texts()));
    case 'merge-markdown':
      return text('joined.md', mergeMarkdown(await texts(), settings));
    case 'merge-csv': {
      const merged = mergeCsv(await texts());
      outcome.notes.push(...merged.mismatches);
      return text('joined.csv', merged.text);
    }
    case 'merge-json': {
      const merged = mergeJson(await texts(), settings.picks);
      outcome.clashes = merged.clashes;
      return text('joined.json', merged.text);
    }
    default:
      return undefined;
  }
}

export async function runJob(
  id: string,
  sources: Source[],
  settings: Settings,
  signal: AbortSignal,
  progress: (done: number) => void,
): Promise<Outcome> {
  const outcome: Outcome = { outputs: [], notes: [], clashes: [] };
  const task: Task = { settings, signal, progress, notes: outcome.notes };
  if (id === 'md-pdf') {
    const [first] = sources;
    if (first) outcome.print = markdownToHtml(await first.file.text(), first.file.name);
    return outcome;
  }
  const joined = await many(id, sources, task, outcome);
  if (joined) {
    signal.throwIfAborted();
    outcome.outputs = joined;
    return outcome;
  }
  for (const [i, source] of sources.entries()) {
    signal.throwIfAborted();
    const within = (done: number) => progress((i + done) / sources.length);
    try {
      outcome.outputs.push(...(await one(id, source, { ...task, progress: within })));
    } catch (error) {
      if (signal.aborted) throw error;
      // One file that fails does not stop the rest.
      const why =
        error instanceof FileProblem ? error.message : 'This file could not be done.';
      outcome.notes.push(`${source.file.name}: ${why}`);
    }
    within(1);
  }
  const names = unique(outcome.outputs.map((output) => output.name));
  outcome.outputs = outcome.outputs.map((output, i) => ({
    ...output,
    name: names[i] ?? output.name,
  }));
  return outcome;
}
