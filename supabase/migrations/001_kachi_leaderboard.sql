-- Kachi Run: Global Leaderboard & Run History schema
-- Applies to Supabase Postgres (public schema) with strict Row Level Security.

create table if not exists public.leaderboard_runs (
  id bigint primary key generated always as identity,
  player_name text not null,
  mode text not null check (mode in ('2d', '3d')),
  score integer not null check (score > 0 and score <= 10000000),
  points integer not null default 0 check (points >= 0 and points <= 10000000),
  distance_m integer not null default 0 check (distance_m >= 0 and distance_m <= 1000000),
  client_id text,
  created_at timestamptz not null default now(),
  constraint leaderboard_runs_player_name_len check (char_length(btrim(player_name)) between 1 and 20),
  constraint leaderboard_runs_client_id_len check (client_id is null or char_length(client_id) <= 64)
);

create index if not exists leaderboard_runs_mode_score_idx
  on public.leaderboard_runs (mode, score desc, created_at asc);

create index if not exists leaderboard_runs_client_mode_created_idx
  on public.leaderboard_runs (client_id, mode, created_at desc);

alter table public.leaderboard_runs enable row level security;

grant usage on schema public to anon, authenticated;
grant select, insert on public.leaderboard_runs to anon, authenticated;

drop policy if exists "Public can read leaderboard runs" on public.leaderboard_runs;
create policy "Public can read leaderboard runs"
  on public.leaderboard_runs
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Public can insert leaderboard runs" on public.leaderboard_runs;
create policy "Public can insert leaderboard runs"
  on public.leaderboard_runs
  for insert
  to anon, authenticated
  with check (
    mode in ('2d', '3d')
    and score > 0
    and score <= 10000000
    and points >= 0
    and distance_m >= 0
    and char_length(btrim(player_name)) between 1 and 20
    and (client_id is null or char_length(client_id) <= 64)
  );

notify pgrst, 'reload schema';
