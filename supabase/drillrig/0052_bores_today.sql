-- 0052 The 8 PM "Today's total" message counts bores, not bills (owner, 23 Dec 2026: one bill can hold
-- several bores). Only the 'bores' number changes; feet and money are as in 0044. Safe to run again.
begin;

create or replace function drillrig.company_today(p_company uuid, p_day date default (now() at time zone 'Asia/Kolkata')::date)
returns jsonb language sql stable security definer set search_path = '' as $$
    with b as materialized (
        select r.data as d, drillrig.bill_day(r.data) as day from drillrig.record r
        where r.company_id = p_company and r.kind = 'bill' and not r.deleted and drillrig.is_real_bill(r.data))
    select jsonb_build_object(
        'bores', (select coalesce(sum(case when jsonb_typeof(b.d #> '{snapshot,bores}') = 'array' then greatest(jsonb_array_length(b.d #> '{snapshot,bores}'), 1) else 1 end), 0) from b where b.day = p_day),
        'feet', (select coalesce(round(sum(drillrig.num(b.d #> '{snapshot,totalDepth}'))), 0) from b where b.day = p_day),
        'got', (select coalesce(round(sum(x.amt)), 0) from (
                    select drillrig.num(p->'amount') as amt from b, jsonb_array_elements(case when jsonb_typeof(b.d->'payments') = 'array' then b.d->'payments' else '[]'::jsonb end) p
                        where coalesce(nullif(left(p->>'date', 10), ''), b.day::text) = p_day::text
                    union all select drillrig.num(b.d #> '{snapshot,advancePaidAmount}') from b where b.day = p_day and jsonb_typeof(b.d->'payments') is distinct from 'array') x),
        'spent', (select coalesce(round(sum(drillrig.num(r.data->'amount'))), 0) from drillrig.record r
                    where r.company_id = p_company and r.kind = 'cash' and not r.deleted and r.data->>'type' in ('expense', 'diesel', 'wage', 'advance')
                      and left(r.data->>'date', 10) = p_day::text and drillrig.num(r.data->'amount') > 0));
$$;
revoke all on function drillrig.company_today(uuid, date) from public, anon, authenticated;

commit;
