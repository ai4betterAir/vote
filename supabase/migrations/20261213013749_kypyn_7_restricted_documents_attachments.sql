-- Applied production migration.
create table kypy_private.kypyn_restricted_documents(record_id uuid primary key references public.kypyn_team_records(id) on delete cascade);
create table kypy_private.kypyn_document_viewers(record_id uuid not null,workspace_id uuid not null,user_id uuid not null,primary key(record_id,user_id),foreign key(record_id,workspace_id) references public.kypyn_team_records(id,workspace_id) on delete cascade,foreign key(workspace_id,user_id) references public.kypyn_workspace_memberships(workspace_id,user_id) on delete cascade);
alter table kypy_private.kypyn_restricted_documents enable row level security;
alter table kypy_private.kypyn_document_viewers enable row level security;
revoke all on kypy_private.kypyn_restricted_documents,kypy_private.kypyn_document_viewers from public,anon,authenticated,service_role;
create function kypy_private.kypyn_record_visible(w uuid,r uuid) returns boolean language sql stable security definer set search_path='' as $$
select kypy_private.kypyn_cloud_session_user() is not null and kypy_private.kypyn_workspace_role(w) is not null and exists(select 1 from public.kypyn_team_records t where t.id=r and t.workspace_id=w and (t.kind<>'document' or kypy_private.kypyn_workspace_role(w)='workspace_admin' or not exists(select 1 from kypy_private.kypyn_restricted_documents d where d.record_id=r) or exists(select 1 from kypy_private.kypyn_document_viewers v where v.record_id=r and v.user_id=auth.uid()) or exists(select 1 from kypy_private.kypyn_record_editors e where e.record_id=r and e.user_id=auth.uid())))
$$;
revoke all on function kypy_private.kypyn_record_visible(uuid,uuid) from public,anon,authenticated;
grant execute on function kypy_private.kypyn_record_visible(uuid,uuid) to authenticated;
alter policy team_records_read on public.kypyn_team_records using (kypy_private.kypyn_record_visible(workspace_id,id));
CREATE OR REPLACE FUNCTION kypy_private.kypyn_record_collaborate(p_action text, p_workspace uuid, p_record uuid, p_member uuid DEFAULT NULL::uuid, p_revision bigint DEFAULT NULL::bigint, p_title text DEFAULT NULL::text, p_body text DEFAULT NULL::text, p_status text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid:=kypy_private.kypyn_cloud_session_user(); role_now text; rec public.kypyn_team_records%rowtype; can_edit boolean; assigned uuid;n integer;
begin
 if uid is null then raise exception 'Verified session required' using errcode='42501';end if;
 select role into role_now from public.kypyn_workspace_memberships where workspace_id=p_workspace and user_id=uid for share;
 if role_now is null then raise exception 'Workspace membership required' using errcode='42501';end if;
 select * into rec from public.kypyn_team_records where id=p_record and workspace_id=p_workspace and kind in ('document','task') for update;
 if not found then raise exception 'Record unavailable' using errcode='42501';end if;
 if not kypy_private.kypyn_record_visible(p_workspace,p_record) then raise exception 'Record unavailable' using errcode='42501';end if;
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
end $function$
;
create function kypy_private.kypyn_document_visibility(p_action text,p_workspace uuid,p_record uuid,p_member uuid default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=kypy_private.kypyn_cloud_session_user();r public.kypyn_team_records%rowtype;
begin
 if uid is null or kypy_private.kypyn_workspace_role(p_workspace) is distinct from 'workspace_admin' then raise exception 'Workspace administrator required' using errcode='42501';end if;
 select * into r from public.kypyn_team_records where id=p_record and workspace_id=p_workspace and kind='document' for update;
 if not found then raise exception 'Document unavailable' using errcode='42501';end if;
 case p_action
 when 'detail' then return jsonb_build_object('restricted',exists(select 1 from kypy_private.kypyn_restricted_documents where record_id=p_record),'viewers',(select coalesce(jsonb_agg(user_id),'[]'::jsonb) from kypy_private.kypyn_document_viewers where record_id=p_record));
 when 'restrict' then insert into kypy_private.kypyn_restricted_documents(record_id) values(p_record) on conflict do nothing;
 when 'open' then delete from kypy_private.kypyn_restricted_documents where record_id=p_record;
 when 'grant_viewer' then
 if not exists(select 1 from public.kypyn_workspace_memberships where workspace_id=p_workspace and user_id=p_member and role='member') then raise exception 'Ordinary member required' using errcode='22023';end if;
 insert into kypy_private.kypyn_document_viewers(record_id,workspace_id,user_id) values(p_record,p_workspace,p_member) on conflict do nothing;
 when 'revoke_viewer' then delete from kypy_private.kypyn_document_viewers where record_id=p_record and user_id=p_member;
 else raise exception 'Unsupported action' using errcode='22023';
 end case;
 insert into kypy_private.kypyn_workspace_history(workspace_id,actor_id,action) values(p_workspace,uid,'visibility:'||p_action);
 return jsonb_build_object('ok',true);
end $$;
revoke all on function kypy_private.kypyn_document_visibility(text,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function kypy_private.kypyn_document_visibility(text,uuid,uuid,uuid) to authenticated;
create function public.kypyn_document_visibility(p_action text,p_workspace uuid,p_record uuid,p_member uuid default null) returns jsonb language sql security invoker set search_path='' as $$select kypy_private.kypyn_document_visibility(p_action,p_workspace,p_record,p_member)$$;
revoke all on function public.kypyn_document_visibility(text,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.kypyn_document_visibility(text,uuid,uuid,uuid) to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('kypyn-shared-attachments','kypyn-shared-attachments',false,10485760,array['application/pdf','text/plain','text/csv','application/json','image/png','image/jpeg','image/webp','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.openxmlformats-officedocument.presentationml.presentation','application/octet-stream']);
create function kypy_private.kypyn_attachment_allowed(p_name text,p_write boolean) returns boolean language plpgsql stable security definer set search_path='' as $$
declare w uuid;r uuid;
begin
 if p_name is null or p_name !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f-]{36}--[A-Za-z0-9._ -]{1,120}$' then return false;end if;
 w:=split_part(p_name,'/',1)::uuid;r:=split_part(p_name,'/',2)::uuid;
 return kypy_private.kypyn_record_visible(w,r) and (not p_write or kypy_private.kypyn_workspace_role(w)='workspace_admin');
end $$;
revoke all on function kypy_private.kypyn_attachment_allowed(text,boolean) from public,anon,authenticated;
grant execute on function kypy_private.kypyn_attachment_allowed(text,boolean) to authenticated;
create policy kypyn_attachment_read on storage.objects for select to authenticated using(bucket_id='kypyn-shared-attachments' and kypy_private.kypyn_attachment_allowed(name,false));
create policy kypyn_attachment_insert on storage.objects for insert to authenticated with check(bucket_id='kypyn-shared-attachments' and kypy_private.kypyn_attachment_allowed(name,true));
create policy kypyn_attachment_delete on storage.objects for delete to authenticated using(bucket_id='kypyn-shared-attachments' and kypy_private.kypyn_attachment_allowed(name,true));
