-- D1: counts wait here so the main database can sleep.
create table buffer (day text, surface text, tool text, action text, n integer not null,
  primary key (day, surface, tool, action));
create table pending (id text primary key, payload text not null, created_at text not null);
