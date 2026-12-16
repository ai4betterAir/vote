-- Kypyn Pinboard 2.5: STAGING PROPOSAL, NOT an applied Supabase migration.
-- Prerequisite: existing kypy_private.kypyn_cloud_session_user() verifies the authenticated session.
-- Never run against production until disposable database tests, Supabase advisors and release approval.
begin;
create table kypy_private.kypyn_pin_boards(
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade,
 title text not null check(length(btrim(title)) between 1 and 120),
 notes jsonb not null check(jsonb_typeof(notes)='array' and octet_length(notes::text)<=150000),
 revision bigint not null default 1 check(revision between 1 and 9007199254740991),
 updated_by uuid references auth.users(id) on delete set null, updated_at timestamptz not null default now()
);
create index kypyn_pin_boards_owner on kypy_private.kypyn_pin_boards(owner_id);
create table kypy_private.kypyn_pin_members(
 board_id uuid not null references kypy_private.kypyn_pin_boards(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 role text not null check(role in ('viewer','editor')), primary key(board_id,user_id)
);
create index kypyn_pin_members_user on kypy_private.kypyn_pin_members(user_id,board_id);
create table kypy_private.kypyn_pin_invites(
 id uuid primary key default gen_random_uuid(), board_id uuid not null references kypy_private.kypyn_pin_boards(id) on delete cascade,
 email text not null check(length(email) between 3 and 254), role text not null check(role in ('viewer','editor')),
 created_at timestamptz not null default now(), expires_at timestamptz not null default(now()+interval '7 days'),
 state text not null default 'pending' check(state in ('pending','accepted','declined','revoked','expired'))
);
create unique index kypyn_pin_invite_pending on kypy_private.kypyn_pin_invites(board_id,email) where state='pending';
create index kypyn_pin_invite_inbox on kypy_private.kypyn_pin_invites(email,state,expires_at);
create table kypy_private.kypyn_pin_versions(
 board_id uuid not null references kypy_private.kypyn_pin_boards(id) on delete cascade, revision bigint not null,
 title text not null, notes jsonb not null, actor_id uuid references auth.users(id) on delete set null,
 saved_at timestamptz not null, primary key(board_id,revision)
);
create table kypy_private.kypyn_pin_activity(
 id bigint generated always as identity primary key, board_id uuid not null references kypy_private.kypyn_pin_boards(id) on delete cascade,
 actor_id uuid references auth.users(id) on delete set null, action text not null, occurred_at timestamptz not null default now()
);
create index kypyn_pin_activity_board on kypy_private.kypyn_pin_activity(board_id,id desc);
alter table kypy_private.kypyn_pin_boards enable row level security;
alter table kypy_private.kypyn_pin_members enable row level security;
alter table kypy_private.kypyn_pin_invites enable row level security;
alter table kypy_private.kypyn_pin_versions enable row level security;
alter table kypy_private.kypyn_pin_activity enable row level security;
revoke all on kypy_private.kypyn_pin_boards,kypy_private.kypyn_pin_members,kypy_private.kypyn_pin_invites,kypy_private.kypyn_pin_versions,kypy_private.kypyn_pin_activity from public,anon,authenticated,service_role;

-- Only text fields are accepted. In particular no private attachment reference, data URL or arbitrary metadata.
create function kypy_private.kypyn_pin_valid_notes(p jsonb) returns boolean
language plpgsql immutable security invoker set search_path='' as $$
begin
 if p is null or jsonb_typeof(p) is distinct from 'array' then return false;end if;
 if jsonb_array_length(p)>100 or octet_length(p::text)>150000 then return false;end if;
 if exists(select 1 from jsonb_array_elements(p) x where jsonb_typeof(x) is distinct from 'object') then return false;end if;
 if exists(select 1 from jsonb_array_elements(p) x where
   (x-array['id','title','text','color','tag']::text[])<>'{}'::jsonb
   or jsonb_typeof(x->'id') is distinct from 'string'
   or coalesce(x->>'id','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
   or jsonb_typeof(x->'title') is distinct from 'string' or length(x->>'title')>120
   or jsonb_typeof(x->'text') is distinct from 'string' or length(x->>'text')>4000
   or (length(btrim(x->>'title'))=0 and length(btrim(x->>'text'))=0)
   or jsonb_typeof(x->'color') is distinct from 'string'
   or x->>'color' not in ('green','lime','crimson','blue','orange','purple','teal','yellow')
   or jsonb_typeof(x->'tag') is distinct from 'string' or length(x->>'tag')>32
 ) then return false;end if;
 return not exists(select 1 from jsonb_array_elements(p) x group by x->>'id' having count(*)>1);
end $$;
revoke all on function kypy_private.kypyn_pin_valid_notes(jsonb) from public,anon,authenticated,service_role;

create function kypy_private.kypyn_pinboard_collab(
 p_action text,p_board uuid default null,p_invite uuid default null,p_email text default null,
 p_role text default null,p_member uuid default null,p_revision bigint default null,p_title text default null,p_notes jsonb default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=kypy_private.kypyn_cloud_session_user(); my_email text; target_email text; b kypy_private.kypyn_pin_boards%rowtype;
 inv kypy_private.kypyn_pin_invites%rowtype; access_role text; result jsonb; affected integer; verb text;
begin
 if uid is null or uid is distinct from auth.uid() then raise exception 'Verified session required' using errcode='42501';end if;
 select lower(btrim(u.email)) into my_email from auth.users u where u.id=uid and u.email_confirmed_at is not null;
 if my_email is null then raise exception 'Verified email required' using errcode='42501';end if;
 if p_action='list' then
  return (select coalesce(jsonb_agg(to_jsonb(q) order by q.updated_at desc),'[]'::jsonb) from
   (select b0.id,b0.title,b0.updated_at,b0.revision,case when b0.owner_id=uid then 'owner' else m.role end as role
    from kypy_private.kypyn_pin_boards b0 left join kypy_private.kypyn_pin_members m on m.board_id=b0.id and m.user_id=uid
    where b0.owner_id=uid or m.user_id=uid order by b0.updated_at desc,b0.id limit 100) q);
 elsif p_action='inbox' then
  return (select coalesce(jsonb_agg(to_jsonb(q) order by q.expires_at),'[]'::jsonb) from
   (select i.id,i.board_id,b0.title,i.role,i.expires_at from kypy_private.kypyn_pin_invites i
    join kypy_private.kypyn_pin_boards b0 on b0.id=i.board_id
    where i.email=my_email and i.state='pending' and i.expires_at>now() order by i.expires_at limit 100) q);
 elsif p_action='create' then
  if p_title is null or length(btrim(p_title)) not between 1 and 120 or not kypy_private.kypyn_pin_valid_notes(p_notes) then
   raise exception 'Invalid board or notes' using errcode='22023';end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text,25));
  if (select count(*) from kypy_private.kypyn_pin_boards where owner_id=uid)>=50 then raise exception 'Board limit reached' using errcode='22023';end if;
  insert into kypy_private.kypyn_pin_boards(owner_id,title,notes,updated_by) values(uid,btrim(p_title),p_notes,uid) returning * into b;
  insert into kypy_private.kypyn_pin_activity(board_id,actor_id,action) values(b.id,uid,'created');
  return jsonb_build_object('ok',true,'id',b.id,'revision',b.revision);
 elsif p_action in ('accept','decline') then
  select * into inv from kypy_private.kypyn_pin_invites where id=p_invite and email=my_email and state='pending' and expires_at>now();
  if not found then raise exception 'Invitation unavailable' using errcode='42501';end if;
  perform 1 from kypy_private.kypyn_pin_boards where id=inv.board_id for update;
  select * into inv from kypy_private.kypyn_pin_invites where id=p_invite and email=my_email and state='pending' and expires_at>now() for update;
  if not found then raise exception 'Invitation unavailable' using errcode='42501';end if;
  if p_action='accept' then
   if not exists(select 1 from kypy_private.kypyn_pin_members where board_id=inv.board_id and user_id=uid) and
    (select count(*) from kypy_private.kypyn_pin_members where board_id=inv.board_id)>=50 then raise exception 'Member limit reached' using errcode='22023';end if;
   insert into kypy_private.kypyn_pin_members(board_id,user_id,role) values(inv.board_id,uid,inv.role) on conflict do nothing;
  end if;
  update kypy_private.kypyn_pin_invites set state=case when p_action='accept' then 'accepted' else 'declined' end where id=inv.id;
  insert into kypy_private.kypyn_pin_activity(board_id,actor_id,action) values(inv.board_id,uid,'invitation:'||p_action);
  return jsonb_build_object('ok',true,'id',inv.board_id);
 end if;

 -- Authorise before acquiring the board lock, then repeat membership check while holding it.
 if not exists(select 1 from kypy_private.kypyn_pin_boards b0 where b0.id=p_board and (b0.owner_id=uid or
    exists(select 1 from kypy_private.kypyn_pin_members m where m.board_id=b0.id and m.user_id=uid))) then
  raise exception 'Board unavailable' using errcode='42501';end if;
 select * into b from kypy_private.kypyn_pin_boards where id=p_board for update;
 if not found then raise exception 'Board unavailable' using errcode='42501';end if;
 if b.owner_id=uid then access_role:='owner';else
  select role into access_role from kypy_private.kypyn_pin_members where board_id=b.id and user_id=uid;
 end if;
 if access_role is null then raise exception 'Board unavailable' using errcode='42501';end if;
 if p_action in ('snapshot','detail') then
  result:=jsonb_build_object('board',jsonb_build_object('id',b.id,'title',b.title,'notes',b.notes,'revision',b.revision,'updated_at',b.updated_at),'role',access_role);
  if p_action='snapshot' then return result;end if;
  return result||jsonb_build_object(
   'members',case when access_role='owner' then (select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from
    (select m.user_id,m.role,u.email from kypy_private.kypyn_pin_members m join auth.users u on u.id=m.user_id where m.board_id=b.id order by u.email limit 50) q) else '[]'::jsonb end,
   'invites',case when access_role='owner' then (select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from
    (select id,email,role,expires_at,case when state='pending' and expires_at<=now() then 'expired' else state end state from kypy_private.kypyn_pin_invites where board_id=b.id order by created_at desc limit 50) q) else '[]'::jsonb end,
   'versions',case when access_role in ('owner','editor') then (select coalesce(jsonb_agg(to_jsonb(q) order by q.revision desc),'[]'::jsonb) from
    (select revision,actor_id,saved_at from kypy_private.kypyn_pin_versions where board_id=b.id order by revision desc limit 20) q) else '[]'::jsonb end,
   'activity',case when access_role in ('owner','editor') then (select coalesce(jsonb_agg(to_jsonb(q) order by q.id desc),'[]'::jsonb) from
    (select id,actor_id,action,occurred_at from kypy_private.kypyn_pin_activity where board_id=b.id order by id desc limit 50) q) else '[]'::jsonb end
  );
 elsif p_action='version' then
  if access_role not in ('owner','editor') then raise exception 'Editing permission required' using errcode='42501';end if;
  select jsonb_build_object('title',v.title,'notes',v.notes,'revision',v.revision,'saved_at',v.saved_at) into result
   from kypy_private.kypyn_pin_versions v where v.board_id=b.id and v.revision=p_revision;
  if result is null then raise exception 'Version unavailable' using errcode='42501';end if;return result;
 elsif p_action='save' then
  if access_role not in ('owner','editor') then raise exception 'Editing permission required' using errcode='42501';end if;
  if p_revision is distinct from b.revision then return jsonb_build_object('ok',false,'conflict',true,'revision',b.revision);end if;
  if p_title is null or length(btrim(p_title)) not between 1 and 120 or not kypy_private.kypyn_pin_valid_notes(p_notes) then raise exception 'Invalid board or notes' using errcode='22023';end if;
  if b.title=btrim(p_title) and b.notes=p_notes then return jsonb_build_object('ok',true,'revision',b.revision);end if;
  if b.revision>=9007199254740991 then raise exception 'Revision limit reached' using errcode='22023';end if;
  insert into kypy_private.kypyn_pin_versions(board_id,revision,title,notes,actor_id,saved_at) values(b.id,b.revision,b.title,b.notes,b.updated_by,b.updated_at);
  update kypy_private.kypyn_pin_boards set title=btrim(p_title),notes=p_notes,revision=revision+1,updated_by=uid,updated_at=now() where id=b.id;
  delete from kypy_private.kypyn_pin_versions where board_id=b.id and revision in (select revision from kypy_private.kypyn_pin_versions where board_id=b.id order by revision desc offset 20);
  insert into kypy_private.kypyn_pin_activity(board_id,actor_id,action) values(b.id,uid,'saved');
  return jsonb_build_object('ok',true,'revision',b.revision+1);
 end if;
 if access_role<>'owner' then raise exception 'Board owner required' using errcode='42501';end if;
 case p_action
 when 'invite' then
  target_email:=lower(btrim(p_email));
  if target_email is null or length(target_email)>254 or target_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' or target_email=my_email
   or p_role is null or p_role not in ('viewer','editor') then raise exception 'Invalid invitation' using errcode='22023';end if;
  update kypy_private.kypyn_pin_invites set state='expired' where board_id=b.id and state='pending' and expires_at<=now();
  if (select count(*) from kypy_private.kypyn_pin_invites where board_id=b.id and state='pending')>=50 then raise exception 'Invitation limit reached' using errcode='22023';end if;
  if exists(select 1 from kypy_private.kypyn_pin_members m join auth.users u on u.id=m.user_id where m.board_id=b.id and lower(btrim(u.email))=target_email) then
   raise exception 'Already a member; change their permission instead' using errcode='22023';end if;
  insert into kypy_private.kypyn_pin_invites(board_id,email,role) values(b.id,target_email,p_role) on conflict(board_id,email) where state='pending' do nothing;
  get diagnostics affected=row_count;verb:='invited';
 when 'revoke_invite' then
  update kypy_private.kypyn_pin_invites set state='revoked' where id=p_invite and board_id=b.id and state='pending';get diagnostics affected=row_count;verb:='invitation:revoked';
 when 'set_role' then
  if p_role is null or p_role not in ('viewer','editor') then raise exception 'Invalid permission' using errcode='22023';end if;
  update kypy_private.kypyn_pin_members set role=p_role where board_id=b.id and user_id=p_member;get diagnostics affected=row_count;verb:='permission:changed';
 when 'remove_member' then
  delete from kypy_private.kypyn_pin_members where board_id=b.id and user_id=p_member;get diagnostics affected=row_count;verb:='member:removed';
  if affected=1 then update kypy_private.kypyn_pin_invites set state='revoked' where board_id=b.id and state='pending' and email=(select lower(btrim(u.email)) from auth.users u where u.id=p_member);end if;
 else raise exception 'Unsupported action' using errcode='22023';
 end case;
 if affected=1 then insert into kypy_private.kypyn_pin_activity(board_id,actor_id,action) values(b.id,uid,verb);end if;
 return jsonb_build_object('ok',affected=1);
end $$;
revoke all on function kypy_private.kypyn_pinboard_collab(text,uuid,uuid,text,text,uuid,bigint,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function kypy_private.kypyn_pinboard_collab(text,uuid,uuid,text,text,uuid,bigint,text,jsonb) to authenticated;
create function public.kypyn_pinboard_collab(
 p_action text,p_board uuid default null,p_invite uuid default null,p_email text default null,
 p_role text default null,p_member uuid default null,p_revision bigint default null,p_title text default null,p_notes jsonb default null
) returns jsonb language sql security invoker set search_path='' as $$
select kypy_private.kypyn_pinboard_collab(p_action,p_board,p_invite,p_email,p_role,p_member,p_revision,p_title,p_notes)
$$;
revoke all on function public.kypyn_pinboard_collab(text,uuid,uuid,text,text,uuid,bigint,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.kypyn_pinboard_collab(text,uuid,uuid,text,text,uuid,bigint,text,jsonb) to authenticated;
commit;
