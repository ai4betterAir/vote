-- SURMA account-owned records, installation candidate.
-- Run ONLY in SURMA project icdbowlocgwbksstritz after reviewing.
-- This deliberately fails if the named table already exists. No existing data or poll policies are changed.
begin;
create table public.surma_private_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('note','task','document','meeting')),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  body text not null default '' check (char_length(body) <= 200000),
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object' and octet_length(details::text) <= 10000),
  source_key text check (source_key is null or char_length(source_key) between 1 and 250),
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, source_key)
);
create index surma_private_items_owner_kind_idx on public.surma_private_items(user_id,kind,updated_at desc);
alter table public.surma_private_items enable row level security;
alter table public.surma_private_items force row level security;
revoke all on public.surma_private_items from public, anon, authenticated;
grant select, delete on public.surma_private_items to authenticated;
grant insert (user_id,kind,title,body,details,source_key) on public.surma_private_items to authenticated;
grant update (title,body,details,revision,updated_at) on public.surma_private_items to authenticated;
create policy surma_items_select on public.surma_private_items for select to authenticated using ((select auth.uid()) = user_id and (select auth.jwt()->>'is_anonymous') is distinct from 'true');
create policy surma_items_insert on public.surma_private_items for insert to authenticated with check ((select auth.uid()) = user_id and (select auth.jwt()->>'is_anonymous') is distinct from 'true');
create policy surma_items_update on public.surma_private_items for update to authenticated using ((select auth.uid()) = user_id and (select auth.jwt()->>'is_anonymous') is distinct from 'true') with check ((select auth.uid()) = user_id and (select auth.jwt()->>'is_anonymous') is distinct from 'true');
create policy surma_items_delete on public.surma_private_items for delete to authenticated using ((select auth.uid()) = user_id and (select auth.jwt()->>'is_anonymous') is distinct from 'true');
commit;
-- Verify after installation:
select relrowsecurity, relforcerowsecurity from pg_class where oid='public.surma_private_items'::regclass;
select policyname, roles, cmd, qual, with_check from pg_policies where schemaname='public' and tablename='surma_private_items' order by policyname;
select has_table_privilege('anon','public.surma_private_items','SELECT') as anon_can_select,
       has_column_privilege('authenticated','public.surma_private_items','user_id','UPDATE') as can_reassign_owner;
