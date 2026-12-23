-- 0049 (23 Dec 2026): errors of the app on people's phones, for the super admin ("App errors"). Safe to run again. Needs 0040.
--  drillrig.app_error   one row per person per error: the error text without names or numbers, the page, app version,
--                       kind of phone, how many times. Never a customer, an amount or what was typed.
-- The app cleans the text before it sends it (src/cloud/errorLog.js); numbers and mail ids are taken out here once more.
-- At most 40 different errors per person; gone after 60 days. "Fixed" deletes them: one that comes again is listed again.
begin;

create table if not exists drillrig.app_error (
    sig       text not null check (length(sig) = 32),
    user_id   uuid not null references auth.users(id) on delete cascade,
    message   text not null check (length(message) between 1 and 240),
    place     text not null default '' check (length(place) <= 120),
    page      text not null default '' check (length(page) <= 40),
    version   text not null default '' check (length(version) <= 20),
    os        text not null default '' check (length(os) <= 30),
    times     integer not null default 1 check (times between 1 and 100000),
    first_at  timestamptz not null default now(),
    last_at   timestamptz not null default now(),
    primary key (sig, user_id)
);
create index if not exists app_error_user_idx on drillrig.app_error(user_id);
create index if not exists app_error_last_idx on drillrig.app_error(last_at);
alter table drillrig.app_error enable row level security; -- no policies: only through the functions below
revoke all on drillrig.app_error from public, anon, authenticated;

/** Errors waiting on this phone: [{ message, place, page, version, os, times }], 10 at most in one call. */
create or replace function public.drillrig_app_error(p jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
    v_uid uuid := auth.uid();
    x jsonb; v_msg text; v_file text; v_sig text; v_times integer;
begin
    if v_uid is null or p is null or jsonb_typeof(p) <> 'array' then return; end if;
    delete from drillrig.app_error a where a.last_at < now() - interval '60 days'; -- first, so old ones never fill the 40
    for x in select e from jsonb_array_elements(p) with ordinality as t(e, n) where t.n <= 10 loop
        if jsonb_typeof(x) <> 'object' then continue; end if;
        v_msg := left(btrim(regexp_replace(regexp_replace(coalesce(x->>'message', ''), '\S+@\S+', '#', 'g'), '\d{4,}', '#', 'g')), 240);
        if v_msg = '' then continue; end if;
        -- the same error keeps one line over new versions: file names carry a code that changes with every build
        v_file := regexp_replace(split_part(coalesce(x->>'place', ''), ':', 1), '-[A-Za-z0-9_-]{8}\.js$', '.js');
        v_sig := md5(v_msg || '|' || v_file);
        v_times := case when (x->>'times') ~ '^\d{1,4}$' then greatest(1, (x->>'times')::integer) else 1 end;
        if not exists (select 1 from drillrig.app_error a where a.sig = v_sig and a.user_id = v_uid)
           and (select count(*) from drillrig.app_error a where a.user_id = v_uid) >= 40 then continue; end if;
        insert into drillrig.app_error as a (sig, user_id, message, place, page, version, os, times)
        values (v_sig, v_uid, v_msg, left(coalesce(x->>'place', ''), 120), left(coalesce(x->>'page', ''), 40), left(coalesce(x->>'version', ''), 20), left(coalesce(x->>'os', ''), 30), v_times)
        on conflict (sig, user_id) do update set
            times = least(100000, a.times + excluded.times), last_at = now(),
            place = excluded.place, page = excluded.page, version = excluded.version, os = excluded.os;
    end loop;
end;
$$;

/** One line per error: how many people, how many times, where, and who (business), the newest first. */
create or replace function public.drillrig_admin_errors()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
    perform drillrig.require_admin();
    return coalesce((select jsonb_agg(g.x order by g.last_at desc) from (
        select max(a.last_at) as last_at, jsonb_build_object(
            'sig', a.sig, 'message', max(a.message),
            'place', (array_agg(a.place order by a.last_at desc))[1], 'page', (array_agg(a.page order by a.last_at desc))[1],
            'version', (array_agg(a.version order by a.last_at desc))[1],
            'os', (select jsonb_agg(distinct o.os) from drillrig.app_error o where o.sig = a.sig and o.os <> ''),
            'people', count(*), 'times', sum(a.times), 'first_at', min(a.first_at), 'last_at', max(a.last_at),
            'who', (select jsonb_agg(w.y) from (
                select jsonb_build_object('name', coalesce(co.name, u.raw_user_meta_data->>'full_name', 'No business yet'), 'company_id', co.id, 'times', e.times, 'last_at', e.last_at, 'os', e.os, 'version', e.version) as y
                from drillrig.app_error e join auth.users u on u.id = e.user_id
                left join lateral (select c.id, c.name from drillrig.member m join drillrig.company c on c.id = m.company_id
                                   where m.user_id = e.user_id and m.status = 'active' order by (m.role = 'owner') desc, m.created_at limit 1) co on true
                where e.sig = a.sig order by e.last_at desc limit 20) w)) as x
        from drillrig.app_error a group by a.sig order by max(a.last_at) desc limit 200) g), '[]'::jsonb);
end;
$$;

/** Fixed: the error goes off the list ('' = all of them). Returns how many lines went. */
create or replace function public.drillrig_admin_error_fixed(p_sig text)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
    perform drillrig.require_admin();
    delete from drillrig.app_error a where a.sig = p_sig or p_sig = '';
    get diagnostics v_n = row_count;
    return v_n;
end;
$$;

revoke all on function public.drillrig_app_error(jsonb) from public, anon;
revoke all on function public.drillrig_admin_errors() from public, anon;
revoke all on function public.drillrig_admin_error_fixed(text) from public, anon;
grant execute on function public.drillrig_app_error(jsonb) to authenticated;
grant execute on function public.drillrig_admin_errors() to authenticated;
grant execute on function public.drillrig_admin_error_fixed(text) to authenticated;

commit;
