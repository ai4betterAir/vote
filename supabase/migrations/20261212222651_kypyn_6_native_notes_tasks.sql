-- Applied production migration; opt-in native Pinboard and My To-Do dataset.
create table kypy_private.kypyn_native_snapshots(
 user_id uuid primary key references auth.users(id) on delete cascade,
 revision bigint not null check(revision>0),
 payload jsonb not null check(jsonb_typeof(payload)='object' and octet_length(payload::text)<=1048576),
 updated_at timestamptz not null default now()
);
alter table kypy_private.kypyn_native_snapshots enable row level security;
revoke all on kypy_private.kypyn_native_snapshots from public,anon,authenticated,service_role;
create function kypy_private.kypyn_native_read(p_owner uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=kypy_private.kypyn_cloud_session_user(); result jsonb;
begin
 if uid is null or p_owner is distinct from uid then raise exception 'Verified account required' using errcode='42501';end if;
 select jsonb_build_object('revision',s.revision,'payload',s.payload) into result from kypy_private.kypyn_native_snapshots s where s.user_id=uid;
 return coalesce(result,jsonb_build_object('revision',0,'payload',jsonb_build_object('items','[]'::jsonb,'projects','[]'::jsonb)));
end $$;
create function kypy_private.kypyn_native_save(p_owner uuid,p_revision bigint,p_payload jsonb) returns bigint language plpgsql security definer set search_path='' as $$
declare uid uuid:=kypy_private.kypyn_cloud_session_user(); next_revision bigint;
begin
 if uid is null or p_owner is distinct from uid then raise exception 'Verified account required' using errcode='42501';end if;
 if p_revision is null or p_revision<0 or p_revision>=9007199254740991 or p_payload is null or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>1048576 or jsonb_typeof(p_payload->'items') is distinct from 'array' or jsonb_typeof(p_payload->'projects') is distinct from 'array' or (p_payload-'items'-'projects')<>'{}'::jsonb then raise exception 'Invalid snapshot' using errcode='22023';end if;
 if jsonb_array_length(p_payload->'items')>2000 or jsonb_array_length(p_payload->'projects')>200 or exists(select 1 from jsonb_array_elements(p_payload->'items') x where jsonb_typeof(x)<>'object' or jsonb_typeof(x->'id') is distinct from 'string' or length(x->>'id') not between 1 and 200 or jsonb_typeof(x->'title') is distinct from 'string' or jsonb_typeof(x->'text') is distinct from 'string' or (x ? 'task' and jsonb_typeof(x->'task')<>'boolean')) or exists(select 1 from jsonb_array_elements(p_payload->'items') x group by x->>'id' having count(*)>1) or exists(select 1 from jsonb_array_elements(p_payload->'projects') x where jsonb_typeof(x)<>'string' or length(x #>> '{}') not between 1 and 80) then raise exception 'Invalid note, task or project data' using errcode='22023';end if;
 if p_revision=0 then
 insert into kypy_private.kypyn_native_snapshots(user_id,revision,payload) values(uid,1,p_payload) on conflict(user_id) do nothing returning revision into next_revision;
 else
 update kypy_private.kypyn_native_snapshots set revision=revision+1,payload=p_payload,updated_at=now() where user_id=uid and revision=p_revision returning revision into next_revision;
 end if;
 return next_revision;
end $$;
revoke all on function kypy_private.kypyn_native_read(uuid),kypy_private.kypyn_native_save(uuid,bigint,jsonb) from public,anon,authenticated;
grant execute on function kypy_private.kypyn_native_read(uuid),kypy_private.kypyn_native_save(uuid,bigint,jsonb) to authenticated;
create function public.kypyn_native_read(p_owner uuid) returns jsonb language sql stable security invoker set search_path='' as $$select kypy_private.kypyn_native_read(p_owner)$$;
create function public.kypyn_native_save(p_owner uuid,p_revision bigint,p_payload jsonb) returns bigint language sql security invoker set search_path='' as $$select kypy_private.kypyn_native_save(p_owner,p_revision,p_payload)$$;
revoke all on function public.kypyn_native_read(uuid),public.kypyn_native_save(uuid,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.kypyn_native_read(uuid),public.kypyn_native_save(uuid,bigint,jsonb) to authenticated;
