-- DrillRig 0032: admin sees every rig and vehicle (owner, 13 Dec 2026: "superadmin la evlo rig
-- register airuku and other vehicle with complete details").
-- drillrig_admin_fleet(): one call, one row per rig that is not archived, with its business, trial /
-- paid dates and its vehicles (record kind 'vehicle', 0030; the per-rig 'unit' marker is left out):
-- type, name, number, km / hrs readings, paper dates, service settings. Value & loan (kind 'asset',
-- 0031) stay owner-only and are NOT returned. Read only. Admin only. Safe to run again.

begin;

create or replace function public.drillrig_admin_fleet()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
    perform drillrig.require_admin();
    with veh as (
        select r.company_id, coalesce(r.rig_id::text, r.data->>'rigId') as rig_id,
               jsonb_strip_nulls(jsonb_build_object(
                   'id', r.data->>'id', 'type', left(r.data->>'type', 30), 'type_name', left(r.data->>'typeName', 30),
                   'name', left(r.data->>'name', 60), 'number', left(r.data->>'number', 20),
                   'km', r.data->'km', 'hrs', r.data->'hrs', 'service', r.data->'service',
                   'papers', (select jsonb_agg(jsonb_build_object('key', p->>'key', 'till', p->>'till'))
                              from jsonb_array_elements(case when jsonb_typeof(r.data->'papers') = 'array' then r.data->'papers' else '[]'::jsonb end) p),
                   'created_at', r.data->>'createdAt', 'updated_at', r.updated_at)) as v
        from drillrig.record r
        where r.kind = 'vehicle' and not r.deleted and coalesce((r.data->>'unit')::boolean, false) = false
    )
    select coalesce(jsonb_agg(x order by x.vehicle_count desc, x.company_name, x.rig_name), '[]'::jsonb) into v
    from (
        select g.id as rig_id, g.name as rig_name, g.company_id, c.name as company_name,
               g.trial_ends_at, g.paid_until, g.created_at,
               (select count(*) from veh where veh.company_id = g.company_id and veh.rig_id = g.id::text) as vehicle_count,
               (select coalesce(jsonb_agg(veh.v order by veh.v->>'type', veh.v->>'number'), '[]'::jsonb)
                  from veh where veh.company_id = g.company_id and veh.rig_id = g.id::text) as vehicles
        from drillrig.rig g join drillrig.company c on c.id = g.company_id
        where g.archived_at is null
    ) x;
    return v;
end;
$$;

revoke all on function public.drillrig_admin_fleet() from public, anon;
grant execute on function public.drillrig_admin_fleet() to authenticated;

commit;
