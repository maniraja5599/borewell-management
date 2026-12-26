-- DrillRig 0073 (26 Dec 2026, the owner's pick A): customers ask for a bore by themselves. Safe to run again. Needs 0061 and 0068.
--  Every business can make one own link, drillrig.in/b/?murugan-borewells. The customer needs no app and no sign-in: name, mobile,
--  village, new bore or re-bore, when. No price is shown. The owner gets a phone message, calls, and says Accept or No.
--    drillrig.book_link      the link of a business: its short name, and on / off
--    drillrig.book_request   what customers sent. Only that business sees it. Answered ones go away after 60 days
--    drillrig.book_block     mobile numbers this business does not want to hear from (the sender is not told)
--  Accept writes a normal booking in the app (kind 'booking'); here the request is only marked.
--  Against junk: 3 a day from one mobile number to one business, 6 a day to all, 30 a day for one link.
--  A customer never sees another customer, a bill or the calendar.
begin;

create table if not exists drillrig.book_link (
    company_id  uuid primary key references drillrig.company(id) on delete cascade,
    slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) between 2 and 40),
    is_on       boolean not null default true,
    made_at     timestamptz not null default now()
);
create table if not exists drillrig.book_request (
    id          uuid primary key default gen_random_uuid(),
    company_id  uuid not null references drillrig.company(id) on delete cascade,
    name        text not null check (length(name) between 1 and 60),
    phone       text not null check (phone ~ '^[6-9][0-9]{9}$'),
    village     text not null check (length(village) between 1 and 60),
    lat         numeric(8, 5),
    lng         numeric(8, 5),
    job         text not null check (job in ('new', 'rebore')),
    time_text   text not null check (time_text in ('week', 'month', 'asking')),
    state       text not null default 'new' check (state in ('new', 'yes', 'no')),
    booking_id  text check (length(booking_id) <= 120),
    made_at     timestamptz not null default now(),
    done_at     timestamptz,
    done_by     uuid
);
create index if not exists book_request_company on drillrig.book_request (company_id, state, made_at desc);
create index if not exists book_request_phone on drillrig.book_request (phone, made_at desc);
create table if not exists drillrig.book_block (
    company_id  uuid not null references drillrig.company(id) on delete cascade,
    phone       text not null,
    made_at     timestamptz not null default now(),
    primary key (company_id, phone)
);
alter table drillrig.book_link enable row level security; -- no policies: only through the functions below
alter table drillrig.book_request enable row level security;
alter table drillrig.book_block enable row level security;
revoke all on drillrig.book_link, drillrig.book_request, drillrig.book_block from public, anon, authenticated;

/** "+91 98765 43210", "098765 43210" → 9876543210; null when it is not an Indian mobile. */
create or replace function drillrig.book_phone(p text)
returns text language sql immutable set search_path = '' as $$
    select case when d ~ '^[6-9][0-9]{9}$' then d when d ~ '^91[6-9][0-9]{9}$' then right(d, 10) when d ~ '^0[6-9][0-9]{9}$' then right(d, 10) end
    from (select regexp_replace(coalesce(p, ''), '\D', '', 'g') d) x;
$$;
/** One line of text: no control signs, no < >, spaces made single. */
create or replace function drillrig.book_text(p text, p_max integer)
returns text language sql immutable set search_path = '' as $$
    select left(trim(regexp_replace(regexp_replace(coalesce(p, ''), '[<>[:cntrl:]]', ' ', 'g'), '\s+', ' ', 'g')), p_max);
$$;
/** What the page shows: the company's name and address, and the number on its bills. */
create or replace function drillrig.book_card(p_company uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
    select jsonb_build_object(
        'name', left(coalesce(nullif(trim(b.data->>'companyName'), ''), c.name), 80),
        'place', nullif(drillrig.book_text(b.data->>'address', 120), ''),
        'phone', drillrig.book_phone(split_part(regexp_replace(coalesce(b.data->>'phones', ''), '[/;|]', ',', 'g'), ',', 1)))
    from drillrig.company c left join drillrig.record b on b.company_id = c.id and b.kind = 'setting' and b.id = 'brand' and not b.deleted
    where c.id = p_company;
$$;
/** Owner, or office staff who make bills. */
create or replace function drillrig.can_requests(p_company uuid)
returns boolean language sql stable security definer set search_path = '' as $$
    select coalesce(drillrig.my_role(p_company) = 'owner' or (drillrig.my_role(p_company) = 'office' and drillrig.perm(p_company, 'bills')), false);
$$;

-- ---------------------------------------------------------------------------
-- The customer (nobody is signed in)
-- ---------------------------------------------------------------------------

/** The page of a link: { ok, found, name, place, on, phone }. The number is told only when nothing can be sent, so they can call. */
create or replace function public.drillrig_book_page(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare l drillrig.book_link; v_card jsonb; v_on boolean;
begin
    select * into l from drillrig.book_link x where x.slug = lower(left(coalesce(p_slug, ''), 60));
    if not found then return jsonb_build_object('ok', true, 'found', false); end if;
    v_card := drillrig.book_card(l.company_id);
    v_on := l.is_on and drillrig.company_active(l.company_id);
    return jsonb_build_object('ok', true, 'found', true, 'name', v_card->>'name', 'place', v_card->>'place', 'on', v_on, 'phone', case when not v_on then v_card->>'phone' end);
end;
$$;

/** One request. p = { name, phone, village, lat, lng, job, when }. Answer: { ok, name, phone } or { ok: false, error }. */
create or replace function public.drillrig_book_send(p_slug text, p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
    l drillrig.book_link; v_name text; v_phone text; v_village text; v_job text; v_when text; v_lat numeric; v_lng numeric; v_card jsonb; v_id uuid; v_day integer;
begin
    if p is null or jsonb_typeof(p) <> 'object' or pg_column_size(p) > 4000 then return jsonb_build_object('ok', false, 'error', 'Something went wrong. Open the link again.'); end if;
    select * into l from drillrig.book_link x where x.slug = lower(left(coalesce(p_slug, ''), 60));
    if not found then return jsonb_build_object('ok', false, 'error', 'This link is wrong or old.'); end if;
    v_card := drillrig.book_card(l.company_id);
    if not l.is_on or not drillrig.company_active(l.company_id) then
        return jsonb_build_object('ok', false, 'off', true, 'phone', v_card->>'phone', 'error', 'They do not take requests here now. Please call them.');
    end if;
    v_name := drillrig.book_text(p->>'name', 60); v_village := drillrig.book_text(p->>'village', 60); v_phone := drillrig.book_phone(p->>'phone');
    v_job := case when p->>'job' = 'rebore' then 'rebore' else 'new' end;
    v_when := case when p->>'when' in ('week', 'month', 'asking') then p->>'when' else 'asking' end;
    if v_name = '' then return jsonb_build_object('ok', false, 'field', 'name', 'error', 'Type your name.'); end if;
    if v_phone is null then return jsonb_build_object('ok', false, 'field', 'phone', 'error', 'Enter a 10-digit mobile number starting with 6, 7, 8 or 9.'); end if;
    if v_village = '' then return jsonb_build_object('ok', false, 'field', 'village', 'error', 'Type the village or place.'); end if;
    if jsonb_typeof(p->'lat') = 'number' and jsonb_typeof(p->'lng') = 'number' and abs((p->>'lat')::numeric) <= 90 and abs((p->>'lng')::numeric) <= 180 then
        v_lat := round((p->>'lat')::numeric, 5); v_lng := round((p->>'lng')::numeric, 5);
    end if;

    -- A box no person sees: only a machine fills it. It hears "sent".
    if drillrig.book_text(p->>'website', 60) <> '' then return jsonb_build_object('ok', true, 'name', v_card->>'name', 'phone', v_card->>'phone'); end if;
    -- A blocked number gets the same answer as everybody: it is not told.
    if exists (select 1 from drillrig.book_block b where b.company_id = l.company_id and b.phone = v_phone) then
        return jsonb_build_object('ok', true, 'name', v_card->>'name', 'phone', v_card->>'phone');
    end if;
    perform pg_advisory_xact_lock(hashtext('book:' || l.company_id)); -- one after the other: the limits hold
    -- A second tap, or the page opened again: the same request with the newest words, not one more.
    select r.id into v_id from drillrig.book_request r where r.company_id = l.company_id and r.phone = v_phone and r.state = 'new' and r.made_at > now() - interval '1 day' and lower(r.village) = lower(v_village) and r.job = v_job limit 1;
    if v_id is not null then
        update drillrig.book_request r set name = v_name, time_text = v_when, lat = coalesce(v_lat, r.lat), lng = coalesce(v_lng, r.lng) where r.id = v_id;
        return jsonb_build_object('ok', true, 'name', v_card->>'name', 'phone', v_card->>'phone');
    end if;
    select count(*) into v_day from drillrig.book_request r where r.company_id = l.company_id and r.made_at > now() - interval '1 day';
    if v_day >= 30 or (select count(*) from drillrig.book_request r where r.phone = v_phone and r.company_id = l.company_id and r.made_at > now() - interval '1 day') >= 3
        or (select count(*) from drillrig.book_request r where r.phone = v_phone and r.made_at > now() - interval '1 day') >= 6 then
        return jsonb_build_object('ok', false, 'phone', v_card->>'phone', 'error', 'Many requests came today. Please call them.');
    end if;
    delete from drillrig.book_request r where r.company_id = l.company_id and ((r.state <> 'new' and r.done_at < now() - interval '60 days') or r.made_at < now() - interval '180 days');
    insert into drillrig.book_request (company_id, name, phone, village, lat, lng, job, time_text) values (l.company_id, v_name, v_phone, v_village, v_lat, v_lng, v_job, v_when);
    begin -- the owner's phone, the same switch as "Ask the owner". After 10 a day only the app shows them. Never the mobile number.
        if v_day < 10 and drillrig.alert_wanted(l.company_id, 'ask', null) then
            insert into drillrig.alert_queue (company_id, kind, data) values (l.company_id, 'request', jsonb_build_object('name', v_name, 'village', v_village, 'job', v_job, 'when', v_when));
            perform drillrig.alert_ping();
        end if;
    exception when others then raise warning 'drillrig request alert: %', sqlerrm; end;
    return jsonb_build_object('ok', true, 'name', v_card->>'name', 'phone', v_card->>'phone');
end;
$$;

-- ---------------------------------------------------------------------------
-- The business
-- ---------------------------------------------------------------------------

/** { ok, see, link: { slug, on }, rows }: the newest first, only what waits for an answer. */
create or replace function public.drillrig_book_requests(p_company uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
    if drillrig.my_role(p_company) is null then raise exception 'not allowed' using errcode = '42501'; end if;
    if not drillrig.can_requests(p_company) then return jsonb_build_object('ok', true, 'see', false, 'link', null, 'rows', '[]'::jsonb); end if;
    return jsonb_build_object('ok', true, 'see', true,
        'link', (select jsonb_build_object('slug', l.slug, 'on', l.is_on) from drillrig.book_link l where l.company_id = p_company),
        'rows', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'phone', r.phone, 'village', r.village, 'lat', r.lat, 'lng', r.lng, 'job', r.job, 'when', r.time_text, 'at', r.made_at) order by r.made_at desc)
            from (select * from drillrig.book_request x where x.company_id = p_company and x.state = 'new' order by x.made_at desc limit 100) r), '[]'::jsonb));
end;
$$;

/** Make the link (first time), or switch it on / off. The owner only. The short name never changes: it is printed on lorries. */
create or replace function public.drillrig_book_link(p_company uuid, p_on boolean default true)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_base text; v_slug text; i integer := 1;
begin
    perform drillrig.require_owner(p_company);
    if p_on is null then raise exception 'on or off?' using errcode = '22023'; end if;
    update drillrig.book_link l set is_on = p_on where l.company_id = p_company returning l.slug into v_slug;
    if found then return jsonb_build_object('ok', true, 'slug', v_slug, 'on', p_on); end if;
    if not drillrig.company_active(p_company) then return jsonb_build_object('ok', false, 'error', 'Your plan has ended. Renew it to make the link.'); end if;
    v_base := trim(both '-' from left(trim(both '-' from regexp_replace(lower(coalesce(drillrig.book_card(p_company)->>'name', '')), '[^a-z0-9]+', '-', 'g')), 34));
    if length(v_base) < 3 then v_base := 'borewells'; end if; -- a name in Tamil letters only, or too short
    perform pg_advisory_xact_lock(700073);
    v_slug := v_base;
    while exists (select 1 from drillrig.book_link l where l.slug = v_slug) loop i := i + 1; v_slug := v_base || '-' || i; end loop;
    insert into drillrig.book_link (company_id, slug, is_on) values (p_company, v_slug, p_on) on conflict (company_id) do nothing;
    return jsonb_build_object('ok', true, 'slug', (select l.slug from drillrig.book_link l where l.company_id = p_company), 'on', p_on);
end;
$$;

/** yes = accepted (p_booking = the booking made from it), no = not this one, block = no, and never again from this number. */
create or replace function public.drillrig_book_answer(p_company uuid, p_id uuid, p_state text, p_booking text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r drillrig.book_request;
begin
    if not drillrig.can_requests(p_company) then raise exception 'not allowed' using errcode = '42501'; end if;
    if p_state is null or p_state not in ('yes', 'no', 'block') then raise exception 'yes, no or block' using errcode = '22023'; end if;
    select * into r from drillrig.book_request x where x.id = p_id and x.company_id = p_company for update;
    if not found then return jsonb_build_object('ok', false, 'error', 'This request is not there any more.'); end if;
    if r.state = 'new' then
        update drillrig.book_request x set state = case when p_state = 'yes' then 'yes' else 'no' end, booking_id = left(p_booking, 120), done_at = now(), done_by = auth.uid() where x.id = p_id;
    elsif p_state <> 'block' then
        return jsonb_build_object('ok', true, 'before', r.state); -- answered on another phone already
    end if;
    if p_state = 'block' then
        insert into drillrig.book_block (company_id, phone) values (p_company, r.phone) on conflict do nothing;
        update drillrig.book_request x set state = 'no', done_at = now(), done_by = auth.uid() where x.company_id = p_company and x.phone = r.phone and x.state = 'new';
    end if;
    return jsonb_build_object('ok', true);
end;
$$;

alter table drillrig.alert_queue drop constraint if exists alert_queue_kind_check;
alter table drillrig.alert_queue add constraint alert_queue_kind_check check (kind in ('bill', 'paid', 'ask', 'joined', 'answer', 'tester', 'store', 'day', 'refer', 'today', 'notice', 'ticket', 'ticket_answer', 'staff', 'request',
    'adm_pay', 'adm_user', 'adm_first', 'adm_error', 'adm_tester', 'adm_bill', 'adm_stopped', 'adm_fest'));

do $$
declare f regprocedure;
begin
    for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'drillrig' and p.proname in ('book_phone', 'book_text', 'book_card', 'can_requests') loop
        execute format('revoke all on function %s from public, anon, authenticated', f);
    end loop;
    for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('drillrig_book_requests', 'drillrig_book_link', 'drillrig_book_answer') loop
        execute format('revoke all on function %s from public, anon', f);
        execute format('grant execute on function %s to authenticated', f);
    end loop;
    for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('drillrig_book_page', 'drillrig_book_send') loop
        execute format('revoke all on function %s from public', f);
        execute format('grant execute on function %s to anon, authenticated', f);
    end loop;
end;
$$;
commit;
