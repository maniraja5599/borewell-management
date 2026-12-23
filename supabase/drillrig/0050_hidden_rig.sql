-- 0050 A hidden rig (owner, 23 Dec 2026: "10 or more rigs must work right everywhere").
-- 1. The business's FIRST rig stays the first one when it is hidden. "is_default" = this rig uses the bill
--    letters and numbers of Company profile, and old bills without a rig are its bills. Till now it moved to
--    the next rig: that rig then took the first rig's letters, its numbers and its old bills.
-- 2. The letters of a hidden rig are not given to another rig (two bills with one number; "Show again" failed).
-- Records sent without a rig still go to the first rig that is not hidden (default_rig, not changed).
-- No saved bill changes. Safe to run again.
begin;

create or replace function drillrig.first_rig(p_company uuid)
returns uuid language sql stable security definer set search_path = '' as $$
    select r.id from drillrig.rig r where r.company_id = p_company order by r.created_at, r.id limit 1;
$$;
revoke all on function drillrig.first_rig(uuid) from public, anon, authenticated;

create or replace function drillrig.my_rigs(p_company uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
    select coalesce(jsonb_agg(drillrig.rig_json(r) || jsonb_build_object('is_default', r.id = drillrig.first_rig(p_company))
                              order by r.created_at, r.id), '[]'::jsonb)
    from drillrig.rig r
    where r.company_id = p_company and drillrig.can_rig(p_company, r.id);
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
    -- A hidden rig keeps its letters: its bills are still in the bill book, and it can be shown again.
    if exists (select 1 from drillrig.rig r where r.company_id = p_company and r.bill_prefix = v_prefix
               and r.id is distinct from p_rig) then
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

commit;
