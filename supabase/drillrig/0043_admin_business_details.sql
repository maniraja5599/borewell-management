-- 0043: admin console, one business in full (owner, 22 Dec 2026: "bill click panina full bill and work log,
-- business click panina entha rig vechirukanga and analytics"). Run after 0042.
--
--   drillrig_admin_rig_stats(company)       owner contact + every rig: bills, feet, hours, money, 12 months, staff
--   drillrig_admin_bills(…, p_rig, p_month) the old list with two more filters (old calls keep working)
--   drillrig_admin_bill_full(company, bill) one bill with its rig, who made it, company details for the paper, and the
--                                           names behind its work details
--   drillrig_admin_work(company, …)         work log: bores with work details, newest first, and feet per operator
-- Read only. Admins only. Every opening is written to admin_log (privacy.html says so). Wages, advances, value and
-- loan are never returned. Safe to run again.

begin;

-- Compressor hours of one bore (null when the two readings are not there), as boreSpeed() in workMath.js.
create or replace function drillrig.bill_hours(d jsonb)
returns numeric language sql immutable set search_path = '' as $$
    select case when jsonb_typeof(d->'work'->'compStart') = 'number' and jsonb_typeof(d->'work'->'compEnd') = 'number'
                 and (d->'work'->>'compEnd')::numeric >= (d->'work'->>'compStart')::numeric
                then round((d->'work'->>'compEnd')::numeric - (d->'work'->>'compStart')::numeric, 1) end;
$$;

-- New drilling on a bill: a new bore = its depth; a re-bore = only the feet below the old bore (newDrillFeet()).
create or replace function drillrig.bill_new_feet(d jsonb)
returns numeric language sql immutable set search_path = '' as $$
    select greatest(0, drillrig.bill_depth(d) - case when d->'snapshot'->>'drillingType' = 'repair'
                                                     then greatest(0, drillrig.json_num(d->'snapshot'->'oldBoreDepth')) else 0 end);
$$;

create or replace function drillrig.has_work(d jsonb)
returns boolean language sql immutable set search_path = '' as $$ select jsonb_typeof(d->'work') is not distinct from 'object'; $$;

-- ---------------------------------------------------------------------------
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
               drillrig.bill_due(r.data) as due, drillrig.bill_depth(r.data) as depth, drillrig.has_work(r.data) as worked,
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

-- ---------------------------------------------------------------------------
-- The bills list (0008) + p_rig (a rig id, or 'none') and p_month ('YYYY-MM').
drop function if exists public.drillrig_admin_bills(uuid, text, text, integer, integer);
create or replace function public.drillrig_admin_bills(p_company uuid, p_search text default null, p_status text default 'all',
                                                       p_limit integer default 50, p_offset integer default 0, p_rig text default null, p_month text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb; q text := nullif(lower(trim(coalesce(p_search, ''))), ''); st text := coalesce(nullif(p_status, ''), 'all');
        qd text := regexp_replace(coalesce(p_search, ''), '\D', '', 'g');
        rg text := nullif(p_rig, ''); mo text := nullif(p_month, '');
begin
    perform drillrig.require_admin();
    if coalesce(p_offset, 0) = 0 then
        perform drillrig.admin_note('view_bills', p_company, null, jsonb_strip_nulls(jsonb_build_object('search', q, 'status', st, 'rig', rg, 'month', mo)));
    end if;
    with b as (
        select r.id, r.rig_id, r.created_by, r.updated_at, r.data,
               drillrig.bill_day(r.data) as day, drillrig.bill_is_invoice(r.data) as inv,
               drillrig.bill_total(r.data) as total, drillrig.bill_paid(r.data) as paid, drillrig.bill_due(r.data) as due
        from drillrig.record r
        where r.company_id = p_company and r.kind = 'bill' and not r.deleted
          and (rg is null or (rg = 'none' and r.rig_id is null) or r.rig_id::text = rg)
    ), s as (
        select * from b
        where ((st = 'all' and inv) or (st = 'quote' and not inv) or (st = 'due' and inv and due > 0) or (st = 'paid' and inv and due = 0))
          and (mo is null or to_char(day, 'YYYY-MM') = mo)
          and (q is null
               or strpos(lower(coalesce(data->>'billNo', '')), q) > 0
               or strpos(lower(coalesce(data->>'custName', '')), q) > 0
               or strpos(lower(coalesce(data->>'custLocation', '')), q) > 0
               or (qd <> '' and strpos(regexp_replace(coalesce(data->>'custPhone', ''), '\D', '', 'g'), qd) > 0))
    )
    select jsonb_build_object(
        'total', (select count(*) from s),
        'sum', (select jsonb_build_object('billed', coalesce(sum(total), 0), 'received', coalesce(sum(paid), 0), 'due', coalesce(sum(due), 0)) from s),
        'rows', coalesce((select jsonb_agg(jsonb_build_object(
                    'id', x.id, 'bill_no', x.data->>'billNo', 'doc', case when x.inv then 'bill' else 'quote' end, 'day', x.day,
                    'customer', x.data->>'custName', 'phone', x.data->>'custPhone', 'place', x.data->>'custLocation',
                    'depth', drillrig.bill_depth(x.data), 'type', x.data->'snapshot'->>'drillingType', 'work', drillrig.has_work(x.data),
                    'total', x.total, 'paid', x.paid, 'due', x.due, 'payments', jsonb_array_length(case when jsonb_typeof(x.data->'payments') = 'array' then x.data->'payments' else '[]'::jsonb end),
                    'rig', (select g.name from drillrig.rig g where g.id = x.rig_id),
                    'made_by', (select u.email from auth.users u where u.id = x.created_by),
                    'updated_at', x.updated_at) order by x.day desc nulls last, x.updated_at desc, x.id)
                 from (select * from s order by day desc nulls last, updated_at desc, id
                       limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0)) x), '[]'::jsonb)
    ) into v;
    return v;
end;
$$;

-- ---------------------------------------------------------------------------
-- Names behind the ids in work details: { workers: {id: name}, tools: {id: {tool, size, code, brand}} }.
create or replace function drillrig.work_names(p_company uuid, p_works jsonb[])
returns jsonb language sql stable set search_path = '' as $$
    with ids as (
        select distinct k.v as id from unnest(p_works) w
        cross join lateral (
            select w->>f as v from unnest(array['operatorId', 'operator2Id', 'obHammerId', 'hammerId', 'hammer2Id']) f
            union all select x from jsonb_array_elements_text(case when jsonb_typeof(w->'helperIds') = 'array' then w->'helperIds' else '[]'::jsonb end) x
            union all select x->>'toolId' from jsonb_array_elements(case when jsonb_typeof(w->'bits') = 'array' then w->'bits' else '[]'::jsonb end) x
        ) k where k.v is not null
    ), r as (
        select r.kind, r.id, r.data from drillrig.record r join ids on ids.id = r.id where r.company_id = p_company and r.kind in ('worker', 'tool')
    )
    select jsonb_build_object(
        'workers', coalesce((select jsonb_object_agg(r.id, left(r.data->>'name', 60)) from r where kind = 'worker'), '{}'::jsonb),
        'tools', coalesce((select jsonb_object_agg(r.id, jsonb_build_object('tool', r.data->>'tool', 'size', r.data->>'size', 'code', left(r.data->>'code', 40), 'brand', left(r.data->>'brand', 40))) from r where kind = 'tool'), '{}'::jsonb));
$$;

create or replace function public.drillrig_admin_bill_full(p_company uuid, p_bill text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r drillrig.record; v_brand jsonb; v_logo text;
begin
    perform drillrig.require_admin();
    select * into r from drillrig.record x where x.company_id = p_company and x.kind = 'bill' and x.id = p_bill;
    if r.id is null then raise exception 'bill not found' using errcode = 'P0002'; end if;
    perform drillrig.admin_note('view_bill', p_company, p_bill);
    select x.data into v_brand from drillrig.record x where x.company_id = p_company and x.kind = 'setting' and x.id = 'brand' and not x.deleted;
    v_logo := coalesce(v_brand->>'logoDataUrl', '');
    return jsonb_build_object(
        'bill', r.data, 'deleted', r.deleted, 'updated_at', r.updated_at,
        'day', drillrig.bill_day(r.data), 'total', drillrig.bill_total(r.data), 'paid', drillrig.bill_paid(r.data), 'due', drillrig.bill_due(r.data),
        'company', (select c.name from drillrig.company c where c.id = p_company),
        'rig_id', r.rig_id, 'rig', (select g.name from drillrig.rig g where g.id = r.rig_id),
        'made_by', (select u.email from auth.users u where u.id = r.created_by),
        'names', drillrig.work_names(p_company, array[r.data->'work']),
        'brand', jsonb_strip_nulls(jsonb_build_object(
            'companyName', v_brand->'companyName', 'tagline', v_brand->'tagline', 'phones', v_brand->'phones', 'address', v_brand->'address', 'gstNumber', v_brand->'gstNumber',
            'casing1Name', v_brand->'casing1Name', 'casing2Name', v_brand->'casing2Name', 'finalBillTermsNote', v_brand->'finalBillTermsNote', 'termsNote', v_brand->'termsNote',
            'logoDataUrl', case when length(v_logo) between 1 and 300000 then v_logo end)));
end;
$$;

-- ---------------------------------------------------------------------------
create or replace function public.drillrig_admin_work(p_company uuid, p_rig text default null, p_month text default null, p_limit integer default 30, p_offset integer default 0)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb; v_works jsonb[]; v_names jsonb; rg text := nullif(p_rig, ''); mo text := nullif(p_month, '');
begin
    perform drillrig.require_admin();
    if coalesce(p_offset, 0) = 0 then
        perform drillrig.admin_note('view_work', p_company, null, jsonb_strip_nulls(jsonb_build_object('rig', rg, 'month', mo)));
    end if;
    with b as materialized (
        select r.id, r.rig_id, r.updated_at, r.data, drillrig.bill_day(r.data) as day, drillrig.has_work(r.data) as worked,
               drillrig.bill_hours(r.data) as hours, drillrig.bill_new_feet(r.data) as new_ft
        from drillrig.record r
        where r.company_id = p_company and r.kind = 'bill' and not r.deleted and drillrig.bill_is_invoice(r.data)
          and (rg is null or (rg = 'none' and r.rig_id is null) or r.rig_id::text = rg)
          and (mo is null or to_char(drillrig.bill_day(r.data), 'YYYY-MM') = mo)
    ), pg as (
        select * from b where worked order by day desc nulls last, updated_at desc, id
        limit least(greatest(coalesce(p_limit, 30), 1), 100) offset greatest(coalesce(p_offset, 0), 0)
    ), ops as (
        select data->'work'->>'operatorId' as id, count(*) as bores, sum(new_ft) as feet, coalesce(sum(hours), 0) as hours
        from b where worked and data->'work'->>'operatorId' is not null group by 1
    )
    select jsonb_build_object(
               'bills', (select count(*) from b), 'total', (select count(*) from b where worked),
               'feet', (select coalesce(sum(new_ft), 0) from b where worked), 'hours', (select coalesce(sum(hours), 0) from b),
               'speed', (select round(sum(new_ft) / nullif(sum(hours), 0)) from b where hours > 0 and new_ft > 0),
               'operators', (select coalesce(jsonb_agg(jsonb_build_object('name', coalesce(w.data->>'name', 'Removed person'), 'bores', o.bores, 'feet', o.feet, 'hours', o.hours) order by o.feet desc), '[]'::jsonb)
                               from (select * from ops order by feet desc limit 20) o
                               left join drillrig.record w on w.company_id = p_company and w.kind = 'worker' and w.id = o.id),
               'rows', coalesce((select jsonb_agg(jsonb_build_object('id', pg.id, 'bill_no', pg.data->>'billNo', 'day', pg.day, 'customer', pg.data->>'custName', 'place', pg.data->>'custLocation',
                                        'rig', (select g.name from drillrig.rig g where g.id = pg.rig_id), 'depth', drillrig.bill_depth(pg.data), 'new_ft', pg.new_ft, 'hours', pg.hours, 'work', pg.data->'work')
                                        order by pg.day desc nulls last, pg.updated_at desc, pg.id) from pg), '[]'::jsonb)),
           (select array_agg(pg.data->'work') from pg)
      into v, v_works;
    v_names := drillrig.work_names(p_company, coalesce(v_works, array[]::jsonb[]));
    return v || jsonb_build_object('names', v_names);
end;
$$;

revoke all on function drillrig.bill_hours(jsonb), drillrig.bill_new_feet(jsonb), drillrig.has_work(jsonb), drillrig.work_names(uuid, jsonb[]) from public, anon, authenticated;
do $$
declare f text;
begin
    foreach f in array array['drillrig_admin_rig_stats(uuid)', 'drillrig_admin_bills(uuid,text,text,integer,integer,text,text)', 'drillrig_admin_bill_full(uuid,text)',
                             'drillrig_admin_work(uuid,text,text,integer,integer)'] loop
        execute format('revoke all on function public.%s from public, anon', f);
        execute format('grant execute on function public.%s to authenticated', f);
    end loop;
end;
$$;

commit;
notify pgrst, 'reload schema';
