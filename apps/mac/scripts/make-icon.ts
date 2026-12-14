// Draws the Mac app icon at every size. Run by hand when it changes.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const out = new URL('../Resources/Assets.xcassets/', import.meta.url).pathname;
mkdirSync(`${out}AppIcon.appiconset`, { recursive: true });
const info = { author: 'xcode', version: 1 };

// A Mac icon keeps a margin round its rounded square.
const icon = (size: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024"><rect x="100" y="100" width="824" height="824" rx="185" fill="#0c0e1a"/><svg x="215" y="215" width="594" height="594" viewBox="0 0 32 32"><rect x="9" y="4" width="14" height="13" rx="4.5" fill="#e0a526"/><path d="M4 15.5c0 8 4 12.500 12 12.500s12-4.500 12-12.500" fill="none" stroke="#eef0fb" stroke-width="3.400" stroke-linecap="round"/></svg></svg>`;

const browser = await chromium.launch();
const view = await browser.newPage();
const images = [];
for (const points of [16, 32, 128, 256, 512]) {
  for (const scale of [1, 2]) {
    const pixels = points * scale;
    const filename = `icon-${points}@${scale}x.png`;
    await view.setViewportSize({ width: pixels, height: pixels });
    await view.setContent(`<style>body{margin:0}</style>${icon(pixels)}`);
    await view.screenshot({
      path: `${out}AppIcon.appiconset/${filename}`,
      omitBackground: true,
    });
    images.push({
      idiom: 'mac',
      size: `${points}x${points}`,
      scale: `${scale}x`,
      filename,
    });
  }
}
await browser.close();
writeFileSync(`${out}Contents.json`, `${JSON.stringify({ info }, null, 2)}\n`);
writeFileSync(
  `${out}AppIcon.appiconset/Contents.json`,
  `${JSON.stringify({ images, info }, null, 2)}\n`,
);
