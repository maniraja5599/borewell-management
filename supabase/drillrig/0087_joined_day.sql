-- DrillRig 0087: the day a person joined (owner, 29 Dec 2026): small, under the company name in the Menu and next to each
-- person in Team. Only a new "joined" (a day, India time) in drillrig_my_company (its list of companies) and drillrig_team;
-- nothing is stored, no table changes. The rest is as in 0011 and 0079. Safe to run again.

begin;

create or replace function public.drillrig_my_company(p_name text default null, p_prefix text default null, p_company uuid default null)
returns table (company_id uuid, company_name text, role text, access_rev bigint, rigs jsonb, companies jsonb, invites jsonb)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
    v_uid uuid := auth.uid();
    v_email text;
    v_company uuid;
    v_prefix text;
begin
    if v_uid is null then
        raise exception 'not signed in' using errcode = '28000';
    end if;
    select lower(u.email) into v_email from auth.users u where u.id = v_uid and u.email_confirmed_at is not null;

    -- Invites are never joined automatically any more: the person accepts or rejects them
    -- first (drillrig_my_invites / drillrig_accept_invite / drillrig_join_with_code / drillrig_decline_invite).

    if p_company is not null then
        select m.company_id into v_company from drillrig.member m
        where m.user_id = v_uid and m.company_id = p_company and m.status = 'active';
    end if;
    if v_company is null then
        select m.company_id into v_company from drillrig.member m
        where m.user_id = v_uid and m.status = 'active'
        order by m.created_at limit 1;
    end if;

    if v_company is null then
        insert into drillrig.company (name, created_by)
        values (coalesce(nullif(trim(p_name), ''), 'My Borewell Company'), v_uid)
        returning id into v_company;
        insert into drillrig.member (company_id, user_id, role, email, display_name)
        values (v_company, v_uid, 'owner', v_email,
                (select coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name') from auth.users u where u.id = v_uid));
    end if;

    -- The company name follows the owner's Settings (it was only set once, at first sign-in,
    -- often to the app's placeholder). Staff see this name on invites.
    if nullif(trim(p_name), '') is not null
       and trim(p_name) not in ('Your Borewell Company', 'My Borewell Company')
       and length(trim(p_name)) <= 200
       and drillrig.my_role(v_company) = 'owner' then
        update drillrig.company c set name = trim(p_name)
        where c.id = v_company and c.name is distinct from trim(p_name);
    end if;

    -- Every company has at least one rig.
    if not exists (select 1 from drillrig.rig r where r.company_id = v_company) then
        v_prefix := coalesce(nullif(left(regexp_replace(upper(coalesce(p_prefix, '')), '[^A-Z0-9]', '', 'g'), 6), ''), 'AB');
        insert into drillrig.rig (company_id, name, bill_prefix, created_by) values (v_company, 'Rig 1', v_prefix, v_uid);
    end if;

    return query
    select c.id, c.name, m.role, m.access_rev,
           drillrig.my_rigs(c.id),
           (select coalesce(jsonb_agg(jsonb_build_object('company_id', c2.id, 'name', c2.name, 'role', m2.role,
                            'joined', to_char(m2.created_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD')) order by m2.created_at), '[]'::jsonb)
              from drillrig.member m2 join drillrig.company c2 on c2.id = m2.company_id
             where m2.user_id = v_uid and m2.status = 'active'),
           (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'company_id', i.company_id, 'company_name', c3.name, 'role', i.role) order by i.created_at), '[]'::jsonb)
              from drillrig.invite i join drillrig.company c3 on c3.id = i.company_id
             where i.email = v_email and i.accepted_at is null and i.revoked_at is null
               and not exists (select 1 from drillrig.member m3 where m3.company_id = i.company_id and m3.user_id = v_uid and m3.status = 'active'))
    from drillrig.company c
    join drillrig.member m on m.company_id = c.id and m.user_id = v_uid
    where c.id = v_company;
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
                        'joined', to_char(m.created_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD'), -- 0087
                        'status', m.status, 'is_me', m.user_id = auth.uid(), 'is_creator', m.user_id = v_creator,
                        'phone', (select p.phone from drillrig.profile p where p.user_id = m.user_id),
                        -- 0079: Google picture, for the owner only, and only an address of Google (a person can write any link into their own account).
                        'photo', case when drillrig.my_role(p_company) = 'owner' then (
                            select u.pic from (select coalesce(x.raw_user_meta_data ->> 'avatar_url', x.raw_user_meta_data ->> 'picture') pic from auth.users x where x.id = m.user_id) u
                            where u.pic ~ '^https://lh[0-9]\.googleusercontent\.com/' and length(u.pic) < 500) end,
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

commit;
