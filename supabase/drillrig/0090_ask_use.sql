-- DrillRig 0090: how much Chittu is used, and the picture of new users on the super admin's Today page (owner, 30 Dec 2026).
--  drillrig.ask_use             one row = one phone, one day, one subject, one language, typed or spoken: how many, and how many were not understood
--  drillrig_ask_count(...)      a phone sends its totals of a day. The same totals sent twice count once. Never the question, a name or an amount.
--  drillrig_admin_chittu(span)  the Chittu page: people, questions, voice, subjects, what it could not answer, languages, phones
--  drillrig_admin_today_more(span)  the Today page: new users of the last 14 days, and Chittu in one line
--  drillrig_admin_errors_updated()  App errors: of the people who had a closed error, how many use the version that repaired it
-- The super admin's own business is left out, as on every other page. Kept for 120 days.
-- New things only; no table of bills, money or people changes. Safe to run again.
begin;

create table if not exists drillrig.ask_use (
    day      date not null,
    user_id  uuid not null references auth.users(id) on delete cascade,
    device   text not null check (length(device) between 8 and 60),
    topic    text not null check (topic ~ '^[a-z]{2,14}$'),
    lang     text not null check (lang in ('en', 'ta', 'hi', 'kn', 'te', 'ml', 'xx')),
    voice    boolean not null,
    os       text not null default 'other' check (os in ('android', 'ios', 'windows', 'mac', 'linux', 'other')),
    n        integer not null check (n between 1 and 2000),
    miss     integer not null default 0 check (miss between 0 and n),
    primary key (day, user_id, device, topic, lang, voice)
);
alter table drillrig.ask_use enable row level security; -- no policies: only through the functions below
revoke all on drillrig.ask_use from public, anon, authenticated;

create or replace function public.drillrig_ask_count(p_device text, p_os text, p jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
    v_today date := drillrig.india_day();
    r record;
begin
    if auth.uid() is null or coalesce(length(p_device), 0) not between 8 and 60 or jsonb_typeof(p) is distinct from 'array' or jsonb_array_length(p) > 200 then return; end if;
    if not exists (select 1 from drillrig.member m where m.user_id = auth.uid() and m.status = 'active') then return; end if;
    for r in select x->>'day' as day, x->>'topic' as topic, x->>'lang' as lang, x->>'voice' = 'true' as voice, x->>'n' as n, x->>'miss' as miss from jsonb_array_elements(p) x loop
        -- One wrong line is left out; the others count.
        continue when coalesce(r.day, '') !~ '^\d{4}-\d\d-\d\d$' or coalesce(r.topic, '') !~ '^[a-z]{2,14}$' or coalesce(r.lang, '') not in ('en', 'ta', 'hi', 'kn', 'te', 'ml', 'xx')
                   or coalesce(r.n, '') !~ '^\d{1,4}$' or coalesce(r.miss, '') !~ '^\d{1,4}$' or r.voice is null;
        continue when r.n::integer not between 1 and 2000 or r.miss::integer > r.n::integer;
        continue when r.day not in (select to_char(v_today - g, 'YYYY-MM-DD') from generate_series(0, 8) g);
        continue when (select count(*) from drillrig.ask_use u where u.user_id = auth.uid() and u.day = r.day::date) >= 300;
        insert into drillrig.ask_use as u (day, user_id, device, topic, lang, voice, os, n, miss)
        values (r.day::date, auth.uid(), p_device, r.topic, r.lang, r.voice, case when p_os in ('android', 'ios', 'windows', 'mac', 'linux') then p_os else 'other' end, r.n::integer, r.miss::integer)
        on conflict (day, user_id, device, topic, lang, voice) do update set n = greatest(u.n, excluded.n), miss = least(greatest(u.miss, excluded.miss), greatest(u.n, excluded.n)), os = excluded.os;
    end loop;
    delete from drillrig.ask_use u where u.day < v_today - 120;
end;
$$;

/** The lines of these days, without the super admin's own business. 'novoice' = speaking did not work, not a question. */
create or replace function drillrig.ask_rows(p_from date, p_to date)
returns setof drillrig.ask_use language sql stable security definer set search_path = '' as $$
    with p as materialized (select x.user_id from drillrig.usage_people() x)
    select u.* from drillrig.ask_use u join p on p.user_id = u.user_id where u.day between p_from and p_to;
$$;
/** Chittu in one line, for the Today page. */
create or replace function drillrig.ask_short(p_from date, p_to date)
returns jsonb language sql stable security definer set search_path = '' as $$
    select jsonb_build_object('people', count(distinct r.user_id), 'n', coalesce(sum(r.n), 0), 'voice', coalesce(sum(r.n) filter (where r.voice), 0), 'miss', coalesce(sum(r.miss), 0))
    from drillrig.ask_rows(p_from, p_to) r where r.topic <> 'novoice';
$$;

/** p_span: today, week (7 days), month (30 days). The bars show 8 days at least, so one day has something beside it. */
create or replace function public.drillrig_admin_chittu(p_span text default 'today')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare b date := drillrig.india_day(); a date; c date;
begin
    perform drillrig.require_admin();
    a := case p_span when 'today' then b when 'week' then b - 6 when 'month' then b - 29 end;
    if a is null then raise exception 'Choose the days.'; end if;
    c := least(a, b - 7);
    return (with r as materialized (select * from drillrig.ask_rows(c, b)), s as materialized (select * from r where r.day >= a and r.topic <> 'novoice')
        select drillrig.ask_short(a, b) || jsonb_build_object('span', p_span, 'from', a, 'to', b,
            'came', (select count(distinct g.user_id) from drillrig.usage_signs(a) g join drillrig.usage_people() p on p.user_id = g.user_id where g.day between a and b),
            -- Asked for the first time in these days (known for 120 days back).
            'fresh', (select count(distinct s.user_id) from s where not exists (select 1 from drillrig.ask_use o where o.user_id = s.user_id and o.day < a and o.topic <> 'novoice')),
            'novoice', (select coalesce(sum(r.n), 0) from r where r.day >= a and r.topic = 'novoice'),
            'days', (select jsonb_agg(jsonb_build_object('day', d.day::date, 'typed', coalesce(q.typed, 0), 'voice', coalesce(q.voice, 0)) order by d.day)
                     from generate_series(c::timestamp, b::timestamp, interval '1 day') d(day)
                     left join (select r.day, sum(r.n) filter (where not r.voice) as typed, sum(r.n) filter (where r.voice) as voice from r where r.topic <> 'novoice' group by r.day) q on q.day = d.day::date),
            'topics', coalesce((select jsonb_agg(jsonb_build_object('id', t.topic, 'n', t.n, 'people', t.people) order by t.n desc, t.topic) from (select s.topic, sum(s.n) as n, count(distinct s.user_id) as people from s group by s.topic) t), '[]'::jsonb),
            'missed', coalesce((select jsonb_agg(jsonb_build_object('id', t.topic, 'n', t.n, 'people', t.people) order by t.n desc, t.topic) from (select s.topic, sum(s.miss) as n, count(distinct s.user_id) as people from s where s.miss > 0 group by s.topic) t), '[]'::jsonb),
            'langs', coalesce((select jsonb_agg(jsonb_build_object('id', t.lang, 'n', t.n) order by t.n desc, t.lang) from (select s.lang, sum(s.n) as n from s group by s.lang) t), '[]'::jsonb),
            'phones', coalesce((select jsonb_agg(jsonb_build_object('id', t.os, 'people', t.people) order by t.people desc, t.os) from (select s.os, count(distinct s.user_id) as people from s group by s.os) t), '[]'::jsonb)));
end;
$$;

/** Beside drillrig_admin_today, with the same p_span. */
create or replace function public.drillrig_admin_today_more(p_span text default 'today')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare t date := drillrig.india_day(); a date; b date := drillrig.india_day();
begin
    perform drillrig.require_admin();
    if p_span = 'yesterday' then b := t - 1; end if;
    a := case p_span when 'today' then t when 'yesterday' then t - 1 when 'week' then t - 6 when 'month' then date_trunc('month', t)::date end;
    if a is null then raise exception 'Choose the days.'; end if;
    return jsonb_build_object('span', p_span, 'chittu', drillrig.ask_short(a, b),
        'days', (with n as materialized (select (x.created_at at time zone 'Asia/Kolkata')::date as day from drillrig.new_people(t - 13, t) x)
                 select jsonb_agg(jsonb_build_object('day', d.day::date, 'n', (select count(*) from n where n.day = d.day::date)) order by d.day)
                 from generate_series((t - 13)::timestamp, t::timestamp, interval '1 day') d(day)));
end;
$$;

/** For each error closed in the last 30 days: who had it, and how many of them opened the repaired version (or a later one) last. */
create or replace function public.drillrig_admin_errors_updated()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
    perform drillrig.require_admin();
    return coalesce((select jsonb_agg(jsonb_build_object('sig', q.sig, 'people', q.people, 'have', q.have)) from (
        select c.sig, count(*) as people, count(*) filter (where drillrig.ver(v.app_version) >= drillrig.ver(f.version)) as have
        from drillrig.app_error_closed c join drillrig.app_error_fixed f on f.sig = c.sig
        left join lateral (select d.app_version from drillrig.device d where d.user_id = c.user_id order by d.last_seen desc limit 1) v on true
        where c.closed_at > now() - interval '30 days' group by c.sig) q), '[]'::jsonb);
end;
$$;

revoke all on function drillrig.ask_rows(date, date) from public, anon, authenticated;
revoke all on function drillrig.ask_short(date, date) from public, anon, authenticated;
revoke all on function public.drillrig_ask_count(text, text, jsonb) from public, anon;
revoke all on function public.drillrig_admin_chittu(text) from public, anon;
revoke all on function public.drillrig_admin_today_more(text) from public, anon;
revoke all on function public.drillrig_admin_errors_updated() from public, anon;
grant execute on function public.drillrig_admin_errors_updated() to authenticated;
grant execute on function public.drillrig_ask_count(text, text, jsonb) to authenticated;
grant execute on function public.drillrig_admin_chittu(text) to authenticated;
grant execute on function public.drillrig_admin_today_more(text) to authenticated;

commit;
