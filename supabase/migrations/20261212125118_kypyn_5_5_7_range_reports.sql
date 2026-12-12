-- Applied production migration 20261212125118; date-range aggregate reports.
create function kypy_private.kypyn_admin_range_report(p_start date,p_end date) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare today date:=(now() at time zone 'Australia/Sydney')::date; coverage_start date; coverage_end date; result jsonb;
begin
 if not kypy_private.kypyn_active_master_session() then raise exception 'Master Admin access required' using errcode='42501';end if;
 if p_start is null or p_end is null or p_start>p_end or p_end>today or p_end-p_start>365 or not isfinite(p_start) or not isfinite(p_end) then raise exception 'Choose a valid range of up to 366 days ending today or earlier' using errcode='22023';end if;
 coverage_start:=greatest(p_start,today-89,date '2026-12-12');coverage_end:=least(p_end,today);
 if coverage_start>coverage_end then coverage_start:=null;coverage_end:=null;end if;
 with registrations as (
 select u.id, (u.created_at at time zone 'Australia/Sydney')::date as day,u.email_confirmed_at is not null as verified,
 case when upper(btrim(u.raw_user_meta_data->>'country')) ~ '^[A-Z]{2}$' and upper(btrim(u.raw_user_meta_data->>'country')) not in ('ZZ','XA','XB','EU','UN','QO') then upper(btrim(u.raw_user_meta_data->>'country')) else 'Unknown' end as country
 from auth.users u where not u.is_anonymous and u.created_at>=p_start::timestamp at time zone 'Australia/Sydney' and u.created_at<(p_end+1)::timestamp at time zone 'Australia/Sydney' and u.created_at<=now()
 ), events as (
 select * from kypy_private.kypyn_activity_days where activity_date between coverage_start and coverage_end
 ), days as (select distinct user_id,activity_date from events)
 select jsonb_build_object('start',p_start,'end',p_end,'timezone','Australia/Sydney','as_of',now(),'activity_start',coverage_start,'activity_end',coverage_end,
 'registered',(select count(*) from registrations),'verified',(select count(*) from registrations where verified),
 'participants',case when coverage_start is not null then (select count(distinct user_id) from days) else null end,
 'user_days',case when coverage_start is not null then (select count(*) from days) else null end,
 'countries',(select coalesce(jsonb_agg(jsonb_build_object('code',country,'registered',n,'verified',v) order by n desc,country),'[]'::jsonb) from (select country,count(*) n,count(*) filter(where verified) v from registrations group by country) c),
 'components',(select coalesce(jsonb_agg(jsonb_build_object('label',component,'count',n) order by n desc,component),'[]'::jsonb) from (select component,count(*) n from (select distinct user_id,activity_date,component from events) a group by component) c),
 'viewports',(select coalesce(jsonb_agg(jsonb_build_object('label',viewport,'count',n) order by n desc,viewport),'[]'::jsonb) from (select viewport,count(*) n from (select distinct user_id,activity_date,viewport from events) a group by viewport) c),
 'trend',(select coalesce(jsonb_agg(jsonb_build_object('date',g.day::date,'registrations',(select count(*) from registrations r where r.day=g.day::date),'participants',case when g.day::date between coverage_start and coverage_end then (select count(*) from days d where d.activity_date=g.day::date) else null end) order by g.day),'[]'::jsonb) from generate_series(p_start::timestamp,p_end::timestamp,interval '1 day') g(day))
 ) into result;
 return result;
end $$;
revoke all on function kypy_private.kypyn_admin_range_report(date,date) from public,anon,authenticated;
grant execute on function kypy_private.kypyn_admin_range_report(date,date) to authenticated;
create function public.kypyn_admin_range_report(p_start date,p_end date) returns jsonb language sql stable security invoker set search_path='' as $$select kypy_private.kypyn_admin_range_report(p_start,p_end)$$;
revoke all on function public.kypyn_admin_range_report(date,date) from public,anon,authenticated;
grant execute on function public.kypyn_admin_range_report(date,date) to authenticated;
