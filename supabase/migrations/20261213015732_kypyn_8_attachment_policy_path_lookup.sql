-- Applied production migration.
create or replace function kypy_private.kypyn_dm_attachment_allowed(p_name text,p_write boolean) returns boolean language sql stable security definer set search_path='' as $$
select p_name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}--[A-Za-z0-9._ -]{1,120}$'
and exists(select 1 from kypy_private.kypyn_direct_messages d
 join public.kypyn_workspace_memberships s on s.workspace_id=d.workspace_id and s.user_id=d.sender_id
 join public.kypyn_workspace_memberships r on r.workspace_id=d.workspace_id and r.user_id=d.recipient_id
 join auth.users su on su.id=d.sender_id and su.email_confirmed_at is not null and not su.is_anonymous
 join auth.users ru on ru.id=d.recipient_id and ru.email_confirmed_at is not null and not ru.is_anonymous
 where d.workspace_id::text=split_part(p_name,'/',1) and d.id::text=split_part(p_name,'/',2)
 and (select kypy_private.kypyn_cloud_session_user()) in (d.sender_id,d.recipient_id)
 and (p_write is false or (select kypy_private.kypyn_cloud_session_user())=d.sender_id)
 and d.created_at>=greatest(s.granted_at,r.granted_at))
$$;
