-- Applied production migration.
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('kypyn-reminder-inbox-v1','*/5 * * * *','select kypy_private.kypyn_generate_reminder_inbox();');
