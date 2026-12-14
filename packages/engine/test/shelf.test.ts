import { describe, expect, it } from 'vitest';
import { captionList, fileName, gridPages, reorder, tallPages } from '../src/shelf.ts';

describe('screenshot names', () => {
  it('numbers files after the set', () => {
    expect(fileName('Login bug!', 0, 'png')).toBe('login-bug-01.png');
    expect(fileName('  ', 11, 'png')).toBe('screenshot-12.png');
    expect(fileName('../../etc', 0, 'png')).toBe('etc-01.png');
    expect(fileName('Ünï code', 0, 'zip')).toBe('ünï-code-01.zip');
  });

  it('lists only the captions that were written, with their numbers', () => {
    expect(
      captionList([{ caption: 'first' }, { caption: ' ' }, { caption: 'third' }]),
    ).toBe('1. first\n3. third');
  });

  it('moves one item and leaves a bad move alone', () => {
    expect(reorder(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
    expect(reorder(['a', 'b'], 0, 5)).toEqual(['a', 'b']);
  });
});

describe('joined pictures', () => {
  it('stacks shots, centred on the widest', () => {
    expect(
      tallPages([
        { width: 100, height: 50 },
        { width: 60, height: 40 },
      ]),
    ).toEqual([
      {
        width: 100,
        height: 90,
        items: [
          { index: 0, x: 0, y: 0, width: 100, height: 50 },
          { index: 1, x: 20, y: 50, width: 60, height: 40 },
        ],
      },
    ]);
  });

  it('starts a new picture rather than pass the limit', () => {
    const pages = tallPages(
      Array.from({ length: 5 }, () => ({ width: 10, height: 7000 })),
    );
    expect(pages.map((page) => page.height)).toEqual([14000, 14000, 7000]);
    expect(pages.flatMap((page) => page.items.map((item) => item.index))).toEqual([
      0, 1, 2, 3, 4,
    ]);
  });

  it('shrinks a shot that is too big on its own', () => {
    const [page] = tallPages([{ width: 1000, height: 32000 }]);
    expect(page).toMatchObject({ width: 500, height: 16000 });
  });

  it('lays a grid out in rows and keeps every side within the limit', () => {
    const [small] = gridPages(
      Array.from({ length: 5 }, () => ({ width: 100, height: 50 })),
    );
    expect(small).toMatchObject({ width: 300, height: 100 });
    expect(small?.items[3]).toEqual({ index: 3, x: 0, y: 50, width: 100, height: 50 });
    const [large] = gridPages(
      Array.from({ length: 36 }, () => ({ width: 5000, height: 3000 })),
    );
    expect(large?.width).toBeLessThanOrEqual(16000);
    expect(large?.height).toBeLessThanOrEqual(16000);
  });

  it('has nothing to join when there are no shots', () => {
    expect(tallPages([])).toEqual([]);
    expect(gridPages([])).toEqual([]);
  });
});
