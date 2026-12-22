-- 0041 (22 Dec 2026): the Play Store question goes to more people, and "DrillRig is on Play Store". Safe to run again.
-- Needs 0024 (device), 0038 (alert_queue), 0039 (tester).
-- Asked now: every Android user not on the Play app who made a bill, or who came back on a later day than they joined.
--  drillrig.play_launch   one row: when the super admin said "it is on Play Store" (after Google's approval)
-- From then on every Android user not on the Play app gets one popup and, with phone alerts on, one message. "Not interested" stays respected.
begin;

create table if not exists drillrig.play_launch (
    id       integer primary key default 1 check (id = 1),
    live_at  timestamptz,
    told_at  timestamptz
);
insert into drillrig.play_launch (id) values (1) on conflict do nothing;
alter table drillrig.play_launch enable row level security; -- only the functions below read or write it
revoke all on drillrig.play_launch from public, anon, authenticated;

create or replace function drillrig.has_bill(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
    select exists (select 1 from drillrig.member m join drillrig.record r on r.company_id = m.company_id
                   where m.user_id = p_user and m.status = 'active' and r.kind = 'bill' and not r.deleted);
$$;

/** Uses an Android phone and was never in the Play app. */
create or replace function drillrig.android_no_play(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
    select exists (select 1 from drillrig.device d where d.user_id = p_user and d.os = 'android')
       and not exists (select 1 from drillrig.device d where d.user_id = p_user and d.opened_as = 'play');
$$;

create or replace function drillrig.tester_fits(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
    select drillrig.android_no_play(p_user)
       and exists (select 1 from drillrig.member m where m.user_id = p_user and m.status = 'active')
       and (drillrig.has_bill(p_user) or exists (select 1 from auth.users u where u.id = p_user
            and (u.created_at at time zone 'Asia/Kolkata')::date < (now() at time zone 'Asia/Kolkata')::date));
$$;

/** ask = show the popup · later = shown, not answered · yes · no · added = can install · installed · store = it is on Play Store · none */
create or replace function drillrig.tester_state(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
    select case
        when t.answer = 'no' then 'no'
        when t.user_id is not null and exists (select 1 from drillrig.device d where d.user_id = p_user and d.opened_as = 'play')
            then case when t.answer = 'yes' then 'installed' else 'none' end
        when exists (select 1 from drillrig.play_launch l where l.live_at is not null)
            then case when drillrig.android_no_play(p_user) then 'store' else 'none' end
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
                'partner', exists (select 1 from drillrig.tester t where t.user_id = v_uid and t.answer = 'yes'),
                'bills', drillrig.has_bill(v_uid),
                'name', left(split_part(trim(coalesce(u.raw_user_meta_data->>'full_name', '')), ' ', 1), 30))
            from auth.users u where u.id = v_uid);
end;
$$;

/** Who the launch message is for: Android, not on the Play app, in a business, did not say "Not interested". */
create or replace function drillrig.store_people()
returns table (user_id uuid) language sql stable security definer set search_path = '' as $$
    select distinct m.user_id from drillrig.member m
    where m.status = 'active' and drillrig.android_no_play(m.user_id)
      and not exists (select 1 from drillrig.tester t where t.user_id = m.user_id and t.answer = 'no');
$$;

create or replace function public.drillrig_admin_testers()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
    perform drillrig.require_admin();
    return jsonb_build_object(
        'waiting_to_see', (select count(*) from (select distinct d.user_id from drillrig.device d) x
                           where drillrig.tester_state(x.user_id) = 'ask'),
        'live_at', (select l.live_at from drillrig.play_launch l),
        'told_at', (select l.told_at from drillrig.play_launch l),
        'store_people', (select count(*) from drillrig.store_people()),
        'store_phones', (select count(*) from drillrig.store_people() p
                         where exists (select 1 from drillrig.push_sub s where s.user_id = p.user_id and s.fails < 10)),
        'rows', coalesce((select jsonb_agg(jsonb_build_object(
                'user_id', t.user_id, 'name', u.raw_user_meta_data->>'full_name', 'login', u.email, 'mail', t.mail,
                'phone', (select p.phone from drillrig.profile p where p.user_id = t.user_id),
                'business', (select c.name from drillrig.member m join drillrig.company c on c.id = m.company_id
                             where m.user_id = t.user_id and m.status = 'active' order by m.created_at limit 1),
                'state', case when drillrig.tester_state(t.user_id) = 'store'
                              then case when t.answer = 'yes' then case when t.added_at is null then 'yes' else 'added' end else 'later' end
                              else drillrig.tester_state(t.user_id) end,
                'bills', drillrig.has_bill(t.user_id),
                'shown_at', t.shown_at, 'answered_at', t.answered_at, 'added_at', t.added_at,
                'play_first', (select min(d.first_seen) from drillrig.device d where d.user_id = t.user_id and d.opened_as = 'play'),
                'play_last', (select max(d.last_seen) from drillrig.device d where d.user_id = t.user_id and d.opened_as = 'play'))
                order by coalesce(t.answered_at, t.shown_at) desc)
            from drillrig.tester t join auth.users u on u.id = t.user_id), '[]'::jsonb));
end;
$$;

alter table drillrig.alert_queue drop constraint if exists alert_queue_kind_check;
alter table drillrig.alert_queue add constraint alert_queue_kind_check check (kind in ('bill', 'paid', 'ask', 'joined', 'answer', 'tester', 'store'));

/** Google approved it: from now on everyone on Android gets the popup; the phone message goes once, ever. Off = the popup stops. */
create or replace function public.drillrig_admin_play_live(p_on boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_first boolean; v_told integer := 0;
begin
    perform drillrig.require_admin();
    if p_on is null then raise exception 'Say on or off.'; end if;
    select l.told_at is null into v_first from drillrig.play_launch l where l.id = 1 for update;
    update drillrig.play_launch set live_at = case when p_on then coalesce(live_at, now()) end,
        told_at = case when p_on then coalesce(told_at, now()) else told_at end where id = 1;
    if p_on and v_first then
        insert into drillrig.alert_queue (company_id, kind, only_to, data)
        select distinct on (s.user_id) s.company_id, 'store', s.user_id, '{}'::jsonb
        from drillrig.push_sub s
        join drillrig.store_people() p on p.user_id = s.user_id
        join drillrig.member m on m.company_id = s.company_id and m.user_id = s.user_id and m.status = 'active'
        where s.fails < 10
        order by s.user_id, s.updated_at desc;
        get diagnostics v_told = row_count;
        if v_told > 0 then perform drillrig.alert_ping(); end if;
    end if;
    perform drillrig.admin_note(case when p_on then 'play_live_on' else 'play_live_off' end, null, 'Play Store', jsonb_build_object('told', v_told));
    return jsonb_build_object('ok', true, 'told', v_told);
end;
$$;

revoke all on function drillrig.has_bill(uuid) from public, anon, authenticated;
revoke all on function drillrig.android_no_play(uuid) from public, anon, authenticated;
revoke all on function drillrig.tester_fits(uuid) from public, anon, authenticated;
revoke all on function drillrig.tester_state(uuid) from public, anon, authenticated;
revoke all on function drillrig.store_people() from public, anon, authenticated;
revoke all on function public.drillrig_tester_me() from public, anon;
revoke all on function public.drillrig_admin_testers() from public, anon;
revoke all on function public.drillrig_admin_play_live(boolean) from public, anon;
grant execute on function public.drillrig_tester_me() to authenticated;
grant execute on function public.drillrig_admin_testers() to authenticated;
grant execute on function public.drillrig_admin_play_live(boolean) to authenticated;

commit;
