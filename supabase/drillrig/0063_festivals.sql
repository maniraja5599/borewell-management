-- 0063 (25 Dec 2026): festival wishes by themselves at 9 AM (canvas boards 8 and 9). Safe to run again: what the super
-- admin changed stays. Needs 0047 (notices), 0062 (alert kinds, admin phones).
--  drillrig.festival               name, words, picture and the next day of each festival
--  drillrig.festival_tick()        9 AM, before the messages go: makes the wish of today, asks about a day that moves, sets the next year
--  drillrig_admin_festivals()      the list · drillrig_admin_festival_save() words, day, on or off, "the day is right", a new one
--  drillrig_admin_festival_test()  one wish only to the super admin · drillrig_admin_festival_delete() only the ones added by hand
-- A day that moves every year (ask) goes only after a yes: a wish on the wrong day is worse than none.
begin;

create table if not exists drillrig.festival (
    key         text primary key check (key ~ '^[a-z0-9-]{2,20}$'),
    pic         text not null check (pic ~ '^(f-[a-z]{2,16}|gift|star|bell|rig)$'),
    name        text not null check (char_length(name) between 2 and 40),
    title       text not null check (char_length(title) between 2 and 50),
    body        text not null default '' check (char_length(body) <= 140),
    day         date,                         -- the next one; null = date to set
    moves       boolean not null default false, -- another date every year
    ask         boolean not null default false, -- no wish without a yes
    ok_day      date,                         -- the day the super admin said yes to
    is_on       boolean not null default true,
    refer       boolean not null default true,  -- the "Refer and earn" button under it
    own         boolean not null default false, -- added by hand
    asked_on    date,
    last_day    date,
    created_at  timestamptz not null default now()
);
alter table drillrig.festival enable row level security; -- no policies: only through the functions below
revoke all on drillrig.festival from public, anon, authenticated;

insert into drillrig.festival (key, pic, name, title, body, day, moves, ask) values
    ('newyear', 'f-newyear', 'New Year', 'Happy New Year!', 'Deep water and full diaries this year. From DrillRig', '2027-01-01', false, false),
    ('pongal', 'f-pongal', 'Pongal', 'Happy Pongal!', 'Good bores and a good year to you and your family. From DrillRig', '2027-01-15', false, false),
    ('republic', 'f-flag', 'Republic Day', 'Happy Republic Day!', 'Proud to work with the people who bring water to India. From DrillRig', '2027-01-26', false, false),
    ('ramzan', 'f-ramzan', 'Ramzan', 'Eid Mubarak!', 'Peace and happiness to you and your family. From DrillRig', '2027-03-10', true, true),
    ('ugadi', 'f-ugadi', 'Ugadi', 'Happy Ugadi!', 'A new year of good water and good work to you. From DrillRig', '2027-04-07', true, true),
    ('tamilnewyear', 'f-lamp', 'Tamil New Year', 'Happy Tamil New Year!', 'Health, good bores and a good year to your family. From DrillRig', '2027-04-14', false, false),
    ('mayday', 'f-mayday', 'May Day', 'Happy May Day!', 'Thank you to every driller, helper and driver. From DrillRig', '2027-05-01', false, false),
    ('bakrid', 'f-bakrid', 'Bakrid', 'Eid Mubarak!', 'Happy Bakrid to you and your family. From DrillRig', '2027-05-17', true, true),
    ('independence', 'f-flag', 'Independence Day', 'Happy Independence Day!', 'Thank you for bringing water to every village. From DrillRig', '2027-08-15', false, false),
    ('ganesh', 'f-ganesh', 'Vinayagar Chaturthi', 'Happy Vinayagar Chaturthi!', 'May every new bore start well. From DrillRig', '2027-09-04', true, true),
    ('ayudha', 'f-ayudha', 'Ayudha Pooja', 'Happy Ayudha Pooja!', 'May your rig, tools and crew stay safe all year. From DrillRig', '2027-10-08', true, true),
    ('deepavali', 'f-deepavali', 'Deepavali', 'Happy Deepavali!', 'Light and happiness to you and your family. From DrillRig', '2027-10-28', true, true),
    ('christmas', 'f-christmas', 'Christmas', 'Merry Christmas!', 'Peace and joy to you and your family. From DrillRig', '2027-12-25', false, false)
on conflict (key) do nothing;

alter table drillrig.notice add column if not exists fest text;  -- which festival made it
alter table drillrig.notice add column if not exists link text;  -- 'refer' = a button to Refer and earn
alter table drillrig.notice drop constraint if exists notice_pic_check;
alter table drillrig.notice add constraint notice_pic_check check (pic in ('gift', 'star', 'bell', 'rig', 'trending-up') or pic ~ '^f-[a-z]{2,16}$');
alter table drillrig.notice drop constraint if exists notice_link_check;
alter table drillrig.notice add constraint notice_link_check check (link in ('refer'));
alter table drillrig.alert_queue drop constraint if exists alert_queue_kind_check;
alter table drillrig.alert_queue add constraint alert_queue_kind_check check (kind in ('bill', 'paid', 'ask', 'joined', 'answer', 'tester', 'store', 'day', 'refer', 'today', 'notice', 'ticket', 'ticket_answer', 'staff',
    'adm_pay', 'adm_user', 'adm_first', 'adm_error', 'adm_tester', 'adm_bill', 'adm_stopped', 'adm_fest'));

create or replace function public.drillrig_notice()
returns jsonb language sql stable security definer set search_path = '' as $$
    select jsonb_build_object('id', n.id, 'pic', n.pic, 'title', n.title, 'body', n.body, 'from', n.from_day, 'till', n.till_day)
        || case when n.link is null then '{}'::jsonb else jsonb_build_object('link', n.link) end
    from drillrig.notice n
    where auth.uid() is not null and n.stopped_at is null and drillrig.india_day() between n.from_day and n.till_day
      and (n.who = 'all'
        or (n.who = 'owners' and exists (select 1 from drillrig.member m where m.user_id = auth.uid() and m.role = 'owner' and m.status = 'active'))
        or (n.who in ('quiet', 'me') and auth.uid() = any (n.only_to)))
    order by n.id desc limit 1;
$$;

/** Phone messages of one notice: one line for each person with Phone alerts on. Only once for each notice. */
create or replace function drillrig.notice_tell(p_id bigint)
returns integer language plpgsql security definer set search_path = '' as $$
declare n drillrig.notice; v_told integer;
begin
    update drillrig.notice set told_at = now() where id = p_id and phone and told_at is null and stopped_at is null returning * into n;
    if not found then return 0; end if;
    insert into drillrig.alert_queue (company_id, kind, only_to, data)
    select distinct on (s.user_id) s.company_id, 'notice', s.user_id, jsonb_build_object('id', n.id, 'title', n.title, 'body', n.body, 'pic', n.pic)
    from drillrig.push_sub s
    join drillrig.member m on m.company_id = s.company_id and m.user_id = s.user_id and m.status = 'active'
    where s.fails < 10 and (case when n.who in ('quiet', 'me') then s.user_id = any (n.only_to) else s.user_id in (select p.user_id from drillrig.notice_people(n.who) p) end)
    order by s.user_id, s.updated_at desc;
    get diagnostics v_told = row_count;
    update drillrig.notice set told = v_told where id = p_id;
    if v_told > 0 then perform drillrig.alert_ping(); end if;
    return v_told;
end;
$$;

/** The wish of one festival, today and tomorrow. Null when it is made already. */
create or replace function drillrig.festival_wish(p_key text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v_id bigint;
begin
    perform pg_advisory_xact_lock(hashtext('drillrig.notice'));
    if exists (select 1 from drillrig.notice n where n.fest = p_key and n.who = 'all' and n.from_day > drillrig.india_day() - 3) then return null; end if;
    insert into drillrig.notice (pic, title, body, from_day, till_day, who, phone, fest, link)
    select f.pic, f.title, f.body, drillrig.india_day(), drillrig.india_day() + 1, 'all', true, f.key, case when f.refer then 'refer' end
    from drillrig.festival f where f.key = p_key
    returning id into v_id;
    return v_id;
end;
$$;

/** The next year: the same date, or "date to set" when it moves. Pongal is on the 14th or the 15th, so from its second year it asks too. */
create or replace function drillrig.festival_next(p_key text)
returns void language plpgsql security definer set search_path = '' as $$
declare f drillrig.festival; v date; i integer := 0;
begin
    select * into f from drillrig.festival x where x.key = p_key and x.day is not null for update;
    if not found then return; end if;
    if not f.moves then
        loop i := i + 1; v := (f.day + make_interval(years => i))::date; exit when v > drillrig.india_day(); end loop;
    end if;
    update drillrig.festival x set last_day = f.day, day = v, ok_day = null, asked_on = null, ask = x.ask or x.key = 'pongal' where x.key = p_key;
end;
$$;

create or replace function drillrig.festival_tick()
returns integer language plpgsql security definer set search_path = '' as $$
declare f drillrig.festival; t date := drillrig.india_day(); n integer := 0; v_set integer; v_ask boolean := false;
begin
    for f in select * from drillrig.festival where day <= t + 7 order by day, key for update loop
        if f.day <= t then
            if f.day = t and f.is_on and (not f.ask or f.ok_day is not distinct from f.day) then -- the wish is made only inside: an empty ok_day must never reach it
                if drillrig.festival_wish(f.key) is not null then n := n + 1; end if;
            end if;
            perform drillrig.festival_next(f.key);
        elsif f.is_on and f.ask and f.ok_day is distinct from f.day and (f.asked_on is null or (f.day - t <= 2 and f.asked_on < f.day - 2)) then
            insert into drillrig.alert_queue (company_id, kind, only_to, data)
            select distinct s.company_id, 'adm_fest', s.user_id, jsonb_build_object('id', f.key, 'name', f.name, 'day', f.day, 'left', f.day - t) from drillrig.admin_phones() s;
            update drillrig.festival set asked_on = t where key = f.key;
            v_ask := true;
        end if;
    end loop;
    -- The dates of a new year: on the 2nd of a month, until they are set.
    if extract(day from t) = 2 then
        select count(*) into v_set from drillrig.festival x where x.is_on and x.day is null and (x.last_day is null or extract(year from x.last_day) < extract(year from t));
        if v_set > 0 then
            insert into drillrig.alert_queue (company_id, kind, only_to, data)
            select distinct s.company_id, 'adm_fest', s.user_id, jsonb_build_object('id', 'set', 'n', v_set, 'year', extract(year from t)::integer) from drillrig.admin_phones() s;
            v_ask := true;
        end if;
    end if;
    if v_ask then perform drillrig.alert_ping(); end if;
    return n;
end;
$$;

/** 9 AM: first the festival wishes, then every message that starts today. A fault in a wish never stops the messages. */
create or replace function drillrig.notice_tick()
returns integer language plpgsql security definer set search_path = '' as $$
begin
    begin perform drillrig.festival_tick();
    exception when others then raise warning 'drillrig festivals: %', sqlerrm; end;
    return (select coalesce(sum(drillrig.notice_tell(n.id)), 0)::integer from drillrig.notice n
        where n.phone and n.told_at is null and n.stopped_at is null and drillrig.india_day() between n.from_day and n.till_day);
end;
$$;

create or replace function public.drillrig_admin_festivals()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
    perform drillrig.require_admin();
    return jsonb_build_object('today', drillrig.india_day(),
        'phones', (select count(*) from drillrig.notice_people('all') p where exists (select 1 from drillrig.push_sub s where s.user_id = p.user_id and s.fails < 10)),
        'rows', coalesce((select jsonb_agg(jsonb_build_object('key', f.key, 'pic', f.pic, 'name', f.name, 'title', f.title, 'body', f.body, 'day', f.day, 'ask', f.ask,
                'ok', f.ok_day is not null and f.ok_day = f.day, 'on', f.is_on, 'refer', f.refer, 'own', f.own,
                'to_set', f.is_on and f.day is null and (f.last_day is null or extract(year from f.last_day) < extract(year from drillrig.india_day())))
            order by f.day nulls last, f.name) from drillrig.festival f), '[]'::jsonb));
end;
$$;

/** { key, on } · { key, ok: '2027-03-10' } the day is right · { key, title, body, day, refer } · without key: a new one { name, pic, ask, … }. */
create or replace function public.drillrig_admin_festival_save(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare f drillrig.festival; t date := drillrig.india_day(); v_hour integer := extract(hour from now() at time zone 'Asia/Kolkata'); v_day date; v_told integer := 0; v_new boolean := p->>'key' is null; v_id bigint;
begin
    perform drillrig.require_admin();
    perform pg_advisory_xact_lock(hashtext('drillrig.notice'));
    if v_new then
        f.key := 'own-' || substr(md5(random()::text || clock_timestamp()::text), 1, 10); f.own := true; f.is_on := true; f.refer := true; f.ask := false; f.moves := false; f.body := ''; f.created_at := now();
        f.name := left(trim(regexp_replace(coalesce(p->>'name', ''), '\s+', ' ', 'g')), 40);
        if char_length(f.name) < 2 then raise exception 'Type the name of the festival.'; end if;
        if exists (select 1 from drillrig.festival x where lower(x.name) = lower(f.name)) then raise exception '% is there already.', f.name; end if;
        if (select count(*) from drillrig.festival) >= 60 then raise exception 'There are too many festivals.'; end if;
        f.pic := case when p->>'pic' ~ '^(f-[a-z]{2,16}|gift|star|bell|rig)$' then p->>'pic' else 'gift' end;
        f.ask := coalesce((p->>'ask')::boolean, false); f.moves := f.ask;
        if p->>'day' is null then raise exception 'Pick the day.'; end if;
    else
        select * into f from drillrig.festival x where x.key = p->>'key' for update;
        if not found then raise exception 'This festival is not there any more.'; end if;
    end if;
    if p ? 'title' then f.title := trim(regexp_replace(coalesce(p->>'title', ''), '\s+', ' ', 'g')); end if;
    if p ? 'body' then f.body := trim(regexp_replace(coalesce(p->>'body', ''), '\s+', ' ', 'g')); end if;
    if char_length(coalesce(f.title, '')) not between 2 and 50 then raise exception 'Type a title (up to 50 letters).'; end if;
    if char_length(f.body) > 140 then raise exception 'The message can have up to 140 letters.'; end if;
    if p ? 'refer' then f.refer := coalesce((p->>'refer')::boolean, false); end if;
    if p ? 'on' then f.is_on := coalesce((p->>'on')::boolean, false); end if;
    if nullif(p->>'day', '') is not null or nullif(p->>'ok', '') is not null then
        begin v_day := coalesce(nullif(p->>'ok', ''), p->>'day')::date; exception when others then raise exception 'Pick the day.'; end;
        if p ? 'ok' and v_day is distinct from f.day then raise exception 'The day has changed. Look at it again.'; end if;
        if v_new or p ? 'ok' or v_day is distinct from f.day then -- a day typed by the super admin is a yes too
            if v_day < t then raise exception 'That day is already over.'; end if;
            if v_day = t and v_hour >= 21 then raise exception 'It is too late for today.'; end if;
            if v_day > t + 400 then raise exception 'Pick a day in the next 12 months.'; end if;
            f.day := v_day; f.ok_day := v_day; f.asked_on := null;
        end if;
    end if;
    insert into drillrig.festival select f.*
    on conflict (key) do update set title = excluded.title, body = excluded.body, day = excluded.day, ok_day = excluded.ok_day, is_on = excluded.is_on, refer = excluded.refer, asked_on = excluded.asked_on;
    -- Said yes on the day itself, after 9 AM: it goes now.
    if f.is_on and f.day = t and v_hour between 9 and 20 and (not f.ask or f.ok_day is not distinct from f.day) then
        v_id := drillrig.festival_wish(f.key);
        if v_id is not null then v_told := drillrig.notice_tell(v_id); end if;
        perform drillrig.festival_next(f.key);
    end if;
    perform drillrig.admin_note('festival_save', null, f.name, p - 'key');
    return public.drillrig_admin_festivals() || jsonb_build_object('key', f.key, 'sent', v_id is not null, 'told', v_told);
end;
$$;

create or replace function public.drillrig_admin_festival_delete(p_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_name text;
begin
    perform drillrig.require_admin();
    delete from drillrig.festival f where f.key = p_key and f.own returning f.name into v_name;
    if not found then raise exception 'Only a festival you added can be deleted. Turn it off instead.'; end if;
    perform drillrig.admin_note('festival_delete', null, v_name, '{}'::jsonb);
    return public.drillrig_admin_festivals();
end;
$$;

/** The wish as it is saved now, only to the one who asks: on top of the app and on their phone. */
create or replace function public.drillrig_admin_festival_test(p_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id bigint;
begin
    perform drillrig.require_admin();
    update drillrig.notice set stopped_at = now() where who = 'me' and fest is not null and stopped_at is null and auth.uid() = any (only_to); -- the test before
    insert into drillrig.notice (pic, title, body, from_day, till_day, who, only_to, phone, fest, link)
    select f.pic, f.title, f.body, drillrig.india_day(), drillrig.india_day(), 'me', array[auth.uid()], true, f.key, case when f.refer then 'refer' end
    from drillrig.festival f where f.key = p_key
    returning id into v_id;
    if v_id is null then raise exception 'This festival is not there any more.'; end if;
    return jsonb_build_object('told', drillrig.notice_tell(v_id));
end;
$$;

do $$
declare f regprocedure;
begin
    for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'drillrig' and p.proname in ('notice_tell', 'notice_tick', 'festival_wish', 'festival_next', 'festival_tick') loop
        execute format('revoke all on function %s from public, anon, authenticated', f);
    end loop;
    for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname in ('drillrig_notice', 'drillrig_admin_festivals', 'drillrig_admin_festival_save', 'drillrig_admin_festival_delete', 'drillrig_admin_festival_test') loop
        execute format('revoke all on function %s from public, anon', f);
        execute format('grant execute on function %s to authenticated', f);
    end loop;
end;
$$;

commit;
