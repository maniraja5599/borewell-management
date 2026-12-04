-- DrillRig 0021: validity (per rig), platform analytics, coupons and referrals.
-- Run after 0001-0017 (needs 0003 rigs, 0004 activity, 0007 admin, 0008 bill helpers).
-- Safe to run twice. Touches no bill or customer record: it only reads them for counts.
--
-- Validity = how long a rig may make new bills = greatest(trial_ends_at, paid_until) (see 0003).
-- Coupons:   kind 'days'    -> adds N days to every active rig of the business at once.
--            kind 'percent' / 'flat' -> saved as an offer on the business; given by hand at the next
--            renewal (renewals are manual for now) and then marked "given" in the admin console.
--            Limits: total uses, uses per business, only new businesses, minimum rigs, start/end dates.
-- Referrals: every business gets a code (drillrig.in/?ref=CODE). A NEW business that uses it is
--            linked to the referrer. The referee can get days at once; the referrer gets days when the
--            referee has made enough bills (min_bills), or when the admin approves it.
begin;

-- ---------------------------------------------------------------------------
-- Tables (server functions only: RLS on, no policies, no grants)
-- ---------------------------------------------------------------------------
create table if not exists drillrig.reward_settings (
    id                boolean primary key default true check (id),
    referrals_on      boolean not null default true,
    referrer_days     integer not null default 30 check (referrer_days between 0 and 365),
    referee_days      integer not null default 0  check (referee_days between 0 and 365),
    min_bills         integer not null default 3  check (min_bills between 0 and 1000),
    new_business_days integer not null default 30 check (new_business_days between 1 and 365),
    max_rewards       integer not null default 12 check (max_rewards between 0 and 1000),
    updated_at        timestamptz not null default now()
);
insert into drillrig.reward_settings (id) values (true) on conflict (id) do nothing;

create table if not exists drillrig.coupon (
    id             uuid primary key default gen_random_uuid(),
    code           text not null unique check (code ~ '^[A-Z0-9]{3,20}$'),
    kind           text not null check (kind in ('days', 'percent', 'flat')),
    value          numeric not null check (value > 0),
    max_uses       integer check (max_uses is null or max_uses > 0),
    per_business   integer not null default 1 check (per_business between 1 and 100),
    new_only_days  integer check (new_only_days is null or new_only_days between 1 and 3650),
    min_rigs       integer not null default 1 check (min_rigs between 1 and 100),
    starts_at      timestamptz,
    ends_at        timestamptz,
    active         boolean not null default true,
    note           text check (note is null or length(note) <= 200),
    created_at     timestamptz not null default now(),
    created_by     uuid references auth.users(id) on delete set null,
    check (kind <> 'percent' or value <= 100),
    check (kind <> 'days' or value <= 3650)
);

create table if not exists drillrig.coupon_use (
    id             bigint generated always as identity primary key,
    coupon_id      uuid not null references drillrig.coupon(id) on delete cascade,
    company_id     uuid not null references drillrig.company(id) on delete cascade,
    user_id        uuid references auth.users(id) on delete set null,
    used_at        timestamptz not null default now(),
    days_added     integer not null default 0,
    discount_kind  text,
    discount_value numeric,
    settled_at     timestamptz
);
create index if not exists coupon_use_coupon_idx on drillrig.coupon_use(coupon_id);
create index if not exists coupon_use_company_idx on drillrig.coupon_use(company_id);

-- Wrong codes per business, to stop guessing (10 an hour).
create table if not exists drillrig.coupon_try (
    company_id uuid not null references drillrig.company(id) on delete cascade,
    at         timestamptz not null default now()
);
create index if not exists coupon_try_idx on drillrig.coupon_try(company_id, at);

alter table drillrig.company add column if not exists ref_code text;
create unique index if not exists company_ref_code_uq on drillrig.company(ref_code) where ref_code is not null;

create table if not exists drillrig.referral (
    id               bigint generated always as identity primary key,
    referrer_company uuid not null references drillrig.company(id) on delete cascade,
    referred_company uuid not null unique references drillrig.company(id) on delete cascade,
    referred_by_user uuid references auth.users(id) on delete set null,
    created_at       timestamptz not null default now(),
    status           text not null default 'pending' check (status in ('pending', 'rewarded', 'rejected')),
    decided_at       timestamptz,
    referrer_days    integer not null default 0,
    referee_days     integer not null default 0,
    note             text
);
create index if not exists referral_referrer_idx on drillrig.referral(referrer_company);

alter table drillrig.reward_settings enable row level security;
alter table drillrig.coupon          enable row level security;
alter table drillrig.coupon_use      enable row level security;
alter table drillrig.coupon_try      enable row level security;
alter table drillrig.referral        enable row level security;
revoke all on drillrig.reward_settings, drillrig.coupon, drillrig.coupon_use, drillrig.coupon_try, drillrig.referral from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
-- Add days to the rigs of a business (all active rigs, or one). Positive days count from the
-- later of today / the current end, so nobody loses days; negative days take days off paid_until.
create or replace function drillrig.extend_rigs(p_company uuid, p_days integer, p_rig uuid default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
    if coalesce(p_days, 0) = 0 then return 0; end if;
    update drillrig.rig g set paid_until = case
            when p_days > 0 then greatest(now(), g.trial_ends_at, coalesce(g.paid_until, g.trial_ends_at)) + make_interval(days => p_days)
            else coalesce(g.paid_until, g.trial_ends_at) + make_interval(days => p_days) end
    where g.company_id = p_company and g.archived_at is null and (p_rig is null or g.id = p_rig);
    get diagnostics n = row_count;
    update drillrig.member m set access_rev = m.access_rev + 1 where m.company_id = p_company; -- phones refresh access
    return n;
end;
$$;

create or replace function drillrig.require_owner(p_company uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
    if drillrig.my_role(p_company) is distinct from 'owner' then
        raise exception 'Only the owner can do this' using errcode = '42501';
    end if;
end;
$$;

create or replace function drillrig.clean_code(p text)
returns text language sql immutable set search_path = '' as $$
    select upper(regexp_replace(coalesce(p, ''), '[^A-Za-z0-9]', '', 'g'));
$$;

-- The business's own referral code: 4 letters of its name + 4 random characters.
create or replace function drillrig.ensure_ref_code(p_company uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v text; base text; i integer := 0;
begin
    select c.ref_code into v from drillrig.company c where c.id = p_company;
    if v is not null then return v; end if;
    select rpad(left(drillrig.clean_code(c.name), 4), 4, 'X') into base from drillrig.company c where c.id = p_company;
    loop
        i := i + 1;
        v := base || (select string_agg(substr('23456789ABCDEFGHJKMNPQRSTUVWXYZ', 1 + floor(random() * 31)::integer, 1), '') from generate_series(1, 4));
        begin
            update drillrig.company set ref_code = v where id = p_company and ref_code is null;
            exit;
        exception when unique_violation then
            if i > 20 then raise; end if;
        end;
    end loop;
    select c.ref_code into v from drillrig.company c where c.id = p_company;
    return v;
end;
$$;

-- Give the referrer its days when the referee qualifies (or when forced by the admin).
create or replace function drillrig.settle_referral(p_id bigint, p_force boolean default false)
returns boolean language plpgsql security definer set search_path = '' as $$
declare r drillrig.referral; s drillrig.reward_settings; bills integer; given integer;
begin
    select * into r from drillrig.referral where id = p_id for update;
    if r.id is null or r.status <> 'pending' then return false; end if;
    select * into s from drillrig.reward_settings where id;
    if not p_force then
        if exists (select 1 from drillrig.company c where c.id = r.referred_company and c.suspended_at is not null) then return false; end if;
        select count(*) into bills from drillrig.record x where x.company_id = r.referred_company and x.kind = 'bill' and not x.deleted;
        if bills < s.min_bills then return false; end if;
    end if;
    select count(*) into given from drillrig.referral x where x.referrer_company = r.referrer_company and x.status = 'rewarded';
    if given >= s.max_rewards then
        update drillrig.referral set status = 'rewarded', decided_at = now(), referrer_days = 0, note = 'Reward limit reached' where id = p_id;
        return true;
    end if;
    perform drillrig.extend_rigs(r.referrer_company, s.referrer_days);
    update drillrig.referral set status = 'rewarded', decided_at = now(), referrer_days = s.referrer_days where id = p_id;
    return true;
end;
$$;

revoke all on function drillrig.extend_rigs(uuid, integer, uuid), drillrig.require_owner(uuid), drillrig.clean_code(text),
                       drillrig.ensure_ref_code(uuid), drillrig.settle_referral(bigint, boolean) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- App (owners): coupon, referral code, "were you referred?"
-- User mistakes come back as {ok:false, error} (not raised) so wrong tries are counted.
-- ---------------------------------------------------------------------------
create or replace function public.drillrig_redeem_coupon(p_company uuid, p_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_code text := drillrig.clean_code(p_code); c drillrig.coupon; v_company drillrig.company;
        n_all integer; n_mine integer; n_rigs integer; n_tries integer; v_rigs integer := 0;
begin
    perform drillrig.require_owner(p_company);
    select count(*) into n_tries from drillrig.coupon_try t where t.company_id = p_company and t.at > now() - interval '1 hour';
    if n_tries >= 10 then return jsonb_build_object('ok', false, 'error', 'Too many wrong codes. Try again after an hour.'); end if;
    select * into c from drillrig.coupon where code = v_code for update;
    if c.id is null or not c.active then
        insert into drillrig.coupon_try (company_id) values (p_company);
        return jsonb_build_object('ok', false, 'error', 'This coupon code is not valid.');
    end if;
    if c.starts_at is not null and c.starts_at > now() then return jsonb_build_object('ok', false, 'error', 'This coupon has not started yet.'); end if;
    if c.ends_at is not null and c.ends_at < now() then return jsonb_build_object('ok', false, 'error', 'This coupon has expired.'); end if;
    select count(*), count(*) filter (where u.company_id = p_company) into n_all, n_mine from drillrig.coupon_use u where u.coupon_id = c.id;
    if c.max_uses is not null and n_all >= c.max_uses then return jsonb_build_object('ok', false, 'error', 'This coupon has been fully used.'); end if;
    if n_mine >= c.per_business then return jsonb_build_object('ok', false, 'error', 'You have already used this coupon.'); end if;
    select * into v_company from drillrig.company where id = p_company;
    if c.new_only_days is not null and v_company.created_at < now() - make_interval(days => c.new_only_days) then
        return jsonb_build_object('ok', false, 'error', 'This coupon is only for new businesses.');
    end if;
    select count(*) into n_rigs from drillrig.rig g where g.company_id = p_company and g.archived_at is null;
    if n_rigs < c.min_rigs then return jsonb_build_object('ok', false, 'error', format('This coupon needs at least %s rigs.', c.min_rigs)); end if;

    if c.kind = 'days' then v_rigs := drillrig.extend_rigs(p_company, c.value::integer); end if;
    insert into drillrig.coupon_use (coupon_id, company_id, user_id, days_added, discount_kind, discount_value)
    values (c.id, p_company, auth.uid(), case when c.kind = 'days' then c.value::integer else 0 end,
            case when c.kind <> 'days' then c.kind end, case when c.kind <> 'days' then c.value end);
    return jsonb_build_object('ok', true, 'code', c.code, 'kind', c.kind, 'value', c.value, 'rigs', v_rigs,
        'message', case c.kind
            when 'days' then format('%s free days added to %s rig%s.', c.value::integer, v_rigs, case when v_rigs = 1 then '' else 's' end)
            when 'percent' then format('%s%% off is saved for your next renewal.', c.value)
            else format('₹%s off is saved for your next renewal.', c.value) end);
end;
$$;

create or replace function public.drillrig_use_referral(p_company uuid, p_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_code text := drillrig.clean_code(p_code); s drillrig.reward_settings; v_company drillrig.company; v_ref drillrig.company; v_id bigint;
begin
    perform drillrig.require_owner(p_company);
    select * into s from drillrig.reward_settings where id;
    if not s.referrals_on then return jsonb_build_object('ok', false, 'error', 'Referrals are switched off right now.'); end if;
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
    if v_ref.id = p_company or exists (
        select 1 from drillrig.member a join drillrig.member b on b.user_id = a.user_id
        where a.company_id = p_company and b.company_id = v_ref.id and a.role = 'owner' and b.role = 'owner') then
        return jsonb_build_object('ok', false, 'error', 'You cannot use your own referral code.');
    end if;
    insert into drillrig.referral (referrer_company, referred_company, referred_by_user, referee_days)
    values (v_ref.id, p_company, auth.uid(), s.referee_days) returning id into v_id;
    if s.referee_days > 0 then perform drillrig.extend_rigs(p_company, s.referee_days); end if;
    perform drillrig.settle_referral(v_id);
    return jsonb_build_object('ok', true, 'referrer', v_ref.name, 'days', s.referee_days,
        'message', case when s.referee_days > 0 then format('Referral saved: %s free days added.', s.referee_days)
                        else format('Referral saved. Thanks for joining through %s.', v_ref.name) end);
end;
$$;

-- Everything the owner's "Offers & referrals" card shows. Also pays out referrals that qualified.
create or replace function public.drillrig_my_rewards(p_company uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare s drillrig.reward_settings; v_code text; r record; v_company drillrig.company;
begin
    perform drillrig.require_owner(p_company);
    select * into s from drillrig.reward_settings where id;
    select * into v_company from drillrig.company where id = p_company;
    v_code := drillrig.ensure_ref_code(p_company);
    for r in select x.id from drillrig.referral x where x.status = 'pending' and (x.referrer_company = p_company or x.referred_company = p_company) loop
        perform drillrig.settle_referral(r.id);
    end loop;
    return jsonb_build_object(
        'code', v_code,
        'settings', jsonb_build_object('on', s.referrals_on, 'referrer_days', s.referrer_days, 'referee_days', s.referee_days,
                                       'min_bills', s.min_bills, 'new_business_days', s.new_business_days),
        'can_enter_referral', s.referrals_on and v_company.created_at >= now() - make_interval(days => s.new_business_days)
                               and not exists (select 1 from drillrig.referral x where x.referred_company = p_company),
        'referred_by', (select jsonb_build_object('name', c.name, 'status', x.status, 'days', x.referee_days)
                          from drillrig.referral x join drillrig.company c on c.id = x.referrer_company where x.referred_company = p_company),
        'referrals', coalesce((select jsonb_agg(jsonb_build_object('name', c.name, 'at', x.created_at, 'status', x.status, 'days', x.referrer_days,
                          'bills', (select count(*) from drillrig.record b where b.company_id = x.referred_company and b.kind = 'bill' and not b.deleted))
                          order by x.created_at desc)
                          from drillrig.referral x join drillrig.company c on c.id = x.referred_company where x.referrer_company = p_company), '[]'::jsonb),
        'earned_days', (select coalesce(sum(x.referrer_days), 0) from drillrig.referral x where x.referrer_company = p_company and x.status = 'rewarded'),
        'coupons', coalesce((select jsonb_agg(jsonb_build_object('code', c.code, 'kind', c.kind, 'value', c.value, 'at', u.used_at,
                          'days', u.days_added, 'given', u.settled_at is not null) order by u.used_at desc)
                          from drillrig.coupon_use u join drillrig.coupon c on c.id = u.coupon_id where u.company_id = p_company), '[]'::jsonb)
    );
end;
$$;

-- ---------------------------------------------------------------------------
-- Admin: validity of every rig, and changing it
-- ---------------------------------------------------------------------------
create or replace function public.drillrig_admin_rigs()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
    perform drillrig.require_admin();
    return coalesce((select jsonb_agg(x order by x->>'valid_until') from (
        select jsonb_build_object(
            'id', g.id, 'name', g.name, 'bill_prefix', g.bill_prefix, 'company_id', c.id, 'company', c.name,
            'paused', c.suspended_at is not null, 'state', drillrig.rig_state(g),
            'trial_ends_at', g.trial_ends_at, 'paid_until', g.paid_until, 'archived_at', g.archived_at, 'created_at', g.created_at,
            'valid_until', greatest(g.trial_ends_at, coalesce(g.paid_until, g.trial_ends_at)),
            'owner_email', o.email, 'owner_name', o.name, 'owner_phone', o.phone,
            'offers', (select count(*) from drillrig.coupon_use u where u.company_id = c.id and u.discount_kind is not null and u.settled_at is null)
        ) as x
        from drillrig.rig g join drillrig.company c on c.id = g.company_id
        left join lateral (select u.email, u.raw_user_meta_data->>'full_name' as name, (select p.phone from drillrig.profile p where p.user_id = u.id) as phone
                           from drillrig.member m join auth.users u on u.id = m.user_id
                           where m.company_id = c.id and m.role = 'owner' and m.status = 'active' order by m.created_at limit 1) o on true) s), '[]'::jsonb);
end;
$$;

-- Add (or take off) days: one rig, or every active rig of the business when p_rig is null.
create or replace function public.drillrig_admin_extend(p_company uuid, p_rig uuid, p_days integer, p_note text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
    perform drillrig.require_admin();
    if p_days is null or p_days = 0 or abs(p_days) > 3650 then raise exception 'days must be 1-3650 (or minus)' using errcode = '22023'; end if;
    n := drillrig.extend_rigs(p_company, p_days, p_rig);
    if n = 0 then raise exception 'no active rig found' using errcode = '02000'; end if;
    perform drillrig.admin_note('extend', p_company, coalesce(p_rig::text, 'all rigs'), jsonb_build_object('days', p_days, 'note', p_note));
    return jsonb_build_object('rigs', n, 'days', p_days);
end;
$$;

-- ---------------------------------------------------------------------------
-- Admin: analytics in one call (all users counted on the server, India dates)
-- ---------------------------------------------------------------------------
create or replace function public.drillrig_admin_analytics(p_days integer default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare n integer := least(greatest(coalesce(p_days, 30), 7), 120);
        today date := (now() at time zone 'Asia/Kolkata')::date; v jsonb;
begin
    perform drillrig.require_admin();
    with users as (
        select u.id, u.created_at, u.last_sign_in_at from auth.users u where exists (select 1 from drillrig.member m where m.user_id = u.id)
    ), bills as (
        select r.company_id, drillrig.bill_day(r.data) as d, drillrig.bill_total(r.data) as total, drillrig.bill_is_invoice(r.data) as inv
        from drillrig.record r where r.kind = 'bill' and not r.deleted
    ), days as (
        select (today - g)::date as d from generate_series(0, n - 1) g
    )
    select jsonb_build_object(
        'days', n,
        'daily', (select jsonb_agg(jsonb_build_object(
                    'd', d.d,
                    'users', (select count(*) from users u where (u.created_at at time zone 'Asia/Kolkata')::date = d.d),
                    'businesses', (select count(*) from drillrig.company c where (c.created_at at time zone 'Asia/Kolkata')::date = d.d),
                    'bills', (select count(*) from bills b where b.d = d.d and b.inv),
                    'billed', (select coalesce(sum(b.total), 0) from bills b where b.d = d.d and b.inv),
                    'active', (select count(distinct a.company_id) from drillrig.activity a where (a.at at time zone 'Asia/Kolkata')::date = d.d)
                  ) order by d.d) from days d),
        'months', (select jsonb_agg(jsonb_build_object(
                    'm', to_char(m, 'YYYY-MM'),
                    'bills', (select count(*) from bills b where b.inv and date_trunc('month', b.d::timestamp) = m),
                    'billed', (select coalesce(sum(b.total), 0) from bills b where b.inv and date_trunc('month', b.d::timestamp) = m),
                    'businesses', (select count(*) from drillrig.company c where date_trunc('month', (c.created_at at time zone 'Asia/Kolkata')) = m),
                    'users', (select count(*) from users u where date_trunc('month', (u.created_at at time zone 'Asia/Kolkata')) = m)
                  ) order by m) from generate_series(date_trunc('month', today::timestamp) - interval '11 months', date_trunc('month', today::timestamp), interval '1 month') m),
        'totals', jsonb_build_object(
            'users', (select count(*) from users),
            'signed_in_today', (select count(*) from users u where (u.last_sign_in_at at time zone 'Asia/Kolkata')::date = today),
            'signed_in_7d', (select count(*) from users u where u.last_sign_in_at > now() - interval '7 days'),
            'signed_in_30d', (select count(*) from users u where u.last_sign_in_at > now() - interval '30 days'),
            'new_users_7d', (select count(*) from users u where u.created_at > now() - interval '7 days'),
            'new_users_30d', (select count(*) from users u where u.created_at > now() - interval '30 days'),
            'with_phone', (select count(*) from users u where exists (select 1 from drillrig.profile p where p.user_id = u.id and p.phone is not null)),
            'businesses', (select count(*) from drillrig.company),
            'with_bills', (select count(distinct b.company_id) from bills b),
            'bills_30d', (select count(*) from bills b where b.inv and b.d > today - 30),
            'billed_30d', (select coalesce(sum(b.total), 0) from bills b where b.inv and b.d > today - 30),
            'rigs_active', (select count(*) from drillrig.rig g where g.archived_at is null),
            'rigs_paid', (select count(*) from drillrig.rig g where drillrig.rig_state(g) = 'paid'),
            'rigs_ended', (select count(*) from drillrig.rig g where drillrig.rig_state(g) = 'ended'),
            'ending_7d', (select count(*) from drillrig.rig g where g.archived_at is null
                            and greatest(g.trial_ends_at, coalesce(g.paid_until, g.trial_ends_at)) between now() and now() + interval '7 days'),
            'ending_30d', (select count(*) from drillrig.rig g where g.archived_at is null
                            and greatest(g.trial_ends_at, coalesce(g.paid_until, g.trial_ends_at)) between now() and now() + interval '30 days'),
            'coupon_uses_30d', (select count(*) from drillrig.coupon_use u where u.used_at > now() - interval '30 days'),
            'referrals_pending', (select count(*) from drillrig.referral x where x.status = 'pending'),
            'referrals_rewarded', (select count(*) from drillrig.referral x where x.status = 'rewarded')),
        'top_30d', coalesce((select jsonb_agg(t order by (t->>'bills')::integer desc) from (
                    select jsonb_build_object('id', c.id, 'name', c.name, 'bills', count(*), 'billed', coalesce(sum(b.total), 0)) as t
                    from bills b join drillrig.company c on c.id = b.company_id
                    where b.inv and b.d > today - 30 group by c.id, c.name order by count(*) desc limit 5) x), '[]'::jsonb),
        'recent_signins', coalesce((select jsonb_agg(x order by x->>'last_sign_in' desc) from (
                    select jsonb_build_object('user_id', u.id, 'email', u.email, 'name', u.raw_user_meta_data->>'full_name',
                        'phone', (select p.phone from drillrig.profile p where p.user_id = u.id),
                        'created_at', u.created_at, 'last_sign_in', u.last_sign_in_at,
                        'businesses', (select jsonb_agg(jsonb_build_object('company_id', c.id, 'name', c.name, 'role', m.role, 'status', m.status,
                                                                           'paused', c.suspended_at is not null) order by m.created_at)
                                         from drillrig.member m join drillrig.company c on c.id = m.company_id where m.user_id = u.id)) as x
                    from auth.users u where exists (select 1 from drillrig.member m where m.user_id = u.id)
                    order by u.last_sign_in_at desc nulls last limit 8) s), '[]'::jsonb),
        'recent_signups', coalesce((select jsonb_agg(x order by x->>'created_at' desc) from (
                    select jsonb_build_object('user_id', u.id, 'email', u.email, 'name', u.raw_user_meta_data->>'full_name',
                        'phone', (select p.phone from drillrig.profile p where p.user_id = u.id),
                        'created_at', u.created_at, 'last_sign_in', u.last_sign_in_at,
                        'businesses', (select jsonb_agg(jsonb_build_object('company_id', c.id, 'name', c.name, 'role', m.role, 'status', m.status,
                                                                           'paused', c.suspended_at is not null) order by m.created_at)
                                         from drillrig.member m join drillrig.company c on c.id = m.company_id where m.user_id = u.id)) as x
                    from auth.users u where exists (select 1 from drillrig.member m where m.user_id = u.id)
                    order by u.created_at desc limit 8) s), '[]'::jsonb)
    ) into v;
    return v;
end;
$$;

-- ---------------------------------------------------------------------------
-- Admin: coupons
-- ---------------------------------------------------------------------------
create or replace function public.drillrig_admin_coupons()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
    perform drillrig.require_admin();
    return coalesce((select jsonb_agg(to_jsonb(c) || jsonb_build_object(
                'uses', (select count(*) from drillrig.coupon_use u where u.coupon_id = c.id),
                'last_used', (select max(u.used_at) from drillrig.coupon_use u where u.coupon_id = c.id),
                'days_given', (select coalesce(sum(u.days_added), 0) from drillrig.coupon_use u where u.coupon_id = c.id),
                'open_offers', (select count(*) from drillrig.coupon_use u where u.coupon_id = c.id and u.discount_kind is not null and u.settled_at is null))
            order by c.created_at desc) from drillrig.coupon c), '[]'::jsonb);
end;
$$;

-- Create (no id) or change (id) a coupon. p: {id, code, kind, value, max_uses, per_business, new_only_days, min_rigs, starts_at, ends_at, active, note}
create or replace function public.drillrig_admin_save_coupon(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v drillrig.coupon; v_id uuid := nullif(p->>'id', '')::uuid; v_code text := drillrig.clean_code(p->>'code');
begin
    perform drillrig.require_admin();
    if v_code !~ '^[A-Z0-9]{3,20}$' then raise exception 'Code must be 3-20 letters or numbers' using errcode = '22023'; end if;
    if v_id is null then
        insert into drillrig.coupon (code, kind, value, max_uses, per_business, new_only_days, min_rigs, starts_at, ends_at, active, note, created_by)
        values (v_code, p->>'kind', (p->>'value')::numeric, nullif(p->>'max_uses', '')::integer, coalesce(nullif(p->>'per_business', '')::integer, 1),
                nullif(p->>'new_only_days', '')::integer, coalesce(nullif(p->>'min_rigs', '')::integer, 1),
                nullif(p->>'starts_at', '')::timestamptz, nullif(p->>'ends_at', '')::timestamptz, coalesce((p->>'active')::boolean, true),
                nullif(trim(coalesce(p->>'note', '')), ''), auth.uid())
        returning * into v;
    else
        update drillrig.coupon set
            code = v_code, kind = p->>'kind', value = (p->>'value')::numeric, max_uses = nullif(p->>'max_uses', '')::integer,
            per_business = coalesce(nullif(p->>'per_business', '')::integer, 1), new_only_days = nullif(p->>'new_only_days', '')::integer,
            min_rigs = coalesce(nullif(p->>'min_rigs', '')::integer, 1), starts_at = nullif(p->>'starts_at', '')::timestamptz,
            ends_at = nullif(p->>'ends_at', '')::timestamptz, active = coalesce((p->>'active')::boolean, true), note = nullif(trim(coalesce(p->>'note', '')), '')
        where id = v_id returning * into v;
        if v.id is null then raise exception 'no such coupon' using errcode = '02000'; end if;
    end if;
    perform drillrig.admin_note('save_coupon', null, v.code, to_jsonb(v) - 'created_by');
    return to_jsonb(v);
exception when unique_violation then
    raise exception 'The code % is already used by another coupon', v_code using errcode = '23505';
end;
$$;

-- Unused coupons are deleted; used ones are only switched off (their history stays).
create or replace function public.drillrig_admin_delete_coupon(p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_code text;
begin
    perform drillrig.require_admin();
    select code into v_code from drillrig.coupon where id = p_id;
    if v_code is null then raise exception 'no such coupon' using errcode = '02000'; end if;
    if exists (select 1 from drillrig.coupon_use u where u.coupon_id = p_id) then
        update drillrig.coupon set active = false where id = p_id;
        perform drillrig.admin_note('disable_coupon', null, v_code);
        return jsonb_build_object('deleted', false, 'disabled', true);
    end if;
    delete from drillrig.coupon where id = p_id;
    perform drillrig.admin_note('delete_coupon', null, v_code);
    return jsonb_build_object('deleted', true);
end;
$$;

create or replace function public.drillrig_admin_coupon_uses(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
    perform drillrig.require_admin();
    return coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'company_id', c.id, 'company', c.name, 'by', us.email, 'at', u.used_at,
                'days', u.days_added, 'discount_kind', u.discount_kind, 'discount_value', u.discount_value, 'settled_at', u.settled_at) order by u.used_at desc)
            from drillrig.coupon_use u join drillrig.company c on c.id = u.company_id left join auth.users us on us.id = u.user_id
            where u.coupon_id = p_id), '[]'::jsonb);
end;
$$;

-- A discount offer was given at a renewal (or undo).
create or replace function public.drillrig_admin_settle_offer(p_use bigint, p_given boolean default true)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v drillrig.coupon_use;
begin
    perform drillrig.require_admin();
    update drillrig.coupon_use set settled_at = case when p_given then now() end where id = p_use returning * into v;
    if v.id is null then raise exception 'not found' using errcode = '02000'; end if;
    perform drillrig.admin_note(case when p_given then 'offer_given' else 'offer_undo' end, v.company_id, p_use::text);
    return to_jsonb(v);
end;
$$;

-- ---------------------------------------------------------------------------
-- Admin: referrals
-- ---------------------------------------------------------------------------
create or replace function public.drillrig_admin_referrals()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
    perform drillrig.require_admin();
    return jsonb_build_object(
        'settings', (select to_jsonb(s) from drillrig.reward_settings s where s.id),
        'rows', coalesce((select jsonb_agg(jsonb_build_object(
                    'id', x.id, 'status', x.status, 'at', x.created_at, 'decided_at', x.decided_at,
                    'referrer_days', x.referrer_days, 'referee_days', x.referee_days, 'note', x.note,
                    'referrer_id', a.id, 'referrer', a.name, 'referred_id', b.id, 'referred', b.name,
                    'referred_bills', (select count(*) from drillrig.record r where r.company_id = b.id and r.kind = 'bill' and not r.deleted))
                    order by x.created_at desc)
                from drillrig.referral x join drillrig.company a on a.id = x.referrer_company join drillrig.company b on b.id = x.referred_company), '[]'::jsonb),
        'top', coalesce((select jsonb_agg(t order by (t->>'count')::integer desc) from (
                    select jsonb_build_object('id', a.id, 'name', a.name, 'count', count(*), 'rewarded', count(*) filter (where x.status = 'rewarded'),
                                              'days', coalesce(sum(x.referrer_days), 0)) as t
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
        referrer_days     = coalesce((p->>'referrer_days')::integer, s.referrer_days),
        referee_days      = coalesce((p->>'referee_days')::integer, s.referee_days),
        min_bills         = coalesce((p->>'min_bills')::integer, s.min_bills),
        new_business_days = coalesce((p->>'new_business_days')::integer, s.new_business_days),
        max_rewards       = coalesce((p->>'max_rewards')::integer, s.max_rewards),
        updated_at        = now()
    where s.id returning * into v;
    perform drillrig.admin_note('reward_settings', null, null, to_jsonb(v));
    return to_jsonb(v);
end;
$$;

-- Approve now (gives the referrer its days even before min_bills) or reject.
create or replace function public.drillrig_admin_referral_decide(p_id bigint, p_approve boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v drillrig.referral;
begin
    perform drillrig.require_admin();
    if p_approve then
        perform drillrig.settle_referral(p_id, true);
    else
        update drillrig.referral set status = 'rejected', decided_at = now() where id = p_id and status = 'pending';
    end if;
    select * into v from drillrig.referral where id = p_id;
    if v.id is null then raise exception 'not found' using errcode = '02000'; end if;
    perform drillrig.admin_note(case when p_approve then 'referral_approve' else 'referral_reject' end, v.referrer_company, p_id::text);
    return to_jsonb(v);
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants: signed-in callers only (each function still checks owner / admin)
-- ---------------------------------------------------------------------------
do $$
declare f text;
begin
    foreach f in array array[
        'drillrig_redeem_coupon(uuid,text)', 'drillrig_use_referral(uuid,text)', 'drillrig_my_rewards(uuid)',
        'drillrig_admin_rigs()', 'drillrig_admin_extend(uuid,uuid,integer,text)', 'drillrig_admin_analytics(integer)',
        'drillrig_admin_coupons()', 'drillrig_admin_save_coupon(jsonb)', 'drillrig_admin_delete_coupon(uuid)',
        'drillrig_admin_coupon_uses(uuid)', 'drillrig_admin_settle_offer(bigint,boolean)',
        'drillrig_admin_referrals()', 'drillrig_admin_reward_settings(jsonb)', 'drillrig_admin_referral_decide(bigint,boolean)'
    ] loop
        execute format('revoke all on function public.%s from public, anon', f);
        execute format('grant execute on function public.%s to authenticated', f);
    end loop;
end;
$$;

commit;
