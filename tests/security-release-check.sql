-- Read-only release assertion for the Kypyn schema, not legacy voting.
do $audit$
begin
 if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind='r' and (n.nspname='kypy_private' or (n.nspname='public' and (c.relname like 'kypyn_%' or c.relname='surma_private_items'))) and (not c.relrowsecurity or has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE') or (n.nspname='kypy_private' and has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE')))) then raise exception 'Kypyn table exposure check failed'; end if;
 if (select count(*) from storage.buckets where id in ('kypyn-private-files','kypyn-shared-attachments','kypyn-direct-attachments') and not public and file_size_limit=10485760)<>3 then raise exception 'Kypyn private bucket check failed';end if;
 if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'kypyn_%' and (has_function_privilege('anon',p.oid,'EXECUTE') or (p.prosecdef and has_function_privilege('authenticated',p.oid,'EXECUTE')))) then raise exception 'Kypyn public function exposure check failed';end if;
end $audit$;
select 'PASS Kypyn scoped table RLS, direct grants, private buckets and public function exposure' as result;