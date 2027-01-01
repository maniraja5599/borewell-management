-- DrillRig 0096 (1 Jan 2027): App errors to the second. Safe to run again. Needs 0095.
--  app_error + seen          the last 10 moments of an error on a phone: when, on which page, after which button, app version
--  drillrig_app_error(p)     as in 0095; first and last time = when it happened, not when the phone told it
--  drillrig_admin_errors()   as in 0095, with the moments and the place of each phone
--  drillrig_admin_error_health()  as in 0095, with the room it takes on our server
begin;

alter table drillrig.app_error        add column if not exists seen jsonb;
alter table drillrig.app_error_closed add column if not exists seen jsonb;

/** The moments as the app sends them (seconds ago) turned into times, newest first, 5 at most; nothing else gets through. */
create or replace function drillrig.error_seen(p jsonb, p_version text)
returns jsonb language sql stable set search_path = '' as $$
    select case when jsonb_typeof(p) = 'array' then (
        select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
            'at', now() - make_interval(secs => least(2592000, (x->>'ago')::integer)), 'v', nullif(p_version, ''),
            'p', case when x->>'p' ~ '^[a-z-]{1,20}$' then x->>'p' end,
            'b', case when x->>'b' ~ '^[A-Za-z][A-Za-z_-]*[0-9]{0,2}[A-Za-z_-]*$' and length(x->>'b') <= 40 then x->>'b' end,
            's', case when x->>'s' ~ '^\d{1,2}$' then (x->>'s')::integer end)) order by (x->>'ago')::integer)
        from (select e as x from jsonb_array_elements(p) with ordinality as t(e, n)
              where t.n <= 5 and jsonb_typeof(e) = 'object' and e->>'ago' ~ '^\d{1,7}$') q) end;
$$;
/** New moments before the known ones, 10 at most. */
create or replace function drillrig.error_seen_join(p_new jsonb, p_old jsonb)
returns jsonb language sql immutable set search_path = '' as $$
    select jsonb_agg(q.x order by q.n) from (select x, n from jsonb_array_elements(coalesce(p_new, '[]'::jsonb) || coalesce(p_old, '[]'::jsonb)) with ordinality as t(x, n) where n <= 10) q;
$$;

/** As in 0095. New: x.seen = the last moments; the first and last time are when it happened, not when the phone had signal to tell it. */
create or replace function public.drillrig_app_error(p jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
    v_uid uuid := auth.uid();
    x jsonb; v_msg text; v_file text; v_sig text; v_times integer; v_ver text; v_seen jsonb; v_last timestamptz; v_first timestamptz;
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
        v_seen := drillrig.error_seen(x->'seen', v_ver);
        select max((q->>'at')::timestamptz), min((q->>'at')::timestamptz) into v_last, v_first from jsonb_array_elements(coalesce(v_seen, '[]'::jsonb)) q;
        v_last := coalesce(v_last, now()); v_first := coalesce(v_first, now());
        if not exists (select 1 from drillrig.app_error a where a.sig = v_sig and a.user_id = v_uid)
           and (select count(*) from drillrig.app_error a where a.user_id = v_uid) >= 40 then continue; end if;
        insert into drillrig.app_error_day as d (sig, user_id, day, times, soft)
        values (v_sig, v_uid, (v_last at time zone 'Asia/Kolkata')::date, v_times, v_msg like 'Phone space%' or v_msg like '%slow internet')
        on conflict (sig, user_id, day) do update set times = least(100000, d.times + excluded.times);
        insert into drillrig.app_error as a (sig, user_id, message, place, page, version, os, times, steps, env, first_version, seen, first_at, last_at)
        values (v_sig, v_uid, v_msg, left(coalesce(x->>'place', ''), 120), left(coalesce(x->>'page', ''), 40), v_ver, left(coalesce(x->>'os', ''), 30), v_times,
                drillrig.error_steps(x->'steps'), drillrig.error_env(x->'env'), v_ver, v_seen, v_first, v_last)
        on conflict (sig, user_id) do update set
            times = least(100000, a.times + excluded.times), last_at = greatest(a.last_at, excluded.last_at), first_at = least(a.first_at, excluded.first_at), seen = drillrig.error_seen_join(excluded.seen, a.seen),
            place = excluded.place, page = excluded.page, version = excluded.version, os = excluded.os,
            steps = coalesce(excluded.steps, a.steps), env = coalesce(excluded.env, a.env), first_version = coalesce(a.first_version, a.version);
    end loop;
end;
$$;

/** As in 0095, one line per error; each person has the place and the last moments too (seen). days (14 bars, the last one is today), the days before that as one usual level,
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
                select jsonb_build_object('name', coalesce(co.name, u.raw_user_meta_data->>'full_name', 'No business yet'), 'company_id', co.id, 'times', e.times, 'last_at', e.last_at, 'os', e.os, 'version', e.version, 'steps', e.steps, 'env', e.env, 'place', e.place, 'seen', e.seen) as y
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
            -- How much room all this takes on our server, and what the server holds in all (the free plan ends at 500 MB).
            'room', jsonb_build_object('errors', pg_total_relation_size('drillrig.app_error') + pg_total_relation_size('drillrig.app_error_day') + pg_total_relation_size('drillrig.app_error_closed'), 'all', pg_database_size(current_database())),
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
    insert into drillrig.app_error_closed as c (sig, user_id, message, place, page, version, os, times, first_at, last_at, told_at, steps, env, first_version, fixed_in, seen)
    select a.sig, a.user_id, a.message, a.place, a.page, a.version, a.os, a.times, a.first_at, a.last_at, a.told_at, a.steps, a.env, a.first_version, v_ver, a.seen
    from drillrig.app_error a where a.sig = p_sig or p_sig = ''
    on conflict (sig, user_id) do update set                    -- closed before, came back, closed again: one line with both
        message = excluded.message, place = excluded.place, page = excluded.page, version = excluded.version, os = excluded.os,
        times = least(100000, c.times + excluded.times), first_at = least(c.first_at, excluded.first_at), last_at = greatest(c.last_at, excluded.last_at),
        told_at = coalesce(excluded.told_at, c.told_at), closed_at = now(), steps = coalesce(excluded.steps, c.steps), env = coalesce(excluded.env, c.env),
        first_version = coalesce(c.first_version, excluded.first_version), fixed_in = excluded.fixed_in, seen = drillrig.error_seen_join(excluded.seen, c.seen);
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
    insert into drillrig.app_error as a (sig, user_id, message, place, page, version, os, times, first_at, last_at, told_at, steps, env, first_version, seen)
    select c.sig, c.user_id, c.message, c.place, c.page, c.version, c.os, c.times, c.first_at, c.last_at, coalesce(c.told_at, now()), c.steps, c.env, c.first_version, c.seen
    from drillrig.app_error_closed c where c.sig = p_sig and c.closed_at > now() - interval '30 days'
    on conflict (sig, user_id) do update set times = least(100000, a.times + excluded.times), first_at = least(a.first_at, excluded.first_at),
        last_at = greatest(a.last_at, excluded.last_at), told_at = coalesce(a.told_at, excluded.told_at), steps = coalesce(a.steps, excluded.steps), env = coalesce(a.env, excluded.env),
        first_version = coalesce(excluded.first_version, a.first_version), seen = drillrig.error_seen_join(a.seen, excluded.seen);
    get diagnostics v_n = row_count;
    delete from drillrig.app_error_closed c where c.sig = p_sig;
    return v_n;
end;
$$;

/** As in 0069, without the small ones. */
create or replace function drillrig.admin_alert_error()
returns trigger language plpgsql security definer set search_path = '' as $$
declare n integer; v_why text; v_biz text;
begin
    -- Small ones (0096) are on the list, not on the phone: the internet was slow, the app went on, a tap was late.
    if new.message like '%slow internet' or new.message like 'caught %' or new.message like 'A tap was%' then return null; end if;
    begin
        if drillrig.error_old(new.sig, new.version) then return null; end if;
        select count(*) into n from drillrig.app_error a where a.sig = new.sig;
        if exists (select 1 from drillrig.app_error_fixed f where f.sig = new.sig) then
            v_why := 'back';
        elsif tg_op = 'INSERT' and n >= 2 and n >= 2 * coalesce((select t.people from drillrig.app_error_told t where t.sig = new.sig), 1) then
            v_why := 'people';
        elsif new.told_at is null and new.message like 'save %' and n <= 3 then
            v_why := 'save';
        elsif new.told_at is null and new.times >= 5 and n <= 3 then
            v_why := 'often';
        end if;
        if v_why is null then return null; end if;
        -- one broken phone, or one bad day, must not fill the super admin's phone
        if (select count(*) from drillrig.app_error a where a.user_id = new.user_id and a.told_at > now() - interval '1 day') >= 3
           or (select count(*) from drillrig.admin_news w where w.kind = 'adm_error' and w.at > now() - interval '1 hour') >= 10 then return null; end if;
        if v_why = 'back' then
            delete from drillrig.app_error_fixed f where f.sig = new.sig;
            delete from drillrig.app_error_had h where h.sig = new.sig;     -- nobody is told "fixed" now
        end if;
        insert into drillrig.app_error_told as t (sig, people) values (new.sig, n) on conflict (sig) do update set people = greatest(t.people, excluded.people);
        update drillrig.app_error a set told_at = now() where a.sig = new.sig and a.user_id = new.user_id;
        select left(c.name, 60) into v_biz from drillrig.member m join drillrig.company c on c.id = m.company_id
        where m.user_id = new.user_id and m.status = 'active' order by (m.role = 'owner') desc, m.created_at limit 1;
        perform drillrig.admin_tell('error', 'adm_error', jsonb_build_object('id', left(new.sig, 8), 'why', case when v_why <> 'save' and new.message like 'save %' then 'save' else v_why end,
            'back', case when v_why = 'back' then true end, 'people', n, 'times', new.times, 'page', new.page, 'version', new.version, 'os', new.os, 'business', v_biz));
    exception when others then raise warning 'drillrig admin alert: %', sqlerrm; end;
    return null;
end;
$$;

revoke all on function drillrig.error_seen(jsonb, text), drillrig.error_seen_join(jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.drillrig_app_error(jsonb), public.drillrig_admin_errors(), public.drillrig_admin_error_health(), public.drillrig_admin_fixed_in(text, text), public.drillrig_admin_error_undo(text) from public, anon;
grant execute on function public.drillrig_app_error(jsonb), public.drillrig_admin_errors(), public.drillrig_admin_error_health(), public.drillrig_admin_fixed_in(text, text), public.drillrig_admin_error_undo(text) to authenticated;

commit;
