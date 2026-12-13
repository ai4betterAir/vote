-- Applied production migration; advisory only.
create function kypy_private.kypyn_usage_preview(p_owner uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=kypy_private.kypyn_cloud_session_user();tier text;bytes_used bigint;file_count bigint;unknown_sizes bigint;workspaces bigint;reminders bigint;byte_limit bigint;workspace_limit integer;reminder_limit integer;
begin
 if uid is null or uid is distinct from p_owner then raise exception 'Verified owner required' using errcode='42501';end if;
 select plan into tier from kypy_private.kypyn_membership_grants where user_id=uid and expires_at>now();
 tier:=coalesce(tier,'free');
 byte_limit:=case tier when 'team' then 10737418240 when 'plus' then 2147483648 else 262144000 end;
 workspace_limit:=case tier when 'team' then 30 when 'plus' then 10 else 3 end;
 reminder_limit:=case tier when 'team' then 200 when 'plus' then 100 else 25 end;
 select count(*),coalesce(sum(case when metadata->>'size' ~ '^[0-9]{1,12}$' then (metadata->>'size')::bigint else 0 end),0),count(*) filter(where metadata->>'size' is null or metadata->>'size' !~ '^[0-9]{1,12}$') into file_count,bytes_used,unknown_sizes from storage.objects where bucket_id='kypyn-private-files' and name like uid::text||'/%';
 select count(*) into workspaces from public.kypyn_workspace_memberships where user_id=uid;
 select count(*) into reminders from kypy_private.kypyn_reminders where user_id=uid;
 return jsonb_build_object('plan',tier,'mode','advisory_preview','enforcement_enabled',false,'checkout_enabled',false,
 'private_files',jsonb_build_object('count',file_count,'known_bytes',bytes_used,'unknown_size_count',unknown_sizes,'proposed_limit_bytes',byte_limit),
 'workspace_memberships',jsonb_build_object('count',workspaces,'proposed_limit',workspace_limit),
 'reminders',jsonb_build_object('count',reminders,'proposed_limit',reminder_limit),
 'existing_per_file_limit_bytes',10485760,'existing_reminder_limit',200,
 'proposed_over_limit',jsonb_build_object('private_files',case when bytes_used>byte_limit then true when unknown_sizes>0 then null else false end,'workspace_memberships',workspaces>workspace_limit,'reminders',reminders>reminder_limit),
 'downgrade_policy','preserve_existing_data_and_access');
end $$;
revoke all on function kypy_private.kypyn_usage_preview(uuid) from public,anon,authenticated,service_role;
grant execute on function kypy_private.kypyn_usage_preview(uuid) to authenticated;
create function public.kypyn_usage_preview(p_owner uuid) returns jsonb language sql stable security invoker set search_path='' as $$select kypy_private.kypyn_usage_preview(p_owner)$$;
revoke all on function public.kypyn_usage_preview(uuid) from public,anon,authenticated,service_role;
grant execute on function public.kypyn_usage_preview(uuid) to authenticated;
