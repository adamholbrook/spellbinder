-- Spellbinder game log. Run once in Supabase: SQL Editor > New query > paste > Run.
create table public.games (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id      text not null check (char_length(id) <= 64),
  data    jsonb not null check (pg_column_size(data) < 16000),
  primary key (user_id, id)
);
alter table public.games enable row level security;
revoke all on public.games from anon;
grant select, insert, update, delete on public.games to authenticated;
create policy "own games" on public.games for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "friends read games" on public.games for select to authenticated
  using (exists (select 1 from public.shares s where s.owner = games.user_id and s.viewer = (select auth.uid())));
