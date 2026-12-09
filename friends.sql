-- Spellbinder friends + keep-alive. Run once in Supabase: SQL Editor > New query > paste > Run.
-- Safe to run after setup.sql. It doesn't touch your existing cards.

-- A display name per account, so a friend can find you
create table public.profiles (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  name    text not null check (char_length(name) between 2 and 24 and name ~ '^[A-Za-z0-9 _.''-]+$')
);
create unique index profiles_name_ci on public.profiles (lower(name));

-- "owner lets viewer see their collection" (read only)
create table public.shares (
  owner  uuid not null default auth.uid() references auth.users on delete cascade,
  viewer uuid not null references auth.users on delete cascade,
  primary key (owner, viewer),
  check (owner <> viewer)
);

alter table public.profiles enable row level security;
alter table public.shares   enable row level security;
revoke all on public.profiles, public.shares from anon;
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, delete on public.shares to authenticated;

create policy "read names" on public.profiles for select to authenticated using (true);
create policy "add my name" on public.profiles for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "change my name" on public.profiles for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "remove my name" on public.profiles for delete to authenticated using ((select auth.uid()) = user_id);

create policy "see my shares" on public.shares for select to authenticated using ((select auth.uid()) in (owner, viewer));
create policy "share mine" on public.shares for insert to authenticated with check ((select auth.uid()) = owner);
create policy "end a share" on public.shares for delete to authenticated using ((select auth.uid()) in (owner, viewer));

-- Friends who share with you can READ (never change) your cards and history
create policy "friends read cards" on public.cards for select to authenticated
  using (exists (select 1 from public.shares s where s.owner = cards.user_id and s.viewer = (select auth.uid())));
create policy "friends read history" on public.history for select to authenticated
  using (exists (select 1 from public.shares s where s.owner = history.user_id and s.viewer = (select auth.uid())));

-- Tiny function the weekly keep-alive calls so the free project isn't paused
create function public.ping() returns integer language sql stable as $$ select 1 $$;
revoke all on function public.ping() from public;
grant execute on function public.ping() to anon, authenticated;
