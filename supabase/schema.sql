-- Run once in Supabase Dashboard > SQL Editor.
-- Each signed-in user only ever sees and edits their own portfolio (row level security).

create table if not exists public.portfolio_assets (
  user_id         uuid    not null default auth.uid() references auth.users(id) on delete cascade,
  id              integer not null,
  name            text    not null,
  domain          text    not null,
  family          text    not null,
  kind            text    not null default 'Capability',
  lifecycle       text    not null default 'Mature',
  value           numeric not null default 5,
  adoption        numeric not null default 50,
  complexity      numeric not null default 5,
  ownership       text    not null default 'Hybrid',
  investment      numeric not null default 0,
  risk            text    not null default 'Medium',
  validation      text    not null default 'Unvalidated',
  differentiation numeric not null default 5,
  maturity        numeric not null default 5,
  control         numeric not null default 5,
  integration     numeric not null default 5,
  vendor          numeric not null default 5,
  owner           text    not null default '',
  recommendation  text    not null default '',
  description     text    not null default '',
  primary key (user_id, id)
);

create table if not exists public.portfolio_links (
  user_id   uuid    not null default auth.uid() references auth.users(id) on delete cascade,
  from_id   integer not null,
  to_id     integer not null,
  link_type text    not null check (link_type in ('dependency','integration')),
  primary key (user_id, from_id, to_id, link_type)
);

alter table public.portfolio_assets enable row level security;
alter table public.portfolio_links  enable row level security;

drop policy if exists "own assets" on public.portfolio_assets;
create policy "own assets" on public.portfolio_assets
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "own links" on public.portfolio_links;
create policy "own links" on public.portfolio_links
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Migration for projects that ran an earlier version of this script (safe to re-run):
alter table public.portfolio_assets add column if not exists owner text not null default '';
alter table public.portfolio_assets alter column investment set default 0;
alter table public.portfolio_assets add column if not exists recommendation text not null default '';
-- Domains now come from your data (any text), so the old fixed list of eight is removed:
alter table public.portfolio_assets drop constraint if exists portfolio_assets_domain_check;
