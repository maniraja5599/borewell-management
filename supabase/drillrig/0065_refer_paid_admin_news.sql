-- 0065 (25 Dec 2026): refer and earn: the friend pays first, no limit of friends; news on the super admin's open page.
-- Safe to run again. Needs 0064. Canvas boards 13, 13A, 14, 14A, 14B (owner, 25 Dec 2026).
--  * The one who brought a friend gets the money after the friend's bills, days AND ₹300 (reward_settings.min_paid) really paid by UPI
--    (coupons and My balance do not count), because some people sign in with a second mail and bring themselves.
--  * The friend's own gift still comes after the bills and days: it is taken off their first payment.
--  * Every friend gives the same money (no double for friends 3, 5, 10) and there is no limit in a year (max_rewards 0).
--  * Both sides opened on one phone or computer: nothing is given before the super admin says "It is OK". Never rejected by itself.
--  * A friend who joined before this keeps the promise they joined with (need_paid 0).
--  drillrig.admin_news          what admin_tell() told, for 7 days · drillrig_admin_news(after)  what is new since the last look
begin;

do $$ begin
    if not exists (select 1 from information_schema.columns where table_schema = 'drillrig' and table_name = 'reward_settings' and column_name = 'min_paid') then
        alter table drillrig.referral add column if not exists need_paid integer, add column if not exists friend_at timestamptz, add column if not exists same_ok boolean not null default false;
        update drillrig.referral set need_paid = 0, friend_at = case when status = 'rewarded' then decided_at end;
        alter table drillrig.reward_settings add column min_paid integer not null default 300 check (min_paid between 0 and 100000);
        update drillrig.reward_settings set max_rewards = 0 where id; -- first time only: later the admin page decides
    end if;
end $$;

create table if not exists drillrig.admin_news (
    id    bigint generated always as identity primary key,
    kind  text not null,
    data  jsonb not null,
    at    timestamptz not null default now()
);
alter table drillrig.admin_news enable row level security; -- no policies: only through drillrig_admin_news
revoke all on drillrig.admin_news from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Refer and earn
-- ---------------------------------------------------------------------------

/** Rupees this business really paid by UPI: confirmed payments only, never the part a coupon or My balance paid. */
create or replace function drillrig.paid_sum(p_company uuid)
returns bigint language sql stable security definer set search_path = '' as $$
    select coalesce(sum(y.amount), 0)::bigint from drillrig.payment y where y.company_id = p_company and y.status = 'confirmed';
$$;

/** An owner of the one and an owner of the other signed in on the same phone or computer. */
create or replace function drillrig.same_phone(p_a uuid, p_b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
    select exists (select 1 from drillrig.member a join drillrig.device x on x.user_id = a.user_id
                   join drillrig.device y on y.device_id = x.device_id join drillrig.member b on b.user_id = y.user_id
                   where a.company_id = p_a and a.role = 'owner' and b.company_id = p_b and b.role = 'owner');
$$;
create index if not exists device_id_idx on drillrig.device (device_id);

/** Waits for the super admin's look: same phone on both sides and not said "It is OK" yet. */
create or replace function drillrig.refer_held(r drillrig.referral)
returns boolean language sql stable security definer set search_path = '' as $$
    select r.status = 'pending' and not r.same_ok and drillrig.same_phone(r.referrer_company, r.referred_company);
$$;

/** Gives what is due. Two steps: the friend's gift after their bills and days, the referrer's money when the friend has also paid.
    true = finished. p_force (Approve now) gives both at once. */
create or replace function drillrig.settle_referral(p_id bigint, p_force boolean default false)
returns boolean language plpgsql security definer set search_path = '' as $$
declare r drillrig.referral; s drillrig.reward_settings; p record; v_year integer; v_money integer; v_friend uuid[]; g uuid; v_paid boolean; v_from text; v_to text;
begin
    select * into r from drillrig.referral where id = p_id for update;
    if r.id is null or r.status <> 'pending' then return false; end if;
    select * into s from drillrig.reward_settings where id;
    if not p_force then
        if exists (select 1 from drillrig.company c where c.id in (r.referred_company, r.referrer_company) and c.suspended_at is not null) then return false; end if;
        if drillrig.refer_held(r) then return false; end if;
        if r.friend_at is null then
            select * into p from drillrig.refer_progress(r.referred_company);
            if p.bills < coalesce(r.need_bills, s.min_bills) or p.days < least(2, coalesce(r.need_bills, s.min_bills)) then return false; end if;
            if now() < drillrig.refer_from(r.referred_company, coalesce(r.need_days, s.min_days)) then return false; end if;
        end if;
    end if;
    v_paid := p_force or drillrig.paid_sum(r.referred_company) >= coalesce(r.need_paid, s.min_paid);
    if r.friend_at is not null and not v_paid then return false; end if; -- nothing new since the last look
    -- One referrer's rewards one after the other: a yearly limit must hold when two friends finish together.
    perform 1 from drillrig.company c where c.id = r.referrer_company for update;
    select c.name into v_from from drillrig.company c where c.id = r.referrer_company;
    select c.name into v_to from drillrig.company c where c.id = r.referred_company;

    if r.friend_at is null then
        -- The friend's money (and days, for somebody who joined while days were promised)
        if r.referee_days > 0 then
            v_friend := drillrig.working_rigs(r.referred_company);
            foreach g in array v_friend loop perform drillrig.extend_rigs(r.referred_company, r.referee_days, g); end loop;
        end if;
        if r.referee_rupees > 0 then
            insert into drillrig.balance_entry (company_id, amount, kind, referral_id, note) values (r.referred_company, r.referee_rupees, 'gift', p_id, v_from) on conflict do nothing;
        end if;
        update drillrig.referral set friend_at = now() where id = p_id;
        if r.referee_days > 0 or r.referee_rupees > 0 then
            perform drillrig.tell_owners(r.referred_company, 'refer', jsonb_build_object('step', 'gift', 'name', v_from, 'rupees', r.referee_rupees, 'days', r.referee_days, 'rigs', coalesce(cardinality(v_friend), 1)));
        end if;
        if not v_paid then
            perform drillrig.tell_owners(r.referrer_company, 'refer', jsonb_build_object('step', 'pay', 'name', v_to, 'rupees', s.referrer_rupees));
            return false;
        end if;
    end if;

    -- The referrer's money: the same for every friend, and for 1 rig or 10 rigs.
    select x.year into v_year from drillrig.refer_done(r.referrer_company) x;
    if s.max_rewards > 0 and v_year >= s.max_rewards then
        update drillrig.referral set status = 'rewarded', decided_at = now(), note = 'Reward limit reached' where id = p_id;
        return true;
    end if;
    v_money := s.referrer_rupees;
    update drillrig.referral set status = 'rewarded', decided_at = now(), referrer_rupees = v_money where id = p_id;
    if v_money > 0 then
        insert into drillrig.balance_entry (company_id, amount, kind, referral_id, note) values (r.referrer_company, v_money, 'friend', p_id, v_to) on conflict do nothing;
    end if;
    perform drillrig.tell_owners(r.referrer_company, 'refer', jsonb_build_object('step', 'done', 'name', v_to, 'rupees', v_money, 'pay', coalesce(r.need_paid, s.min_paid) > 0));
    return true;
end;
$$;

create or replace function public.drillrig_use_referral(p_company uuid, p_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_code text := drillrig.clean_code(p_code); s drillrig.reward_settings; v_company drillrig.company; v_ref drillrig.company; v_id bigint; n_tries integer;
begin
    perform drillrig.require_owner(p_company);
    select * into s from drillrig.reward_settings where id;
    if not s.referrals_on then return jsonb_build_object('ok', false, 'error', 'Referrals are switched off right now.'); end if;
    select count(*) into n_tries from drillrig.coupon_try t where t.company_id = p_company and t.at > now() - interval '1 hour';
    if n_tries >= 10 then return jsonb_build_object('ok', false, 'error', 'Too many wrong codes. Try again after an hour.'); end if;
    select * into v_company from drillrig.company where id = p_company;
    if exists (select 1 from drillrig.referral r where r.referred_company = p_company) then
        return jsonb_build_object('ok', false, 'error', 'A referral code is already saved for your business.');
    end if;
    if v_company.created_at < now() - make_interval(days => s.new_business_days) then
        return jsonb_build_object('ok', false, 'error', format('Referral codes work only in the first %s days.', s.new_business_days));
    end if;
    select * into v_ref from drillrig.company where ref_code = v_code;
    if v_ref.id is null then
        insert into drillrig.coupon_try (company_id) values (p_company);
        return jsonb_build_object('ok', false, 'error', 'This referral code is not valid.');
    end if;
    -- The same person, or two sign-ins with one mobile number, is one owner.
    if v_ref.id = p_company or exists (
        select 1 from drillrig.member a join drillrig.member b on b.company_id = v_ref.id and b.role = 'owner'
        left join drillrig.profile pa on pa.user_id = a.user_id left join drillrig.profile pb on pb.user_id = b.user_id
        where a.company_id = p_company and a.role = 'owner'
          and (a.user_id = b.user_id or right(regexp_replace(pa.phone, '\D', '', 'g'), 10) = nullif(right(regexp_replace(pb.phone, '\D', '', 'g'), 10), ''))) then
        return jsonb_build_object('ok', false, 'error', 'You cannot use your own referral code.');
    end if;
    -- Two businesses cannot bring each other.
    if exists (select 1 from drillrig.referral r where r.referrer_company = p_company and r.referred_company = v_ref.id) then
        return jsonb_build_object('ok', false, 'error', 'You brought this business to DrillRig, so their code does not work for you.');
    end if;
    insert into drillrig.referral (referrer_company, referred_company, referred_by_user, referee_rupees, need_bills, need_days, need_paid)
    values (v_ref.id, p_company, auth.uid(), s.referee_rupees, s.min_bills, s.min_days, s.min_paid) returning id into v_id;
    if not drillrig.settle_referral(v_id) and exists (select 1 from drillrig.referral r where r.id = v_id and r.friend_at is null) then
        perform drillrig.tell_owners(v_ref.id, 'refer', jsonb_build_object('step', 'joined', 'name', v_company.name, 'need', s.min_bills, 'use_days', s.min_days, 'pay', s.min_paid > 0, 'rupees', s.referrer_rupees));
    end if;
    return jsonb_build_object('ok', true, 'referrer', v_ref.name, 'rupees', s.referee_rupees,
        'message', case when s.referee_rupees > 0 then format('Saved. Make %s bills%s and you get ₹%s off your DrillRig plan.', s.min_bills, case when s.min_days > 0 then format(', use DrillRig for %s days', s.min_days) else '' end, s.referee_rupees)
                        else format('Saved. Thanks for joining through %s.', v_ref.name) end);
end;
$$;

-- 0064, now a confirmed payment also finishes the step of the friend who brought them.
create or replace function public.drillrig_admin_confirm_payment(p_id bigint, p_ok boolean, p_note text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p drillrig.payment; n integer := 0; r record;
begin
    perform drillrig.require_admin();
    select * into p from drillrig.payment where id = p_id for update;
    if not found then raise exception 'payment not found' using errcode = '02000'; end if;
    if p.status <> 'pending' then raise exception 'already %', p.status using errcode = '22023'; end if;
    update drillrig.payment set status = case when p_ok then 'confirmed' else 'rejected' end, note = left(p_note, 200),
        decided_at = now(), decided_by = auth.uid() where id = p_id;
    if p_ok then
        n := drillrig.pay_extend(p.company_id, p.rig_ids, p.months, p.first_rig);
        begin -- who brought them gets the money now; a mistake there never stops a payment
            for r in select x.id from drillrig.referral x where x.referred_company = p.company_id and x.status = 'pending' loop perform drillrig.settle_referral(r.id); end loop;
        exception when others then raise warning 'drillrig refer: %', sqlerrm; end;
    else -- the coupon and the balance go back
        update drillrig.coupon_use set settled_at = null where id = p.coupon_use_id;
        if p.balance_used > 0 then insert into drillrig.balance_entry (company_id, amount, kind, payment_id) values (p.company_id, p.balance_used, 'back', p_id); end if;
    end if;
    perform drillrig.admin_note(case when p_ok then 'payment_ok' else 'payment_rejected' end, p.company_id, p.utr,
        jsonb_build_object('payment', p_id, 'months', p.months, 'amount', p.amount, 'due', p.due, 'balance', p.balance_used, 'rigs', n, 'note', p_note));
    return jsonb_build_object('ok', true, 'rigs', n);
end;
$$;

create or replace function public.drillrig_my_rewards(p_company uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare s drillrig.reward_settings; v_code text; r record; v_company drillrig.company; v_done integer; v_year integer; v_left integer;
begin
    perform drillrig.require_owner(p_company);
    select * into s from drillrig.reward_settings where id;
    select * into v_company from drillrig.company where id = p_company;
    v_code := drillrig.ensure_ref_code(p_company);
    for r in select x.id from drillrig.referral x where x.status = 'pending' and (x.referrer_company = p_company or x.referred_company = p_company) order by x.id loop
        perform drillrig.settle_referral(r.id);
    end loop;
    select x.done, x.year into v_done, v_year from drillrig.refer_done(p_company) x;
    v_left := case when s.max_rewards = 0 then 1000 else greatest(s.max_rewards - v_year, 0) end;
    return jsonb_build_object(
        'code', v_code,
        -- An app from before the rupees (up to v2.122) reads "settings" and would still promise days: for it the page is off.
        'settings', jsonb_build_object('on', false, 'referrer_days', 0, 'referee_days', 0, 'min_bills', s.min_bills, 'min_days', s.min_days, 'new_business_days', s.new_business_days, 'max', s.max_rewards),
        'rules', jsonb_build_object('on', s.referrals_on, 'you', s.referrer_rupees, 'friend', s.referee_rupees, 'min_bills', s.min_bills, 'min_days', s.min_days, 'min_paid', s.min_paid,
                                    'new_business_days', s.new_business_days, 'max', s.max_rewards),
        'me', jsonb_build_object('done', v_done, 'left', v_left, 'each', s.referrer_rupees, 'next_double', false),
        'balance', jsonb_build_object('now', drillrig.balance_of(p_company),
            'list', coalesce((select jsonb_agg(jsonb_build_object('kind', e.kind, 'name', e.note, 'amount', e.amount, 'at', e.at) order by e.id desc)
                              from (select * from drillrig.balance_entry b where b.company_id = p_company order by b.id desc limit 60) e), '[]'::jsonb)),
        'plan', (select jsonb_build_object('price', p.price_inr, 'more', coalesce(p.price_more_inr, p.price_inr), 'first', drillrig.full_price_rig(p_company), 'founding', drillrig.is_founding(p_company)) from drillrig.plan_settings p where p.id),
        -- % and ₹ coupons waiting for the next payment, oldest first
        'offers', coalesce((select jsonb_agg(jsonb_build_object('code', c.code, 'kind', u.discount_kind, 'value', u.discount_value) order by u.id)
                            from drillrig.coupon_use u join drillrig.coupon c on c.id = u.coupon_id
                            where u.company_id = p_company and u.discount_kind is not null and u.settled_at is null), '[]'::jsonb),
        'can_enter_referral', s.referrals_on and v_company.created_at >= now() - make_interval(days => s.new_business_days)
                               and not exists (select 1 from drillrig.referral x where x.referred_company = p_company),
        'referred_by', (select jsonb_build_object('name', c.name, 'status', case when x.status = 'pending' and x.friend_at is not null then 'rewarded' else x.status end, 'rupees', x.referee_rupees,
                                 'check', drillrig.refer_held(x), 'days', x.referee_days,
                                 'will_get', x.referee_days, 'bills', least(p.bills, n.bills), 'need', n.bills, 'other_day', p.bills >= n.bills and p.days < least(2, n.bills), 'from', n.from_at, 'at', x.created_at)
                          from drillrig.referral x join drillrig.company c on c.id = x.referrer_company, lateral drillrig.refer_progress(p_company) p,
                               lateral (select coalesce(x.need_bills, s.min_bills) as bills, drillrig.refer_from(x.referred_company, coalesce(x.need_days, s.min_days)) as from_at) n
                          where x.referred_company = p_company),
        -- The first bills only, as a count: never how much they work or what they earn.
        'referrals', coalesce((select jsonb_agg(jsonb_build_object('name', c.name, 'at', x.created_at, 'status', x.status, 'rupees', x.referrer_rupees, 'days', x.referrer_days, 'done_at', x.decided_at,
                          'need_paid', coalesce(x.need_paid, s.min_paid), 'paid', drillrig.paid_sum(x.referred_company) >= coalesce(x.need_paid, s.min_paid), 'check', drillrig.refer_held(x),
                          'bills', case when x.status = 'rewarded' then n.bills else least(p.bills, n.bills) end, 'need', n.bills, 'from', n.from_at,
                          'other_day', x.status = 'pending' and p.bills >= n.bills and p.days < least(2, n.bills),
                          'last_at', case when x.status = 'pending' then p.last_at end) order by x.created_at desc)
                          from drillrig.referral x join drillrig.company c on c.id = x.referred_company, lateral drillrig.refer_progress(x.referred_company) p,
                               lateral (select coalesce(x.need_bills, s.min_bills) as bills, drillrig.refer_from(x.referred_company, coalesce(x.need_days, s.min_days)) as from_at) n
                          where x.referrer_company = p_company), '[]'::jsonb),
        'coupons', coalesce((select jsonb_agg(jsonb_build_object('code', c.code, 'kind', c.kind, 'value', c.value, 'at', u.used_at,
                          'days', u.days_added, 'given', u.settled_at is not null) order by u.used_at desc)
                          from drillrig.coupon_use u join drillrig.coupon c on c.id = u.coupon_id where u.company_id = p_company), '[]'::jsonb),
        -- My plan: everything that made the plan longer, newest first.
        -- Paid days that went to another rig when their rig was hidden, and came back (an own key: an older app does not know these lines).
        'moves', coalesce((select jsonb_agg(e.j order by e.at desc) from (
            select m.at, jsonb_build_object('kind', 'moved', 'days', drillrig.days_of(m.gave_secs), 'got', drillrig.days_of(m.moved_secs), 'from', a.name, 'to', b.name, 'at', m.at) as j
                from drillrig.rig_move m join drillrig.rig a on a.id = m.from_rig join drillrig.rig b on b.id = m.to_rig where m.company_id = p_company and m.moved_secs > 0
            union all select m.back_at, jsonb_build_object('kind', 'back', 'days', drillrig.days_of(m.back_gave), 'got', drillrig.days_of(m.back_secs), 'from', b.name, 'to', a.name, 'at', m.back_at)
                from drillrig.rig_move m join drillrig.rig a on a.id = m.from_rig join drillrig.rig b on b.id = m.to_rig where m.company_id = p_company and m.back_secs > 0
        ) e), '[]'::jsonb),
        'events', coalesce((select jsonb_agg(e.j order by e.at desc) from (
            select x.decided_at as at, jsonb_build_object('kind', 'friend', 'name', c.name, 'days', x.referrer_days, 'rigs', x.referrer_rigs, 'at', x.decided_at) as j
                from drillrig.referral x join drillrig.company c on c.id = x.referred_company where x.referrer_company = p_company and x.status = 'rewarded' and x.referrer_days > 0
            union all select x.decided_at, jsonb_build_object('kind', 'gift', 'name', c.name, 'days', x.referee_days, 'at', x.decided_at)
                from drillrig.referral x join drillrig.company c on c.id = x.referrer_company where x.referred_company = p_company and x.status = 'rewarded' and x.referee_days > 0
            union all select u.used_at, jsonb_build_object('kind', 'coupon', 'name', c.code, 'days', u.days_added, 'at', u.used_at)
                from drillrig.coupon_use u join drillrig.coupon c on c.id = u.coupon_id where u.company_id = p_company and u.days_added > 0
            union all select y.created_at, jsonb_build_object('kind', 'paid', 'months', y.months, 'amount', y.amount, 'balance', y.balance_used, 'status', y.status, 'at', y.created_at,
                    'rigs_text', (select string_agg(g.name, ', ' order by g.created_at) from drillrig.rig g where g.id = any(y.rig_ids)))
                from drillrig.payment y where y.company_id = p_company and y.status in ('pending', 'confirmed')
            union all select l.at, jsonb_build_object('kind', 'team', 'days', (l.details->>'days')::integer, 'at', l.at)
                from drillrig.admin_log l where l.company_id = p_company and l.action = 'extend' and (l.details->>'days') ~ '^\d{1,4}$'
        ) e), '[]'::jsonb)
    );
end;
$$;

create or replace function public.drillrig_admin_referrals()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
    perform drillrig.require_admin();
    return jsonb_build_object(
        'settings', (select to_jsonb(s) from drillrig.reward_settings s where s.id),
        'rows', coalesce((select jsonb_agg(jsonb_build_object(
                    'id', x.id, 'status', x.status, 'at', x.created_at, 'decided_at', x.decided_at,
                    'referrer_rupees', x.referrer_rupees, 'referee_rupees', x.referee_rupees, 'referrer_days', x.referrer_days, 'referee_days', x.referee_days, 'note', x.note, 'need_bills', x.need_bills, 'free_from', drillrig.refer_from(b.id, coalesce(x.need_days, (select s.min_days from drillrig.reward_settings s where s.id))),
                    'referrer_id', a.id, 'referrer', a.name, 'referred_id', b.id, 'referred', b.name,
                    'referred_bills', (select count(*) from drillrig.record r where r.company_id = b.id and r.kind = 'bill' and not r.deleted),
                    -- on the way: the bills that count, the days, what they paid by UPI; and whether both sides were opened on one phone
                    'bills', p.bills, 'other_day', p.bills >= n.bills and p.days < least(2, n.bills), 'need_paid', coalesce(x.need_paid, n.paid), 'paid', drillrig.paid_sum(b.id), 'friend_at', x.friend_at,
                    'check', drillrig.refer_held(x), 'same_ok', x.same_ok)
                    order by x.created_at desc)
                from drillrig.referral x join drillrig.company a on a.id = x.referrer_company join drillrig.company b on b.id = x.referred_company
                cross join lateral (select coalesce(x.need_bills, s.min_bills) as bills, s.min_paid as paid from drillrig.reward_settings s where s.id) n
                left join lateral drillrig.refer_progress(x.referred_company) p on x.status = 'pending'), '[]'::jsonb),
        'top', coalesce((select jsonb_agg(t order by (t->>'count')::integer desc) from (
                    select jsonb_build_object('id', a.id, 'name', a.name, 'count', count(*), 'rewarded', count(*) filter (where x.status = 'rewarded'),
                                              'rupees', coalesce(sum(x.referrer_rupees), 0), 'days', coalesce(sum(x.referrer_days), 0)) as t
                    from drillrig.referral x join drillrig.company a on a.id = x.referrer_company group by a.id, a.name order by count(*) desc limit 10) q), '[]'::jsonb)
    );
end;
$$;

create or replace function public.drillrig_admin_reward_settings(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v drillrig.reward_settings;
begin
    perform drillrig.require_admin();
    update drillrig.reward_settings s set
        referrals_on      = coalesce((p->>'referrals_on')::boolean, s.referrals_on),
        referrer_rupees   = coalesce((p->>'referrer_rupees')::integer, s.referrer_rupees),
        referee_rupees    = coalesce((p->>'referee_rupees')::integer, s.referee_rupees),
        min_bills         = coalesce((p->>'min_bills')::integer, s.min_bills),
        min_days          = coalesce((p->>'min_days')::integer, s.min_days),
        min_paid          = coalesce((p->>'min_paid')::integer, s.min_paid),
        new_business_days = coalesce((p->>'new_business_days')::integer, s.new_business_days),
        max_rewards       = coalesce((p->>'max_rewards')::integer, s.max_rewards),
        updated_at        = now()
    where s.id returning * into v;
    perform drillrig.admin_note('reward_settings', null, null, to_jsonb(v));
    return to_jsonb(v);
end;
$$;

/** "It is OK": the same phone is fine for these two. The money then comes by itself when the steps are done. */
create or replace function public.drillrig_admin_referral_same_ok(p_id bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v drillrig.referral;
begin
    perform drillrig.require_admin();
    update drillrig.referral set same_ok = true where id = p_id and status = 'pending';
    if not found then raise exception 'This one is decided already.' using errcode = '22023'; end if;
    perform drillrig.settle_referral(p_id);
    select * into v from drillrig.referral where id = p_id;
    perform drillrig.admin_note('referral_same_ok', v.referrer_company, p_id::text);
    return to_jsonb(v);
end;
$$;

-- ---------------------------------------------------------------------------
-- News on the open admin page
-- ---------------------------------------------------------------------------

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
    v_at := drillrig.admin_when(now(), p_hold, (v_set->>'quiet')::boolean and p_key not in ('payment', 'ticket'));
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

/** What came since the last look, oldest first. No number: only where to start (a new page shows nothing old). */
create or replace function public.drillrig_admin_news(p_after bigint default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
    perform drillrig.require_admin();
    return jsonb_build_object('last', coalesce((select max(w.id) from drillrig.admin_news w), 0),
        'rows', case when p_after is null then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'kind', w.kind, 'data', w.data, 'at', w.at) order by w.id)
            from (select * from drillrig.admin_news x where x.id > p_after order by x.id desc limit 50) w), '[]'::jsonb) end);
end;
$$;

revoke all on function drillrig.paid_sum(uuid), drillrig.same_phone(uuid, uuid), drillrig.refer_held(drillrig.referral), drillrig.settle_referral(bigint, boolean), drillrig.admin_tell(text, text, jsonb, boolean) from public, anon, authenticated;
revoke all on function public.drillrig_use_referral(uuid, text), public.drillrig_admin_confirm_payment(bigint, boolean, text), public.drillrig_my_rewards(uuid), public.drillrig_admin_referrals(),
    public.drillrig_admin_reward_settings(jsonb), public.drillrig_admin_referral_same_ok(bigint), public.drillrig_admin_news(bigint) from public, anon;
grant execute on function public.drillrig_use_referral(uuid, text), public.drillrig_admin_confirm_payment(bigint, boolean, text), public.drillrig_my_rewards(uuid), public.drillrig_admin_referrals(),
    public.drillrig_admin_reward_settings(jsonb), public.drillrig_admin_referral_same_ok(bigint), public.drillrig_admin_news(bigint) to authenticated;

commit;
