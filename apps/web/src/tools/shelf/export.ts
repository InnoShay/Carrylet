import {
  captionList,
  fileName,
  gridPages,
  type Page,
  tallPages,
} from '@carrylet/engine/shelf';
import type { KeptSet, KeptShot } from './store.ts';

const png = (canvas: HTMLCanvasElement): Promise<Blob> =>
  new Promise((done, failed) => {
    canvas.toBlob(
      (blob) => (blob ? done(blob) : failed(new Error('No picture was made'))),
      'image/png',
    );
  });

/** A number in the top left corner, sized to the picture. */
function stamp(
  context: CanvasRenderingContext2D,
  number: number,
  x: number,
  y: number,
  width: number,
) {
  const radius = Math.max(10, Math.min(48, width / 30));
  context.beginPath();
  context.arc(x + radius * 1.5, y + radius * 1.5, radius, 0, Math.PI * 2);
  context.fillStyle = '#2f45e0';
  context.fill();
  context.fillStyle = '#fff';
  context.font = `700 ${radius}px system-ui, sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(String(number), x + radius * 1.5, y + radius * 1.55);
}

async function draw(shots: KeptShot[], page: Page, stamps: boolean): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = page.width;
  canvas.height = page.height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No drawing surface');
  for (const { index, x, y, width, height } of page.items) {
    const shot = shots[index];
    if (!shot) continue;
    const bitmap = await createImageBitmap(shot.image);
    context.drawImage(bitmap, x, y, width, height);
    bitmap.close();
    if (stamps) stamp(context, index + 1, x, y, width);
  }
  return png(canvas);
}

/** One shot as a PNG, numbered if asked. */
export const single = (shot: KeptShot, number: number | undefined): Promise<Blob> => {
  const { width, height } = shot;
  const page = { width, height, items: [{ index: 0, x: 0, y: 0, width, height }] };
  if (number === undefined) return draw([shot], page, false);
  return draw([shot], page, false).then(async (plain) => {
    const bitmap = await createImageBitmap(plain);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('No drawing surface');
    context.drawImage(bitmap, 0, 0);
    stamp(context, number, 0, 0, width);
    return png(canvas);
  });
};

export interface Made {
  name: string;
  file: Blob;
}

async function joined(
  set: KeptSet,
  stamps: boolean,
  layout: typeof tallPages,
  shape: 'tall' | 'grid',
): Promise<Made[]> {
  const pages = layout(set.shots);
  const made: Made[] = [];
  for (const [i, page] of pages.entries()) {
    made.push({
      // A number is needed only when the set would not fit in one picture.
      name:
        pages.length === 1
          ? whole(set, 'png').replace(/\.png$/, `-${shape}.png`)
          : fileName(set.name, i, 'png').replace(/(-\d+\.png)$/, `-${shape}$1`),
      file: await draw(set.shots, page, stamps),
    });
  }
  return made;
}

export const tall = (set: KeptSet, stamps: boolean) =>
  joined(set, stamps, tallPages, 'tall');
export const grid = (set: KeptSet, stamps: boolean) =>
  joined(set, stamps, gridPages, 'grid');

const each = (set: KeptSet, stamps: boolean) =>
  Promise.all(
    set.shots.map(async (shot, i) => ({
      name: fileName(set.name, i, 'png'),
      file: await single(shot, stamps ? i + 1 : undefined),
    })),
  );

const whole = (set: KeptSet, extension: string) =>
  fileName(set.name, 0, extension).replace(`-01.${extension}`, `.${extension}`);

/** One page for each shot, at the shot's own shape. */
export async function pdf(set: KeptSet, stamps: boolean): Promise<Made[]> {
  const { PDFDocument } = await import('@cantoo/pdf-lib');
  const document = await PDFDocument.create();
  for (const { file } of await each(set, stamps)) {
    const image = await document.embedPng(await file.arrayBuffer());
    // Screen pixels are three quarters of a point.
    const { width, height } = image.scale(0.75);
    document.addPage([width, height]).drawImage(image, { x: 0, y: 0, width, height });
  }
  const bytes = await document.save();
  return [
    {
      name: whole(set, 'pdf'),
      file: new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }),
    },
  ];
}

export async function zip(set: KeptSet, stamps: boolean): Promise<Made[]> {
  const { BlobReader, BlobWriter, TextReader, ZipWriter } = await import(
    '@zip.js/zip.js'
  );
  const writer = new ZipWriter(new BlobWriter('application/zip'), {
    // The site's policy keeps scripts to its own files.
    useWebWorkers: false,
  });
  for (const { name, file } of await each(set, stamps))
    await writer.add(name, new BlobReader(file));
  const captions = captionList(set.shots);
  if (captions) await writer.add('captions.txt', new TextReader(captions));
  return [{ name: whole(set, 'zip'), file: await writer.close() }];
}
