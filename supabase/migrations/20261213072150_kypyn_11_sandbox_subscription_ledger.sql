-- Applied production migration; sandbox records only.
create table kypy_private.kypyn_billing_test_customers(
 user_id uuid primary key references auth.users(id) on delete cascade,
 customer_id text not null unique check(customer_id ~ '^cus_[A-Za-z0-9]{1,100}$'),
 created_at timestamptz not null default now()
);
create table kypy_private.kypyn_billing_test_subscriptions(
 subscription_id text primary key check(subscription_id ~ '^sub_[A-Za-z0-9]{1,100}$'),
 customer_id text not null references kypy_private.kypyn_billing_test_customers(customer_id) on delete cascade,
 plan text not null check(plan in ('plus','team')),
 interval_name text not null check(interval_name in ('month','year')),
 status text not null check(status in ('incomplete','incomplete_expired','trialing','active','past_due','canceled','unpaid','paused')),
 period_end timestamptz not null,
 cancel_at_period_end boolean not null,
 observed_at timestamptz not null,
 updated_at timestamptz not null default now()
);
create table kypy_private.kypyn_billing_test_events(
 event_id text primary key check(event_id ~ '^evt_[A-Za-z0-9]{1,100}$'),
 subscription_id text not null references kypy_private.kypyn_billing_test_subscriptions(subscription_id) on delete cascade,
 received_at timestamptz not null default now()
);
alter table kypy_private.kypyn_billing_test_customers enable row level security;
alter table kypy_private.kypyn_billing_test_subscriptions enable row level security;
alter table kypy_private.kypyn_billing_test_events enable row level security;
revoke all on kypy_private.kypyn_billing_test_customers,kypy_private.kypyn_billing_test_subscriptions,kypy_private.kypyn_billing_test_events from public,anon,authenticated,service_role;
create function kypy_private.kypyn_billing_test_reconcile(p_event text,p_customer text,p_subscription text,p_plan text,p_interval text,p_status text,p_period_end timestamptz,p_cancel boolean,p_observed timestamptz,p_livemode boolean) returns boolean language plpgsql security definer set search_path='' as $$
declare prior kypy_private.kypyn_billing_test_subscriptions%rowtype;
begin
 if p_livemode is distinct from false or p_observed is null or p_observed>clock_timestamp()+interval '30 seconds' or p_observed<clock_timestamp()-interval '10 minutes' then raise exception 'Only recent sandbox observations accepted' using errcode='22023';end if;
 if p_event is null or p_event !~ '^evt_[A-Za-z0-9]{1,100}$' then raise exception 'Invalid event' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_customer,111));
 if not exists(select 1 from kypy_private.kypyn_billing_test_customers where customer_id=p_customer) then raise exception 'Unknown sandbox customer' using errcode='42501';end if;
 if exists(select 1 from kypy_private.kypyn_billing_test_events where event_id=p_event) then return false;end if;
 select * into prior from kypy_private.kypyn_billing_test_subscriptions where subscription_id=p_subscription for update;
 if found and prior.customer_id<>p_customer then raise exception 'Customer mismatch' using errcode='42501';end if;
 if found and prior.observed_at>=p_observed then return false;end if;
 insert into kypy_private.kypyn_billing_test_subscriptions(subscription_id,customer_id,plan,interval_name,status,period_end,cancel_at_period_end,observed_at)
 values(p_subscription,p_customer,p_plan,p_interval,p_status,p_period_end,p_cancel,p_observed)
 on conflict(subscription_id) do update set plan=excluded.plan,interval_name=excluded.interval_name,status=excluded.status,period_end=excluded.period_end,cancel_at_period_end=excluded.cancel_at_period_end,observed_at=excluded.observed_at,updated_at=now() where kypyn_billing_test_subscriptions.customer_id=excluded.customer_id and kypyn_billing_test_subscriptions.observed_at<excluded.observed_at;
 if not found then return false;end if;
 insert into kypy_private.kypyn_billing_test_events(event_id,subscription_id) values(p_event,p_subscription);
 return true;
end $$;
revoke all on function kypy_private.kypyn_billing_test_reconcile(text,text,text,text,text,text,timestamptz,boolean,timestamptz,boolean) from public,anon,authenticated,service_role;
create function kypy_private.kypyn_billing_test_read(p_owner uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=kypy_private.kypyn_cloud_session_user();
begin
 if uid is null or uid is distinct from p_owner then raise exception 'Verified owner required' using errcode='42501';end if;
 return jsonb_build_object('checkout_enabled',false,'mode','sandbox_only','subscriptions',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from (select s.plan,s.interval_name,s.status,s.period_end,s.cancel_at_period_end from kypy_private.kypyn_billing_test_subscriptions s join kypy_private.kypyn_billing_test_customers c on c.customer_id=s.customer_id where c.user_id=uid order by s.updated_at desc limit 20)x));
end $$;
revoke all on function kypy_private.kypyn_billing_test_read(uuid) from public,anon,authenticated,service_role;
grant execute on function kypy_private.kypyn_billing_test_read(uuid) to authenticated;
create function public.kypyn_billing_test_read(p_owner uuid) returns jsonb language sql security invoker set search_path='' as $$select kypy_private.kypyn_billing_test_read(p_owner)$$;
revoke all on function public.kypyn_billing_test_read(uuid) from public,anon,authenticated,service_role;
grant execute on function public.kypyn_billing_test_read(uuid) to authenticated;
