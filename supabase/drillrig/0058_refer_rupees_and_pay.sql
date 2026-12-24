-- DrillRig 0058: Refer and earn in rupees, My balance, and coupon + balance taken off on the Pay page
-- (owner, 24 Dec 2026, canvas "Refer and earn in rupees", look A). Run after 0055 (and 0057).
--
--  * A friend with 6 real bills on 2+ days and 10 days of use gives ₹300 to the referrer and ₹150 to the friend
--    (friend 3, 5 and 10: ₹600; up to 12 friends a year; the same for 1 rig or 10). It is only money off the rig fee:
--    no cash, no end date.
--  * drillrig.balance_entry   every rupee that came or went; the balance is their sum. Nothing is ever changed in it.
--  * drillrig.plan_settings   the price of one rig for a month. NULL = not decided: nothing can be paid and the app shows
--    no price. Only this file's functions read it, so the app and the server never have two prices.
--      By hand, when the owner decides it:  update drillrig.plan_settings set price_inr = 299 where id;
--  * drillrig_pay_quote(company, rigs, months)  what to pay: rigs x months x price, less paying ahead, less early user,
--    less one saved coupon (the best one), less My balance.
--  * drillrig_submit_payment  same call as before. The server takes the coupon and the balance itself. When they cover
--    everything there is no UPI and no UTR, and the rigs are paid at once. Money already sent is never refused: the
--    admin sees what was due next to what was paid. A payment that is not found gives the coupon and the balance back.
--  * 0 in "Max friends in a year" now really means no limit (it gave nothing before).
-- The free time till 31 March 2027 does not change. Safe to run again.

begin;

alter table drillrig.reward_settings add column if not exists referrer_rupees integer not null default 300 check (referrer_rupees between 0 and 10000);
alter table drillrig.reward_settings add column if not exists referee_rupees integer not null default 150 check (referee_rupees between 0 and 10000);
alter table drillrig.referral add column if not exists referrer_rupees integer not null default 0; -- given
alter table drillrig.referral add column if not exists referee_rupees integer not null default 0;  -- promised at joining

alter table drillrig.payment add column if not exists due integer;                       -- what the server worked out (null: before 0058)
alter table drillrig.payment add column if not exists balance_used integer not null default 0 check (balance_used >= 0);
alter table drillrig.payment add column if not exists coupon_use_id bigint references drillrig.coupon_use(id) on delete set null;
alter table drillrig.payment add column if not exists parts jsonb;                       -- the sum, as the owner saw it
alter table drillrig.payment alter column utr drop not null;
alter table drillrig.payment drop constraint if exists payment_amount_check;
alter table drillrig.payment add constraint payment_amount_check check (amount between 0 and 10000000);
alter table drillrig.payment drop constraint if exists payment_utr_or_nothing;
alter table drillrig.payment add constraint payment_utr_or_nothing check (utr is not null or amount = 0);

create table if not exists drillrig.balance_entry (
    id           bigint generated always as identity primary key,
    company_id   uuid not null references drillrig.company(id) on delete cascade,
    amount       integer not null check (amount <> 0),
    kind         text not null check (kind in ('friend', 'gift', 'pay', 'back')),
    referral_id  bigint references drillrig.referral(id) on delete set null,
    payment_id   bigint references drillrig.payment(id) on delete set null,
    note         text, -- the other business, as it was called that day
    at           timestamptz not null default now(),
    check ((kind = 'pay') = (amount < 0))
);
create unique index if not exists balance_referral_once on drillrig.balance_entry (referral_id, company_id) where referral_id is not null;
create unique index if not exists balance_payment_once on drillrig.balance_entry (payment_id, kind) where payment_id is not null;
create index if not exists balance_company on drillrig.balance_entry (company_id, id desc);
alter table drillrig.balance_entry enable row level security; -- no policies: only the functions below
revoke all on drillrig.balance_entry from public, anon, authenticated;

create table if not exists drillrig.plan_settings (
    id         boolean primary key default true check (id),
    price_inr  integer check (price_inr is null or price_inr between 1 and 100000),
    updated_at timestamptz not null default now()
);
insert into drillrig.plan_settings (id) values (true) on conflict (id) do nothing;
alter table drillrig.plan_settings enable row level security;
revoke all on drillrig.plan_settings from public, anon, authenticated;

create or replace function drillrig.balance_of(p_company uuid)
returns integer language sql stable security definer set search_path = '' as $$
    select coalesce(sum(b.amount), 0)::integer from drillrig.balance_entry b where b.company_id = p_company;
$$;

/** Early user: the business was made by the end of 31 March 2027 (India). Half price for as long as they stay. */
create or replace function drillrig.is_founding(p_company uuid)
returns boolean language sql stable security definer set search_path = '' as $$
    select exists (select 1 from drillrig.company c where c.id = p_company and c.created_at < timestamptz '2027-04-01 00:00:00+05:30');
$$;

/** Friends who gave something: ever, and in the last year. */
create or replace function drillrig.refer_done(p_company uuid)
returns table (done integer, year integer) language sql stable security definer set search_path = '' as $$
    select count(*)::integer, (count(*) filter (where x.decided_at > now() - interval '1 year'))::integer from drillrig.referral x
    where x.referrer_company = p_company and x.status = 'rewarded' and (x.referrer_rupees > 0 or x.referrer_days > 0);
$$;

/** The sum for some rigs and months: the same steps as payQuote in src/features/pay/payMath.js (tests/sqlReferRupees.test.js keeps them equal). */
create or replace function drillrig.pay_sum(p_company uuid, p_count integer, p_months integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_price integer; v_full integer; v_ahead integer; v_found integer := 0; v_after integer; v_off integer := 0; v_bal integer; v_use integer; c record;
begin
    select p.price_inr into v_price from drillrig.plan_settings p where p.id;
    if v_price is null then return jsonb_build_object('ok', false, 'error', 'The price is not decided yet. Everything is free now.'); end if;
    if p_months is null or p_months not in (1, 6, 12) then return jsonb_build_object('ok', false, 'error', 'Choose how many months.'); end if;
    v_full := p_count * p_months * v_price;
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
    return jsonb_build_object('ok', true, 'price', v_price, 'count', p_count, 'months', p_months, 'full', v_full, 'ahead', v_ahead, 'founding', v_found, 'after', v_after,
        'coupon', case when v_off > 0 then jsonb_build_object('id', c.id, 'code', c.code, 'kind', c.kind, 'value', c.value, 'off', v_off) end,
        'balance', v_use, 'left', v_bal - v_use, 'total', v_after - v_off - v_use);
end;
$$;

/** null when these are rigs of the business (not hidden), else what is wrong. */
create or replace function drillrig.pay_rigs_problem(p_company uuid, p_rigs uuid[])
returns text language sql stable security definer set search_path = '' as $$
    select case when coalesce(cardinality(p_rigs), 0) = 0 then 'Choose the rigs.'
                when exists (select 1 from unnest(p_rigs) r where not exists (select 1 from drillrig.rig g where g.id = r and g.company_id = p_company and g.archived_at is null))
                    then 'One of these rigs is not in your business.' end;
$$;

create or replace function public.drillrig_pay_quote(p_company uuid, p_rigs uuid[], p_months integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_bad text;
begin
    perform drillrig.require_owner(p_company);
    v_bad := drillrig.pay_rigs_problem(p_company, p_rigs);
    if v_bad is not null then return jsonb_build_object('ok', false, 'error', v_bad); end if;
    return drillrig.pay_sum(p_company, (select count(distinct r)::integer from unnest(p_rigs) r), p_months);
end;
$$;

/** The paid months of one payment on its rigs, after the later of now / free time / paid time. */
create or replace function drillrig.pay_extend(p_company uuid, p_rigs uuid[], p_months integer)
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
    update drillrig.rig g set paid_until = greatest(now(), g.trial_ends_at, coalesce(g.paid_until, g.trial_ends_at)) + make_interval(months => p_months)
    where g.company_id = p_company and g.archived_at is null and g.id = any(p_rigs);
    get diagnostics n = row_count;
    update drillrig.member m set access_rev = m.access_rev + 1 where m.company_id = p_company; -- phones refresh access
    return n;
end;
$$;

create or replace function public.drillrig_submit_payment(p_company uuid, p_rigs uuid[], p_months integer, p_amount integer, p_utr text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_utr text := nullif(regexp_replace(coalesce(p_utr, ''), '\s', '', 'g'), ''); v_rigs uuid[]; v_id bigint; v_bad text; q jsonb; v_off integer := 0; v_use integer := 0; v_due integer; v_coupon bigint; v_free boolean; n integer;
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
    q := drillrig.pay_sum(p_company, cardinality(v_rigs), p_months);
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

    insert into drillrig.payment (company_id, rig_ids, months, amount, utr, created_by, due, balance_used, coupon_use_id, parts, status, decided_at, note)
    values (p_company, v_rigs, p_months, p_amount, v_utr, auth.uid(), v_due, v_use, v_coupon, case when (q->>'ok')::boolean then q - 'ok' - 'left' end,
            case when v_free then 'confirmed' else 'pending' end, case when v_free then now() end, case when v_free then 'Nothing to pay by UPI' end)
    returning id into v_id;
    if v_use > 0 then insert into drillrig.balance_entry (company_id, amount, kind, payment_id) values (p_company, -v_use, 'pay', v_id); end if;
    if v_coupon is not null then update drillrig.coupon_use set settled_at = now() where id = v_coupon; end if;
    if v_free then n := drillrig.pay_extend(p_company, v_rigs, p_months); end if;
    return jsonb_build_object('ok', true, 'id', v_id, 'paid', v_free, 'left', drillrig.balance_of(p_company));
end;
$$;

create or replace function public.drillrig_my_payments(p_company uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
    perform drillrig.require_owner(p_company);
    return coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'rig_ids', p.rig_ids, 'months', p.months, 'amount', p.amount, 'balance', p.balance_used, 'utr', p.utr,
            'status', p.status, 'note', p.note, 'created_at', p.created_at, 'decided_at', p.decided_at) order by p.created_at desc)
        from (select * from drillrig.payment where company_id = p_company order by created_at desc limit 20) p), '[]'::jsonb);
end;
$$;

create or replace function public.drillrig_admin_payments(p_status text default 'pending')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
    perform drillrig.require_admin();
    return coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'company_id', p.company_id, 'company_name', c.name,
            'rigs', (select jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'paid_until', g.paid_until, 'trial_ends_at', g.trial_ends_at))
                     from drillrig.rig g where g.id = any(p.rig_ids)),
            'months', p.months, 'amount', p.amount, 'due', p.due, 'parts', p.parts, 'balance_used', p.balance_used, 'utr', p.utr, 'status', p.status, 'note', p.note,
            'by_email', (select u.email from auth.users u where u.id = p.created_by),
            'created_at', p.created_at, 'decided_at', p.decided_at) order by p.created_at desc)
        from drillrig.payment p join drillrig.company c on c.id = p.company_id
        where p_status is null or p.status = p_status), '[]'::jsonb);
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
        n := drillrig.pay_extend(p.company_id, p.rig_ids, p.months);
    else -- the coupon and the balance go back
        update drillrig.coupon_use set settled_at = null where id = p.coupon_use_id;
        if p.balance_used > 0 then insert into drillrig.balance_entry (company_id, amount, kind, payment_id) values (p.company_id, p.balance_used, 'back', p_id); end if;
    end if;
    perform drillrig.admin_note(case when p_ok then 'payment_ok' else 'payment_rejected' end, p.company_id, p.utr,
        jsonb_build_object('payment', p_id, 'months', p.months, 'amount', p.amount, 'due', p.due, 'balance', p.balance_used, 'rigs', n, 'note', p_note));
    return jsonb_build_object('ok', true, 'rigs', n);
end;
$$;

/** "Given" by hand. A coupon that a payment used cannot be opened again: that would give it twice. */
create or replace function public.drillrig_admin_settle_offer(p_use bigint, p_given boolean default true)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v drillrig.coupon_use;
begin
    perform drillrig.require_admin();
    if not p_given and exists (select 1 from drillrig.payment y where y.coupon_use_id = p_use and y.status <> 'rejected') then
        raise exception 'This coupon was used on a payment' using errcode = '22023';
    end if;
    update drillrig.coupon_use set settled_at = case when p_given then now() end where id = p_use returning * into v;
    if v.id is null then raise exception 'not found' using errcode = '02000'; end if;
    perform drillrig.admin_note(case when p_given then 'offer_given' else 'offer_undo' end, v.company_id, p_use::text);
    return to_jsonb(v);
end;
$$;

-- Coupons now come off the next payment by themselves; the words say so.
create or replace function public.drillrig_redeem_coupon(p_company uuid, p_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_code text := drillrig.clean_code(p_code); c drillrig.coupon; v_company drillrig.company;
        n_all integer; n_mine integer; n_user integer; n_rigs integer; n_tries integer; v_rigs integer := 0; v_days integer := 0;
        v_msg text;
begin
    perform drillrig.require_owner(p_company);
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

create or replace function drillrig.settle_referral(p_id bigint, p_force boolean default false)
returns boolean language plpgsql security definer set search_path = '' as $$
declare r drillrig.referral; s drillrig.reward_settings; p record; v_nth integer; v_year integer; v_money integer; v_friend uuid[]; g uuid;
        v_from text; v_to text;
begin
    select * into r from drillrig.referral where id = p_id for update;
    if r.id is null or r.status <> 'pending' then return false; end if;
    select * into s from drillrig.reward_settings where id;
    if not p_force then
        if exists (select 1 from drillrig.company c where c.id in (r.referred_company, r.referrer_company) and c.suspended_at is not null) then return false; end if;
        select * into p from drillrig.refer_progress(r.referred_company);
        if p.bills < coalesce(r.need_bills, s.min_bills) or p.days < least(2, coalesce(r.need_bills, s.min_bills)) then return false; end if;
        if now() < drillrig.refer_from(r.referred_company, coalesce(r.need_days, s.min_days)) then return false; end if;
    end if;
    -- One referrer's rewards one after the other: two friends finishing together must not both be "friend 3".
    perform 1 from drillrig.company c where c.id = r.referrer_company for update;
    select c.name into v_from from drillrig.company c where c.id = r.referrer_company;
    select c.name into v_to from drillrig.company c where c.id = r.referred_company;

    -- The friend's money (and days, for somebody who joined while days were promised)
    if r.referee_days > 0 then
        v_friend := drillrig.working_rigs(r.referred_company);
        foreach g in array v_friend loop perform drillrig.extend_rigs(r.referred_company, r.referee_days, g); end loop;
    end if;
    if r.referee_rupees > 0 then
        insert into drillrig.balance_entry (company_id, amount, kind, referral_id, note) values (r.referred_company, r.referee_rupees, 'gift', p_id, v_from) on conflict do nothing;
    end if;
    if r.referee_days > 0 or r.referee_rupees > 0 then
        perform drillrig.tell_owners(r.referred_company, 'refer', jsonb_build_object('step', 'gift', 'name', v_from, 'rupees', r.referee_rupees, 'days', r.referee_days, 'rigs', coalesce(cardinality(v_friend), 1)));
    end if;

    -- The referrer's money: the same for 1 rig or 10 rigs; friend 3, 5 and 10 give double.
    select x.done, x.year into v_nth, v_year from drillrig.refer_done(r.referrer_company) x;
    if s.max_rewards > 0 and v_year >= s.max_rewards then
        update drillrig.referral set status = 'rewarded', decided_at = now(), note = 'Reward limit reached' where id = p_id;
        return true;
    end if;
    v_money := s.referrer_rupees * case when v_nth + 1 in (3, 5, 10) then 2 else 1 end;
    update drillrig.referral set status = 'rewarded', decided_at = now(), referrer_rupees = v_money where id = p_id;
    if v_money > 0 then
        insert into drillrig.balance_entry (company_id, amount, kind, referral_id, note) values (r.referrer_company, v_money, 'friend', p_id, v_to) on conflict do nothing;
    end if;
    perform drillrig.tell_owners(r.referrer_company, 'refer', jsonb_build_object('step', 'done', 'name', v_to, 'rupees', v_money));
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
    insert into drillrig.referral (referrer_company, referred_company, referred_by_user, referee_rupees, need_bills, need_days)
    values (v_ref.id, p_company, auth.uid(), s.referee_rupees, s.min_bills, s.min_days) returning id into v_id;
    if not drillrig.settle_referral(v_id) then
        perform drillrig.tell_owners(v_ref.id, 'refer', jsonb_build_object('step', 'joined', 'name', v_company.name, 'need', s.min_bills, 'use_days', s.min_days, 'rupees', s.referrer_rupees));
    end if;
    return jsonb_build_object('ok', true, 'referrer', v_ref.name, 'rupees', s.referee_rupees,
        'message', case when s.referee_rupees > 0 then format('Saved. Make %s bills%s and you get ₹%s off your DrillRig plan.', s.min_bills, case when s.min_days > 0 then format(', use DrillRig for %s days', s.min_days) else '' end, s.referee_rupees)
                        else format('Saved. Thanks for joining through %s.', v_ref.name) end);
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
        'plan', jsonb_build_object('price', (select p.price_inr from drillrig.plan_settings p where p.id), 'founding', drillrig.is_founding(p_company)),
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
                    'referred_bills', (select count(*) from drillrig.record r where r.company_id = b.id and r.kind = 'bill' and not r.deleted))
                    order by x.created_at desc)
                from drillrig.referral x join drillrig.company a on a.id = x.referrer_company join drillrig.company b on b.id = x.referred_company), '[]'::jsonb),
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
        new_business_days = coalesce((p->>'new_business_days')::integer, s.new_business_days),
        max_rewards       = coalesce((p->>'max_rewards')::integer, s.max_rewards),
        updated_at        = now()
    where s.id returning * into v;
    perform drillrig.admin_note('reward_settings', null, null, to_jsonb(v));
    return to_jsonb(v);
end;
$$;

revoke all on function drillrig.balance_of(uuid), drillrig.is_founding(uuid), drillrig.refer_done(uuid), drillrig.pay_sum(uuid, integer, integer), drillrig.pay_rigs_problem(uuid, uuid[]),
    drillrig.pay_extend(uuid, uuid[], integer), drillrig.settle_referral(bigint, boolean) from public, anon, authenticated;
revoke all on function public.drillrig_pay_quote(uuid, uuid[], integer), public.drillrig_submit_payment(uuid, uuid[], integer, integer, text), public.drillrig_my_payments(uuid),
    public.drillrig_admin_payments(text), public.drillrig_admin_confirm_payment(bigint, boolean, text), public.drillrig_admin_settle_offer(bigint, boolean), public.drillrig_redeem_coupon(uuid, text),
    public.drillrig_use_referral(uuid, text), public.drillrig_my_rewards(uuid), public.drillrig_admin_referrals(), public.drillrig_admin_reward_settings(jsonb) from public, anon;
grant execute on function public.drillrig_pay_quote(uuid, uuid[], integer), public.drillrig_submit_payment(uuid, uuid[], integer, integer, text), public.drillrig_my_payments(uuid),
    public.drillrig_admin_payments(text), public.drillrig_admin_confirm_payment(bigint, boolean, text), public.drillrig_admin_settle_offer(bigint, boolean), public.drillrig_redeem_coupon(uuid, text),
    public.drillrig_use_referral(uuid, text), public.drillrig_my_rewards(uuid), public.drillrig_admin_referrals(), public.drillrig_admin_reward_settings(jsonb) to authenticated;

commit;
