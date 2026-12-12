-- Applied production migration; private native Documents.
create table kypy_private.kypyn_document_snapshots(
 user_id uuid primary key references auth.users(id) on delete cascade,
 revision bigint not null check(revision>0),
 payload jsonb not null check(jsonb_typeof(payload)='object' and octet_length(payload::text)<=2097152),
 updated_at timestamptz not null default now()
);
alter table kypy_private.kypyn_document_snapshots enable row level security;
revoke all on kypy_private.kypyn_document_snapshots from public,anon,authenticated,service_role;
create function kypy_private.kypyn_documents_read(p_owner uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=kypy_private.kypyn_cloud_session_user(); result jsonb;
begin
 if uid is null or p_owner is distinct from uid then raise exception 'Verified account required' using errcode='42501';end if;
 select jsonb_build_object('revision',revision,'payload',payload) into result from kypy_private.kypyn_document_snapshots where user_id=uid;
 return coalesce(result,jsonb_build_object('revision',0,'payload',null));
end $$;
create function kypy_private.kypyn_documents_save(p_owner uuid,p_revision bigint,p_payload jsonb) returns bigint language plpgsql security definer set search_path='' as $$
declare uid uuid:=kypy_private.kypyn_cloud_session_user(); next_revision bigint;
begin
 if uid is null or p_owner is distinct from uid then raise exception 'Verified account required' using errcode='42501';end if;
 if p_revision is null or p_revision<0 or p_revision>=9007199254740991 or p_payload is null or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>2097152 or jsonb_typeof(p_payload->'pages') is distinct from 'array' or jsonb_typeof(p_payload->'folders') is distinct from 'array' or jsonb_typeof(p_payload->'activeId') is distinct from 'string' or coalesce(p_payload->>'theme','') not in ('light','dark') or (p_payload-'pages'-'folders'-'activeId'-'theme')<>'{}'::jsonb then raise exception 'Invalid document snapshot' using errcode='22023';end if;
 if jsonb_array_length(p_payload->'pages') not between 1 and 500 or jsonb_array_length(p_payload->'folders')>100 or exists(select 1 from jsonb_array_elements(p_payload->'pages') x where jsonb_typeof(x)<>'object' or jsonb_typeof(x->'id') is distinct from 'string' or length(x->>'id') not between 1 and 200 or jsonb_typeof(x->'title') is distinct from 'string' or length(x->>'title')>2000 or jsonb_typeof(x->'content') is distinct from 'string' or length(x->>'content')>200000 or jsonb_typeof(x->'updatedAt') is distinct from 'string' or jsonb_typeof(x->'createdAt') is distinct from 'string' or (x ? 'folder' and jsonb_typeof(x->'folder')<>'string') or (x ? 'pinned' and jsonb_typeof(x->'pinned')<>'boolean') or (x-'id'-'title'-'content'-'updatedAt'-'createdAt'-'folder'-'pinned')<>'{}'::jsonb) or exists(select 1 from jsonb_array_elements(p_payload->'pages') x group by x->>'id' having count(*)>1) or not exists(select 1 from jsonb_array_elements(p_payload->'pages') x where x->>'id'=p_payload->>'activeId') or exists(select 1 from jsonb_array_elements(p_payload->'folders') x where jsonb_typeof(x)<>'string' or length(x #>> '{}') not between 1 and 100) then raise exception 'Invalid document data' using errcode='22023';end if;
 if p_revision=0 then insert into kypy_private.kypyn_document_snapshots(user_id,revision,payload) values(uid,1,p_payload) on conflict(user_id) do nothing returning revision into next_revision;
 else update kypy_private.kypyn_document_snapshots set revision=revision+1,payload=p_payload,updated_at=now() where user_id=uid and revision=p_revision returning revision into next_revision;end if;
 return next_revision;
end $$;
revoke all on function kypy_private.kypyn_documents_read(uuid),kypy_private.kypyn_documents_save(uuid,bigint,jsonb) from public,anon,authenticated;
grant execute on function kypy_private.kypyn_documents_read(uuid),kypy_private.kypyn_documents_save(uuid,bigint,jsonb) to authenticated;
create function public.kypyn_documents_read(p_owner uuid) returns jsonb language sql stable security invoker set search_path='' as $$select kypy_private.kypyn_documents_read(p_owner)$$;
create function public.kypyn_documents_save(p_owner uuid,p_revision bigint,p_payload jsonb) returns bigint language sql security invoker set search_path='' as $$select kypy_private.kypyn_documents_save(p_owner,p_revision,p_payload)$$;
revoke all on function public.kypyn_documents_read(uuid),public.kypyn_documents_save(uuid,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.kypyn_documents_read(uuid),public.kypyn_documents_save(uuid,bigint,jsonb) to authenticated;
