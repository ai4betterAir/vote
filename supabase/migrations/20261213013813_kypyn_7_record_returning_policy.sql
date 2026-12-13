-- Applied production migration.
create function kypy_private.kypyn_record_row_visible(w uuid,r uuid,k text) returns boolean language sql stable security definer set search_path='' as $$
select kypy_private.kypyn_cloud_session_user() is not null and kypy_private.kypyn_workspace_role(w) is not null and (k<>'document' or kypy_private.kypyn_workspace_role(w)='workspace_admin' or not exists(select 1 from kypy_private.kypyn_restricted_documents d where d.record_id=r) or exists(select 1 from kypy_private.kypyn_document_viewers v where v.record_id=r and v.user_id=auth.uid()) or exists(select 1 from kypy_private.kypyn_record_editors e where e.record_id=r and e.user_id=auth.uid()))
$$;
revoke all on function kypy_private.kypyn_record_row_visible(uuid,uuid,text) from public,anon,authenticated;
grant execute on function kypy_private.kypyn_record_row_visible(uuid,uuid,text) to authenticated;
alter policy team_records_read on public.kypyn_team_records using (kypy_private.kypyn_record_row_visible(workspace_id,id,kind));
