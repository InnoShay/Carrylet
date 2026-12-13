import { describe, expect, it, vi } from 'vitest';
import worker from './index.ts';

function call(path: string, method = 'GET') {
  const assets = vi.fn(async () => new Response('page'));
  const env = { ASSETS: { fetch: assets } };
  const request = new Request(`https://example.test${path}`, { method });
  return { response: worker.fetch(request, env), assets };
}

describe('worker', () => {
  it('answers the health check', async () => {
    const response = await call('/api/v1/health').response;
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  });

  it('refuses other methods on the health check', async () => {
    const response = await call('/api/v1/health', 'POST').response;
    expect(response.status).toBe(405);
    expect(response.headers.get('Allow')).toBe('GET');
  });

  it('returns 404 for an unknown API path without touching the site files', async () => {
    const { response, assets } = call('/api/nothing');
    expect((await response).status).toBe(404);
    expect(assets).not.toHaveBeenCalled();
  });

  it('hands every other path to the site files', async () => {
    const { response, assets } = call('/');
    expect(await (await response).text()).toBe('page');
    expect(assets).toHaveBeenCalledOnce();
  });
});
