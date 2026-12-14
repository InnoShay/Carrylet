import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { count } from '../src/count.ts';
import { APPLY, flush, type Send } from '../src/flush.ts';
import type { Database, Statement } from '../src/store.ts';

const sql = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8');

/** D1 is SQLite, so the real statements run here. */
function d1(): Database & { rows: (query: string) => unknown[] } {
  const lite = new DatabaseSync(':memory:');
  lite.exec(sql('../migrations/0001_buffer.sql'));
  const statement = (query: string, values: unknown[] = []): Statement => ({
    bind: (...next) => statement(query, next),
    run: async () => lite.prepare(query).run(...(values as string[])),
    first: async <T>() =>
      (lite.prepare(query).get(...(values as string[])) ?? null) as T | null,
  });
  return {
    prepare: (query) => statement(query),
    batch: async (statements) => {
      lite.exec('begin');
      for (const each of statements) await each.run();
      lite.exec('commit');
    },
    rows: (query) => lite.prepare(query).all(),
  };
}

const request = (body: unknown, method = 'POST') =>
  new Request('https://site.test/api/v1/count', {
    method,
    ...(method === 'POST' && {
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  });
const run = { surface: 'web', tool: 'safePaste', action: 'run' };

describe('counting', () => {
  let db: ReturnType<typeof d1>;
  beforeEach(() => {
    db = d1();
  });

  it('adds up events by day, tool and action', async () => {
    const day = new Date('2026-12-14T23:00:00Z');
    expect((await count(request({ events: [run, run] }), { DB: db }, day)).status).toBe(
      204,
    );
    await count(request({ events: [run] }), { DB: db }, day);
    expect(db.rows('select day, tool, n from buffer')).toEqual([
      { day: '2026-12-14', tool: 'safePaste', n: 3 },
    ]);
  });

  it.each([
    ['not json', 'nope'],
    ['an unknown tool', { events: [{ ...run, tool: 'x' }] }],
    ['an extra field', { events: [{ ...run, text: 'secret' }] }],
    ['no events', { events: [] }],
    ['too many events', { events: Array.from({ length: 51 }, () => run) }],
  ])('refuses %s', async (_, body) => {
    expect((await count(request(body), { DB: db })).status).toBe(400);
    expect(db.rows('select * from buffer')).toEqual([]);
  });

  it('refuses a very large body and other methods', async () => {
    expect((await count(request('x'.repeat(9000)), {})).status).toBe(413);
    expect((await count(request(null, 'GET'), {})).status).toBe(405);
    expect((await count(request(null, 'OPTIONS'), {})).status).toBe(204);
  });

  it('stops a caller over the limit', async () => {
    const LIMITER = { limit: async () => ({ success: false }) };
    expect((await count(request({ events: [run] }), { DB: db, LIMITER })).status).toBe(
      429,
    );
  });

  it('accepts and drops counts when there is no database', async () => {
    expect((await count(request({ events: [run] }), {})).status).toBe(204);
  });

  it('never counts twice, whichever step fails', async () => {
    const neon = new PGlite();
    await neon.exec(sql('../neon.sql'));
    const send: Send = (id, payload) => neon.query(APPLY, [id, payload]);
    await count(request({ events: [run, run] }), { DB: db });

    // The main database is down: the batch waits.
    await expect(flush(db, () => Promise.reject(new Error('down')))).rejects.toThrow();
    // It was applied, but the reply was lost.
    await expect(
      flush(db, async (id, payload) => {
        await send(id, payload);
        throw new Error('lost');
      }),
    ).rejects.toThrow();
    await count(request({ events: [run] }), { DB: db });
    await flush(db, send); // the waiting batch again
    await flush(db, send); // then what arrived since
    await flush(db, send); // and nothing is left

    const total = await neon.query<{ n: string }>('select n from daily_counts');
    expect(total.rows.map((row) => Number(row.n))).toEqual([3]);
    expect(db.rows('select * from pending')).toEqual([]);
    const views = await neon.query('select * from use_per_week, return_rate');
    expect(views.rows).toHaveLength(1);
    // It runs a real database many times over, which is slow on a busy machine.
  }, 30_000);
});
