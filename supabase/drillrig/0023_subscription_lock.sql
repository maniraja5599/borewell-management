-- DrillRig cloud sync — 0023: subscription lock + admin controls. Run after 0022. Safe to run again.
--
-- When a subscription ends (no time left on a rig: greatest(trial_ends_at, paid_until) < now()):
--   * the server takes no NEW entries of any kind on that rig (bills, stock, tools, workers,
--     attendance, cash). Company-wide entries (customers, agents, office workers / cash) stop when
--     EVERY rig of the business has ended. Saved entries stay; they can still be edited (payments
--     on old bills) and nothing is deleted.
--   * the app also locks the premium screens (reports, P&L, workers, stock, expenses, agents).
-- Admin:
--   drillrig_admin_end_now(company, rig|null, note)   end validity now (both free and paid dates)
--   drillrig_admin_set_valid(company, rig|null, until, note)  set the exact valid-till date
-- Coupons must have an end date from now on (old rows are left alone: NOT VALID).
begin;

create or replace function drillrig.company_active(p_company uuid)
returns boolean language sql stable security definer set search_path = '' as $$
    select exists (
        select 1 from drillrig.rig r
        where r.company_id = p_company and r.archived_at is null
          and now() < greatest(r.trial_ends_at, coalesce(r.paid_until, '-infinity'::timestamptz))
    );
$$;

-- May a NEW entry be added? On a rig: that rig must be active. Without a rig: any active rig.
create or replace function drillrig.can_add(p_company uuid, p_rig uuid)
returns boolean language sql stable security definer set search_path = '' as $$
    select case when p_rig is null then drillrig.company_active(p_company) else drillrig.rig_active(p_rig) end;
$$;

revoke all on function drillrig.company_active(uuid) from public, anon, authenticated;
revoke all on function drillrig.can_add(uuid, uuid) from public, anon, authenticated;

create or replace function public.drillrig_push(p_company uuid, p_rows jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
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

        if v_kind not in ('customer', 'bill', 'setting', 'stock', 'worker', 'tool', 'cash', 'attendance', 'agent') or v_id is null or length(v_id) not between 1 and 120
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
                if v_deleted and v_role <> 'owner' then v_reason := 'role'; end if;
            elsif v_kind in ('stock', 'tool') then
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
            elsif v_kind = 'agent' then
                -- Agents / brokers (0022): company-wide (no rig). Owners and managers; office staff
                -- with the "agents" tick. Only the owner deletes an agent.
                v_rig := null;
                if v_role not in ('owner', 'manager', 'office') or (v_deleted and v_role <> 'owner')
                   or (v_role = 'office' and not drillrig.perm(p_company, 'agents')) then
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
                rig_id = case when r.kind in ('worker', 'cash', 'attendance') and not excluded.deleted then excluded.rig_id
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
$$;

grant execute on function public.drillrig_push(uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Admin: end now / set the exact valid-till date (one rig, or every rig of the business)
-- ---------------------------------------------------------------------------
create or replace function public.drillrig_admin_set_valid(p_company uuid, p_rig uuid, p_until timestamptz, p_note text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare n integer; v_before jsonb;
begin
    perform drillrig.require_admin();
    if p_until is null then raise exception 'date is required' using errcode = '22023'; end if;
    if p_until > now() + interval '20 years' then raise exception 'date is too far ahead' using errcode = '22023'; end if;
    select coalesce(jsonb_agg(jsonb_build_object('rig', g.id, 'trial', g.trial_ends_at, 'paid', g.paid_until)), '[]'::jsonb) into v_before
    from drillrig.rig g
    where g.company_id = p_company and g.archived_at is null and (p_rig is null or g.id = p_rig);
    -- Valid till = greatest(trial, paid): both move so the later one is exactly p_until.
    update drillrig.rig g set
        trial_ends_at = least(g.trial_ends_at, p_until),
        paid_until = case when p_until > g.trial_ends_at or g.paid_until is not null then p_until else g.paid_until end
    where g.company_id = p_company and g.archived_at is null and (p_rig is null or g.id = p_rig);
    get diagnostics n = row_count;
    if n = 0 then raise exception 'no active rig found' using errcode = '02000'; end if;
    update drillrig.member m set access_rev = m.access_rev + 1 where m.company_id = p_company;
    perform drillrig.admin_note(case when p_until <= now() then 'end_now' else 'set_valid' end, p_company,
        coalesce(p_rig::text, 'all rigs'), jsonb_build_object('until', p_until, 'note', p_note, 'before', v_before));
    return jsonb_build_object('rigs', n, 'until', p_until);
end;
$$;

create or replace function public.drillrig_admin_end_now(p_company uuid, p_rig uuid, p_note text default null)
returns jsonb language sql security definer set search_path = '' as $$
    select public.drillrig_admin_set_valid(p_company, p_rig, now(), p_note);
$$;

revoke all on function public.drillrig_admin_set_valid(uuid, uuid, timestamptz, text) from public, anon;
revoke all on function public.drillrig_admin_end_now(uuid, uuid, text) from public, anon;
grant execute on function public.drillrig_admin_set_valid(uuid, uuid, timestamptz, text) to authenticated;
grant execute on function public.drillrig_admin_end_now(uuid, uuid, text) to authenticated;

-- Every new or changed coupon needs an end date.
alter table drillrig.coupon drop constraint if exists coupon_ends_required;
alter table drillrig.coupon add constraint coupon_ends_required check (ends_at is not null) not valid;

commit;
