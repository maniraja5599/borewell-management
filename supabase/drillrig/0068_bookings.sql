-- DrillRig cloud sync — 0068: bookings (owner, 25 Dec 2026). Run after 0067. Safe to run again.
--
-- New record kind 'booking' (app: src/features/bookings): a bore promised for a day, with the customer or the agent,
-- the rig, and the advances already taken. Nothing old changes.
--   owner    everything
--   manager  their rigs, and what they booked themselves (also before a rig is chosen)
--   office   with the "bills" tick (seen also with "reports" and "pnl")
--   viewer   with "bills": sees, changes nothing
--   delete   only the owner (the app cancels, it never deletes)
-- An advance is counted in the day's "got" on its own day until the bill is made; then the bill's payments count.
-- Until this runs the phone keeps bookings on the phone and uploads them afterwards (capability "bookings").
begin;

alter table drillrig.record drop constraint if exists record_kind_check;
alter table drillrig.record add constraint record_kind_check check (kind in ('customer', 'bill', 'setting', 'stock', 'worker', 'tool', 'cash', 'attendance', 'agent', 'vehicle', 'asset', 'dealer', 'booking'));
alter table drillrig.activity drop constraint if exists activity_kind_check;
alter table drillrig.activity add constraint activity_kind_check check (kind in ('customer', 'bill', 'setting', 'stock', 'worker', 'tool', 'cash', 'attendance', 'agent', 'vehicle', 'asset', 'dealer', 'booking'));

create or replace function public.drillrig_capabilities()
returns jsonb language sql stable set search_path = '' as $$
    select '["rigs", "roles", "activity", "stock", "office", "workers", "tools", "cash", "attendance", "agents", "vehicles", "assets", "approvals", "dealers", "bookings"]'::jsonb;
$$;
revoke all on function public.drillrig_capabilities() from public, anon;
grant execute on function public.drillrig_capabilities() to authenticated;

-- As 0045, with 'booking'.
create or replace function drillrig.activity_facts(p_kind text, p_data jsonb)
returns jsonb language sql immutable set search_path = '' as $$
    select case p_kind
        when 'bill' then jsonb_strip_nulls(jsonb_build_object(
            'billNo', p_data->>'billNo',
            'custName', p_data->>'custName',
            'docType', p_data #>> '{snapshot,docType}',
            'total', round(coalesce(drillrig.num(p_data #> '{snapshot,grandTotal}'), 0)),
            'paid', round(coalesce((
                select sum(coalesce(drillrig.num(p->'amount'), 0))
                from jsonb_array_elements(case when jsonb_typeof(p_data->'payments') = 'array' then p_data->'payments' else '[]'::jsonb end) p
            ), 0))
        ))
        when 'customer' then jsonb_strip_nulls(jsonb_build_object('name', p_data->>'name', 'place', p_data->>'village'))
        when 'stock' then jsonb_strip_nulls(jsonb_build_object(
            'type', p_data->>'type',
            'casing1Ft', round(coalesce(drillrig.num(p_data->'casing1Ft'), 0)),
            'casing2Ft', round(coalesce(drillrig.num(p_data->'casing2Ft'), 0)),
            'date', p_data->>'date'
        ))
        when 'worker' then jsonb_strip_nulls(jsonb_build_object(
            'name', left(p_data->>'name', 80), 'code', left(p_data->>'code', 20),
            'type', left(p_data->>'type', 30), 'status', left(p_data->>'status', 20)
        ))
        when 'tool' then jsonb_strip_nulls(jsonb_build_object(
            'tool', left(p_data->>'tool', 10), 'size', left(p_data->>'size', 10), 'code', left(p_data->>'code', 40),
            'brand', left(p_data->>'brand', 60), 'status', left(p_data->>'status', 20),
            'price', round(coalesce(drillrig.num(p_data->'price'), 0))
        ))
        when 'cash' then jsonb_strip_nulls(jsonb_build_object(
            'type', left(p_data->>'type', 20), 'category', left(p_data->>'category', 40),
            'amount', round(coalesce(drillrig.num(p_data->'amount'), 0)), 'date', left(p_data->>'date', 10),
            'holder', left(p_data->>'holderName', 80), 'received', (p_data->>'receivedAt') is not null
        ))
        when 'attendance' then jsonb_strip_nulls(jsonb_build_object(
            'worker', left(p_data->>'workerName', 80), 'date', left(p_data->>'date', 10), 'status', left(p_data->>'status', 10)
        ))
        when 'agent' then jsonb_strip_nulls(jsonb_build_object(
            'name', left(p_data->>'name', 80), 'place', left(p_data->>'place', 80),
            'given', round(coalesce((
                select sum(coalesce(drillrig.num(p->'amount'), 0))
                from jsonb_array_elements(case when jsonb_typeof(p_data->'payments') = 'array' then p_data->'payments' else '[]'::jsonb end) p
            ), 0))
        ))
        when 'vehicle' then jsonb_strip_nulls(jsonb_build_object(
            'type', left(p_data->>'type', 30), 'name', left(p_data->>'name', 60), 'number', left(p_data->>'number', 30)
        ))
        when 'dealer' then jsonb_strip_nulls(jsonb_build_object('name', left(p_data->>'name', 80), 'place', left(p_data->>'place', 80)))
        -- Name, village, day only: the mobile number and the advance are never in the log.
        when 'booking' then jsonb_strip_nulls(jsonb_build_object(
            'name', left(coalesce(nullif(p_data->>'name', ''), p_data #>> '{agent,name}'), 80), 'place', left(p_data->>'village', 80),
            'date', left(p_data->>'date', 10), 'status', left(p_data->>'status', 20)
        ))
        else '{}'::jsonb
    end;
$$;

-- As 0053, with 'booking'.
create or replace function drillrig.can_see(p_company uuid, p_role text, p_kind text, p_rig uuid, p_created_by uuid)
returns boolean language sql stable security definer set search_path = '' as $$
    select case
        -- View only (0053): what the owner ticked, on their rigs. Rows without a rig (office) only with every rig.
        when p_role = 'viewer' then case
            when p_kind = 'setting' then true
            when p_kind = 'customer' then drillrig.viewer_sees(p_company, 'bills')
            when p_kind = 'dealer' then drillrig.viewer_sees(p_company, 'stock')
            when not case when p_rig is null then drillrig.viewer_sees(p_company, 'all_rigs') else drillrig.can_rig(p_company, p_rig) end then false
            when p_kind in ('bill', 'booking') then drillrig.viewer_sees(p_company, 'bills')
            when p_kind in ('stock', 'tool', 'vehicle') then drillrig.viewer_sees(p_company, 'stock')
            when p_kind in ('worker', 'attendance') then drillrig.viewer_sees(p_company, 'workers')
            when p_kind = 'cash' then drillrig.viewer_sees(p_company, 'workers') or drillrig.viewer_sees(p_company, 'expenses')
            else false end
        when p_kind in ('customer', 'setting') then true
        -- Agents (0022): company-wide, no rig. Owners and managers; office staff with "agents".
        when p_kind = 'agent' then p_role in ('owner', 'manager') or (p_role = 'office' and drillrig.perm(p_company, 'agents'))
        -- Dealers (0045): company-wide, no rig. Owners and managers; office staff with "stock" or "pnl".
        when p_kind = 'dealer' then p_role in ('owner', 'manager') or (p_role = 'office' and (drillrig.perm(p_company, 'stock') or drillrig.perm(p_company, 'pnl')))
        when p_role = 'owner' then true
        when p_role = 'office' then case p_kind
            when 'booking' then drillrig.perm(p_company, 'bills') or drillrig.perm(p_company, 'reports') or drillrig.perm(p_company, 'pnl')
            when 'bill' then drillrig.perm(p_company, 'bills') or drillrig.perm(p_company, 'reports') or drillrig.perm(p_company, 'pnl')
            when 'stock' then drillrig.perm(p_company, 'stock') or drillrig.perm(p_company, 'pnl')
            when 'tool' then drillrig.perm(p_company, 'stock') or drillrig.perm(p_company, 'pnl')
            when 'vehicle' then drillrig.perm(p_company, 'stock') or drillrig.perm(p_company, 'pnl')
            when 'worker' then drillrig.perm(p_company, 'workers') or drillrig.perm(p_company, 'pnl')
            when 'cash' then drillrig.perm(p_company, 'expenses') or drillrig.perm(p_company, 'pnl')
            when 'attendance' then drillrig.perm(p_company, 'workers') or drillrig.perm(p_company, 'pnl')
            else false end
        -- Bookings (0068): what a manager booked is theirs to see, also before it has a rig or when the owner gives it to another rig.
        when p_role = 'manager' and p_kind = 'booking' and p_created_by = auth.uid() then true
        when p_role = 'manager' then p_kind in ('booking', 'bill', 'stock', 'tool', 'worker', 'cash', 'attendance', 'vehicle') and p_rig is not null and exists (
            select 1 from drillrig.member_rig mr
            where mr.company_id = p_company and mr.user_id = auth.uid() and mr.rig_id = p_rig)
        when p_role = 'driver' then p_kind = 'bill' and p_created_by = auth.uid() and exists (
            select 1 from drillrig.member_rig mr
            where mr.company_id = p_company and mr.user_id = auth.uid() and mr.rig_id = p_rig)
        else false
    end;
$$;

-- As 0053, with 'booking'.
CREATE OR REPLACE FUNCTION public.drillrig_push(p_company uuid, p_rows jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
    v_uid uuid := auth.uid();
    v_role text := drillrig.my_role(p_company);
    v_max bigint := 0;
    v_rejected jsonb := '[]'::jsonb;
    v_row jsonb;
    v_kind text;
    v_id text;
    v_deleted boolean;
    v_data jsonb;
    v_existing drillrig.record;
    v_rig uuid;
    v_rev bigint;
    v_reason text;
    v_size integer;
    v_old integer;
    v_used bigint;
    v_limit bigint;
begin
    if v_role is null then
        raise exception 'not a member of this company' using errcode = '42501';
    end if;
    -- View only (0053): nothing is ever saved from this person's phone.
    if v_role = 'viewer' then
        return jsonb_build_object('rev', 0, 'rejected', (select coalesce(jsonb_agg(jsonb_build_object('kind', x->>'kind', 'id', x->>'id', 'reason', 'role')), '[]'::jsonb)
            from jsonb_array_elements(case when jsonb_typeof(p_rows) = 'array' then p_rows else '[]'::jsonb end) x));
    end if;
    if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 500 then
        raise exception 'p_rows must be an array of at most 500 rows';
    end if;
    -- Storage used by this company (deleted records keep their data, so they count too).
    select coalesce(sum(pg_column_size(r.data)), 0) into v_used from drillrig.record r where r.company_id = p_company;
    select c.storage_limit_mb::bigint * 1048576 into v_limit from drillrig.company c where c.id = p_company;

    for v_row in select * from jsonb_array_elements(p_rows) loop
        v_kind := v_row->>'kind';
        v_id := v_row->>'id';
        v_deleted := coalesce((v_row->>'deleted')::boolean, false);
        v_data := coalesce(v_row->'data', '{}'::jsonb);
        v_reason := null;
        v_rig := null;

        if v_kind not in ('customer', 'bill', 'setting', 'stock', 'worker', 'tool', 'cash', 'attendance', 'agent', 'vehicle', 'asset', 'dealer', 'booking') or v_id is null or length(v_id) not between 1 and 120
           or jsonb_typeof(v_data) not in ('object', 'array') then
            v_reason := 'invalid';
        elsif pg_column_size(v_data) > 2097152 then
            v_reason := 'too_large';
        end if;

        if v_reason is null then
            select * into v_existing from drillrig.record r
            where r.company_id = p_company and r.kind = v_kind and r.id = v_id
            for update;

            if v_kind = 'setting' then
                if v_role <> 'owner' then v_reason := 'role'; end if;
            elsif v_kind = 'customer' then
                if v_deleted and v_role <> 'owner' then v_reason := 'role';
                elsif v_role <> 'owner' and not v_deleted and nullif(trim(v_existing.data->>'name'), '') is not null
                      and nullif(trim(v_data->>'name'), '') is null then v_reason := 'role'; -- never emptied by staff
                end if;
            elsif v_kind in ('stock', 'tool', 'vehicle') then
                -- Vehicles & machines of a rig unit (0030) follow the bits & hammers rules.
                v_rig := coalesce(drillrig.as_uuid(v_data->>'rigId'), v_existing.rig_id, drillrig.default_rig(p_company));
                if v_role not in ('owner', 'manager', 'office') or (v_deleted and v_role <> 'owner')
                   or (v_role = 'office' and not drillrig.perm(p_company, 'stock')) then
                    v_reason := 'role';
                elsif v_deleted then
                    v_rig := coalesce(v_existing.rig_id, v_rig);
                elsif not drillrig.can_rig(p_company, v_rig) then
                    v_reason := 'rig';
                elsif v_existing.id is not null and v_existing.rig_id is distinct from v_rig
                      and not drillrig.can_rig(p_company, v_existing.rig_id) then
                    v_reason := 'rig';
                end if;
                if v_reason is null and not v_deleted then
                    v_data := v_data || jsonb_build_object('rigId', v_rig::text);
                end if;
            elsif v_kind = 'worker' then
                -- No rig = office / not on a rig: only owners and office staff.
                v_rig := case when v_deleted then v_existing.rig_id else drillrig.as_uuid(v_data->>'rigId') end;
                if v_role not in ('owner', 'manager', 'office') or (v_deleted and v_role <> 'owner')
                   or (v_role = 'office' and not drillrig.perm(p_company, 'workers')) then
                    v_reason := 'role';
                elsif v_deleted then
                    null;
                elsif v_rig is null and v_role = 'manager' then
                    v_reason := 'rig';
                elsif v_rig is not null and not drillrig.can_rig(p_company, v_rig) then
                    v_reason := 'rig';
                elsif v_existing.id is not null and v_role = 'manager'
                      and (v_existing.rig_id is null or not drillrig.can_rig(p_company, v_existing.rig_id)) then
                    v_reason := 'rig';
                end if;
            elsif v_kind = 'attendance' then
                -- One worker, one day (0017). Same rules as workers: no rig = office staff, marked only
                -- by the owner or office staff (with "workers"); managers mark their rigs only.
                v_rig := case when v_deleted then v_existing.rig_id else drillrig.as_uuid(v_data->>'rigId') end;
                if v_role not in ('owner', 'manager', 'office') or (v_deleted and v_role <> 'owner')
                   or (v_role = 'office' and not drillrig.perm(p_company, 'workers')) then
                    v_reason := 'role';
                elsif v_deleted then
                    null;
                elsif v_rig is null and v_role = 'manager' then
                    v_reason := 'rig';
                elsif v_rig is not null and not drillrig.can_rig(p_company, v_rig) then
                    v_reason := 'rig';
                elsif v_existing.id is not null and v_role = 'manager'
                      and (v_existing.rig_id is null or not drillrig.can_rig(p_company, v_existing.rig_id)) then
                    v_reason := 'rig';
                end if;
            elsif v_kind = 'cash' then
                -- Money in / out (0016). No rig = office: only owners and office staff.
                -- Managers: only their own entries (holderId = themselves), on their rigs, and they can
                -- never tick or change "Received" on a hand-over (the owner / office does that).
                v_rig := case when v_deleted then v_existing.rig_id else drillrig.as_uuid(v_data->>'rigId') end;
                if v_role not in ('owner', 'manager', 'office') or (v_deleted and v_role <> 'owner')
                   or (v_role = 'office' and not drillrig.perm(p_company, 'expenses')) then
                    v_reason := 'role';
                elsif v_deleted then
                    null;
                elsif v_rig is null and v_role = 'manager' then
                    v_reason := 'rig';
                elsif v_rig is not null and not drillrig.can_rig(p_company, v_rig) then
                    v_reason := 'rig';
                elsif v_role = 'manager' and v_existing.id is not null
                      and (v_existing.rig_id is null or not drillrig.can_rig(p_company, v_existing.rig_id)) then
                    v_reason := 'rig';
                elsif v_role = 'manager' and ((v_data->>'holderId') is distinct from v_uid::text
                      or (v_existing.id is not null and v_existing.created_by is distinct from v_uid)) then
                    v_reason := 'not_yours';
                elsif v_role = 'manager' and ((v_data->>'receivedAt') is distinct from (v_existing.data->>'receivedAt')
                      or (v_existing.data->>'receivedAt') is not null) then
                    v_reason := 'role';
                end if;
            elsif v_kind = 'asset' then
                -- Purchase value + loan of a rig unit (0031): the owner only, also for deleting.
                v_rig := coalesce(drillrig.as_uuid(v_data->>'rigId'), v_existing.rig_id, drillrig.default_rig(p_company));
                if v_role <> 'owner' then
                    v_reason := 'role';
                elsif v_deleted then
                    v_rig := coalesce(v_existing.rig_id, v_rig);
                elsif not drillrig.can_rig(p_company, v_rig) then
                    v_reason := 'rig';
                end if;
                if v_reason is null and not v_deleted then
                    v_data := v_data || jsonb_build_object('rigId', v_rig::text);
                end if;
            elsif v_kind = 'agent' then
                -- Agents / brokers (0022): company-wide (no rig). Owners and managers; office staff
                -- with the "agents" tick. Only the owner deletes an agent.
                v_rig := null;
                if v_role not in ('owner', 'manager', 'office') or (v_deleted and v_role <> 'owner')
                   or (v_role = 'office' and not drillrig.perm(p_company, 'agents')) then
                    v_reason := 'role';
                end if;
            elsif v_kind = 'dealer' then
                -- Shops we buy from (0045): company-wide (no rig). Owners and managers; office staff
                -- with the "stock" tick. Only the owner deletes a dealer.
                v_rig := null;
                if v_role not in ('owner', 'manager', 'office') or (v_deleted and v_role <> 'owner')
                   or (v_role = 'office' and not drillrig.perm(p_company, 'stock')) then
                    v_reason := 'role';
                end if;
            elsif v_kind = 'booking' then
                -- A bore promised for a day (0068). Same people as bills. The rig may be chosen later (no rig).
                -- Managers: their rigs, and their own bookings. Advances follow the rules of bill payments.
                v_rig := case when v_deleted then v_existing.rig_id else drillrig.as_uuid(v_data->>'rigId') end;
                if v_role not in ('owner', 'manager', 'office') or (v_deleted and v_role <> 'owner')
                   or (v_role = 'office' and not drillrig.perm(p_company, 'bills')) then
                    v_reason := 'role';
                elsif v_deleted then
                    null;
                elsif v_role = 'manager' and v_existing.id is not null and v_existing.created_by is distinct from v_uid
                      and (v_existing.rig_id is null or not drillrig.can_rig(p_company, v_existing.rig_id)) then
                    v_reason := 'rig';
                elsif v_rig is not null and not drillrig.can_rig(p_company, v_rig)
                      and not (v_existing.id is not null and v_existing.rig_id is not distinct from v_rig) then
                    v_reason := 'rig';
                elsif v_role <> 'owner' and v_existing.id is not null and v_existing.deleted then
                    v_reason := 'role';
                elsif v_role <> 'owner' and v_existing.id is not null and drillrig.staff_payment_broken(p_company,
                      -- a bill's single advance may follow the Advance box; a booking has no such box
                      v_existing.data || jsonb_build_object('payments', coalesce((select jsonb_agg(x - 'isAdvance') from jsonb_array_elements(
                          case when jsonb_typeof(v_existing.data->'payments') = 'array' then v_existing.data->'payments' else '[]'::jsonb end) x where jsonb_typeof(x) = 'object'), '[]'::jsonb)),
                      v_data) then
                    v_reason := 'role';
                end if;
            else -- bill
                v_rig := coalesce(drillrig.as_uuid(v_data->>'rigId'), v_existing.rig_id, drillrig.default_rig(p_company));
                if v_role = 'office' and not drillrig.perm(p_company, 'bills') then
                    v_reason := 'role';
                elsif v_deleted then
                    if v_role <> 'owner' then v_reason := 'role'; end if;
                    v_rig := coalesce(v_existing.rig_id, v_rig);
                elsif not drillrig.can_rig(p_company, v_rig) then
                    v_reason := 'rig';
                elsif v_existing.id is not null and v_existing.rig_id is distinct from v_rig
                      and not drillrig.can_rig(p_company, v_existing.rig_id) then
                    v_reason := 'rig';
                elsif v_role = 'driver' and v_existing.id is not null and v_existing.created_by is distinct from v_uid then
                    v_reason := 'not_yours';
                elsif (v_existing.id is null or v_existing.deleted) and not drillrig.rig_active(v_rig) then
                    v_reason := 'subscription';
                elsif v_existing.id is not null and not v_existing.deleted
                      and nullif(v_existing.data->>'billNo', '') is distinct from nullif(v_data->>'billNo', '')
                      and nullif(v_data->>'billNo', '') is not null and not drillrig.rig_active(v_rig) then
                    v_reason := 'subscription'; -- an old bill turned into a new one
                elsif v_role <> 'owner' and v_existing.id is not null and v_existing.deleted then
                    v_reason := 'role'; -- only the owner brings a deleted bill back
                elsif v_role <> 'owner' and v_existing.id is not null and (
                      (jsonb_typeof(v_existing.data->'snapshot') = 'object' and jsonb_typeof(v_data->'snapshot') is distinct from 'object')
                      or (nullif(v_existing.data->>'billNo', '') is not null and nullif(v_data->>'billNo', '') is null)
                      or drillrig.staff_payment_broken(p_company, v_existing.data, v_data)) then
                    v_reason := 'role';
                end if;
                if v_reason is null and not v_deleted then
                    v_data := v_data || jsonb_build_object('rigId', v_rig::text);
                end if;
            end if;
        end if;

        -- 0023: an ended subscription takes no NEW entries of any kind. Old entries can still be
        -- changed (payments on old bills, corrections) and deleted; settings always save.
        if v_reason is null and not v_deleted and v_kind <> 'setting'
           and (v_existing.id is null or v_existing.deleted)
           and not drillrig.can_add(p_company, v_rig) then
            v_reason := 'subscription';
        end if;

        -- Size limits: one record, and the company total.
        if v_reason is null and not v_deleted then
            v_size := pg_column_size(v_data);
            v_old := coalesce(pg_column_size(v_existing.data), 0);
            if v_size > (case when v_kind = 'setting' then 524288 else 65536 end) then
                v_reason := 'too_large';
            elsif v_size > v_old and v_used + (v_size - v_old) > coalesce(v_limit, 52428800) then
                v_reason := 'quota';
            else
                v_used := v_used + (v_size - v_old);
            end if;
        end if;

        if v_reason is not null then
            v_rejected := v_rejected || jsonb_build_array(jsonb_build_object('kind', v_kind, 'id', v_id, 'reason', v_reason));
            continue;
        end if;

        insert into drillrig.record as r (company_id, kind, id, data, deleted, rev, updated_at, updated_by, rig_id, created_by)
        values (p_company, v_kind, v_id, v_data, v_deleted, nextval('drillrig.rev_seq'), now(), v_uid, v_rig, v_uid)
        on conflict (company_id, kind, id) do update
            set data = case when excluded.deleted then r.data else excluded.data end,
                deleted = excluded.deleted,
                rev = excluded.rev,
                updated_at = excluded.updated_at,
                updated_by = excluded.updated_by,
                -- a worker or cash entry can move to "no rig" (office); other kinds keep their rig on delete
                rig_id = case when r.kind in ('worker', 'cash', 'attendance', 'booking') and not excluded.deleted then excluded.rig_id
                              else coalesce(excluded.rig_id, r.rig_id) end
        returning r.rev into v_rev;
        v_max := greatest(v_max, v_rev);
    end loop;

    -- Keep the activity log to the latest 20,000 entries per company.
    delete from drillrig.activity a
    where a.company_id = p_company
      and a.id < (select a2.id from drillrig.activity a2 where a2.company_id = p_company order by a2.id desc offset 20000 limit 1);

    return jsonb_build_object('rev', v_max, 'rejected', v_rejected);
end;
$function$;

-- As 0055, with the advances of bookings in "got".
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
                        where coalesce(nullif(left(p->>'date', 10), ''), b.day::text) = p_day::text and p->>'mode' is distinct from 'Paid to rig'
                    union all select drillrig.num(b.d #> '{snapshot,advancePaidAmount}') from b where b.day = p_day and jsonb_typeof(b.d->'payments') is distinct from 'array'
                    -- 0068: advances of bookings that are in no bill yet (as Home > Got, src/features/bookings/bookingMath.js openMoney)
                    union all select drillrig.num(p->'amount') from drillrig.record k, jsonb_array_elements(case when jsonb_typeof(k.data->'payments') = 'array' then k.data->'payments' else '[]'::jsonb end) p
                        where k.company_id = p_company and k.kind = 'booking' and not k.deleted and coalesce(k.data->>'keptTo', '') = ''
                          and left(p->>'date', 10) = p_day::text
                          and not exists (select 1 from drillrig.record h where h.company_id = p_company and h.kind = 'bill' and not h.deleted and h.id = k.data->>'billId')) x),
        'spent', (select coalesce(round(sum(drillrig.num(r.data->'amount'))), 0) from drillrig.record r
                    where r.company_id = p_company and r.kind = 'cash' and not r.deleted and r.data->>'type' in ('expense', 'diesel', 'wage', 'advance')
                      and left(r.data->>'date', 10) = p_day::text and drillrig.num(r.data->'amount') > 0));
$$;

revoke all on function drillrig.activity_facts(text, jsonb), drillrig.can_see(uuid, text, text, uuid, uuid), drillrig.company_today(uuid, date) from public, anon, authenticated;
revoke all on function public.drillrig_push(uuid, jsonb) from public, anon;
grant execute on function public.drillrig_push(uuid, jsonb) to authenticated;

commit;
