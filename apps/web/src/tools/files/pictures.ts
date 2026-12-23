import { FileProblem } from '@carrylet/files/errors';
import { shrunkSize } from '@carrylet/files/fit';
import type { Kind } from '@carrylet/files/kinds';

export type PictureType = 'png' | 'jpg' | 'webp' | 'avif';

/** Larger pictures than this can take the whole tab down. */
const MAX_PIXELS = 100_000_000;

const checked = (bitmap: ImageBitmap): ImageBitmap => {
  if (bitmap.width * bitmap.height <= MAX_PIXELS) return bitmap;
  bitmap.close();
  throw new FileProblem('This picture is too large to work on here.');
};

/** A drawing shown as a picture runs no scripts and loads nothing from outside. */
async function drawing(file: Blob): Promise<ImageBitmap> {
  const address = URL.createObjectURL(new Blob([file], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    image.src = address;
    await image.decode();
    const width = image.naturalWidth || 1024;
    const height = image.naturalHeight || 1024;
    return await createImageBitmap(image, { resizeWidth: width, resizeHeight: height });
  } finally {
    URL.revokeObjectURL(address);
  }
}

export async function openPicture(file: Blob, kind: Kind): Promise<ImageBitmap> {
  try {
    if (kind === 'svg') return checked(await drawing(file));
    try {
      return checked(await createImageBitmap(file));
    } catch (cause) {
      if (kind !== 'heic') throw cause;
      // Loaded only here, for browsers that cannot open HEIC themselves.
      const { heicTo } = await import('heic-to/csp');
      return checked(await heicTo({ blob: file, type: 'bitmap' }));
    }
  } catch (cause) {
    if (cause instanceof FileProblem) throw cause;
    throw new FileProblem('This picture could not be opened.');
  }
}

export function canvasOf(width: number, height: number, white: boolean) {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d');
  if (!context) throw new FileProblem('This picture is too large to work on here.');
  if (white) {
    context.fillStyle = '#fff';
    context.fillRect(0, 0, width, height);
  }
  return { canvas, context };
}

/** Drawn afresh, so no hidden details from the original travel with it. */
export async function writePicture(
  canvas: OffscreenCanvas,
  type: PictureType,
  quality: number,
): Promise<Blob> {
  if (type === 'png') return canvas.convertToBlob({ type: 'image/png' });
  if (type === 'jpg') return canvas.convertToBlob({ type: 'image/jpeg', quality });
  const context = canvas.getContext('2d');
  if (!context) throw new FileProblem('This picture is too large to work on here.');
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  if (type === 'webp') {
    const { default: encode } = await import('@jsquash/webp/encode');
    return new Blob([await encode(pixels, { quality: quality * 100 })], {
      type: 'image/webp',
    });
  }
  const { default: encode } = await import('@jsquash/avif/encode');
  // AVIF holds up at much lower numbers than the others.
  return new Blob([await encode(pixels, { quality: Math.round(quality * 75) })], {
    type: 'image/avif',
  });
}

export async function convertPicture(
  file: Blob,
  kind: Kind,
  to: PictureType,
  quality: number,
  side = Number.POSITIVE_INFINITY,
  shrunk?: () => void,
): Promise<Blob> {
  const bitmap = await openPicture(file, kind);
  try {
    const { width, height } = shrunkSize(bitmap.width, bitmap.height, side);
    if (width < bitmap.width || height < bitmap.height) shrunk?.();
    const { canvas, context } = canvasOf(width, height, to === 'jpg');
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, width, height);
    return await writePicture(canvas, to, quality);
  } finally {
    bitmap.close();
  }
}

const PAGE = { width: 1240, height: 1754, margin: 100, size: 26, line: 40 };

/** Text drawn as pages, so that any script shows as the device would show it. */
export async function textPages(text: string): Promise<Blob[]> {
  const space = PAGE.width - 2 * PAGE.margin;
  const measure = canvasOf(1, 1, false).context;
  const font = `${PAGE.size}px ui-monospace, Menlo, monospace`;
  measure.font = font;
  const lines: string[] = [];
  for (const source of text.replace(/\t/g, '    ').split(/\r?\n/)) {
    let line = '';
    let width = 0;
    for (const mark of source) {
      const next = measure.measureText(mark).width;
      if (width + next > space && line) {
        lines.push(line);
        line = '';
        width = 0;
      }
      line += mark;
      width += next;
    }
    lines.push(line);
  }
  const each = Math.floor((PAGE.height - 2 * PAGE.margin) / PAGE.line);
  if (lines.length > each * 200) {
    throw new FileProblem('This text is too long to put on pages here.');
  }
  const pages: Blob[] = [];
  for (let start = 0; start < lines.length; start += each) {
    const { canvas, context } = canvasOf(PAGE.width, PAGE.height, true);
    context.font = font;
    context.fillStyle = '#161821';
    for (const [i, line] of lines.slice(start, start + each).entries()) {
      context.fillText(line, PAGE.margin, PAGE.margin + PAGE.size + i * PAGE.line);
    }
    pages.push(await writePicture(canvas, 'png', 1));
  }
  return pages;
}
