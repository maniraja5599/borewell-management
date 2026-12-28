-- DrillRig 0078: one last date for all rigs (owner, 28 Dec 2026). Run after 0077, before the app v2.141.0.
--
--  * A further rig changes the AMOUNT, never the date: it pays only its days till the last date of the business.
--  * Renew: every ticked rig ends on the same day. A rig that ends earlier pays its missing days with it.
--  * The price goes by the count: the first ticked rig, the second one ... It does not matter which lorry.
--  * Hide a rig: its paid time stays with it. No other rig gets a day, no money goes back. Show it again: the time is there.
--    A new lorry (or another one that is shown again) takes the waiting time of a hidden rig and has nothing to pay.
--  * Half price: for the first 12 months of the business, one date for all rigs. Before (0077): 12 paid months of each rig, and hiding a
--    rig and adding a new one every year would have been half price for ever.
--  * A coupon with free days is worth the same for one rig or for ten: 30 days for one rig are 20 days for two.
--  * A further rig has the free time of its business, not 30 days of its own.
-- Dates of today do not change when this runs. rig.fee_secs, fee_step, fee_more, fee_spare are not used any more. Safe to run again.

begin;

alter table drillrig.payment add column if not exists base_at timestamptz;   -- the date the paid months were counted from; months = 0: the date it was paid up to
alter table drillrig.payment add column if not exists starts_at timestamptz; -- the first day that was paid for (the half price year is counted from the first one)
alter table drillrig.payment add column if not exists ends_at timestamptz;   -- the last date it really gave
-- months 0 = only the missing days till the last date
alter table drillrig.payment drop constraint if exists payment_months_check;
alter table drillrig.payment add constraint payment_months_check check (months between 0 and 24);
alter table drillrig.pay_order drop constraint if exists pay_order_months_check;
alter table drillrig.pay_order add constraint pay_order_months_check check (months between 0 and 24);

/** Whole days from a to b, a started day counts; less than half a day is nothing. daysBetween in payMath.js. */
create or replace function drillrig.days_between(a timestamptz, b timestamptz)
returns integer language sql immutable set search_path = '' as $$
    select case when b - a < interval '12 hours' then 0 else ceil(extract(epoch from b - a) / 86400)::integer end;
$$;

/** It has days of its own after the free time: a payment, a coupon. */
create or replace function drillrig.has_plan(g drillrig.rig)
returns boolean language sql stable set search_path = '' as $$ select coalesce(g.paid_until > greatest(now(), g.trial_ends_at), false); $$;

/** The one last date: the latest one of the rigs in use; null = nobody has more than the free time. */
create or replace function drillrig.plan_end(p_company uuid)
returns timestamptz language sql stable security definer set search_path = '' as $$
    select max(drillrig.rig_end(g)) from drillrig.rig g where g.company_id = p_company and g.archived_at is null and drillrig.has_plan(g);
$$;

/** Months of the last confirmed payment (a yearly plan pays missing days at the price of a year). */
create or replace function drillrig.plan_period(p_company uuid)
returns integer language sql stable security definer set search_path = '' as $$
    select coalesce((select y.months from drillrig.payment y where y.company_id = p_company and y.status = 'confirmed' and y.months in (1, 6, 12) order by y.id desc limit 1), 12);
$$;

/** A business that started in time has half price in its first year. */
create or replace function drillrig.is_early(p_company uuid)
returns boolean language sql stable security definer set search_path = '' as $$
    select coalesce((select c.created_at < timestamptz '2027-04-01 00:00:00+05:30' from drillrig.company c where c.id = p_company), false);
$$;

/** Half price till: 12 months after the first paid day of the first confirmed payment; days of a coupon since then come on top. null = nothing paid yet. */
create or replace function drillrig.half_until(p_company uuid)
returns timestamptz language sql stable security definer set search_path = '' as $$
    select (x.at at time zone 'UTC' + interval '12 months') at time zone 'UTC' + make_interval(days => coalesce((select sum(u.days_added) from drillrig.coupon_use u where u.company_id = p_company and u.used_at > x.made), 0)::integer)
    from (select coalesce(y.starts_at, greatest(y.created_at, '2027-03-31 18:29:59+00'::timestamptz)) as at, y.created_at as made
          from drillrig.payment y where y.company_id = p_company and y.status = 'confirmed' order by y.created_at, y.id limit 1) x;
$$;

/** For so many months from a day: how many of them are half price. */
create or replace function drillrig.half_months(p_from timestamptz, p_months integer, p_until timestamptz)
returns integer language sql immutable set search_path = '' as $$
    select count(*)::integer from generate_series(1, p_months) k where (p_from at time zone 'UTC' + make_interval(months => k)) at time zone 'UTC' <= p_until + interval '3 days';
$$;

/** For an app from before v2.141: the half price months of the next payment, the same for every rig. */
create or replace function drillrig.half_left(p_rig uuid)
returns integer language sql stable security definer set search_path = '' as $$
    select case when not drillrig.is_early(g.company_id) then 0
                when drillrig.half_until(g.company_id) is null then 12
                else drillrig.half_months(greatest(now(), drillrig.plan_end(g.company_id), drillrig.rig_end(g)), 12, drillrig.half_until(g.company_id)) end
    from drillrig.rig g where g.id = p_rig;
$$;

/** The next payment has something at half price. */
create or replace function drillrig.is_founding(p_company uuid)
returns boolean language sql stable security definer set search_path = '' as $$
    select drillrig.is_early(p_company) and coalesce(greatest(now(), drillrig.plan_end(p_company)) + interval '1 day' < drillrig.half_until(p_company), true);
$$;

/** The sum for some rigs and months (0 = only the missing days till the last date): the same steps as payQuote in src/features/pay/payMath.js (tests/sqlOneDate.test.js keeps them equal). */
create or replace function drillrig.pay_sum(p_company uuid, p_rigs uuid[], p_months integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_last timestamptz; v_base timestamptz; v_until timestamptz; v_start timestamptz; v_before integer := 0; v_period integer; v_per integer; v_h integer := 0; v_early boolean;
        v_full integer; v_sum integer; v_found integer; v_after integer; v_off integer := 0; v_bal integer; v_use integer; v_rigs jsonb; v_whole boolean; c record;
begin
    if not coalesce((select p.fee_on from drillrig.plan_settings p where p.id), false) then return jsonb_build_object('ok', false, 'error', 'There is no fee yet. Everything is free now.'); end if;
    if p_months is null or p_months not in (0, 1, 6, 12) then return jsonb_build_object('ok', false, 'error', 'Choose how many months.'); end if;
    v_last := drillrig.plan_end(p_company);
    if p_months = 0 and v_last is null then return jsonb_build_object('ok', false, 'error', 'Choose how many months.'); end if;
    v_base := case when p_months = 0 then v_last else (select greatest(now(), v_last, max(drillrig.rig_end(g))) from drillrig.rig g where g.id = any(p_rigs) and g.company_id = p_company) end;
    select min(greatest(now(), drillrig.rig_end(g))) into v_start from drillrig.rig g
        where g.id = any(p_rigs) and g.company_id = p_company and (p_months > 0 or drillrig.days_between(greatest(now(), drillrig.rig_end(g)), v_base) > 0);
    if v_start is null then return jsonb_build_object('ok', false, 'base', v_base, 'error', 'Nothing to pay: these rigs already run till the last date.'); end if;
    -- For the missing days the rigs that run till the last date come first, a hidden one with its paid time too: the same price with or without more months.
    select count(*) into v_before from drillrig.rig g where g.company_id = p_company and (g.archived_at is null or drillrig.has_plan(g)) and v_base - drillrig.rig_end(g) < interval '12 hours';
    v_period := case when p_months > 0 then p_months else drillrig.plan_period(p_company) end;
    v_per := case v_period when 12 then 365 when 6 then 182 else 30 end;
    v_early := drillrig.is_early(p_company);
    v_until := case when v_early then coalesce(drillrig.half_until(p_company), ((case when p_months > 0 then v_base else v_start end) at time zone 'UTC' + interval '12 months') at time zone 'UTC') else '-infinity'::timestamptz end;
    if p_months > 0 and v_early then v_h := drillrig.half_months(v_base, p_months, v_until); end if;

    select sum(l.price * p_months + l.gap), sum(l.amount + l.gap), sum(l.off), bool_and(l.half_days = l.days) and v_h = p_months,
           jsonb_agg(jsonb_build_object('id', l.id, 'step', l.step, 'amount', l.amount, 'days', l.days, 'gap', l.gap, 'off', l.off, 'pay', l.amount + l.gap - l.off) order by l.step)
        into v_full, v_sum, v_found, v_whole, v_rigs
    from (select k.*, (case when p_months > 0 then round(k.amount::numeric * v_h / (2 * p_months)) else 0 end + case when k.days > 0 then round(k.gap::numeric * k.half_days / (2 * k.days)) else 0 end)::integer as off
          from (select b.id, b.step, b.days, drillrig.step_price(b.step, 1) as price,
                       case when p_months > 0 then drillrig.step_price(b.step, p_months) else 0 end as amount,
                       case when b.days = 0 then 0 else least(greatest(round(drillrig.step_price(b.place, v_period)::numeric * b.days / v_per), case when p_months = 0 and v_period > 1 then drillrig.step_price(b.place, 1) else 0 end),
                           (select min(drillrig.step_price(b.place, m)) from unnest(array[1, 6, 12]) m where v_base - (b.start at time zone 'UTC' + make_interval(months => m)) at time zone 'UTC' < interval '12 hours')) end::integer as gap, -- never more than a month, 6 months or a year that is as long
                       case when not v_early then 0 when v_until >= v_base then b.days else least(b.days, greatest(0, ceil(extract(epoch from v_until - b.start) / 86400)))::integer end as half_days
                from (select a.id, a.start, a.days, (case when p_months > 0 then 0 else v_before end + row_number() over (order by a.created_at, a.id))::integer as step,
                             (v_before + row_number() over (partition by a.days > 0 order by a.created_at, a.id))::integer as place
                      from (select g.id, g.created_at, greatest(now(), drillrig.rig_end(g)) as start, drillrig.days_between(greatest(now(), drillrig.rig_end(g)), v_base) as days
                            from drillrig.rig g where g.id = any(p_rigs) and g.company_id = p_company) a
                      where p_months > 0 or a.days > 0) b) k) l;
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
    return jsonb_build_object('ok', true, 'rigs', v_rigs, 'count', jsonb_array_length(v_rigs), 'months', p_months, 'full', v_full, 'ahead', v_full - v_sum, 'sum', v_sum, 'founding', v_found, 'part', v_found > 0 and not v_whole, 'after', v_after,
        'base', v_base, 'start', case when p_months > 0 then v_base else v_start end, 'till', (v_base at time zone 'UTC' + make_interval(months => p_months)) at time zone 'UTC',
        'coupon', case when v_off > 0 then jsonb_build_object('id', c.id, 'code', c.code, 'kind', c.kind, 'value', c.value, 'off', v_off) end,
        'balance', v_use, 'left', v_bal - v_use, 'total', v_after - v_off - v_use);
end;
$$;

/** The paid time of one payment on its rigs: all of them end on the same day. p_base = the last date when the sum was made, p_from = the first day that was paid for.
    A rig that got more days in between gets the months after them. Checked so late that the missing days are over: as many days from now as each rig has paid for (p_parts = the sum). */
drop function if exists drillrig.pay_extend(uuid, uuid[], integer, integer[]);
drop function if exists drillrig.pay_extend(uuid, uuid[], integer, timestamptz);
drop function if exists drillrig.pay_extend(uuid, uuid[], integer, timestamptz, timestamptz);
create or replace function drillrig.pay_extend(p_company uuid, p_rigs uuid[], p_months integer, p_base timestamptz, p_parts jsonb default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer; v_base timestamptz;
begin
    perform 1 from drillrig.company c where c.id = p_company for update;
    v_base := coalesce(p_base, greatest(now(), drillrig.plan_end(p_company))); -- a payment from before 0078 has none
    -- Each rig gets the days it has paid for, not more: in between it can have given its place to another lorry (hidden, take_place).
    update drillrig.rig g set paid_until = case
            when p_months = 0 and v_base < now() then x.cur + make_interval(days => x.days)
            else (x.start at time zone 'UTC' + make_interval(months => p_months)) at time zone 'UTC' end
        from (select c.id, c.cur, c.days, case when v_base - c.cur < interval '12 hours' then greatest(c.cur, v_base) else least(v_base, c.cur + make_interval(days => c.days)) end as start
              from (select r.id, greatest(now(), drillrig.rig_end(r)) as cur,
                           coalesce((select (j->>'days')::integer from jsonb_array_elements(case when jsonb_typeof(p_parts->'rigs') = 'array' then p_parts->'rigs' end) j where j->>'id' = r.id::text), case when p_base is null then 36500 else 0 end) as days
                    from drillrig.rig r where r.company_id = p_company and r.id = any(p_rigs)) c) x
        where g.id = x.id and (p_months > 0 or x.days > 0);
    get diagnostics n = row_count;
    update drillrig.member m set access_rev = m.access_rev + 1 where m.company_id = p_company; -- phones refresh access
    return n;
end;
$$;

/** The day all rigs of a payment run till. */
create or replace function drillrig.pay_end(p_rigs uuid[])
returns timestamptz language sql stable security definer set search_path = '' as $$ select min(drillrig.rig_end(g)) from drillrig.rig g where g.id = any(p_rigs); $$;

/** One payment after the other for the same rig: a second one that waits would be counted from a date that is not true any more (and half price twice). */
create or replace function drillrig.pay_waits(p_company uuid, p_rigs uuid[])
returns text language sql stable security definer set search_path = '' as $$
    select case when exists (select 1 from drillrig.payment y where y.company_id = p_company and y.status = 'pending' and y.rig_ids && p_rigs) then 'Your last payment for these rigs is being checked. Wait for it before you pay again.'
                when (select count(*) from drillrig.payment y where y.company_id = p_company and y.status = 'pending') >= 5 then 'Five payments are being checked. Wait for them before you pay again.' end;
$$;

create or replace function drillrig.pay_settle(p_id bigint, p_ok boolean, p_note text, p_by uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare p drillrig.payment; n integer := 0; r record; q jsonb;
begin
    perform 1 from drillrig.company c where c.id = (select y.company_id from drillrig.payment y where y.id = p_id) for update; -- one yes after the other for a business
    select * into p from drillrig.payment where id = p_id for update;
    if not found then raise exception 'payment not found' using errcode = '02000'; end if;
    if p.status <> 'pending' then raise exception 'already %', p.status using errcode = '22023'; end if;
    update drillrig.payment set status = case when p_ok then 'confirmed' else 'rejected' end, note = left(p_note, 200), decided_at = now(), decided_by = p_by where id = p_id;
    if p_ok then
        n := drillrig.pay_extend(p.company_id, p.rig_ids, p.months, p.base_at, p.parts);
        update drillrig.payment y set ends_at = drillrig.pay_end(p.rig_ids), starts_at = case when p.months > 0 then greatest(y.starts_at, now()) else y.starts_at end where y.id = p_id;
        update drillrig.pay_order o set status = 'paid' where o.payment_id = p_id;
        -- Another payment that waits for the same rigs comes after this one now: its sum is counted again (else two at once would both have the first half price year). What is less than that is asked, never taken by itself.
        for r in select y.* from drillrig.payment y where y.company_id = p.company_id and y.id <> p_id and y.status = 'pending' and y.months > 0 and y.rig_ids && p.rig_ids loop
            q := drillrig.pay_sum(r.company_id, r.rig_ids, r.months);
            if (q->>'ok')::boolean then update drillrig.payment y set due = greatest(0, (q->>'after')::integer - coalesce((r.parts #>> '{coupon,off}')::integer, 0) - r.balance_used) where y.id = r.id; end if;
        end loop;
        -- The person who paid need not stay on the page: a message to the owner's phones (when their alerts are on).
        perform drillrig.tell_owners(p.company_id, 'notice', jsonb_build_object('id', format('pay-%s', p_id), 'pic', 'wallet', 'title', 'Your DrillRig plan is on', 'body',
            format('₹%s received. Paid till %s.', trim(to_char(coalesce(p.paise / 100.0, p.amount), case when coalesce(p.paise, 0) % 100 = 0 then 'FM99,99,99,990' else 'FM99,99,99,990.00' end)), to_char(drillrig.pay_end(p.rig_ids) at time zone 'Asia/Kolkata', 'FMDD Mon YYYY'))));
        begin -- who brought them gets the money now; a mistake there never stops a payment
            for r in select x.id from drillrig.referral x where x.referred_company = p.company_id and x.status = 'pending' loop perform drillrig.settle_referral(r.id); end loop;
        exception when others then raise warning 'drillrig refer: %', sqlerrm; end;
    else -- the coupon and the balance go back; the order waits for the money again
        update drillrig.coupon_use set settled_at = null where id = p.coupon_use_id;
        if p.balance_used > 0 then insert into drillrig.balance_entry (company_id, amount, kind, payment_id) values (p.company_id, p.balance_used, 'back', p_id); end if;
        update drillrig.pay_order o set payment_id = null where o.payment_id = p_id;
    end if;
    return n;
end;
$$;

create or replace function drillrig.pay_submit(p_company uuid, p_rigs uuid[], p_months integer, p_amount integer, p_utr text, p_by uuid, p_wait boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_utr text := nullif(regexp_replace(coalesce(p_utr, ''), '\s', '', 'g'), ''); v_rigs uuid[]; v_id bigint; v_bad text; q jsonb; v_off integer := 0; v_use integer := 0; v_due integer; v_coupon bigint; v_free boolean; v_steps integer[]; n integer;
begin
    v_free := v_utr is null and p_amount = 0; -- coupon and balance cover everything: no UPI, no UTR
    if not v_free then
        if coalesce(v_utr, '') !~ '^[0-9]{12}$' then return jsonb_build_object('ok', false, 'error', 'The UTR is the 12-digit number on the payment. Check it.'); end if;
        if p_amount is null or p_amount < 1 or p_amount > 10000000 then return jsonb_build_object('ok', false, 'error', 'Enter the amount you paid.'); end if;
    end if;
    if p_months is null or p_months not in (0, 1, 6, 12) then return jsonb_build_object('ok', false, 'error', 'Choose how many months.'); end if;
    v_bad := drillrig.pay_rigs_problem(p_company, p_rigs);
    if v_bad is not null then return jsonb_build_object('ok', false, 'error', v_bad); end if;
    select array_agg(distinct r order by r) into v_rigs from unnest(p_rigs) r;
    perform 1 from drillrig.company c where c.id = p_company for update; -- one payment after the other: a coupon or a rupee is never used twice

    if v_utr is not null and exists (select 1 from drillrig.payment where utr = v_utr and status <> 'rejected') then
        return jsonb_build_object('ok', false, 'error', 'This UTR was already sent. We will check it soon.');
    end if;
    -- Money that was sent is never refused (the sum and the own amount are, before anybody pays). Only a pile of made up numbers is.
    v_bad := case when v_free then drillrig.pay_waits(p_company, v_rigs)
                  when not p_wait and (select count(*) from drillrig.payment y where y.company_id = p_company and y.status = 'pending') >= 10 then 'Ten payments are being checked. Wait for them.' end;
    if v_bad is not null then return jsonb_build_object('ok', false, 'error', v_bad); end if;
    q := drillrig.pay_sum(p_company, v_rigs, p_months);
    if p_months = 0 and not (q->>'ok')::boolean and q->>'base' is null then return q; end if; -- no last date to pay up to
    select array_agg((j->>'step')::integer order by (j->>'id')::uuid) into v_steps from jsonb_array_elements(q->'rigs') j; -- the place each rig was charged for
    if v_free then
        -- A second tap on "Use my balance" is the same payment, not one more month.
        select y.id into v_id from drillrig.payment y where y.company_id = p_company and y.amount = 0 and y.rig_ids = v_rigs and y.months = p_months and y.created_at > now() - interval '1 minute' order by y.id desc limit 1;
        if v_id is not null then return jsonb_build_object('ok', true, 'id', v_id, 'paid', true, 'left', drillrig.balance_of(p_company)); end if;
        if not (q->>'ok')::boolean then return q; end if;
        if (q->>'total')::integer > 0 then return jsonb_build_object('ok', false, 'changed', true, 'error', format('The amount changed: now ₹%s to pay. Check it again.', q->>'total')); end if;
    end if;
    if (q->>'ok')::boolean then
        -- What was not paid by UPI comes from the coupon first, then from My balance. Somebody who paid the full amount keeps both.
        v_due := (q->>'after')::integer;
        if p_amount < v_due and q->'coupon' <> 'null'::jsonb then
            v_off := (q #>> '{coupon,off}')::integer; v_coupon := (q #>> '{coupon,id}')::bigint;
        end if;
        v_use := least(greatest(drillrig.balance_of(p_company), 0), greatest(v_due - v_off - p_amount, 0));
        v_due := v_due - v_off - v_use;
        q := q || jsonb_build_object('coupon', case when v_off > 0 then q->'coupon' end, 'balance', v_use, 'total', v_due);
    end if;

    if p_wait then perform set_config('drillrig.pay_wait', '1', true); end if;
    insert into drillrig.payment (company_id, rig_ids, months, amount, utr, created_by, due, balance_used, coupon_use_id, parts, status, decided_at, note, rig_steps, base_at, starts_at)
    values (p_company, v_rigs, p_months, p_amount, v_utr, p_by, v_due, v_use, v_coupon, case when (q->>'ok')::boolean then q - 'ok' - 'left' end,
            case when v_free then 'confirmed' else 'pending' end, case when v_free then now() end, case when v_free then 'Nothing to pay by UPI' end, v_steps,
            coalesce((q->>'base')::timestamptz, greatest(now(), drillrig.plan_end(p_company))), coalesce((q->>'start')::timestamptz, now()))
    returning id into v_id;
    perform set_config('drillrig.pay_wait', '', true);
    if v_use > 0 then insert into drillrig.balance_entry (company_id, amount, kind, payment_id) values (p_company, -v_use, 'pay', v_id); end if;
    if v_coupon is not null then update drillrig.coupon_use set settled_at = now() where id = v_coupon; end if;
    if v_free then
        n := drillrig.pay_extend(p_company, v_rigs, p_months, (q->>'base')::timestamptz, q);
        update drillrig.payment y set ends_at = drillrig.pay_end(v_rigs) where y.id = v_id;
    end if;
    return jsonb_build_object('ok', true, 'id', v_id, 'paid', v_free, 'left', drillrig.balance_of(p_company));
end;
$$;

/** The paid place on this rig came from another lorry less than 30 days ago: from when it may go to the next one (null = at once). Else one paid rig could serve many lorries in turn. */
alter table drillrig.rig_move add column if not exists place boolean not null default false; -- true: take_place did it
create or replace function drillrig.place_from(r drillrig.rig)
returns timestamptz language sql stable security definer set search_path = '' as $$
    select max(m.at) + interval '30 days' from drillrig.rig_move m where m.company_id = r.company_id and m.to_rig = r.id and m.place and m.at > now() - interval '30 days';
$$;

create or replace function drillrig.rig_json(r drillrig.rig)
returns jsonb language sql stable set search_path = '' as $$
    select jsonb_build_object(
        'id', r.id, 'name', r.name, 'bill_prefix', r.bill_prefix, 'color', r.color,
        'trial_ends_at', r.trial_ends_at, 'paid_until', r.paid_until,
        'archived', r.archived_at is not null, 'archived_at', r.archived_at,
        'active', r.archived_at is null and now() < greatest(r.trial_ends_at, coalesce(r.paid_until, '-infinity'::timestamptz)),
        'place_from', case when r.archived_at is not null and r.paid_until > now() then drillrig.place_from(r) end
    );
$$;

/** A rig takes the longer paid time that waits on a hidden rig (they change places): a new lorry, or one that is shown again. No day is made by it. */
create or replace function drillrig.take_place(p_company uuid, p_rig uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare g drillrig.rig; h drillrig.rig;
begin
    select * into g from drillrig.rig x where x.id = p_rig and x.company_id = p_company and x.archived_at is null;
    if not found then return false; end if;
    select * into h from drillrig.rig x where x.company_id = p_company and x.id <> p_rig and x.archived_at is not null and drillrig.has_plan(x) and x.paid_until > drillrig.rig_end(g) + interval '12 hours' and drillrig.place_from(x) is null order by x.paid_until desc, x.id limit 1;
    if not found then return false; end if;
    update drillrig.rig x set paid_until = h.paid_until where x.id = p_rig;
    update drillrig.rig x set paid_until = g.paid_until where x.id = h.id;
    insert into drillrig.rig_move (company_id, from_rig, to_rig, gave_secs, moved_secs, back_at, place)
        select p_company, h.id, p_rig, s.n, s.n, now(), true from (select floor(extract(epoch from h.paid_until - greatest(now(), h.trial_ends_at)))::bigint as n) s;
    return true;
end;
$$;

/** Free days of a coupon: the worth of so many days of ONE rig, for all rigs in use. */
create or replace function drillrig.gift_days(p_company uuid, p_days integer)
returns integer language sql stable security definer set search_path = '' as $$
    select case when coalesce(p_days, 0) <= 0 then 0 else greatest(1, round(p_days::numeric * drillrig.step_price(1, 12) / coalesce(nullif((select sum(drillrig.step_price(s.step, 12)) from drillrig.rig_steps(p_company) s), 0), drillrig.step_price(1, 12))))::integer end;
$$;

/** Free days of a coupon, a friend or the DrillRig team, after everything a rig already has. */
create or replace function drillrig.extend_rigs(p_company uuid, p_days integer, p_rig uuid default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
    if coalesce(p_days, 0) = 0 then return 0; end if;
    update drillrig.rig g set paid_until = case
            when p_days > 0 then greatest(now(), drillrig.rig_end(g)) + make_interval(days => p_days)
            else drillrig.rig_end(g) + make_interval(days => p_days) end
    where g.company_id = p_company and g.archived_at is null and (p_rig is null or g.id = p_rig);
    get diagnostics n = row_count;
    update drillrig.member m set access_rev = m.access_rev + 1 where m.company_id = p_company; -- phones refresh access
    return n;
end;
$$;

/** Before a rig is hidden: what stays. (days, from, to, rigs, pending: an app from before v2.141 then says nothing about days that move.) */
create or replace function public.drillrig_hide_check(p_company uuid, p_rig uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare g drillrig.rig;
begin
    perform drillrig.require_owner(p_company);
    select * into g from drillrig.rig x where x.id = p_rig and x.company_id = p_company and x.archived_at is null;
    if not found then raise exception 'rig not found' using errcode = '02000'; end if;
    return jsonb_build_object('days', 0, 'free', 0, 'from', null, 'to', null, 'pending', 0, 'price', null, 'rigs', '[]'::jsonb,
        'till', case when drillrig.has_plan(g) then g.paid_until end, -- its paid time, which waits
        'place_from', drillrig.place_from(g), -- it came from another lorry a short time ago: from when a new lorry can have it
        'paid', (select count(*) from drillrig.rig x where x.company_id = p_company and drillrig.has_plan(x)), -- rigs that are paid, this one too
        'waits', (select count(*) from drillrig.payment y where y.company_id = p_company and y.status = 'pending' and p_rig = any(y.rig_ids)));
end;
$$;

create or replace function public.drillrig_archive_rig(p_company uuid, p_rig uuid, p_archived boolean, p_to uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare g drillrig.rig; v_took boolean := false;
begin
    perform drillrig.require_owner(p_company);
    perform 1 from drillrig.company c where c.id = p_company for update; -- one after the other
    if p_archived and (select count(*) from drillrig.rig x where x.company_id = p_company and x.archived_at is null and x.id <> p_rig) = 0 then
        raise exception 'keep at least one rig' using errcode = '22023';
    end if;
    select * into g from drillrig.rig x where x.id = p_rig and x.company_id = p_company;
    if not found then raise exception 'rig not found' using errcode = '02000'; end if;
    if p_archived and g.archived_at is null then
        update drillrig.rig x set archived_at = now() where x.id = p_rig; -- its date stays with it
    elsif not p_archived and g.archived_at is not null then
        update drillrig.rig x set archived_at = null where x.id = p_rig;
        v_took := drillrig.take_place(p_company, p_rig);
    end if;
    update drillrig.member m set access_rev = m.access_rev + 1 where m.company_id = p_company; -- the other phones too
    select * into g from drillrig.rig x where x.id = p_rig;
    return drillrig.rig_json(g) || jsonb_build_object('days', 0, 'got', 0, 'took', v_took,
        'others', (select coalesce(jsonb_agg(drillrig.rig_json(x) order by x.created_at, x.id), '[]'::jsonb) from drillrig.rig x where x.company_id = p_company and x.id <> p_rig and (x.archived_at is null or v_took)));
end;
$$;

create or replace function public.drillrig_redeem_coupon(p_company uuid, p_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_code text := drillrig.clean_code(p_code); c drillrig.coupon; v_company drillrig.company;
        n_all integer; n_mine integer; n_user integer; n_rigs integer; n_tries integer; v_rigs integer := 0; v_days integer := 0;
        v_msg text;
begin
    perform drillrig.require_owner(p_company);
    perform 1 from drillrig.company x where x.id = p_company for update; -- after a payment that is being counted, not in the middle of it
    select count(*) into n_tries from drillrig.coupon_try t where t.company_id = p_company and t.at > now() - interval '1 hour';
    if n_tries >= 10 then return jsonb_build_object('ok', false, 'error', 'Too many wrong codes. Try again after an hour.'); end if;
    select * into c from drillrig.coupon where code = v_code for update;
    -- A coupon made for another business answers exactly like a wrong code: it says nothing about who has one.
    if c.id is null or not c.active or (c.for_company is not null and c.for_company <> p_company) then
        insert into drillrig.coupon_try (company_id) values (p_company);
        return jsonb_build_object('ok', false, 'error', 'This coupon code is not valid.');
    end if;
    if c.starts_at is not null and c.starts_at > now() then return jsonb_build_object('ok', false, 'error', 'This coupon has not started yet.'); end if;
    if c.ends_at is not null and c.ends_at < now() then return jsonb_build_object('ok', false, 'error', 'This coupon has expired.'); end if;
    select count(*), count(*) filter (where u.company_id = p_company), count(*) filter (where u.user_id = auth.uid())
      into n_all, n_mine, n_user from drillrig.coupon_use u where u.coupon_id = c.id;
    if c.max_uses is not null and n_all >= c.max_uses then return jsonb_build_object('ok', false, 'error', 'This coupon has been fully used.'); end if;
    if n_mine >= c.per_business or n_user >= c.per_business then return jsonb_build_object('ok', false, 'error', 'You have already used this coupon.'); end if;
    select * into v_company from drillrig.company where id = p_company;
    if c.new_only_days is not null and v_company.created_at < now() - make_interval(days => c.new_only_days) then
        return jsonb_build_object('ok', false, 'error', 'This coupon is only for new businesses.');
    end if;
    select count(*) into n_rigs from drillrig.rig g where g.company_id = p_company and g.archived_at is null;
    if n_rigs < c.min_rigs then return jsonb_build_object('ok', false, 'error', format('This coupon needs at least %s rigs.', c.min_rigs)); end if;

    v_days := case when c.kind = 'days' then c.value::integer else coalesce(c.bonus_days, 0) end;
    v_days := drillrig.gift_days(p_company, v_days); -- the same worth for one rig or for ten
    if v_days > 0 then v_rigs := drillrig.extend_rigs(p_company, v_days); end if;
    insert into drillrig.coupon_use (coupon_id, company_id, user_id, days_added, discount_kind, discount_value)
    values (c.id, p_company, auth.uid(), v_days,
            case when c.kind <> 'days' then c.kind end, case when c.kind <> 'days' then c.value end);
    v_msg := case c.kind
        when 'days' then format('%s free days added to %s rig%s.', v_days, v_rigs, case when v_rigs = 1 then '' else 's' end)
        when 'percent' then format('%s%% off is saved for your next payment.', c.value)
        else format('₹%s off is saved for your next payment.', c.value) end;
    if c.kind <> 'days' and v_days > 0 then
        v_msg := v_msg || format(' And %s free days added to %s rig%s.', v_days, v_rigs, case when v_rigs = 1 then '' else 's' end);
    end if;
    return jsonb_build_object('ok', true, 'code', c.code, 'kind', c.kind, 'value', c.value, 'days', v_days, 'rigs', v_rigs, 'message', v_msg);
end;
$$;

CREATE OR REPLACE FUNCTION public.drillrig_save_rig(p_company uuid, p_rig uuid, p_name text, p_prefix text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
    v_prefix text := upper(trim(coalesce(p_prefix, '')));
    v_rig drillrig.rig;
begin
    perform drillrig.require_owner(p_company);
    if v_prefix !~ '^[A-Z0-9]{1,6}$' then
        raise exception 'bill prefix must be 1-6 letters or numbers' using errcode = '22023';
    end if;
    if length(trim(coalesce(p_name, ''))) not between 1 and 60 then
        raise exception 'rig name must be 1-60 characters' using errcode = '22023';
    end if;
    -- A hidden rig keeps its letters: its bills are still in the bill book, and it can be shown again.
    if exists (select 1 from drillrig.rig r where r.company_id = p_company and r.bill_prefix = v_prefix
               and r.id is distinct from p_rig) then
        raise exception 'another rig already uses prefix %', v_prefix using errcode = '23505';
    end if;

    if p_rig is null then
        perform 1 from drillrig.company c where c.id = p_company for update; -- two phones at once never take the same paid place
        if (select count(*) from drillrig.rig r where r.company_id = p_company) >= 50 then
            raise exception 'too many rigs' using errcode = '54000';
        end if;
        insert into drillrig.rig (company_id, name, bill_prefix, created_by)
        values (p_company, trim(p_name), v_prefix, auth.uid())
        returning * into v_rig;
        -- The free time is one date too: a further rig has the free time of the business, never days of its own.
        update drillrig.rig g set trial_ends_at = x.till
            from (select max(r.trial_ends_at) as till from drillrig.rig r where r.company_id = p_company and r.id <> v_rig.id) x
            where g.id = v_rig.id and x.till is not null;
        perform drillrig.take_place(p_company, v_rig.id); -- a hidden rig's paid time waits for a new lorry
        select * into v_rig from drillrig.rig g where g.id = v_rig.id;
    else
        update drillrig.rig set name = trim(p_name), bill_prefix = v_prefix
        where id = p_rig and company_id = p_company
        returning * into v_rig;
        if not found then raise exception 'rig not found' using errcode = '02000'; end if;
    end if;
    return drillrig.rig_json(v_rig);
end;
$function$;


/** As in 0070, with what a receipt needs: the names of the rigs, the date it was paid till, the sum and what came off. */
create or replace function public.drillrig_my_payments(p_company uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
    perform drillrig.require_owner(p_company);
    return coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'rig_ids', p.rig_ids, 'months', p.months, 'amount', p.amount, 'paise', p.paise, 'balance', p.balance_used, 'utr', p.utr,
            'status', p.status, 'note', p.note, 'created_at', p.created_at, 'decided_at', p.decided_at,
            'rigs', (select string_agg(g.name, ', ' order by g.created_at, g.id) from drillrig.rig g where g.id = any(p.rig_ids)),
            'till', coalesce(p.ends_at, case when p.base_at is not null then (p.base_at at time zone 'UTC' + make_interval(months => p.months)) at time zone 'UTC' end), -- null: paid before 0078
            'sum', p.parts->'sum', 'founding', p.parts->'founding', 'coupon', p.parts #> '{coupon,off}') order by p.created_at desc, p.id desc)
        from (select * from drillrig.payment where company_id = p_company order by created_at desc, id desc limit 100) p), '[]'::jsonb);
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
                    -- one date for all rigs: half price in the first year at all, till when (null = nothing paid yet), months of the last payment
                    'early', drillrig.is_early(p_company), 'free_used', v_company.free_used, 'half_until', drillrig.half_until(p_company), 'period', drillrig.plan_period(p_company),
                    -- for an app from before: the months at half price that the next payment has, the same for every rig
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

-- ---------------------------------------------------------------------------
-- Money and whose it is: the gaps found on 28 Dec 2026
-- ---------------------------------------------------------------------------

create or replace function public.drillrig_pay_quote(p_company uuid, p_rigs uuid[], p_months integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_bad text;
begin
    perform drillrig.require_owner(p_company);
    v_bad := coalesce(drillrig.pay_rigs_problem(p_company, p_rigs), drillrig.pay_waits(p_company, p_rigs));
    if v_bad is not null then return jsonb_build_object('ok', false, 'error', v_bad); end if;
    return drillrig.pay_sum(p_company, (select array_agg(distinct r) from unnest(p_rigs) r), p_months);
end;
$$;

/** As in 0070. New: not while a payment for these rigs is being checked, and when the script in the owner's Gmail is silent the super admin hears it (once in 6 hours). */
create or replace function public.drillrig_pay_order(p_company uuid, p_rigs uuid[], p_months integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_bad text; q jsonb; v_rigs uuid[]; o drillrig.pay_order; v_total integer; v_paise integer;
begin
    perform drillrig.require_owner(p_company);
    v_bad := coalesce(drillrig.pay_rigs_problem(p_company, p_rigs), drillrig.pay_waits(p_company, p_rigs));
    if v_bad is not null then return jsonb_build_object('ok', false, 'error', v_bad); end if;
    select array_agg(distinct r order by r) into v_rigs from unnest(p_rigs) r;
    q := drillrig.pay_sum(p_company, v_rigs, p_months);
    if not (q->>'ok')::boolean then return q; end if;
    v_total := (q->>'total')::integer;
    if v_total < 10 then return q; end if; -- nothing to pay, or too little to take paise off: the way with the UPI number
    perform pg_advisory_xact_lock(700070); -- one after the other: two people never get the same amount
    select * into o from drillrig.pay_order x where x.company_id = p_company and x.status = 'open' and x.payment_id is null and x.rig_ids = v_rigs and x.months = p_months and x.total = v_total
        and x.created_at > now() - interval '1 day' order by x.created_at desc limit 1;
    if not found then
        if (select count(*) from drillrig.pay_order x where x.company_id = p_company and x.created_at > now() - interval '1 day') >= 20 then return q; end if;
        -- up to 99 paise less; when all of these are taken this week, up to ₹5 less
        select v_total * 100 - k into v_paise from generate_series(1, 499) k
            where k % 100 <> 0 and v_total * 100 - k >= 100 and not exists (select 1 from drillrig.pay_order x where x.paise = v_total * 100 - k and x.created_at > now() - interval '8 days')
            order by k / 100, random() limit 1;
        if v_paise is null then return q; end if;
        insert into drillrig.pay_order (company_id, rig_ids, months, total, paise, created_by) values (p_company, v_rigs, p_months, v_total, v_paise, auth.uid()) returning * into o;
        delete from drillrig.pay_order x where x.status = 'open' and x.payment_id is null and x.created_at < now() - interval '30 days';
    end if;
    if exists (select 1 from drillrig.bank_key k where k.seen_at < now() - interval '90 minutes')
       and not exists (select 1 from drillrig.admin_news w where w.kind = 'adm_pay' and w.data->>'step' = 'silent' and w.at > now() - interval '6 hours') then
        perform drillrig.admin_tell('payment', 'adm_pay', jsonb_build_object('id', 'silent', 'step', 'silent', 'business', (select left(c.name, 60) from drillrig.company c where c.id = p_company)));
    end if;
    return q || jsonb_build_object('id', o.id, 'paise', o.paise);
end;
$$;

/** Orders this money could be for: of the last 7 days up to ₹5 beside its sum; of the last 30 days, also paid ones, when it is the amount or the sum itself.
    Before (0070): money that came twice, or after 7 days, was not kept and nobody heard of it. */
create or replace function drillrig.pay_fits(p_paise integer)
returns setof drillrig.pay_order language sql stable security definer set search_path = '' as $$
    select * from drillrig.pay_order o where (o.status = 'open' and o.created_at > now() - interval '7 days' and (o.paise = p_paise or abs(o.total * 100 - p_paise) <= 500))
        or (o.created_at > now() - interval '30 days' and p_paise in (o.paise, o.total * 100));
$$;

/** The one order this round amount can be for; nothing when it is not clear. Another business that asked for the same sum in the last 7 days (0071: 24 hours) can be the one who pays now. */
create or replace function drillrig.pay_by_time(m drillrig.bank_mail)
returns setof drillrig.pay_order language sql stable security definer set search_path = '' as $$
    with f as (select * from drillrig.pay_order o where o.total * 100 = m.paise and o.created_at > m.at - interval '7 days' and o.created_at < m.at + interval '5 minutes')
    select * from f where m.sure and f.status = 'open' and f.created_at > m.at - interval '30 minutes'
        and (select count(distinct x.company_id) from f x) = 1 and (select count(*) from f x where x.status = 'open' and x.created_at > m.at - interval '30 minutes') = 1;
$$;

/** This money pays this order. False = something does not fit (the caller asks the super admin); then nothing was changed. */
create or replace function drillrig.pay_order_by_mail(o drillrig.pay_order, m drillrig.bank_mail, p_by uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare r jsonb; v_id bigint := o.payment_id; v_due integer;
begin
    if v_id is null or (select y.status from drillrig.payment y where y.id = v_id) is distinct from 'pending' then
        r := drillrig.pay_submit(o.company_id, o.rig_ids, o.months, o.total, m.utr, o.created_by, true);
        if not (r->>'ok')::boolean then return false; end if;
        v_id := (r->>'id')::bigint;
        update drillrig.pay_order x set payment_id = v_id where x.id = o.id;
    end if;
    -- The price, a coupon or the balance changed since the order was made: not by itself. A few rupees less are right: missing days cost less each day.
    select y.due into v_due from drillrig.payment y where y.id = v_id;
    if p_by is null and (v_due is null or v_due > o.total or o.total - v_due > greatest(10, o.total / 10)) then raise exception 'the sum changed'; end if;
    perform drillrig.pay_by_mail(v_id, m, p_by);
    return true;
exception when others then
    raise warning 'drillrig pay order: %', sqlerrm;
    return false;
end;
$$;

create or replace function drillrig.pay_by_mail(p_payment bigint, m drillrig.bank_mail, p_by uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare p drillrig.payment;
begin
    perform 1 from drillrig.company c where c.id = (select y.company_id from drillrig.payment y where y.id = p_payment) for update; -- the same order of locks as pay_settle
    -- a wrong UPI number that was typed gives way to the one the bank says
    update drillrig.payment y set utr = m.utr, paise = m.paise, auto = p_by is null where y.id = p_payment returning * into p;
    perform drillrig.pay_settle(p_payment, true, case when p_by is null then 'Found by itself, from the bank mail' else 'Chosen by hand' end, p_by);
    update drillrig.bank_mail b set status = 'done', payment_id = p_payment where b.utr = m.utr;
    perform drillrig.pay_news('got', m, p.company_id, p.rig_ids);
end;
$$;
revoke all on function drillrig.pay_by_mail(bigint, drillrig.bank_mail, uuid) from public, anon, authenticated;

/** As in 0071; a typed UPI number is found by itself only with the whole sum. */
create or replace function public.drillrig_bank_mail(p_key text, p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare x jsonb; m drillrig.bank_mail; o drillrig.pay_order; y drillrig.payment; v_done integer := 0; v_ask integer := 0;
begin
    if p_key is null or length(p_key) > 200 or not exists (select 1 from drillrig.bank_key k where k.hash = encode(sha256(convert_to(p_key, 'UTF8')), 'hex')) then
        raise exception 'not allowed' using errcode = '42501';
    end if;
    update drillrig.bank_key set seen_at = now() where id = 1;
    if p is null or jsonb_typeof(p) <> 'array' then return jsonb_build_object('ok', true, 'done', 0, 'ask', 0); end if;
    for x in select e from jsonb_array_elements(p) with ordinality t(e, n) where t.n <= 20 loop
        begin
            if coalesce(x->>'utr', '') !~ '^[0-9]{12}$' or coalesce(x->>'paise', '') !~ '^[0-9]{3,10}$' or (x->>'paise')::bigint > 1000000000 then continue; end if;
            if exists (select 1 from drillrig.bank_mail b where b.utr = x->>'utr') then continue; end if; -- the same mail again
            m := row(x->>'utr', (x->>'paise')::integer, left(regexp_replace(coalesce(x->>'payer', ''), '[^A-Za-z .&'']', '', 'g'), 60), coalesce((x->>'at')::timestamptz, now()), coalesce((x->>'sure')::boolean, false), 'open', null, now())::drillrig.bank_mail;
            select * into y from drillrig.payment z where z.utr = m.utr and z.status <> 'rejected';
            if not found and not exists (select 1 from drillrig.pay_fits(m.paise)) then continue; end if; -- other money of the owner: not kept
            insert into drillrig.bank_mail select m.*;
            if y.status = 'confirmed' then update drillrig.bank_mail b set status = 'done', payment_id = y.id where b.utr = m.utr; continue; end if;
            if y.status = 'pending' and m.sure and y.due = y.amount and y.created_at > now() - interval '7 days' -- an old sum is looked at
               and (abs(y.amount * 100 - m.paise) < 100 or exists (select 1 from drillrig.pay_order w where w.company_id = y.company_id and w.total = y.amount and w.paise = m.paise)) then -- the sum, or the own amount of this business (0071: any 5 rupees less)
                perform drillrig.pay_by_mail(y.id, m, null); v_done := v_done + 1; continue;
            end if;
            if y.id is null and m.sure then
                select * into o from drillrig.pay_order z where z.status = 'open' and z.paise = m.paise and z.created_at > now() - interval '7 days' and m.at > z.created_at - interval '5 minutes' order by z.created_at desc limit 1;
                if not found then select * into o from drillrig.pay_by_time(m); end if;
                if o.id is not null and drillrig.pay_order_by_mail(o, m, null) then v_done := v_done + 1; continue; end if;
            end if;
            perform drillrig.pay_news('whose', m); v_ask := v_ask + 1;
        exception when others then raise warning 'drillrig bank mail: %', sqlerrm; end;
    end loop;
    delete from drillrig.bank_mail b where b.got_at < now() - interval '400 days';
    return jsonb_build_object('ok', true, 'done', v_done, 'ask', v_ask);
end;
$$;

/** As in 0070, with the state of the order: paid = this money came a second time. */
create or replace function public.drillrig_admin_bank()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
    perform drillrig.require_admin();
    return jsonb_build_object('made_at', (select k.made_at from drillrig.bank_key k), 'seen_at', (select k.seen_at from drillrig.bank_key k), 'fee', coalesce((select s.fee_on from drillrig.plan_settings s where s.id), false),
        'open', coalesce((select jsonb_agg(jsonb_build_object('utr', b.utr, 'paise', b.paise, 'payer', b.payer, 'at', b.at, 'sure', b.sure,
            'fits', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'company_id', o.company_id, 'business', c.name, 'paise', o.paise, 'months', o.months, 'rigs', cardinality(o.rig_ids), 'at', o.created_at, 'paid', o.status = 'paid') order by o.status = 'paid', abs(o.paise - b.paise), o.created_at desc)
                from (select * from drillrig.pay_fits(b.paise) limit 30) o join drillrig.company c on c.id = o.company_id), '[]'::jsonb)) order by b.at desc)
            from (select * from drillrig.bank_mail z where z.status = 'open' order by z.at desc limit 50) b), '[]'::jsonb));
end;
$$;

/** As in 0070, with what the bank said about this UPI number (null = no mail: look in the bank before saying yes). */
create or replace function public.drillrig_admin_payments(p_status text default 'pending')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
    perform drillrig.require_admin();
    return coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'company_id', p.company_id, 'company_name', c.name,
            'rigs', (select jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'paid_until', g.paid_until, 'trial_ends_at', g.trial_ends_at))
                     from drillrig.rig g where g.id = any(p.rig_ids)),
            'months', p.months, 'amount', p.amount, 'paise', p.paise, 'auto', p.auto, 'due', p.due, 'parts', p.parts, 'balance_used', p.balance_used, 'utr', p.utr, 'status', p.status, 'note', p.note,
            'bank', (select jsonb_build_object('paise', b.paise, 'payer', b.payer, 'sure', b.sure) from drillrig.bank_mail b where b.utr = p.utr),
            'by_email', (select u.email from auth.users u where u.id = p.created_by),
            'created_at', p.created_at, 'decided_at', p.decided_at) order by p.created_at desc)
        from drillrig.payment p join drillrig.company c on c.id = p.company_id
        where p_status is null or p.status = p_status), '[]'::jsonb);
end;
$$;

-- The free days are once for a person (owner, 28 Dec 2026): a business made after 31 March 2027 on a phone that already has a business (or with the same mobile number)
-- has the free time of that one, not 30 new days. Looked at once; the super admin can still give days.
alter table drillrig.company add column if not exists free_checked_at timestamptz;
alter table drillrig.company add column if not exists free_used boolean not null default false;
create or replace function drillrig.free_once(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare c record; v_old timestamptz;
begin
    for c in select x.id, x.created_at from drillrig.company x join drillrig.member m on m.company_id = x.id and m.role = 'owner' and m.user_id = p_user
             where x.free_checked_at is null and x.created_at >= timestamptz '2027-04-01 00:00:00+05:30' for update of x loop
        select max(g.trial_ends_at) into v_old from drillrig.company o join drillrig.rig g on g.company_id = o.id
            where o.created_at < c.created_at and (drillrig.same_phone(c.id, o.id) or drillrig.same_owner(c.id, o.id));
        update drillrig.company x set free_checked_at = now(), free_used = v_old is not null where x.id = c.id;
        if v_old is not null then
            update drillrig.rig g set trial_ends_at = least(g.trial_ends_at, v_old) where g.company_id = c.id;
            update drillrig.member m set access_rev = m.access_rev + 1 where m.company_id = c.id; -- phones refresh access
        end if;
    end loop;
end;
$$;
/** One person: the same sign-in, or two sign-ins with one mobile number. */
create or replace function drillrig.same_owner(p_a uuid, p_b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
    select exists (select 1 from drillrig.member a join drillrig.member b on b.company_id = p_b and b.role = 'owner'
        left join drillrig.profile pa on pa.user_id = a.user_id left join drillrig.profile pb on pb.user_id = b.user_id
        where a.company_id = p_a and a.role = 'owner'
          and (a.user_id = b.user_id or right(regexp_replace(pa.phone, '\D', '', 'g'), 10) = nullif(right(regexp_replace(pb.phone, '\D', '', 'g'), 10), '')));
$$;
create or replace function public.drillrig_seen(p_device text, p_opened_as text, p_os text, p_version text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
    v_uid uuid := auth.uid();
    v_dev text := left(trim(coalesce(p_device, '')), 64);
    v_as text := case when p_opened_as in ('play', 'installed', 'browser') then p_opened_as else 'browser' end;
    v_os text := case when p_os in ('android', 'ios', 'windows', 'mac', 'linux') then p_os else 'other' end;
begin
    if v_uid is null or char_length(v_dev) < 8 then return; end if;
    -- at most 20 rows per user (a new row past that is ignored)
    if exists (select 1 from drillrig.device d where d.user_id = v_uid and d.device_id = v_dev and d.opened_as = v_as)
       or (select count(*) from drillrig.device d where d.user_id = v_uid) < 20 then
        insert into drillrig.device (user_id, device_id, opened_as, os, app_version)
        values (v_uid, v_dev, v_as, v_os, left(p_version, 20))
        on conflict (user_id, device_id, opened_as)
        do update set os = excluded.os, app_version = excluded.app_version, last_seen = now();
    end if;
    perform drillrig.free_once(v_uid);
end;
$$;

-- The counting of 0064, 0067 and 0075 (money that moves between rigs) goes.
drop function if exists drillrig.reprice(uuid), drillrig.set_paid(uuid, integer, bigint, bigint), drillrig.add_paid(uuid, bigint), drillrig.paid_worth(drillrig.rig), drillrig.paid_count(drillrig.rig),
    drillrig.at_price(bigint, integer, integer), drillrig.move_path(uuid), drillrig.move_from(uuid), drillrig.next_to_end(uuid, uuid), drillrig.paid_left(drillrig.rig);

revoke all on function drillrig.days_between(timestamptz, timestamptz), drillrig.has_plan(drillrig.rig), drillrig.plan_end(uuid), drillrig.plan_period(uuid), drillrig.is_early(uuid), drillrig.half_until(uuid), drillrig.half_months(timestamptz, integer, timestamptz),
    drillrig.half_left(uuid), drillrig.is_founding(uuid), drillrig.pay_sum(uuid, uuid[], integer), drillrig.pay_extend(uuid, uuid[], integer, timestamptz, jsonb), drillrig.pay_end(uuid[]), drillrig.pay_waits(uuid, uuid[]), drillrig.pay_fits(integer), drillrig.pay_by_time(drillrig.bank_mail), drillrig.pay_order_by_mail(drillrig.pay_order, drillrig.bank_mail, uuid), drillrig.pay_settle(bigint, boolean, text, uuid),
    drillrig.pay_submit(uuid, uuid[], integer, integer, text, uuid, boolean), drillrig.take_place(uuid, uuid), drillrig.place_from(drillrig.rig), drillrig.free_once(uuid), drillrig.same_owner(uuid, uuid), drillrig.gift_days(uuid, integer), drillrig.extend_rigs(uuid, integer, uuid) from public, anon, authenticated;
revoke all on function public.drillrig_seen(text, text, text, text), public.drillrig_pay_quote(uuid, uuid[], integer), public.drillrig_pay_order(uuid, uuid[], integer), public.drillrig_admin_bank(), public.drillrig_admin_payments(text), public.drillrig_my_rewards(uuid), public.drillrig_my_payments(uuid), public.drillrig_redeem_coupon(uuid, text), public.drillrig_save_rig(uuid, uuid, text, text), public.drillrig_hide_check(uuid, uuid), public.drillrig_archive_rig(uuid, uuid, boolean, uuid) from public, anon;
revoke all on function public.drillrig_bank_mail(text, jsonb) from public, anon, authenticated;
grant execute on function public.drillrig_bank_mail(text, jsonb) to anon; -- the Gmail script, with its key
grant execute on function public.drillrig_seen(text, text, text, text), public.drillrig_pay_quote(uuid, uuid[], integer), public.drillrig_pay_order(uuid, uuid[], integer), public.drillrig_admin_bank(), public.drillrig_admin_payments(text), public.drillrig_my_rewards(uuid), public.drillrig_my_payments(uuid), public.drillrig_redeem_coupon(uuid, text), public.drillrig_save_rig(uuid, uuid, text, text), public.drillrig_hide_check(uuid, uuid), public.drillrig_archive_rig(uuid, uuid, boolean, uuid) to authenticated;

commit;
