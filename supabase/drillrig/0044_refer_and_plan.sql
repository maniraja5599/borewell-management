-- 0044 (22 Dec 2026): refer and earn, "My plan", and the owner's 8 PM message. Safe to run again.
-- Needs 0008 (bill_day), 0021 (referral), 0025, 0033 (payment), 0034 / 0038 / 0042 (phone messages).
-- Refer and earn (owner, 22 Dec 2026):
--  * days for one friend are shared over the rigs that work, but more rigs get more in all:
--    1 rig 30 · 2 rigs 20 each · 3 rigs 17 each · 4 rigs 15 each  (30 = reward_settings.referrer_days)
--  * a rig works when it made a bill in the last 60 days; nobody can add empty rigs to get more
--  * friend 3, 5 and 10 give double days; at most reward_settings.max_rewards friends in a year
--  * the friend gets days too (reward_settings.referee_days), at the same moment
--  * both after the friend's min_bills real bills (no quotation, no sample, not deleted), made on 2 or more days
--  * days are given by themselves when that bill arrives, and both get a phone message
--  drillrig_my_rewards(company)   everything the Refer and earn page and My plan show
begin;

alter table drillrig.referral add column if not exists referrer_rigs integer;
update drillrig.reward_settings set referee_days = 15 where id and referee_days = 0;

create or replace function drillrig.refer_days(p_base integer, p_rigs integer)
returns integer language sql immutable set search_path = '' as $$
    select ceil(p_base * (greatest(p_rigs, 1) + 2) / (3.0 * greatest(p_rigs, 1)))::integer;
$$;

create or replace function drillrig.is_real_bill(p jsonb)
returns boolean language sql immutable set search_path = '' as $$
    select p #>> '{snapshot,docType}' = 'INVOICE' and coalesce(p->>'isSample', p->>'sample', 'false') <> 'true';
$$;

/** The rigs that get free days: shown rigs with a bill in the last 60 days; none yet = the first rig. */
create or replace function drillrig.working_rigs(p_company uuid)
returns uuid[] language plpgsql stable security definer set search_path = '' as $$
declare v uuid[]; v_from date := current_date - 60;
begin
    select array_agg(g.id order by g.created_at, g.id) into v from drillrig.rig g
    where g.company_id = p_company and g.archived_at is null
      and exists (select 1 from drillrig.record r where r.company_id = p_company and r.kind = 'bill' and not r.deleted
                    and coalesce(r.rig_id, drillrig.default_rig(p_company)) = g.id and drillrig.bill_day(r.data) >= v_from);
    if v is null then
        select array[g.id] into v from drillrig.rig g where g.company_id = p_company and g.archived_at is null order by g.created_at, g.id limit 1;
    end if;
    return coalesce(v, array[]::uuid[]);
end;
$$;

/** How far a new business is: real bills made and on how many days they were made (server clock). */
create or replace function drillrig.refer_progress(p_company uuid)
returns table (bills integer, days integer, last_at timestamptz) language sql stable security definer set search_path = '' as $$
    with b as (
        select (select min(a.at) from drillrig.activity a where a.company_id = r.company_id and a.kind = 'bill' and a.record_id = r.id) as at
        from drillrig.record r
        where r.company_id = p_company and r.kind = 'bill' and not r.deleted and drillrig.is_real_bill(r.data))
    select count(*)::integer, count(distinct (b.at at time zone 'Asia/Kolkata')::date)::integer, max(b.at) from b;
$$;

/** A phone message to every owner of a business that has Phone alerts on. Never stops the work around it. */
create or replace function drillrig.tell_owners(p_company uuid, p_kind text, p_data jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
    insert into drillrig.alert_queue (company_id, kind, only_to, data)
    select distinct s.company_id, p_kind, s.user_id, p_data from drillrig.push_sub s
    join drillrig.member m on m.company_id = s.company_id and m.user_id = s.user_id and m.role = 'owner' and m.status = 'active'
    where s.company_id = p_company and s.fails < 10;
    if found then perform drillrig.alert_ping(); end if;
exception when others then
    raise warning 'drillrig tell_owners: %', sqlerrm;
end;
$$;

alter table drillrig.alert_queue drop constraint if exists alert_queue_kind_check;
alter table drillrig.alert_queue add constraint alert_queue_kind_check check (kind in ('bill', 'paid', 'ask', 'joined', 'answer', 'tester', 'store', 'day', 'refer', 'today'));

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
        if p.bills < s.min_bills or p.days < least(2, s.min_bills) then return false; end if;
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

/** The friend's bill arrived: give the days now, not when somebody opens a page. A bill always saves. */
create or replace function drillrig.refer_bill()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_id bigint;
begin
    if new.kind <> 'bill' or new.deleted then return null; end if;
    begin
        select x.id into v_id from drillrig.referral x where x.referred_company = new.company_id and x.status = 'pending';
        if v_id is not null then perform drillrig.settle_referral(v_id); end if;
    exception when others then
        raise warning 'drillrig refer: %', sqlerrm;
    end;
    return null;
end;
$$;
drop trigger if exists record_referral on drillrig.record; -- runs after record_activity (by name), which notes when a bill was made
create trigger record_referral after insert or update on drillrig.record for each row execute function drillrig.refer_bill();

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
    insert into drillrig.referral (referrer_company, referred_company, referred_by_user, referee_days)
    values (v_ref.id, p_company, auth.uid(), s.referee_days) returning id into v_id;
    if not drillrig.settle_referral(v_id) then
        perform drillrig.tell_owners(v_ref.id, 'refer', jsonb_build_object('step', 'joined', 'name', v_company.name, 'need', s.min_bills));
    end if;
    return jsonb_build_object('ok', true, 'referrer', v_ref.name, 'days', s.referee_days,
        'message', case when s.referee_days > 0 then format('Saved. Make %s bills and you get %s free days.', s.min_bills, s.referee_days)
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
                                       'min_bills', s.min_bills, 'new_business_days', s.new_business_days, 'max', s.max_rewards),
        'me', jsonb_build_object('rigs', v_rigs, 'days', v_per, 'base', s.referrer_days, 'done', v_done, 'left', greatest(s.max_rewards - v_year, 0),
                                 'next_double', v_done + 1 in (3, 5, 10)),
        'can_enter_referral', s.referrals_on and v_company.created_at >= now() - make_interval(days => s.new_business_days)
                               and not exists (select 1 from drillrig.referral x where x.referred_company = p_company),
        'referred_by', (select jsonb_build_object('name', c.name, 'status', x.status, 'days', case when x.status = 'rewarded' then x.referee_days else 0 end,
                                 'will_get', x.referee_days, 'bills', least(p.bills, s.min_bills), 'other_day', p.bills >= s.min_bills and p.days < least(2, s.min_bills), 'at', x.created_at)
                          from drillrig.referral x join drillrig.company c on c.id = x.referrer_company, lateral drillrig.refer_progress(p_company) p
                          where x.referred_company = p_company),
        -- The first bills only, as a count: never how much they work or what they earn.
        'referrals', coalesce((select jsonb_agg(jsonb_build_object('name', c.name, 'at', x.created_at, 'status', x.status, 'days', x.referrer_days, 'done_at', x.decided_at,
                          'bills', case when x.status = 'rewarded' then s.min_bills else least(p.bills, s.min_bills) end,
                          'other_day', x.status = 'pending' and p.bills >= s.min_bills and p.days < least(2, s.min_bills),
                          'last_at', case when x.status = 'pending' then p.last_at end) order by x.created_at desc)
                          from drillrig.referral x join drillrig.company c on c.id = x.referred_company, lateral drillrig.refer_progress(x.referred_company) p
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

-- ---------------------------------------------------------------------------
-- 8 PM: "Today: 1 bore, 540 ft" to owners who have Phone alerts on. Nothing done today = no message.
-- ---------------------------------------------------------------------------
/** Today in numbers, counted like the Today card on Home (moneyMath.js: got = payments dated today, spent = expense, diesel, wage, advance). */
create or replace function drillrig.company_today(p_company uuid, p_day date default (now() at time zone 'Asia/Kolkata')::date)
returns jsonb language sql stable security definer set search_path = '' as $$
    with b as materialized (
        select r.data as d, drillrig.bill_day(r.data) as day from drillrig.record r
        where r.company_id = p_company and r.kind = 'bill' and not r.deleted and drillrig.is_real_bill(r.data))
    select jsonb_build_object(
        'bores', (select count(*) from b where b.day = p_day),
        'feet', (select coalesce(round(sum(drillrig.num(b.d #> '{snapshot,totalDepth}'))), 0) from b where b.day = p_day),
        'got', (select coalesce(round(sum(x.amt)), 0) from (
                    select drillrig.num(p->'amount') as amt from b, jsonb_array_elements(case when jsonb_typeof(b.d->'payments') = 'array' then b.d->'payments' else '[]'::jsonb end) p
                        where coalesce(nullif(left(p->>'date', 10), ''), b.day::text) = p_day::text
                    union all select drillrig.num(b.d #> '{snapshot,advancePaidAmount}') from b where b.day = p_day and jsonb_typeof(b.d->'payments') is distinct from 'array') x),
        'spent', (select coalesce(round(sum(drillrig.num(r.data->'amount'))), 0) from drillrig.record r
                    where r.company_id = p_company and r.kind = 'cash' and not r.deleted and r.data->>'type' in ('expense', 'diesel', 'wage', 'advance')
                      and left(r.data->>'date', 10) = p_day::text and drillrig.num(r.data->'amount') > 0));
$$;

do $$ begin
    if to_regclass('drillrig.today_sent') is null then
        create table drillrig.today_sent (day date primary key);
        alter table drillrig.today_sent enable row level security; -- no policies: only the function below
        revoke all on drillrig.today_sent from public, anon, authenticated;
        -- First time only: owners who already get "New bill" messages get this one too. Each phone can turn it off.
        update drillrig.push_sub s set kinds = s.kinds || array['today']
            where 'bill' = any(s.kinds) and not 'today' = any(s.kinds)
              and exists (select 1 from drillrig.member m where m.company_id = s.company_id and m.user_id = s.user_id and m.role = 'owner');
    end if;
end $$;

create or replace function drillrig.today_message_tick()
returns integer language plpgsql security definer set search_path = '' as $$
declare c record; v jsonb; n integer := 0;
begin
    insert into drillrig.today_sent (day) values ((now() at time zone 'Asia/Kolkata')::date) on conflict do nothing;
    if not found then return 0; end if;
    delete from drillrig.today_sent where day < current_date - 30;
    for c in select distinct s.company_id from drillrig.push_sub s where 'today' = any(s.kinds) and s.fails < 10 loop
        v := drillrig.company_today(c.company_id);
        if (v->>'bores')::numeric = 0 and (v->>'got')::numeric = 0 and (v->>'spent')::numeric = 0 then continue; end if;
        insert into drillrig.alert_queue (company_id, kind, only_to, data)
        select distinct s.company_id, 'today', s.user_id, v from drillrig.push_sub s
        join drillrig.member m on m.company_id = s.company_id and m.user_id = s.user_id and m.role = 'owner' and m.status = 'active'
        where s.company_id = c.company_id and 'today' = any(s.kinds) and s.fails < 10;
        if found then n := n + 1; end if;
    end loop;
    if n > 0 then perform drillrig.alert_ping(); end if;
    return n;
end;
$$;

create or replace function public.drillrig_push_save(p_company uuid, p_endpoint text, p_p256dh text, p_auth text, p_hour integer, p_kinds text[])
returns jsonb language plpgsql security definer set search_path = '' as $function$
declare v_kinds text[];
begin
    perform drillrig.require_push(p_company);
    if p_endpoint is null or length(p_endpoint) > 1000 or p_endpoint !~ '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)/' then return jsonb_build_object('ok', false, 'error', 'This phone did not give a push address.'); end if;
    select coalesce(array_agg(k), array[]::text[]) into v_kinds from unnest(coalesce(p_kinds, array[]::text[])) k
        where k in ('papers', 'service', 'emi', 'payments', 'stock', 'readings', 'bill', 'paid', 'ask', 'joined', 'today');
    insert into drillrig.push_sub as s (company_id, user_id, endpoint, p256dh, auth, send_hour, kinds)
    values (p_company, auth.uid(), p_endpoint, p_p256dh, p_auth, least(greatest(coalesce(p_hour, 8), 0), 23), v_kinds)
    on conflict (endpoint) do update set company_id = excluded.company_id, user_id = excluded.user_id,
        p256dh = excluded.p256dh, auth = excluded.auth, send_hour = excluded.send_hour, kinds = excluded.kinds,
        fails = 0, updated_at = now()
        where s.user_id = auth.uid() or s.auth = excluded.auth;
    if not found then
        return jsonb_build_object('ok', false, 'error', 'Reminders on this phone belong to another sign-in.');
    end if;
    delete from drillrig.push_sub d where d.user_id = auth.uid() and d.endpoint <> p_endpoint and d.id not in (
        select k.id from drillrig.push_sub k where k.user_id = auth.uid() and k.endpoint <> p_endpoint order by k.updated_at desc limit 9);
    return jsonb_build_object('ok', true);
end;
$function$;

revoke all on function drillrig.refer_days(integer, integer), drillrig.is_real_bill(jsonb), drillrig.working_rigs(uuid),
    drillrig.refer_progress(uuid), drillrig.tell_owners(uuid, text, jsonb), drillrig.settle_referral(bigint, boolean), drillrig.refer_bill(),
    drillrig.company_today(uuid, date), drillrig.today_message_tick() from public, anon, authenticated;
revoke all on function public.drillrig_use_referral(uuid, text), public.drillrig_my_rewards(uuid), public.drillrig_push_save(uuid, text, text, text, integer, text[]) from public, anon;
grant execute on function public.drillrig_use_referral(uuid, text), public.drillrig_my_rewards(uuid), public.drillrig_push_save(uuid, text, text, text, integer, text[]) to authenticated;

commit;

-- By hand, once (pg_cron runs in UTC; 14:30 UTC = 8 PM in India):
--   select cron.schedule('drillrig-today-message', '30 14 * * *', $$ select drillrig.today_message_tick() $$);
