-- Applied production migration 20261212125730; admin health and maintenance.
create table kypy_private.kypyn_system_incidents(
 id uuid primary key default gen_random_uuid(),
 category text not null check(category in ('authentication','database','workspace','analytics','export','mobile','integration','other')),
 reported_at timestamptz not null default now(),
 reporter_id uuid not null,
 resolved_at timestamptz,
 resolved_by uuid
);
alter table kypy_private.kypyn_system_incidents enable row level security;
revoke all on kypy_private.kypyn_system_incidents from public,anon,authenticated,service_role;
create index kypyn_incident_reported_idx on kypy_private.kypyn_system_incidents(reported_at desc);
create function kypy_private.kypyn_system_health() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare today date:=(now() at time zone 'Australia/Sydney')::date; protected_count int;
begin
 if not kypy_private.kypyn_active_master_session() then raise exception 'Master Admin access required' using errcode='42501';end if;
 select count(*) into protected_count from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace where c.relrowsecurity and ((n.nspname='public' and c.relname in ('kypyn_platform_admins','kypyn_workspaces','kypyn_workspace_memberships','kypyn_admin_audit')) or (n.nspname='kypy_private' and c.relname in ('kypyn_activity_days','kypyn_activity_preferences','kypyn_system_incidents')));
 return jsonb_build_object('checked_at',now(),'database_reachable',true,'rls_protected_tables',protected_count,'rls_expected_tables',7,'expired_activity_rows',(select count(*) from kypy_private.kypyn_activity_days where activity_date<today-89),'open_incidents',(select count(*) from kypy_private.kypyn_system_incidents where resolved_at is null),'incidents',(select coalesce(jsonb_agg(to_jsonb(i) order by i.reported_at desc),'[]'::jsonb) from (select id,category,reported_at,resolved_at from kypy_private.kypyn_system_incidents order by reported_at desc limit 50) i));
end $$;
create function kypy_private.kypyn_system_maintenance(p_action text,p_category text default null,p_incident uuid default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare n bigint; incident_id uuid; today date:=(now() at time zone 'Australia/Sydney')::date;
begin
 if not kypy_private.kypyn_active_master_session() then raise exception 'Master Admin access required' using errcode='42501';end if;
 case p_action
 when 'report' then
  if p_category is null or p_category not in ('authentication','database','workspace','analytics','export','mobile','integration','other') then raise exception 'Invalid category' using errcode='22023';end if;
  insert into kypy_private.kypyn_system_incidents(category,reporter_id) values(p_category,auth.uid()) returning id into incident_id;
  insert into public.kypyn_admin_audit(actor_user_id,action) values(auth.uid(),'system_incident:report');
  return jsonb_build_object('incident_id',incident_id);
 when 'resolve' then
  if p_incident is null then raise exception 'Incident required' using errcode='22023';end if;
  update kypy_private.kypyn_system_incidents set resolved_at=now(),resolved_by=auth.uid() where id=p_incident and resolved_at is null;
  get diagnostics n=row_count;
  if n<>1 then raise exception 'Open incident not found' using errcode='22023';end if;
  insert into public.kypyn_admin_audit(actor_user_id,action) values(auth.uid(),'system_incident:resolve');
  return jsonb_build_object('resolved',true);
 when 'purge_expired_activity' then
  delete from kypy_private.kypyn_activity_days where activity_date<today-89;
  get diagnostics n=row_count;
  insert into public.kypyn_admin_audit(actor_user_id,action) values(auth.uid(),'activity:purge_expired');
  return jsonb_build_object('deleted',n);
 else raise exception 'Unsupported maintenance action' using errcode='22023';
 end case;
end $$;
revoke all on function kypy_private.kypyn_system_health(),kypy_private.kypyn_system_maintenance(text,text,uuid) from public,anon,authenticated;
grant execute on function kypy_private.kypyn_system_health(),kypy_private.kypyn_system_maintenance(text,text,uuid) to authenticated;
create function public.kypyn_system_health() returns jsonb language sql stable security invoker set search_path='' as $$select kypy_private.kypyn_system_health()$$;
create function public.kypyn_system_maintenance(p_action text,p_category text default null,p_incident uuid default null) returns jsonb language sql security invoker set search_path='' as $$select kypy_private.kypyn_system_maintenance(p_action,p_category,p_incident)$$;
revoke all on function public.kypyn_system_health(),public.kypyn_system_maintenance(text,text,uuid) from public,anon,authenticated;
grant execute on function public.kypyn_system_health(),public.kypyn_system_maintenance(text,text,uuid) to authenticated;
