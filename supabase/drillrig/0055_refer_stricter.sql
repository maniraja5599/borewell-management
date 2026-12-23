-- 0055 (23 Dec 2026): refer and earn is stricter, and the 8 PM message leaves out money paid straight to a hired rig.
-- Safe to run again. Needs 0044 and 0054.
-- Owner, 23 Dec 2026 (pick A): a friend counts after 6 real bills AND 10 days since their business joined.
--  * bills on 2 or more different days, as before
--  * a friend who joined before this keeps the promise they were given (3 bills, no 10 days)
--  * the 10 days can end on a day without a bill, so refer_tick() looks once a day
begin;

do $$ begin
    if not exists (select 1 from information_schema.columns where table_schema = 'drillrig' and table_name = 'reward_settings' and column_name = 'min_days') then
        alter table drillrig.referral add column if not exists need_bills integer, add column if not exists need_days integer;
        update drillrig.referral set need_bills = (select s.min_bills from drillrig.reward_settings s where s.id), need_days = 0;
        alter table drillrig.reward_settings add column min_days integer not null default 10 check (min_days between 0 and 365);
        update drillrig.reward_settings set min_bills = 6 where id; -- first time only: later the admin page decides
    end if;
end $$;

/** From this moment the days since joining are enough. */
create or replace function drillrig.refer_from(p_company uuid, p_days integer)
returns timestamptz language sql stable security definer set search_path = '' as $$
    select c.created_at + make_interval(days => greatest(coalesce(p_days, 0), 0)) from drillrig.company c where c.id = p_company;
$$;

create or replace function drillrig.settle_referral(p_id bigint, p_force boolean default false)
returns boolean language plpgsql security definer set search_path = '' as $$
declare r drillrig.referral; s drillrig.reward_settings; p record; v_nth integer; v_year integer; v_days integer; v_rigs uuid[]; v_friend uuid[]; g uuid;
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

    -- The friend's days
    if coalesce(r.referee_days, 0) > 0 then
        v_friend := drillrig.working_rigs(r.referred_company);
        foreach g in array v_friend loop perform drillrig.extend_rigs(r.referred_company, r.referee_days, g); end loop;
        perform drillrig.tell_owners(r.referred_company, 'refer', jsonb_build_object('step', 'gift', 'name', v_from, 'days', r.referee_days, 'rigs', cardinality(v_friend)));
    end if;

    -- The referrer's days
    select count(*), count(*) filter (where x.decided_at > now() - interval '1 year') into v_nth, v_year
        from drillrig.referral x where x.referrer_company = r.referrer_company and x.status = 'rewarded' and x.referrer_days > 0;
    if v_year >= s.max_rewards then
        update drillrig.referral set status = 'rewarded', decided_at = now(), referrer_days = 0, note = 'Reward limit reached' where id = p_id;
        return true;
    end if;
    v_rigs := drillrig.working_rigs(r.referrer_company);
    v_days := drillrig.refer_days(s.referrer_days, cardinality(v_rigs)) * case when v_nth + 1 in (3, 5, 10) then 2 else 1 end;
    foreach g in array v_rigs loop perform drillrig.extend_rigs(r.referrer_company, v_days, g); end loop;
    update drillrig.referral set status = 'rewarded', decided_at = now(), referrer_days = v_days, referrer_rigs = cardinality(v_rigs) where id = p_id;
    perform drillrig.tell_owners(r.referrer_company, 'refer', jsonb_build_object('step', 'done', 'name', v_to, 'days', v_days, 'rigs', cardinality(v_rigs)));
    return true;
end;
$$;

/** Once a day: friends whose bills were enough and whose 10 days are over now. One bad row never stops the rest. */
create or replace function drillrig.refer_tick()
returns integer language plpgsql security definer set search_path = '' as $$
declare r record; n integer := 0;
begin
    for r in select x.id from drillrig.referral x where x.status = 'pending' order by x.id loop
        begin
            if drillrig.settle_referral(r.id) then n := n + 1; end if;
        exception when others then
            raise warning 'drillrig refer: %', sqlerrm;
        end;
    end loop;
    return n;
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
    insert into drillrig.referral (referrer_company, referred_company, referred_by_user, referee_days, need_bills, need_days)
    values (v_ref.id, p_company, auth.uid(), s.referee_days, s.min_bills, s.min_days) returning id into v_id;
    if not drillrig.settle_referral(v_id) then
        perform drillrig.tell_owners(v_ref.id, 'refer', jsonb_build_object('step', 'joined', 'name', v_company.name, 'need', s.min_bills, 'use_days', s.min_days));
    end if;
    return jsonb_build_object('ok', true, 'referrer', v_ref.name, 'days', s.referee_days,
        'message', case when s.referee_days > 0 then format('Saved. Make %s bills%s and you get %s free days.', s.min_bills, case when s.min_days > 0 then format(', use DrillRig for %s days', s.min_days) else '' end, s.referee_days)
                        else format('Saved. Thanks for joining through %s.', v_ref.name) end);
end;
$$;

create or replace function public.drillrig_my_rewards(p_company uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare s drillrig.reward_settings; v_code text; r record; v_company drillrig.company; v_rigs integer; v_done integer; v_year integer; v_per integer;
begin
    perform drillrig.require_owner(p_company);
    select * into s from drillrig.reward_settings where id;
    select * into v_company from drillrig.company where id = p_company;
    v_code := drillrig.ensure_ref_code(p_company);
    for r in select x.id from drillrig.referral x where x.status = 'pending' and (x.referrer_company = p_company or x.referred_company = p_company) order by x.id loop
        perform drillrig.settle_referral(r.id);
    end loop;
    v_rigs := greatest(cardinality(drillrig.working_rigs(p_company)), 1);
    v_per := drillrig.refer_days(s.referrer_days, v_rigs);
    select count(*), count(*) filter (where x.decided_at > now() - interval '1 year') into v_done, v_year
        from drillrig.referral x where x.referrer_company = p_company and x.status = 'rewarded' and x.referrer_days > 0;
    return jsonb_build_object(
        'code', v_code,
        -- referrer_days here = what THIS business gets on each rig (older app versions print it as it is)
        'settings', jsonb_build_object('on', s.referrals_on, 'referrer_days', v_per, 'referee_days', s.referee_days,
                                       'min_bills', s.min_bills, 'min_days', s.min_days, 'new_business_days', s.new_business_days, 'max', s.max_rewards),
        'me', jsonb_build_object('rigs', v_rigs, 'days', v_per, 'base', s.referrer_days, 'done', v_done, 'left', greatest(s.max_rewards - v_year, 0),
                                 'next_double', v_done + 1 in (3, 5, 10)),
        'can_enter_referral', s.referrals_on and v_company.created_at >= now() - make_interval(days => s.new_business_days)
                               and not exists (select 1 from drillrig.referral x where x.referred_company = p_company),
        'referred_by', (select jsonb_build_object('name', c.name, 'status', x.status, 'days', case when x.status = 'rewarded' then x.referee_days else 0 end,
                                 'will_get', x.referee_days, 'bills', least(p.bills, n.bills), 'need', n.bills, 'other_day', p.bills >= n.bills and p.days < least(2, n.bills), 'from', n.from_at, 'at', x.created_at)
                          from drillrig.referral x join drillrig.company c on c.id = x.referrer_company, lateral drillrig.refer_progress(p_company) p,
                               lateral (select coalesce(x.need_bills, s.min_bills) as bills, drillrig.refer_from(x.referred_company, coalesce(x.need_days, s.min_days)) as from_at) n
                          where x.referred_company = p_company),
        -- The first bills only, as a count: never how much they work or what they earn.
        'referrals', coalesce((select jsonb_agg(jsonb_build_object('name', c.name, 'at', x.created_at, 'status', x.status, 'days', x.referrer_days, 'done_at', x.decided_at,
                          'bills', case when x.status = 'rewarded' then n.bills else least(p.bills, n.bills) end, 'need', n.bills, 'from', n.from_at,
                          'other_day', x.status = 'pending' and p.bills >= n.bills and p.days < least(2, n.bills),
                          'last_at', case when x.status = 'pending' then p.last_at end) order by x.created_at desc)
                          from drillrig.referral x join drillrig.company c on c.id = x.referred_company, lateral drillrig.refer_progress(x.referred_company) p,
                               lateral (select coalesce(x.need_bills, s.min_bills) as bills, drillrig.refer_from(x.referred_company, coalesce(x.need_days, s.min_days)) as from_at) n
                          where x.referrer_company = p_company), '[]'::jsonb),
        'earned_days', (select coalesce(sum(x.referrer_days), 0) from drillrig.referral x where x.referrer_company = p_company and x.status = 'rewarded'),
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
            union all select y.created_at, jsonb_build_object('kind', 'paid', 'months', y.months, 'amount', y.amount, 'status', y.status, 'at', y.created_at,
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
                    'referrer_days', x.referrer_days, 'referee_days', x.referee_days, 'note', x.note, 'need_bills', x.need_bills, 'free_from', drillrig.refer_from(b.id, coalesce(x.need_days, (select s.min_days from drillrig.reward_settings s where s.id))),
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
        min_days          = coalesce((p->>'min_days')::integer, s.min_days),
        new_business_days = coalesce((p->>'new_business_days')::integer, s.new_business_days),
        max_rewards       = coalesce((p->>'max_rewards')::integer, s.max_rewards),
        updated_at        = now()
    where s.id returning * into v;
    perform drillrig.admin_note('reward_settings', null, null, to_jsonb(v));
    return to_jsonb(v);
end;
$$;

/** Today in numbers, like the Today card on Home. Money the party paid straight to a hired rig is not ours. */
create or replace function drillrig.company_today(p_company uuid, p_day date default (now() at time zone 'Asia/Kolkata')::date)
returns jsonb language sql stable security definer set search_path = '' as $$
    with b as materialized (
        select r.data as d, drillrig.bill_day(r.data) as day from drillrig.record r
        where r.company_id = p_company and r.kind = 'bill' and not r.deleted and drillrig.is_real_bill(r.data))
    select jsonb_build_object(
        'bores', (select coalesce(sum(case when jsonb_typeof(b.d #> '{snapshot,bores}') = 'array' then greatest(jsonb_array_length(b.d #> '{snapshot,bores}'), 1) else 1 end), 0) from b where b.day = p_day),
        'feet', (select coalesce(round(sum(drillrig.bill_new_feet(b.d))), 0) from b where b.day = p_day),
        'got', (select coalesce(round(sum(x.amt)), 0) from (
                    select drillrig.num(p->'amount') as amt from b, jsonb_array_elements(case when jsonb_typeof(b.d->'payments') = 'array' then b.d->'payments' else '[]'::jsonb end) p
                        where coalesce(nullif(left(p->>'date', 10), ''), b.day::text) = p_day::text and p->>'mode' is distinct from 'Paid to rig'
                    union all select drillrig.num(b.d #> '{snapshot,advancePaidAmount}') from b where b.day = p_day and jsonb_typeof(b.d->'payments') is distinct from 'array') x),
        'spent', (select coalesce(round(sum(drillrig.num(r.data->'amount'))), 0) from drillrig.record r
                    where r.company_id = p_company and r.kind = 'cash' and not r.deleted and r.data->>'type' in ('expense', 'diesel', 'wage', 'advance')
                      and left(r.data->>'date', 10) = p_day::text and drillrig.num(r.data->'amount') > 0));
$$;

revoke all on function drillrig.refer_from(uuid, integer), drillrig.settle_referral(bigint, boolean), drillrig.refer_tick(), drillrig.company_today(uuid, date) from public, anon, authenticated;
revoke all on function public.drillrig_use_referral(uuid, text), public.drillrig_my_rewards(uuid), public.drillrig_admin_referrals(), public.drillrig_admin_reward_settings(jsonb) from public, anon;
grant execute on function public.drillrig_use_referral(uuid, text), public.drillrig_my_rewards(uuid), public.drillrig_admin_referrals(), public.drillrig_admin_reward_settings(jsonb) to authenticated;

commit;

-- By hand, once (pg_cron runs in UTC; 04:30 UTC = 10 AM in India):
--   select cron.schedule('drillrig-refer', '30 4 * * *', $$ select drillrig.refer_tick() $$);
