-- 0056 (24 Dec 2026): help tickets: Menu > Support > Write to us. Safe to run again.
-- Needs 0010 (profile), 0038 (alert_queue, alert_ping), 0042 (admin_phones), 0046 (india_day, alert kinds), 0049 (app_error).
--  drillrig.ticket / ticket_say   one row per ticket, one row per thing said in it
--  drillrig_ticket_send()         a new ticket: 5 a day for one person; the same words sent twice are kept once
--  drillrig_tickets()             my own tickets; an owner also sees the ones of the staff of the business
--  drillrig_ticket_news()         how many of my own tickets have an answer I did not open yet
--  drillrig_ticket_more()         write more in my own ticket
--  drillrig_ticket_ok()           "Is it OK now?": yes = done, not yet = open again
--  drillrig_ticket_seen()         I opened it
--  drillrig_admin_tickets() / _ticket() / _ticket_answer() / _ticket_state()   the super admin's page
-- Kept with a ticket: what the person wrote, page, app version, kind of phone. Never a customer, a bill or an amount.
begin;

create table if not exists drillrig.ticket (
    id          bigint generated always as identity primary key,
    user_id     uuid not null references auth.users(id) on delete cascade,
    company_id  uuid references drillrig.company(id) on delete cascade,
    kind        text not null check (kind in ('problem', 'idea', 'question')),
    state       text not null default 'new' check (state in ('new', 'looking', 'done')),
    page        text not null default '' check (length(page) <= 40),
    version     text not null default '' check (length(version) <= 20),
    os          text not null default '' check (length(os) <= 30),
    made_at     timestamptz not null default now(),
    last_at     timestamptz not null default now(),   -- the last thing said
    last_admin  boolean not null default false,       -- by us (true) or by the person
    seen_at     timestamptz,                          -- the person opened our last answer
    ok          boolean                               -- their answer to "Is it OK now?"
);
create index if not exists ticket_user_idx on drillrig.ticket (user_id, id desc);
create index if not exists ticket_company_idx on drillrig.ticket (company_id, id desc);
create index if not exists ticket_open_idx on drillrig.ticket (last_at desc) where state <> 'done';

create table if not exists drillrig.ticket_say (
    id          bigint generated always as identity primary key,
    ticket_id   bigint not null references drillrig.ticket(id) on delete cascade,
    by_admin    boolean not null default false,
    text        text not null check (char_length(text) between 1 and 1000),
    at          timestamptz not null default now()
);
create index if not exists ticket_say_ticket_idx on drillrig.ticket_say (ticket_id, id);

alter table drillrig.ticket enable row level security;     -- no policies: only through the functions below
alter table drillrig.ticket_say enable row level security;
revoke all on drillrig.ticket, drillrig.ticket_say from public, anon, authenticated;

alter table drillrig.alert_queue drop constraint if exists alert_queue_kind_check;
alter table drillrig.alert_queue add constraint alert_queue_kind_check check (kind in ('bill', 'paid', 'ask', 'joined', 'answer', 'tester', 'store', 'day', 'refer', 'today', 'notice', 'ticket', 'ticket_answer'));

/** What was typed, as it is kept: no control letters, new lines stay (two together at most). */
create or replace function drillrig.ticket_text(p_text text)
returns text language plpgsql immutable set search_path = '' as $$
declare v text := replace(coalesce(p_text, ''), E'\r', '');
begin
    v := regexp_replace(v, E'[\\x01-\\x08\\x0B\\x0C\\x0E-\\x1F]', '', 'g');
    v := btrim(regexp_replace(v, E'\n{3,}', E'\n\n', 'g'), E' \n\t');
    if char_length(v) < 3 then raise exception 'Write a few words first.'; end if;
    if char_length(v) > 1000 then raise exception 'It can have up to 1,000 letters.'; end if;
    return v;
end;
$$;

/** Phone message to the super admin's phones. step: new, more, not_yet. */
create or replace function drillrig.ticket_tell_admin(p_id bigint, p_step text)
returns void language plpgsql security definer set search_path = '' as $$
begin
    insert into drillrig.alert_queue (company_id, kind, only_to, data)
    select distinct on (a.user_id) a.company_id, 'ticket', a.user_id,
           jsonb_build_object('id', t.id, 'kind', t.kind, 'step', p_step, 'business', left(coalesce(c.name, 'No business yet'), 60),
                              'text', (select left(s.text, 120) from drillrig.ticket_say s where s.ticket_id = t.id and not s.by_admin order by s.id desc limit 1))
    from drillrig.admin_phones() a, drillrig.ticket t left join drillrig.company c on c.id = t.company_id
    where t.id = p_id order by a.user_id, a.id desc;
    if found then perform drillrig.alert_ping(); end if;
end;
$$;

/** p: { kind, text, page, version, os, company }. Returns { ok, id }. */
create or replace function public.drillrig_ticket_send(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_text text; v_kind text := p->>'kind'; v_co uuid; v_id bigint;
begin
    if v_uid is null then raise exception 'Sign in first.'; end if;
    if v_kind is null or v_kind not in ('problem', 'idea', 'question') then raise exception 'Choose Problem, Idea or Question.'; end if;
    v_text := drillrig.ticket_text(p->>'text');
    perform pg_advisory_xact_lock(hashtext('drillrig.ticket' || v_uid::text)); -- two quick taps go one after the other
    -- The answer to the phone got lost (weak signal) and the person taps Send again: the same ticket.
    select t.id into v_id from drillrig.ticket t
    where t.user_id = v_uid and t.kind = v_kind and t.made_at > now() - interval '1 day'
      and (select s.text from drillrig.ticket_say s where s.ticket_id = t.id order by s.id limit 1) = v_text
    order by t.id desc limit 1;
    if v_id is not null then return jsonb_build_object('ok', true, 'id', v_id, 'again', true); end if;
    if (select count(*) from drillrig.ticket t where t.user_id = v_uid and (t.made_at at time zone 'Asia/Kolkata')::date = drillrig.india_day()) >= 5 then
        raise exception 'You sent 5 today. Write more in one of them, or message us on WhatsApp.';
    end if;
    -- The business open on the phone, only when this person works there.
    select m.company_id into v_co from drillrig.member m
    where m.user_id = v_uid and m.status = 'active'
    order by (m.company_id::text = p->>'company') desc nulls last, (m.role = 'owner') desc, m.created_at limit 1;
    insert into drillrig.ticket (user_id, company_id, kind, page, version, os)
    values (v_uid, v_co, v_kind, left(coalesce(p->>'page', ''), 40), left(coalesce(p->>'version', ''), 20), left(coalesce(p->>'os', ''), 30))
    returning id into v_id;
    insert into drillrig.ticket_say (ticket_id, text) values (v_id, v_text);
    perform drillrig.ticket_tell_admin(v_id, 'new');
    return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

create or replace function drillrig.ticket_says(p_id bigint)
returns jsonb language sql stable security definer set search_path = '' as $$
    select coalesce(jsonb_agg(jsonb_build_object('us', s.by_admin, 'text', s.text, 'at', s.at) order by s.id), '[]'::jsonb)
    from drillrig.ticket_say s where s.ticket_id = p_id;
$$;

/** My tickets, the last one first (50). An owner also gets the ones of the staff of p_company. */
create or replace function public.drillrig_tickets(p_company uuid default null)
returns jsonb language sql stable security definer set search_path = '' as $$
    select coalesce(jsonb_agg(x.j order by x.last_at desc), '[]'::jsonb) from (
        select t.last_at, jsonb_build_object('id', t.id, 'kind', t.kind, 'state', t.state, 'made_at', t.made_at, 'last_at', t.last_at, 'ok', t.ok,
                'mine', t.user_id = auth.uid(), 'by', case when t.user_id = auth.uid() then null else drillrig.member_name(t.company_id, t.user_id) end,
                'answered', t.last_admin, 'news', t.user_id = auth.uid() and t.last_admin and t.seen_at is null,
                'says', drillrig.ticket_says(t.id)) as j
        from drillrig.ticket t
        where auth.uid() is not null and (t.user_id = auth.uid()
           or (t.company_id = p_company and exists (select 1 from drillrig.member m where m.company_id = p_company and m.user_id = auth.uid() and m.role = 'owner' and m.status = 'active')))
        order by t.last_at desc limit 50) x;
$$;

create or replace function public.drillrig_ticket_news()
returns integer language sql stable security definer set search_path = '' as $$
    select count(*)::integer from drillrig.ticket t where t.user_id = auth.uid() and t.last_admin and t.seen_at is null;
$$;

create or replace function public.drillrig_ticket_seen(p_id bigint)
returns void language sql security definer set search_path = '' as $$
    update drillrig.ticket set seen_at = now() where id = p_id and user_id = auth.uid() and last_admin and seen_at is null;
$$;

/** The person says something in their own ticket: it is open again and we are told (once until we answer). */
create or replace function drillrig.ticket_person_says(p_id bigint, p_text text, p_step text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare t drillrig.ticket; v_tell boolean;
begin
    if auth.uid() is null then raise exception 'Sign in first.'; end if;
    select * into t from drillrig.ticket where id = p_id and user_id = auth.uid() for update;
    if not found then raise exception 'This ticket is not there any more.'; end if;
    -- The same words twice in a row: a second tap.
    if not t.last_admin and (select s.text from drillrig.ticket_say s where s.ticket_id = p_id order by s.id desc limit 1) = p_text then return jsonb_build_object('ok', true, 'again', true); end if;
    if (select count(*) from drillrig.ticket_say s where s.ticket_id = p_id and not s.by_admin and s.at > now() - interval '1 day') >= 20 then
        raise exception 'That is a lot for one day. Please message us on WhatsApp.';
    end if;
    insert into drillrig.ticket_say (ticket_id, text) values (p_id, p_text);
    v_tell := p_step <> 'yes' and (t.last_admin or t.state = 'done');
    update drillrig.ticket set last_at = now(), last_admin = false, seen_at = null,
        ok = case p_step when 'yes' then true when 'not_yet' then false else null end,
        state = case when p_step = 'yes' then 'done' when v_tell then 'new' else t.state end
    where id = p_id;
    if v_tell then perform drillrig.ticket_tell_admin(p_id, p_step); end if;
    return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.drillrig_ticket_more(p_id bigint, p_text text)
returns jsonb language sql security definer set search_path = '' as $$
    select drillrig.ticket_person_says(p_id, drillrig.ticket_text(p_text), 'more');
$$;

create or replace function public.drillrig_ticket_ok(p_id bigint, p_ok boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
    if p_ok is null then raise exception 'Tap Yes or Not yet.'; end if;
    -- Only after our answer; a second tap changes nothing.
    if not exists (select 1 from drillrig.ticket t where t.id = p_id and t.user_id = auth.uid() and t.last_admin) then return jsonb_build_object('ok', true, 'again', true); end if;
    return drillrig.ticket_person_says(p_id, case when p_ok then 'Yes, it is OK now. Thank you.' else 'Not yet.' end, case when p_ok then 'yes' else 'not_yet' end);
end;
$$;

-- ---------------------------------------------------------------------------
-- The super admin
-- ---------------------------------------------------------------------------

create or replace function drillrig.ticket_row(t drillrig.ticket)
returns jsonb language sql stable security definer set search_path = '' as $$
    select jsonb_build_object('id', t.id, 'kind', t.kind, 'state', t.state, 'made_at', t.made_at, 'last_at', t.last_at, 'answered', t.last_admin, 'ok', t.ok,
        'page', t.page, 'version', t.version, 'os', t.os, 'company_id', t.company_id,
        'business', coalesce((select c.name from drillrig.company c where c.id = t.company_id), 'No business yet'),
        'name', (select coalesce(nullif(u.raw_user_meta_data->>'full_name', ''), split_part(u.email, '@', 1)) from auth.users u where u.id = t.user_id),
        'role', (select m.role from drillrig.member m where m.company_id = t.company_id and m.user_id = t.user_id and m.status = 'active'),
        'text', (select s.text from drillrig.ticket_say s where s.ticket_id = t.id order by s.id limit 1));
$$;

/** Every open ticket and the last 200 done ones, with the true numbers of each state. */
create or replace function public.drillrig_admin_tickets()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
    perform drillrig.require_admin();
    return jsonb_build_object(
        'new', (select count(*) from drillrig.ticket where state = 'new'),
        'looking', (select count(*) from drillrig.ticket where state = 'looking'),
        'done', (select count(*) from drillrig.ticket where state = 'done'),
        'phones', (select count(*) from drillrig.admin_phones()),
        'rows', coalesce((select jsonb_agg(drillrig.ticket_row(t) order by t.last_at desc) from (
            (select * from drillrig.ticket where state <> 'done' order by last_at desc limit 500)
            union all (select * from drillrig.ticket where state = 'done' order by last_at desc limit 200)) t), '[]'::jsonb));
end;
$$;

create or replace function public.drillrig_admin_ticket(p_id bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare t drillrig.ticket;
begin
    perform drillrig.require_admin();
    select * into t from drillrig.ticket where id = p_id;
    if not found then raise exception 'This ticket is not there any more.'; end if;
    return drillrig.ticket_row(t) || jsonb_build_object('says', drillrig.ticket_says(t.id),
        'phone', (select f.phone from drillrig.profile f where f.user_id = t.user_id),
        'bills', (select count(*) from drillrig.record r where r.company_id = t.company_id and r.kind = 'bill' and not r.deleted),
        'errors', (select jsonb_build_object('count', count(*), 'message', (array_agg(a.message order by a.last_at desc))[1], 'last_at', max(a.last_at))
                   from drillrig.app_error a where a.user_id = t.user_id and a.last_at > now() - interval '7 days'));
end;
$$;

create or replace function public.drillrig_admin_ticket_answer(p_id bigint, p_text text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare t drillrig.ticket; v_text text; v_told integer := 0;
begin
    perform drillrig.require_admin();
    v_text := drillrig.ticket_text(p_text);
    select * into t from drillrig.ticket where id = p_id for update;
    if not found then raise exception 'This ticket is not there any more.'; end if;
    if t.last_admin and (select s.text from drillrig.ticket_say s where s.ticket_id = p_id order by s.id desc limit 1) = v_text then return jsonb_build_object('ok', true, 'again', true); end if;
    insert into drillrig.ticket_say (ticket_id, by_admin, text) values (p_id, true, v_text);
    update drillrig.ticket set last_at = now(), last_admin = true, seen_at = null, ok = null, state = case when t.state = 'new' then 'looking' else t.state end where id = p_id;
    -- One phone message to the person who asked, when Phone alerts are on.
    insert into drillrig.alert_queue (company_id, kind, only_to, data)
    select s.company_id, 'ticket_answer', s.user_id, jsonb_build_object('id', p_id, 'kind', t.kind, 'text', left(v_text, 160))
    from drillrig.push_sub s join drillrig.member m on m.company_id = s.company_id and m.user_id = s.user_id and m.status = 'active'
    where s.user_id = t.user_id and s.fails < 10 order by s.updated_at desc limit 1;
    get diagnostics v_told = row_count;
    if v_told > 0 then perform drillrig.alert_ping(); end if;
    perform drillrig.admin_note('ticket_answer', t.company_id, 'T-' || p_id, '{}'::jsonb);
    return jsonb_build_object('ok', true, 'told', v_told);
end;
$$;

create or replace function public.drillrig_admin_ticket_state(p_id bigint, p_state text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
    perform drillrig.require_admin();
    if p_state is null or p_state not in ('new', 'looking', 'done') then raise exception 'Choose New, Looking or Done.'; end if;
    update drillrig.ticket set state = p_state where id = p_id;
    if not found then raise exception 'This ticket is not there any more.'; end if;
    return jsonb_build_object('ok', true);
end;
$$;

revoke all on function drillrig.ticket_text(text) from public, anon, authenticated;
revoke all on function drillrig.ticket_tell_admin(bigint, text) from public, anon, authenticated;
revoke all on function drillrig.ticket_says(bigint) from public, anon, authenticated;
revoke all on function drillrig.ticket_person_says(bigint, text, text) from public, anon, authenticated;
revoke all on function drillrig.ticket_row(drillrig.ticket) from public, anon, authenticated;
revoke all on function public.drillrig_ticket_send(jsonb) from public, anon;
revoke all on function public.drillrig_tickets(uuid) from public, anon;
revoke all on function public.drillrig_ticket_news() from public, anon;
revoke all on function public.drillrig_ticket_seen(bigint) from public, anon;
revoke all on function public.drillrig_ticket_more(bigint, text) from public, anon;
revoke all on function public.drillrig_ticket_ok(bigint, boolean) from public, anon;
revoke all on function public.drillrig_admin_tickets() from public, anon;
revoke all on function public.drillrig_admin_ticket(bigint) from public, anon;
revoke all on function public.drillrig_admin_ticket_answer(bigint, text) from public, anon;
revoke all on function public.drillrig_admin_ticket_state(bigint, text) from public, anon;
grant execute on function public.drillrig_ticket_send(jsonb) to authenticated;
grant execute on function public.drillrig_tickets(uuid) to authenticated;
grant execute on function public.drillrig_ticket_news() to authenticated;
grant execute on function public.drillrig_ticket_seen(bigint) to authenticated;
grant execute on function public.drillrig_ticket_more(bigint, text) to authenticated;
grant execute on function public.drillrig_ticket_ok(bigint, boolean) to authenticated;
grant execute on function public.drillrig_admin_tickets() to authenticated;
grant execute on function public.drillrig_admin_ticket(bigint) to authenticated;
grant execute on function public.drillrig_admin_ticket_answer(bigint, text) to authenticated;
grant execute on function public.drillrig_admin_ticket_state(bigint, text) to authenticated;

commit;
