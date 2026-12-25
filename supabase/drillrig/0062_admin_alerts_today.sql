-- 0062 (25 Dec 2026): the super admin's Today page and phone messages (canvas boards 4, 5, 6). Safe to run again.
-- Needs 0040 (usage), 0042 (9 PM message), 0049 (app errors), 0056 (tickets), 0058 (payments), 0061 (alert kinds).
--  drillrig.admin_alert        what comes at once: payment, ticket, new user, first bill, app error, tester, every bill; quiet at night
--  drillrig.first_bill         one row per business: when its first bill reached the cloud
--  drillrig.admin_tell()       the one door for a message to the super admin's phones. It never fails the caller.
--  drillrig_admin_alerts()     read or change what comes · drillrig_admin_today()  the numbers and lists of the Today page
-- Nothing that is saved by a business changes. A message that cannot be made never stops a bill, a payment or a sign-in.
begin;

create table if not exists drillrig.admin_alert (
    id       integer primary key default 1 check (id = 1),
    payment  boolean not null default true,
    ticket   boolean not null default true,
    person   boolean not null default true,
    first    boolean not null default true,
    error    boolean not null default true,
    tester   boolean not null default true,
    bill     boolean not null default false,
    quiet    boolean not null default true
);
insert into drillrig.admin_alert (id) values (1) on conflict do nothing;

create table if not exists drillrig.first_bill (
    company_id  uuid primary key references drillrig.company(id) on delete cascade,
    bill_id     text not null,
    at          timestamptz not null default now()
);
create index if not exists first_bill_at_idx on drillrig.first_bill (at);
insert into drillrig.first_bill (company_id, bill_id, at)
select distinct on (r.company_id) r.company_id, r.id, x.at
from drillrig.record r
cross join lateral (select coalesce((select min(a.at) from drillrig.activity a where a.company_id = r.company_id and a.kind = 'bill' and a.record_id = r.id and a.action = 'create'), r.updated_at) as at) x
where r.kind = 'bill' order by r.company_id, x.at, r.id
on conflict do nothing;

create table if not exists drillrig.app_error_told (
    sig     text primary key,
    people  integer not null
);
alter table drillrig.admin_alert enable row level security;     -- no policies: only through the functions below
alter table drillrig.first_bill enable row level security;
alter table drillrig.app_error_told enable row level security;
revoke all on drillrig.admin_alert, drillrig.first_bill, drillrig.app_error_told from public, anon, authenticated;

alter table drillrig.alert_queue add column if not exists not_before timestamptz; -- held for the night, or to come as one
alter table drillrig.alert_queue drop constraint if exists alert_queue_kind_check;
alter table drillrig.alert_queue add constraint alert_queue_kind_check check (kind in ('bill', 'paid', 'ask', 'joined', 'answer', 'tester', 'store', 'day', 'refer', 'today', 'notice', 'ticket', 'ticket_answer', 'staff',
    'adm_pay', 'adm_user', 'adm_first', 'adm_error', 'adm_tester', 'adm_bill', 'adm_stopped'));

-- ---------------------------------------------------------------------------
-- Messages
-- ---------------------------------------------------------------------------

/** The super admin's own test business: never news, never in the numbers. */
create or replace function drillrig.is_admin_company(p_company uuid)
returns boolean language sql stable security definer set search_path = '' as $$
    select exists (select 1 from drillrig.member m join drillrig.admin a on a.user_id = m.user_id
                   where m.company_id = p_company and m.role = 'owner' and m.status = 'active');
$$;

/** When a message may go: now; at the next full hour in India when held (the clock job runs then); at 7 AM when it falls between 10 PM and 7 AM. */
create or replace function drillrig.admin_when(p_now timestamptz, p_hold boolean, p_quiet boolean)
returns timestamptz language plpgsql immutable set search_path = '' as $$
declare v timestamptz := case when p_hold then (date_trunc('hour', p_now at time zone 'Asia/Kolkata') + interval '1 hour') at time zone 'Asia/Kolkata' else p_now end;
        v_local timestamp := v at time zone 'Asia/Kolkata';
begin
    if not p_quiet or extract(hour from v_local) between 7 and 21 then return v; end if;
    return (v_local::date + case when extract(hour from v_local) >= 22 then 1 else 0 end + time '07:00') at time zone 'Asia/Kolkata';
end;
$$;

create or replace function drillrig.admin_tell(p_key text, p_kind text, p_data jsonb, p_hold boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare v_set jsonb; v_at timestamptz;
begin
    select to_jsonb(s) into v_set from drillrig.admin_alert s where s.id = 1;
    if not coalesce((v_set->>p_key)::boolean, false) then return; end if;
    v_at := drillrig.admin_when(now(), p_hold, (v_set->>'quiet')::boolean and p_key not in ('payment', 'ticket'));
    insert into drillrig.alert_queue (company_id, kind, only_to, data, not_before)
    select distinct s.company_id, p_kind, s.user_id,
           jsonb_strip_nulls(p_data) || case when v_at > now() then '{"held": true}'::jsonb else '{}'::jsonb end,
           case when v_at > now() then v_at end
    from drillrig.admin_phones() s;
    if found and v_at <= now() then perform drillrig.alert_ping(); end if;
exception when others then
    raise warning 'drillrig admin alert: %', sqlerrm;
end;
$$;

/** Help tickets go through the same door (before: 0056). step: new, more, not_yet. */
create or replace function drillrig.ticket_tell_admin(p_id bigint, p_step text)
returns void language plpgsql security definer set search_path = '' as $$
begin
    perform drillrig.admin_tell('ticket', 'ticket', (
        select jsonb_build_object('id', t.id, 'kind', t.kind, 'step', p_step, 'business', left(coalesce(c.name, 'No business yet'), 60),
                                  'text', (select left(s.text, 120) from drillrig.ticket_say s where s.ticket_id = t.id and not s.by_admin order by s.id desc limit 1))
        from drillrig.ticket t left join drillrig.company c on c.id = t.company_id where t.id = p_id));
end;
$$;

create or replace function drillrig.admin_alert_payment()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
    begin
        if new.status = 'pending' then
            perform drillrig.admin_tell('payment', 'adm_pay', jsonb_build_object('id', new.id, 'amount', new.amount,
                'business', (select left(c.name, 60) from drillrig.company c where c.id = new.company_id)));
        end if;
    exception when others then raise warning 'drillrig admin alert: %', sqlerrm; end;
    return null;
end;
$$;
drop trigger if exists payment_admin_alert on drillrig.payment;
create trigger payment_admin_alert after insert on drillrig.payment for each row execute function drillrig.admin_alert_payment();

/** Everyone who signed in for the first time in these days: people of a business, and who has no business yet. */
create or replace function drillrig.new_people(p_from date, p_to date)
returns table (user_id uuid, created_at timestamptz) language sql stable security definer set search_path = '' as $$
    with p as materialized (select x.user_id from drillrig.usage_people() x)
    select u.id, u.created_at from auth.users u
    where u.created_at >= p_from::timestamp at time zone 'Asia/Kolkata' and u.created_at < (p_to + 1)::timestamp at time zone 'Asia/Kolkata'
      and (exists (select 1 from p where p.user_id = u.id)
           or (not exists (select 1 from drillrig.member m where m.user_id = u.id) and not exists (select 1 from drillrig.admin a where a.user_id = u.id)));
$$;

/** A new owner made the first business. The first three in an hour come at once, the others as one message. */
create or replace function drillrig.admin_alert_person()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
    begin
        if new.role = 'owner' and new.status = 'active'
           and not exists (select 1 from drillrig.member m where m.user_id = new.user_id and m.company_id <> new.company_id)
           and not exists (select 1 from drillrig.member m where m.company_id = new.company_id and m.user_id <> new.user_id)
           and not drillrig.is_admin_company(new.company_id) then
            perform drillrig.admin_tell('person', 'adm_user', jsonb_build_object('id', new.company_id,
                'business', (select left(c.name, 60) from drillrig.company c where c.id = new.company_id),
                'n', greatest(1, (select count(*) from drillrig.new_people(drillrig.india_day(), drillrig.india_day())))),
                (select count(distinct q.data->>'id') from drillrig.alert_queue q where q.kind = 'adm_user' and q.made_at > now() - interval '1 hour') >= 3);
        end if;
    exception when others then raise warning 'drillrig admin alert: %', sqlerrm; end;
    return null;
end;
$$;
drop trigger if exists member_admin_alert on drillrig.member;
create trigger member_admin_alert after insert on drillrig.member for each row execute function drillrig.admin_alert_person();

/** The first bill of a business (kept in first_bill), and every bill when that switch is on. */
create or replace function drillrig.admin_alert_bill()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_first boolean := false; v_made timestamptz;
begin
    begin
        if not exists (select 1 from drillrig.first_bill f where f.company_id = new.company_id) then
            insert into drillrig.first_bill (company_id, bill_id) values (new.company_id, new.id) on conflict do nothing;
            v_first := found;
        end if;
        if v_first and not drillrig.is_admin_company(new.company_id) then
            perform drillrig.admin_tell('first', 'adm_first', (select jsonb_build_object('id', c.id, 'business', left(c.name, 60),
                'minutes', floor(extract(epoch from now() - c.created_at) / 60)) from drillrig.company c where c.id = new.company_id));
        elsif not v_first and (select s.bill from drillrig.admin_alert s where s.id = 1) and not drillrig.is_admin_company(new.company_id) then
            begin v_made := (new.data->>'createdAt')::timestamptz; exception when others then v_made := null; end;
            if v_made > now() - interval '2 days' then -- old bills sent up from a new phone are not news
                perform drillrig.admin_tell('bill', 'adm_bill', (select jsonb_build_object('id', new.id, 'business', left(c.name, 60), 'total', drillrig.bill_total(new.data),
                    'feet', drillrig.bill_new_feet(new.data), 'docType', new.data #>> '{snapshot,docType}') from drillrig.company c where c.id = new.company_id));
            end if;
        end if;
    exception when others then raise warning 'drillrig admin alert: %', sqlerrm; end;
    return null;
end;
$$;
drop trigger if exists record_admin_alert on drillrig.record;
create trigger record_admin_alert after insert on drillrig.record
    for each row when (new.kind = 'bill' and not new.deleted) execute function drillrig.admin_alert_bill();

/** The same error on a second person's phone; again when twice as many have it. */
create or replace function drillrig.admin_alert_error()
returns trigger language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
    begin
        select count(*) into n from drillrig.app_error a where a.sig = new.sig;
        if n >= 2 and n >= 2 * coalesce((select t.people from drillrig.app_error_told t where t.sig = new.sig), 1) then
            insert into drillrig.app_error_told as t (sig, people) values (new.sig, n) on conflict (sig) do update set people = excluded.people;
            perform drillrig.admin_tell('error', 'adm_error', jsonb_build_object('id', left(new.sig, 8), 'people', n, 'page', new.page, 'version', new.version));
        end if;
    exception when others then raise warning 'drillrig admin alert: %', sqlerrm; end;
    return null;
end;
$$;
drop trigger if exists app_error_admin_alert on drillrig.app_error;
create trigger app_error_admin_alert after insert on drillrig.app_error for each row execute function drillrig.admin_alert_error();

/** "Fixed" took the error off the list: if it comes again, it is told again. */
create or replace function drillrig.admin_error_gone()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
    begin
        delete from drillrig.app_error_told t where not exists (select 1 from drillrig.app_error a where a.sig = t.sig);
    exception when others then raise warning 'drillrig admin alert: %', sqlerrm; end;
    return null;
end;
$$;
drop trigger if exists app_error_gone on drillrig.app_error;
create trigger app_error_gone after delete on drillrig.app_error for each statement execute function drillrig.admin_error_gone();

create or replace function drillrig.admin_alert_tester()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
    begin
        if new.answer = 'yes' and new.added_at is null and (tg_op = 'INSERT' or old.answer is distinct from 'yes') then
            perform drillrig.admin_tell('tester', 'adm_tester', jsonb_build_object('id', left(new.user_id::text, 8), 'business', coalesce(
                (select left(c.name, 60) from drillrig.member m join drillrig.company c on c.id = m.company_id
                 where m.user_id = new.user_id and m.status = 'active' order by (m.role = 'owner') desc, m.created_at limit 1), 'No business yet')));
        end if;
    exception when others then raise warning 'drillrig admin alert: %', sqlerrm; end;
    return null;
end;
$$;
drop trigger if exists tester_admin_alert on drillrig.tester;
create trigger tester_admin_alert after insert or update of answer on drillrig.tester for each row execute function drillrig.admin_alert_tester();

/** What comes to the phones: null reads; { payment: false, day: true, … } changes only those. */
create or replace function public.drillrig_admin_alerts(p jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare k text;
begin
    perform drillrig.require_admin();
    if p is not null then
        for k in select jsonb_object_keys(p) loop
            if jsonb_typeof(p->k) <> 'boolean' then raise exception 'On or off only.'; end if;
            if k = 'day' then update drillrig.day_message set is_on = (p->>k)::boolean where id = 1;
            elsif k in ('payment', 'ticket', 'person', 'first', 'error', 'tester', 'bill', 'quiet') then
                execute format('update drillrig.admin_alert set %I = $1 where id = 1', k) using (p->>k)::boolean;
            else raise exception 'Not a message: %', left(k, 20); end if;
        end loop;
        perform drillrig.admin_note('alerts_set', null, 'My messages', p);
    end if;
    return (select to_jsonb(s) - 'id' from drillrig.admin_alert s where s.id = 1)
        || jsonb_build_object('day', (select d.is_on from drillrig.day_message d where d.id = 1), 'phones', (select count(*) from drillrig.admin_phones()));
end;
$$;

-- ---------------------------------------------------------------------------
-- Numbers
-- ---------------------------------------------------------------------------

/** The day a bill was made: on the phone, or when it reached the cloud, whichever came first (old bills sent up are not today's). */
create or replace function drillrig.bill_made_day(p_data jsonb, p_up timestamptz)
returns date language plpgsql immutable set search_path = '' as $$
declare v timestamptz;
begin
    begin v := (p_data->>'createdAt')::timestamptz; exception when others then v := null; end;
    return (least(v, p_up) at time zone 'Asia/Kolkata')::date;
end;
$$;

/** Bills of every business but the super admin's own, made from p_from on. A bill made then was also saved then, so older rows are not read. */
create or replace function drillrig.made_bills(p_from date)
returns table (company_id uuid, day date, invoice boolean, total numeric, feet numeric) language sql stable security definer set search_path = '' as $$
    with adm as materialized (select m.company_id from drillrig.member m join drillrig.admin a on a.user_id = m.user_id where m.role = 'owner' and m.status = 'active')
    select x.company_id, x.day, drillrig.bill_is_invoice(x.data), drillrig.bill_total(x.data), drillrig.bill_new_feet(x.data)
    from (select r.company_id, r.data, drillrig.bill_made_day(r.data, coalesce((select min(a.at) from drillrig.activity a
                 where a.company_id = r.company_id and a.kind = 'bill' and a.record_id = r.id and a.action = 'create'), r.updated_at)) as day
          from drillrig.record r
          where r.kind = 'bill' and not r.deleted and r.updated_at >= p_from::timestamp at time zone 'Asia/Kolkata' and not exists (select 1 from adm where adm.company_id = r.company_id)) x
    where x.day >= p_from;
$$;

/** Bills are bills and quotations, as on the Usage page; money, feet and bores are of bills only. */
create or replace function drillrig.span_numbers(p_from date, p_to date)
returns jsonb language sql stable security definer set search_path = '' as $$
    with b as materialized (select * from drillrig.made_bills(p_from) x where x.day <= p_to),
    f as materialized (select f.company_id, (c.created_at at time zone 'Asia/Kolkata')::date >= p_from as fresh from drillrig.first_bill f join drillrig.company c on c.id = f.company_id
         where f.at >= p_from::timestamp at time zone 'Asia/Kolkata' and f.at < (p_to + 1)::timestamp at time zone 'Asia/Kolkata' and not drillrig.is_admin_company(f.company_id))
    select jsonb_build_object(
        'new', (select count(*) from drillrig.new_people(p_from, p_to)),
        'came', (select count(distinct s.user_id) from drillrig.usage_signs(p_from) s join drillrig.usage_people() p on p.user_id = s.user_id where s.day between p_from and p_to),
        'bills', (select count(*) from b), 'makers', (select count(distinct b.company_id) from b),
        'amount', (select coalesce(sum(b.total), 0) from b where b.invoice), 'feet', (select coalesce(round(sum(b.feet)), 0) from b where b.invoice),
        'bores', (select count(*) from b where b.invoice and b.feet > 0),
        'first', (select count(*) from f), 'first_new', (select count(*) from f where f.fresh));
$$;

/** Businesses whose last bill is 10 days old on one of these days. */
create or replace function drillrig.stopped_businesses(p_from date, p_to date)
returns table (company_id uuid, last_day date, bills bigint) language sql stable security definer set search_path = '' as $$
    select x.company_id, x.last_day, x.bills from (
        select r.company_id, count(*) as bills, max(drillrig.bill_made_day(r.data, coalesce((select min(a.at) from drillrig.activity a
               where a.company_id = r.company_id and a.kind = 'bill' and a.record_id = r.id and a.action = 'create'), r.updated_at))) as last_day
        from drillrig.record r where r.kind = 'bill' and not r.deleted group by r.company_id) x
    where x.last_day between p_from - 10 and p_to - 10 and not drillrig.is_admin_company(x.company_id);
$$;

/** Today's numbers for the 9 PM message: the same as on the Today page. Only counts: no names go on the phone message. */
create or replace function drillrig.day_numbers()
returns jsonb language sql stable security definer set search_path = '' as $$
    select drillrig.span_numbers(drillrig.india_day(), drillrig.india_day()) || jsonb_build_object(
        'payments', (select count(*) from drillrig.payment y where y.status = 'pending'),
        'testers', (select count(*) from drillrig.tester y where y.answer = 'yes' and y.added_at is null),
        'stopped', (select count(*) from drillrig.stopped_businesses(drillrig.india_day(), drillrig.india_day())));
$$;

create or replace function drillrig.send_day_message()
returns integer language plpgsql security definer set search_path = '' as $$
declare v_phones integer := (select count(*) from drillrig.admin_phones()); v jsonb;
begin
    if v_phones > 0 then
        v := drillrig.day_numbers();
        insert into drillrig.alert_queue (company_id, kind, only_to, data)
        select distinct s.company_id, k.kind, s.user_id, v from drillrig.admin_phones() s
        cross join (select 'day' as kind union all select 'adm_stopped' where (v->>'stopped')::integer > 0) k;
        perform drillrig.alert_ping();
    end if;
    return v_phones;
end;
$$;

/** The Today page. p_span: today, yesterday, week (7 days), month (this month). */
create or replace function public.drillrig_admin_today(p_span text default 'today')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare t date := drillrig.india_day(); a date; b date; c date; d date;
begin
    perform drillrig.require_admin();
    if p_span = 'today' then a := t; b := t; c := t - 1; d := t - 1;
    elsif p_span = 'yesterday' then a := t - 1; b := t - 1; c := t - 2; d := t - 2;
    elsif p_span = 'week' then a := t - 6; b := t; c := t - 13; d := t - 7;
    elsif p_span = 'month' then a := date_trunc('month', t)::date; b := t; c := (date_trunc('month', t) - interval '1 month')::date; d := a - 1;
    else raise exception 'Choose the days.'; end if;
    return jsonb_build_object('span', p_span, 'from', a, 'to', b, 'now', drillrig.span_numbers(a, b), 'before', drillrig.span_numbers(c, d),
        'people', coalesce((select jsonb_agg(p.x order by p.created_at desc) from (
            select n.created_at, jsonb_build_object('user_id', n.user_id, 'name', u.raw_user_meta_data->>'full_name', 'email', u.email, 'created_at', n.created_at,
                'phone', (select f.phone from drillrig.profile f where f.user_id = n.user_id),
                'company_id', co.id, 'business', co.name, 'role', co.role,
                'color', (select g.color from drillrig.rig g where g.company_id = co.id order by g.created_at limit 1),
                'address', left(br.data->>'address', 200), 'details', br.data is not null,
                'rates', exists (select 1 from drillrig.record r where r.company_id = co.id and r.kind = 'setting' and r.id = 'rateProfiles' and not r.deleted),
                'bills', (select count(*) from drillrig.record r where r.company_id = co.id and r.kind = 'bill' and not r.deleted)) as x
            from drillrig.new_people(a, b) n join auth.users u on u.id = n.user_id
            left join lateral (select cc.id, cc.name, m.role from drillrig.member m join drillrig.company cc on cc.id = m.company_id
                               where m.user_id = n.user_id and m.status = 'active' order by (m.role = 'owner') desc, m.created_at limit 1) co on true
            left join drillrig.record br on br.company_id = co.id and br.kind = 'setting' and br.id = 'brand' and not br.deleted
            order by n.created_at desc limit 200) p), '[]'::jsonb),
        'stopped', coalesce((select jsonb_agg(q.x order by q.last_day desc, q.bills desc) from (
            select s.last_day, s.bills, jsonb_build_object('company_id', s.company_id, 'business', cc.name, 'last_day', s.last_day, 'bills', s.bills,
                'phone', (select f.phone from drillrig.member m join drillrig.profile f on f.user_id = m.user_id
                          where m.company_id = s.company_id and m.role = 'owner' and m.status = 'active' order by m.created_at limit 1)) as x
            from drillrig.stopped_businesses(a, b) s join drillrig.company cc on cc.id = s.company_id order by s.last_day desc, s.bills desc limit 200) q), '[]'::jsonb));
end;
$$;

-- Nobody calls the helpers from outside.
do $$
declare f regprocedure;
begin
    for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'drillrig' and p.proname in ('is_admin_company', 'admin_when', 'admin_tell', 'ticket_tell_admin', 'admin_alert_payment', 'new_people', 'admin_alert_person', 'admin_alert_bill',
                 'admin_alert_error', 'admin_error_gone', 'admin_alert_tester', 'bill_made_day', 'made_bills', 'span_numbers', 'stopped_businesses', 'day_numbers', 'send_day_message') loop
        execute format('revoke all on function %s from public, anon, authenticated', f);
    end loop;
end;
$$;
revoke all on function public.drillrig_admin_alerts(jsonb) from public, anon;
revoke all on function public.drillrig_admin_today(text) from public, anon;
grant execute on function public.drillrig_admin_alerts(jsonb) to authenticated;
grant execute on function public.drillrig_admin_today(text) to authenticated;

commit;
