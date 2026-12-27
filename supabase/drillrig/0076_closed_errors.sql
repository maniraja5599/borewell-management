-- DrillRig 0076 (27 Dec 2026): "Fixed" in App errors can be taken back for 30 days. Safe to run again. Needs 0069.
--  drillrig.app_error_closed          the lines that Fixed took off the list, as they were, for 30 days
--  drillrig_admin_errors_closed()     those errors, the last closed first
--  drillrig_admin_error_undo(sig)     back on the list; nobody is told "fixed" any more
begin;

create table if not exists drillrig.app_error_closed (
    sig        text not null,
    user_id    uuid not null references auth.users(id) on delete cascade,
    message    text not null,
    place      text not null default '',
    page       text not null default '',
    version    text not null default '',
    os         text not null default '',
    times      integer not null default 1,
    first_at   timestamptz not null,
    last_at    timestamptz not null,
    told_at    timestamptz,
    closed_at  timestamptz not null default now(),
    primary key (sig, user_id)
);
create index if not exists app_error_closed_user_idx on drillrig.app_error_closed(user_id);
alter table drillrig.app_error_closed enable row level security; -- no policies: only through the functions below
revoke all on drillrig.app_error_closed from public, anon, authenticated;

/** As in 0069, and the lines are kept 30 days for "Undo". */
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
    insert into drillrig.app_error_closed as c (sig, user_id, message, place, page, version, os, times, first_at, last_at, told_at)
    select a.sig, a.user_id, a.message, a.place, a.page, a.version, a.os, a.times, a.first_at, a.last_at, a.told_at
    from drillrig.app_error a where a.sig = p_sig or p_sig = ''
    on conflict (sig, user_id) do update set                    -- closed before, came back, closed again: one line with both
        message = excluded.message, place = excluded.place, page = excluded.page, version = excluded.version, os = excluded.os,
        times = least(100000, c.times + excluded.times), first_at = least(c.first_at, excluded.first_at), last_at = greatest(c.last_at, excluded.last_at),
        told_at = coalesce(excluded.told_at, c.told_at), closed_at = now();
    delete from drillrig.app_error a where a.sig = p_sig or p_sig = '';
    get diagnostics v_n = row_count;
    return v_n;
end;
$$;

/** Closed in the last 30 days, one line per error. */
create or replace function public.drillrig_admin_errors_closed()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
    perform drillrig.require_admin();
    return coalesce((select jsonb_agg(g.x order by g.closed_at desc, g.sig) from (
        select c.sig, max(c.closed_at) as closed_at, jsonb_build_object(
            'sig', c.sig, 'message', max(c.message),
            'place', (array_agg(c.place order by c.last_at desc))[1], 'page', (array_agg(c.page order by c.last_at desc))[1],
            'version', (array_agg(c.version order by c.last_at desc))[1],
            'os', (select jsonb_agg(distinct o.os) from drillrig.app_error_closed o where o.sig = c.sig and o.os <> '' and o.closed_at > now() - interval '30 days'),
            'people', count(*), 'times', sum(c.times), 'first_at', min(c.first_at), 'last_at', max(c.last_at), 'closed_at', max(c.closed_at),
            'fixed_in', (select f.version from drillrig.app_error_fixed f where f.sig = c.sig),
            'back', exists (select 1 from drillrig.app_error a where a.sig = c.sig)) as x
        from drillrig.app_error_closed c where c.closed_at > now() - interval '30 days'
        group by c.sig order by max(c.closed_at) desc limit 200) g), '[]'::jsonb);
end;
$$;

/** Undo: as if Fixed was never tapped. No message about it, no word of "fixed" to the people who had it. */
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
    insert into drillrig.app_error as a (sig, user_id, message, place, page, version, os, times, first_at, last_at, told_at)
    select c.sig, c.user_id, c.message, c.place, c.page, c.version, c.os, c.times, c.first_at, c.last_at, coalesce(c.told_at, now())
    from drillrig.app_error_closed c where c.sig = p_sig and c.closed_at > now() - interval '30 days'
    on conflict (sig, user_id) do update set times = least(100000, a.times + excluded.times), first_at = least(a.first_at, excluded.first_at),
        last_at = greatest(a.last_at, excluded.last_at), told_at = coalesce(a.told_at, excluded.told_at);
    get diagnostics v_n = row_count;
    delete from drillrig.app_error_closed c where c.sig = p_sig;
    return v_n;
end;
$$;

revoke all on function public.drillrig_admin_fixed_in(text, text), public.drillrig_admin_errors_closed(), public.drillrig_admin_error_undo(text) from public, anon;
grant execute on function public.drillrig_admin_fixed_in(text, text), public.drillrig_admin_errors_closed(), public.drillrig_admin_error_undo(text) to authenticated;

commit;
