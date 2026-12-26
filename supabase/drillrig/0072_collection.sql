-- DrillRig 0072 (26 Dec 2026, the owner's wish): the money of each day, to compare with the bank. Safe to run again. Needs 0070.
--  drillrig.collection_check   a day the super admin compared with the bank, and the sum it had then. Money that is added to or taken
--                              from that day later shows as "changed": nothing slips in unseen.
--  The day is the day in India: when the bank says it came, else when the person sent the UPI number.
--  Nothing here changes a payment or a plan.
begin;

create table if not exists drillrig.collection_check (
    day         date primary key,
    paise       bigint not null check (paise >= 0),
    n           integer not null check (n >= 0),
    checked_at  timestamptz not null default now(),
    checked_by  uuid
);
alter table drillrig.collection_check enable row level security; -- no policies: only through the functions below
revoke all on drillrig.collection_check from public, anon, authenticated;

/** Every payment that is confirmed, from p_from up to the day before p_to (days in India). Paid with coupon and balance only: no money came. */
create or replace function drillrig.collection_of(p_from date, p_to date)
returns table (day date, id bigint, company_id uuid, business text, paise bigint, at timestamptz, utr text, payer text, how text, months integer)
language sql stable security definer set search_path = '' as $$
    select (x.at at time zone 'Asia/Kolkata')::date, x.id, x.company_id, x.name, x.paise, x.at, x.utr, x.payer, x.how, x.months from (
        select p.id, p.company_id, c.name, coalesce(p.paise, b.paise, p.amount * 100)::bigint paise, coalesce(b.at, p.created_at) at, p.utr, b.payer, p.months,
            case when p.auto then 'auto' when p.paise is not null then 'picked' else 'hand' end how
        from drillrig.payment p join drillrig.company c on c.id = p.company_id left join drillrig.bank_mail b on b.payment_id = p.id and b.status = 'done'
        where p.status = 'confirmed' and p.amount > 0) x
    where x.at >= p_from::timestamp at time zone 'Asia/Kolkata' and x.at < p_to::timestamp at time zone 'Asia/Kolkata';
$$;

/** One month: { today, month, paise, n, days: [{ day, paise, n, open, check, rows }] }, the newest day first. open = money nobody was found for yet. */
create or replace function public.drillrig_admin_collection(p_month date default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_today date := (now() at time zone 'Asia/Kolkata')::date; v_from date; v_to date; v_days jsonb;
begin
    perform drillrig.require_admin();
    -- the bank mails are kept for 400 days: not further back than a year
    v_from := greatest(least(date_trunc('month', coalesce(p_month, v_today))::date, date_trunc('month', v_today)::date), (date_trunc('month', v_today) - interval '12 months')::date);
    v_to := (v_from + interval '1 month')::date;
    with m as (select * from drillrig.collection_of(v_from, v_to)),
        o as (select (b.at at time zone 'Asia/Kolkata')::date d, sum(b.paise)::bigint s from drillrig.bank_mail b where b.status = 'open' group by 1),
        k as (select * from drillrig.collection_check z where z.day >= v_from and z.day < v_to),
        d as (select m.day from m union select o.d from o where o.d >= v_from and o.d < v_to union select k.day from k)
    select jsonb_agg(jsonb_build_object('day', d.day, 'paise', coalesce(s.paise, 0), 'n', coalesce(s.n, 0), 'open', coalesce(o.s, 0), 'rows', coalesce(s.r, '[]'::jsonb),
            'check', case when k.day is not null then jsonb_build_object('paise', k.paise, 'n', k.n, 'at', k.checked_at) end) order by d.day desc) into v_days
        from d left join (select m.day, sum(m.paise)::bigint paise, count(*)::integer n, jsonb_agg(jsonb_build_object('id', m.id, 'company_id', m.company_id, 'business', m.business,
                'paise', m.paise, 'at', m.at, 'utr', m.utr, 'payer', m.payer, 'how', m.how, 'months', m.months) order by m.at desc, m.id desc) r from m group by m.day) s on s.day = d.day
            left join o on o.d = d.day left join k on k.day = d.day;
    return jsonb_build_object('today', v_today, 'month', v_from, 'first', (date_trunc('month', v_today) - interval '12 months')::date, 'days', coalesce(v_days, '[]'::jsonb),
        'paise', (select coalesce(sum((e->>'paise')::bigint), 0) from jsonb_array_elements(coalesce(v_days, '[]'::jsonb)) e),
        'n', (select coalesce(sum((e->>'n')::integer), 0) from jsonb_array_elements(coalesce(v_days, '[]'::jsonb)) e));
end;
$$;

/** "It is the same in my bank" for one day. p_paise = the sum on the screen: when more came meanwhile, nothing is saved. p_ok false takes it back. */
create or replace function public.drillrig_admin_collection_check(p_day date, p_paise bigint, p_ok boolean default true)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_paise bigint; v_n integer;
begin
    perform drillrig.require_admin();
    if p_day is null or p_ok is null or p_day > (now() at time zone 'Asia/Kolkata')::date then return jsonb_build_object('ok', false, 'error', 'Choose a day up to today.'); end if;
    if not p_ok then
        delete from drillrig.collection_check z where z.day = p_day;
    else
        select coalesce(sum(m.paise), 0), count(*) into v_paise, v_n from drillrig.collection_of(p_day, p_day + 1) m;
        if v_paise is distinct from p_paise then return jsonb_build_object('ok', false, 'changed', true, 'error', 'The sum of this day changed. Look at it again.'); end if;
        insert into drillrig.collection_check as z (day, paise, n, checked_by) values (p_day, v_paise, v_n, auth.uid())
            on conflict (day) do update set paise = excluded.paise, n = excluded.n, checked_at = now(), checked_by = excluded.checked_by;
    end if;
    perform drillrig.admin_note(case when p_ok then 'collection_ok' else 'collection_undo' end, null, p_day::text, jsonb_build_object('paise', p_paise));
    return jsonb_build_object('ok', true);
end;
$$;

revoke all on function drillrig.collection_of(date, date) from public, anon, authenticated;
revoke all on function public.drillrig_admin_collection(date) from public, anon, authenticated;
revoke all on function public.drillrig_admin_collection_check(date, bigint, boolean) from public, anon, authenticated;
grant execute on function public.drillrig_admin_collection(date) to authenticated;
grant execute on function public.drillrig_admin_collection_check(date, bigint, boolean) to authenticated;

commit;
