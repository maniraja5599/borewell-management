-- DrillRig 0025: coupons for ONE business, % / ₹ off with extra free days, once per user.
--
-- for_company  set -> only that business can use the code (anyone else: "not valid").
-- bonus_days   on a '% off' or '₹ off' coupon -> also adds these free days to every rig at once.
-- Once per user: the limit "per_business" now also counts the PERSON (auth user), so an owner
-- with two businesses cannot take a once-only coupon twice. Default stays 1 = one time.
-- Safe to run again.

begin;

alter table drillrig.coupon add column if not exists for_company uuid references drillrig.company(id) on delete cascade;
alter table drillrig.coupon add column if not exists bonus_days integer;
alter table drillrig.coupon drop constraint if exists coupon_bonus_days_ok;
alter table drillrig.coupon add constraint coupon_bonus_days_ok
    check (bonus_days is null or (bonus_days between 1 and 3650 and kind <> 'days'));
create index if not exists coupon_for_company_idx on drillrig.coupon(for_company) where for_company is not null;
create index if not exists coupon_use_user_idx on drillrig.coupon_use(coupon_id, user_id);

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
        when 'percent' then format('%s%% off is saved for your next renewal.', c.value)
        else format('₹%s off is saved for your next renewal.', c.value) end;
    if c.kind <> 'days' and v_days > 0 then
        v_msg := v_msg || format(' And %s free days added to %s rig%s.', v_days, v_rigs, case when v_rigs = 1 then '' else 's' end);
    end if;
    return jsonb_build_object('ok', true, 'code', c.code, 'kind', c.kind, 'value', c.value, 'days', v_days, 'rigs', v_rigs, 'message', v_msg);
end;
$$;

create or replace function public.drillrig_admin_coupons()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
    perform drillrig.require_admin();
    return coalesce((select jsonb_agg(to_jsonb(c) || jsonb_build_object(
                'for_company_name', (select co.name from drillrig.company co where co.id = c.for_company),
                'uses', (select count(*) from drillrig.coupon_use u where u.coupon_id = c.id),
                'last_used', (select max(u.used_at) from drillrig.coupon_use u where u.coupon_id = c.id),
                'days_given', (select coalesce(sum(u.days_added), 0) from drillrig.coupon_use u where u.coupon_id = c.id),
                'open_offers', (select count(*) from drillrig.coupon_use u where u.coupon_id = c.id and u.discount_kind is not null and u.settled_at is null))
            order by c.created_at desc) from drillrig.coupon c), '[]'::jsonb);
end;
$$;

-- Create (no id) or change (id) a coupon.
-- p: {id, code, kind, value, bonus_days, for_company, max_uses, per_business, new_only_days, min_rigs, starts_at, ends_at, active, note}
create or replace function public.drillrig_admin_save_coupon(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v drillrig.coupon; v_id uuid := nullif(p->>'id', '')::uuid; v_code text := drillrig.clean_code(p->>'code');
        v_bonus integer := case when p->>'kind' = 'days' then null else nullif(p->>'bonus_days', '')::integer end;
        v_for uuid := nullif(p->>'for_company', '')::uuid;
begin
    perform drillrig.require_admin();
    if v_code !~ '^[A-Z0-9]{3,20}$' then raise exception 'Code must be 3-20 letters or numbers' using errcode = '22023'; end if;
    if v_for is not null and not exists (select 1 from drillrig.company co where co.id = v_for) then
        raise exception 'That business was not found' using errcode = '22023';
    end if;
    if v_id is null then
        insert into drillrig.coupon (code, kind, value, bonus_days, for_company, max_uses, per_business, new_only_days, min_rigs, starts_at, ends_at, active, note, created_by)
        values (v_code, p->>'kind', (p->>'value')::numeric, v_bonus, v_for, nullif(p->>'max_uses', '')::integer, coalesce(nullif(p->>'per_business', '')::integer, 1),
                nullif(p->>'new_only_days', '')::integer, coalesce(nullif(p->>'min_rigs', '')::integer, 1),
                nullif(p->>'starts_at', '')::timestamptz, nullif(p->>'ends_at', '')::timestamptz, coalesce((p->>'active')::boolean, true),
                nullif(trim(coalesce(p->>'note', '')), ''), auth.uid())
        returning * into v;
    else
        update drillrig.coupon set
            code = v_code, kind = p->>'kind', value = (p->>'value')::numeric, bonus_days = v_bonus, for_company = v_for,
            max_uses = nullif(p->>'max_uses', '')::integer,
            per_business = coalesce(nullif(p->>'per_business', '')::integer, 1), new_only_days = nullif(p->>'new_only_days', '')::integer,
            min_rigs = coalesce(nullif(p->>'min_rigs', '')::integer, 1), starts_at = nullif(p->>'starts_at', '')::timestamptz,
            ends_at = nullif(p->>'ends_at', '')::timestamptz, active = coalesce((p->>'active')::boolean, true), note = nullif(trim(coalesce(p->>'note', '')), '')
        where id = v_id returning * into v;
        if v.id is null then raise exception 'no such coupon' using errcode = '02000'; end if;
    end if;
    perform drillrig.admin_note('save_coupon', v.for_company, v.code, to_jsonb(v) - 'created_by');
    return to_jsonb(v);
exception when unique_violation then
    raise exception 'The code % is already used by another coupon', v_code using errcode = '23505';
end;
$$;

commit;
