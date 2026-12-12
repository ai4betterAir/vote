-- Applied production migration 20261212120016; requires 5.5 role registry.
create function kypy_private.kypyn_active_master_session() returns boolean
language sql stable security definer set search_path='' as $$
 select kypy_private.kypyn_is_master_admin() and exists(
 select 1 from auth.sessions s where s.user_id=auth.uid()
 and s.id::text=(auth.jwt()->>'session_id')
 and (s.not_after is null or s.not_after>now()))
$$;
create function kypy_private.kypyn_eligible_member(target_user uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select kypy_private.kypyn_active_master_session() and exists(
 select 1 from auth.users u where u.id=target_user and u.email_confirmed_at is not null and not u.is_anonymous)
$$;
revoke all on function kypy_private.kypyn_active_master_session(),kypy_private.kypyn_eligible_member(uuid) from public,anon,authenticated;
grant execute on function kypy_private.kypyn_active_master_session(),kypy_private.kypyn_eligible_member(uuid) to authenticated;
grant insert(name),update(name) on public.kypyn_workspaces to authenticated;
grant insert(workspace_id,user_id,role),update(role),delete on public.kypyn_workspace_memberships to authenticated;
create policy kypyn_master_create_workspace on public.kypyn_workspaces for insert to authenticated with check ((select kypy_private.kypyn_active_master_session()));
create policy kypyn_master_rename_workspace on public.kypyn_workspaces for update to authenticated using ((select kypy_private.kypyn_active_master_session())) with check ((select kypy_private.kypyn_active_master_session()));
create policy kypyn_master_assign_membership on public.kypyn_workspace_memberships for insert to authenticated with check ((select kypy_private.kypyn_active_master_session()) and kypy_private.kypyn_eligible_member(user_id));
create policy kypyn_master_change_membership on public.kypyn_workspace_memberships for update to authenticated using ((select kypy_private.kypyn_active_master_session())) with check ((select kypy_private.kypyn_active_master_session()) and kypy_private.kypyn_eligible_member(user_id));
create policy kypyn_master_remove_membership on public.kypyn_workspace_memberships for delete to authenticated using ((select kypy_private.kypyn_active_master_session()));
-- Admin registry reads require a live session; all existing ordinary membership reads remain scoped.
alter policy kypyn_read_own_platform_role on public.kypyn_platform_admins using (user_id=(select auth.uid()) and (select kypy_private.kypyn_active_master_session()));
alter policy kypyn_read_scoped_workspaces on public.kypyn_workspaces using ((select kypy_private.kypyn_active_master_session()) or kypy_private.kypyn_workspace_role(id) is not null);
alter policy kypyn_read_scoped_memberships on public.kypyn_workspace_memberships using ((select kypy_private.kypyn_active_master_session()) or kypy_private.kypyn_workspace_role(workspace_id)='workspace_admin' or (user_id=(select auth.uid()) and kypy_private.kypyn_workspace_role(workspace_id) is not null));
