-- Applied production migration; private vector WeavlyBoard.
create table kypy_private.kypyn_board_snapshots(user_id uuid primary key references auth.users(id) on delete cascade,revision bigint not null check(revision>0),payload jsonb not null check(jsonb_typeof(payload)='object' and octet_length(payload::text)<=2097152),updated_at timestamptz not null default now());
alter table kypy_private.kypyn_board_snapshots enable row level security;
revoke all on kypy_private.kypyn_board_snapshots from public,anon,authenticated,service_role;
create function kypy_private.kypyn_boards_read(p_owner uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=kypy_private.kypyn_cloud_session_user(); r jsonb;
begin
if uid is null or uid is distinct from p_owner then raise exception 'Verified account required' using errcode='42501';end if;
select jsonb_build_object('revision',revision,'payload',payload) into r from kypy_private.kypyn_board_snapshots where user_id=uid;
return coalesce(r,jsonb_build_object('revision',0,'payload',null));
end $$;
create function kypy_private.kypyn_boards_save(p_owner uuid,p_revision bigint,p_payload jsonb) returns bigint language plpgsql security definer set search_path='' as $$
declare uid uuid:=kypy_private.kypyn_cloud_session_user(); r bigint; b jsonb; s jsonb; pt jsonb;
begin
if uid is null or uid is distinct from p_owner then raise exception 'Verified account required' using errcode='42501';end if;
if p_revision is null or p_revision<0 or p_revision>=9007199254740991 or p_payload is null or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>2097152 or jsonb_typeof(p_payload->'boards') is distinct from 'array' or jsonb_typeof(p_payload->'activeId') is distinct from 'string' or (p_payload-'boards'-'activeId')<>'{}'::jsonb then raise exception 'Invalid board snapshot' using errcode='22023';end if;
if jsonb_array_length(p_payload->'boards') not between 1 and 100 or not exists(select 1 from jsonb_array_elements(p_payload->'boards') x where x->>'id'=p_payload->>'activeId') or exists(select 1 from jsonb_array_elements(p_payload->'boards') x group by x->>'id' having count(*)>1) then raise exception 'Invalid board list' using errcode='22023';end if;
for b in select value from jsonb_array_elements(p_payload->'boards') loop
if jsonb_typeof(b)<>'object' or jsonb_typeof(b->'id') is distinct from 'string' or length(b->>'id') not between 1 and 200 or jsonb_typeof(b->'title') is distinct from 'string' or length(b->>'title')>120 or jsonb_typeof(b->'strokes') is distinct from 'array' or (b-'id'-'title'-'strokes'-'updatedAt'-'height')<>'{}'::jsonb then raise exception 'Invalid board' using errcode='22023';end if;
if jsonb_array_length(b->'strokes')>5000 or (b?'height' and (jsonb_typeof(b->'height')<>'number' or (b->>'height')::numeric not between 100 and 5000)) then raise exception 'Invalid board dimensions' using errcode='22023';end if;
for s in select value from jsonb_array_elements(b->'strokes') loop
if jsonb_typeof(s)<>'object' or coalesce(s->>'kind','') not in ('pen','pencil','brush','marker','highlighter','eraser','line','arrow','rect','ellipse','triangle','cloud','text','sticky') or (s-'kind'-'points'-'ink'-'width'-'opacity'-'text'-'size'-'bg'-'fill')<>'{}'::jsonb or jsonb_typeof(s->'points') is distinct from 'array' then raise exception 'Unsupported drawing' using errcode='22023';end if;
if jsonb_array_length(s->'points') not between 1 and 5000 then raise exception 'Invalid points' using errcode='22023';end if;
for pt in select value from jsonb_array_elements(s->'points') loop
if jsonb_typeof(pt)<>'array' or jsonb_array_length(pt)<>2 or jsonb_typeof(pt->0)<>'number' or jsonb_typeof(pt->1)<>'number' then raise exception 'Invalid point' using errcode='22023';end if;
if abs((pt->>0)::numeric)>100000 or abs((pt->>1)::numeric)>100000 then raise exception 'Point out of range' using errcode='22023';end if;
end loop;
if (s?'text' and (jsonb_typeof(s->'text')<>'string' or length(s->>'text')>10000)) or (s?'width' and (jsonb_typeof(s->'width')<>'number' or (s->>'width')::numeric not between 0.1 and 200)) or (s?'size' and (jsonb_typeof(s->'size')<>'number' or (s->>'size')::numeric not between 1 and 200)) or (s?'opacity' and (jsonb_typeof(s->'opacity')<>'number' or (s->>'opacity')::numeric not between 0 and 1)) then raise exception 'Invalid drawing style' using errcode='22023';end if;
end loop;end loop;
if p_revision=0 then insert into kypy_private.kypyn_board_snapshots(user_id,revision,payload) values(uid,1,p_payload) on conflict(user_id) do nothing returning revision into r;
else update kypy_private.kypyn_board_snapshots set revision=revision+1,payload=p_payload,updated_at=now() where user_id=uid and revision=p_revision returning revision into r;end if;return r;
end $$;
revoke all on function kypy_private.kypyn_boards_read(uuid),kypy_private.kypyn_boards_save(uuid,bigint,jsonb) from public,anon,authenticated;
grant execute on function kypy_private.kypyn_boards_read(uuid),kypy_private.kypyn_boards_save(uuid,bigint,jsonb) to authenticated;
create function public.kypyn_boards_read(p_owner uuid) returns jsonb language sql stable security invoker set search_path='' as $$select kypy_private.kypyn_boards_read(p_owner)$$;
create function public.kypyn_boards_save(p_owner uuid,p_revision bigint,p_payload jsonb) returns bigint language sql security invoker set search_path='' as $$select kypy_private.kypyn_boards_save(p_owner,p_revision,p_payload)$$;
revoke all on function public.kypyn_boards_read(uuid),public.kypyn_boards_save(uuid,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.kypyn_boards_read(uuid),public.kypyn_boards_save(uuid,bigint,jsonb) to authenticated;
