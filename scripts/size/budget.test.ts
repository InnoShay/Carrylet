import { describe, expect, it } from 'vitest';
import { LIMIT_BYTES, problemWith, scriptsOf } from './budget.ts';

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

describe('problemWith', () => {
  it('accepts a page at the limit', () => {
    expect(problemWith('index.html', 1, LIMIT_BYTES)).toBeUndefined();
  });

  it('refuses a page over the limit', () => {
    expect(problemWith('index.html', 1, LIMIT_BYTES + 1)).toContain('over the');
  });

  it('refuses an app page where no script was found, so a miss cannot pass', () => {
    expect(problemWith('index.html', 0, 0)).toContain('No script found');
  });

  it('accepts the plain not-found page', () => {
    expect(problemWith('404.html', 0, 0)).toBeUndefined();
  });
});
