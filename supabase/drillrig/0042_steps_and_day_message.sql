-- 0042 (22 Dec 2026): where new people stop, and the 9 PM message to the super admin. Safe to run again.
-- Needs 0034 (push_sub), 0038 (alert_queue, alert_ping), 0040 (usage_people, usage_signs), 0041 (alert kinds).
--  drillrig_admin_steps()          everyone who signed in, with the last step reached (nothing new is recorded; read from what is saved)
--  drillrig_admin_day_message()    is the 9 PM message on, and for how many phones; true / false turns it on / off
--  drillrig_admin_day_test()       today's message now
begin;

/** 1 signed in · 2 made the business · 3 saved company details · 4 added a customer · 5 first bill · 6 three bills or more.
    A later step counts the earlier ones too. Staff who joined by an invite, and the super admin's own test business, are left out. */
create or replace function public.drillrig_admin_steps()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
    perform drillrig.require_admin();
    return (
        with own as materialized (
            select m.user_id, co.id, co.name,
                   (select count(*) from drillrig.record r where r.company_id = co.id and r.kind = 'bill' and not r.deleted) as bills,
                   exists (select 1 from drillrig.record r where r.company_id = co.id and r.kind = 'customer') as cust,
                   exists (select 1 from drillrig.record r where r.company_id = co.id and r.kind = 'setting' and r.id = 'brand') as details
            from drillrig.member m join drillrig.company co on co.id = m.company_id
            where m.role = 'owner' and m.status = 'active'),
        step as (
            select u.id as user_id, o.id as company_id, o.name as business, coalesce(o.bills, 0) as bills,
                   case when o.id is null then 1 when o.bills >= 3 then 6 when o.bills > 0 then 5 when o.cust then 4 when o.details then 3 else 2 end as step
            from auth.users u
            left join lateral (select x.* from own x where x.user_id = u.id order by x.bills desc, x.cust desc, x.details desc limit 1) o on true
            where not exists (select 1 from drillrig.admin a where a.user_id = u.id)
              and (o.id is not null or not exists (select 1 from drillrig.member m where m.user_id = u.id))
              and not exists (select 1 from own x join drillrig.admin a on a.user_id = x.user_id where x.id = o.id))
        select coalesce(jsonb_agg(jsonb_build_object(
                'user_id', s.user_id, 'name', u.raw_user_meta_data->>'full_name', 'email', u.email,
                'phone', (select f.phone from drillrig.profile f where f.user_id = s.user_id),
                'company_id', s.company_id, 'business', s.business, 'bills', s.bills, 'step', s.step, 'created_at', u.created_at,
                'last_at', greatest(u.created_at, u.last_sign_in_at,
                    (select max(d.last_at) from drillrig.usage_day d where d.user_id = s.user_id),
                    (select max(v.last_seen) from drillrig.device v where v.user_id = s.user_id),
                    (select max(a.at) from drillrig.activity a where a.actor = s.user_id))) order by u.created_at desc), '[]'::jsonb)
        from step s join auth.users u on u.id = s.user_id);
end;
$$;

create table if not exists drillrig.day_message (
    id        integer primary key default 1 check (id = 1),
    is_on     boolean not null default true,
    sent_day  date
);
insert into drillrig.day_message (id) values (1) on conflict do nothing;
alter table drillrig.day_message enable row level security; -- no policies: only through the functions below
revoke all on drillrig.day_message from public, anon, authenticated;

alter table drillrig.alert_queue drop constraint if exists alert_queue_kind_check;
alter table drillrig.alert_queue add constraint alert_queue_kind_check check (kind in ('bill', 'paid', 'ask', 'joined', 'answer', 'tester', 'store', 'day'));

/** Today's numbers, counted the same way as the Usage page. Only counts: no names go on the phone message. */
create or replace function drillrig.day_numbers()
returns jsonb language sql stable security definer set search_path = '' as $$
    with t as (select (now() at time zone 'Asia/Kolkata')::date as d),
    p as materialized (select x.user_id from drillrig.usage_people() x),
    made as (
        select r.created_by as user_id from drillrig.record r join p on p.user_id = r.created_by
        where r.kind = 'bill' and not r.deleted
          and ((select min(a.at) from drillrig.activity a where a.company_id = r.company_id and a.kind = 'bill' and a.record_id = r.id and a.action = 'create') at time zone 'Asia/Kolkata')::date = (select d from t))
    select jsonb_build_object(
        'came', (select count(distinct s.user_id) from drillrig.usage_signs((select d from t)) s join p on p.user_id = s.user_id where s.day = (select d from t)),
        'new', (select count(*) from p join auth.users u on u.id = p.user_id where (u.created_at at time zone 'Asia/Kolkata')::date = (select d from t)),
        'bills', (select count(*) from made), 'makers', (select count(distinct user_id) from made),
        'payments', (select count(*) from drillrig.payment y where y.status = 'pending'),
        'testers', (select count(*) from drillrig.tester y where y.answer = 'yes' and y.added_at is null));
$$;

/** The super admin's phones that have Phone alerts on. */
create or replace function drillrig.admin_phones()
returns table (id bigint, company_id uuid, user_id uuid) language sql stable security definer set search_path = '' as $$
    select s.id, s.company_id, s.user_id from drillrig.push_sub s
    join drillrig.admin a on a.user_id = s.user_id
    join drillrig.member m on m.company_id = s.company_id and m.user_id = s.user_id and m.status = 'active'
    where s.fails < 10;
$$;

create or replace function drillrig.send_day_message()
returns integer language plpgsql security definer set search_path = '' as $$
declare v_phones integer := (select count(*) from drillrig.admin_phones());
begin
    if v_phones > 0 then
        insert into drillrig.alert_queue (company_id, kind, only_to, data)
        select distinct s.company_id, 'day', s.user_id, drillrig.day_numbers() from drillrig.admin_phones() s;
        perform drillrig.alert_ping();
    end if;
    return v_phones;
end;
$$;

/** Called by the clock at 9 PM India time; once a day at most. */
create or replace function drillrig.day_message_tick()
returns integer language plpgsql security definer set search_path = '' as $$
begin
    update drillrig.day_message set sent_day = (now() at time zone 'Asia/Kolkata')::date
        where id = 1 and is_on and sent_day is distinct from (now() at time zone 'Asia/Kolkata')::date;
    if not found then return 0; end if;
    return drillrig.send_day_message();
end;
$$;

create or replace function public.drillrig_admin_day_message(p_on boolean default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
    perform drillrig.require_admin();
    if p_on is not null then
        update drillrig.day_message set is_on = p_on where id = 1;
        perform drillrig.admin_note(case when p_on then 'day_message_on' else 'day_message_off' end, null, '9 PM message', '{}'::jsonb);
    end if;
    return (select jsonb_build_object('on', d.is_on, 'phones', (select count(*) from drillrig.admin_phones())) from drillrig.day_message d where d.id = 1);
end;
$$;

create or replace function public.drillrig_admin_day_test()
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
    perform drillrig.require_admin();
    return jsonb_build_object('phones', drillrig.send_day_message());
end;
$$;

revoke all on function drillrig.day_numbers() from public, anon, authenticated;
revoke all on function drillrig.admin_phones() from public, anon, authenticated;
revoke all on function drillrig.send_day_message() from public, anon, authenticated;
revoke all on function drillrig.day_message_tick() from public, anon, authenticated;
revoke all on function public.drillrig_admin_steps() from public, anon;
revoke all on function public.drillrig_admin_day_message(boolean) from public, anon;
revoke all on function public.drillrig_admin_day_test() from public, anon;
grant execute on function public.drillrig_admin_steps() to authenticated;
grant execute on function public.drillrig_admin_day_message(boolean) to authenticated;
grant execute on function public.drillrig_admin_day_test() to authenticated;

commit;

-- By hand, once (pg_cron runs in UTC; 15:30 UTC = 9 PM in India):
--   select cron.schedule('drillrig-day-message', '30 15 * * *', $$ select drillrig.day_message_tick() $$);
