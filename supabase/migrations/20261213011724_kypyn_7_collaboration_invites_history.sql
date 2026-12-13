-- Applied production migration; workspace invitations and activity history.
alter table public.kypyn_team_records drop constraint kypyn_team_records_kind_check;
alter table public.kypyn_team_records add constraint kypyn_team_records_kind_check check(kind in ('event','project','document','task'));
create table kypy_private.kypyn_workspace_invites(
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.kypyn_workspaces(id) on delete cascade,
 recipient_email text not null check(length(recipient_email) between 3 and 254), invited_by uuid not null,
 created_at timestamptz not null default now(), expires_at timestamptz not null default(now()+interval '7 days'),
 state text not null default 'pending' check(state in ('pending','accepted','revoked','declined','expired'))
);
create unique index kypyn_workspace_pending_invite_idx on kypy_private.kypyn_workspace_invites(workspace_id,recipient_email) where state='pending';
create index kypyn_workspace_invite_email_idx on kypy_private.kypyn_workspace_invites(recipient_email,state);
create table kypy_private.kypyn_workspace_history(
 id bigint generated always as identity primary key,workspace_id uuid not null references public.kypyn_workspaces(id) on delete cascade, actor_id uuid,action text not null, occurred_at timestamptz not null default now()
);
create index kypyn_workspace_history_idx on kypy_private.kypyn_workspace_history(workspace_id,occurred_at desc,id desc);
alter table kypy_private.kypyn_workspace_invites enable row level security;
alter table kypy_private.kypyn_workspace_history enable row level security;
revoke all on kypy_private.kypyn_workspace_invites,kypy_private.kypyn_workspace_history from public,anon,authenticated,service_role;
create function kypy_private.kypyn_workspace_history_trigger() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into kypy_private.kypyn_workspace_history(workspace_id,actor_id,action) values(new.workspace_id,auth.uid(),new.kind||':'||lower(tg_op));return new;
end $$;
revoke all on function kypy_private.kypyn_workspace_history_trigger() from public,anon,authenticated;
create trigger kypyn_shared_record_history after insert or update on public.kypyn_team_records for each row execute function kypy_private.kypyn_workspace_history_trigger();
create function kypy_private.kypyn_collaboration(p_action text,p_workspace uuid default null,p_email text default null,p_invite uuid default null,p_member uuid default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=kypy_private.kypyn_cloud_session_user(); email_now text; target_email text; inv kypy_private.kypyn_workspace_invites%rowtype; n integer; result jsonb;
begin
 if uid is null then raise exception 'Verified session required' using errcode='42501';end if;
 select lower(btrim(email)) into email_now from auth.users where id=uid;
 if p_action='inbox' then
 return (select coalesce(jsonb_agg(to_jsonb(i)),'[]'::jsonb) from (select v.id,w.name as workspace_name,v.expires_at from kypy_private.kypyn_workspace_invites v join public.kypyn_workspaces w on w.id=v.workspace_id where v.recipient_email=email_now and v.state='pending' and v.expires_at>now() and exists(select 1 from public.kypyn_workspace_memberships m where m.workspace_id=v.workspace_id and m.user_id=v.invited_by and m.role='workspace_admin') order by v.created_at desc limit 100) i);
 end if;
 if p_action in ('accept','decline') then
 select * into inv from kypy_private.kypyn_workspace_invites where id=p_invite and recipient_email=email_now and state='pending' and expires_at>now();
 if not found then raise exception 'Invitation unavailable' using errcode='42501';end if;
 perform 1 from public.kypyn_workspaces where id=inv.workspace_id for update;
 select * into inv from kypy_private.kypyn_workspace_invites where id=p_invite and recipient_email=email_now and state='pending' and expires_at>now() for update;
 if not found or not exists(select 1 from public.kypyn_workspace_memberships where workspace_id=inv.workspace_id and user_id=inv.invited_by and role='workspace_admin') then raise exception 'Invitation unavailable' using errcode='42501';end if;
 if p_action='accept' then insert into public.kypyn_workspace_memberships(workspace_id,user_id,role) values(inv.workspace_id,uid,'member') on conflict do nothing;end if;
 update kypy_private.kypyn_workspace_invites set state=case when p_action='accept' then 'accepted' else 'declined' end where id=inv.id;
 insert into kypy_private.kypyn_workspace_history(workspace_id,actor_id,action) values(inv.workspace_id,uid,'invitation:'||p_action);
 return jsonb_build_object('ok',true);
 end if;
 if kypy_private.kypyn_workspace_role(p_workspace) is distinct from 'workspace_admin' then raise exception 'Workspace administrator required' using errcode='42501';end if;
 if p_action='overview' then
 return jsonb_build_object('members',(select coalesce(jsonb_agg(to_jsonb(m)),'[]'::jsonb) from (select user_id,role from public.kypyn_workspace_memberships where workspace_id=p_workspace order by role,user_id limit 100) m),'invites',(select coalesce(jsonb_agg(to_jsonb(i)),'[]'::jsonb) from (select id,recipient_email,expires_at,case when state='pending' and expires_at<=now() then 'expired' else state end as state from kypy_private.kypyn_workspace_invites where workspace_id=p_workspace order by created_at desc limit 100) i),'history',(select coalesce(jsonb_agg(to_jsonb(h)),'[]'::jsonb) from (select action,occurred_at from kypy_private.kypyn_workspace_history where workspace_id=p_workspace order by occurred_at desc,id desc limit 100) h));
 end if;
 perform 1 from public.kypyn_workspaces where id=p_workspace for update;
 if kypy_private.kypyn_workspace_role(p_workspace) is distinct from 'workspace_admin' then raise exception 'Workspace administrator required' using errcode='42501';end if;
 case p_action
 when 'invite' then
 target_email:=lower(btrim(p_email));
 if target_email is null or length(target_email)>254 or target_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' or target_email=email_now then raise exception 'Invalid recipient' using errcode='22023';end if;
 update kypy_private.kypyn_workspace_invites set state='expired' where workspace_id=p_workspace and state='pending' and expires_at<=now();
 if (select count(*) from kypy_private.kypyn_workspace_invites where workspace_id=p_workspace and state='pending')>=100 then raise exception 'Pending invitation limit reached' using errcode='22023';end if;
 insert into kypy_private.kypyn_workspace_invites(workspace_id,recipient_email,invited_by) values(p_workspace,target_email,uid) on conflict(workspace_id,recipient_email) where state='pending' do nothing;
 get diagnostics n=row_count;
 when 'revoke_invite' then
 update kypy_private.kypyn_workspace_invites set state='revoked' where workspace_id=p_workspace and id=p_invite and state='pending';get diagnostics n=row_count;
 when 'remove_member' then
 delete from public.kypyn_workspace_memberships where workspace_id=p_workspace and user_id=p_member and role='member';get diagnostics n=row_count;
 if n=1 then update kypy_private.kypyn_workspace_invites set state='revoked' where workspace_id=p_workspace and state='pending' and recipient_email=(select lower(btrim(email)) from auth.users where id=p_member);end if;
 else raise exception 'Unsupported action' using errcode='22023';
 end case;
 if n=1 then insert into kypy_private.kypyn_workspace_history(workspace_id,actor_id,action) values(p_workspace,uid,'membership:'||p_action);end if;
 return jsonb_build_object('ok',n=1);
end $$;
revoke all on function kypy_private.kypyn_collaboration(text,uuid,text,uuid,uuid) from public,anon,authenticated;
grant execute on function kypy_private.kypyn_collaboration(text,uuid,text,uuid,uuid) to authenticated;
create function public.kypyn_collaboration(p_action text,p_workspace uuid default null,p_email text default null,p_invite uuid default null,p_member uuid default null) returns jsonb language sql security invoker set search_path='' as $$select kypy_private.kypyn_collaboration(p_action,p_workspace,p_email,p_invite,p_member)$$;
revoke all on function public.kypyn_collaboration(text,uuid,text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.kypyn_collaboration(text,uuid,text,uuid,uuid) to authenticated;
