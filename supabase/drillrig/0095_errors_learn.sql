-- DrillRig 0095 (31 Dec 2026): "App errors" learns by itself. Safe to run again. Needs 0076, 0090.
--  app_error + steps, env, first_version   the last 5 pages and buttons before the error (names of the app only, nothing typed),
--                                          the state of the phone (memory, room, signal, opened how, number of bills)
--  drillrig.app_error_day                  how many times on which day, 60 days: the bars, "growing", "came again"
--  drillrig_app_error(p)                   as in 0049, and the three things above
--  drillrig_admin_errors()                 as in 0069, with days, steps, phones, "closed before"
--  drillrig_admin_error_health()           phones without a problem day by day, all phones to compare with, and what our server knows itself
--  drillrig_my_bill_count(company)         the owner's phone compares its number of bills with ours
--  drillrig_admin_users(search, limit, offset)   the list goes on after the first 200 people
begin;

alter table drillrig.app_error        add column if not exists steps jsonb, add column if not exists env jsonb, add column if not exists first_version text;
alter table drillrig.app_error_closed add column if not exists steps jsonb, add column if not exists env jsonb, add column if not exists first_version text, add column if not exists fixed_in text;

create table if not exists drillrig.app_error_day (
    sig      text not null check (length(sig) = 32),
    user_id  uuid not null references auth.users(id) on delete cascade,
    day      date not null,
    times    integer not null default 1 check (times between 1 and 100000),
    soft     boolean not null default false,   -- only a hint (little room on the phone): not counted as "a phone with a problem"
    primary key (sig, user_id, day)
);
create index if not exists app_error_day_day_idx on drillrig.app_error_day(day);
create index if not exists app_error_day_user_idx on drillrig.app_error_day(user_id);
alter table drillrig.app_error_day enable row level security; -- no policies: only through the functions below
revoke all on drillrig.app_error_day from public, anon, authenticated;

-- What is known already: every line counts on its first and its last day.
insert into drillrig.app_error_day (sig, user_id, day, times)
select q.sig, q.user_id, q.day, max(q.times) from (
    select a.sig, a.user_id, (a.last_at at time zone 'Asia/Kolkata')::date as day, greatest(1, a.times - 1) as times from drillrig.app_error a
    union all select a.sig, a.user_id, (a.first_at at time zone 'Asia/Kolkata')::date, 1 from drillrig.app_error a
    union all select c.sig, c.user_id, (c.last_at at time zone 'Asia/Kolkata')::date, greatest(1, c.times - 1) from drillrig.app_error_closed c
    union all select c.sig, c.user_id, (c.first_at at time zone 'Asia/Kolkata')::date, 1 from drillrig.app_error_closed c) q
where q.day > drillrig.india_day() - 60 group by q.sig, q.user_id, q.day
on conflict do nothing;

/** The last 5 steps as the app sends them, and nothing else: [{ p: page, b: button, s: seconds before, n: taps }]. */
create or replace function drillrig.error_steps(p jsonb)
returns jsonb language sql immutable set search_path = '' as $$
    select case when jsonb_typeof(p) = 'array' then (
        select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
            'p', case when x->>'p' ~ '^[a-z-]{1,20}$' then x->>'p' end,
            'b', case when x->>'b' ~ '^[A-Za-z][A-Za-z_-]*[0-9]{0,2}[A-Za-z_-]*$' and length(x->>'b') <= 40 then x->>'b' end,
            's', case when x->>'s' ~ '^\d{1,5}$' then (x->>'s')::integer end,
            'n', case when x->>'n' ~ '^\d{1,2}$' then (x->>'n')::integer end)) order by n)
        from jsonb_array_elements(p) with ordinality as t(x, n) where t.n <= 5 and jsonb_typeof(x) = 'object') end;
$$;
/** The phone: memory in GB, room left in MB (only when it is little), signal, opened how, number of bills. */
create or replace function drillrig.error_env(p jsonb)
returns jsonb language sql immutable set search_path = '' as $$
    select case when jsonb_typeof(p) = 'object' then jsonb_strip_nulls(jsonb_build_object(
        'mem', case when p->>'mem' ~ '^\d{1,2}(\.\d{1,2})?$' then (p->>'mem')::numeric end,
        'free', case when p->>'free' ~ '^\d{1,6}$' then (p->>'free')::integer end,
        'net', case when p->>'net' in ('slow-2g', '2g', '3g', '4g', '5g', 'off') then p->>'net' end,
        'as', case when p->>'as' in ('play', 'installed', 'browser') then p->>'as' end,
        'bills', case when p->>'bills' ~ '^\d{1,6}$' then (p->>'bills')::integer end)) end;
$$;

/** As in 0049: errors waiting on this phone, 10 at most in one call. */
create or replace function public.drillrig_app_error(p jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
    v_uid uuid := auth.uid();
    x jsonb; v_msg text; v_file text; v_sig text; v_times integer; v_ver text;
begin
    if v_uid is null or p is null or jsonb_typeof(p) <> 'array' then return; end if;
    delete from drillrig.app_error a where a.last_at < now() - interval '60 days'; -- first, so old ones never fill the 40
    delete from drillrig.app_error_day d where d.day < drillrig.india_day() - 60;
    for x in select e from jsonb_array_elements(p) with ordinality as t(e, n) where t.n <= 10 loop
        if jsonb_typeof(x) <> 'object' then continue; end if;
        v_msg := left(btrim(regexp_replace(regexp_replace(coalesce(x->>'message', ''), '\S+@\S+', '#', 'g'), '\d{4,}', '#', 'g')), 240);
        if v_msg = '' then continue; end if;
        -- the same error keeps one line over new versions: file names carry a code that changes with every build
        v_file := regexp_replace(split_part(coalesce(x->>'place', ''), ':', 1), '-[A-Za-z0-9_-]{8}\.js$', '.js');
        v_sig := md5(v_msg || '|' || v_file);
        v_ver := left(coalesce(x->>'version', ''), 20);
        v_times := case when (x->>'times') ~ '^\d{1,4}$' then greatest(1, (x->>'times')::integer) else 1 end;
        if not exists (select 1 from drillrig.app_error a where a.sig = v_sig and a.user_id = v_uid)
           and (select count(*) from drillrig.app_error a where a.user_id = v_uid) >= 40 then continue; end if;
        insert into drillrig.app_error_day as d (sig, user_id, day, times, soft)
        values (v_sig, v_uid, drillrig.india_day(), v_times, v_msg like 'Phone space%')
        on conflict (sig, user_id, day) do update set times = least(100000, d.times + excluded.times);
        insert into drillrig.app_error as a (sig, user_id, message, place, page, version, os, times, steps, env, first_version)
        values (v_sig, v_uid, v_msg, left(coalesce(x->>'place', ''), 120), left(coalesce(x->>'page', ''), 40), v_ver, left(coalesce(x->>'os', ''), 30), v_times,
                drillrig.error_steps(x->'steps'), drillrig.error_env(x->'env'), v_ver)
        on conflict (sig, user_id) do update set
            times = least(100000, a.times + excluded.times), last_at = now(),
            place = excluded.place, page = excluded.page, version = excluded.version, os = excluded.os,
            steps = coalesce(excluded.steps, a.steps), env = coalesce(excluded.env, a.env), first_version = coalesce(a.first_version, a.version);
    end loop;
end;
$$;

/** As in 0069, one line per error. New: days (14 bars, the last one is today), the days before that as one usual level,
 *  first_version, closed (when it was closed before, and in which version), and each person's steps and phone. */
create or replace function public.drillrig_admin_errors()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare t date := drillrig.india_day();
begin
    perform drillrig.require_admin();
    return coalesce((select jsonb_agg(g.x order by g.last_at desc) from (
        select max(a.last_at) as last_at, jsonb_build_object(
            'sig', a.sig, 'message', max(a.message),
            'place', (array_agg(a.place order by a.last_at desc))[1], 'page', (array_agg(a.page order by a.last_at desc))[1],
            'version', (array_agg(a.version order by a.last_at desc))[1],
            'first_version', (array_agg(coalesce(a.first_version, a.version) order by a.first_at))[1],
            'os', (select jsonb_agg(distinct o.os) from drillrig.app_error o where o.sig = a.sig and o.os <> ''),
            'people', count(*), 'times', sum(a.times), 'first_at', min(a.first_at), 'last_at', max(a.last_at),
            'old', bool_and(drillrig.error_old(a.sig, a.version)), 'fixed_in', (select f.version from drillrig.app_error_fixed f where f.sig = a.sig),
            'days', (select jsonb_agg(coalesce(q.n, 0) order by d.day) from generate_series((t - 13)::timestamp, t::timestamp, interval '1 day') d(day)
                     left join (select e.day, sum(e.times) as n from drillrig.app_error_day e where e.sig = a.sig group by e.day) q on q.day = d.day::date),
            'before', (select coalesce(sum(e.times), 0) from drillrig.app_error_day e where e.sig = a.sig and e.day between t - 59 and t - 14),
            'closed', (select jsonb_build_object('at', max(c.closed_at), 'in', (array_agg(c.fixed_in order by c.closed_at desc))[1]) from drillrig.app_error_closed c where c.sig = a.sig having count(*) > 0),
            'who', (select jsonb_agg(w.y) from (
                select jsonb_build_object('name', coalesce(co.name, u.raw_user_meta_data->>'full_name', 'No business yet'), 'company_id', co.id, 'times', e.times, 'last_at', e.last_at, 'os', e.os, 'version', e.version, 'steps', e.steps, 'env', e.env) as y
                from drillrig.app_error e join auth.users u on u.id = e.user_id
                left join lateral (select c.id, c.name from drillrig.member m join drillrig.company c on c.id = m.company_id
                                   where m.user_id = e.user_id and m.status = 'active' order by (m.role = 'owner') desc, m.created_at limit 1) co on true
                where e.sig = a.sig order by e.last_at desc limit 20) w)) as x
        from drillrig.app_error a group by a.sig order by max(a.last_at) desc limit 200) g), '[]'::jsonb);
end;
$$;

/** How the app is doing: people who used it and people with a problem on each of 14 days, all phones of these days (so that an
 *  error can be compared with them: "only iPhone", "only version 2.150"), and what only our server can know. */
create or replace function public.drillrig_admin_error_health()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare t date := drillrig.india_day();
begin
    perform drillrig.require_admin();
    return (with p as materialized (select u.user_id from drillrig.usage_people() u),
        bad as materialized (select distinct e.user_id, e.day from drillrig.app_error_day e join p on p.user_id = e.user_id where e.day >= t - 13 and not e.soft),
        used as materialized (select distinct s.user_id, s.day from drillrig.usage_signs(t - 13) s join p on p.user_id = s.user_id where s.day between t - 13 and t
                              union select b.user_id, b.day from bad b),
        v as materialized (select distinct on (d.user_id, d.device_id) d.user_id, d.os, d.opened_as, d.app_version from drillrig.device d join p on p.user_id = d.user_id
                           where d.last_seen > now() - interval '14 days' order by d.user_id, d.device_id, d.last_seen desc)
        select jsonb_build_object(
            'days', (select jsonb_agg(jsonb_build_object('day', d.day::date, 'used', (select count(*) from used u where u.day = d.day::date), 'bad', (select count(*) from bad b where b.day = d.day::date)) order by d.day)
                     from generate_series((t - 13)::timestamp, t::timestamp, interval '1 day') d(day)),
            'phones', (select count(*) from v),
            'os', coalesce((select jsonb_object_agg(q.os, q.n) from (select v.os, count(*) as n from v group by v.os) q), '{}'::jsonb),
            'as', coalesce((select jsonb_object_agg(q.opened_as, q.n) from (select v.opened_as, count(*) as n from v group by v.opened_as) q), '{}'::jsonb),
            'versions', coalesce((select jsonb_object_agg(q.app_version, q.n) from (select v.app_version, count(*) as n from v where v.app_version <> '' group by v.app_version) q), '{}'::jsonb),
            -- Opened in the last day, and with which version: who stays on an old one.
            'now', coalesce((select jsonb_object_agg(q.app_version, q.n) from (select d.app_version, count(distinct d.device_id) as n from drillrig.device d join p on p.user_id = d.user_id where d.last_seen > now() - interval '1 day' and d.app_version <> '' group by d.app_version) q), '{}'::jsonb),
            'server', jsonb_build_object(
                -- Paid by somebody and not joined to a payment for more than an hour; a payment said here that the bank has not told us.
                'mails', (select count(*) from drillrig.bank_mail m where m.status = 'open' and m.got_at < now() - interval '1 hour'),
                'waiting', (select count(*) from drillrig.payment y where y.status = 'pending' and y.created_at < now() - interval '1 hour'),
                'push', (select count(*) from drillrig.push_sub s), 'push_bad', (select count(*) from drillrig.push_sub s where s.fails > 0),
                'alerts', (select count(*) from drillrig.alert_queue q where coalesce(q.not_before, q.made_at) < now() - interval '1 hour' and q.made_at > now() - interval '3 days' and q.sent_at is null))));
end;
$$;

/** As in 0076; steps, phone and the version of the repair are kept too. */
create or replace function public.drillrig_admin_fixed_in(p_sig text, p_version text)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_n integer; v_ver text := case when drillrig.ver(p_version) is not null then p_version end;
begin
    perform drillrig.require_admin();
    if v_ver is not null then
        insert into drillrig.app_error_fixed as f (sig, version) select distinct a.sig, v_ver from drillrig.app_error a where a.sig = p_sig or p_sig = ''
        on conflict (sig) do update set version = excluded.version, at = now();
        insert into drillrig.app_error_had as h (sig, user_id, version)
        select a.sig, a.user_id, v_ver from drillrig.app_error a
        where a.sig = p_sig and p_sig <> '' and (a.message like 'save %' or a.times >= 5) and drillrig.ver(a.version) < drillrig.ver(v_ver)
        on conflict (sig, user_id) do update set version = excluded.version, at = now();
    end if;
    delete from drillrig.app_error_fixed f where f.at < now() - interval '180 days';
    delete from drillrig.app_error_had h where h.at < now() - interval '30 days';
    delete from drillrig.app_error_closed c where c.closed_at < now() - interval '30 days';
    insert into drillrig.app_error_closed as c (sig, user_id, message, place, page, version, os, times, first_at, last_at, told_at, steps, env, first_version, fixed_in)
    select a.sig, a.user_id, a.message, a.place, a.page, a.version, a.os, a.times, a.first_at, a.last_at, a.told_at, a.steps, a.env, a.first_version, v_ver
    from drillrig.app_error a where a.sig = p_sig or p_sig = ''
    on conflict (sig, user_id) do update set                    -- closed before, came back, closed again: one line with both
        message = excluded.message, place = excluded.place, page = excluded.page, version = excluded.version, os = excluded.os,
        times = least(100000, c.times + excluded.times), first_at = least(c.first_at, excluded.first_at), last_at = greatest(c.last_at, excluded.last_at),
        told_at = coalesce(excluded.told_at, c.told_at), closed_at = now(), steps = coalesce(excluded.steps, c.steps), env = coalesce(excluded.env, c.env),
        first_version = coalesce(c.first_version, excluded.first_version), fixed_in = excluded.fixed_in;
    delete from drillrig.app_error a where a.sig = p_sig or p_sig = '';
    get diagnostics v_n = row_count;
    return v_n;
end;
$$;

/** As in 0076; steps and phone come back too. */
create or replace function public.drillrig_admin_error_undo(p_sig text)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
    perform drillrig.require_admin();
    delete from drillrig.app_error_fixed f where f.sig = p_sig;
    delete from drillrig.app_error_had h where h.sig = p_sig;
    -- it is old news for the super admin: told_at and the count of people keep the alert quiet
    insert into drillrig.app_error_told as t (sig, people)
    select p_sig, count(distinct q.user_id) from (
        select c.user_id from drillrig.app_error_closed c where c.sig = p_sig and c.closed_at > now() - interval '30 days'
        union select a.user_id from drillrig.app_error a where a.sig = p_sig) q
    having count(distinct q.user_id) > 0
    on conflict (sig) do update set people = greatest(t.people, excluded.people);
    insert into drillrig.app_error as a (sig, user_id, message, place, page, version, os, times, first_at, last_at, told_at, steps, env, first_version)
    select c.sig, c.user_id, c.message, c.place, c.page, c.version, c.os, c.times, c.first_at, c.last_at, coalesce(c.told_at, now()), c.steps, c.env, c.first_version
    from drillrig.app_error_closed c where c.sig = p_sig and c.closed_at > now() - interval '30 days'
    on conflict (sig, user_id) do update set times = least(100000, a.times + excluded.times), first_at = least(a.first_at, excluded.first_at),
        last_at = greatest(a.last_at, excluded.last_at), told_at = coalesce(a.told_at, excluded.told_at), steps = coalesce(a.steps, excluded.steps), env = coalesce(a.env, excluded.env),
        first_version = coalesce(excluded.first_version, a.first_version);
    get diagnostics v_n = row_count;
    delete from drillrig.app_error_closed c where c.sig = p_sig;
    return v_n;
end;
$$;

/** How many bills this business has with us. Only its owner may ask; others see only their own rigs. */
create or replace function public.drillrig_my_bill_count(p_company uuid)
returns integer language sql stable security definer set search_path = '' as $$
    select case when exists (select 1 from drillrig.member m where m.company_id = p_company and m.user_id = auth.uid() and m.role = 'owner' and m.status = 'active')
        then (select count(*)::integer from drillrig.record r where r.company_id = p_company and r.kind = 'bill' and not r.deleted) end;
$$;

-- As in 0024, with p_offset: the pages after the first 200 people. The old one goes, or a call with two values would fit both.
drop function if exists public.drillrig_admin_users(text, integer);
create or replace function public.drillrig_admin_users(p_search text default null, p_limit integer default 50, p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare q text := nullif(lower(trim(coalesce(p_search, ''))), '');
begin
    perform drillrig.require_admin();
    return coalesce((select jsonb_agg(s.x order by s.n) from (
        select row_number() over (order by u.last_sign_in_at desc nulls last, u.id) as n, jsonb_build_object(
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
        order by u.last_sign_in_at desc nulls last, u.id
        limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0)) s), '[]'::jsonb);
end;
$$;

revoke all on function drillrig.error_steps(jsonb), drillrig.error_env(jsonb) from public, anon, authenticated;
revoke all on function public.drillrig_app_error(jsonb), public.drillrig_admin_errors(), public.drillrig_admin_error_health(), public.drillrig_admin_fixed_in(text, text),
    public.drillrig_admin_error_undo(text), public.drillrig_my_bill_count(uuid), public.drillrig_admin_users(text, integer, integer) from public, anon;
grant execute on function public.drillrig_app_error(jsonb), public.drillrig_admin_errors(), public.drillrig_admin_error_health(), public.drillrig_admin_fixed_in(text, text),
    public.drillrig_admin_error_undo(text), public.drillrig_my_bill_count(uuid), public.drillrig_admin_users(text, integer, integer) to authenticated;

-- Chittu is typed to and answers in writing (owner, 31 Dec 2026): Google's two voice services are not needed any more. What the owner typed (mail) stays.
update drillrig.service set what = 'Not used since 31 Dec 2026: Chittu does not speak or listen', stops = 'Nothing in the app stops. You can close it.',
       next_what = case when next_on is null then next_what else 'You can close it before this day' end, updated_at = now()
 where id in ('google-cloud', 'google-ai-studio') and what in ('Chittu speaks with a human voice', 'Chittu hears: a spoken question becomes words');

commit;
