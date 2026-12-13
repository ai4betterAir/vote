-- Applied production migration.
create table kypy_private.kypyn_membership_grants(
 user_id uuid primary key references auth.users(id) on delete cascade,
 plan text not null check(plan in ('plus','team')),
 expires_at timestamptz not null,
 granted_by uuid references auth.users(id) on delete set null,
 updated_at timestamptz not null default clock_timestamp(),
 revision bigint not null default 1 check(revision>0)
);
create table kypy_private.kypyn_membership_audit(
 id uuid primary key default gen_random_uuid(),
 account_id uuid not null references auth.users(id) on delete cascade,
 actor_id uuid references auth.users(id) on delete set null,
 action text not null check(action in ('grant','revoke')),
 plan text,
 occurred_at timestamptz not null default clock_timestamp()
);
create index kypyn_membership_audit_account on kypy_private.kypyn_membership_audit(account_id,occurred_at desc);
alter table kypy_private.kypyn_membership_grants enable row level security;
alter table kypy_private.kypyn_membership_audit enable row level security;
revoke all on kypy_private.kypyn_membership_grants,kypy_private.kypyn_membership_audit from public,anon,authenticated,service_role;
create function kypy_private.kypyn_membership_manage(p_owner uuid,p_action text,p_target uuid default null,p_plan text default null,p_days integer default null,p_revision bigint default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=kypy_private.kypyn_cloud_session_user();g kypy_private.kypyn_membership_grants%rowtype;target uuid;
begin
 if uid is null or uid is distinct from p_owner then raise exception 'Verified account required' using errcode='42501';end if;
 if p_action='read' then
 select * into g from kypy_private.kypyn_membership_grants where user_id=uid;
 return jsonb_build_object('plan',case when g.expires_at>now() then g.plan else 'free' end,'access',case when g.expires_at>now() then 'complimentary_preview' else 'free' end,'expires_at',case when g.expires_at>now() then g.expires_at else null end,'checkout_enabled',false,'legacy_features_preserved',true);
 end if;
 if not kypy_private.kypyn_is_master_admin() then raise exception 'Master administrator required' using errcode='42501';end if;
 if p_action='summary' then
 return jsonb_build_object('checkout_enabled',false,'plus_previews',(select count(*) from kypy_private.kypyn_membership_grants where plan='plus' and expires_at>now()),'team_previews',(select count(*) from kypy_private.kypyn_membership_grants where plan='team' and expires_at>now()));
 end if;
 if p_target is null or not exists(select 1 from auth.users where id=p_target and email_confirmed_at is not null and not is_anonymous) then raise exception 'Verified target required' using errcode='22023';end if;
 target:=p_target;
 perform pg_advisory_xact_lock(hashtextextended(target::text,11));
 select * into g from kypy_private.kypyn_membership_grants where user_id=target for update;
 if p_action='inspect' then
 return jsonb_build_object('account_id',target,'plan',case when g.expires_at>now() then g.plan else 'free' end,'expires_at',g.expires_at,'revision',coalesce(g.revision,0),'history',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from (select action,plan,occurred_at from kypy_private.kypyn_membership_audit where account_id=target order by occurred_at desc limit 20)x));
 end if;
 if p_revision is null or p_revision<>coalesce(g.revision,0) then return jsonb_build_object('ok',false);end if;
 if p_action='grant' then
 if p_plan is null or p_plan not in ('plus','team') or p_days is null or p_days not in (7,30,90) then raise exception 'Invalid preview grant' using errcode='22023';end if;
 insert into kypy_private.kypyn_membership_grants(user_id,plan,expires_at,granted_by) values(target,p_plan,now()+make_interval(days=>p_days),uid)
 on conflict(user_id) do update set plan=excluded.plan,expires_at=excluded.expires_at,granted_by=uid,updated_at=clock_timestamp(),revision=kypyn_membership_grants.revision+1;
 insert into kypy_private.kypyn_membership_audit(account_id,actor_id,action,plan) values(target,uid,'grant',p_plan);
 elsif p_action='revoke' then
 if g.revision is null or g.expires_at<=now() then return jsonb_build_object('ok',false);end if;
 update kypy_private.kypyn_membership_grants set expires_at=now(),revision=revision+1,updated_at=clock_timestamp() where user_id=target;
 insert into kypy_private.kypyn_membership_audit(account_id,actor_id,action,plan) values(target,uid,'revoke',g.plan);
 else raise exception 'Unsupported action' using errcode='22023';end if;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function kypy_private.kypyn_membership_manage(uuid,text,uuid,text,integer,bigint) from public,anon,authenticated,service_role;
grant execute on function kypy_private.kypyn_membership_manage(uuid,text,uuid,text,integer,bigint) to authenticated;
create function public.kypyn_membership_manage(p_owner uuid,p_action text,p_target uuid default null,p_plan text default null,p_days integer default null,p_revision bigint default null) returns jsonb language sql security invoker set search_path='' as $$select kypy_private.kypyn_membership_manage(p_owner,p_action,p_target,p_plan,p_days,p_revision)$$;
revoke all on function public.kypyn_membership_manage(uuid,text,uuid,text,integer,bigint) from public,anon,authenticated,service_role;
grant execute on function public.kypyn_membership_manage(uuid,text,uuid,text,integer,bigint) to authenticated;
