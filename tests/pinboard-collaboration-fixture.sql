-- Disposable PostgreSQL fixture, NEVER a production auth/session implementation.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema auth;
create schema kypy_private;
grant usage on schema kypy_private to authenticated;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
insert into auth.users values
('11111111-1111-4111-8111-111111111111','owner@example.invalid',now()),
('22222222-2222-4222-8222-222222222222','viewer@example.invalid',now()),
('33333333-3333-4333-8333-333333333333','editor@example.invalid',now()),
('44444444-4444-4444-8444-444444444444','other@example.invalid',now()),
('55555555-5555-4555-8555-555555555555','unverified@example.invalid',null);
create function auth.uid() returns uuid language sql stable as $uid$ select nullif(current_setting('pinboard.test_uid',true),'')::uuid $uid$;
create function kypy_private.kypyn_cloud_session_user() returns uuid language sql stable security definer set search_path='' as $$
select u.id from auth.users u where u.id=nullif(current_setting('pinboard.test_uid',true),'')::uuid and u.email_confirmed_at is not null
$$;
revoke all on function kypy_private.kypyn_cloud_session_user() from public,anon,authenticated;
grant execute on function kypy_private.kypyn_cloud_session_user() to authenticated;
