-- Applied production migration; membership-scoped shared records and chat.
create table public.kypyn_team_records(
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.kypyn_workspaces(id) on delete cascade,
 creator_id uuid not null default auth.uid(),
 kind text not null check(kind in ('event','project')),
 title text not null check(length(btrim(title)) between 1 and 160),
 description text not null default '' check(length(description)<=5000),
 due_date date,
 status text not null default 'planned' check(status in ('planned','active','completed','archived')),
 revision bigint not null default 1 check(revision>0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check(due_date is null or isfinite(due_date))
);
create table public.kypyn_team_messages(
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.kypyn_workspaces(id) on delete cascade,
 sender_id uuid not null default auth.uid(),
 body text not null check(length(btrim(body)) between 1 and 2000),
 created_at timestamptz not null default now()
);
create index kypyn_team_records_ws_idx on public.kypyn_team_records(workspace_id,kind,updated_at desc,id);
create index kypyn_team_messages_ws_idx on public.kypyn_team_messages(workspace_id,created_at desc,id);
alter table public.kypyn_team_records enable row level security;
alter table public.kypyn_team_messages enable row level security;
revoke all on public.kypyn_team_records,public.kypyn_team_messages from public,anon,authenticated;
grant select on public.kypyn_team_records,public.kypyn_team_messages to authenticated;
grant insert(workspace_id,kind,title,description,due_date,status) on public.kypyn_team_records to authenticated;
grant insert(workspace_id,body) on public.kypyn_team_messages to authenticated;
create policy team_records_read on public.kypyn_team_records for select to authenticated using ((select kypy_private.kypyn_cloud_session_user()) is not null and kypy_private.kypyn_workspace_role(workspace_id) is not null);
create policy team_records_create on public.kypyn_team_records for insert to authenticated with check (creator_id=(select kypy_private.kypyn_cloud_session_user()) and kypy_private.kypyn_workspace_role(workspace_id)='workspace_admin');
create policy team_messages_read on public.kypyn_team_messages for select to authenticated using ((select kypy_private.kypyn_cloud_session_user()) is not null and kypy_private.kypyn_workspace_role(workspace_id) is not null);
create policy team_messages_send on public.kypyn_team_messages for insert to authenticated with check (sender_id=(select kypy_private.kypyn_cloud_session_user()) and kypy_private.kypyn_workspace_role(workspace_id) is not null);
create function kypy_private.kypyn_team_update(p_workspace uuid,p_id uuid,p_revision bigint,p_title text,p_description text,p_due date,p_status text) returns boolean language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if kypy_private.kypyn_cloud_session_user() is null or kypy_private.kypyn_workspace_role(p_workspace) is distinct from 'workspace_admin' then raise exception 'Workspace administrator required' using errcode='42501';end if;
 if p_revision is null or p_revision<1 then raise exception 'Expected revision required' using errcode='22023';end if;
 update public.kypyn_team_records set title=p_title,description=p_description,due_date=p_due,status=p_status,revision=revision+1,updated_at=now() where workspace_id=p_workspace and id=p_id and revision=p_revision;
 get diagnostics n=row_count;return n=1;
end $$;
revoke all on function kypy_private.kypyn_team_update(uuid,uuid,bigint,text,text,date,text) from public,anon,authenticated;
grant execute on function kypy_private.kypyn_team_update(uuid,uuid,bigint,text,text,date,text) to authenticated;
create function public.kypyn_team_update(p_workspace uuid,p_id uuid,p_revision bigint,p_title text,p_description text,p_due date,p_status text) returns boolean language sql security invoker set search_path='' as $$select kypy_private.kypyn_team_update(p_workspace,p_id,p_revision,p_title,p_description,p_due,p_status)$$;
revoke all on function public.kypyn_team_update(uuid,uuid,bigint,text,text,date,text) from public,anon,authenticated;
grant execute on function public.kypyn_team_update(uuid,uuid,bigint,text,text,date,text) to authenticated;
