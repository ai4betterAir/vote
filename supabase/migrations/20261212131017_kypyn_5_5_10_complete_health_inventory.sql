-- Applied production migration 20261212131017; includes recovery table in health inventory.
CREATE OR REPLACE FUNCTION kypy_private.kypyn_system_health()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare today date:=(now() at time zone 'Australia/Sydney')::date; protected_count int;
begin
 if not kypy_private.kypyn_active_master_session() then raise exception 'Master Admin access required' using errcode='42501';end if;
 select count(*) into protected_count from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace where c.relrowsecurity and ((n.nspname='public' and c.relname in ('kypyn_platform_admins','kypyn_workspaces','kypyn_workspace_memberships','kypyn_admin_audit')) or (n.nspname='kypy_private' and c.relname in ('kypyn_activity_days','kypyn_activity_preferences','kypyn_system_incidents','kypyn_recovery_records')));
 return jsonb_build_object('checked_at',now(),'database_reachable',true,'rls_protected_tables',protected_count,'rls_expected_tables',8,'expired_activity_rows',(select count(*) from kypy_private.kypyn_activity_days where activity_date<today-89),'open_incidents',(select count(*) from kypy_private.kypyn_system_incidents where resolved_at is null),'incidents',(select coalesce(jsonb_agg(to_jsonb(i) order by i.reported_at desc),'[]'::jsonb) from (select id,category,reported_at,resolved_at from kypy_private.kypyn_system_incidents order by reported_at desc limit 50) i));
end $function$
;
