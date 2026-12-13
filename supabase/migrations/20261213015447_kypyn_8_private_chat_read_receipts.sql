-- Applied production migration.
create table kypy_private.kypyn_direct_messages(
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.kypyn_workspaces(id) on delete cascade,
 sender_id uuid not null references auth.users(id) on delete cascade,
 recipient_id uuid not null references auth.users(id) on delete cascade,
 client_nonce uuid not null,
 body text not null check(length(btrim(body)) between 1 and 2000),
 created_at timestamptz not null default clock_timestamp(),
 read_at timestamptz,
 check(sender_id<>recipient_id),
 unique(workspace_id,sender_id,client_nonce)
);
create index kypyn_dm_pair_idx on kypy_private.kypyn_direct_messages(workspace_id,sender_id,recipient_id,created_at desc,id);
create index kypyn_dm_unread_idx on kypy_private.kypyn_direct_messages(recipient_id,workspace_id,sender_id,created_at) where read_at is null;
create index kypyn_dm_rate_idx on kypy_private.kypyn_direct_messages(sender_id,created_at);
alter table kypy_private.kypyn_direct_messages enable row level security;
revoke all on kypy_private.kypyn_direct_messages from public,anon,authenticated,service_role;
create function kypy_private.kypyn_direct_chat(p_action text,p_workspace uuid default null,p_peer uuid default null,p_body text default null,p_nonce uuid default null,p_messages uuid[] default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=kypy_private.kypyn_cloud_session_user();cutoff timestamptz;my_grant timestamptz;other_grant timestamptz;n integer;mid uuid; existing kypy_private.kypyn_direct_messages%rowtype;
begin
 if uid is null then raise exception 'Verified session required' using errcode='42501';end if;
 if p_action='unread' then
 return jsonb_build_object('unread',(select count(*) from kypy_private.kypyn_direct_messages d join public.kypyn_workspace_memberships m on m.workspace_id=d.workspace_id and m.user_id=uid join public.kypyn_workspace_memberships s on s.workspace_id=d.workspace_id and s.user_id=d.sender_id join auth.users u on u.id=d.sender_id and u.email_confirmed_at is not null and not u.is_anonymous where d.recipient_id=uid and d.read_at is null and d.created_at>=greatest(m.granted_at,s.granted_at)));
 end if;
 if p_action='peers' then
 select granted_at into my_grant from public.kypyn_workspace_memberships where workspace_id=p_workspace and user_id=uid;
 if not found then raise exception 'Workspace membership required' using errcode='42501';end if;
 return (select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from (select m.user_id,left(coalesce(nullif(btrim(u.raw_user_meta_data->>'full_name'),''),'Member'),80) as display_name,(select count(*) from kypy_private.kypyn_direct_messages d where d.workspace_id=p_workspace and d.sender_id=m.user_id and d.recipient_id=uid and d.read_at is null and d.created_at>=greatest(my_grant,m.granted_at)) as unread from public.kypyn_workspace_memberships m join auth.users u on u.id=m.user_id where m.workspace_id=p_workspace and m.user_id<>uid and u.email_confirmed_at is not null and not u.is_anonymous order by m.user_id limit 100) x);
 end if;
 if p_peer is null or p_peer=uid then raise exception 'Choose another member' using errcode='22023';end if;
 perform 1 from public.kypyn_workspace_memberships where workspace_id=p_workspace and user_id in (uid,p_peer) order by user_id for share;
 select granted_at into my_grant from public.kypyn_workspace_memberships where workspace_id=p_workspace and user_id=uid;
 select m.granted_at into other_grant from public.kypyn_workspace_memberships m join auth.users u on u.id=m.user_id where m.workspace_id=p_workspace and m.user_id=p_peer and u.email_confirmed_at is not null and not u.is_anonymous;
 if my_grant is null or other_grant is null then raise exception 'Conversation unavailable' using errcode='42501';end if;
 cutoff:=greatest(my_grant,other_grant);
 if p_action='read' then
 return (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at,x.id),'[]'::jsonb) from (select id,sender_id,recipient_id,body,created_at,read_at from kypy_private.kypyn_direct_messages where workspace_id=p_workspace and ((sender_id=uid and recipient_id=p_peer) or (sender_id=p_peer and recipient_id=uid)) and created_at>=cutoff order by created_at desc,id desc limit 100) x);
 elsif p_action='send' then
 if p_body is null or length(btrim(p_body)) not between 1 and 2000 or p_nonce is null then raise exception 'Invalid message' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text,8));
 select * into existing from kypy_private.kypyn_direct_messages where workspace_id=p_workspace and sender_id=uid and client_nonce=p_nonce;
 if found then
 if existing.recipient_id<>p_peer or existing.body<>btrim(p_body) or existing.created_at<cutoff then raise exception 'Message request conflict' using errcode='22023';end if;
 return jsonb_build_object('ok',true,'id',existing.id);
 end if;
 if (select count(*) from kypy_private.kypyn_direct_messages where sender_id=uid and created_at>clock_timestamp()-interval '1 minute')>=30 then raise exception 'Message rate limit reached' using errcode='22023';end if;
 insert into kypy_private.kypyn_direct_messages(workspace_id,sender_id,recipient_id,body,client_nonce) values(p_workspace,uid,p_peer,btrim(p_body),p_nonce) returning id into mid;
 return jsonb_build_object('ok',true,'id',mid);
 elsif p_action='mark_read' then
 if p_messages is null or cardinality(p_messages) not between 1 and 100 then raise exception 'Select displayed messages' using errcode='22023';end if;
 update kypy_private.kypyn_direct_messages set read_at=clock_timestamp() where id=any(p_messages) and workspace_id=p_workspace and recipient_id=uid and sender_id=p_peer and created_at>=cutoff and read_at is null;
 get diagnostics n=row_count;return jsonb_build_object('ok',true,'marked',n);
 else raise exception 'Unsupported action' using errcode='22023';end if;
end $$;
revoke all on function kypy_private.kypyn_direct_chat(text,uuid,uuid,text,uuid,uuid[]) from public,anon,authenticated;
grant execute on function kypy_private.kypyn_direct_chat(text,uuid,uuid,text,uuid,uuid[]) to authenticated;
create function public.kypyn_direct_chat(p_action text,p_workspace uuid default null,p_peer uuid default null,p_body text default null,p_nonce uuid default null,p_messages uuid[] default null) returns jsonb language sql security invoker set search_path='' as $$select kypy_private.kypyn_direct_chat(p_action,p_workspace,p_peer,p_body,p_nonce,p_messages)$$;
revoke all on function public.kypyn_direct_chat(text,uuid,uuid,text,uuid,uuid[]) from public,anon,authenticated;
grant execute on function public.kypyn_direct_chat(text,uuid,uuid,text,uuid,uuid[]) to authenticated;
