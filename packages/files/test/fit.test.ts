import { describe, expect, it } from 'vitest';
import { shrunkSize } from '../src/fit.ts';

describe('making a picture smaller', () => {
  it('brings a big photo down by its shorter side', () => {
    expect(shrunkSize(4032, 3024, 1536)).toEqual({ width: 2048, height: 1536 });
  });

  it('leaves long screenshots and small pictures readable', () => {
    expect(shrunkSize(1080, 14000, 1536)).toEqual({ width: 1080, height: 14000 });
    expect(shrunkSize(800, 600, 1536)).toEqual({ width: 800, height: 600 });
  });
});
