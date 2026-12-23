-- 0054 Feet drilled: a re-bore counts only its new feet, everywhere (owner, 23 Dec 2026).
-- A 300 ft bore taken to 600 ft counts 300 in the 8 PM "Today's total" message and in the admin report
-- and rig numbers, the same as Home and the reports in the app (newFeet() in src/core/bores.js).
-- Only the feet change; bills, money and bore counts are as before. No rows change. Safe to run again.
begin;

-- With several bores on one bill, each bore on its own (one flushed only, one deepened).
create or replace function drillrig.bill_new_feet(d jsonb)
returns numeric language sql immutable set search_path = '' as $$
    select case when jsonb_typeof(d #> '{snapshot,bores}') = 'array' and jsonb_array_length(d #> '{snapshot,bores}') > 1
        then (select coalesce(sum(greatest(0, greatest(0, drillrig.json_num(x->'totalDepth')) - case when d #>> '{snapshot,drillingType}' = 'repair' then greatest(0, drillrig.json_num(x->'oldBoreDepth')) else 0 end)), 0)
              from jsonb_array_elements(d #> '{snapshot,bores}') x where jsonb_typeof(x) = 'object')
        else greatest(0, drillrig.bill_depth(d) - case when d #>> '{snapshot,drillingType}' = 'repair' then greatest(0, drillrig.json_num(d #> '{snapshot,oldBoreDepth}')) else 0 end) end;
$$;
revoke all on function drillrig.bill_new_feet(jsonb) from public, anon, authenticated;

create or replace function drillrig.company_today(p_company uuid, p_day date default (now() at time zone 'Asia/Kolkata')::date)
returns jsonb language sql stable security definer set search_path = '' as $$
    with b as materialized (
        select r.data as d, drillrig.bill_day(r.data) as day from drillrig.record r
        where r.company_id = p_company and r.kind = 'bill' and not r.deleted and drillrig.is_real_bill(r.data))
    select jsonb_build_object(
        'bores', (select coalesce(sum(case when jsonb_typeof(b.d #> '{snapshot,bores}') = 'array' then greatest(jsonb_array_length(b.d #> '{snapshot,bores}'), 1) else 1 end), 0) from b where b.day = p_day),
        'feet', (select coalesce(round(sum(drillrig.bill_new_feet(b.d))), 0) from b where b.day = p_day),
        'got', (select coalesce(round(sum(x.amt)), 0) from (
                    select drillrig.num(p->'amount') as amt from b, jsonb_array_elements(case when jsonb_typeof(b.d->'payments') = 'array' then b.d->'payments' else '[]'::jsonb end) p
                        where coalesce(nullif(left(p->>'date', 10), ''), b.day::text) = p_day::text
                    union all select drillrig.num(b.d #> '{snapshot,advancePaidAmount}') from b where b.day = p_day and jsonb_typeof(b.d->'payments') is distinct from 'array') x),
        'spent', (select coalesce(round(sum(drillrig.num(r.data->'amount'))), 0) from drillrig.record r
                    where r.company_id = p_company and r.kind = 'cash' and not r.deleted and r.data->>'type' in ('expense', 'diesel', 'wage', 'advance')
                      and left(r.data->>'date', 10) = p_day::text and drillrig.num(r.data->'amount') > 0));
$$;
revoke all on function drillrig.company_today(uuid, date) from public, anon, authenticated;

create or replace function public.drillrig_admin_report(p_company uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
    v jsonb;
    v_today date := (now() at time zone 'Asia/Kolkata')::date;
    v_m0 date := date_trunc('month', (now() at time zone 'Asia/Kolkata'))::date;
begin
    perform drillrig.require_admin();
    if not exists (select 1 from drillrig.company c where c.id = p_company) then
        raise exception 'business not found' using errcode = 'P0002';
    end if;
    perform drillrig.admin_note('view_report', p_company, null);

    with b as (
        select r.id, r.rig_id, r.data, drillrig.bill_day(r.data) as day, drillrig.bill_is_invoice(r.data) as inv,
               drillrig.bill_total(r.data) as total, drillrig.bill_paid(r.data) as paid, drillrig.bill_due(r.data) as due,
               drillrig.bill_new_feet(r.data) as depth
        from drillrig.record r
        where r.company_id = p_company and r.kind = 'bill' and not r.deleted
    ), inv as (select * from b where inv),
    -- Money in by the day it was received (payments[].date), like the app's report.
    pay as (
        select coalesce(case when (p->>'date') ~ '^\d{4}-\d{2}-\d{2}' then left(p->>'date', 10)::date end, inv.day) as day,
               round(drillrig.json_num(p->'amount')) as amount
        from inv cross join lateral jsonb_array_elements(case when jsonb_typeof(inv.data->'payments') = 'array' then inv.data->'payments' else '[]'::jsonb end) p
        union all
        select inv.day, inv.paid from inv where jsonb_typeof(inv.data->'payments') is distinct from 'array' and inv.paid > 0
    ),
    months as (
        select generate_series(v_m0 - interval '11 months', v_m0, interval '1 month')::date as m
    )
    select jsonb_build_object(
        'today', v_today,
        'all', (select jsonb_build_object('bills', count(*), 'feet', coalesce(sum(depth), 0), 'billed', coalesce(sum(total), 0),
                                          'received', coalesce(sum(paid), 0), 'due', coalesce(sum(due), 0),
                                          'unpaid_bills', count(*) filter (where due > 0)) from inv),
        'quotes', (select count(*) from b where not inv),
        'this_month', (select jsonb_build_object('bills', count(*), 'feet', coalesce(sum(depth), 0), 'billed', coalesce(sum(total), 0),
                                                 'received', (select coalesce(sum(amount), 0) from pay where pay.day >= v_m0))
                       from inv where day >= v_m0),
        'last_month', (select jsonb_build_object('bills', count(*), 'feet', coalesce(sum(depth), 0), 'billed', coalesce(sum(total), 0),
                                                 'received', (select coalesce(sum(amount), 0) from pay
                                                              where pay.day >= (v_m0 - interval '1 month')::date and pay.day < v_m0))
                       from inv where day >= (v_m0 - interval '1 month')::date and day < v_m0),
        'months', (select coalesce(jsonb_agg(jsonb_build_object(
                        'month', to_char(months.m, 'YYYY-MM'),
                        'bills', (select count(*) from inv where date_trunc('month', inv.day) = months.m),
                        'feet', (select coalesce(sum(depth), 0) from inv where date_trunc('month', inv.day) = months.m),
                        'billed', (select coalesce(sum(total), 0) from inv where date_trunc('month', inv.day) = months.m),
                        'received', (select coalesce(sum(amount), 0) from pay where date_trunc('month', pay.day) = months.m)
                    ) order by months.m), '[]'::jsonb) from months),
        'top_dues', (select coalesce(jsonb_agg(x order by x.due desc), '[]'::jsonb) from (
                        select coalesce(nullif(trim(data->>'custName'), ''), 'Direct bill') as customer, data->>'custPhone' as phone,
                               sum(due) as due, count(*) as bills, min(day) as oldest
                        from inv where due > 0
                        group by 1, 2 order by sum(due) desc limit 10) x),
        'rigs', (select coalesce(jsonb_agg(jsonb_build_object('rig', coalesce(g.name, 'No rig'), 'bills', s.bills, 'billed', s.billed, 'due', s.due)
                                           order by s.billed desc), '[]'::jsonb)
                 from (select rig_id, count(*) as bills, sum(total) as billed, sum(due) as due from inv group by rig_id) s
                 left join drillrig.rig g on g.id = s.rig_id)
    ) into v;
    return v;
end;
$$;
revoke all on function public.drillrig_admin_report(uuid) from public, anon;
grant execute on function public.drillrig_admin_report(uuid) to authenticated;

create or replace function public.drillrig_admin_rig_stats(p_company uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb; v_m0 date := date_trunc('month', (now() at time zone 'Asia/Kolkata'))::date;
begin
    perform drillrig.require_admin();
    if not exists (select 1 from drillrig.company c where c.id = p_company) then
        raise exception 'business not found' using errcode = 'P0002';
    end if;
    perform drillrig.admin_note('view_rigs', p_company, null);
    with b as materialized (
        select r.rig_id, drillrig.bill_day(r.data) as day, drillrig.bill_total(r.data) as total, drillrig.bill_paid(r.data) as paid,
               drillrig.bill_due(r.data) as due, drillrig.bill_new_feet(r.data) as depth, drillrig.has_work(r.data) as worked,
               drillrig.bill_hours(r.data) as hours, drillrig.bill_new_feet(r.data) as new_ft
        from drillrig.record r
        where r.company_id = p_company and r.kind = 'bill' and not r.deleted and drillrig.bill_is_invoice(r.data)
    ), s as (
        select b.rig_id, jsonb_build_object(
                   'bills', count(*), 'feet', sum(depth), 'billed', sum(total), 'received', sum(paid), 'due', sum(due), 'last_day', max(day),
                   'worked', count(*) filter (where worked), 'hours', coalesce(sum(hours), 0),
                   -- speed counts only bores with both readings and new feet, like avgSpeed()
                   'speed', round(sum(new_ft) filter (where hours > 0 and new_ft > 0) / nullif(sum(hours) filter (where hours > 0 and new_ft > 0), 0)),
                   'month_bills', count(*) filter (where day >= v_m0), 'month_feet', coalesce(sum(depth) filter (where day >= v_m0), 0),
                   'month_billed', coalesce(sum(total) filter (where day >= v_m0), 0)) as j
        from b group by b.rig_id
    ), m as (
        select g.rig_id, jsonb_agg(jsonb_build_object('month', to_char(x.m, 'YYYY-MM'), 'bills', coalesce(y.n, 0), 'feet', coalesce(y.ft, 0), 'billed', coalesce(y.amt, 0)) order by x.m) as j
        from (select distinct rig_id from b) g
        cross join generate_series(v_m0 - interval '11 months', v_m0, interval '1 month') as x(m)
        left join lateral (select count(*) as n, sum(depth) as ft, sum(total) as amt from b
                            where b.rig_id is not distinct from g.rig_id and date_trunc('month', b.day) = x.m) y on true
        group by g.rig_id
    ), staff as (
        select coalesce(r.rig_id::text, r.data->>'rigId') as rig, jsonb_agg(jsonb_build_object('name', left(r.data->>'name', 60), 'type', left(r.data->>'type', 20)) order by r.data->>'type', r.data->>'name') as j
        from drillrig.record r
        where r.company_id = p_company and r.kind = 'worker' and not r.deleted and coalesce(r.data->>'status', 'active') <> 'left'
        group by 1
    )
    select jsonb_build_object(
        'owner', (select jsonb_build_object('name', u.raw_user_meta_data->>'full_name', 'email', u.email, 'phone', f.phone, 'last_sign_in', u.last_sign_in_at)
                    from drillrig.company c join auth.users u on u.id = c.created_by left join drillrig.profile f on f.user_id = u.id where c.id = p_company),
        'rigs', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'prefix', g.bill_prefix, 'state', drillrig.rig_state(g),
                                'trial_ends_at', g.trial_ends_at, 'paid_until', g.paid_until, 'archived_at', g.archived_at, 'created_at', g.created_at,
                                'stats', s.j, 'months', m.j, 'staff', coalesce(staff.j, '[]'::jsonb)) order by g.archived_at is not null, g.created_at)
                            from drillrig.rig g left join s on s.rig_id = g.id left join m on m.rig_id = g.id left join staff on staff.rig = g.id::text
                           where g.company_id = p_company), '[]'::jsonb),
        'no_rig', (select jsonb_build_object('stats', s.j, 'months', m.j) from s join m on m.rig_id is null where s.rig_id is null)
    ) into v;
    return v;
end;
$$;
revoke all on function public.drillrig_admin_rig_stats(uuid) from public, anon;
grant execute on function public.drillrig_admin_rig_stats(uuid) to authenticated;

commit;
