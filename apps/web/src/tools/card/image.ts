import { toBlob } from 'html-to-image';
import { SIZES, type SizeName } from './layout.ts';

/** True when every sampled point is the same, which means nothing was drawn. */
async function blank(image: Blob): Promise<boolean> {
  const bitmap = await createImageBitmap(image);
  const canvas = document.createElement('canvas');
  canvas.width = 48;
  canvas.height = 48;
  const context = canvas.getContext('2d');
  if (!context) return false;
  context.drawImage(bitmap, 0, 0, 48, 48);
  const data = context.getImageData(0, 0, 48, 48).data;
  return data.every((value, i) => value === data[i % 4]);
}

const asData = async (address: string) => {
  const file = await (await fetch(address)).blob();
  return new Promise<string>((done, failed) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result));
    reader.onerror = () => failed(reader.error);
    reader.readAsDataURL(file);
  });
};

/**
 * The site's own fonts, written into the picture. The library's way of finding
 * them is stopped by the content security policy, which stays as it is.
 */
async function fontStyles(): Promise<string> {
  const rules: Promise<string>[] = [];
  for (const sheet of document.styleSheets) {
    for (const rule of sheet.cssRules) {
      if (!(rule instanceof CSSFontFaceRule)) continue;
      const address = /url\("?([^")]+)"?\)/.exec(rule.cssText)?.[1];
      if (!address) continue;
      const full = new URL(address, sheet.href ?? location.href).href;
      rules.push(asData(full).then((data) => rule.cssText.replace(address, data)));
    }
  }
  return (await Promise.all(rules)).join('\n');
}

let fonts: Promise<string> | undefined;

/** The slide as a PNG at its exact size, or undefined if the browser drew nothing. */
export async function pictureOf(
  node: HTMLElement,
  size: SizeName,
): Promise<Blob | undefined> {
  await document.fonts.ready;
  fonts ??= fontStyles().catch(() => {
    // Tried again next time; this picture uses the device's own fonts.
    fonts = undefined;
    return '';
  });
  const fontEmbedCSS = await fonts;
  // Some browsers leave the first drawing empty while fonts load, so it may take two.
  for (let attempt = 0; attempt < 2; attempt++) {
    const image = await toBlob(node, { ...SIZES[size], pixelRatio: 1, fontEmbedCSS });
    if (image && !(await blank(image))) return image;
  }
  return undefined;
}

export function save(image: Blob, name: string): void {
  const address = URL.createObjectURL(image);
  const link = document.createElement('a');
  link.href = address;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(address), 1000);
}
