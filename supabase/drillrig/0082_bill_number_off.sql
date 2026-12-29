-- 0082 (29 Dec 2026): the app knows that a business has paid for its plan. Its bills then carry "Made with DrillRig." only, without
-- "Want this app for your rig? 83000 30123" (owner, 29 Dec 2026). Safe to run again. Needs 0078.
begin;

/** A real payment of this business was checked and the plan still runs. Days from a friend or a coupon alone are not a payment. */
create or replace function drillrig.plan_bought(p_company uuid)
returns boolean language sql stable security definer set search_path = '' as $$
    select drillrig.plan_end(p_company) is not null
       and exists (select 1 from drillrig.payment y where y.company_id = p_company and y.status = 'confirmed');
$$;
revoke all on function drillrig.plan_bought(uuid) from public, anon, authenticated;

-- As in 0078, with 'bought' (the same for every rig of the business, so the phone of a staff member knows it too).
create or replace function drillrig.rig_json(r drillrig.rig)
returns jsonb language sql stable set search_path = '' as $$
    select jsonb_build_object(
        'id', r.id, 'name', r.name, 'bill_prefix', r.bill_prefix, 'color', r.color,
        'trial_ends_at', r.trial_ends_at, 'paid_until', r.paid_until,
        'archived', r.archived_at is not null, 'archived_at', r.archived_at,
        'active', r.archived_at is null and now() < greatest(r.trial_ends_at, coalesce(r.paid_until, '-infinity'::timestamptz)),
        'place_from', case when r.archived_at is not null and r.paid_until > now() then drillrig.place_from(r) end,
        'bought', drillrig.plan_bought(r.company_id)
    );
$$;
revoke all on function drillrig.rig_json(drillrig.rig) from public, anon, authenticated;

commit;
