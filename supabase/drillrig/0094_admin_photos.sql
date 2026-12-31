-- DrillRig 0094: the Google photo of each person in the super admin lists (owner, 31 Dec 2026).
--  drillrig_admin_photos()   { id of a person or a business: the end of the photo's address }
-- Only the address is read, from what Google gave at sign-in; the picture itself stays on Google's server and is never copied here.
-- The front ("https://lh3.googleusercontent.com/") is the same for all, so it is not sent: about 25 KB for 300 people.
-- Only for a super admin. A new function only; no table changes. Safe to run again.
begin;

create or replace function public.drillrig_admin_photos()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
    perform drillrig.require_admin();
    return (
        with p as (
            select u.id, substr(x.url, 35) as tail
            from auth.users u
            cross join lateral (select coalesce(u.raw_user_meta_data->>'avatar_url', u.raw_user_meta_data->>'picture') as url) x
            where x.url ~ '^https://lh3\.googleusercontent\.com/[A-Za-z0-9_./=-]+$' and length(x.url) <= 334
              and exists (select 1 from drillrig.member m where m.user_id = u.id)
        ), o as ( -- the photo of a business = its owner's
            select distinct on (m.company_id) m.company_id as id, p.tail
            from drillrig.member m join p on p.id = m.user_id
            where m.role = 'owner'
            order by m.company_id, m.created_at
        )
        select coalesce(jsonb_object_agg(a.id, a.tail), '{}'::jsonb) from (select id, tail from p union all select id, tail from o) a
    );
end;
$$;

revoke all on function public.drillrig_admin_photos() from public, anon;
grant execute on function public.drillrig_admin_photos() to authenticated;

commit;
