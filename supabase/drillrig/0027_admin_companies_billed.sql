-- DrillRig 0027: admin Businesses list shows how much each business has billed (owner, 8 Dec 2026:
-- "114d left venam, billed amount in lakhs / crore"). Adds `billed` (sum of final bills, quotations
-- not counted, deleted bills not counted) to drillrig_admin_companies. Same totals as the business
-- page (0008: drillrig.bill_total / bill_is_invoice). Admin only. Safe to run again.

begin;

create or replace function public.drillrig_admin_companies(p_search text default null, p_limit integer default 50, p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v jsonb; q text := nullif(lower(trim(coalesce(p_search, ''))), '');
begin
    perform drillrig.require_admin();
    with stats as (
        select r.company_id,
               count(*) filter (where r.kind = 'bill' and not r.deleted) as bills,
               count(*) filter (where r.kind = 'customer' and not r.deleted) as customers,
               max(r.updated_at) as last_change,
               sum(pg_column_size(r.data)) as bytes,
               coalesce(sum(drillrig.bill_total(r.data)) filter (where r.kind = 'bill' and not r.deleted and drillrig.bill_is_invoice(r.data)), 0) as billed
        from drillrig.record r group by r.company_id
    ), rows as (
        select c.id, c.name, c.created_at, c.suspended_at, c.suspended_reason,
               (select u.email from drillrig.member m join auth.users u on u.id = m.user_id
                 where m.company_id = c.id and m.role = 'owner' and m.status = 'active' order by m.created_at limit 1) as owner_email,
               (select count(*) from drillrig.member m where m.company_id = c.id and m.status = 'active') as members,
               (select coalesce(jsonb_agg(drillrig.rig_state(g) order by g.created_at), '[]'::jsonb) from drillrig.rig g where g.company_id = c.id) as rigs,
               coalesce(s.bills, 0) as bills, coalesce(s.customers, 0) as customers, s.last_change, coalesce(s.bytes, 0) as bytes, coalesce(s.billed, 0) as billed
        from drillrig.company c left join stats s on s.company_id = c.id
        where q is null
           or lower(c.name) like '%' || q || '%'
           or c.id::text = q
           or exists (select 1 from drillrig.member m join auth.users u on u.id = m.user_id
                      where m.company_id = c.id and lower(u.email) like '%' || q || '%')
    )
    select jsonb_build_object(
        'total', (select count(*) from rows),
        'rows', coalesce((select jsonb_agg(to_jsonb(x) order by x.last_change desc nulls last, x.created_at desc)
                          from (select * from rows order by last_change desc nulls last, created_at desc
                                limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0)) x), '[]'::jsonb)
    ) into v;
    return v;
end;
$$;

commit;
