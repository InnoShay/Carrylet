import { describe, expect, it } from 'vitest';
import { detect } from '../src/detect.ts';
import { samples } from './detect-samples.ts';

const offered = (text: string) => detect({ text }).map((item) => item.tool);

describe('detect', () => {
  it('puts Safe Paste first when there is a key, whatever else it is', () => {
    const key = 'AKIA' + 'Q7'.repeat(8);
    expect(offered(`{"key": "${key}"}`)).toEqual(['safePaste', 'fixJson']);
  });

  it('only suggests Safe Paste for an email alone', () => {
    const [first, second] = offered('# Notes\n\n**Ask** asha@acme.in\n');
    expect([first, second]).toEqual(['cleanCopy', 'chatCard']);
    expect(offered('# Notes\n\n**Ask** asha@acme.in\n')).toContain('safePaste');
  });

  it('offers What Changed when the second box is filled', () => {
    expect(detect({ text: 'a', second: 'b' })[0]?.tool).toBe('whatChanged');
  });

  it('offers nothing for plain words', () => {
    expect(offered('see you on friday')).toEqual([]);
  });

  it('offers at most three, each with a reason', () => {
    const found = detect({ text: '# A\n```json\n{"a":1}\n```\nmail a@b.co\n**x**' });
    expect(found.length).toBeLessThanOrEqual(3);
    expect(found.every((item) => item.reason && item.score > 0.4)).toBe(true);
  });

  it('has the right tool in the top three for at least 95% of the samples', () => {
    expect(samples.length).toBeGreaterThanOrEqual(200);
    const missed = samples.filter(([tool, text]) => !offered(text).includes(tool));
    expect(missed.length / samples.length).toBeLessThanOrEqual(0.05);
  });

  it('is quick on large and hostile text', () => {
    const started = performance.now();
    detect({ text: '{'.repeat(100000) });
    detect({ text: '|-'.repeat(100000) });
    detect({ text: '**'.repeat(100000) });
    detect({ text: '  at '.repeat(100000) });
    expect(performance.now() - started).toBeLessThan(2000);
  });
});
