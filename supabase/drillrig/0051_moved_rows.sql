-- 0051 Something moved to another rig (owner, 23 Dec 2026: "10 or more rigs must work right everywhere").
-- A manager's phone downloads only the records of their own rigs. So a person, a bit, a vehicle or a bill that
-- went to another rig was never taken off the old rig's phone: it stayed there as before, for ever.
-- Now that phone gets one short line for it: deleted = true, data {"moved": true}. No rig, no name, nothing of
-- the other rig. The app takes it off its lists (older app versions too: for them it is a normal delete).
-- Owners and office staff see all rigs, so nothing changes for them. No saved record changes.
-- Safe to run again.
begin;

-- The rigs a record was on before (never the one it is on now).
alter table drillrig.record add column if not exists moved_from uuid[];

create or replace function drillrig.record_moved()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
    new.moved_from := nullif(array(
        select distinct x from unnest(array_append(coalesce(old.moved_from, '{}'::uuid[]), old.rig_id)) x
        where x is not null and x is distinct from new.rig_id), '{}'::uuid[]);
    return new;
end;
$$;
revoke all on function drillrig.record_moved() from public, anon, authenticated;

drop trigger if exists record_moved on drillrig.record;
create trigger record_moved before update on drillrig.record
    for each row when (old.rig_id is distinct from new.rig_id) execute function drillrig.record_moved();

-- Same columns and rows as before (0014); only a manager who already has data also gets the "moved" lines.
create or replace function public.drillrig_pull(p_company uuid, p_since bigint default 0, p_limit integer default 500)
returns table (kind text, id text, data jsonb, deleted boolean, rev bigint, updated_at timestamptz, updated_by uuid, rig_id uuid)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
declare
    v_role text := drillrig.my_role(p_company);
    v_since bigint := coalesce(p_since, 0);
    v_limit integer := least(greatest(coalesce(p_limit, 500), 1), 1000);
    v_mine uuid[];
begin
    if v_role is null then
        raise exception 'not a member of this company' using errcode = '42501';
    end if;
    if v_role = 'manager' and v_since > 0 then
        select array_agg(mr.rig_id) into v_mine from drillrig.member_rig mr
        where mr.company_id = p_company and mr.user_id = auth.uid();
    end if;
    if v_mine is null then
        return query
        select r.kind, r.id, case when r.deleted then '{}'::jsonb else r.data end,
               r.deleted, r.rev, r.updated_at, r.updated_by, r.rig_id
        from drillrig.record r
        where r.company_id = p_company and r.rev > v_since
          and drillrig.can_see(p_company, v_role, r.kind, r.rig_id, r.created_by)
        order by r.rev
        limit v_limit;
        return;
    end if;
    return query
    select x.kind, x.id, x.data, x.deleted, x.rev, x.updated_at, x.updated_by, x.rig_id from (
        select r.kind, r.id, case when r.deleted then '{}'::jsonb else r.data end as data,
               r.deleted, r.rev, r.updated_at, r.updated_by, r.rig_id
        from drillrig.record r
        where r.company_id = p_company and r.rev > v_since
          and drillrig.can_see(p_company, v_role, r.kind, r.rig_id, r.created_by)
        union all
        select r.kind, r.id, '{"moved": true}'::jsonb, true, r.rev, r.updated_at, null::uuid, null::uuid
        from drillrig.record r
        where r.company_id = p_company and r.rev > v_since and r.moved_from && v_mine
          and not drillrig.can_see(p_company, v_role, r.kind, r.rig_id, r.created_by)
    ) x
    order by x.rev
    limit v_limit;
end;
$$;
revoke all on function public.drillrig_pull(uuid, bigint, integer) from public, anon;
grant execute on function public.drillrig_pull(uuid, bigint, integer) to authenticated;

commit;
