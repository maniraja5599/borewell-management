-- DrillRig 0079: the owner sees the Google picture of each person of the team next to their cash on Home
-- (owner, 28 Dec 2026). Only a new "photo" in drillrig_team; nothing is stored, no table changes. Safe to run again.
-- The rest of the function is as in 0053.

begin;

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
