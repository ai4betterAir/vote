-- Applied production migration 20261212122606; requires the 5.5.2 active Master Admin session helper.
create table public.kypyn_admin_audit (
 id bigint generated always as identity primary key,
 occurred_at timestamptz not null default clock_timestamp(),
 actor_user_id uuid,
 action text not null,
 workspace_id uuid,
 target_user_id uuid,
 previous_role text,
 new_role text
);
alter table public.kypyn_admin_audit enable row level security;
revoke all on public.kypyn_admin_audit from public,anon,authenticated,service_role;
grant select on public.kypyn_admin_audit to authenticated,service_role;
create policy kypyn_master_read_audit on public.kypyn_admin_audit for select to authenticated using ((select kypy_private.kypyn_active_master_session()));
create function kypy_private.kypyn_record_admin_change() returns trigger
language plpgsql security definer set search_path='' as $$
declare w uuid; t uuid; before_role text; after_role text;
begin
 if tg_table_name='kypyn_workspaces' then
  if tg_op='DELETE' then w:=old.id; else w:=new.id; end if;
 elsif tg_table_name='kypyn_workspace_memberships' then
  if tg_op='DELETE' then w:=old.workspace_id;t:=old.user_id;else w:=new.workspace_id;t:=new.user_id;end if;
  if tg_op<>'INSERT' then before_role:=old.role;end if;
  if tg_op<>'DELETE' then after_role:=new.role;end if;
 else
  if tg_op='DELETE' then t:=old.user_id;else t:=new.user_id;end if;
  if tg_op<>'INSERT' then before_role:='master_admin';end if;
  if tg_op<>'DELETE' then after_role:='master_admin';end if;
 end if;
 insert into public.kypyn_admin_audit(actor_user_id,action,workspace_id,target_user_id,previous_role,new_role)
 values(auth.uid(),tg_table_name||':'||lower(tg_op),w,t,before_role,after_role);
 if tg_op='DELETE' then return old;end if;return new;
end $$;
revoke all on function kypy_private.kypyn_record_admin_change() from public,anon,authenticated,service_role;
create trigger kypyn_audit_workspace after insert or update or delete on public.kypyn_workspaces for each row execute function kypy_private.kypyn_record_admin_change();
create trigger kypyn_audit_membership after insert or update or delete on public.kypyn_workspace_memberships for each row execute function kypy_private.kypyn_record_admin_change();
create trigger kypyn_audit_platform_role after insert or update or delete on public.kypyn_platform_admins for each row execute function kypy_private.kypyn_record_admin_change();
create function kypy_private.kypyn_find_account(p_lookup text)
returns table(user_id uuid,email text,created_at timestamptz,verified boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if not kypy_private.kypyn_active_master_session() then raise exception 'Master Admin access required' using errcode='42501';end if;
 if p_lookup is null or length(btrim(p_lookup)) not between 3 and 320 then raise exception 'Enter an exact email or user UUID' using errcode='22023';end if;
 return query select u.id,u.email::text,u.created_at,(u.email_confirmed_at is not null and not u.is_anonymous)
 from auth.users u where not u.is_anonymous and (u.id::text=lower(btrim(p_lookup)) or lower(u.email)=lower(btrim(p_lookup))) order by u.id limit 10;
end $$;
revoke all on function kypy_private.kypyn_find_account(text) from public,anon,authenticated;
grant execute on function kypy_private.kypyn_find_account(text) to authenticated;
create function public.kypyn_admin_find_account(p_lookup text)
returns table(user_id uuid,email text,created_at timestamptz,verified boolean)
language sql stable security invoker set search_path='' as $$
 select * from kypy_private.kypyn_find_account(p_lookup)
$$;
revoke all on function public.kypyn_admin_find_account(text) from public,anon,authenticated;
grant execute on function public.kypyn_admin_find_account(text) to authenticated;
