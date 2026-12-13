-- Applied production migration.
create or replace function kypy_private.kypyn_is_master_admin() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.kypyn_platform_admins a where a.user_id=kypy_private.kypyn_cloud_session_user())
$$;
create function kypy_private.kypyn_account_security(p_owner uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=kypy_private.kypyn_cloud_session_user();s record;f bigint;
begin
 if uid is null or uid is distinct from p_owner then raise exception 'Verified current session required' using errcode='42501';end if;
 select aal::text as assurance,factor_id into s from auth.sessions where user_id=uid and id::text=auth.jwt()->>'session_id' and (not_after is null or not_after>now());
 select count(*) into f from auth.mfa_factors where user_id=uid and status::text='verified';
 return jsonb_build_object('verified_session',true,'master_admin',kypy_private.kypyn_is_master_admin(),'verified_factors',f,'mfa_session',coalesce(s.assurance='aal2' and auth.jwt()->>'aal'='aal2' and f>0,false),'mfa_enforced',false);
end $$;
revoke all on function kypy_private.kypyn_account_security(uuid) from public,anon,authenticated,service_role;
grant execute on function kypy_private.kypyn_account_security(uuid) to authenticated;
create function public.kypyn_account_security(p_owner uuid) returns jsonb language sql stable security invoker set search_path='' as $$select kypy_private.kypyn_account_security(p_owner)$$;
revoke all on function public.kypyn_account_security(uuid) from public,anon,authenticated,service_role;
grant execute on function public.kypyn_account_security(uuid) to authenticated;
