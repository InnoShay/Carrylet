import { describe, expect, it } from 'vitest';
import { readPackages, renderReport } from './report.ts';

const listing = {
  MIT: [
    { name: 'zed', versions: ['2.0.0'], homepage: 'https://example.com/zed' },
    { name: '@carrylet/web', versions: ['0.0.0'] },
  ],
  'GPL-3.0': [{ name: 'bad', versions: ['1.0.0', '1.1.0'] }],
};

describe('readPackages', () => {
  it('lists third-party packages by name and leaves out our own', () => {
    expect(readPackages(listing)).toEqual([
      { name: 'bad', versions: ['1.0.0', '1.1.0'], licence: 'GPL-3.0', homepage: '' },
      {
        name: 'zed',
        versions: ['2.0.0'],
        licence: 'MIT',
        homepage: 'https://example.com/zed',
      },
    ]);
  });

  it('refuses a listing in an unexpected shape', () => {
    expect(() => readPackages({ MIT: 'nope' })).toThrow();
  });
});

describe('renderReport', () => {
  it('writes one row per package', () => {
    const report = renderReport(readPackages(listing));
    expect(report).toContain('| bad | 1.0.0, 1.1.0 | GPL-3.0 |  |');
    expect(report).toContain('| zed | 2.0.0 | MIT | https://example.com/zed |');
  });

  it('says so when nothing is shipped', () => {
    expect(renderReport([])).toContain('No third-party packages are shipped yet.');
  });
});
