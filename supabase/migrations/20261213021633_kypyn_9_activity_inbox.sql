-- Applied production migration.
create table kypy_private.kypyn_activity_delivery(
 user_id uuid primary key references auth.users(id) on delete cascade,
 enabled boolean not null default false
);
create table kypy_private.kypyn_activity_inbox(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 workspace_id uuid not null references public.kypyn_workspaces(id) on delete cascade,
 record_id uuid references public.kypyn_team_records(id) on delete cascade,
 invite_id uuid references kypy_private.kypyn_workspace_invites(id) on delete cascade,
 kind text not null check(kind in ('document_view','document_edit','task_assigned','project_update','event_update','invitation')),
 created_at timestamptz not null default clock_timestamp(),
 read_at timestamptz,dismissed_at timestamptz,
 check((record_id is not null and invite_id is null and kind<>'invitation') or (record_id is null and invite_id is not null and kind='invitation'))
);
create index kypyn_activity_inbox_owner_idx on kypy_private.kypyn_activity_inbox(user_id,created_at desc,id);
create index kypyn_activity_inbox_retention_idx on kypy_private.kypyn_activity_inbox(created_at);
alter table kypy_private.kypyn_activity_delivery enable row level security;
alter table kypy_private.kypyn_activity_inbox enable row level security;
revoke all on kypy_private.kypyn_activity_delivery,kypy_private.kypyn_activity_inbox from public,anon,authenticated,service_role;
create function kypy_private.kypyn_activity_capture() returns trigger language plpgsql security definer set search_path='' as $$
declare actor uuid:=kypy_private.kypyn_cloud_session_user();k text;
begin
 if actor is null then return new;end if;
 if tg_table_name='kypyn_workspace_invites' then
 if new.state='pending' then
 insert into kypy_private.kypyn_activity_inbox(user_id,workspace_id,invite_id,kind)
 select u.id,new.workspace_id,new.id,'invitation' from auth.users u join kypy_private.kypyn_activity_delivery d on d.user_id=u.id and d.enabled
 where lower(btrim(u.email))=new.recipient_email and u.email_confirmed_at is not null and not u.is_anonymous and u.id<>actor;
 end if;
 elsif tg_table_name in ('kypyn_document_viewers','kypyn_record_editors','kypyn_task_assignees') then
 if tg_op='UPDATE' then if old.user_id=new.user_id then return new;end if;end if;
 k:=case tg_table_name when 'kypyn_document_viewers' then 'document_view' when 'kypyn_record_editors' then 'document_edit' else 'task_assigned' end;
 insert into kypy_private.kypyn_activity_inbox(user_id,workspace_id,record_id,kind)
 select new.user_id,new.workspace_id,new.record_id,k where new.user_id<>actor and exists(select 1 from kypy_private.kypyn_activity_delivery d where d.user_id=new.user_id and d.enabled);
 elsif tg_table_name='kypyn_team_records' then
 if new.kind not in ('project','event') then return new;end if;
 if tg_op='UPDATE' then if (old.title,old.description,old.due_date,old.status) is not distinct from (new.title,new.description,new.due_date,new.status) then return new;end if;end if;
 insert into kypy_private.kypyn_activity_inbox(user_id,workspace_id,record_id,kind)
 select m.user_id,new.workspace_id,new.id,new.kind||'_update' from public.kypyn_workspace_memberships m
 join kypy_private.kypyn_activity_delivery d on d.user_id=m.user_id and d.enabled
 join auth.users u on u.id=m.user_id and u.email_confirmed_at is not null and not u.is_anonymous
 where m.workspace_id=new.workspace_id and m.user_id<>actor order by m.user_id limit 200;
 end if;
 return new;
end $$;
revoke all on function kypy_private.kypyn_activity_capture() from public,anon,authenticated,service_role;
create trigger kypyn_activity_invite after insert on kypy_private.kypyn_workspace_invites for each row execute function kypy_private.kypyn_activity_capture();
create trigger kypyn_activity_view after insert on kypy_private.kypyn_document_viewers for each row execute function kypy_private.kypyn_activity_capture();
create trigger kypyn_activity_edit after insert on kypy_private.kypyn_record_editors for each row execute function kypy_private.kypyn_activity_capture();
create trigger kypyn_activity_task after insert or update on kypy_private.kypyn_task_assignees for each row execute function kypy_private.kypyn_activity_capture();
create trigger kypyn_activity_record after insert or update on public.kypyn_team_records for each row execute function kypy_private.kypyn_activity_capture();
create function kypy_private.kypyn_activity_visible(p_id uuid) returns boolean language sql stable security definer set search_path='' as $$
select exists(select 1 from kypy_private.kypyn_activity_inbox i
 where i.id=p_id and i.user_id=kypy_private.kypyn_cloud_session_user() and i.created_at>=now()-interval '90 days'
 and i.dismissed_at is null
 and case when i.kind='invitation' then exists(select 1 from kypy_private.kypyn_workspace_invites v join auth.users u on u.id=i.user_id
 where v.id=i.invite_id and v.workspace_id=i.workspace_id and v.state='pending' and v.expires_at>now() and v.recipient_email=lower(btrim(u.email))
 and exists(select 1 from public.kypyn_workspace_memberships m where m.workspace_id=v.workspace_id and m.user_id=v.invited_by and m.role='workspace_admin'))
 else exists(select 1 from public.kypyn_workspace_memberships m where m.workspace_id=i.workspace_id and m.user_id=i.user_id and m.granted_at<=i.created_at)
 and kypy_private.kypyn_record_visible(i.workspace_id,i.record_id)
 and case i.kind
 when 'document_view' then exists(select 1 from kypy_private.kypyn_document_viewers v where v.record_id=i.record_id and v.user_id=i.user_id)
 when 'document_edit' then exists(select 1 from kypy_private.kypyn_record_editors e where e.record_id=i.record_id and e.user_id=i.user_id)
 when 'task_assigned' then exists(select 1 from kypy_private.kypyn_task_assignees t where t.record_id=i.record_id and t.user_id=i.user_id)
 else true end end)
$$;
revoke all on function kypy_private.kypyn_activity_visible(uuid) from public,anon,authenticated,service_role;
create function kypy_private.kypyn_activity_inbox_manage(p_owner uuid,p_action text,p_id uuid default null,p_enabled boolean default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=kypy_private.kypyn_cloud_session_user();n integer;
begin
 if uid is null or uid is distinct from p_owner then raise exception 'Verified account required' using errcode='42501';end if;
 if p_action='configure' then
 if p_enabled is null then raise exception 'Choose enabled state' using errcode='22023';end if;
 insert into kypy_private.kypyn_activity_delivery(user_id,enabled) values(uid,p_enabled) on conflict(user_id) do update set enabled=excluded.enabled;
 return jsonb_build_object('ok',true);
 elsif p_action='read' then
 return jsonb_build_object('enabled',coalesce((select enabled from kypy_private.kypyn_activity_delivery where user_id=uid),false),'items',
 (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc,x.id),'[]'::jsonb) from (
 select i.id,i.kind,i.workspace_id,i.record_id,i.created_at,i.read_at,
 case when i.kind='invitation' then w.name else t.title end as title
 from kypy_private.kypyn_activity_inbox i join public.kypyn_workspaces w on w.id=i.workspace_id left join public.kypyn_team_records t on t.id=i.record_id
 left join kypy_private.kypyn_notification_preferences p on p.user_id=uid
 where i.user_id=uid and i.dismissed_at is null and i.created_at>=now()-interval '90 days'
 and case when i.kind='invitation' then coalesce((p.settings->>'invitations')::boolean,true) when i.kind in ('task_assigned','project_update','event_update') then coalesce((p.settings->>'deadlines')::boolean,true) else true end
 and kypy_private.kypyn_activity_visible(i.id) order by i.created_at desc,i.id limit 200) x));
 elsif p_action in ('read_item','unread_item','dismiss') then
 update kypy_private.kypyn_activity_inbox set read_at=case when p_action='read_item' then now() when p_action='unread_item' then null else read_at end,
 dismissed_at=case when p_action='dismiss' then now() else dismissed_at end where user_id=uid and id=p_id and kypy_private.kypyn_activity_visible(id);
 get diagnostics n=row_count;return jsonb_build_object('ok',n=1);
 else raise exception 'Unsupported action' using errcode='22023';end if;
end $$;
revoke all on function kypy_private.kypyn_activity_inbox_manage(uuid,text,uuid,boolean) from public,anon,authenticated;
grant execute on function kypy_private.kypyn_activity_inbox_manage(uuid,text,uuid,boolean) to authenticated;
create function public.kypyn_activity_inbox_manage(p_owner uuid,p_action text,p_id uuid default null,p_enabled boolean default null) returns jsonb language sql security invoker set search_path='' as $$select kypy_private.kypyn_activity_inbox_manage(p_owner,p_action,p_id,p_enabled)$$;
revoke all on function public.kypyn_activity_inbox_manage(uuid,text,uuid,boolean) from public,anon,authenticated;
grant execute on function public.kypyn_activity_inbox_manage(uuid,text,uuid,boolean) to authenticated;
select cron.schedule('kypyn-activity-inbox-cleanup-v1','17 3 * * *','delete from kypy_private.kypyn_activity_inbox where id in (select id from kypy_private.kypyn_activity_inbox where created_at<now()-interval ''90 days'' order by created_at limit 10000);');
