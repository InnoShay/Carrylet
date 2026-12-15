-- Run once in the Neon SQL editor.
create table if not exists daily_counts (day date, surface text, tool text, action text,
  n bigint not null default 0, primary key (day, surface, tool, action));
create table if not exists flush_batches (id uuid primary key,
  applied_at timestamptz not null default now());

create or replace view use_per_week as
  select date_trunc('week', day)::date as week, tool, sum(n) as runs
  from daily_counts where action = 'run' group by 1, 2 order by 1 desc, 3 desc;

create or replace view return_rate as
  select surface,
    coalesce(sum(n) filter (where action = 'returned'), 0)::float
      / nullif(sum(n) filter (where action = 'new'), 0) as returned_share
  from daily_counts group by surface;
