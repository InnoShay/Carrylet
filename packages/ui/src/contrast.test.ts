import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

function tokens(selector: string): Map<string, string> {
  const block = css.split(`${selector} {`)[1]?.split('}')[0] ?? '';
  return new Map(
    Array.from(block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/g), (m) => [
      m[1] ?? '',
      m[2] ?? '',
    ]),
  );
}

function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => {
    const part = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const contrast = (a: string, b: string) => {
  const [high = 0, low = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
};

const light = tokens(':root');
const dark = new Map([...light, ...tokens(':root[data-theme="dark"]')]);

describe.each([
  ['light', light],
  ['dark', dark],
])('%s text colours', (_, theme) => {
  const colour = (name: string) => theme.get(name) ?? '';

  it.each(['ink', 'ink-2', 'ink-3', 'lapis', 'aurum-ink', 'danger', 'ok'])(
    '%s reads on the background and on surfaces',
    (name) => {
      expect(contrast(colour(name), colour('bg'))).toBeGreaterThanOrEqual(4.5);
      expect(contrast(colour(name), colour('surface'))).toBeGreaterThanOrEqual(4.5);
    },
  );

  it('text on the accent reads', () => {
    expect(contrast(colour('on-lapis'), colour('lapis'))).toBeGreaterThanOrEqual(4.5);
  });
});
