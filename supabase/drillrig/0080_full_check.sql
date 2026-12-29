-- DrillRig 0080: holes found in the full check of 28 Dec 2026 (owner: build all of them). Safe to run again.
--   1. Staff cannot put a minus payment into a bill (it made a paid bill unpaid). Money of a cancelled booking given back stays allowed.
--   2. Only the owner brings back what the owner deleted: staff, cash, stock, tools ... (bills and bookings had this already).
--   3. A manager marks the attendance of people on their own rigs only.
--   4. Office staff without "bills": no bill numbers, no changes to customers.
--   5. A person taken out of the team gets no phone reminders any more.
--   6. The person who may open Aadhaar numbers opens only those of people they can see.
--   7. A date like 30 February, or another broken value in one record, stops nobody else's report or evening message.
--   8. The evening message does not count the commission an agent kept as money got (as Home).
-- No table changes. Functions copied from their last file, with the marked lines new:
-- drillrig_push (0068), drillrig_claim_number (0053), drillrig_id_open / _info (0061), drillrig_admin_fleet (0032),
-- drillrig_admin_profile (0009), drillrig_admin_report (0054), today_message_tick (0044),
-- company_today (0068), bill_day (0008).

begin;

-- Text to a day; null when it is not one.
create or replace function drillrig.as_day(p text)
returns date language plpgsql immutable set search_path = '' as $$
begin
    if p ~ '^\d{4}-\d{2}-\d{2}' then return left(p, 10)::date; end if;
    return null;
exception when others then return null;
end;
$$;

create or replace function drillrig.bill_day(d jsonb)
returns date language plpgsql immutable set search_path = '' as $$
declare v date := drillrig.as_day(d->>'billDate');
begin
    if v is not null then return v; end if;
    if (d->>'createdAt') is not null then
        begin
            return ((d->>'createdAt')::timestamptz at time zone 'Asia/Kolkata')::date;
        exception when others then return null;
        end;
    end if;
    return null;
end;
$$;

-- A new minus amount from staff. Right only when it is a booking's advance given back (in the booking itself, not more than
-- was taken; or carried from that booking into its bill). What was there before is not looked at.
create or replace function drillrig.staff_minus(p_company uuid, p_old jsonb, p_new jsonb)
returns boolean language sql stable security definer set search_path = '' as $$
    select exists (
        select 1 from jsonb_array_elements(case when jsonb_typeof(p_new->'payments') = 'array' then p_new->'payments' else '[]'::jsonb end) n
        where drillrig.json_num(n->'amount') < 0
          and not exists (select 1 from jsonb_array_elements(case when jsonb_typeof(p_old->'payments') = 'array' then p_old->'payments' else '[]'::jsonb end) o
                          where o->>'id' = n->>'id' and drillrig.json_num(o->'amount') = drillrig.json_num(n->'amount'))
          and not (coalesce(n->>'refund', '') = 'true' and (
                case when p_new ? 'snapshot' then exists (
                    select 1 from drillrig.record k, jsonb_array_elements(case when jsonb_typeof(k.data->'payments') = 'array' then k.data->'payments' else '[]'::jsonb end) x
                    where k.company_id = p_company and k.kind = 'booking' and k.id = p_new->>'bookingId'
                      and x->>'id' = n->>'id' and drillrig.json_num(x->'amount') = drillrig.json_num(n->'amount'))
                else drillrig.bill_paid(p_new) >= 0 end)));
$$;

-- May this manager mark this person on this day? People of their rigs, also a day before the person went to another rig.
-- A person who is not in the cloud yet was just added by this manager.
create or replace function drillrig.may_mark(p_company uuid, p_id text, p_data jsonb)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare v_who text := coalesce(p_data->>'workerId', ''); v_day text := left(coalesce(p_data->>'date', ''), 10); w drillrig.record;
begin
    if v_who = '' or p_id is distinct from 'att_' || v_who || '_' || v_day then return false; end if;
    select * into w from drillrig.record r where r.company_id = p_company and r.kind = 'worker' and r.id = v_who;
    if not found then return true; end if;
    if w.rig_id is not null and drillrig.can_rig(p_company, w.rig_id) then return true; end if;
    return exists (select 1 from jsonb_array_elements(case when jsonb_typeof(w.data->'rigLog') = 'array' then w.data->'rigLog' else '[]'::jsonb end) m
                   where m->>'until' >= v_day and drillrig.as_uuid(m->>'rigId') is not null and drillrig.can_rig(p_company, drillrig.as_uuid(m->>'rigId')));
end;
$$;

-- Reminders go to owners and managers (0034 require_push): the phones of anybody else are taken off at once.
create or replace function drillrig.member_push_off()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
    if tg_op = 'DELETE' then
        delete from drillrig.push_sub s where s.company_id = old.company_id and s.user_id = old.user_id;
    elsif new.status is distinct from 'active' or new.role not in ('owner', 'manager') then
        delete from drillrig.push_sub s where s.company_id = new.company_id and s.user_id = new.user_id;
    end if;
    return null;
end;
$$;
drop trigger if exists member_push_off on drillrig.member;
create trigger member_push_off after update or delete on drillrig.member for each row execute function drillrig.member_push_off();
delete from drillrig.push_sub s where not exists (
    select 1 from drillrig.member m where m.company_id = s.company_id and m.user_id = s.user_id and m.status = 'active' and m.role in ('owner', 'manager'));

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
                if (v_deleted and v_role <> 'owner') or (v_role = 'office' and not drillrig.perm(p_company, 'bills')) then v_reason := 'role'; -- 0080: office staff with "bills" only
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
                elsif v_existing.id is null and v_role = 'manager' and not drillrig.may_mark(p_company, v_id, v_data) then
                    v_reason := 'rig'; -- 0080: a person of another rig or of the office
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
                elsif v_role <> 'owner' and drillrig.staff_minus(p_company, v_existing.data, v_data) then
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
                elsif v_role <> 'owner' and drillrig.staff_minus(p_company, v_existing.data, v_data) then
                    v_reason := 'role';
                end if;
                if v_reason is null and not v_deleted then
                    v_data := v_data || jsonb_build_object('rigId', v_rig::text);
                end if;
            end if;
            -- 0080: only the owner brings back what the owner deleted (bills and bookings had this rule already).
            if v_reason is null and v_role <> 'owner' and not v_deleted and v_existing.id is not null and v_existing.deleted then
                v_reason := 'role';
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
    -- 0080: office staff take a number only with "bills".
    if drillrig.my_role(p_company) = 'office' and not drillrig.perm(p_company, 'bills') then
        raise exception 'not allowed' using errcode = '42501';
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

create or replace function public.drillrig_id_open(p_company uuid, p_worker text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_code bytea;
begin
    if not drillrig.can_open_id(p_company) or not drillrig.can_edit_worker(p_company, p_worker) then raise exception 'not allowed' using errcode = '42501'; end if;
    select v.code into v_code from drillrig.id_vault v where v.company_id = p_company and v.worker_id = p_worker;
    if v_code is null then return jsonb_build_object('ok', false, 'error', 'No Aadhaar number is kept for this person.'); end if;
    perform drillrig.id_note_open(p_company, p_worker);
    return jsonb_build_object('ok', true, 'number', drillrig.id_unlock(v_code));
exception when sqlstate 'P0429' then
    return jsonb_build_object('ok', false, 'error', 'Many numbers were opened in the last hour. Try again later.');
end;
$$;

create or replace function public.drillrig_id_info(p_company uuid, p_worker text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_owner boolean := coalesce(drillrig.my_role(p_company) = 'owner', false);
begin
    if not drillrig.can_open_id(p_company) or not drillrig.can_edit_worker(p_company, p_worker) then return jsonb_build_object('ok', true, 'can', false); end if;
    return jsonb_build_object('ok', true, 'can', true, 'owner', v_owner,
        'last4', (select v.last4 from drillrig.id_vault v where v.company_id = p_company and v.worker_id = p_worker),
        'person', case when v_owner then (select jsonb_build_object('id', p.user_id, 'name', drillrig.member_name(p_company, p.user_id)) from drillrig.id_person p where p.company_id = p_company) end,
        'people', case when v_owner then coalesce((select jsonb_agg(jsonb_build_object('id', m.user_id, 'name', drillrig.member_name(p_company, m.user_id), 'role', m.role) order by m.created_at)
                    from drillrig.member m where m.company_id = p_company and m.status = 'active' and m.role in ('manager', 'office')), '[]'::jsonb) end,
        'log', case when v_owner then coalesce((select jsonb_agg(x.j) from (select jsonb_build_object('by', drillrig.member_name(p_company, l.user_id), 'mine', l.user_id = auth.uid(), 'at', l.at) j
                    from drillrig.id_open_log l where l.company_id = p_company and l.worker_id = p_worker order by l.at desc limit 10) x), '[]'::jsonb) end);
end;
$$;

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
        where r.kind = 'vehicle' and not r.deleted and r.data->>'unit' is distinct from 'true'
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

create or replace function public.drillrig_admin_profile(p_company uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
    v_brand jsonb;
    v_rates jsonb;
    v_logo text;
begin
    perform drillrig.require_admin();
    perform drillrig.admin_note('view_profile', p_company, null);

    select r.data into v_brand from drillrig.record r
     where r.company_id = p_company and r.kind = 'setting' and r.id = 'brand' and not r.deleted;
    select r.data into v_rates from drillrig.record r
     where r.company_id = p_company and r.kind = 'setting' and r.id = 'rateProfiles' and not r.deleted;

    v_logo := coalesce(v_brand->>'logoDataUrl', '');

    return jsonb_build_object(
        'owner', (select jsonb_build_object('email', u.email, 'name', u.raw_user_meta_data->>'full_name',
                                            'signed_up', u.created_at, 'last_sign_in', u.last_sign_in_at)
                    from drillrig.company c join auth.users u on u.id = c.created_by where c.id = p_company),
        -- the logo is sent only when small (it is a picture stored inside the settings)
        'brand', case when v_brand is null then null else
                    (v_brand - 'logoDataUrl') || jsonb_build_object(
                        'hasLogo', length(v_logo) > 0,
                        'logoDataUrl', case when length(v_logo) between 1 and 300000 then v_logo else null end) end,
        'rateCards', coalesce((
            select jsonb_agg(jsonb_build_object(
                'name', p->>'name',
                'isDefault', coalesce(p->>'isDefault' = 'true', false),
                'base', p#>'{rates,baseDrillingRate}',
                'pvc7', p#>'{rates,pvc7Rate}',
                'pvc10', p#>'{rates,pvc10Rate}',
                'bata', p#>'{rates,boreBataRate}',
                'flush', p#>'{rates,oldBoreRate}',
                'grace', p#>'{rates,slabBufferFt}',
                'gst', p#>'{rates,gstPercentage}',
                'slabs', jsonb_array_length(coalesce(p#>'{rates,slabRates}', '[]'::jsonb)),
                'maxDepth', (select max(least(drillrig.num(s->'end'), 99999999)::int) from jsonb_array_elements(coalesce(p#>'{rates,slabRates}', '[]'::jsonb)) s)))
              from jsonb_array_elements(case when jsonb_typeof(v_rates) = 'array' then v_rates else '[]'::jsonb end) p), '[]'::jsonb)
    );
end;
$$;

create or replace function public.drillrig_admin_report(p_company uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
    v jsonb;
    v_today date := (now() at time zone 'Asia/Kolkata')::date;
    v_m0 date := date_trunc('month', (now() at time zone 'Asia/Kolkata'))::date;
begin
    perform drillrig.require_admin();
    if not exists (select 1 from drillrig.company c where c.id = p_company) then
        raise exception 'business not found' using errcode = 'P0002';
    end if;
    perform drillrig.admin_note('view_report', p_company, null);

    with b as (
        select r.id, r.rig_id, r.data, drillrig.bill_day(r.data) as day, drillrig.bill_is_invoice(r.data) as inv,
               drillrig.bill_total(r.data) as total, drillrig.bill_paid(r.data) as paid, drillrig.bill_due(r.data) as due,
               drillrig.bill_new_feet(r.data) as depth
        from drillrig.record r
        where r.company_id = p_company and r.kind = 'bill' and not r.deleted
    ), inv as (select * from b where inv),
    -- Money in by the day it was received (payments[].date), like the app's report.
    pay as (
        select coalesce(drillrig.as_day(p->>'date'), inv.day) as day,
               round(drillrig.json_num(p->'amount')) as amount
        from inv cross join lateral jsonb_array_elements(case when jsonb_typeof(inv.data->'payments') = 'array' then inv.data->'payments' else '[]'::jsonb end) p
        union all
        select inv.day, inv.paid from inv where jsonb_typeof(inv.data->'payments') is distinct from 'array' and inv.paid > 0
    ),
    months as (
        select generate_series(v_m0 - interval '11 months', v_m0, interval '1 month')::date as m
    )
    select jsonb_build_object(
        'today', v_today,
        'all', (select jsonb_build_object('bills', count(*), 'feet', coalesce(sum(depth), 0), 'billed', coalesce(sum(total), 0),
                                          'received', coalesce(sum(paid), 0), 'due', coalesce(sum(due), 0),
                                          'unpaid_bills', count(*) filter (where due > 0)) from inv),
        'quotes', (select count(*) from b where not inv),
        'this_month', (select jsonb_build_object('bills', count(*), 'feet', coalesce(sum(depth), 0), 'billed', coalesce(sum(total), 0),
                                                 'received', (select coalesce(sum(amount), 0) from pay where pay.day >= v_m0))
                       from inv where day >= v_m0),
        'last_month', (select jsonb_build_object('bills', count(*), 'feet', coalesce(sum(depth), 0), 'billed', coalesce(sum(total), 0),
                                                 'received', (select coalesce(sum(amount), 0) from pay
                                                              where pay.day >= (v_m0 - interval '1 month')::date and pay.day < v_m0))
                       from inv where day >= (v_m0 - interval '1 month')::date and day < v_m0),
        'months', (select coalesce(jsonb_agg(jsonb_build_object(
                        'month', to_char(months.m, 'YYYY-MM'),
                        'bills', (select count(*) from inv where date_trunc('month', inv.day) = months.m),
                        'feet', (select coalesce(sum(depth), 0) from inv where date_trunc('month', inv.day) = months.m),
                        'billed', (select coalesce(sum(total), 0) from inv where date_trunc('month', inv.day) = months.m),
                        'received', (select coalesce(sum(amount), 0) from pay where date_trunc('month', pay.day) = months.m)
                    ) order by months.m), '[]'::jsonb) from months),
        'top_dues', (select coalesce(jsonb_agg(x order by x.due desc), '[]'::jsonb) from (
                        select coalesce(nullif(trim(data->>'custName'), ''), 'Direct bill') as customer, data->>'custPhone' as phone,
                               sum(due) as due, count(*) as bills, min(day) as oldest
                        from inv where due > 0
                        group by 1, 2 order by sum(due) desc limit 10) x),
        'rigs', (select coalesce(jsonb_agg(jsonb_build_object('rig', coalesce(g.name, 'No rig'), 'bills', s.bills, 'billed', s.billed, 'due', s.due)
                                           order by s.billed desc), '[]'::jsonb)
                 from (select rig_id, count(*) as bills, sum(total) as billed, sum(due) as due from inv group by rig_id) s
                 left join drillrig.rig g on g.id = s.rig_id)
    ) into v;
    return v;
end;
$$;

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
                          and coalesce(p->>'agentCommission', 'false') <> 'true' -- 0080: kept by the agent, never came to us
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

create or replace function drillrig.today_message_tick()
returns integer language plpgsql security definer set search_path = '' as $$
declare c record; v jsonb; n integer := 0;
begin
    insert into drillrig.today_sent (day) values ((now() at time zone 'Asia/Kolkata')::date) on conflict do nothing;
    if not found then return 0; end if;
    delete from drillrig.today_sent where day < current_date - 30;
    for c in select distinct s.company_id from drillrig.push_sub s where 'today' = any(s.kinds) and s.fails < 10 loop
        begin v := drillrig.company_today(c.company_id); exception when others then continue; end; -- 0080: one bad record never stops the others
        if (v->>'bores')::numeric = 0 and (v->>'got')::numeric = 0 and (v->>'spent')::numeric = 0 then continue; end if;
        insert into drillrig.alert_queue (company_id, kind, only_to, data)
        select distinct s.company_id, 'today', s.user_id, v from drillrig.push_sub s
        join drillrig.member m on m.company_id = s.company_id and m.user_id = s.user_id and m.role = 'owner' and m.status = 'active'
        where s.company_id = c.company_id and 'today' = any(s.kinds) and s.fails < 10;
        if found then n := n + 1; end if;
    end loop;
    if n > 0 then perform drillrig.alert_ping(); end if;
    return n;
end;
$$;

do $$
declare f regprocedure;
begin
    for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'drillrig' and p.proname in ('as_day', 'bill_day', 'staff_minus', 'may_mark', 'member_push_off', 'company_today', 'today_message_tick') loop
        execute format('revoke all on function %s from public, anon, authenticated', f);
    end loop;
end;
$$;

commit;
