import { neon } from '@neondatabase/serverless';
import { type CountEnv, count } from './count.ts';
import { APPLY, flush } from './flush.ts';

export interface Env extends CountEnv {
  ASSETS: { fetch(request: Request): Promise<Response> };
  /** The main database, set with `wrangler secret put DATABASE_URL`. */
  DATABASE_URL?: string;
}

// The static headers file does not cover responses made by the Worker.
const HEADERS = {
  'Cache-Control': 'no-store',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
};

function health({ method }: Request): Response {
  if (method === 'GET') return Response.json({ ok: true }, { headers: HEADERS });
  if (method === 'HEAD') return new Response(null, { headers: HEADERS });
  return new Response(null, { status: 405, headers: { ...HEADERS, Allow: 'GET, HEAD' } });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/v1/health') return health(request);
    if (pathname === '/api/v1/count') return count(request, env);
    if (pathname.startsWith('/api/')) {
      return new Response(null, { status: 404, headers: HEADERS });
    }
    return env.ASSETS.fetch(request);
  },

  /** Runs every hour once the databases are set up. */
  async scheduled(_: unknown, env: Env): Promise<void> {
    if (!env.DB || !env.DATABASE_URL) return;
    const sql = neon(env.DATABASE_URL);
    await flush(env.DB, (id, payload) => sql.query(APPLY, [id, payload]));
  },
};
