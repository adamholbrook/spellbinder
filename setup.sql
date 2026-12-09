-- Run once in Supabase: SQL Editor > New query > paste > Run
create table public.cards (
  user_id uuid not null references auth.users on delete cascade,
  id      text not null,
  data    jsonb not null,
  primary key (user_id, id)
);
create table public.history (
  user_id uuid not null references auth.users on delete cascade,
  d       date not null,
  v       numeric not null,
  primary key (user_id, d)
);

alter table public.cards   enable row level security;
alter table public.history enable row level security;

revoke all on public.cards, public.history from anon;
grant select, insert, update, delete on public.cards, public.history to authenticated;

create policy "own cards" on public.cards for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own history" on public.history for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
