-- DrillRig 0064: hide a rig, its paid days go to another rig (owner, 25 Dec 2026, canvas boards 11 to 11D). Run after 0058.
--
--  * Two prices: plan_settings.price_inr = the first rig, price_more_inr = every further rig (NULL = the same as the first).
--    "First" = the oldest rig in use. NOT DECIDED YET, both stay NULL. By hand, when the owner says the numbers:
--        update drillrig.plan_settings set price_inr = 299, price_more_inr = 199 where id;
--  * The MONEY moves, not the count of days: 96 days of a second rig (199) are 64 days on the first (299). When a rig becomes
--    the first one, or is not the first any more, its own paid days are counted again the same way (drillrig.reprice).
--    So hiding and showing in any order never makes or loses a rupee.
--  * Only days that were PAID for move (fee_secs, filled by drillrig.pay_extend). The free time till 31 March 2027 and the days
--    of a coupon or a friend stay with their rig: else somebody adds ten empty rigs, uses one coupon and puts all days on one rig.
--    Free days are used up first, so the owner always keeps as many paid days as possible.
--  * drillrig_hide_check(company, rig)            what the popup says: how many days, to which rig, till when then, and why.
--  * drillrig_archive_rig(company, rig, true, to)  hides and moves. Without "to" (an app from before) they go to the rig that ends first.
--  * drillrig_archive_rig(company, rig, false)     "Show again": what is left of them comes back.
--  * A rig can give its days 3 times in 30 days (else two rigs could take turns on one fee). After that it is still hidden,
--    its days stay on it.
--  * The lower price is only next to a first rig that runs: when the first rig has ended it is paid too, or hidden.
--  * A payment that is confirmed after its rig was hidden goes to the rig that has the days now. Before, those months were lost.
--  * One rig always stays (0003). No bill and no free time changes. Safe to run again.
--  * When a price is changed later, days that are away on another rig come back at the new prices.

begin;

alter table drillrig.rig add column if not exists fee_secs bigint not null default 0 check (fee_secs >= 0); -- paid time on it when it was last changed; read it with paid_left()
alter table drillrig.rig add column if not exists fee_first boolean not null default false; -- those days were counted at the price of a first rig (kept right by reprice)
alter table drillrig.payment add column if not exists first_rig uuid; -- the rig of this payment that was charged as the first one
alter table drillrig.plan_settings add column if not exists price_more_inr integer;
alter table drillrig.plan_settings drop constraint if exists plan_more_not_dearer;
alter table drillrig.plan_settings add constraint plan_more_not_dearer check (price_more_inr is null or (price_inr is not null and price_more_inr between 1 and price_inr));

create table if not exists drillrig.rig_move (
    id          bigint generated always as identity primary key,
    company_id  uuid not null references drillrig.company(id) on delete cascade,
    from_rig    uuid not null references drillrig.rig(id) on delete cascade,
    to_rig      uuid not null references drillrig.rig(id) on delete cascade,
    gave_secs   bigint not null default 0 check (gave_secs >= 0),    -- what the hidden rig gave, counted at its own price
    moved_secs  bigint not null default 0 check (moved_secs >= 0),   -- the same money on the rig that got it (0: only so that a later payment finds its way)
    secs        bigint not null default 0 check (secs >= 0),         -- what may still come back, counted at the price of a first rig
    back_gave   bigint not null default 0 check (back_gave >= 0),    -- shown again: what the other rig gave back
    back_secs   bigint not null default 0 check (back_secs >= 0),    -- ... and what that is on this rig
    at          timestamptz not null default now(),
    by_user     uuid default auth.uid(),
    back_at     timestamptz,                                          -- shown again: closed
    check (from_rig <> to_rig)
);
create unique index if not exists rig_move_open on drillrig.rig_move (from_rig) where back_at is null;
create index if not exists rig_move_company on drillrig.rig_move (company_id, id desc);
alter table drillrig.rig_move enable row level security; -- no policies: only the functions below
revoke all on drillrig.rig_move from public, anon, authenticated;

create or replace function drillrig.days_of(p_secs bigint)
returns integer language sql immutable set search_path = '' as $$ select ceil(greatest(p_secs, 0) / 86400.0)::integer; $$;

/** When the plan of a rig ends. */
create or replace function drillrig.rig_end(g drillrig.rig)
returns timestamptz language sql stable set search_path = '' as $$ select greatest(g.trial_ends_at, coalesce(g.paid_until, g.trial_ends_at)); $$;

/** Seconds that were paid for and are not used yet. */
create or replace function drillrig.paid_left(g drillrig.rig)
returns bigint language sql stable set search_path = '' as $$
    select least(g.fee_secs, greatest(0, floor(extract(epoch from drillrig.rig_end(g) - greatest(now(), g.trial_ends_at)))))::bigint;
$$;

/** Rupees a month: the first rig, or a further one. Equal while the prices are not decided. */
create or replace function drillrig.rig_price(p_first boolean)
returns integer language sql stable security definer set search_path = '' as $$
    select coalesce((select case when p_first then p.price_inr else coalesce(p.price_more_inr, p.price_inr) end from drillrig.plan_settings p where p.id), 1);
$$;

/** The same money at another price: 96 days at 199 are 64 days at 299. */
create or replace function drillrig.at_price(p_secs bigint, p_from boolean, p_to boolean)
returns bigint language sql stable security definer set search_path = '' as $$
    select case when p_from = p_to then p_secs else round(p_secs::numeric * drillrig.rig_price(p_from) / drillrig.rig_price(p_to))::bigint end;
$$;

/** The first rig of a business: the oldest one in use (p_not: as if this one was hidden). */
create or replace function drillrig.full_price_rig(p_company uuid, p_not uuid default null)
returns uuid language sql stable security definer set search_path = '' as $$
    select g.id from drillrig.rig g where g.company_id = p_company and g.archived_at is null and g.id is distinct from p_not order by g.created_at, g.id limit 1;
$$;

/** After a rig was hidden or shown: a rig that is the first one now, or is not any more, keeps its money and gets the days for its new price. */
create or replace function drillrig.reprice(p_company uuid)
returns void language sql security definer set search_path = '' as $$
    update drillrig.rig g set fee_first = x.is_first, fee_secs = x.now_secs, paid_until = case when x.now_secs = x.was_secs then g.paid_until else g.paid_until + make_interval(secs => x.now_secs - x.was_secs) end
    from (select r.id, r.id = f.id as is_first, drillrig.paid_left(r) as was_secs, drillrig.at_price(drillrig.paid_left(r), r.fee_first, r.id = f.id) as now_secs
          from drillrig.rig r, (select drillrig.full_price_rig(p_company) as id) f where r.company_id = p_company and r.archived_at is null) x
    where g.id = x.id and g.fee_first <> x.is_first;
$$;

/** Put paid time on a rig, after everything it has. */
create or replace function drillrig.add_paid(p_rig uuid, p_secs bigint)
returns void language sql security definer set search_path = '' as $$
    update drillrig.rig g set fee_secs = drillrig.paid_left(g) + p_secs, paid_until = greatest(now(), drillrig.rig_end(g)) + make_interval(secs => p_secs) where g.id = p_rig and p_secs > 0;
$$;

/** Where the days of a rig are now: itself, or over the hidden rigs to the one that has them. */
create or replace function drillrig.move_path(p_rig uuid)
returns uuid[] language plpgsql stable security definer set search_path = '' as $$
declare v uuid[] := array[p_rig]; n uuid;
begin
    loop
        select m.to_rig into n from drillrig.rig_move m where m.from_rig = v[cardinality(v)] and m.back_at is null;
        exit when n is null or n = any(v);
        v := v || n;
    end loop;
    return v;
end;
$$;

/** Days of a coupon, a friend or the DrillRig team: 0021, now they never count as paid. */
create or replace function drillrig.extend_rigs(p_company uuid, p_days integer, p_rig uuid default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
    if coalesce(p_days, 0) = 0 then return 0; end if;
    update drillrig.rig g set fee_secs = drillrig.paid_left(g), paid_until = case
            when p_days > 0 then greatest(now(), g.trial_ends_at, coalesce(g.paid_until, g.trial_ends_at)) + make_interval(days => p_days)
            else coalesce(g.paid_until, g.trial_ends_at) + make_interval(days => p_days) end
    where g.company_id = p_company and g.archived_at is null and (p_rig is null or g.id = p_rig);
    get diagnostics n = row_count;
    update drillrig.member m set access_rev = m.access_rev + 1 where m.company_id = p_company; -- phones refresh access
    return n;
end;
$$;

/** The paid months of one payment on its rigs (0058). A rig that was hidden meanwhile: on the rig that has its days now.
    p_first = the rig that was charged as the first one; what was paid counts, not which rig is the first today. */
drop function if exists drillrig.pay_extend(uuid, uuid[], integer);
create or replace function drillrig.pay_extend(p_company uuid, p_rigs uuid[], p_months integer, p_first uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer := 0; r uuid; v_path uuid[]; e drillrig.rig; v_month bigint; v_secs bigint; v_paid boolean;
begin
    perform 1 from drillrig.company c where c.id = p_company for update;
    perform drillrig.reprice(p_company);
    for r in select g.id from drillrig.rig g where g.company_id = p_company and g.id = any(p_rigs) order by g.created_at, g.id loop
        v_path := drillrig.move_path(r); v_paid := r is not distinct from p_first;
        select * into e from drillrig.rig g where g.id = v_path[cardinality(v_path)];
        v_month := extract(epoch from (greatest(now(), drillrig.rig_end(e)) + make_interval(months => p_months)) - greatest(now(), drillrig.rig_end(e)))::bigint;
        v_secs := drillrig.at_price(v_month, v_paid, e.fee_first);
        perform drillrig.add_paid(e.id, v_secs);
        update drillrig.rig_move m set gave_secs = m.gave_secs + v_month, moved_secs = m.moved_secs + v_secs, secs = m.secs + drillrig.at_price(v_month, v_paid, true)
            where m.back_at is null and m.from_rig = any(v_path) and m.from_rig <> e.id;
        n := n + 1;
    end loop;
    update drillrig.member m set access_rev = m.access_rev + 1 where m.company_id = p_company; -- phones refresh access
    return n;
end;
$$;

/** May this rig give its days now? */
create or replace function drillrig.move_from(p_rig uuid)
returns timestamptz language sql stable security definer set search_path = '' as $$
    -- null: yes. Else the day from which it may again (3 times in 30 days).
    select x.at + interval '30 days' from (select m.at from drillrig.rig_move m where m.from_rig = p_rig and m.moved_secs > 0 and m.at > now() - interval '30 days' order by m.at desc offset 2 limit 1) x;
$$;

create or replace function drillrig.next_to_end(p_company uuid, p_not uuid)
returns uuid language sql stable security definer set search_path = '' as $$
    select g.id from drillrig.rig g where g.company_id = p_company and g.archived_at is null and g.id <> p_not order by drillrig.rig_end(g), g.created_at, g.id limit 1;
$$;

create or replace function public.drillrig_hide_check(p_company uuid, p_rig uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare g drillrig.rig; v_secs bigint; v_from timestamptz; v_first uuid; v_then uuid;
begin
    perform drillrig.require_owner(p_company);
    select * into g from drillrig.rig x where x.id = p_rig and x.company_id = p_company and x.archived_at is null;
    if not found then raise exception 'rig not found' using errcode = '02000'; end if;
    v_secs := drillrig.paid_left(g);
    if v_secs > 0 then v_from := drillrig.move_from(p_rig); end if;
    v_first := drillrig.full_price_rig(p_company); v_then := drillrig.full_price_rig(p_company, p_rig);
    return jsonb_build_object(
        'days', drillrig.days_of(v_secs),
        'free', drillrig.days_of(floor(extract(epoch from drillrig.rig_end(g) - greatest(now(), g.trial_ends_at)))::bigint - v_secs), -- of a coupon, a friend: they stay
        'from', v_from,
        'pending', (select count(*) from drillrig.payment y where y.company_id = p_company and y.status = 'pending' and p_rig = any(y.rig_ids)),
        'to', drillrig.next_to_end(p_company, p_rig),
        'first', p_rig = v_first,
        -- Only when a further rig costs less: then the popup says why the days are not the same.
        'price', case when drillrig.rig_price(false) < drillrig.rig_price(true) then jsonb_build_object('first', drillrig.rig_price(true), 'more', drillrig.rig_price(false), 'half', drillrig.is_founding(p_company)) end,
        -- For each rig that can get the days: gets = days it gets; own = its own paid days now, owns = the same money at its price after this;
        -- after = till when without the days, then = with them; first = it is the first rig after this.
        'rigs', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'till', x.till, 'first', x.is_first, 'own', drillrig.days_of(x.own), 'owns', drillrig.days_of(x.owns), 'gets', drillrig.days_of(x.gets),
                        'after', x.till + make_interval(secs => x.owns - x.own), 'then', greatest(now(), x.till) + make_interval(secs => x.owns - x.own + x.gets)) order by x.created_at, x.id), '[]'::jsonb)
                 from (select r.id, r.name, r.created_at, drillrig.rig_end(r) as till, r.id = v_then as is_first, drillrig.paid_left(r) as own, drillrig.at_price(drillrig.paid_left(r), r.id = v_first, r.id = v_then) as owns,
                              case when v_from is null then drillrig.at_price(v_secs, p_rig = v_first, r.id = v_then) else 0 end as gets
                       from drillrig.rig r where r.company_id = p_company and r.archived_at is null and r.id <> p_rig) x));
end;
$$;

drop function if exists public.drillrig_archive_rig(uuid, uuid, boolean); -- one more value with a default: the old call still works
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
            v_gave := drillrig.paid_left(g); v_base := drillrig.at_price(v_gave, g.fee_first, true);
            update drillrig.rig x set paid_until = case when v_gave > 0 then x.paid_until - make_interval(secs => v_gave) else x.paid_until end, fee_secs = 0 where x.id = p_rig;
            insert into drillrig.rig_move (company_id, from_rig, to_rig, gave_secs, secs) values (p_company, p_rig, v_to, v_gave, v_base);
        end if;
        update drillrig.rig x set archived_at = now() where x.id = p_rig;
        perform drillrig.reprice(p_company); -- the next rig may be the first one now
        if v_gave > 0 then
            select drillrig.at_price(v_gave, g.fee_first, x.fee_first) into v_got from drillrig.rig x where x.id = v_to;
            perform drillrig.add_paid(v_to, v_got);
            update drillrig.rig_move m set moved_secs = v_got where m.from_rig = p_rig and m.back_at is null;
        end if;
    elsif not p_archived and g.archived_at is not null then
        v_path := drillrig.move_path(p_rig); v_to := v_path[cardinality(v_path)];
        if v_to <> p_rig then
            select * into e from drillrig.rig x where x.id = v_to;
            -- What is left: never more than went over, never the days the other rig paid for itself.
            select least(drillrig.at_price(drillrig.paid_left(e), e.fee_first, true), min(m.secs)) into v_base from drillrig.rig_move m where m.back_at is null and m.from_rig = any(v_path) and m.from_rig <> v_to;
            v_gave := least(drillrig.at_price(v_base, true, e.fee_first), drillrig.paid_left(e));
            if v_gave > 0 then update drillrig.rig x set fee_secs = drillrig.paid_left(x) - v_gave, paid_until = x.paid_until - make_interval(secs => v_gave) where x.id = v_to; end if;
        end if;
        update drillrig.rig x set archived_at = null where x.id = p_rig;
        perform drillrig.reprice(p_company); -- it may be the first rig again
        if v_to <> p_rig then
            select drillrig.at_price(v_gave, e.fee_first, x.fee_first) into v_got from drillrig.rig x where x.id = p_rig;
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

/** The sum for some rigs and months (0058, now with the lower price of a further rig): the same steps as payQuote in src/features/pay/payMath.js. */
drop function if exists drillrig.pay_sum(uuid, integer, integer);
create or replace function drillrig.pay_sum(p_company uuid, p_rigs uuid[], p_months integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_count integer := cardinality(p_rigs); v_first uuid := drillrig.full_price_rig(p_company); v_name text; v_more integer; v_one boolean; v_price integer; v_full integer; v_ahead integer; v_found integer := 0; v_after integer; v_off integer := 0; v_bal integer; v_use integer; c record;
begin
    select p.price_inr, coalesce(p.price_more_inr, p.price_inr) into v_price, v_more from drillrig.plan_settings p where p.id;
    if v_price is null then return jsonb_build_object('ok', false, 'error', 'The price is not decided yet. Everything is free now.'); end if;
    if p_months is null or p_months not in (1, 6, 12) then return jsonb_build_object('ok', false, 'error', 'Choose how many months.'); end if;
    v_one := v_first = any(p_rigs); -- one full price for a business, every further rig the lower one
    if v_more < v_price and not v_one then
        select g.name into v_name from drillrig.rig g where g.id = v_first and drillrig.rig_end(g) <= now();
        if v_name is not null then return jsonb_build_object('ok', false, 'first', v_name, 'error', format('%s has ended. Pay for it too, or hide it if you do not use it.', v_name)); end if;
    end if;
    v_full := p_months * (v_more * v_count + case when v_one then v_price - v_more else 0 end);
    v_ahead := round(v_full * case p_months when 12 then 20 when 6 then 10 else 0 end / 100.0);
    if drillrig.is_founding(p_company) then v_found := round((v_full - v_ahead) * 50 / 100.0); end if;
    v_after := v_full - v_ahead - v_found;
    -- One coupon for one payment: the one that takes off the most, the older one when equal.
    select u.id, k.code, u.discount_kind as kind, u.discount_value as value,
           least(v_after, case when u.discount_kind = 'percent' then round(v_after * u.discount_value / 100) else round(u.discount_value) end)::integer as off
        into c from drillrig.coupon_use u join drillrig.coupon k on k.id = u.coupon_id
        where u.company_id = p_company and u.discount_kind is not null and u.settled_at is null
        order by 5 desc, u.id limit 1;
    if c.off > 0 then v_off := c.off; end if;
    v_bal := drillrig.balance_of(p_company);
    v_use := least(greatest(v_bal, 0), v_after - v_off);
    return jsonb_build_object('ok', true, 'price', v_price, 'more', v_more, 'one', v_one, 'first', v_first, 'count', v_count, 'months', p_months, 'full', v_full, 'ahead', v_ahead, 'founding', v_found, 'after', v_after,
        'coupon', case when v_off > 0 then jsonb_build_object('id', c.id, 'code', c.code, 'kind', c.kind, 'value', c.value, 'off', v_off) end,
        'balance', v_use, 'left', v_bal - v_use, 'total', v_after - v_off - v_use);
end;
$$;

create or replace function public.drillrig_pay_quote(p_company uuid, p_rigs uuid[], p_months integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_bad text;
begin
    perform drillrig.require_owner(p_company);
    v_bad := drillrig.pay_rigs_problem(p_company, p_rigs);
    if v_bad is not null then return jsonb_build_object('ok', false, 'error', v_bad); end if;
    return drillrig.pay_sum(p_company, (select array_agg(distinct r) from unnest(p_rigs) r), p_months);
end;
$$;

-- 0058, now it also keeps which rig was charged as the first one.
create or replace function public.drillrig_submit_payment(p_company uuid, p_rigs uuid[], p_months integer, p_amount integer, p_utr text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_utr text := nullif(regexp_replace(coalesce(p_utr, ''), '\s', '', 'g'), ''); v_rigs uuid[]; v_id bigint; v_bad text; q jsonb; v_off integer := 0; v_use integer := 0; v_due integer; v_coupon bigint; v_free boolean; v_first uuid; n integer;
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
    q := drillrig.pay_sum(p_company, v_rigs, p_months); v_first := drillrig.full_price_rig(p_company);
    if not v_first = any(v_rigs) then v_first := null; end if;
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

    insert into drillrig.payment (company_id, rig_ids, months, amount, utr, created_by, due, balance_used, coupon_use_id, parts, status, decided_at, note, first_rig)
    values (p_company, v_rigs, p_months, p_amount, v_utr, auth.uid(), v_due, v_use, v_coupon, case when (q->>'ok')::boolean then q - 'ok' - 'left' end,
            case when v_free then 'confirmed' else 'pending' end, case when v_free then now() end, case when v_free then 'Nothing to pay by UPI' end, v_first)
    returning id into v_id;
    if v_use > 0 then insert into drillrig.balance_entry (company_id, amount, kind, payment_id) values (p_company, -v_use, 'pay', v_id); end if;
    if v_coupon is not null then update drillrig.coupon_use set settled_at = now() where id = v_coupon; end if;
    if v_free then n := drillrig.pay_extend(p_company, v_rigs, p_months, v_first); end if;
    return jsonb_build_object('ok', true, 'id', v_id, 'paid', v_free, 'left', drillrig.balance_of(p_company));
end;
$$;

create or replace function public.drillrig_admin_confirm_payment(p_id bigint, p_ok boolean, p_note text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p drillrig.payment; n integer := 0;
begin
    perform drillrig.require_admin();
    select * into p from drillrig.payment where id = p_id for update;
    if not found then raise exception 'payment not found' using errcode = '02000'; end if;
    if p.status <> 'pending' then raise exception 'already %', p.status using errcode = '22023'; end if;
    update drillrig.payment set status = case when p_ok then 'confirmed' else 'rejected' end, note = left(p_note, 200),
        decided_at = now(), decided_by = auth.uid() where id = p_id;
    if p_ok then
        n := drillrig.pay_extend(p.company_id, p.rig_ids, p.months, p.first_rig);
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
        'rules', jsonb_build_object('on', s.referrals_on, 'you', s.referrer_rupees, 'friend', s.referee_rupees, 'min_bills', s.min_bills, 'min_days', s.min_days,
                                    'new_business_days', s.new_business_days, 'max', s.max_rewards),
        'me', jsonb_build_object('done', v_done, 'left', v_left, 'each', s.referrer_rupees * case when v_done + 1 in (3, 5, 10) then 2 else 1 end, 'next_double', v_done + 1 in (3, 5, 10)),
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
        'referred_by', (select jsonb_build_object('name', c.name, 'status', x.status, 'rupees', x.referee_rupees, 'days', x.referee_days,
                                 'will_get', x.referee_days, 'bills', least(p.bills, n.bills), 'need', n.bills, 'other_day', p.bills >= n.bills and p.days < least(2, n.bills), 'from', n.from_at, 'at', x.created_at)
                          from drillrig.referral x join drillrig.company c on c.id = x.referrer_company, lateral drillrig.refer_progress(p_company) p,
                               lateral (select coalesce(x.need_bills, s.min_bills) as bills, drillrig.refer_from(x.referred_company, coalesce(x.need_days, s.min_days)) as from_at) n
                          where x.referred_company = p_company),
        -- The first bills only, as a count: never how much they work or what they earn.
        'referrals', coalesce((select jsonb_agg(jsonb_build_object('name', c.name, 'at', x.created_at, 'status', x.status, 'rupees', x.referrer_rupees, 'days', x.referrer_days, 'done_at', x.decided_at,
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

revoke all on function drillrig.days_of(bigint), drillrig.rig_end(drillrig.rig), drillrig.paid_left(drillrig.rig), drillrig.add_paid(uuid, bigint), drillrig.move_path(uuid), drillrig.extend_rigs(uuid, integer, uuid),
    drillrig.pay_extend(uuid, uuid[], integer, uuid), drillrig.move_from(uuid), drillrig.next_to_end(uuid, uuid), drillrig.rig_price(boolean), drillrig.at_price(bigint, boolean, boolean),
    drillrig.full_price_rig(uuid, uuid), drillrig.reprice(uuid), drillrig.pay_sum(uuid, uuid[], integer) from public, anon, authenticated;
revoke all on function public.drillrig_hide_check(uuid, uuid), public.drillrig_archive_rig(uuid, uuid, boolean, uuid), public.drillrig_my_rewards(uuid),
    public.drillrig_pay_quote(uuid, uuid[], integer), public.drillrig_submit_payment(uuid, uuid[], integer, integer, text), public.drillrig_admin_confirm_payment(bigint, boolean, text) from public, anon;
grant execute on function public.drillrig_hide_check(uuid, uuid), public.drillrig_archive_rig(uuid, uuid, boolean, uuid), public.drillrig_my_rewards(uuid),
    public.drillrig_pay_quote(uuid, uuid[], integer), public.drillrig_submit_payment(uuid, uuid[], integer, integer, text), public.drillrig_admin_confirm_payment(bigint, boolean, text) to authenticated;

commit;
