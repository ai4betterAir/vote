-- Applied production migration 20261212123624; requires the 5.5.2 active Master Admin session helper.
create function kypy_private.kypyn_admin_metrics(p_period text default 'daily')
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare step_size interval; bins integer; end_bucket timestamp; now_local timestamp:=now() at time zone 'Australia/Sydney'; result jsonb;
begin
 if not kypy_private.kypyn_active_master_session() then raise exception 'Master Admin access required' using errcode='42501';end if;
 case p_period when 'daily' then step_size:=interval '1 day';bins:=30;end_bucket:=date_trunc('day',now_local);
 when 'weekly' then step_size:=interval '1 week';bins:=12;end_bucket:=date_trunc('week',now_local);
 when 'monthly' then step_size:=interval '1 month';bins:=12;end_bucket:=date_trunc('month',now_local);
 else raise exception 'Invalid period' using errcode='22023';end case;
 select jsonb_build_object(
 'registered_accounts',(select count(*) from auth.users where not is_anonymous),
 'verified_accounts',(select count(*) from auth.users where not is_anonymous and email_confirmed_at is not null),
 'signed_in_24h',(select count(*) from auth.users where not is_anonymous and last_sign_in_at>=now()-interval '24 hours'),
 'signed_in_7d',(select count(*) from auth.users where not is_anonymous and last_sign_in_at>=now()-interval '7 days'),
 'signed_in_30d',(select count(*) from auth.users where not is_anonymous and last_sign_in_at>=now()-interval '30 days'),
 'workspaces',(select count(*) from public.kypyn_workspaces),
 'memberships',(select count(*) from public.kypyn_workspace_memberships),
 'unique_workspace_members',(select count(distinct user_id) from public.kypyn_workspace_memberships),
 'workspace_admins',(select count(distinct user_id) from public.kypyn_workspace_memberships where role='workspace_admin'),
 'master_admins',(select count(*) from public.kypyn_platform_admins),
 'period',p_period,'timezone','Australia/Sydney','as_of',now(),
 'registration_trend',(select coalesce(jsonb_agg(jsonb_build_object('start',b.start_at::date,'count',b.total) order by b.start_at),'[]'::jsonb) from (
 select g.start_at,count(u.id) as total
 from generate_series(end_bucket-step_size*(bins-1),end_bucket,step_size) g(start_at)
 left join auth.users u on not u.is_anonymous and u.created_at>=g.start_at at time zone 'Australia/Sydney' and u.created_at<(g.start_at+step_size) at time zone 'Australia/Sydney' and u.created_at<=now()
 group by g.start_at) b)
 ) into result;
 return result;
end $$;
revoke all on function kypy_private.kypyn_admin_metrics(text) from public,anon,authenticated;
grant execute on function kypy_private.kypyn_admin_metrics(text) to authenticated;
create function public.kypyn_admin_metrics(p_period text default 'daily') returns jsonb
language sql stable security invoker set search_path='' as $$ select kypy_private.kypyn_admin_metrics(p_period) $$;
revoke all on function public.kypyn_admin_metrics(text) from public,anon,authenticated;
grant execute on function public.kypyn_admin_metrics(text) to authenticated;
