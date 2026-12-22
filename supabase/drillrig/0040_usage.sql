-- 0040 (22 Dec 2026): how long people use the app, and who came. Safe to run again. Needs 0024 (device).
--  drillrig.usage_day   one row per person per India day: minutes on the screen and times opened (no page names, nothing else)
-- The app sends it every few minutes. Rows older than 100 days are cleared on the way.
-- Super admin: everyone with their last use, days, minutes and bills (Usage page), and one person's last 14 days.
begin;

create table if not exists drillrig.usage_day (
    user_id  uuid not null references auth.users(id) on delete cascade,
    day      date not null,
    minutes  integer not null default 0 check (minutes between 0 and 1440),
    opens    integer not null default 0 check (opens between 0 and 1000),
    last_at  timestamptz not null default now(),
    primary key (user_id, day)
);
create index if not exists usage_day_day_idx on drillrig.usage_day(day);
alter table drillrig.usage_day enable row level security; -- no policies: only through the functions below
revoke all on drillrig.usage_day from public, anon, authenticated;

/** Adds minutes and opens to one of the last 7 India days (a phone that was offline sends the older day later). */
create or replace function public.drillrig_used(p_day date, p_minutes integer, p_opens integer default 0)
returns void language plpgsql security definer set search_path = '' as $$
declare
    v_uid uuid := auth.uid();
    v_today date := (now() at time zone 'Asia/Kolkata')::date;
    v_min integer := least(greatest(coalesce(p_minutes, 0), 0), 1440);
    v_open integer := least(greatest(coalesce(p_opens, 0), 0), 100);
begin
    if v_uid is null or p_day is null or p_day > v_today or p_day < v_today - 7 or v_min + v_open = 0 then return; end if;
    insert into drillrig.usage_day as d (user_id, day, minutes, opens, last_at)
    values (v_uid, p_day, v_min, v_open, case when p_day = v_today then now() else (p_day + time '12:00') at time zone 'Asia/Kolkata' end)
    on conflict (user_id, day) do update set
        minutes = least(1440, d.minutes + excluded.minutes), opens = least(1000, d.opens + excluded.opens),
        last_at = greatest(d.last_at, excluded.last_at);
    delete from drillrig.usage_day d where d.day < v_today - 100;
end;
$$;

-- People counted on the Usage page: everyone in a business, without the super admin and the super admin's own test business.
create or replace function drillrig.usage_people()
returns table (user_id uuid) language sql stable security definer set search_path = '' as $$
    select distinct m.user_id from drillrig.member m
    where m.status = 'active'
      and not exists (select 1 from drillrig.member o join drillrig.admin a on a.user_id = o.user_id
                      where o.company_id = m.company_id and o.role = 'owner' and o.status = 'active');
$$;

/** Every sign that a person used the app on an India day. */
create or replace function drillrig.usage_signs(p_from date)
returns table (user_id uuid, day date) language sql stable security definer set search_path = '' as $$
    select d.user_id, d.day from drillrig.usage_day d where d.day >= p_from
    union select a.actor, (a.at at time zone 'Asia/Kolkata')::date from drillrig.activity a
        where a.actor is not null and a.at >= p_from::timestamp at time zone 'Asia/Kolkata'
    union select v.user_id, (v.last_seen at time zone 'Asia/Kolkata')::date from drillrig.device v where v.last_seen >= p_from::timestamp at time zone 'Asia/Kolkata'
    union select v.user_id, (v.first_seen at time zone 'Asia/Kolkata')::date from drillrig.device v where v.first_seen >= p_from::timestamp at time zone 'Asia/Kolkata'
    union select u.id, (u.last_sign_in_at at time zone 'Asia/Kolkata')::date from auth.users u where u.last_sign_in_at >= p_from::timestamp at time zone 'Asia/Kolkata'
    union select u.id, (u.created_at at time zone 'Asia/Kolkata')::date from auth.users u where u.created_at >= p_from::timestamp at time zone 'Asia/Kolkata';
$$;

create or replace function public.drillrig_admin_usage()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_today date := (now() at time zone 'Asia/Kolkata')::date;
begin
    perform drillrig.require_admin();
    return (
        with p as materialized (select x.user_id from drillrig.usage_people() x),
        signs as materialized (select s.user_id, s.day from drillrig.usage_signs(v_today - 29) s join p on p.user_id = s.user_id),
        used as materialized (
            select d.user_id, sum(d.minutes) filter (where d.day = v_today) as m1, sum(d.minutes) filter (where d.day > v_today - 7) as m7,
                   sum(d.minutes) filter (where d.day > v_today - 30) as m30, sum(d.opens) filter (where d.day = v_today) as o1, max(d.last_at) as last_at
            from drillrig.usage_day d join p on p.user_id = d.user_id group by d.user_id),
        came as materialized (
            select s.user_id, count(*) filter (where s.day > v_today - 7) as d7, count(*) as d30, bool_or(s.day = v_today) as today from signs s group by s.user_id),
        acts as materialized (select a.actor as user_id, max(a.at) as last_at from drillrig.activity a join p on p.user_id = a.actor group by a.actor),
        -- a bill counts for the person who made it, on the day it reached the cloud
        made as materialized (
            select r.created_by as user_id, (select min(a.at) from drillrig.activity a where a.company_id = r.company_id and a.kind = 'bill' and a.record_id = r.id and a.action = 'create') as at
            from drillrig.record r join p on p.user_id = r.created_by where r.kind = 'bill' and not r.deleted),
        bills as materialized (
            select b.user_id, count(*) as total, count(*) filter (where (b.at at time zone 'Asia/Kolkata')::date = v_today) as b1,
                   count(*) filter (where (b.at at time zone 'Asia/Kolkata')::date > v_today - 7) as b7, count(*) filter (where (b.at at time zone 'Asia/Kolkata')::date > v_today - 30) as b30
            from made b group by b.user_id)
        select jsonb_build_object(
            'today', v_today,
            'since', (select min(d.day) from drillrig.usage_day d),
            'daily', (select jsonb_agg(jsonb_build_object('d', g.d,
                        'came', (select count(*) from signs s where s.day = g.d),
                        'new', (select count(*) from p join auth.users u on u.id = p.user_id where (u.created_at at time zone 'Asia/Kolkata')::date = g.d)) order by g.d)
                      from (select (v_today - x)::date as d from generate_series(0, 13) x) g),
            'people', coalesce((select jsonb_agg(jsonb_build_object(
                    'user_id', u.id, 'name', u.raw_user_meta_data->>'full_name', 'email', u.email,
                    'phone', (select f.phone from drillrig.profile f where f.user_id = u.id),
                    'company_id', c.id, 'business', c.name, 'role', c.role, 'created_at', u.created_at,
                    'last_at', greatest(u.created_at, u.last_sign_in_at, used.last_at, acts.last_at, dev.last_seen),
                    'today', coalesce(came.today, false), 'days7', coalesce(came.d7, 0), 'days30', coalesce(came.d30, 0),
                    'min1', coalesce(used.m1, 0), 'min7', coalesce(used.m7, 0), 'min30', coalesce(used.m30, 0), 'opens1', coalesce(used.o1, 0),
                    'bills1', coalesce(bills.b1, 0), 'bills7', coalesce(bills.b7, 0), 'bills30', coalesce(bills.b30, 0), 'bills', coalesce(bills.total, 0),
                    'opened_as', dev.opened_as, 'os', dev.os, 'version', dev.app_version))
                from p join auth.users u on u.id = p.user_id
                left join used on used.user_id = u.id
                left join came on came.user_id = u.id
                left join acts on acts.user_id = u.id
                left join bills on bills.user_id = u.id
                left join lateral (select v.last_seen, v.opened_as, v.os, v.app_version from drillrig.device v where v.user_id = u.id order by v.last_seen desc limit 1) dev on true
                left join lateral (select co.id, co.name, m.role from drillrig.member m join drillrig.company co on co.id = m.company_id
                                   where m.user_id = u.id and m.status = 'active' order by (m.role = 'owner') desc, m.created_at limit 1) c on true), '[]'::jsonb)));
end;
$$;

/** One person's last 14 days: came or not, minutes, times opened, bills made. */
create or replace function public.drillrig_admin_usage_person(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_today date := (now() at time zone 'Asia/Kolkata')::date;
begin
    perform drillrig.require_admin();
    return (select jsonb_agg(jsonb_build_object('d', g.d,
                'came', exists (select 1 from drillrig.usage_signs(v_today - 13) s where s.user_id = p_user and s.day = g.d),
                'minutes', coalesce((select d.minutes from drillrig.usage_day d where d.user_id = p_user and d.day = g.d), 0),
                'opens', coalesce((select d.opens from drillrig.usage_day d where d.user_id = p_user and d.day = g.d), 0),
                'bills', (select count(*) from drillrig.activity a where a.actor = p_user and a.kind = 'bill' and a.action = 'create' and (a.at at time zone 'Asia/Kolkata')::date = g.d)) order by g.d)
            from (select (v_today - x)::date as d from generate_series(0, 13) x) g);
end;
$$;

revoke all on function public.drillrig_used(date, integer, integer) from public, anon;
revoke all on function drillrig.usage_people() from public, anon, authenticated;
revoke all on function drillrig.usage_signs(date) from public, anon, authenticated;
revoke all on function public.drillrig_admin_usage() from public, anon;
revoke all on function public.drillrig_admin_usage_person(uuid) from public, anon;
grant execute on function public.drillrig_used(date, integer, integer) to authenticated;
grant execute on function public.drillrig_admin_usage() to authenticated;
grant execute on function public.drillrig_admin_usage_person(uuid) to authenticated;

commit;
