-- Applied production migration; delegated editing, task assignment and document versions.
alter table public.kypyn_team_records add constraint kypyn_team_record_workspace_unique unique(id,workspace_id);
create table kypy_private.kypyn_record_editors(
 record_id uuid not null,workspace_id uuid not null,user_id uuid not null,
 primary key(record_id,user_id),
 foreign key(record_id,workspace_id) references public.kypyn_team_records(id,workspace_id) on delete cascade,
 foreign key(workspace_id,user_id) references public.kypyn_workspace_memberships(workspace_id,user_id) on delete cascade
);
create table kypy_private.kypyn_task_assignees(
 record_id uuid primary key,workspace_id uuid not null,user_id uuid not null,
 foreign key(record_id,workspace_id) references public.kypyn_team_records(id,workspace_id) on delete cascade,
 foreign key(workspace_id,user_id) references public.kypyn_workspace_memberships(workspace_id,user_id) on delete cascade
);
create table kypy_private.kypyn_document_versions(
 record_id uuid not null references public.kypyn_team_records(id) on delete cascade,
 revision bigint not null,title text not null,description text not null,
 saved_at timestamptz not null,primary key(record_id,revision)
);
alter table kypy_private.kypyn_record_editors enable row level security;
alter table kypy_private.kypyn_task_assignees enable row level security;
alter table kypy_private.kypyn_document_versions enable row level security;
revoke all on kypy_private.kypyn_record_editors,kypy_private.kypyn_task_assignees,kypy_private.kypyn_document_versions from public,anon,authenticated,service_role;
create function kypy_private.kypyn_document_version_trigger() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.kind='document' and (old.title is distinct from new.title or old.description is distinct from new.description) then
 insert into kypy_private.kypyn_document_versions(record_id,revision,title,description,saved_at) values(old.id,old.revision,old.title,old.description,old.updated_at) on conflict do nothing;
 delete from kypy_private.kypyn_document_versions where record_id=old.id and revision in (select revision from kypy_private.kypyn_document_versions where record_id=old.id order by revision desc offset 50);
 end if;return new;
end $$;
revoke all on function kypy_private.kypyn_document_version_trigger() from public,anon,authenticated;
create trigger kypyn_document_versions_before_update before update on public.kypyn_team_records for each row execute function kypy_private.kypyn_document_version_trigger();
create function kypy_private.kypyn_record_collaborate(p_action text,p_workspace uuid,p_record uuid,p_member uuid default null,p_revision bigint default null,p_title text default null,p_body text default null,p_status text default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=kypy_private.kypyn_cloud_session_user(); role_now text; rec public.kypyn_team_records%rowtype; can_edit boolean; assigned uuid;n integer;
begin
 if uid is null then raise exception 'Verified session required' using errcode='42501';end if;
 select role into role_now from public.kypyn_workspace_memberships where workspace_id=p_workspace and user_id=uid for share;
 if role_now is null then raise exception 'Workspace membership required' using errcode='42501';end if;
 select * into rec from public.kypyn_team_records where id=p_record and workspace_id=p_workspace and kind in ('document','task') for update;
 if not found then raise exception 'Record unavailable' using errcode='42501';end if;
 can_edit:=role_now='workspace_admin' or exists(select 1 from kypy_private.kypyn_record_editors where record_id=p_record and user_id=uid);
 select user_id into assigned from kypy_private.kypyn_task_assignees where record_id=p_record;
 if p_action='detail' then
 return jsonb_build_object('record',jsonb_build_object('id',rec.id,'title',rec.title,'description',rec.description,'kind',rec.kind,'status',rec.status,'revision',rec.revision),'admin',role_now='workspace_admin','can_edit',rec.kind='document' and can_edit,'assigned_to_me',coalesce(assigned=uid,false),'assigned',case when role_now='workspace_admin' then assigned else null end,'editors',case when role_now='workspace_admin' then (select coalesce(jsonb_agg(user_id),'[]'::jsonb) from kypy_private.kypyn_record_editors where record_id=p_record) else '[]'::jsonb end,'members',case when role_now='workspace_admin' then (select coalesce(jsonb_agg(to_jsonb(m)),'[]'::jsonb) from (select user_id,role from public.kypyn_workspace_memberships where workspace_id=p_workspace order by user_id limit 100) m) else '[]'::jsonb end,'versions',case when rec.kind='document' and can_edit then (select coalesce(jsonb_agg(to_jsonb(v) order by v.revision desc),'[]'::jsonb) from (select revision,title,description,saved_at from kypy_private.kypyn_document_versions where record_id=p_record order by revision desc limit 50) v) else '[]'::jsonb end);
 end if;
 if p_action in ('grant_editor','revoke_editor','assign','unassign') then
 if role_now<>'workspace_admin' then raise exception 'Workspace administrator required' using errcode='42501';end if;
 if p_action='grant_editor' and rec.kind='document' then
 if not exists(select 1 from public.kypyn_workspace_memberships where workspace_id=p_workspace and user_id=p_member and role='member') then raise exception 'Ordinary member required' using errcode='22023';end if;
 insert into kypy_private.kypyn_record_editors(record_id,workspace_id,user_id) values(p_record,p_workspace,p_member) on conflict do nothing;
 elsif p_action='revoke_editor' and rec.kind='document' then delete from kypy_private.kypyn_record_editors where record_id=p_record and user_id=p_member;
 elsif p_action='assign' and rec.kind='task' then
 if not exists(select 1 from public.kypyn_workspace_memberships where workspace_id=p_workspace and user_id=p_member) then raise exception 'Member required' using errcode='22023';end if;
 insert into kypy_private.kypyn_task_assignees(record_id,workspace_id,user_id) values(p_record,p_workspace,p_member) on conflict(record_id) do update set user_id=excluded.user_id;
 elsif p_action='unassign' and rec.kind='task' then delete from kypy_private.kypyn_task_assignees where record_id=p_record;
 else raise exception 'Unsupported action for record' using errcode='22023';end if;
 insert into kypy_private.kypyn_workspace_history(workspace_id,actor_id,action) values(p_workspace,uid,'record:'||p_action);
 return jsonb_build_object('ok',true);
 end if;
 if p_revision is null or p_revision<1 then raise exception 'Expected revision required' using errcode='22023';end if;
 if p_action='edit_document' and rec.kind='document' and can_edit then
 update public.kypyn_team_records set title=p_title,description=p_body,revision=revision+1,updated_at=now() where id=p_record and revision=p_revision;
 elsif p_action='task_status' and rec.kind='task' and (role_now='workspace_admin' or assigned=uid) then
 if p_status is null or p_status not in ('planned','active','completed') then raise exception 'Invalid status' using errcode='22023';end if;
 update public.kypyn_team_records set status=p_status,revision=revision+1,updated_at=now() where id=p_record and revision=p_revision;
 else raise exception 'Action denied' using errcode='42501';end if;
 get diagnostics n=row_count;return jsonb_build_object('ok',n=1);
end $$;
revoke all on function kypy_private.kypyn_record_collaborate(text,uuid,uuid,uuid,bigint,text,text,text) from public,anon,authenticated;
grant execute on function kypy_private.kypyn_record_collaborate(text,uuid,uuid,uuid,bigint,text,text,text) to authenticated;
create function public.kypyn_record_collaborate(p_action text,p_workspace uuid,p_record uuid,p_member uuid default null,p_revision bigint default null,p_title text default null,p_body text default null,p_status text default null) returns jsonb language sql security invoker set search_path='' as $$select kypy_private.kypyn_record_collaborate(p_action,p_workspace,p_record,p_member,p_revision,p_title,p_body,p_status)$$;
revoke all on function public.kypyn_record_collaborate(text,uuid,uuid,uuid,bigint,text,text,text) from public,anon,authenticated;
grant execute on function public.kypyn_record_collaborate(text,uuid,uuid,uuid,bigint,text,text,text) to authenticated;
