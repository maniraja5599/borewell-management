-- DrillRig 0067: the price goes down with each further rig (owner, 25 Dec 2026, canvas boards 17 and 17A). Run after 0065 (0066 does not matter).
--
--  * plan_settings.month_inr / year_inr = rupees for the first rig, the second one, the third one ...; the last number is for every rig after it:
--        a month 299, 179, 119, 99        a year 2,499, 1,499, 999, 799        6 months = 6 x the month, 10% off.
--    They take the place of price_inr and price_more_inr (0064), which knew two prices only and were never set.
--  * NOTHING IS CHARGED YET: fee_on is false, the app shows no price. By hand, when the owner says so (first hide the Pay page in the Play app):
--        update drillrig.plan_settings set fee_on = true where id;
--    Another price later:  update drillrig.plan_settings set month_inr = '{299,179,119,99}', year_inr = '{2499,1499,999,799}' where id;
--  * The place of a rig: the oldest one in use is the first, then by the day it was added. A hidden rig has no place, the rigs after it move up one.
--  * As in 0064 the MONEY moves, not the count of days, now over all places: a rig that moves up keeps its rupees and gets fewer days for them,
--    a rig that moves down gets more. Hiding and showing in any order never makes or loses a rupee. Counted with the prices of a month.
--  * A lower price is only next to the rigs before it that run: an earlier rig that has ended is paid too, or hidden.
--  * Early users keep half of every price for as long as they stay. No bill and no free time changes. Safe to run again.

begin;

/** Prices of the places: at least one, none empty, never going up. */
create or replace function drillrig.steps_ok(p integer[])
returns boolean language sql immutable set search_path = '' as $$
    select coalesce(cardinality(p) between 1 and 10 and (select bool_and(coalesce(x.v between 1 and 1000000 and x.v <= coalesce(p[x.i - 1], x.v), false)) from unnest(p) with ordinality x(v, i)), false);
$$;

alter table drillrig.plan_settings add column if not exists month_inr integer[] not null default '{299,179,119,99}';
alter table drillrig.plan_settings add column if not exists year_inr integer[] not null default '{2499,1499,999,799}';
alter table drillrig.plan_settings add column if not exists fee_on boolean not null default false;
alter table drillrig.plan_settings drop constraint if exists plan_steps_ok;
alter table drillrig.plan_settings add constraint plan_steps_ok check (drillrig.steps_ok(month_inr) and drillrig.steps_ok(year_inr) and cardinality(month_inr) = cardinality(year_inr));

alter table drillrig.payment add column if not exists rig_steps integer[]; -- the place each rig of rig_ids was charged for, in the same order
alter table drillrig.rig add column if not exists fee_step integer not null default 1 check (fee_step >= 1); -- its paid days were counted at the price of this place (kept right by reprice)
do $$ begin
    if exists (select 1 from information_schema.columns where table_schema = 'drillrig' and table_name = 'rig' and column_name = 'fee_first') then
        update drillrig.rig set fee_step = 2 where fee_secs > 0 and not fee_first;
        update drillrig.payment y set rig_steps = (select array_agg(case when u.r is not distinct from y.first_rig then 1 else 2 end order by u.i) from unnest(y.rig_ids) with ordinality u(r, i)) where y.rig_steps is null;
    end if;
end $$;

-- The two-price functions of 0064 go; the ones that stay are written again below.
drop function if exists drillrig.pay_extend(uuid, uuid[], integer, uuid);
drop function if exists drillrig.at_price(bigint, boolean, boolean);
drop function if exists drillrig.rig_price(boolean);
drop function if exists drillrig.full_price_rig(uuid, uuid);
alter table drillrig.rig drop column if exists fee_first;
alter table drillrig.payment drop column if exists first_rig;
alter table drillrig.plan_settings drop constraint if exists plan_more_not_dearer;
alter table drillrig.plan_settings drop column if exists price_more_inr;
alter table drillrig.plan_settings drop column if exists price_inr;

/** Rupees for one rig on this place for so many months (6 months: 10% off). The same as stepPrice in src/features/pay/payMath.js. */
create or replace function drillrig.step_price(p_step integer, p_months integer)
returns integer language sql stable security definer set search_path = '' as $$
    select case p_months when 12 then p.year_inr[least(p_step, cardinality(p.year_inr))]
                         when 6 then round(p.month_inr[least(p_step, cardinality(p.month_inr))] * 540 / 100.0)::integer
                         else p.month_inr[least(p_step, cardinality(p.month_inr))] end from drillrig.plan_settings p where p.id;
$$;

/** The same money on another place: 96 days at 179 are 57 days at 299. */
create or replace function drillrig.at_price(p_secs bigint, p_from integer, p_to integer)
returns bigint language sql stable security definer set search_path = '' as $$
    select case when p_from = p_to then p_secs else round(p_secs::numeric * drillrig.step_price(p_from, 1) / drillrig.step_price(p_to, 1))::bigint end;
$$;

/** The rigs in use and their places, oldest first (p_not: as if this one was hidden). */
create or replace function drillrig.rig_steps(p_company uuid, p_not uuid default null)
returns table (id uuid, step integer) language sql stable security definer set search_path = '' as $$
    select g.id, (row_number() over (order by g.created_at, g.id))::integer from drillrig.rig g where g.company_id = p_company and g.archived_at is null and g.id is distinct from p_not;
$$;

/** After a rig was hidden or shown: a rig on a new place keeps its money and gets the days for its new price. */
create or replace function drillrig.reprice(p_company uuid)
returns void language sql security definer set search_path = '' as $$
    update drillrig.rig g set fee_step = x.step, fee_secs = x.now_secs, paid_until = case when x.now_secs = x.was_secs then g.paid_until else g.paid_until + make_interval(secs => x.now_secs - x.was_secs) end
    from (select r.id, s.step, drillrig.paid_left(r) as was_secs, drillrig.at_price(drillrig.paid_left(r), r.fee_step, s.step) as now_secs
          from drillrig.rig r join drillrig.rig_steps(p_company) s on s.id = r.id) x
    where g.id = x.id and g.fee_step <> x.step;
$$;

/** The paid months of one payment on its rigs (0064). A rig that was hidden meanwhile: on the rig that has its days now.
    p_steps = the place each rig was charged for, in the order of p_rigs; what was paid counts, not the places of today. */
create or replace function drillrig.pay_extend(p_company uuid, p_rigs uuid[], p_months integer, p_steps integer[])
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer := 0; r record; v_path uuid[]; e drillrig.rig; v_month bigint; v_secs bigint;
begin
    perform 1 from drillrig.company c where c.id = p_company for update;
    perform drillrig.reprice(p_company);
    for r in select g.id, coalesce(p_steps[u.i], g.fee_step) as step from unnest(p_rigs) with ordinality u(id, i) join drillrig.rig g on g.id = u.id where g.company_id = p_company order by g.created_at, g.id loop
        v_path := drillrig.move_path(r.id);
        select * into e from drillrig.rig g where g.id = v_path[cardinality(v_path)];
        v_month := extract(epoch from (greatest(now(), drillrig.rig_end(e)) + make_interval(months => p_months)) - greatest(now(), drillrig.rig_end(e)))::bigint;
        v_secs := drillrig.at_price(v_month, r.step, e.fee_step);
        perform drillrig.add_paid(e.id, v_secs);
        update drillrig.rig_move m set gave_secs = m.gave_secs + v_month, moved_secs = m.moved_secs + v_secs, secs = m.secs + drillrig.at_price(v_month, r.step, 1)
            where m.back_at is null and m.from_rig = any(v_path) and m.from_rig <> e.id;
        n := n + 1;
    end loop;
    update drillrig.member m set access_rev = m.access_rev + 1 where m.company_id = p_company; -- phones refresh access
    return n;
end;
$$;

create or replace function public.drillrig_hide_check(p_company uuid, p_rig uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare g drillrig.rig; v_secs bigint; v_from timestamptz; v_step integer;
begin
    perform drillrig.require_owner(p_company);
    select * into g from drillrig.rig x where x.id = p_rig and x.company_id = p_company and x.archived_at is null;
    if not found then raise exception 'rig not found' using errcode = '02000'; end if;
    v_secs := drillrig.paid_left(g);
    if v_secs > 0 then v_from := drillrig.move_from(p_rig); end if;
    select s.step into v_step from drillrig.rig_steps(p_company) s where s.id = p_rig;
    return jsonb_build_object(
        'days', drillrig.days_of(v_secs),
        'free', drillrig.days_of(floor(extract(epoch from drillrig.rig_end(g) - greatest(now(), g.trial_ends_at)))::bigint - v_secs), -- of a coupon, a friend: they stay
        'from', v_from,
        'pending', (select count(*) from drillrig.payment y where y.company_id = p_company and y.status = 'pending' and p_rig = any(y.rig_ids)),
        'to', drillrig.next_to_end(p_company, p_rig),
        'step', v_step,
        -- Only when the places cost different money: then the popup says why the days are not the same.
        'price', (select jsonb_build_object('steps', to_jsonb(p.month_inr), 'half', drillrig.is_founding(p_company)) from drillrig.plan_settings p where p.id and p.fee_on and p.month_inr[1] > p.month_inr[cardinality(p.month_inr)]),
        -- For each rig that can get the days: gets = days it gets; own = its own paid days now, owns = the same money at its price after this;
        -- after = till when without the days, then = with them; was / step = its place now and after this.
        'rigs', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'till', x.till, 'was', x.was, 'step', x.step, 'own', drillrig.days_of(x.own), 'owns', drillrig.days_of(x.owns), 'gets', drillrig.days_of(x.gets),
                        'after', x.till + make_interval(secs => x.owns - x.own), 'then', greatest(now(), x.till) + make_interval(secs => x.owns - x.own + x.gets)) order by x.step), '[]'::jsonb)
                 from (select r.id, r.name, drillrig.rig_end(r) as till, a.step as was, b.step, drillrig.paid_left(r) as own, drillrig.at_price(drillrig.paid_left(r), a.step, b.step) as owns,
                              case when v_from is null then drillrig.at_price(v_secs, v_step, b.step) else 0 end as gets
                       from drillrig.rig r join drillrig.rig_steps(p_company) a on a.id = r.id join drillrig.rig_steps(p_company, p_rig) b on b.id = r.id) x));
end;
$$;

create or replace function public.drillrig_archive_rig(p_company uuid, p_rig uuid, p_archived boolean, p_to uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare g drillrig.rig; e drillrig.rig; v_to uuid := p_to; v_gave bigint := 0; v_got bigint := 0; v_base bigint := 0; v_path uuid[];
begin
    perform drillrig.require_owner(p_company);
    perform 1 from drillrig.company c where c.id = p_company for update; -- one after the other: a day never counts twice
    if p_archived and (select count(*) from drillrig.rig x where x.company_id = p_company and x.archived_at is null and x.id <> p_rig) = 0 then
        raise exception 'keep at least one rig' using errcode = '22023';
    end if;
    perform drillrig.reprice(p_company);
    select * into g from drillrig.rig x where x.id = p_rig and x.company_id = p_company;
    if not found then raise exception 'rig not found' using errcode = '02000'; end if;

    if p_archived and g.archived_at is null then
        if v_to is null then v_to := drillrig.next_to_end(p_company, p_rig);
        elsif not exists (select 1 from drillrig.rig x where x.id = v_to and x.company_id = p_company and x.archived_at is null and x.id <> p_rig) then
            raise exception 'Choose a rig that is in use for the paid days' using errcode = '22023';
        end if;
        if drillrig.move_from(p_rig) is null then
            v_gave := drillrig.paid_left(g); v_base := drillrig.at_price(v_gave, g.fee_step, 1);
            update drillrig.rig x set paid_until = case when v_gave > 0 then x.paid_until - make_interval(secs => v_gave) else x.paid_until end, fee_secs = 0 where x.id = p_rig;
            insert into drillrig.rig_move (company_id, from_rig, to_rig, gave_secs, secs) values (p_company, p_rig, v_to, v_gave, v_base);
        end if;
        update drillrig.rig x set archived_at = now() where x.id = p_rig;
        perform drillrig.reprice(p_company); -- the rigs after it move up one place
        if v_gave > 0 then
            select drillrig.at_price(v_gave, g.fee_step, x.fee_step) into v_got from drillrig.rig x where x.id = v_to;
            perform drillrig.add_paid(v_to, v_got);
            update drillrig.rig_move m set moved_secs = v_got where m.from_rig = p_rig and m.back_at is null;
        end if;
    elsif not p_archived and g.archived_at is not null then
        v_path := drillrig.move_path(p_rig); v_to := v_path[cardinality(v_path)];
        if v_to <> p_rig then
            select * into e from drillrig.rig x where x.id = v_to;
            -- What is left: never more than went over, never the days the other rig paid for itself.
            select least(drillrig.at_price(drillrig.paid_left(e), e.fee_step, 1), min(m.secs)) into v_base from drillrig.rig_move m where m.back_at is null and m.from_rig = any(v_path) and m.from_rig <> v_to;
            v_gave := least(drillrig.at_price(v_base, 1, e.fee_step), drillrig.paid_left(e));
            if v_gave > 0 then update drillrig.rig x set fee_secs = drillrig.paid_left(x) - v_gave, paid_until = x.paid_until - make_interval(secs => v_gave) where x.id = v_to; end if;
        end if;
        update drillrig.rig x set archived_at = null where x.id = p_rig;
        perform drillrig.reprice(p_company); -- it has its old place again
        if v_to <> p_rig then
            select drillrig.at_price(v_gave, e.fee_step, x.fee_step) into v_got from drillrig.rig x where x.id = p_rig;
            perform drillrig.add_paid(p_rig, v_got);
            update drillrig.rig_move m set secs = greatest(m.secs - v_base, 0), back_gave = case when m.from_rig = p_rig then v_gave else m.back_gave end, back_secs = case when m.from_rig = p_rig then v_got else m.back_secs end,
                    back_at = case when m.from_rig = p_rig then now() end
                where m.back_at is null and m.from_rig = any(v_path) and m.from_rig <> v_to;
        end if;
    end if;
    update drillrig.member m set access_rev = m.access_rev + 1 where m.company_id = p_company; -- the other phones too
    select * into g from drillrig.rig x where x.id = p_rig;
    -- days = what the hidden rig gave or got back, others = the rigs in use: the app shows their new dates at once.
    return drillrig.rig_json(g) || jsonb_build_object('days', drillrig.days_of(case when p_archived then v_gave else v_got end), 'got', drillrig.days_of(v_got),
        'others', (select coalesce(jsonb_agg(drillrig.rig_json(x) order by x.created_at, x.id), '[]'::jsonb) from drillrig.rig x where x.company_id = p_company and x.archived_at is null and x.id <> p_rig));
end;
$$;

/** The sum for some rigs and months (0064, now with a price for each place): the same steps as payQuote in src/features/pay/payMath.js. */
create or replace function drillrig.pay_sum(p_company uuid, p_rigs uuid[], p_months integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_name text; v_full integer; v_sum integer; v_found integer := 0; v_after integer; v_off integer := 0; v_bal integer; v_use integer; v_rigs jsonb; c record;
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
    if drillrig.is_founding(p_company) then v_found := round(v_sum * 50 / 100.0); end if;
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
    return jsonb_build_object('ok', true, 'rigs', v_rigs, 'count', cardinality(p_rigs), 'months', p_months, 'full', v_full, 'ahead', v_full - v_sum, 'sum', v_sum, 'founding', v_found, 'after', v_after,
        'coupon', case when v_off > 0 then jsonb_build_object('id', c.id, 'code', c.code, 'kind', c.kind, 'value', c.value, 'off', v_off) end,
        'balance', v_use, 'left', v_bal - v_use, 'total', v_after - v_off - v_use);
end;
$$;

-- 0064, now it keeps the place each rig was charged for.
create or replace function public.drillrig_submit_payment(p_company uuid, p_rigs uuid[], p_months integer, p_amount integer, p_utr text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_utr text := nullif(regexp_replace(coalesce(p_utr, ''), '\s', '', 'g'), ''); v_rigs uuid[]; v_id bigint; v_bad text; q jsonb; v_off integer := 0; v_use integer := 0; v_due integer; v_coupon bigint; v_free boolean; v_steps integer[]; n integer;
begin
    perform drillrig.require_owner(p_company);
    v_free := v_utr is null and p_amount = 0; -- coupon and balance cover everything: no UPI, no UTR
    if not v_free then
        if coalesce(v_utr, '') !~ '^[0-9]{12}$' then return jsonb_build_object('ok', false, 'error', 'The UTR is the 12-digit number on the payment. Check it.'); end if;
        if p_amount is null or p_amount < 1 or p_amount > 10000000 then return jsonb_build_object('ok', false, 'error', 'Enter the amount you paid.'); end if;
    end if;
    if p_months is null or p_months < 1 or p_months > 24 then return jsonb_build_object('ok', false, 'error', 'Choose how many months.'); end if;
    v_bad := drillrig.pay_rigs_problem(p_company, p_rigs);
    if v_bad is not null then return jsonb_build_object('ok', false, 'error', v_bad); end if;
    select array_agg(distinct r order by r) into v_rigs from unnest(p_rigs) r;
    perform 1 from drillrig.company c where c.id = p_company for update; -- one payment after the other: a coupon or a rupee is never used twice

    if v_utr is not null and exists (select 1 from drillrig.payment where utr = v_utr and status <> 'rejected') then
        return jsonb_build_object('ok', false, 'error', 'This UTR was already sent. We will check it soon.');
    end if;
    q := drillrig.pay_sum(p_company, v_rigs, p_months);
    select array_agg(x.step order by x.id) into v_steps from drillrig.rig_steps(p_company) x where x.id = any(v_rigs); -- the same order as v_rigs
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

    insert into drillrig.payment (company_id, rig_ids, months, amount, utr, created_by, due, balance_used, coupon_use_id, parts, status, decided_at, note, rig_steps)
    values (p_company, v_rigs, p_months, p_amount, v_utr, auth.uid(), v_due, v_use, v_coupon, case when (q->>'ok')::boolean then q - 'ok' - 'left' end,
            case when v_free then 'confirmed' else 'pending' end, case when v_free then now() end, case when v_free then 'Nothing to pay by UPI' end, v_steps)
    returning id into v_id;
    if v_use > 0 then insert into drillrig.balance_entry (company_id, amount, kind, payment_id) values (p_company, -v_use, 'pay', v_id); end if;
    if v_coupon is not null then update drillrig.coupon_use set settled_at = now() where id = v_coupon; end if;
    if v_free then n := drillrig.pay_extend(p_company, v_rigs, p_months, v_steps); end if;
    return jsonb_build_object('ok', true, 'id', v_id, 'paid', v_free, 'left', drillrig.balance_of(p_company));
end;
$$;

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
        n := drillrig.pay_extend(p.company_id, p.rig_ids, p.months, p.rig_steps);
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
        'plan', (select jsonb_build_object('founding', drillrig.is_founding(p_company),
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

revoke all on function drillrig.steps_ok(integer[]), drillrig.step_price(integer, integer), drillrig.at_price(bigint, integer, integer), drillrig.rig_steps(uuid, uuid), drillrig.reprice(uuid),
    drillrig.pay_extend(uuid, uuid[], integer, integer[]), drillrig.pay_sum(uuid, uuid[], integer) from public, anon, authenticated;
revoke all on function public.drillrig_hide_check(uuid, uuid), public.drillrig_archive_rig(uuid, uuid, boolean, uuid), public.drillrig_my_rewards(uuid),
    public.drillrig_submit_payment(uuid, uuid[], integer, integer, text), public.drillrig_admin_confirm_payment(bigint, boolean, text) from public, anon;
grant execute on function public.drillrig_hide_check(uuid, uuid), public.drillrig_archive_rig(uuid, uuid, boolean, uuid), public.drillrig_my_rewards(uuid),
    public.drillrig_submit_payment(uuid, uuid[], integer, integer, text), public.drillrig_admin_confirm_payment(bigint, boolean, text) to authenticated;

commit;
