-- 0053 View only (owner, 23 Dec 2026): a partner or an auditor sees, and can change nothing.
-- New role 'viewer'. The owner ticks what they see, kept in member.perms (the same names as office staff):
--   bills     bills and customers          reports   month totals, GST, downloads (bills come with it)
--   expenses  expenses and cash, without staff salary
--   workers   staff, attendance, advance and salary
--   stock     pipes, bits, vehicles, dealers
--   all_rigs  every rig, also one added later; without it only the rigs in member_rig (none = nothing)
-- Only the owner adds, changes or removes them. drillrig_push refuses every row they send, whatever the app does.
-- Nothing changes for owners, managers and office staff. No saved record changes. Run after 0052. Safe to run again.
begin;

alter table drillrig.member drop constraint if exists member_role_check;
alter table drillrig.member add constraint member_role_check check (role in ('owner', 'manager', 'office', 'viewer', 'driver'));
alter table drillrig.invite drop constraint if exists invite_role_check;
alter table drillrig.invite add constraint invite_role_check check (role in ('owner', 'manager', 'office', 'viewer', 'driver'));

create or replace function drillrig.norm_role(p_role text)
returns text language plpgsql immutable set search_path = '' as $$
begin
    if p_role = 'driver' then return 'manager'; end if;
    if p_role in ('owner', 'manager', 'office', 'viewer') then return p_role; end if;
    raise exception 'unknown role' using errcode = '22023';
end;
$$;

-- What a viewer may see. Reports are made from bills, so bills come with them. Nothing ticked = refused.
create or replace function drillrig.viewer_perms(p_perms jsonb)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare v jsonb;
begin
    select coalesce(jsonb_object_agg(k, true), '{}'::jsonb) into v
    from unnest(array['bills', 'reports', 'expenses', 'workers', 'stock', 'all_rigs']) as k
    where jsonb_typeof(p_perms) = 'object' and coalesce(p_perms->>k, 'false') = 'true';
    if v ? 'reports' then v := v || '{"bills": true}'::jsonb; end if;
    if (v - 'all_rigs') = '{}'::jsonb then raise exception 'choose what they can see' using errcode = '22023'; end if;
    return v;
end;
$$;

-- What this person (a viewer) was given. perm() stays false for them: it also opens the doors for changes.
create or replace function drillrig.viewer_sees(p_company uuid, p_perm text)
returns boolean language sql stable security definer set search_path = '' as $$
    select coalesce((select coalesce(m.perms->>p_perm, 'false') = 'true' from drillrig.member m
        where m.company_id = p_company and m.user_id = auth.uid() and m.status = 'active' and m.role = 'viewer'), false);
$$;

-- Salary and advances are 'cash' records too: only with "workers". The other money only with "expenses".
create or replace function drillrig.viewer_row(p_company uuid, p_kind text, p_data jsonb)
returns boolean language sql stable security definer set search_path = '' as $$
    select p_kind <> 'cash' or drillrig.viewer_sees(p_company,
        case when p_data->>'type' in ('advance', 'wage') then 'workers' else 'expenses' end);
$$;

create or replace function drillrig.can_rig(p_company uuid, p_rig uuid)
returns boolean language sql stable security definer set search_path = '' as $$
    select case drillrig.my_role(p_company)
        when 'owner' then exists (select 1 from drillrig.rig r where r.id = p_rig and r.company_id = p_company)
        when 'office' then exists (select 1 from drillrig.rig r where r.id = p_rig and r.company_id = p_company)
        when 'manager' then exists (select 1 from drillrig.member_rig mr where mr.company_id = p_company and mr.user_id = auth.uid() and mr.rig_id = p_rig)
        when 'driver' then exists (select 1 from drillrig.member_rig mr where mr.company_id = p_company and mr.user_id = auth.uid() and mr.rig_id = p_rig)
        when 'viewer' then exists (select 1 from drillrig.rig r where r.id = p_rig and r.company_id = p_company
            and (drillrig.viewer_sees(p_company, 'all_rigs') or exists (
                select 1 from drillrig.member_rig mr where mr.company_id = p_company and mr.user_id = auth.uid() and mr.rig_id = p_rig)))
        else false
    end;
$$;

create or replace function drillrig.can_see(p_company uuid, p_role text, p_kind text, p_rig uuid, p_created_by uuid)
returns boolean language sql stable security definer set search_path = '' as $$
    select case
        -- View only (0053): what the owner ticked, on their rigs. Rows without a rig (office) only with every rig.
        when p_role = 'viewer' then case
            when p_kind = 'setting' then true
            when p_kind = 'customer' then drillrig.viewer_sees(p_company, 'bills')
            when p_kind = 'dealer' then drillrig.viewer_sees(p_company, 'stock')
            when not case when p_rig is null then drillrig.viewer_sees(p_company, 'all_rigs') else drillrig.can_rig(p_company, p_rig) end then false
            when p_kind = 'bill' then drillrig.viewer_sees(p_company, 'bills')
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
            when 'bill' then drillrig.perm(p_company, 'bills') or drillrig.perm(p_company, 'reports') or drillrig.perm(p_company, 'pnl')
            when 'stock' then drillrig.perm(p_company, 'stock') or drillrig.perm(p_company, 'pnl')
            when 'tool' then drillrig.perm(p_company, 'stock') or drillrig.perm(p_company, 'pnl')
            when 'vehicle' then drillrig.perm(p_company, 'stock') or drillrig.perm(p_company, 'pnl')
            when 'worker' then drillrig.perm(p_company, 'workers') or drillrig.perm(p_company, 'pnl')
            when 'cash' then drillrig.perm(p_company, 'expenses') or drillrig.perm(p_company, 'pnl')
            when 'attendance' then drillrig.perm(p_company, 'workers') or drillrig.perm(p_company, 'pnl')
            else false end
        when p_role = 'manager' then p_kind in ('bill', 'stock', 'tool', 'worker', 'cash', 'attendance', 'vehicle') and p_rig is not null and exists (
            select 1 from drillrig.member_rig mr
            where mr.company_id = p_company and mr.user_id = auth.uid() and mr.rig_id = p_rig)
        when p_role = 'driver' then p_kind = 'bill' and p_created_by = auth.uid() and exists (
            select 1 from drillrig.member_rig mr
            where mr.company_id = p_company and mr.user_id = auth.uid() and mr.rig_id = p_rig)
        else false
    end;
$$;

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

        if v_kind not in ('customer', 'bill', 'setting', 'stock', 'worker', 'tool', 'cash', 'attendance', 'agent', 'vehicle', 'asset', 'dealer') or v_id is null or length(v_id) not between 1 and 120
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
$function$;

CREATE OR REPLACE FUNCTION public.drillrig_claim_number(p_company uuid, p_doc_type text, p_min integer, p_rig uuid DEFAULT NULL::uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
    v_rig uuid := coalesce(p_rig, drillrig.default_rig(p_company));
    v_next integer;
begin
    if coalesce(drillrig.my_role(p_company), 'viewer') = 'viewer' then
        raise exception 'not a member of this company' using errcode = '42501';
    end if;
    if p_doc_type not in ('INVOICE', 'QUOTATION') then
        raise exception 'unknown document type';
    end if;
    if not drillrig.can_rig(p_company, v_rig) then
        raise exception 'no access to this rig' using errcode = '42501';
    end if;
    if not drillrig.rig_active(v_rig) then
        raise exception 'rig subscription is not active' using errcode = 'P0402';
    end if;

    if coalesce(p_min, 1) > 99999999 or (drillrig.my_role(p_company) <> 'owner' and p_min > 10000 + coalesce((
        select dc.last_seq from drillrig.doc_counter dc where dc.company_id = p_company and dc.rig_id = v_rig and dc.doc_type = p_doc_type), 90000)) then
        raise exception 'this bill number is too big' using errcode = '22023';
    end if;

    insert into drillrig.doc_counter as dc (company_id, rig_id, doc_type, last_seq)
    values (p_company, v_rig, p_doc_type, greatest(coalesce(p_min, 1), 1))
    on conflict (company_id, rig_id, doc_type) do update
        set last_seq = greatest(dc.last_seq + 1, coalesce(p_min, 1))
    returning dc.last_seq into v_next;
    return v_next;
end;
$function$;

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
    if (v_role = 'manager' or (v_role = 'viewer' and not drillrig.viewer_sees(p_company, 'all_rigs'))) and v_since > 0 then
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
          and (v_role <> 'viewer' or drillrig.viewer_row(p_company, r.kind, r.data))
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
          and (v_role <> 'viewer' or drillrig.viewer_row(p_company, r.kind, r.data))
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

create or replace function public.drillrig_activity(
    p_company uuid, p_kind text default null, p_record text default null,
    p_limit integer default 50, p_before bigint default null)
returns table (id bigint, kind text, record_id text, rig_id uuid, action text, at timestamptz,
               actor_name text, actor_is_me boolean, summary jsonb)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
declare
    v_uid uuid := auth.uid();
    v_role text := drillrig.my_role(p_company);
begin
    if v_role is null then
        raise exception 'not a member of this company' using errcode = '42501';
    end if;
    return query
    select a.id, a.kind, a.record_id, a.rig_id, a.action, a.at,
           coalesce(nullif(m.display_name, ''), m.email, 'Someone'),
           a.actor = v_uid,
           a.summary
    from drillrig.activity a
    left join drillrig.member m on m.company_id = a.company_id and m.user_id = a.actor
    where a.company_id = p_company
      and (p_kind is null or a.kind = p_kind)
      and (p_record is null or a.record_id = p_record)
      and (p_before is null or a.id < p_before)
      and drillrig.can_see(p_company, v_role, a.kind, a.rig_id,
            case when v_role = 'driver' then (select r.created_by from drillrig.record r
                 where r.company_id = p_company and r.kind = a.kind and r.id = a.record_id) end)
      -- The log does not say salary or diesel for sure: a viewer sees money lines only with both ticks.
      and (v_role <> 'viewer' or a.kind <> 'cash' or (drillrig.viewer_sees(p_company, 'workers') and drillrig.viewer_sees(p_company, 'expenses')))
    order by a.id desc
    limit least(greatest(coalesce(p_limit, 50), 1), 200);
end;
$$;

create or replace function drillrig.join_from_invite(p_invite drillrig.invite, p_uid uuid, p_email text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_role text := case when p_invite.role = 'driver' then 'manager' else p_invite.role end;
begin
    insert into drillrig.member (company_id, user_id, role, status, email, display_name, perms)
    values (p_invite.company_id, p_uid, v_role, 'active', p_email,
            (select coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name') from auth.users u where u.id = p_uid),
            case when v_role = 'office' then drillrig.clean_perms(p_invite.perms) when v_role = 'viewer' then drillrig.viewer_perms(p_invite.perms) else '{}'::jsonb end)
    on conflict (company_id, user_id) do update
        set role = excluded.role, status = 'active', email = excluded.email, perms = excluded.perms;

    delete from drillrig.member_rig where company_id = p_invite.company_id and user_id = p_uid;
    if v_role in ('manager', 'viewer') then
        insert into drillrig.member_rig (company_id, user_id, rig_id)
        select p_invite.company_id, p_uid, r.id
        from drillrig.rig r
        where r.company_id = p_invite.company_id and r.id = any(p_invite.rig_ids) and r.archived_at is null
        on conflict do nothing;
    end if;
    perform drillrig.bump_access(p_invite.company_id, p_uid);

    update drillrig.invite set accepted_at = now(), accepted_by = p_uid where id = p_invite.id;
end;
$$;

create or replace function public.drillrig_invite(p_company uuid, p_email text, p_role text, p_rig_ids uuid[], p_perms jsonb default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
    v_email text := lower(trim(coalesce(p_email, '')));
    v_role text := drillrig.norm_role(p_role);
    v_rigs uuid[];
    v_id uuid;
begin
    perform drillrig.require_team(p_company);
    perform drillrig.check_team_role(p_company, v_role);
    if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 254 then
        raise exception 'enter a valid email address' using errcode = '22023';
    end if;
    select coalesce(array_agg(r.id), '{}') into v_rigs
    from drillrig.rig r where r.company_id = p_company and r.archived_at is null and r.id = any(coalesce(p_rig_ids, '{}'));
    if (v_role = 'manager' or (v_role = 'viewer' and coalesce(p_perms->>'all_rigs', 'false') <> 'true')) and cardinality(v_rigs) = 0 then
        raise exception 'choose at least one rig' using errcode = '22023';
    end if;
    if exists (select 1 from drillrig.member m where m.company_id = p_company and m.status = 'active' and lower(m.email) = v_email) then
        raise exception '% is already in your team', v_email using errcode = '23505';
    end if;
    if (select count(*) from drillrig.invite i where i.company_id = p_company and i.accepted_at is null and i.revoked_at is null) >= 100 then
        raise exception 'too many open invites' using errcode = '54000';
    end if;

    update drillrig.invite set revoked_at = now()
    where company_id = p_company and email = v_email and accepted_at is null and revoked_at is null;
    insert into drillrig.invite (company_id, email, role, rig_ids, invited_by, perms)
    values (p_company, v_email, v_role, case when v_role in ('manager', 'viewer') then v_rigs else '{}' end, auth.uid(),
            case when v_role = 'office' then drillrig.clean_perms(p_perms) when v_role = 'viewer' then drillrig.viewer_perms(p_perms) else '{}'::jsonb end)
    returning id into v_id;
    return v_id;
end;
$$;

create or replace function public.drillrig_invite_link(p_company uuid, p_phone text, p_name text, p_role text, p_rig_ids uuid[], p_perms jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
    v_phone text := drillrig.clean_phone(p_phone);
    v_name text := nullif(left(trim(coalesce(p_name, '')), 80), '');
    v_role text := drillrig.norm_role(p_role);
    v_rigs uuid[];
    v_code text;
    v_row drillrig.invite;
begin
    perform drillrig.require_team(p_company);
    perform drillrig.check_team_role(p_company, v_role);
    if v_phone is null then raise exception 'enter their mobile number' using errcode = '22023'; end if;
    select coalesce(array_agg(r.id), '{}') into v_rigs
    from drillrig.rig r where r.company_id = p_company and r.archived_at is null and r.id = any(coalesce(p_rig_ids, '{}'));
    if (v_role = 'manager' or (v_role = 'viewer' and coalesce(p_perms->>'all_rigs', 'false') <> 'true')) and cardinality(v_rigs) = 0 then raise exception 'choose at least one rig' using errcode = '22023'; end if;
    if (select count(*) from drillrig.invite i where i.company_id = p_company and i.accepted_at is null and i.revoked_at is null) >= 100 then
        raise exception 'too many open invites' using errcode = '54000';
    end if;

    update drillrig.invite set revoked_at = now()
    where company_id = p_company and phone = v_phone and accepted_at is null and revoked_at is null;
    -- 10 characters from an alphabet without look-alikes (no 0/O, 1/I/L): about 2^49 codes.
    loop
        select string_agg(substr('23456789ABCDEFGHJKMNPQRSTUVWXYZ', 1 + (get_byte(b, i) % 31), 1), '')
        into v_code
        from (select decode(md5(gen_random_uuid()::text || clock_timestamp()::text), 'hex') as b) x, generate_series(0, 9) as i;
        exit when not exists (select 1 from drillrig.invite i where i.code = v_code);
    end loop;
    insert into drillrig.invite (company_id, email, phone, name, code, expires_at, role, rig_ids, invited_by, perms)
    values (p_company, null, v_phone, v_name, v_code, now() + interval '7 days', v_role,
            case when v_role in ('manager', 'viewer') then v_rigs else '{}' end, auth.uid(),
            case when v_role = 'office' then drillrig.clean_perms(p_perms) when v_role = 'viewer' then drillrig.viewer_perms(p_perms) else '{}'::jsonb end)
    returning * into v_row;
    return jsonb_build_object('id', v_row.id, 'code', v_row.code, 'phone', v_row.phone, 'name', v_row.name, 'expires_at', v_row.expires_at);
end;
$$;

create or replace function public.drillrig_set_member(p_company uuid, p_user uuid, p_role text, p_rig_ids uuid[],
                                                      p_active boolean default true, p_perms jsonb default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
    v_owners integer;
    v_old drillrig.member;
    v_role text := drillrig.norm_role(p_role);
begin
    perform drillrig.require_team(p_company);
    select * into v_old from drillrig.member m
    where m.company_id = p_company and m.user_id = p_user and m.status = 'active';
    if not found then raise exception 'member not found' using errcode = '02000'; end if;

    -- Office staff manage managers only (not owners, not other office staff, not themselves).
    if drillrig.my_role(p_company) <> 'owner' then
        if v_old.role <> 'manager' or v_role <> 'manager' then
            raise exception 'only the owner can do this' using errcode = '42501';
        end if;
    end if;
    -- The person who created the company keeps full control: a partner added as Owner
    -- cannot remove or demote them. They can still change their own access themselves.
    if p_user is distinct from auth.uid()
       and p_user = (select c.created_by from drillrig.company c where c.id = p_company)
       and (not p_active or v_role <> 'owner') then
        raise exception 'The company''s creator cannot be removed or changed by another owner' using errcode = '42501';
    end if;

    select count(*) into v_owners from drillrig.member m
    where m.company_id = p_company and m.status = 'active' and m.role = 'owner';
    if v_old.role = 'owner' and v_owners <= 1 and (not p_active or v_role <> 'owner') then
        raise exception 'the company must keep at least one owner' using errcode = '22023';
    end if;

    update drillrig.member
       set role = v_role,
           status = case when p_active then 'active' else 'removed' end,
           perms = case when not p_active then '{}'::jsonb when v_role = 'office' then drillrig.clean_perms(coalesce(p_perms, v_old.perms)) when v_role = 'viewer' then drillrig.viewer_perms(coalesce(p_perms, v_old.perms)) else '{}'::jsonb end
     where company_id = p_company and user_id = p_user;

    delete from drillrig.member_rig where company_id = p_company and user_id = p_user;
    if p_active and v_role in ('manager', 'viewer') then
        insert into drillrig.member_rig (company_id, user_id, rig_id)
        select p_company, p_user, r.id from drillrig.rig r
        where r.company_id = p_company and r.archived_at is null and r.id = any(coalesce(p_rig_ids, '{}'))
        on conflict do nothing;
    end if;
    perform drillrig.bump_access(p_company, p_user);
end;
$$;

CREATE OR REPLACE FUNCTION public.drillrig_team(p_company uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_creator uuid := (select c.created_by from drillrig.company c where c.id = p_company);
begin
    perform drillrig.require_team(p_company);
    return jsonb_build_object(
        'my_role', drillrig.my_role(p_company),
        'rigs', (select coalesce(jsonb_agg(drillrig.rig_json(r) || jsonb_build_object('is_default', r.id = drillrig.first_rig(p_company))
                                           order by r.created_at, r.id), '[]'::jsonb)
                 from drillrig.rig r where r.company_id = p_company),
        'members', (select coalesce(jsonb_agg(jsonb_build_object(
                        'user_id', m.user_id, 'email', m.email, 'name', m.display_name, 'role', m.role,
                        'perms', m.perms,
                        -- View only: when they last opened the app (0024).
                        'seen_at', case when m.role = 'viewer' then (select max(d.last_seen) from drillrig.device d where d.user_id = m.user_id) end,
                        'status', m.status, 'is_me', m.user_id = auth.uid(), 'is_creator', m.user_id = v_creator,
                        'phone', (select p.phone from drillrig.profile p where p.user_id = m.user_id),
                        'rig_ids', (select coalesce(jsonb_agg(mr.rig_id), '[]'::jsonb) from drillrig.member_rig mr
                                    where mr.company_id = m.company_id and mr.user_id = m.user_id)
                    ) order by (m.user_id = v_creator) desc, (m.role = 'owner') desc, m.created_at), '[]'::jsonb)
                    from drillrig.member m where m.company_id = p_company and m.status = 'active'),
        'invites', (select coalesce(jsonb_agg(jsonb_build_object(
                        'id', i.id, 'email', i.email, 'phone', i.phone, 'name', i.name, 'code', case when i.role = 'manager' or drillrig.my_role(p_company) = 'owner' then i.code end,
                        'expires_at', i.expires_at,
                        'expired', i.declined_at is null and i.expires_at is not null and i.expires_at <= now(),
                        'declined', i.declined_at is not null, 'declined_at', i.declined_at,
                        'role', i.role, 'perms', i.perms, 'rig_ids', to_jsonb(i.rig_ids), 'created_at', i.created_at
                    ) order by i.created_at desc), '[]'::jsonb)
                    from drillrig.invite i where i.company_id = p_company and i.accepted_at is null
                      and (i.revoked_at is null or (i.declined_at is not null and i.declined_at > now() - interval '14 days')))
    );
end;
$function$;

revoke all on function drillrig.viewer_perms(jsonb) from public, anon, authenticated;
revoke all on function drillrig.viewer_sees(uuid, text) from public, anon, authenticated;
revoke all on function drillrig.viewer_row(uuid, text, jsonb) from public, anon, authenticated;

commit;
