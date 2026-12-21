import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Download } from './Get.tsx';

const release = { version: '1.0.0', bytes: 5_000_000, sha256: 'a'.repeat(64) };

describe('the download page', () => {
  it('offers phones the address once there is something to download', () => {
    const html = renderToStaticMarkup(createElement(Download, { latest: release }));
    expect(html).toContain('Download for Mac');
    expect(html).toContain('Copy the link to open on your Mac');
  });

  it('offers no download and no link while there is no release', () => {
    const html = renderToStaticMarkup(createElement(Download, { latest: null }));
    expect(html).not.toContain('Download for Mac');
    expect(html).not.toContain('Copy the link');
  });
});
