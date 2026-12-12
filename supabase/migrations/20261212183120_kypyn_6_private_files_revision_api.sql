-- Applied private file bucket and revision-checked mutation RPCs.
-- Private binary storage. Object keys are <verified-user-uuid>/<random-uuid>--<safe-filename>.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('kypyn-private-files','kypyn-private-files',false,10485760,array['application/pdf','text/plain','text/csv','application/json','image/png','image/jpeg','image/webp','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.openxmlformats-officedocument.presentationml.presentation','application/octet-stream']);
create policy kypyn_files_select on storage.objects for select to authenticated using (bucket_id='kypyn-private-files' and split_part(name,'/',1)=(select kypy_private.kypyn_cloud_session_user())::text);
create policy kypyn_files_insert on storage.objects for insert to authenticated with check (bucket_id='kypyn-private-files' and split_part(name,'/',1)=(select kypy_private.kypyn_cloud_session_user())::text and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}--[A-Za-z0-9._ -]{1,120}$');
create policy kypyn_files_delete on storage.objects for delete to authenticated using (bucket_id='kypyn-private-files' and split_part(name,'/',1)=(select kypy_private.kypyn_cloud_session_user())::text);
-- Require expected revision in server functions; remove direct browser UPDATE/DELETE access.
revoke update(title,body,details),delete on public.surma_private_items from authenticated;
create function kypy_private.kypyn_cloud_update(p_id uuid,p_revision integer,p_title text,p_body text,p_details jsonb) returns boolean language plpgsql security definer set search_path='' as $$
declare uid uuid:=kypy_private.kypyn_cloud_session_user(); n integer;
begin
if uid is null then raise exception 'Verified session required' using errcode='42501';end if;
if p_id is null or p_revision is null or p_revision<1 then raise exception 'Expected revision required' using errcode='22023';end if;
update public.surma_private_items set title=p_title,body=p_body,details=p_details where id=p_id and user_id=uid and revision=p_revision;
get diagnostics n=row_count;return n=1;
end$$;
create function kypy_private.kypyn_cloud_delete(p_id uuid,p_revision integer) returns boolean language plpgsql security definer set search_path='' as $$
declare uid uuid:=kypy_private.kypyn_cloud_session_user(); n integer;
begin
if uid is null then raise exception 'Verified session required' using errcode='42501';end if;
if p_id is null or p_revision is null or p_revision<1 then raise exception 'Expected revision required' using errcode='22023';end if;
delete from public.surma_private_items where id=p_id and user_id=uid and revision=p_revision;
get diagnostics n=row_count;return n=1;
end$$;
revoke all on function kypy_private.kypyn_cloud_update(uuid,integer,text,text,jsonb),kypy_private.kypyn_cloud_delete(uuid,integer) from public,anon,authenticated;
grant execute on function kypy_private.kypyn_cloud_update(uuid,integer,text,text,jsonb),kypy_private.kypyn_cloud_delete(uuid,integer) to authenticated;
create function public.kypyn_cloud_update(p_id uuid,p_revision integer,p_title text,p_body text,p_details jsonb) returns boolean language sql security invoker set search_path='' as $$select kypy_private.kypyn_cloud_update(p_id,p_revision,p_title,p_body,p_details)$$;
create function public.kypyn_cloud_delete(p_id uuid,p_revision integer) returns boolean language sql security invoker set search_path='' as $$select kypy_private.kypyn_cloud_delete(p_id,p_revision)$$;
revoke all on function public.kypyn_cloud_update(uuid,integer,text,text,jsonb),public.kypyn_cloud_delete(uuid,integer) from public,anon,authenticated;
grant execute on function public.kypyn_cloud_update(uuid,integer,text,text,jsonb),public.kypyn_cloud_delete(uuid,integer) to authenticated;
