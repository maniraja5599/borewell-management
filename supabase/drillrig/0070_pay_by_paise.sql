-- DrillRig 0070 (26 Dec 2026): a payment to the own UPI ID is found by itself. Safe to run again. Needs 0067 and 0069.
--  Every person who pays gets an own amount (₹1,248.63, never a round one). The bank writes a mail for each payment; a small script in
--  the owner's Gmail sends the UPI number, the amount and the payer's name here, nothing else (never the balance or the account number).
--  The amount says whose payment it is, and the plan starts by itself.
--    drillrig.pay_order   one choice (rigs, months) with its own amount; the amount is kept for 7 days and not given to anybody else then
--    drillrig.bank_mail   payments the bank told about. Only what fits a plan amount is kept: other money of the owner is not stored
--    drillrig.bank_key    the script's secret (only its hash), and when it was last heard
--  It starts by itself only when everything is right: the mail is really from the bank, the amount is the order's, and the price is
--  still the same. Else the super admin is asked ("whose is it?"). The way with the UPI number (UTR) stays as it was.
--  NOTHING IS CHARGED YET: plan_settings.fee_on is false, so no order can be made.
begin;

create table if not exists drillrig.pay_order (
    id          uuid primary key default gen_random_uuid(),
    company_id  uuid not null references drillrig.company(id) on delete cascade,
    rig_ids     uuid[] not null,
    months      integer not null check (months between 1 and 24),
    total       integer not null check (total > 0),              -- rupees, as the sum says
    paise       integer not null check (paise >= 100),           -- what this person pays
    status      text not null default 'open' check (status in ('open', 'paid')),
    payment_id  bigint references drillrig.payment(id) on delete set null,
    created_by  uuid not null,
    created_at  timestamptz not null default now()
);
create index if not exists pay_order_paise_idx on drillrig.pay_order (paise, created_at desc);
create index if not exists pay_order_company_idx on drillrig.pay_order (company_id, created_at desc);
create index if not exists pay_order_payment_idx on drillrig.pay_order (payment_id);

create table if not exists drillrig.bank_mail (
    utr         text primary key check (utr ~ '^[0-9]{12}$'),
    paise       integer not null check (paise > 0),
    payer       text not null default '' check (length(payer) <= 60),
    at          timestamptz not null,
    sure        boolean not null,                                -- the mail carried the bank's own signature
    status      text not null default 'open' check (status in ('open', 'done', 'other')),
    payment_id  bigint references drillrig.payment(id) on delete set null,
    got_at      timestamptz not null default now()
);
create index if not exists bank_mail_status_idx on drillrig.bank_mail (status, got_at desc);

create table if not exists drillrig.bank_key (
    id       integer primary key default 1 check (id = 1),
    hash     text not null,
    made_at  timestamptz not null default now(),
    seen_at  timestamptz
);
alter table drillrig.payment add column if not exists paise integer;                      -- what really came; null = by hand
alter table drillrig.payment add column if not exists auto boolean not null default false; -- found by itself
alter table drillrig.pay_order enable row level security;   -- no policies: only through the functions below
alter table drillrig.bank_mail enable row level security;
alter table drillrig.bank_key enable row level security;
revoke all on drillrig.pay_order, drillrig.bank_mail, drillrig.bank_key from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- One way in for every payment (as in 0067; who asks is checked by the callers)
-- ---------------------------------------------------------------------------

/** Yes or no to a waiting payment: by the super admin, or by itself (p_by null). */
create or replace function drillrig.pay_settle(p_id bigint, p_ok boolean, p_note text, p_by uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare p drillrig.payment; n integer := 0; r record;
begin
    select * into p from drillrig.payment where id = p_id for update;
    if not found then raise exception 'payment not found' using errcode = '02000'; end if;
    if p.status <> 'pending' then raise exception 'already %', p.status using errcode = '22023'; end if;
    update drillrig.payment set status = case when p_ok then 'confirmed' else 'rejected' end, note = left(p_note, 200), decided_at = now(), decided_by = p_by where id = p_id;
    if p_ok then
        n := drillrig.pay_extend(p.company_id, p.rig_ids, p.months, p.rig_steps);
        update drillrig.pay_order o set status = 'paid' where o.payment_id = p_id;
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

/** One payment. p_wait true = the super admin is not told "to check" (the caller settles it now). */
create or replace function drillrig.pay_submit(p_company uuid, p_rigs uuid[], p_months integer, p_amount integer, p_utr text, p_by uuid, p_wait boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_utr text := nullif(regexp_replace(coalesce(p_utr, ''), '\s', '', 'g'), ''); v_rigs uuid[]; v_id bigint; v_bad text; q jsonb; v_off integer := 0; v_use integer := 0; v_due integer; v_coupon bigint; v_free boolean; v_steps integer[]; n integer;
begin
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

    if p_wait then perform set_config('drillrig.pay_wait', '1', true); end if;
    insert into drillrig.payment (company_id, rig_ids, months, amount, utr, created_by, due, balance_used, coupon_use_id, parts, status, decided_at, note, rig_steps)
    values (p_company, v_rigs, p_months, p_amount, v_utr, p_by, v_due, v_use, v_coupon, case when (q->>'ok')::boolean then q - 'ok' - 'left' end,
            case when v_free then 'confirmed' else 'pending' end, case when v_free then now() end, case when v_free then 'Nothing to pay by UPI' end, v_steps)
    returning id into v_id;
    perform set_config('drillrig.pay_wait', '', true);
    if v_use > 0 then insert into drillrig.balance_entry (company_id, amount, kind, payment_id) values (p_company, -v_use, 'pay', v_id); end if;
    if v_coupon is not null then update drillrig.coupon_use set settled_at = now() where id = v_coupon; end if;
    if v_free then n := drillrig.pay_extend(p_company, v_rigs, p_months, v_steps); end if;
    return jsonb_build_object('ok', true, 'id', v_id, 'paid', v_free, 'left', drillrig.balance_of(p_company));
end;
$$;

/** "Payment to check" on the super admin's phone: not for one that is settled in the same moment. */
create or replace function drillrig.admin_alert_payment()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
    begin
        if new.status = 'pending' and coalesce(current_setting('drillrig.pay_wait', true), '') <> '1' then
            perform drillrig.admin_tell('payment', 'adm_pay', jsonb_build_object('id', new.id, 'amount', new.amount,
                'business', (select left(c.name, 60) from drillrig.company c where c.id = new.company_id)));
        end if;
    exception when others then raise warning 'drillrig admin alert: %', sqlerrm; end;
    return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Money that came, and whose it is
-- ---------------------------------------------------------------------------

/** Tell the super admin about money: step got (the plan started) or whose (not known whose it is). */
create or replace function drillrig.pay_news(p_step text, m drillrig.bank_mail, p_company uuid default null, p_rigs uuid[] default null)
returns void language sql security definer set search_path = '' as $$
    select drillrig.admin_tell('payment', 'adm_pay', jsonb_build_object('id', m.utr, 'step', p_step, 'paise', m.paise, 'payer', m.payer,
        'business', (select left(c.name, 60) from drillrig.company c where c.id = p_company),
        'till', (select to_char(min(drillrig.rig_end(g)) at time zone 'Asia/Kolkata', 'YYYY-MM-DD') from drillrig.rig g where g.id = any(p_rigs))));
$$;

/** This money pays a waiting payment. */
create or replace function drillrig.pay_by_mail(p_payment bigint, m drillrig.bank_mail, p_by uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare p drillrig.payment;
begin
    -- a wrong UPI number that was typed gives way to the one the bank says
    update drillrig.payment y set utr = m.utr, paise = m.paise, auto = p_by is null where y.id = p_payment returning * into p;
    perform drillrig.pay_settle(p_payment, true, case when p_by is null then 'Found by itself, from the bank mail' else 'Chosen by hand' end, p_by);
    update drillrig.bank_mail b set status = 'done', payment_id = p_payment where b.utr = m.utr;
    perform drillrig.pay_news('got', m, p.company_id, p.rig_ids);
end;
$$;

/** This money pays this order. False = something does not fit (the caller asks the super admin); then nothing was changed. */
create or replace function drillrig.pay_order_by_mail(o drillrig.pay_order, m drillrig.bank_mail, p_by uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare r jsonb; v_id bigint := o.payment_id;
begin
    if v_id is null or (select y.status from drillrig.payment y where y.id = v_id) is distinct from 'pending' then
        r := drillrig.pay_submit(o.company_id, o.rig_ids, o.months, o.total, m.utr, o.created_by, true);
        if not (r->>'ok')::boolean then return false; end if;
        v_id := (r->>'id')::bigint;
        update drillrig.pay_order x set payment_id = v_id where x.id = o.id;
    end if;
    -- The price, a coupon or the balance changed since the order was made: not by itself.
    if p_by is null and (select y.due is distinct from o.total from drillrig.payment y where y.id = v_id) then raise exception 'the sum changed'; end if;
    perform drillrig.pay_by_mail(v_id, m, p_by);
    return true;
exception when others then
    raise warning 'drillrig pay order: %', sqlerrm;
    return false;
end;
$$;

/** Orders of the last 7 days this money could be for: the same amount, or up to ₹5 beside its sum. */
create or replace function drillrig.pay_fits(p_paise integer)
returns setof drillrig.pay_order language sql stable security definer set search_path = '' as $$
    select * from drillrig.pay_order o where o.status = 'open' and o.created_at > now() - interval '7 days'
        and (o.paise = p_paise or abs(o.total * 100 - p_paise) <= 500);
$$;

-- ---------------------------------------------------------------------------
-- The app
-- ---------------------------------------------------------------------------

create or replace function public.drillrig_submit_payment(p_company uuid, p_rigs uuid[], p_months integer, p_amount integer, p_utr text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r jsonb; m drillrig.bank_mail; v_ord uuid;
begin
    perform drillrig.require_owner(p_company);
    r := drillrig.pay_submit(p_company, p_rigs, p_months, p_amount, p_utr, auth.uid());
    if not (r->>'ok')::boolean or (r->>'paid')::boolean then return r; end if;
    -- it belongs to the amount this person was given: money that comes later pays this one, not a second one
    select o.id into v_ord from drillrig.pay_order o where o.company_id = p_company and o.status = 'open' and o.payment_id is null and o.months = p_months and o.total = p_amount
        and o.rig_ids = (select array_agg(distinct x order by x) from unnest(p_rigs) x) order by o.created_at desc limit 1;
    if v_ord is not null then update drillrig.pay_order set payment_id = (r->>'id')::bigint where id = v_ord; end if;
    -- the bank told about this UPI number before
    select b.* into m from drillrig.bank_mail b join drillrig.payment y on y.utr = b.utr
        where y.id = (r->>'id')::bigint and b.status = 'open' and b.sure and y.due = y.amount and abs(y.amount * 100 - b.paise) <= 500 for update of b;
    if found then
        begin perform drillrig.pay_by_mail((r->>'id')::bigint, m, null); r := r || '{"paid": true}'::jsonb;
        exception when others then raise warning 'drillrig pay: %', sqlerrm; end;
    end if;
    return r;
end;
$$;

/** The own amount for this choice: { ok, id, total, paise } and the sum. The same choice within a day keeps its amount. */
create or replace function public.drillrig_pay_order(p_company uuid, p_rigs uuid[], p_months integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_bad text; q jsonb; v_rigs uuid[]; o drillrig.pay_order; v_total integer; v_paise integer;
begin
    perform drillrig.require_owner(p_company);
    v_bad := drillrig.pay_rigs_problem(p_company, p_rigs);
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
    return q || jsonb_build_object('id', o.id, 'paise', o.paise);
end;
$$;

/** Did it come? { status: open | check | paid, till, utr } */
create or replace function public.drillrig_pay_state(p_order uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare o drillrig.pay_order; y drillrig.payment;
begin
    select * into o from drillrig.pay_order where id = p_order;
    if not found then return jsonb_build_object('status', 'none'); end if;
    perform drillrig.require_owner(o.company_id);
    select * into y from drillrig.payment where id = o.payment_id;
    return jsonb_build_object('status', case when o.status = 'paid' then 'paid' when y.status = 'pending' then 'check' else 'open' end, 'utr', y.utr, 'paise', coalesce(y.paise, o.paise),
        'till', case when o.status = 'paid' then (select min(drillrig.rig_end(g)) from drillrig.rig g where g.id = any(o.rig_ids)) end);
end;
$$;

-- ---------------------------------------------------------------------------
-- The script in the owner's Gmail
-- ---------------------------------------------------------------------------

/** p_key = the script's secret. p = [{ utr, paise, payer, at, sure }], 20 at most; [] = "I am running". */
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
            if y.status = 'pending' and m.sure and y.due = y.amount and abs(y.amount * 100 - m.paise) <= 500 then
                perform drillrig.pay_by_mail(y.id, m, null); v_done := v_done + 1; continue;
            end if;
            if y.id is null and m.sure then
                select * into o from drillrig.pay_order z where z.status = 'open' and z.paise = m.paise and z.created_at > now() - interval '7 days' and m.at > z.created_at - interval '5 minutes' order by z.created_at desc limit 1;
                if found and drillrig.pay_order_by_mail(o, m, null) then v_done := v_done + 1; continue; end if;
            end if;
            perform drillrig.pay_news('whose', m); v_ask := v_ask + 1;
        exception when others then raise warning 'drillrig bank mail: %', sqlerrm; end;
    end loop;
    delete from drillrig.bank_mail b where b.got_at < now() - interval '400 days';
    return jsonb_build_object('ok', true, 'done', v_done, 'ask', v_ask);
end;
$$;

-- ---------------------------------------------------------------------------
-- The super admin
-- ---------------------------------------------------------------------------

create or replace function public.drillrig_admin_confirm_payment(p_id bigint, p_ok boolean, p_note text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare n integer; p drillrig.payment;
begin
    perform drillrig.require_admin();
    n := drillrig.pay_settle(p_id, p_ok, p_note, auth.uid());
    select * into p from drillrig.payment where id = p_id;
    if p_ok then update drillrig.bank_mail b set status = 'done', payment_id = p_id where b.utr = p.utr and b.status = 'open'; end if;
    perform drillrig.admin_note(case when p_ok then 'payment_ok' else 'payment_rejected' end, p.company_id, p.utr,
        jsonb_build_object('payment', p_id, 'months', p.months, 'amount', p.amount, 'due', p.due, 'balance', p.balance_used, 'rigs', n, 'note', p_note));
    return jsonb_build_object('ok', true, 'rigs', n);
end;
$$;

/** Money nobody could be found for, with the businesses it could be from, and how the script is doing. */
create or replace function public.drillrig_admin_bank()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
    perform drillrig.require_admin();
    return jsonb_build_object('made_at', (select k.made_at from drillrig.bank_key k), 'seen_at', (select k.seen_at from drillrig.bank_key k), 'fee', coalesce((select s.fee_on from drillrig.plan_settings s where s.id), false),
        'open', coalesce((select jsonb_agg(jsonb_build_object('utr', b.utr, 'paise', b.paise, 'payer', b.payer, 'at', b.at, 'sure', b.sure,
            'fits', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'company_id', o.company_id, 'business', c.name, 'paise', o.paise, 'months', o.months, 'rigs', cardinality(o.rig_ids), 'at', o.created_at) order by abs(o.paise - b.paise), o.created_at desc)
                from (select * from drillrig.pay_fits(b.paise) limit 30) o join drillrig.company c on c.id = o.company_id), '[]'::jsonb)) order by b.at desc)
            from (select * from drillrig.bank_mail z where z.status = 'open' order by z.at desc limit 50) b), '[]'::jsonb));
end;
$$;

/** p_order = it is theirs: their plan starts. null = not a payment for DrillRig. */
create or replace function public.drillrig_admin_bank_pick(p_utr text, p_order uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m drillrig.bank_mail; o drillrig.pay_order;
begin
    perform drillrig.require_admin();
    select * into m from drillrig.bank_mail where utr = p_utr and status = 'open' for update;
    if not found then return jsonb_build_object('ok', false, 'error', 'This one is done already.'); end if;
    if p_order is null then update drillrig.bank_mail set status = 'other' where utr = p_utr; return jsonb_build_object('ok', true); end if;
    select * into o from drillrig.pay_order where id = p_order and status = 'open' for update;
    if not found then return jsonb_build_object('ok', false, 'error', 'This business paid already.'); end if;
    if not drillrig.pay_order_by_mail(o, m, auth.uid()) then return jsonb_build_object('ok', false, 'error', 'It did not work. Open the business and add the days by hand.'); end if;
    perform drillrig.admin_note('payment_ok', o.company_id, m.utr, jsonb_build_object('paise', m.paise, 'months', o.months, 'payer', m.payer));
    return jsonb_build_object('ok', true);
end;
$$;

/** A new secret for the script. Shown once; the old one stops working. */
create or replace function public.drillrig_admin_bank_key()
returns text language plpgsql security definer set search_path = '' as $$
declare v text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
    perform drillrig.require_admin();
    insert into drillrig.bank_key (id, hash) values (1, encode(sha256(convert_to(v, 'UTF8')), 'hex')) on conflict (id) do update set hash = excluded.hash, made_at = now(), seen_at = null;
    return v;
end;
$$;

/** As in 0058, with the paise that came and whether it was found by itself. */
create or replace function public.drillrig_my_payments(p_company uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
    perform drillrig.require_owner(p_company);
    return coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'rig_ids', p.rig_ids, 'months', p.months, 'amount', p.amount, 'paise', p.paise, 'balance', p.balance_used, 'utr', p.utr,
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
            'months', p.months, 'amount', p.amount, 'paise', p.paise, 'auto', p.auto, 'due', p.due, 'parts', p.parts, 'balance_used', p.balance_used, 'utr', p.utr, 'status', p.status, 'note', p.note,
            'by_email', (select u.email from auth.users u where u.id = p.created_by),
            'created_at', p.created_at, 'decided_at', p.decided_at) order by p.created_at desc)
        from drillrig.payment p join drillrig.company c on c.id = p.company_id
        where p_status is null or p.status = p_status), '[]'::jsonb);
end;
$$;

do $$ declare f record; begin
    for f in select p.oid::regprocedure::text as s, n.nspname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where (n.nspname = 'drillrig' and p.proname in ('pay_settle', 'pay_submit', 'admin_alert_payment', 'pay_news', 'pay_by_mail', 'pay_order_by_mail', 'pay_fits'))
                or (n.nspname = 'public' and p.proname in ('drillrig_submit_payment', 'drillrig_pay_order', 'drillrig_pay_state', 'drillrig_bank_mail', 'drillrig_admin_confirm_payment', 'drillrig_admin_bank', 'drillrig_admin_bank_pick',
                    'drillrig_admin_bank_key', 'drillrig_my_payments', 'drillrig_admin_payments')) loop
        execute format('revoke all on function %s from public, anon, authenticated', f.s);
        if f.nspname = 'public' then execute format('grant execute on function %s to %s', f.s, case when f.s like '%drillrig_bank_mail(%' then 'anon' else 'authenticated' end); end if;
    end loop;
end $$;

commit;
