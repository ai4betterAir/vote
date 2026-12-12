-- Applied production migration 20261212124017; opt-in activity analytics.
create table kypy_private.kypyn_activity_preferences (
 user_id uuid primary key references auth.users(id) on delete cascade,
 enabled boolean not null default false
);
create table kypy_private.kypyn_activity_days (
 user_id uuid not null references auth.users(id) on delete cascade,
 activity_date date not null,
 component text not null check(component in ('home','dashboard','calendar','cloud','pinboard','whiteboard','tasks','documents','files','teams','events','connect')),
 viewport text not null check(viewport in ('compact','medium','wide')),
 primary key(user_id,activity_date,component,viewport)
);
create index kypyn_activity_date_idx on kypy_private.kypyn_activity_days(activity_date);
alter table kypy_private.kypyn_activity_preferences enable row level security;
alter table kypy_private.kypyn_activity_days enable row level security;
revoke all on kypy_private.kypyn_activity_preferences,kypy_private.kypyn_activity_days from public,anon,authenticated,service_role;
create function kypy_private.kypyn_activity_user() returns uuid language sql stable security definer set search_path='' as $$
 select u.id from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null and not u.is_anonymous and exists(select 1 from auth.sessions s where s.user_id=u.id and s.id::text=auth.jwt()->>'session_id' and (s.not_after is null or s.not_after>now()))
$$;
create function kypy_private.kypyn_activity_preference(p_enabled boolean default null) returns boolean language plpgsql security definer set search_path='' as $$
declare uid uuid:=kypy_private.kypyn_activity_user(); result boolean;
begin
 if uid is null then raise exception 'Verified session required' using errcode='42501';end if;
 if p_enabled is not null then
  insert into kypy_private.kypyn_activity_preferences(user_id,enabled) values(uid,p_enabled) on conflict(user_id) do update set enabled=excluded.enabled;
  if not p_enabled then delete from kypy_private.kypyn_activity_days where user_id=uid;end if;
 end if;
 select enabled into result from kypy_private.kypyn_activity_preferences where user_id=uid;
 return coalesce(result,false);
end $$;
create function kypy_private.kypyn_record_activity(p_component text,p_viewport text) returns boolean language plpgsql security definer set search_path='' as $$
declare uid uuid:=kypy_private.kypyn_activity_user(); enabled_now boolean; today date:=(now() at time zone 'Australia/Sydney')::date;
begin
 if uid is null then raise exception 'Verified session required' using errcode='42501';end if;
 if p_component is null or p_component not in ('home','dashboard','calendar','cloud','pinboard','whiteboard','tasks','documents','files','teams','events','connect') or p_viewport is null or p_viewport not in ('compact','medium','wide') then raise exception 'Invalid activity category' using errcode='22023';end if;
 select enabled into enabled_now from kypy_private.kypyn_activity_preferences where user_id=uid for update;
 if not coalesce(enabled_now,false) then return false;end if;
 insert into kypy_private.kypyn_activity_days(user_id,activity_date,component,viewport) values(uid,today,p_component,p_viewport) on conflict do nothing;
 delete from kypy_private.kypyn_activity_days where activity_date<today-89;
 return true;
end $$;
create function kypy_private.kypyn_activity_report(p_period text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare step_size interval; bins integer; end_bucket date; today date:=(now() at time zone 'Australia/Sydney')::date; start_day date; result jsonb;
begin
 if not kypy_private.kypyn_active_master_session() then raise exception 'Master Admin access required' using errcode='42501';end if;
 case p_period when 'daily' then step_size:=interval '1 day';bins:=30;end_bucket:=today;
 when 'weekly' then step_size:=interval '1 week';bins:=12;end_bucket:=date_trunc('week',today::timestamp)::date;
 when 'monthly' then step_size:=interval '1 month';bins:=3;end_bucket:=date_trunc('month',today::timestamp)::date;
 else raise exception 'Invalid period' using errcode='22023';end case;
 start_day:=greatest(today-89,(end_bucket-step_size*(bins-1))::date);
 with events as (select * from kypy_private.kypyn_activity_days where activity_date between start_day and today),
 days as (select distinct user_id,activity_date from events)
 select jsonb_build_object('period',p_period,'timezone','Australia/Sydney','start',start_day,'end',today,
 'participants',(select count(distinct user_id) from days),'user_days',(select count(*) from days),
 'component_days',(select count(*) from (select distinct user_id,activity_date,component from events) x),
 'components',(select coalesce(jsonb_agg(jsonb_build_object('label',component,'count',n) order by n desc,component),'[]'::jsonb) from (select component,count(*) n from (select distinct user_id,activity_date,component from events) x group by component) c),
 'viewports',(select coalesce(jsonb_agg(jsonb_build_object('label',viewport,'count',n) order by n desc,viewport),'[]'::jsonb) from (select viewport,count(*) n from (select distinct user_id,activity_date,viewport from events) x group by viewport) c),
 'trend',(select coalesce(jsonb_agg(jsonb_build_object('start',bucket::date,'count',n) order by bucket),'[]'::jsonb) from (select g.bucket,count(distinct d.user_id) n from generate_series((end_bucket-step_size*(bins-1))::timestamp,end_bucket::timestamp,step_size) g(bucket) left join days d on d.activity_date>=g.bucket::date and d.activity_date<(g.bucket+step_size)::date group by g.bucket) t)
 ) into result;
 return result;
end $$;
revoke all on function kypy_private.kypyn_activity_user(),kypy_private.kypyn_activity_preference(boolean),kypy_private.kypyn_record_activity(text,text),kypy_private.kypyn_activity_report(text) from public,anon,authenticated;
grant execute on function kypy_private.kypyn_activity_preference(boolean),kypy_private.kypyn_record_activity(text,text),kypy_private.kypyn_activity_report(text) to authenticated;
create function public.kypyn_activity_preference(p_enabled boolean default null) returns boolean language sql security invoker set search_path='' as $$select kypy_private.kypyn_activity_preference(p_enabled)$$;
create function public.kypyn_record_activity(p_component text,p_viewport text) returns boolean language sql security invoker set search_path='' as $$select kypy_private.kypyn_record_activity(p_component,p_viewport)$$;
create function public.kypyn_activity_report(p_period text) returns jsonb language sql stable security invoker set search_path='' as $$select kypy_private.kypyn_activity_report(p_period)$$;
revoke all on function public.kypyn_activity_preference(boolean),public.kypyn_record_activity(text,text),public.kypyn_activity_report(text) from public,anon,authenticated;
grant execute on function public.kypyn_activity_preference(boolean),public.kypyn_record_activity(text,text),public.kypyn_activity_report(text) to authenticated;
