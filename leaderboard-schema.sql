create table if not exists public.world_leaderboard (
  id bigint generated always as identity primary key,
  name text not null check (char_length(btrim(name)) between 1 and 24),
  seconds integer not null check (seconds between 0 and 900),
  created_at timestamptz not null default now()
);

alter table public.world_leaderboard enable row level security;

grant select, insert on public.world_leaderboard to anon, authenticated;
grant usage, select on sequence public.world_leaderboard_id_seq to anon, authenticated;

create policy "Anyone can view world quiz scores"
  on public.world_leaderboard for select
  to anon, authenticated
  using (true);

create policy "Anyone can submit a world quiz score"
  on public.world_leaderboard for insert
  to anon, authenticated
  with check (
    char_length(btrim(name)) between 1 and 24
    and seconds between 0 and 900
  );
