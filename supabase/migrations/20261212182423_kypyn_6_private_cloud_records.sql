-- Applied production migration; verified-session ownership and server revision.
create table public.surma_private_items (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 kind text not null check (kind in ('note','task','document','meeting')),
 title text not null check (char_length(btrim(title)) between 1 and 200),
 body text not null default '' check (char_length(body)<=200000),
 details jsonb not null default '{}'::jsonb check (jsonb_typeof(details)='object' and octet_length(details::text)<=10000),
 source_key text check (source_key is null or char_length(source_key) between 1 and 250),
 revision integer not null default 1 check(revision>0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(user_id,source_key)
);
create index surma_private_items_owner_kind_idx on public.surma_private_items(user_id,kind,updated_at desc,id);
alter table public.surma_private_items enable row level security;
alter table public.surma_private_items force row level security;
revoke all on public.surma_private_items from public,anon,authenticated;
grant select,delete on public.surma_private_items to authenticated;
grant insert(user_id,kind,title,body,details,source_key) on public.surma_private_items to authenticated;
grant update(title,body,details) on public.surma_private_items to authenticated;
create function kypy_private.kypyn_cloud_session_user() returns uuid language sql stable security definer set search_path='' as $$select kypy_private.kypyn_activity_user()$$;
revoke all on function kypy_private.kypyn_cloud_session_user() from public,anon,authenticated;
grant execute on function kypy_private.kypyn_cloud_session_user() to authenticated;
create policy surma_items_select on public.surma_private_items for select to authenticated using (user_id=(select kypy_private.kypyn_cloud_session_user()));
create policy surma_items_insert on public.surma_private_items for insert to authenticated with check (user_id=(select kypy_private.kypyn_cloud_session_user()));
create policy surma_items_update on public.surma_private_items for update to authenticated using (user_id=(select kypy_private.kypyn_cloud_session_user())) with check (user_id=(select kypy_private.kypyn_cloud_session_user()));
create policy surma_items_delete on public.surma_private_items for delete to authenticated using (user_id=(select kypy_private.kypyn_cloud_session_user()));
create function kypy_private.kypyn_cloud_revision() returns trigger language plpgsql set search_path='' as $$begin new.revision:=old.revision+1;new.updated_at:=now();return new;end$$;
revoke all on function kypy_private.kypyn_cloud_revision() from public,anon,authenticated;
create trigger surma_items_revision before update on public.surma_private_items for each row execute function kypy_private.kypyn_cloud_revision();
