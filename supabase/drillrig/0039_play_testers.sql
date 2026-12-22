-- 0039 (22 Dec 2026): "Help us launch on Play Store". Safe to run again. Needs 0024 (device) and 0038 (alert_queue).
--  drillrig.tester   one row per person who saw the question: the answer and the Play Store mail they gave
-- Who is asked: an Android user seen in the last 14 days, never in the Play app, whose business has a bill.
-- The app shows the popup once (drillrig_tester_shown); after that only Menu has it.
-- Super admin: list, and "added" (their mail is in the Play Console tester list) → one phone message.
begin;

create table if not exists drillrig.tester (
    user_id      uuid primary key references auth.users(id) on delete cascade,
    shown_at     timestamptz not null default now(),
    answer       text check (answer in ('yes', 'no')),
    mail         text check (mail is null or char_length(mail) between 6 and 120),
    answered_at  timestamptz,
    added_at     timestamptz,
    check (answer is distinct from 'yes' or mail is not null)
);
alter table drillrig.tester enable row level security; -- only the functions below read or write it
revoke all on drillrig.tester from public, anon, authenticated;

create or replace function drillrig.tester_fits(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
    select exists (select 1 from drillrig.device d where d.user_id = p_user and d.os = 'android' and d.last_seen > now() - interval '14 days')
       and not exists (select 1 from drillrig.device d where d.user_id = p_user and d.opened_as = 'play')
       and exists (select 1 from drillrig.member m join drillrig.record r on r.company_id = m.company_id
                   where m.user_id = p_user and m.status = 'active' and r.kind = 'bill' and not r.deleted);
$$;

/** ask = show the popup · later = shown, not answered · yes · no · added = can install · installed · none */
create or replace function drillrig.tester_state(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
    select case
        when t.answer = 'no' then 'no'
        when t.user_id is not null and exists (select 1 from drillrig.device d where d.user_id = p_user and d.opened_as = 'play')
            then case when t.answer = 'yes' then 'installed' else 'none' end
        when t.answer = 'yes' and t.added_at is not null then 'added'
        when t.answer = 'yes' then 'yes'
        when t.user_id is not null then 'later'
        when drillrig.tester_fits(p_user) then 'ask'
        else 'none' end
    from (select p_user as id) x left join drillrig.tester t on t.user_id = x.id;
$$;

create or replace function public.drillrig_tester_me()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
    if v_uid is null then return jsonb_build_object('state', 'none'); end if;
    return (select jsonb_build_object('state', drillrig.tester_state(v_uid), 'login', u.email,
                'mail', (select t.mail from drillrig.tester t where t.user_id = v_uid),
                'name', left(split_part(trim(coalesce(u.raw_user_meta_data->>'full_name', '')), ' ', 1), 30))
            from auth.users u where u.id = v_uid);
end;
$$;

create or replace function public.drillrig_tester_shown()
returns void language plpgsql security definer set search_path = '' as $$
begin
    if auth.uid() is null or not drillrig.tester_fits(auth.uid()) then return; end if;
    insert into drillrig.tester (user_id) values (auth.uid()) on conflict (user_id) do nothing;
end;
$$;

/** Interested (with the Play Store mail) or not. The mail can be corrected until it is added. */
create or replace function public.drillrig_tester_answer(p_yes boolean, p_mail text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
    v_uid uuid := auth.uid();
    v_mail text := lower(trim(coalesce(p_mail, '')));
begin
    if v_uid is null then raise exception 'Sign in first.' using errcode = '42501'; end if;
    if p_yes is null then raise exception 'Tap Interested or Not interested.'; end if;
    -- only people who were asked (or could be) have a row: nobody else can fill this list
    if not exists (select 1 from drillrig.tester t where t.user_id = v_uid) and not drillrig.tester_fits(v_uid) then
        raise exception 'not allowed' using errcode = '42501';
    end if;
    if p_yes and (char_length(v_mail) > 120 or v_mail !~ '^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$') then
        return jsonb_build_object('ok', false, 'error', 'Check the mail. Example: name@gmail.com');
    end if;
    insert into drillrig.tester as t (user_id, answer, mail, answered_at)
    values (v_uid, case when p_yes then 'yes' else 'no' end, case when p_yes then v_mail end, now())
    on conflict (user_id) do update set answer = excluded.answer, mail = excluded.mail, answered_at = now()
        where t.added_at is null;
    return jsonb_build_object('ok', true) || public.drillrig_tester_me();
end;
$$;

-- ---------------------------------------------------------------------------
-- Super admin
-- ---------------------------------------------------------------------------
create or replace function public.drillrig_admin_testers()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
    perform drillrig.require_admin();
    return jsonb_build_object(
        'waiting_to_see', (select count(*) from (select distinct d.user_id from drillrig.device d) x
                           where drillrig.tester_state(x.user_id) = 'ask'),
        'rows', coalesce((select jsonb_agg(jsonb_build_object(
                'user_id', t.user_id, 'name', u.raw_user_meta_data->>'full_name', 'login', u.email, 'mail', t.mail,
                'phone', (select p.phone from drillrig.profile p where p.user_id = t.user_id),
                'business', (select c.name from drillrig.member m join drillrig.company c on c.id = m.company_id
                             where m.user_id = t.user_id and m.status = 'active' order by m.created_at limit 1),
                'state', drillrig.tester_state(t.user_id), 'shown_at', t.shown_at, 'answered_at', t.answered_at, 'added_at', t.added_at,
                'play_first', (select min(d.first_seen) from drillrig.device d where d.user_id = t.user_id and d.opened_as = 'play'),
                'play_last', (select max(d.last_seen) from drillrig.device d where d.user_id = t.user_id and d.opened_as = 'play'))
                order by coalesce(t.answered_at, t.shown_at) desc)
            from drillrig.tester t join auth.users u on u.id = t.user_id), '[]'::jsonb));
end;
$$;

alter table drillrig.alert_queue drop constraint if exists alert_queue_kind_check;
alter table drillrig.alert_queue add constraint alert_queue_kind_check check (kind in ('bill', 'paid', 'ask', 'joined', 'answer', 'tester'));

/** Their mails are in the Play Console list now: remember it and tell their phones (only phones with alerts on). */
create or replace function public.drillrig_admin_testers_added(p_users uuid[])
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
    v_done uuid[];
    v_phones integer := 0;
begin
    perform drillrig.require_admin();
    with x as (update drillrig.tester t set added_at = now()
               where t.user_id = any(p_users) and t.answer = 'yes' and t.added_at is null returning t.user_id)
    select coalesce(array_agg(x.user_id), '{}') into v_done from x;
    insert into drillrig.alert_queue (company_id, kind, only_to, data)
    select distinct on (s.user_id) s.company_id, 'tester', s.user_id, '{}'::jsonb
    from drillrig.push_sub s
    join drillrig.member m on m.company_id = s.company_id and m.user_id = s.user_id and m.status = 'active'
    where s.user_id = any(v_done) and s.fails < 10
    order by s.user_id, s.updated_at desc;
    get diagnostics v_phones = row_count;
    if v_phones > 0 then perform drillrig.alert_ping(); end if;
    return jsonb_build_object('ok', true, 'added', cardinality(v_done), 'told', v_phones);
end;
$$;

revoke all on function drillrig.tester_fits(uuid) from public, anon, authenticated;
revoke all on function drillrig.tester_state(uuid) from public, anon, authenticated;
revoke all on function public.drillrig_tester_me() from public, anon;
revoke all on function public.drillrig_tester_shown() from public, anon;
revoke all on function public.drillrig_tester_answer(boolean, text) from public, anon;
revoke all on function public.drillrig_admin_testers() from public, anon;
revoke all on function public.drillrig_admin_testers_added(uuid[]) from public, anon;
grant execute on function public.drillrig_tester_me() to authenticated;
grant execute on function public.drillrig_tester_shown() to authenticated;
grant execute on function public.drillrig_tester_answer(boolean, text) to authenticated;
grant execute on function public.drillrig_admin_testers() to authenticated;
grant execute on function public.drillrig_admin_testers_added(uuid[]) to authenticated;

commit;
