import { describe, expect, it } from 'vitest';
import { isAllowed, isAllowedInAddon } from './policy.ts';

describe('isAllowed', () => {
  it.each([
    'MIT',
    'ISC',
    'BSD-2-Clause',
    'BSD-3-Clause',
    'Apache-2.0',
    'MPL-2.0',
    'Unlicense',
    '0BSD',
    'Zlib',
    'OFL-1.1',
  ])('accepts %s', (licence) => {
    expect(isAllowed('some-package', licence)).toBe(true);
  });

  it.each(['GPL-3.0', 'LGPL-3.0', 'AGPL-3.0-only', 'UNLICENSED', 'Unknown', ''])(
    'rejects "%s"',
    (licence) => {
      expect(isAllowed('some-package', licence)).toBe(false);
    },
  );

  it('accepts a choice when one side is allowed', () => {
    expect(isAllowed('some-package', '(MPL-2.0 OR Apache-2.0)')).toBe(true);
    expect(isAllowed('some-package', 'GPL-3.0 OR MIT')).toBe(true);
  });

  it('needs every side of a combined licence', () => {
    expect(isAllowed('some-package', 'MIT AND Zlib')).toBe(true);
    expect(isAllowed('some-package', 'MIT AND GPL-3.0')).toBe(false);
  });

  it('follows brackets', () => {
    expect(isAllowed('some-package', '(MIT OR GPL-3.0) AND ISC')).toBe(true);
    expect(isAllowed('some-package', 'MIT AND (GPL-3.0 OR LGPL-3.0)')).toBe(false);
  });

  it('rejects text it cannot read', () => {
    expect(isAllowed('some-package', 'MIT OR')).toBe(false);
    expect(isAllowed('some-package', 'AND OR MIT')).toBe(false);
    expect(isAllowed('some-package', 'MIT OR AND')).toBe(false);
    expect(isAllowed('some-package', '(MIT')).toBe(false);
    expect(isAllowed('some-package', 'SEE LICENSE IN LICENSE')).toBe(false);
  });

  it('allows the named exception only for that package', () => {
    expect(isAllowed('heic-to', 'LGPL-3.0')).toBe(true);
    expect(isAllowed('other-package', 'LGPL-3.0')).toBe(false);
  });
});

describe('isAllowedInAddon', () => {
  it.each(['PSF-2.0', 'MIT-CMU', 'MIT', 'BSD-3-Clause AND CC0-1.0'])(
    'accepts %s in the Python add-on only',
    (licence) => {
      expect(isAllowedInAddon(licence)).toBe(true);
    },
  );

  it('keeps refusing those outside it, and copyleft inside it', () => {
    expect(isAllowed('some-package', 'PSF-2.0')).toBe(false);
    expect(isAllowedInAddon('GPL-3.0')).toBe(false);
  });
});
