-- Applied production migration.
create function kypy_private.kypyn_dm_attachment_allowed(p_name text,p_write boolean) returns boolean language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=kypy_private.kypyn_cloud_session_user();w uuid;m uuid;
begin
 if uid is null or p_name is null or p_name !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{36}--[A-Za-z0-9._ -]{1,120}$' then return false;end if;
 w:=split_part(p_name,'/',1)::uuid;m:=split_part(p_name,'/',2)::uuid;
 return exists(select 1 from kypy_private.kypyn_direct_messages d
 join public.kypyn_workspace_memberships s on s.workspace_id=d.workspace_id and s.user_id=d.sender_id
 join public.kypyn_workspace_memberships r on r.workspace_id=d.workspace_id and r.user_id=d.recipient_id
 join auth.users su on su.id=d.sender_id and su.email_confirmed_at is not null and not su.is_anonymous
 join auth.users ru on ru.id=d.recipient_id and ru.email_confirmed_at is not null and not ru.is_anonymous
 where d.workspace_id=w and d.id=m and uid in(d.sender_id,d.recipient_id) and (not p_write or uid=d.sender_id) and d.created_at>=greatest(s.granted_at,r.granted_at));
end $$;
revoke all on function kypy_private.kypyn_dm_attachment_allowed(text,boolean) from public,anon,authenticated;
grant execute on function kypy_private.kypyn_dm_attachment_allowed(text,boolean) to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('kypyn-direct-attachments','kypyn-direct-attachments',false,10485760,array['application/pdf','text/plain','text/csv','image/png','image/jpeg','image/webp','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.openxmlformats-officedocument.presentationml.presentation']);
create policy kypyn_dm_attachment_read on storage.objects for select to authenticated using(bucket_id='kypyn-direct-attachments' and kypy_private.kypyn_dm_attachment_allowed(name,false));
create policy kypyn_dm_attachment_insert on storage.objects for insert to authenticated with check(bucket_id='kypyn-direct-attachments' and kypy_private.kypyn_dm_attachment_allowed(name,true));
create policy kypyn_dm_attachment_delete on storage.objects for delete to authenticated using(bucket_id='kypyn-direct-attachments' and kypy_private.kypyn_dm_attachment_allowed(name,true));
