import { describe, expect, it } from 'vitest';
import { scriptsOf } from './budget.ts';

describe('scriptsOf', () => {
  it('finds entry scripts and preloaded modules once each', () => {
    const html = `
      <link rel="modulepreload" crossorigin href="/assets/vendor.js">
      <script type="module" crossorigin src="/assets/index.js"></script>
      <script src="/assets/vendor.js"></script>
      <link rel="stylesheet" href="/assets/index.css">
      <link rel="icon" href="data:,">`;
    expect(scriptsOf(html)).toEqual(['/assets/vendor.js', '/assets/index.js']);
  });

  it('returns nothing for a page without scripts', () => {
    expect(scriptsOf('<h1>Page not found</h1>')).toEqual([]);
  });
});
