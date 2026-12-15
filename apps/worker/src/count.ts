import { ACTIONS, COUNTED_TOOLS, MAX_EVENTS, SURFACES } from '@carrylet/engine/counting';
import { z } from 'zod';
import type { Database } from './store.ts';

const BODY = z.strictObject({
  events: z
    .array(
      z.strictObject({
        surface: z.enum(SURFACES),
        tool: z.enum(COUNTED_TOOLS),
        action: z.enum(ACTIONS),
      }),
    )
    .min(1)
    .max(MAX_EVENTS),
});
// Fifty events fit well inside this.
const MAX_BODY = 8 * 1024;

const ADD = `insert into buffer (day, surface, tool, action, n) values (?1, ?2, ?3, ?4, ?5)
  on conflict (day, surface, tool, action) do update set n = n + excluded.n`;

export interface CountEnv {
  DB?: Database;
  LIMITER?: { limit(options: { key: string }): Promise<{ success: boolean }> };
}

const HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Cache-Control': 'no-store',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
};
const reply = (status: number, extra: Record<string, string> = {}) =>
  new Response(null, { status, headers: { ...HEADERS, ...extra } });

export async function count(
  request: Request,
  env: CountEnv,
  now = new Date(),
): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return reply(204, {
      'Access-Control-Allow-Methods': 'POST',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
  }
  if (request.method !== 'POST') return reply(405, { Allow: 'POST, OPTIONS' });
  // The address is only a key in memory for the limit. It is never stored.
  const key = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  if (env.LIMITER && !(await env.LIMITER.limit({ key })).success) return reply(429);
  if (Number(request.headers.get('Content-Length') ?? 0) > MAX_BODY) return reply(413);
  const text = await request.text();
  if (text.length > MAX_BODY) return reply(413);
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return reply(400);
  }
  const body = BODY.safeParse(json);
  if (!body.success) return reply(400);
  // Until a database is set up the counts are simply dropped.
  if (!env.DB) return reply(204);

  const totals = new Map<string, number>();
  for (const { surface, tool, action } of body.data.events) {
    const name = `${surface} ${tool} ${action}`;
    totals.set(name, (totals.get(name) ?? 0) + 1);
  }
  const day = now.toISOString().slice(0, 10);
  const database = env.DB;
  await database.batch(
    [...totals].map(([name, n]) =>
      database.prepare(ADD).bind(day, ...name.split(' '), n),
    ),
  );
  return reply(204);
}
