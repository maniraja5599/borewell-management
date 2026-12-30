-- 0091: super admin > a business > Work log: a bore of two operators is shared, half of its feet and hours each
-- (owner, 30 Dec 2026), the same as operatorShare in src/features/work/workMath.js. Before, the second operator was left out.
-- Only the 'operators' part of the function of 0043 changes. Reads only, no table changes. Safe to run again.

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
        select w.id, count(*) as bores,
               sum(case when w.n = 1 then b.new_ft when w.pos = 1 then ceil(b.new_ft / 2) else b.new_ft - ceil(b.new_ft / 2) end) as feet,
               coalesce(sum(b.hours / w.n), 0) as hours
        from b cross join lateral (
            select x.id, x.pos, count(*) over () as n
            from (values (1, nullif(b.data->'work'->>'operatorId', '')),
                         (2, nullif(nullif(b.data->'work'->>'operator2Id', ''), b.data->'work'->>'operatorId'))) x(pos, id)
            where x.id is not null
        ) w
        where b.worked group by 1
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

revoke all on function public.drillrig_admin_work(uuid, text, text, integer, integer) from public, anon;
grant execute on function public.drillrig_admin_work(uuid, text, text, integer, integer) to authenticated;
