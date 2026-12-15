import { afterEach, describe, expect, it, vi } from 'vitest';
import { inMacApp, macRead, macWrite, macWriteImage } from './native.ts';

const app = (reply: unknown) => {
  const postMessage = vi.fn().mockResolvedValue(reply);
  vi.stubGlobal('webkit', { messageHandlers: { carrylet: { postMessage } } });
  return postMessage;
};

afterEach(() => vi.unstubAllGlobals());

describe('the Mac app bridge', () => {
  it('is absent in an ordinary browser', async () => {
    expect(inMacApp()).toBe(false);
    expect(await macRead()).toBeNull();
    expect(await macWrite('a')).toBe(false);
  });

  it('sends formatting only when there is some', async () => {
    const sent = app(true);
    expect(await macWrite('a')).toBe(true);
    await macWrite('a', '<b>a</b>');
    expect(sent.mock.calls.map(([message]) => message)).toEqual([
      { type: 'writeClipboard', text: 'a' },
      { type: 'writeClipboard', text: 'a', html: '<b>a</b>' },
    ]);
  });

  it('ignores a reply that is not text', async () => {
    app({ text: 3 });
    expect(await macRead()).toBeNull();
  });

  it('sends a large picture whole', async () => {
    const sent = app(true);
    const bytes = Uint8Array.from({ length: 100_000 }, (_, i) => i % 256);
    expect(await macWriteImage(new Blob([bytes]))).toBe(true);
    const { png } = (sent.mock.calls[0]?.[0] ?? { png: '' }) as { png: string };
    expect(Uint8Array.from(atob(png), (c) => c.charCodeAt(0))).toEqual(bytes);
  });
});
