-- 0046 (23 Dec 2026): a wish or message from the super admin, one line at the top of the app. Safe to run again.
-- Needs 0024 (device), 0034 (push_sub), 0038 (alert_queue, alert_ping), 0040 (usage_day), 0044 (alert kinds).
--  drillrig_notice()               the message for the signed-in person now, or null
--  drillrig_admin_notices()        what was sent, and how many people each choice reaches
--  drillrig_admin_notice_send()    a new message; it takes the place of an older one on the same days
--  drillrig_admin_notice_stop()    take it off every phone
--  drillrig.notice_tick()          9 AM: phone messages for the ones that start today
begin;

create table if not exists drillrig.notice (
    id          bigint generated always as identity primary key,
    pic         text not null check (pic in ('gift', 'star', 'bell', 'rig', 'trending-up')),
    title       text not null check (char_length(title) between 2 and 50),
    body        text not null default '' check (char_length(body) <= 140),
    from_day    date not null,
    till_day    date not null,
    who         text not null check (who in ('all', 'owners', 'quiet')),
    only_to     uuid[],                       -- 'quiet': the people who were not using it when this was sent
    phone       boolean not null default false,
    told_at     timestamptz,                  -- phone message went out
    told        integer not null default 0,
    stopped_at  timestamptz,
    created_at  timestamptz not null default now(),
    check (till_day >= from_day)
);
create index if not exists notice_days_idx on drillrig.notice (till_day, id desc) where stopped_at is null;
alter table drillrig.notice enable row level security; -- no policies: only through the functions below
revoke all on drillrig.notice from public, anon, authenticated;

create or replace function drillrig.india_day()
returns date language sql stable set search_path = '' as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

/** Everyone in a business; the owners only; or people who did not open the app for 7 days. */
create or replace function drillrig.notice_people(p_who text)
returns table (user_id uuid) language sql stable security definer set search_path = '' as $$
    select distinct m.user_id from drillrig.member m
    where m.status = 'active'
      and (p_who <> 'owners' or m.role = 'owner')
      and (p_who <> 'quiet' or not (
            exists (select 1 from drillrig.device d where d.user_id = m.user_id and d.last_seen > now() - interval '7 days')
         or exists (select 1 from drillrig.usage_day y where y.user_id = m.user_id and y.last_at > now() - interval '7 days')));
$$;

create or replace function public.drillrig_notice()
returns jsonb language sql stable security definer set search_path = '' as $$
    select jsonb_build_object('id', n.id, 'pic', n.pic, 'title', n.title, 'body', n.body, 'from', n.from_day, 'till', n.till_day)
    from drillrig.notice n
    where auth.uid() is not null and n.stopped_at is null and drillrig.india_day() between n.from_day and n.till_day
      and (n.who = 'all'
        or (n.who = 'owners' and exists (select 1 from drillrig.member m where m.user_id = auth.uid() and m.role = 'owner' and m.status = 'active'))
        or (n.who = 'quiet' and auth.uid() = any (n.only_to)))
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
    select distinct on (s.user_id) s.company_id, 'notice', s.user_id, jsonb_build_object('id', n.id, 'title', n.title, 'body', n.body)
    from drillrig.push_sub s
    join drillrig.member m on m.company_id = s.company_id and m.user_id = s.user_id and m.status = 'active'
    where s.fails < 10 and (case when n.who = 'quiet' then s.user_id = any (n.only_to) else s.user_id in (select p.user_id from drillrig.notice_people(n.who) p) end)
    order by s.user_id, s.updated_at desc;
    get diagnostics v_told = row_count;
    update drillrig.notice set told = v_told where id = p_id;
    if v_told > 0 then perform drillrig.alert_ping(); end if;
    return v_told;
end;
$$;

create or replace function drillrig.notice_tick()
returns integer language sql security definer set search_path = '' as $$
    select coalesce(sum(drillrig.notice_tell(n.id)), 0)::integer from drillrig.notice n
    where n.phone and n.told_at is null and n.stopped_at is null and drillrig.india_day() between n.from_day and n.till_day;
$$;

alter table drillrig.alert_queue drop constraint if exists alert_queue_kind_check;
alter table drillrig.alert_queue add constraint alert_queue_kind_check check (kind in ('bill', 'paid', 'ask', 'joined', 'answer', 'tester', 'store', 'day', 'refer', 'today', 'notice'));

create or replace function public.drillrig_admin_notices()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
    perform drillrig.require_admin();
    return jsonb_build_object(
        'people', (select jsonb_object_agg(w.who, jsonb_build_object(
                'all', (select count(*) from drillrig.notice_people(w.who)),
                'phones', (select count(*) from drillrig.notice_people(w.who) p where exists (select 1 from drillrig.push_sub s where s.user_id = p.user_id and s.fails < 10))))
            from (values ('all'), ('owners'), ('quiet')) w(who)),
        'today', drillrig.india_day(),
        'rows', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'pic', n.pic, 'title', n.title, 'body', n.body, 'from', n.from_day, 'till', n.till_day,
                'who', n.who, 'phone', n.phone, 'told', n.told, 'stopped', n.stopped_at is not null, 'created_at', n.created_at) order by n.id desc)
            from (select * from drillrig.notice order by id desc limit 50) n), '[]'::jsonb));
end;
$$;

create or replace function public.drillrig_admin_notice_send(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_from date; v_till date; v_id bigint; v_told integer := 0; v_who text := coalesce(p->>'who', 'all');
        v_title text := trim(regexp_replace(coalesce(p->>'title', ''), '\s+', ' ', 'g')); v_body text := trim(regexp_replace(coalesce(p->>'body', ''), '\s+', ' ', 'g'));
begin
    perform drillrig.require_admin();
    if char_length(v_title) not between 2 and 50 then raise exception 'Type a title (up to 50 letters).'; end if;
    if char_length(v_body) > 140 then raise exception 'The message can have up to 140 letters.'; end if;
    if v_who not in ('all', 'owners', 'quiet') then raise exception 'Pick who sees it.'; end if;
    begin v_from := (p->>'from')::date; v_till := (p->>'till')::date; exception when others then raise exception 'Pick both dates.'; end;
    if v_from is null or v_till is null then raise exception 'Pick both dates.'; end if;
    if v_from < drillrig.india_day() then v_from := drillrig.india_day(); end if;
    if v_till < v_from then raise exception 'The last day is before the first day.'; end if;
    if v_till > v_from + 60 then raise exception 'It can stay for 60 days at most.'; end if;
    -- Two quick taps on Send: the same message is made once.
    perform pg_advisory_xact_lock(hashtext('drillrig.notice'));
    if exists (select 1 from drillrig.notice n where n.title = v_title and n.body = v_body and n.from_day = v_from and n.stopped_at is null and n.created_at > now() - interval '2 minutes') then
        raise exception 'This message is already sent.';
    end if;
    insert into drillrig.notice (pic, title, body, from_day, till_day, who, only_to, phone)
    values (case when p->>'pic' in ('gift', 'star', 'bell', 'rig', 'trending-up') then p->>'pic' else 'bell' end, v_title, v_body, v_from, v_till, v_who,
        case when v_who = 'quiet' then array(select q.user_id from drillrig.notice_people('quiet') q) end, coalesce((p->>'phone')::boolean, false))
    returning id into v_id;
    if v_from = drillrig.india_day() then v_told := drillrig.notice_tell(v_id); end if;
    perform drillrig.admin_note('notice_send', null, v_title, jsonb_build_object('who', v_who, 'told', v_told));
    return jsonb_build_object('ok', true, 'id', v_id, 'told', v_told);
end;
$$;

create or replace function public.drillrig_admin_notice_stop(p_id bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_title text;
begin
    perform drillrig.require_admin();
    update drillrig.notice set stopped_at = now() where id = p_id and stopped_at is null returning title into v_title;
    if found then perform drillrig.admin_note('notice_stop', null, v_title, '{}'::jsonb); end if;
    return jsonb_build_object('ok', true);
end;
$$;

revoke all on function drillrig.india_day() from public, anon, authenticated;
revoke all on function drillrig.notice_people(text) from public, anon, authenticated;
revoke all on function drillrig.notice_tell(bigint) from public, anon, authenticated;
revoke all on function drillrig.notice_tick() from public, anon, authenticated;
revoke all on function public.drillrig_notice() from public, anon;
revoke all on function public.drillrig_admin_notices() from public, anon;
revoke all on function public.drillrig_admin_notice_send(jsonb) from public, anon;
revoke all on function public.drillrig_admin_notice_stop(bigint) from public, anon;
grant execute on function public.drillrig_notice() to authenticated;
grant execute on function public.drillrig_admin_notices() to authenticated;
grant execute on function public.drillrig_admin_notice_send(jsonb) to authenticated;
grant execute on function public.drillrig_admin_notice_stop(bigint) to authenticated;

commit;

-- By hand, once (pg_cron runs in UTC; 03:30 UTC = 9 AM in India):
--   select cron.schedule('drillrig-notice', '30 3 * * *', $$ select drillrig.notice_tick() $$);
