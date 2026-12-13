-- Applied production migration.
create table kypy_private.kypyn_reminder_delivery(
 user_id uuid primary key references auth.users(id) on delete cascade,
 enabled boolean not null default false,
 timezone text not null default 'UTC',
 enabled_at timestamptz not null default now()
);
create table kypy_private.kypyn_reminder_inbox(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 reminder_id uuid not null references kypy_private.kypyn_reminders(id) on delete cascade,
 reminder_revision bigint not null,
 occurrence_date date not null,
 due_at timestamptz not null,
 read_at timestamptz,
 dismissed_at timestamptz,
 snoozed_until timestamptz,
 unique(reminder_id,reminder_revision,occurrence_date)
);
create index kypyn_reminder_inbox_owner_idx on kypy_private.kypyn_reminder_inbox(user_id,due_at desc,id);
create index kypyn_reminder_inbox_due_idx on kypy_private.kypyn_reminder_inbox(due_at);
alter table kypy_private.kypyn_reminder_delivery enable row level security;
alter table kypy_private.kypyn_reminder_inbox enable row level security;
revoke all on kypy_private.kypyn_reminder_delivery,kypy_private.kypyn_reminder_inbox from public,anon,authenticated,service_role;
create function kypy_private.kypyn_generate_reminder_inbox(p_now timestamptz default now()) returns integer language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
 delete from kypy_private.kypyn_reminder_inbox where id in (select id from kypy_private.kypyn_reminder_inbox where due_at<p_now-interval '90 days' order by due_at limit 1000);
 with candidates as (
 select r.user_id,r.id,r.revision,d.day,(d.day+r.clock_time) at time zone cfg.timezone as due
 from kypy_private.kypyn_reminders r
 join kypy_private.kypyn_reminder_delivery cfg on cfg.user_id=r.user_id and cfg.enabled
 join auth.users u on u.id=r.user_id and u.email_confirmed_at is not null and not u.is_anonymous
 left join kypy_private.kypyn_notification_preferences pref on pref.user_id=r.user_id
 cross join lateral (values ((p_now at time zone cfg.timezone)::date),((p_now at time zone cfg.timezone)::date-1)) d(day)
 where coalesce((pref.settings->>'reminders')::boolean,true)
 and d.day>=r.start_date and (r.until_date is null or d.day<=r.until_date)
 and case r.repeat when 'Daily' then true when 'Weekly' then (d.day-r.start_date)%7=0 when 'Fortnightly' then (d.day-r.start_date)%14=0 when 'Monthly' then extract(day from d.day)=extract(day from r.start_date) else d.day=r.start_date end
 and ((d.day+r.clock_time) at time zone cfg.timezone)>=cfg.enabled_at
 and ((d.day+r.clock_time) at time zone cfg.timezone)>p_now-interval '24 hours'
 and ((d.day+r.clock_time) at time zone cfg.timezone)<=p_now
 and not exists(select 1 from kypy_private.kypyn_reminder_inbox i where i.reminder_id=r.id and i.reminder_revision=r.revision and i.occurrence_date=d.day)
 order by due,r.id limit 1000
 )
 insert into kypy_private.kypyn_reminder_inbox(user_id,reminder_id,reminder_revision,occurrence_date,due_at)
 select user_id,id,revision,day,due from candidates on conflict(reminder_id,reminder_revision,occurrence_date) do nothing;
 get diagnostics n=row_count;return n;
end $$;
revoke all on function kypy_private.kypyn_generate_reminder_inbox(timestamptz) from public,anon,authenticated,service_role;
create function kypy_private.kypyn_reminder_inbox_manage(p_owner uuid,p_action text,p_id uuid default null,p_enabled boolean default null,p_timezone text default null,p_minutes integer default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=kypy_private.kypyn_cloud_session_user();cfg kypy_private.kypyn_reminder_delivery%rowtype;n integer;
begin
 if uid is null or uid is distinct from p_owner then raise exception 'Verified account required' using errcode='42501';end if;
 if p_action='read' then
 select * into cfg from kypy_private.kypyn_reminder_delivery where user_id=uid;
 return jsonb_build_object('enabled',coalesce(cfg.enabled,false),'timezone',coalesce(cfg.timezone,'UTC'),'items',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from (select i.id,r.title,i.due_at,i.read_at,i.snoozed_until from kypy_private.kypyn_reminder_inbox i join kypy_private.kypyn_reminders r on r.id=i.reminder_id and r.user_id=uid and r.revision=i.reminder_revision where i.user_id=uid and i.dismissed_at is null and i.due_at>=now()-interval '90 days' order by i.due_at desc,i.id limit 200) x));
 elsif p_action='configure' then
 if p_enabled is null or p_timezone is null or length(p_timezone)>100 or (p_timezone<>'UTC' and position('/' in p_timezone)=0) or not exists(select 1 from pg_timezone_names where name=p_timezone) then raise exception 'Invalid delivery settings' using errcode='22023';end if;
 insert into kypy_private.kypyn_reminder_delivery(user_id,enabled,timezone,enabled_at) values(uid,p_enabled,p_timezone,now())
 on conflict(user_id) do update set enabled=excluded.enabled,timezone=excluded.timezone,enabled_at=case when kypyn_reminder_delivery.enabled is distinct from excluded.enabled or kypyn_reminder_delivery.timezone is distinct from excluded.timezone then now() else kypyn_reminder_delivery.enabled_at end;
 return jsonb_build_object('ok',true);
 elsif p_action in ('read_item','unread_item','dismiss','snooze') then
 if p_action='snooze' and (p_minutes is null or p_minutes not in (10,30,60,1440)) then raise exception 'Invalid snooze' using errcode='22023';end if;
 update kypy_private.kypyn_reminder_inbox i set read_at=case when p_action='read_item' then now() when p_action in ('unread_item','snooze') then null else i.read_at end,dismissed_at=case when p_action='dismiss' then now() else i.dismissed_at end,snoozed_until=case when p_action='snooze' then now()+make_interval(mins=>p_minutes) when p_action in ('read_item','unread_item') then null else i.snoozed_until end where i.user_id=uid and i.id=p_id and i.dismissed_at is null and exists(select 1 from kypy_private.kypyn_reminders r where r.id=i.reminder_id and r.user_id=uid and r.revision=i.reminder_revision);
 get diagnostics n=row_count;return jsonb_build_object('ok',n=1);
 else raise exception 'Unsupported action' using errcode='22023';end if;
end $$;
revoke all on function kypy_private.kypyn_reminder_inbox_manage(uuid,text,uuid,boolean,text,integer) from public,anon,authenticated;
grant execute on function kypy_private.kypyn_reminder_inbox_manage(uuid,text,uuid,boolean,text,integer) to authenticated;
create function public.kypyn_reminder_inbox_manage(p_owner uuid,p_action text,p_id uuid default null,p_enabled boolean default null,p_timezone text default null,p_minutes integer default null) returns jsonb language sql security invoker set search_path='' as $$select kypy_private.kypyn_reminder_inbox_manage(p_owner,p_action,p_id,p_enabled,p_timezone,p_minutes)$$;
revoke all on function public.kypyn_reminder_inbox_manage(uuid,text,uuid,boolean,text,integer) from public,anon,authenticated;
grant execute on function public.kypyn_reminder_inbox_manage(uuid,text,uuid,boolean,text,integer) to authenticated;
