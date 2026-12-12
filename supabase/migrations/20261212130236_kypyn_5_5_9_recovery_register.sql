-- Applied production migration 20261212130236; recovery attestation register.
create table kypy_private.kypyn_recovery_records(
 id uuid primary key default gen_random_uuid(),
 kind text not null check(kind in ('backup','restore_drill')),
 scope text not null check(scope in ('database','storage','local_records','configuration')),
 performed_on date not null,
 outcome text not null check(outcome in ('passed','failed')),
 recorded_at timestamptz not null default now(),
 recorded_by uuid not null
);
alter table kypy_private.kypyn_recovery_records enable row level security;
revoke all on kypy_private.kypyn_recovery_records from public,anon,authenticated,service_role;
create index kypyn_recovery_recorded_idx on kypy_private.kypyn_recovery_records(recorded_at desc);
create function kypy_private.kypyn_recovery_status() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not kypy_private.kypyn_active_master_session() then raise exception 'Master Admin access required' using errcode='42501';end if;
 return jsonb_build_object('checked_at',now(),'analytics_retention_days',90,'provider_backup_status','unverified','records',(select coalesce(jsonb_agg(to_jsonb(r) order by r.recorded_at desc),'[]'::jsonb) from (select id,kind,scope,performed_on,outcome,recorded_at from kypy_private.kypyn_recovery_records order by recorded_at desc limit 50) r));
end $$;
create function kypy_private.kypyn_record_recovery(p_kind text,p_scope text,p_date date,p_outcome text) returns uuid language plpgsql security definer set search_path='' as $$
declare rid uuid;
begin
 if not kypy_private.kypyn_active_master_session() then raise exception 'Master Admin access required' using errcode='42501';end if;
 if p_kind is null or p_kind not in ('backup','restore_drill') or p_scope is null or p_scope not in ('database','storage','local_records','configuration') or p_outcome is null or p_outcome not in ('passed','failed') or p_date is null or not isfinite(p_date) or p_date>(now() at time zone 'Australia/Sydney')::date then raise exception 'Invalid recovery record' using errcode='22023';end if;
 insert into kypy_private.kypyn_recovery_records(kind,scope,performed_on,outcome,recorded_by) values(p_kind,p_scope,p_date,p_outcome,auth.uid()) returning id into rid;
 insert into public.kypyn_admin_audit(actor_user_id,action) values(auth.uid(),'recovery:'||p_kind||':'||p_outcome);
 return rid;
end $$;
revoke all on function kypy_private.kypyn_recovery_status(),kypy_private.kypyn_record_recovery(text,text,date,text) from public,anon,authenticated;
grant execute on function kypy_private.kypyn_recovery_status(),kypy_private.kypyn_record_recovery(text,text,date,text) to authenticated;
create function public.kypyn_recovery_status() returns jsonb language sql stable security invoker set search_path='' as $$select kypy_private.kypyn_recovery_status()$$;
create function public.kypyn_record_recovery(p_kind text,p_scope text,p_date date,p_outcome text) returns uuid language sql security invoker set search_path='' as $$select kypy_private.kypyn_record_recovery(p_kind,p_scope,p_date,p_outcome)$$;
revoke all on function public.kypyn_recovery_status(),public.kypyn_record_recovery(text,text,date,text) from public,anon,authenticated;
grant execute on function public.kypyn_recovery_status(),public.kypyn_record_recovery(text,text,date,text) to authenticated;
