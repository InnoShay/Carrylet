import { describe, expect, it } from 'vitest';
import { addBundled, readPackages, renderReport } from './report.ts';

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

describe('addBundled', () => {
  it('adds what the bundler included but the dependency list missed', () => {
    const shipped = addBundled(readPackages(listing), [
      { name: 'zed', version: '2.0.0', identifier: 'MIT' },
      { name: 'sneaky', version: '3.0.0', identifier: 'GPL-3.0' },
      { name: 'silent', version: '1.0.0' },
    ]);
    expect(shipped.map(({ name, licence }) => [name, licence])).toEqual([
      ['bad', 'GPL-3.0'],
      ['silent', 'Unknown'],
      ['sneaky', 'GPL-3.0'],
      ['zed', 'MIT'],
    ]);
  });

  it('drops a command-line helper that never ships, unless it is bundled', () => {
    const listed = readPackages({
      'PSF-2.0': [{ name: 'argparse', versions: ['3.0.4'] }],
    });
    expect(addBundled(listed, [])).toEqual([]);
    expect(
      addBundled(listed, [{ name: 'argparse', version: '3.0.4', identifier: 'PSF-2.0' }]),
    ).toMatchObject([{ name: 'argparse', licence: 'PSF-2.0' }]);
  });

  it('leaves out the Node drawing library, whichever machine installed it', () => {
    const listed = readPackages({
      MIT: [
        { name: '@napi-rs/canvas', versions: ['1.2.1'] },
        { name: '@napi-rs/canvas-linux-x64-gnu', versions: ['1.2.1'] },
      ],
    });
    expect(addBundled(listed, [])).toEqual([]);
  });

  it('refuses a bundle list in an unexpected shape', () => {
    expect(() => addBundled([], { name: 'zed' })).toThrow();
  });
});

describe('renderReport', () => {
  it('writes one row per package', () => {
    const report = renderReport(readPackages(listing));
    expect(report).toContain('| bad | 1.0.0, 1.1.0 | GPL-3.0 |  |');
    expect(report).toContain('| zed | 2.0.0 | MIT | https://example.com/zed |');
  });

  it('lists the parts of the Python add-on apart', () => {
    const report = renderReport(readPackages(listing), [
      { name: 'pillow', licence: 'MIT-CMU' },
    ]);
    expect(report).toContain('## Mac Python add-on');
    expect(report).toContain('| pillow | MIT-CMU |');
  });

  it('says so when nothing is shipped', () => {
    expect(renderReport([])).toContain('No third-party packages are shipped yet.');
  });
});
