-- DrillRig cloud sync — 0024: how each user opens the app (Play app / installed / browser) + reach-out data.
-- Run after 0023. Safe to run again.
--
-- The app reports, at most once a day per phone and per way it is opened:
--   drillrig_seen(device, opened_as, os, version)
--     device    = a random id kept on that phone (no phone number, no IMEI)
--     opened_as = 'play' (Play Store app), 'installed' (added to home screen) or 'browser'
--     os        = android / ios / windows / mac / linux / other
-- Super admin users list (drillrig_admin_users) then also returns:
--   devices        every phone/computer and how it was opened, last seen first
--   signin_agent   the browser line of the latest sign-in (tells phone or computer for users who have
--                  not opened the app since this update)
--   per business   bills, customers, last change  (to find "no bills yet" / inactive owners)
begin;

create table if not exists drillrig.device (
    user_id     uuid not null references auth.users(id) on delete cascade,
    device_id   text not null check (char_length(device_id) between 8 and 64),
    opened_as   text not null check (opened_as in ('play', 'installed', 'browser')),
    os          text not null check (os in ('android', 'ios', 'windows', 'mac', 'linux', 'other')),
    app_version text check (app_version is null or char_length(app_version) <= 20),
    first_seen  timestamptz not null default now(),
    last_seen   timestamptz not null default now(),
    primary key (user_id, device_id, opened_as)
);
alter table drillrig.device enable row level security; -- no policies: only through the functions below
revoke all on drillrig.device from public, anon, authenticated;

create or replace function public.drillrig_seen(p_device text, p_opened_as text, p_os text, p_version text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
    v_uid uuid := auth.uid();
    v_dev text := left(trim(coalesce(p_device, '')), 64);
    v_as text := case when p_opened_as in ('play', 'installed', 'browser') then p_opened_as else 'browser' end;
    v_os text := case when p_os in ('android', 'ios', 'windows', 'mac', 'linux') then p_os else 'other' end;
begin
    if v_uid is null or char_length(v_dev) < 8 then return; end if;
    -- at most 20 rows per user (a new row past that is ignored)
    if not exists (select 1 from drillrig.device d where d.user_id = v_uid and d.device_id = v_dev and d.opened_as = v_as)
       and (select count(*) from drillrig.device d where d.user_id = v_uid) >= 20 then
        return;
    end if;
    insert into drillrig.device (user_id, device_id, opened_as, os, app_version)
    values (v_uid, v_dev, v_as, v_os, left(p_version, 20))
    on conflict (user_id, device_id, opened_as)
    do update set os = excluded.os, app_version = excluded.app_version, last_seen = now();
end;
$$;
revoke all on function public.drillrig_seen(text, text, text, text) from public, anon;
grant execute on function public.drillrig_seen(text, text, text, text) to authenticated;

-- Admin console users list: + devices, sign-in browser line, bills/customers/last change per business.
create or replace function public.drillrig_admin_users(p_search text default null, p_limit integer default 50)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare q text := nullif(lower(trim(coalesce(p_search, ''))), '');
begin
    perform drillrig.require_admin();
    return coalesce((select jsonb_agg(x order by x->>'last_sign_in' desc nulls last) from (
        select jsonb_build_object(
            'user_id', u.id, 'email', u.email, 'name', u.raw_user_meta_data->>'full_name',
            'phone', (select p.phone from drillrig.profile p where p.user_id = u.id),
            'created_at', u.created_at, 'last_sign_in', u.last_sign_in_at,
            'devices', (select jsonb_agg(jsonb_build_object('opened_as', d.opened_as, 'os', d.os, 'version', d.app_version,
                                                            'first_seen', d.first_seen, 'last_seen', d.last_seen) order by d.last_seen desc)
                          from drillrig.device d where d.user_id = u.id),
            'signin_agent', (select s.user_agent from auth.sessions s where s.user_id = u.id
                              order by coalesce(s.refreshed_at, s.updated_at, s.created_at) desc nulls last limit 1),
            'businesses', (select jsonb_agg(jsonb_build_object('company_id', c.id, 'name', c.name, 'role', m.role, 'status', m.status,
                                                               'paused', c.suspended_at is not null,
                                                               'bills', (select count(*) from drillrig.record r where r.company_id = c.id and r.kind = 'bill' and not r.deleted),
                                                               'customers', (select count(*) from drillrig.record r where r.company_id = c.id and r.kind = 'customer' and not r.deleted),
                                                               'last_change', (select max(r.updated_at) from drillrig.record r where r.company_id = c.id))
                                         order by m.created_at)
                             from drillrig.member m join drillrig.company c on c.id = m.company_id where m.user_id = u.id)) as x
        from auth.users u
        where exists (select 1 from drillrig.member m where m.user_id = u.id)
          and (q is null or lower(u.email) like '%' || q || '%' or lower(coalesce(u.raw_user_meta_data->>'full_name', '')) like '%' || q || '%'
               or exists (select 1 from drillrig.profile p where p.user_id = u.id and p.phone like '%' || regexp_replace(q, '[^0-9]', '', 'g') || '%' and regexp_replace(q, '[^0-9]', '', 'g') <> ''))
        order by u.last_sign_in_at desc nulls last
        limit least(greatest(coalesce(p_limit, 50), 1), 200)) s), '[]'::jsonb);
end;
$$;

commit;
