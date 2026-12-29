-- 0083 (29 Dec 2026): an amount that was opened but not paid, and later the same rigs were paid with another amount: the phone that
-- still waits for the old one showed "The bank has not told us yet" for 7 days. Now it hears 'none' and opens the Pay page as usual.
-- Money that comes for the old amount after all is not lost: the bank mail finds it and the super admin is asked ("whose is it?").
-- Safe to run again. Needs 0070.
begin;

/** Did it come? { status: open | check | paid | none, till, utr } */
create or replace function public.drillrig_pay_state(p_order uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare o drillrig.pay_order; y drillrig.payment;
begin
    select * into o from drillrig.pay_order where id = p_order;
    if not found then return jsonb_build_object('status', 'none'); end if;
    perform drillrig.require_owner(o.company_id);
    if o.status <> 'paid' and o.payment_id is null and exists (select 1 from drillrig.payment z
        where z.company_id = o.company_id and z.status = 'confirmed' and z.created_at > o.created_at and z.rig_ids && o.rig_ids) then
        return jsonb_build_object('status', 'none');
    end if;
    select * into y from drillrig.payment where id = o.payment_id;
    return jsonb_build_object('status', case when o.status = 'paid' then 'paid' when y.status = 'pending' then 'check' else 'open' end, 'utr', y.utr, 'paise', coalesce(y.paise, o.paise),
        'till', case when o.status = 'paid' then (select min(drillrig.rig_end(g)) from drillrig.rig g where g.id = any(o.rig_ids)) end);
end;
$$;
revoke all on function public.drillrig_pay_state(uuid) from public, anon;
grant execute on function public.drillrig_pay_state(uuid) to authenticated;

commit;
