import { PDFDocument } from '@cantoo/pdf-lib';
import { FileProblem } from './errors.ts';

export interface Picture {
  bytes: Uint8Array;
  type: 'png' | 'jpg';
  /** The page's size in points, when it is not the picture's own. */
  size?: [number, number];
}

/** One page for each picture, at the picture's own shape. */
export async function picturesToPdf(pictures: Picture[]): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  for (const picture of pictures) {
    const image =
      picture.type === 'png'
        ? await pdf.embedPng(picture.bytes)
        : await pdf.embedJpg(picture.bytes);
    // Screen pixels are three quarters of a point.
    const size = picture.size
      ? { width: picture.size[0], height: picture.size[1] }
      : image.scale(0.75);
    pdf.addPage([size.width, size.height]).drawImage(image, { x: 0, y: 0, ...size });
  }
  return pdf.save();
}

export interface Named {
  name: string;
  bytes: Uint8Array;
}

async function open({ name, bytes }: Named): Promise<PDFDocument> {
  try {
    return await PDFDocument.load(bytes);
  } catch (cause) {
    const locked = cause instanceof Error && /encrypt|password/i.test(cause.message);
    throw new FileProblem(
      locked
        ? `${name} has a password. Unlock it first.`
        : `${name} could not be read as a PDF.`,
    );
  }
}

/** Every page of every file, in order. */
export async function mergePdfs(
  files: Named[],
): Promise<{ bytes: Uint8Array; pages: number }> {
  const merged = await PDFDocument.create();
  for (const file of files) {
    const source = await open(file);
    const pages = await merged.copyPages(source, source.getPageIndices());
    for (const page of pages) merged.addPage(page);
  }
  return { bytes: await merged.save(), pages: merged.getPageCount() };
}
