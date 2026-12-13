-- Applied production migration; meeting provider session verification.
create function public.kypyn_provider_session() returns boolean language sql stable security invoker set search_path='' as $$select kypy_private.kypyn_cloud_session_user() is not null$$;
revoke all on function public.kypyn_provider_session() from public,anon,authenticated;
grant execute on function public.kypyn_provider_session() to authenticated;
