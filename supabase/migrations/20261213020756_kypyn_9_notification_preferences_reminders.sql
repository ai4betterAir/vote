-- Applied production migration.
create table kypy_private.kypyn_notification_preferences(
 user_id uuid primary key references auth.users(id) on delete cascade,
 settings jsonb not null default '{"tasks":true,"meetings":true,"messages":true,"invitations":true,"deadlines":true,"reminders":true}'::jsonb,
 updated_at timestamptz not null default now()
);
create table kypy_private.kypyn_reminders(
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,
 title text not null check(length(btrim(title)) between 1 and 160),
 start_date date not null check(start_date between date '1900-01-01' and date '2100-12-31'),
 clock_time time(0) not null check(clock_time<time '24:00'),
 repeat text not null check(repeat in ('None','Daily','Weekly','Fortnightly','Monthly')),
 until_date date check(until_date>=start_date and until_date<=date '2100-12-31'),
 revision bigint not null default 1 check(revision>0),
 created_at timestamptz not null default now()
);
create index kypyn_reminders_owner_idx on kypy_private.kypyn_reminders(user_id,start_date,id);
alter table kypy_private.kypyn_notification_preferences enable row level security;
alter table kypy_private.kypyn_reminders enable row level security;
revoke all on kypy_private.kypyn_notification_preferences,kypy_private.kypyn_reminders from public,anon,authenticated,service_role;
create function kypy_private.kypyn_notification_manage(p_owner uuid,p_action text,p_settings jsonb default null,p_id uuid default null,p_revision bigint default null,p_title text default null,p_date date default null,p_time time default null,p_repeat text default null,p_until date default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=kypy_private.kypyn_cloud_session_user();pref jsonb; n integer;rid uuid;
begin
 if uid is null or uid is distinct from p_owner then raise exception 'Verified account required' using errcode='42501';end if;
 if p_action='read' then
 select settings into pref from kypy_private.kypyn_notification_preferences where user_id=uid;
 return jsonb_build_object('settings',coalesce(pref,'{"tasks":true,"meetings":true,"messages":true,"invitations":true,"deadlines":true,"reminders":true}'::jsonb),'reminders',(select coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) from (select id,title,start_date,clock_time,repeat,until_date,revision from kypy_private.kypyn_reminders where user_id=uid order by start_date,clock_time,id limit 200) r));
 elsif p_action='preferences' then
 if p_settings is null or jsonb_typeof(p_settings)<>'object' or not(p_settings ?& array['tasks','meetings','messages','invitations','deadlines','reminders']) or (p_settings-'tasks'-'meetings'-'messages'-'invitations'-'deadlines'-'reminders')<>'{}'::jsonb or exists(select 1 from jsonb_each(p_settings) x where jsonb_typeof(x.value)<>'boolean') then raise exception 'Invalid preferences' using errcode='22023';end if;
 insert into kypy_private.kypyn_notification_preferences(user_id,settings) values(uid,p_settings) on conflict(user_id) do update set settings=excluded.settings,updated_at=now();
 return jsonb_build_object('ok',true);
 elsif p_action='create' then
 perform pg_advisory_xact_lock(hashtextextended(uid::text,9));
 if (select count(*) from kypy_private.kypyn_reminders where user_id=uid)>=200 then raise exception 'Reminder limit reached' using errcode='22023';end if;
 insert into kypy_private.kypyn_reminders(user_id,title,start_date,clock_time,repeat,until_date) values(uid,btrim(p_title),p_date,p_time,p_repeat,p_until) returning id into rid;
 return jsonb_build_object('ok',true,'id',rid);
 elsif p_action='update' then
 update kypy_private.kypyn_reminders set title=btrim(p_title),start_date=p_date,clock_time=p_time,repeat=p_repeat,until_date=p_until,revision=revision+1 where user_id=uid and id=p_id and revision=p_revision;
 get diagnostics n=row_count;return jsonb_build_object('ok',n=1);
 elsif p_action='delete' then
 delete from kypy_private.kypyn_reminders where user_id=uid and id=p_id and revision=p_revision;
 get diagnostics n=row_count;return jsonb_build_object('ok',n=1);
 else raise exception 'Unsupported action' using errcode='22023';end if;
end $$;
revoke all on function kypy_private.kypyn_notification_manage(uuid,text,jsonb,uuid,bigint,text,date,time,text,date) from public,anon,authenticated;
grant execute on function kypy_private.kypyn_notification_manage(uuid,text,jsonb,uuid,bigint,text,date,time,text,date) to authenticated;
create function public.kypyn_notification_manage(p_owner uuid,p_action text,p_settings jsonb default null,p_id uuid default null,p_revision bigint default null,p_title text default null,p_date date default null,p_time time default null,p_repeat text default null,p_until date default null) returns jsonb language sql security invoker set search_path='' as $$select kypy_private.kypyn_notification_manage(p_owner,p_action,p_settings,p_id,p_revision,p_title,p_date,p_time,p_repeat,p_until)$$;
revoke all on function public.kypyn_notification_manage(uuid,text,jsonb,uuid,bigint,text,date,time,text,date) from public,anon,authenticated;
grant execute on function public.kypyn_notification_manage(uuid,text,jsonb,uuid,bigint,text,date,time,text,date) to authenticated;
