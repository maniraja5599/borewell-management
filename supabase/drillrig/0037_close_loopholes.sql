-- 0037 (22 Dec 2026): closes the loopholes found in the 22 Dec security check. Safe to run again.
--  1. drillrig_team      office staff no longer see the link code of owner / office invitations (they could join as owner with a 2nd login)
--  2. drillrig_push      staff cannot remove or change a saved payment unless the owner allows it (brand.staffPaymentEdit, as in the app),
--                        cannot empty a bill or a customer, cannot bring back a deleted bill;
--                        a rig whose plan ended cannot turn an old bill into a new one (new bill number)
--  3. drillrig_save_rig  the free days of a new rig are given only while the business has no archived rig (archive + add was free for ever)
--  4. drillrig_phone_lookup  the name is shown only for people of your own business or people you invited
--  5. drillrig_claim_number  a huge number can no longer block a rig's bill numbers
--  6. drillrig_push_save     only real phone push services; at most 10 phones per person
-- No table changes, no row is changed.
begin;

/** May staff change this saved payment now? Same rule as src/features/payments/paymentEditRules.js. */
create or replace function drillrig.staff_may_change_payment(p_company uuid, p_pay jsonb)
returns boolean language plpgsql stable security definer set search_path = '' as $function$
declare s jsonb; h numeric; v_at timestamptz; m text;
begin
    select r.data->'staffPaymentEdit' into s from drillrig.record r where r.company_id = p_company and r.kind = 'setting' and r.id = 'brand' and not r.deleted;
    if coalesce(s->>'on', 'false') <> 'true' then return false; end if;
    h := round(coalesce(drillrig.num(s->'hours'), 24));
    if h < 1 or h > 720 then h := 24; end if;
    begin v_at := (p_pay->>'createdAt')::timestamptz; exception when others then v_at := null; end;
    if v_at is null then
        m := substring(p_pay->>'id' from '^(?:pay|adv)_([0-9]{13})(?:_|$)');
        if m is not null then v_at := to_timestamp(m::numeric / 1000); end if;
    end if;
    return v_at is not null and now() <= v_at + make_interval(hours => h::integer + 1); -- 1 hour more: sent later than it was changed
end;
$function$;
revoke all on function drillrig.staff_may_change_payment(uuid, jsonb) from public, anon, authenticated;

/** A payment of the old bill is gone or has another amount in the new one, and staff may not do that. */
create or replace function drillrig.staff_payment_broken(p_company uuid, p_old jsonb, p_new jsonb)
returns boolean language sql stable security definer set search_path = '' as $function$
    select exists (
        select 1 from jsonb_array_elements(case when jsonb_typeof(p_old->'payments') = 'array' then p_old->'payments' else '[]'::jsonb end) o
        where o->>'id' is not null and coalesce(drillrig.num(o->'amount'), 0) <> 0
          -- as in the app: the bill's single advance follows the Advance box, the agent's commission follows the Agent row
          and not (coalesce(o->>'isAdvance', 'false') = 'true' and jsonb_array_length(p_old->'payments') = 1)
          and coalesce(o->>'agentCommission', 'false') <> 'true'
          and not exists (
              select 1 from jsonb_array_elements(case when jsonb_typeof(p_new->'payments') = 'array' then p_new->'payments' else '[]'::jsonb end) n
              where n->>'id' = o->>'id' and coalesce(drillrig.num(n->'amount'), 0) = coalesce(drillrig.num(o->'amount'), 0))
          and not drillrig.staff_may_change_payment(p_company, o));
$function$;
revoke all on function drillrig.staff_payment_broken(uuid, jsonb, jsonb) from public, anon, authenticated;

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
        'rigs', (select coalesce(jsonb_agg(drillrig.rig_json(r) || jsonb_build_object('is_default', r.id = drillrig.default_rig(p_company))
                                           order by r.created_at, r.id), '[]'::jsonb)
                 from drillrig.rig r where r.company_id = p_company),
        'members', (select coalesce(jsonb_agg(jsonb_build_object(
                        'user_id', m.user_id, 'email', m.email, 'name', m.display_name, 'role', m.role,
                        'perms', m.perms,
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

        if v_kind not in ('customer', 'bill', 'setting', 'stock', 'worker', 'tool', 'cash', 'attendance', 'agent', 'vehicle', 'asset') or v_id is null or length(v_id) not between 1 and 120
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

CREATE OR REPLACE FUNCTION public.drillrig_save_rig(p_company uuid, p_rig uuid, p_name text, p_prefix text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
    v_prefix text := upper(trim(coalesce(p_prefix, '')));
    v_rig drillrig.rig;
begin
    perform drillrig.require_owner(p_company);
    if v_prefix !~ '^[A-Z0-9]{1,6}$' then
        raise exception 'bill prefix must be 1-6 letters or numbers' using errcode = '22023';
    end if;
    if length(trim(coalesce(p_name, ''))) not between 1 and 60 then
        raise exception 'rig name must be 1-60 characters' using errcode = '22023';
    end if;
    if exists (select 1 from drillrig.rig r where r.company_id = p_company and r.bill_prefix = v_prefix
               and r.archived_at is null and r.id is distinct from p_rig) then
        raise exception 'another rig already uses prefix %', v_prefix using errcode = '23505';
    end if;

    if p_rig is null then
        if (select count(*) from drillrig.rig r where r.company_id = p_company) >= 50 then
            raise exception 'too many rigs' using errcode = '54000';
        end if;
        insert into drillrig.rig (company_id, name, bill_prefix, created_by)
        values (p_company, trim(p_name), v_prefix, auth.uid())
        returning * into v_rig;
        -- One free start per rig, not one more for every archived rig.
        if exists (select 1 from drillrig.rig r where r.company_id = p_company and r.archived_at is not null) then
            update drillrig.rig set trial_ends_at = greatest(now(), '2027-03-31 18:29:59+00'::timestamptz) where id = v_rig.id returning * into v_rig;
        end if;
    else
        update drillrig.rig set name = trim(p_name), bill_prefix = v_prefix
        where id = p_rig and company_id = p_company
        returning * into v_rig;
        if not found then raise exception 'rig not found' using errcode = '02000'; end if;
    end if;
    return drillrig.rig_json(v_rig);
end;
$function$;

CREATE OR REPLACE FUNCTION public.drillrig_phone_lookup(p_company uuid, p_phone text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
    v_phone text;
    v_uid uuid;
    v_name text;
    v_member drillrig.member;
begin
    perform drillrig.require_team(p_company);
    begin
        v_phone := drillrig.clean_phone(p_phone);
    exception when others then
        return jsonb_build_object('phone', null, 'found', false);
    end;
    if v_phone is null then return jsonb_build_object('phone', null, 'found', false); end if;

    select p.user_id into v_uid from drillrig.profile p where p.phone = v_phone order by p.updated_at desc limit 1;
    if v_uid is not null then
        select nullif(trim(coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name', '')), '')
          into v_name from auth.users u where u.id = v_uid;
        select * into v_member from drillrig.member m where m.company_id = p_company and m.user_id = v_uid and m.status = 'active';
    end if;

    return jsonb_build_object(
        'phone', v_phone,
        'found', v_uid is not null,
        'name', case when v_member.user_id is not null or v_uid = auth.uid() then coalesce(v_member.display_name, v_name) end,
        'member_role', v_member.role,
        'is_me', v_uid is not null and v_uid = auth.uid(),
        'invited', exists (select 1 from drillrig.invite i where i.company_id = p_company and i.phone = v_phone
                           and i.accepted_at is null and i.revoked_at is null and i.declined_at is null
                           and (i.expires_at is null or i.expires_at > now()))
    );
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
    if drillrig.my_role(p_company) is null then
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

CREATE OR REPLACE FUNCTION public.drillrig_push_save(p_company uuid, p_endpoint text, p_p256dh text, p_auth text, p_hour integer, p_kinds text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_kinds text[];
begin
    perform drillrig.require_push(p_company);
    if p_endpoint is null or length(p_endpoint) > 1000 or p_endpoint !~ '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)/' then return jsonb_build_object('ok', false, 'error', 'This phone did not give a push address.'); end if;
    select coalesce(array_agg(k), array[]::text[]) into v_kinds from unnest(coalesce(p_kinds, array[]::text[])) k
        where k in ('papers', 'service', 'emi', 'payments', 'stock', 'readings');
    insert into drillrig.push_sub as s (company_id, user_id, endpoint, p256dh, auth, send_hour, kinds)
    values (p_company, auth.uid(), p_endpoint, p_p256dh, p_auth, least(greatest(coalesce(p_hour, 8), 0), 23), v_kinds)
    on conflict (endpoint) do update set company_id = excluded.company_id, user_id = excluded.user_id,
        p256dh = excluded.p256dh, auth = excluded.auth, send_hour = excluded.send_hour, kinds = excluded.kinds,
        fails = 0, updated_at = now()
        where s.user_id = auth.uid() or s.auth = excluded.auth;
    if not found then
        return jsonb_build_object('ok', false, 'error', 'Reminders on this phone belong to another sign-in.');
    end if;
    delete from drillrig.push_sub d where d.user_id = auth.uid() and d.endpoint <> p_endpoint and d.id not in (
        select k.id from drillrig.push_sub k where k.user_id = auth.uid() and k.endpoint <> p_endpoint order by k.updated_at desc limit 9);
    return jsonb_build_object('ok', true);
end;
$function$;

commit;
