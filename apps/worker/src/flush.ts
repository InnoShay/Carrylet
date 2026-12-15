import type { Database } from './store.ts';

/** One statement, so a batch is added whole or not at all, and only once. */
export const APPLY = `with ins as (
  insert into flush_batches (id) values ($1) on conflict do nothing returning 1
)
insert into daily_counts (day, surface, tool, action, n)
select day, surface, tool, action, n
from json_to_recordset($2::json) as r(day date, surface text, tool text, action text, n bigint)
where exists (select 1 from ins)
on conflict (day, surface, tool, action) do update set n = daily_counts.n + excluded.n`;

const MOVE = `insert into pending
  select ?1, json_group_array(json_object(
    'day', day, 'surface', surface, 'tool', tool, 'action', action, 'n', n)), ?2
  from buffer having count(*) > 0`;
const NEXT = 'select id, payload from pending order by created_at limit 1';

export type Send = (id: string, payload: string) => Promise<unknown>;

/** Moves waiting counts on. A failure at any step is safe to run again. */
export async function flush(db: Database, send: Send, now = new Date()): Promise<void> {
  let batch = await db.prepare(NEXT).first<{ id: string; payload: string }>();
  if (!batch) {
    await db.batch([
      db.prepare(MOVE).bind(crypto.randomUUID(), now.toISOString()),
      db.prepare('delete from buffer'),
    ]);
    batch = await db.prepare(NEXT).first<{ id: string; payload: string }>();
  }
  if (!batch) return;
  await send(batch.id, batch.payload);
  await db.prepare('delete from pending where id = ?1').bind(batch.id).run();
}
