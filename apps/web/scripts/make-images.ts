// Draws the app icons and link preview pictures. Run by hand when they change.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { HOME, HOW_TOS, TOOL_ROUTES } from '../src/routes.ts';

const out = new URL('../public/', import.meta.url).pathname;
mkdirSync(`${out}icons`, { recursive: true });
mkdirSync(`${out}preview`, { recursive: true });

const mark = (ink: string) =>
  `<rect x="9" y="4" width="14" height="13" rx="4.5" fill="#e0a526"/><path d="M4 15.5c0 8 4 12.500 12 12.500s12-4.500 12-12.500" fill="none" stroke="${ink}" stroke-width="3.400" stroke-linecap="round"/>`;
const icon = (size: number, scale: number, rounded: boolean) => {
  const inner = size * scale;
  const edge = (size - inner) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><title>Carrylet</title><rect width="${size}" height="${size}" rx="${rounded ? size * 0.22 : 0}" fill="#0c0e1a"/><svg aria-hidden="true" x="${edge}" y="${edge}" width="${inner}" height="${inner}" viewBox="0 0 32 32">${mark('#eef0fb')}</svg></svg>`;
};
writeFileSync(`${out}icons/icon.svg`, `${icon(64, 0.72, true)}\n`);

const browser = await chromium.launch();
const view = await browser.newPage();
const shoot = async (
  file: string,
  width: number,
  height: number,
  html: string,
  clear = false,
) => {
  await view.setViewportSize({ width, height });
  await view.setContent(`<style>body{margin:0}</style>${html}`);
  await view.screenshot({ path: `${out}${file}`, omitBackground: clear });
};
await shoot('icons/icon-192.png', 192, 192, icon(192, 0.72, true), true);
await shoot('icons/icon-512.png', 512, 512, icon(512, 0.72, true), true);
// A maskable icon keeps its mark inside the middle circle.
await shoot('icons/maskable-512.png', 512, 512, icon(512, 0.56, false));
await shoot('icons/apple-touch-icon.png', 180, 180, icon(180, 0.68, false));

for (const route of [HOME, ...Object.values(TOOL_ROUTES)]) {
  const name = route.path === '/' ? 'index' : route.path.slice(1);
  await shoot(
    `preview/${name}.png`,
    1200,
    630,
    `<div style="box-sizing:border-box;width:1200px;height:630px;padding:90px;background:#0c0e1a;color:#eef0fb;font-family:system-ui;display:flex;flex-direction:column;justify-content:space-between">
      <svg width="120" height="120" viewBox="0 0 32 32">${mark('#eef0fb')}</svg>
      <div><div style="font-size:88px;font-weight:700">${route.heading}</div>
      <div style="font-size:36px;color:#a9aec9;margin-top:20px">${route.description}</div></div>
    </div>`,
  );
}
await browser.close();
console.log(`Drawn, with ${HOW_TOS.length} how-to pages sharing their tool's picture.`);
