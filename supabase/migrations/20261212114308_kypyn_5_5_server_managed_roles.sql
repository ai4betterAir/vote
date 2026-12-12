-- Kypyn 5.5: server-managed role registry. Requires existing kypy_private schema.
-- Applied to production as migration 20261212114308. Do not re-run on that database.
create table public.kypyn_platform_admins (
 user_id uuid primary key references auth.users(id) on delete cascade,
 granted_at timestamptz not null default now()
);
create table public.kypyn_workspaces (
 id uuid primary key default gen_random_uuid(),
 name text not null check (length(btrim(name)) between 1 and 160),
 created_at timestamptz not null default now()
);
create table public.kypyn_workspace_memberships (
 workspace_id uuid not null references public.kypyn_workspaces(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 role text not null default 'member' check (role in ('workspace_admin','member')),
 granted_at timestamptz not null default now(),
 primary key(workspace_id,user_id)
);
create index kypyn_workspace_memberships_user_idx on public.kypyn_workspace_memberships(user_id,workspace_id);
alter table public.kypyn_platform_admins enable row level security;
alter table public.kypyn_workspaces enable row level security;
alter table public.kypyn_workspace_memberships enable row level security;
revoke all on public.kypyn_platform_admins,public.kypyn_workspaces,public.kypyn_workspace_memberships from public,anon,authenticated;
grant select on public.kypyn_platform_admins,public.kypyn_workspaces,public.kypyn_workspace_memberships to authenticated;
grant select,insert,update,delete on public.kypyn_platform_admins,public.kypyn_workspaces,public.kypyn_workspace_memberships to service_role;
create function kypy_private.kypyn_is_master_admin() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.kypyn_platform_admins a join auth.users u on u.id=a.user_id where a.user_id=auth.uid() and u.email_confirmed_at is not null and not u.is_anonymous)
$$;
create function kypy_private.kypyn_workspace_role(target_workspace uuid) returns text language sql stable security definer set search_path='' as $$
 select m.role from public.kypyn_workspace_memberships m join auth.users u on u.id=m.user_id where m.workspace_id=target_workspace and m.user_id=auth.uid() and u.email_confirmed_at is not null and not u.is_anonymous
$$;
revoke all on function kypy_private.kypyn_is_master_admin(),kypy_private.kypyn_workspace_role(uuid) from public,anon,authenticated;
grant execute on function kypy_private.kypyn_is_master_admin(),kypy_private.kypyn_workspace_role(uuid) to authenticated;
create policy kypyn_read_own_platform_role on public.kypyn_platform_admins for select to authenticated using (user_id=(select auth.uid()) and (select kypy_private.kypyn_is_master_admin()));
create policy kypyn_read_scoped_workspaces on public.kypyn_workspaces for select to authenticated using ((select kypy_private.kypyn_is_master_admin()) or kypy_private.kypyn_workspace_role(id) is not null);
create policy kypyn_read_scoped_memberships on public.kypyn_workspace_memberships for select to authenticated using ((select kypy_private.kypyn_is_master_admin()) or kypy_private.kypyn_workspace_role(workspace_id)='workspace_admin' or (user_id=(select auth.uid()) and kypy_private.kypyn_workspace_role(workspace_id) is not null));
