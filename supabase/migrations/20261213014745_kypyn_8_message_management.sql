-- Applied production migration; revision-checked chat editing and moderation.
alter table public.kypyn_team_messages add column revision bigint not null default 1 check(revision>0),add column edited_at timestamptz,add column removed_at timestamptz;
create function kypy_private.kypyn_message_manage(p_action text,p_workspace uuid,p_message uuid,p_revision bigint,p_body text default null) returns boolean language plpgsql security definer set search_path='' as $$
declare uid uuid:=kypy_private.kypyn_cloud_session_user();role_now text;m public.kypyn_team_messages%rowtype;
begin
 if uid is null then raise exception 'Verified session required' using errcode='42501';end if;
 select role into role_now from public.kypyn_workspace_memberships where workspace_id=p_workspace and user_id=uid for share;
 if role_now is null then raise exception 'Workspace membership required' using errcode='42501';end if;
 select * into m from public.kypyn_team_messages where workspace_id=p_workspace and id=p_message for update;
 if not found then raise exception 'Message unavailable' using errcode='42501';end if;
 if p_action='edit' then
 if m.sender_id is distinct from uid then raise exception 'Sender required' using errcode='42501';end if;
 if p_body is null or length(btrim(p_body)) not between 1 and 2000 then raise exception 'Invalid message' using errcode='22023';end if;
 elsif p_action='remove' then
 if m.sender_id is distinct from uid and role_now<>'workspace_admin' then raise exception 'Sender or administrator required' using errcode='42501';end if;
 else raise exception 'Invalid action' using errcode='22023';end if;
 if p_revision is null or p_revision<1 then raise exception 'Expected revision required' using errcode='22023';end if;
 if m.removed_at is not null or m.revision<>p_revision then return false;end if;
 if p_action='edit' then
 update public.kypyn_team_messages set body=btrim(p_body),edited_at=now(),revision=revision+1 where id=m.id;
 else
 update public.kypyn_team_messages set body='[Message removed]',removed_at=now(),revision=revision+1 where id=m.id;
 end if;
 insert into kypy_private.kypyn_workspace_history(workspace_id,actor_id,action) values(p_workspace,uid,'chat:'||p_action);
 return true;
end $$;
revoke all on function kypy_private.kypyn_message_manage(text,uuid,uuid,bigint,text) from public,anon,authenticated;
grant execute on function kypy_private.kypyn_message_manage(text,uuid,uuid,bigint,text) to authenticated;
create function public.kypyn_message_manage(p_action text,p_workspace uuid,p_message uuid,p_revision bigint,p_body text default null) returns boolean language sql security invoker set search_path='' as $$select kypy_private.kypyn_message_manage(p_action,p_workspace,p_message,p_revision,p_body)$$;
revoke all on function public.kypyn_message_manage(text,uuid,uuid,bigint,text) from public,anon,authenticated;
grant execute on function public.kypyn_message_manage(text,uuid,uuid,bigint,text) to authenticated;
