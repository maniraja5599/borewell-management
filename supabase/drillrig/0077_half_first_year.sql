-- DrillRig 0077: half price in the first year only (owner, 28 Dec 2026). Run after 0067, 0070 and 0075.
--
--  * BEFORE: a business that joined by 31 March 2027 paid half for as long as it stayed.
--  * NOW: half price for the first 12 paid months of each rig, then the full price. Free time and days from a friend or a coupon do not use them up.
--    A payment that goes over the 12 months is half only for the months inside them, so paying two years ahead gives nothing more.
--  * Nobody had paid a plan before this. Old users can get a coupon by hand (super admin, Coupons).
--  * drillrig_my_rewards tells the app the months left for each rig (plan.half); pay_sum says 'part' when only some of the months are half.
--  * ONE PLACE FOR THE PRICES (plan_settings): the super admin changes them on the Payments page (drillrig_admin_prices); the front page and the
--    Terms page ask for them without a sign-in (drillrig_list_prices). My plan, Pay and the sum of a payment read the same row already.
-- No date and no payment changes when this runs. Safe to run again.

begin;

/** Months at half price that a rig still has: 12 less the months paid for it, for a business made by the end of 31 March 2027 (India). */
create or replace function drillrig.half_left(p_rig uuid)
returns integer language sql stable security definer set search_path = '' as $$
    select coalesce((select greatest(0, 12 - coalesce((select sum(y.months) from drillrig.payment y where y.company_id = g.company_id and g.id = any(y.rig_ids) and y.status <> 'rejected'), 0))::integer
        from drillrig.rig g join drillrig.company c on c.id = g.company_id where g.id = p_rig and c.created_at < timestamptz '2027-04-01 00:00:00+05:30'), 0);
$$;

/** Early user with something left of the half price: at least one rig in use is still in its first paid year. */
create or replace function drillrig.is_founding(p_company uuid)
returns boolean language sql stable security definer set search_path = '' as $$
    select exists (select 1 from drillrig.rig_steps(p_company) s where drillrig.half_left(s.id) > 0);
$$;

/** The sum for some rigs and months: the same steps as payQuote in src/features/pay/payMath.js (tests/sqlReferRupees.test.js keeps them equal). */
create or replace function drillrig.pay_sum(p_company uuid, p_rigs uuid[], p_months integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_name text; v_full integer; v_sum integer; v_found integer := 0; v_after integer; v_off integer := 0; v_bal integer; v_use integer; v_rigs jsonb; v_half bigint := 0; c record;
begin
    if not coalesce((select p.fee_on from drillrig.plan_settings p where p.id), false) then return jsonb_build_object('ok', false, 'error', 'There is no fee yet. Everything is free now.'); end if;
    if p_months is null or p_months not in (1, 6, 12) then return jsonb_build_object('ok', false, 'error', 'Choose how many months.'); end if;
    -- An earlier rig that has ended and is not paid with these: no lower price next to it.
    select g.name into v_name from drillrig.rig_steps(p_company) s join drillrig.rig g on g.id = s.id
        where not s.id = any(p_rigs) and drillrig.rig_end(g) <= now()
          and exists (select 1 from drillrig.rig_steps(p_company) t where t.id = any(p_rigs) and t.step > s.step and drillrig.step_price(t.step, 1) < drillrig.step_price(s.step, 1)) order by s.step limit 1;
    if v_name is not null then return jsonb_build_object('ok', false, 'first', v_name, 'error', format('%s has ended. Pay for it too, or hide it if you do not use it.', v_name)); end if;
    select sum(drillrig.step_price(s.step, 1) * p_months), sum(drillrig.step_price(s.step, p_months)), jsonb_agg(jsonb_build_object('id', s.id, 'step', s.step, 'amount', drillrig.step_price(s.step, p_months)) order by s.step)
        into v_full, v_sum, v_rigs from drillrig.rig_steps(p_company) s where s.id = any(p_rigs);
    -- Half off, only for the months that are still in the first year of each rig.
    select coalesce(sum(drillrig.step_price(s.step, p_months)::bigint * least(p_months, drillrig.half_left(s.id))), 0) into v_half from drillrig.rig_steps(p_company) s where s.id = any(p_rigs);
    v_found := round(v_half / (2.0 * p_months));
    v_after := v_sum - v_found;
    -- One coupon for one payment: the one that takes off the most, the older one when equal.
    select u.id, k.code, u.discount_kind as kind, u.discount_value as value,
           least(v_after, case when u.discount_kind = 'percent' then round(v_after * u.discount_value / 100) else round(u.discount_value) end)::integer as off
        into c from drillrig.coupon_use u join drillrig.coupon k on k.id = u.coupon_id
        where u.company_id = p_company and u.discount_kind is not null and u.settled_at is null
        order by 5 desc, u.id limit 1;
    if c.off > 0 then v_off := c.off; end if;
    v_bal := drillrig.balance_of(p_company);
    v_use := least(greatest(v_bal, 0), v_after - v_off);
    return jsonb_build_object('ok', true, 'rigs', v_rigs, 'count', cardinality(p_rigs), 'months', p_months, 'full', v_full, 'ahead', v_full - v_sum, 'sum', v_sum, 'founding', v_found, 'part', v_half > 0 and v_half < v_sum::bigint * p_months, 'after', v_after,
        'coupon', case when v_off > 0 then jsonb_build_object('id', c.id, 'code', c.code, 'kind', c.kind, 'value', c.value, 'off', v_off) end,
        'balance', v_use, 'left', v_bal - v_use, 'total', v_after - v_off - v_use);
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
        'plan', (select jsonb_build_object('founding', drillrig.is_founding(p_company),
                    -- the months at half price that each rig still has (12 = nothing paid yet)
                    'half', (select jsonb_object_agg(x.id, drillrig.half_left(x.id)) from drillrig.rig_steps(p_company) x),
                    -- month / year = rupees for the first rig, the second one and so on, the last number for every rig after it; order = the rigs in use, first one first.
                    -- An app from before (up to v2.129) looks for "price": it finds none and shows the page without a price, never a wrong sum.
                    'month', case when p.fee_on then to_jsonb(p.month_inr) end, 'year', case when p.fee_on then to_jsonb(p.year_inr) end,
                    'order', (select jsonb_agg(x.id order by x.step) from drillrig.rig_steps(p_company) x)) from drillrig.plan_settings p where p.id),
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

/** The prices everybody may see (drillrig.in and the Terms page): nothing else of the settings. */
create or replace function public.drillrig_list_prices()
returns jsonb language sql stable security definer set search_path = '' as $$
    select jsonb_build_object('month', to_jsonb(p.month_inr), 'year', to_jsonb(p.year_inr)) from drillrig.plan_settings p where p.id;
$$;

/** Super admin: see the prices, or change them: { month: [1st rig, 2nd, 3rd, 4th and more], year: [the same] }. Paid time never changes. */
create or replace function public.drillrig_admin_prices(p jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_month integer[]; v_year integer[]; v_old jsonb; i integer;
begin
    perform drillrig.require_admin();
    if p is not null then
        begin
            select array_agg(x.v::integer order by x.n) into v_month from jsonb_array_elements_text(p->'month') with ordinality x(v, n);
            select array_agg(x.v::integer order by x.n) into v_year from jsonb_array_elements_text(p->'year') with ordinality x(v, n);
        exception when others then raise exception 'Write a whole number in every box.' using errcode = '22023'; end;
        if coalesce(cardinality(v_month), 0) <> 4 or coalesce(cardinality(v_year), 0) <> 4 then raise exception 'Write a whole number in every box.' using errcode = '22023'; end if;
        if not drillrig.steps_ok(v_month) or not drillrig.steps_ok(v_year) then raise exception 'A further rig cannot cost more than the one before it.' using errcode = '22023'; end if;
        for i in 1..4 loop
            if v_year[i] > v_month[i] * 12 then raise exception 'A year cannot cost more than 12 months.' using errcode = '22023'; end if;
        end loop;
        v_old := public.drillrig_list_prices();
        update drillrig.plan_settings s set month_inr = v_month, year_inr = v_year where s.id;
        perform drillrig.admin_note('prices', null, null, jsonb_build_object('was', v_old, 'now', public.drillrig_list_prices()));
    end if;
    return (select public.drillrig_list_prices() || jsonb_build_object('on', s.fee_on) from drillrig.plan_settings s where s.id);
end;
$$;

revoke all on function public.drillrig_list_prices(), public.drillrig_admin_prices(jsonb) from public, anon;
grant execute on function public.drillrig_list_prices() to anon, authenticated;
grant execute on function public.drillrig_admin_prices(jsonb) to authenticated;
revoke all on function drillrig.half_left(uuid), drillrig.is_founding(uuid), drillrig.pay_sum(uuid, uuid[], integer) from public, anon, authenticated;
revoke all on function public.drillrig_my_rewards(uuid) from public, anon;
grant execute on function public.drillrig_my_rewards(uuid) to authenticated;

commit;
