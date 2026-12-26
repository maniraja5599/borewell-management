-- DrillRig 0069 (26 Dec 2026): the super admin hears about an app error at once when it matters. Safe to run again. Needs 0065.
--  A message comes when:
--    save    something was not saved on a phone: at once, at night too, already for one person
--    often   one person had the same error 5 times
--    people  2 people have it, then each time twice as many (as before, 0062)
--    back    it was marked Fixed and comes again from the new version (an older version that still has it stays quiet)
--  Not more than 3 messages about one person a day and 10 in one hour; everything else is in the list and in the 9 PM message.
--  drillrig_admin_fixed_in(sig, version)  "Fixed": the version of the admin page = where it is fixed
--  drillrig_my_fixed(version)                true once for a person who had it badly and now has the fixed version
begin;

alter table drillrig.app_error add column if not exists told_at timestamptz;

create table if not exists drillrig.app_error_fixed (
    sig      text primary key,
    version  text not null,
    at       timestamptz not null default now()
);
create table if not exists drillrig.app_error_had (           -- who is told "The problem you had is fixed"
    sig      text not null,
    user_id  uuid not null references auth.users(id) on delete cascade,
    version  text not null,                                    -- fixed from this version on
    at       timestamptz not null default now(),
    primary key (sig, user_id)
);
create index if not exists app_error_had_user_idx on drillrig.app_error_had(user_id);
alter table drillrig.app_error_fixed enable row level security;  -- no policies: only through the functions below
alter table drillrig.app_error_had enable row level security;
revoke all on drillrig.app_error_fixed, drillrig.app_error_had from public, anon, authenticated;

/** '2.132.1' → {2,132,1}, which Postgres compares part by part; null when it is not a version. */
create or replace function drillrig.ver(p text)
returns integer[] language sql immutable set search_path = '' as $$
    select case when p ~ '^\d{1,6}(\.\d{1,6}){2}$' then string_to_array(p, '.')::integer[] end;
$$;

/** Is this error known and fixed, and the phone only not updated yet? */
create or replace function drillrig.error_old(p_sig text, p_version text)
returns boolean language sql stable security definer set search_path = '' as $$
    select coalesce((select drillrig.ver(p_version) < drillrig.ver(f.version) from drillrig.app_error_fixed f where f.sig = p_sig), false);
$$;

/** As in 0065, and one thing more: an error that stopped a save does not wait for the morning. */
create or replace function drillrig.admin_tell(p_key text, p_kind text, p_data jsonb, p_hold boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare v_set jsonb; v_at timestamptz;
begin
    select to_jsonb(s) into v_set from drillrig.admin_alert s where s.id = 1;
    if not coalesce((v_set->>p_key)::boolean, false) then return; end if;
    begin -- the same news for the super admin's open page, also at night and without a phone
        insert into drillrig.admin_news (kind, data) values (p_kind, jsonb_strip_nulls(p_data));
        delete from drillrig.admin_news w where w.at < now() - interval '7 days';
    exception when others then raise warning 'drillrig admin news: %', sqlerrm; end;
    v_at := drillrig.admin_when(now(), p_hold, (v_set->>'quiet')::boolean and p_key not in ('payment', 'ticket') and not (p_key = 'error' and coalesce(p_data->>'why', '') = 'save'));
    insert into drillrig.alert_queue (company_id, kind, only_to, data, not_before)
    select distinct s.company_id, p_kind, s.user_id,
           jsonb_strip_nulls(p_data) || case when v_at > now() then '{"held": true}'::jsonb else '{}'::jsonb end,
           case when v_at > now() then v_at end
    from drillrig.admin_phones() s;
    if found and v_at <= now() then perform drillrig.alert_ping(); end if;
exception when others then
    raise warning 'drillrig admin alert: %', sqlerrm;
end;
$$;

create or replace function drillrig.admin_alert_error()
returns trigger language plpgsql security definer set search_path = '' as $$
declare n integer; v_why text; v_biz text;
begin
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
drop trigger if exists app_error_admin_alert on drillrig.app_error;
create trigger app_error_admin_alert after insert or update of times on drillrig.app_error for each row execute function drillrig.admin_alert_error();

/** As in 0049, with "old": the error is fixed, this phone only has an older version. */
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
            'old', bool_and(drillrig.error_old(a.sig, a.version)), 'fixed_in', (select f.version from drillrig.app_error_fixed f where f.sig = a.sig),
            'who', (select jsonb_agg(w.y) from (
                select jsonb_build_object('name', coalesce(co.name, u.raw_user_meta_data->>'full_name', 'No business yet'), 'company_id', co.id, 'times', e.times, 'last_at', e.last_at, 'os', e.os, 'version', e.version) as y
                from drillrig.app_error e join auth.users u on u.id = e.user_id
                left join lateral (select c.id, c.name from drillrig.member m join drillrig.company c on c.id = m.company_id
                                   where m.user_id = e.user_id and m.status = 'active' order by (m.role = 'owner') desc, m.created_at limit 1) co on true
                where e.sig = a.sig order by e.last_at desc limit 20) w)) as x
        from drillrig.app_error a group by a.sig order by max(a.last_at) desc limit 200) g), '[]'::jsonb);
end;
$$;

/** Fixed: off the list ('' = all of them). p_version = where it is fixed; people who had it badly hear it there, once. */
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
    delete from drillrig.app_error a where a.sig = p_sig or p_sig = '';
    get diagnostics v_n = row_count;
    return v_n;
end;
$$;

/** Asked by the app when it opens: was a problem of this person fixed, and is the fixed version on this phone? True only once. */
create or replace function public.drillrig_my_fixed(p_version text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
    if auth.uid() is null or drillrig.ver(p_version) is null then return false; end if;
    delete from drillrig.app_error_had h where h.user_id = auth.uid() and drillrig.ver(h.version) <= drillrig.ver(p_version) and h.at > now() - interval '30 days';
    get diagnostics v_n = row_count;
    return v_n > 0;
end;
$$;

/** 9 PM: errors of today that are still open are counted too. */
create or replace function drillrig.day_numbers()
returns jsonb language sql stable security definer set search_path = '' as $$
    select drillrig.span_numbers(drillrig.india_day(), drillrig.india_day()) || jsonb_build_object(
        'payments', (select count(*) from drillrig.payment y where y.status = 'pending'),
        'testers', (select count(*) from drillrig.tester y where y.answer = 'yes' and y.added_at is null),
        'errors', (select count(distinct e.sig) from drillrig.app_error e where (e.last_at at time zone 'Asia/Kolkata')::date = drillrig.india_day() and not drillrig.error_old(e.sig, e.version)),
        'stopped', (select count(*) from drillrig.stopped_businesses(drillrig.india_day(), drillrig.india_day())));
$$;

revoke all on function drillrig.ver(text), drillrig.error_old(text, text), drillrig.admin_tell(text, text, jsonb, boolean), drillrig.admin_alert_error(), drillrig.day_numbers() from public, anon, authenticated;
revoke all on function public.drillrig_admin_errors(), public.drillrig_admin_fixed_in(text, text), public.drillrig_my_fixed(text) from public, anon;
grant execute on function public.drillrig_admin_errors(), public.drillrig_admin_fixed_in(text, text), public.drillrig_my_fixed(text) to authenticated;

commit;
