-- DrillRig 0028: admin sees the agents / brokers each business made (owner, 8 Dec 2026:
-- "admin page la customer create pantra agent details varanum").
-- drillrig_admin_agents(p_company): every agent (record kind 'agent', 0022) with its business,
-- mobile, place, commission rule, money given to him, and from the bills booked through him
-- (bill.agent.id): bores, billed, commission and still due. p_company null = all businesses.
-- Read only. Admin only. Safe to run again.

begin;

create or replace function public.drillrig_admin_agents(p_company uuid default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
    perform drillrig.require_admin();
    with ag as (
        select r.company_id, r.data, r.updated_at
        from drillrig.record r
        where r.kind = 'agent' and not r.deleted and (p_company is null or r.company_id = p_company)
    ), bills as (
        select r.company_id, r.data->'agent'->>'id' as agent_id,
               drillrig.bill_total(r.data) as total, drillrig.bill_due(r.data) as due,
               round(coalesce(drillrig.json_num(r.data->'agent'->'commission'), 0)) as commission,
               drillrig.bill_day(r.data) as day
        from drillrig.record r
        where r.kind = 'bill' and not r.deleted and jsonb_typeof(r.data->'agent') = 'object'
          and drillrig.bill_is_invoice(r.data) and (p_company is null or r.company_id = p_company)
    )
    select coalesce(jsonb_agg(x order by x.billed desc, x.name), '[]'::jsonb) into v
    from (
        select a.company_id, c.name as company_name,
               a.data->>'id' as id, left(a.data->>'name', 80) as name, left(a.data->>'phone', 20) as phone,
               left(a.data->>'place', 80) as place, a.data->'rule' as rule,
               coalesce(nullif(a.data->>'createdAt', ''), a.updated_at::text) as created_at,
               round(coalesce((select sum(coalesce(drillrig.json_num(p->'amount'), 0))
                    from jsonb_array_elements(case when jsonb_typeof(a.data->'payments') = 'array' then a.data->'payments' else '[]'::jsonb end) p), 0)) as given,
               (select count(*) from bills b where b.company_id = a.company_id and b.agent_id = a.data->>'id') as bores,
               (select coalesce(round(sum(b.total)), 0) from bills b where b.company_id = a.company_id and b.agent_id = a.data->>'id') as billed,
               (select coalesce(sum(b.commission), 0) from bills b where b.company_id = a.company_id and b.agent_id = a.data->>'id') as commission,
               (select coalesce(round(sum(b.due)), 0) from bills b where b.company_id = a.company_id and b.agent_id = a.data->>'id') as due,
               (select max(b.day) from bills b where b.company_id = a.company_id and b.agent_id = a.data->>'id') as last_bill
        from ag a join drillrig.company c on c.id = a.company_id
    ) x;
    return v;
end;
$$;

revoke all on function public.drillrig_admin_agents(uuid) from public, anon;
grant execute on function public.drillrig_admin_agents(uuid) to authenticated;

commit;
