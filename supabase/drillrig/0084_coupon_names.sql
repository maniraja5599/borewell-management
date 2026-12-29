-- 0084 (29 Dec 2026): a coupon is named wherever a payment is shown. The owner's receipt and "My payments": the code and what it gives, not only
-- the rupees. Super admin: Collection says why less came (coupon, their balance); "Who used it" of a coupon says how much it took off and on which payment.
-- Only what is read changes; no amount changes. Safe to run again. Needs 0078.
begin;

create or replace function public.drillrig_my_payments(p_company uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
    perform drillrig.require_owner(p_company);
    return coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'rig_ids', p.rig_ids, 'months', p.months, 'amount', p.amount, 'paise', p.paise, 'balance', p.balance_used, 'utr', p.utr,
            'status', p.status, 'note', p.note, 'created_at', p.created_at, 'decided_at', p.decided_at,
            'rigs', (select string_agg(g.name, ', ' order by g.created_at, g.id) from drillrig.rig g where g.id = any(p.rig_ids)),
            'till', coalesce(p.ends_at, case when p.base_at is not null then (p.base_at at time zone 'UTC' + make_interval(months => p.months)) at time zone 'UTC' end), -- null: paid before 0078
            'sum', p.parts->'sum', 'founding', p.parts->'founding', 'coupon', p.parts #> '{coupon,off}',
            'coupon_code', p.parts #> '{coupon,code}', 'coupon_kind', p.parts #> '{coupon,kind}', 'coupon_value', p.parts #> '{coupon,value}') order by p.created_at desc, p.id desc)
        from (select * from drillrig.payment where company_id = p_company order by created_at desc, id desc limit 100) p), '[]'::jsonb);
end;
$$;

create or replace function public.drillrig_admin_collection(p_month date default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_today date := (now() at time zone 'Asia/Kolkata')::date; v_from date; v_to date; v_days jsonb;
begin
    perform drillrig.require_admin();
    -- the bank mails are kept for 400 days: not further back than a year
    v_from := greatest(least(date_trunc('month', coalesce(p_month, v_today))::date, date_trunc('month', v_today)::date), (date_trunc('month', v_today) - interval '12 months')::date);
    v_to := (v_from + interval '1 month')::date;
    with m as (select * from drillrig.collection_of(v_from, v_to)),
        o as (select (b.at at time zone 'Asia/Kolkata')::date d, sum(b.paise)::bigint s from drillrig.bank_mail b where b.status = 'open' group by 1),
        k as (select * from drillrig.collection_check z where z.day >= v_from and z.day < v_to),
        d as (select m.day from m union select o.d from o where o.d >= v_from and o.d < v_to union select k.day from k)
    select jsonb_agg(jsonb_build_object('day', d.day, 'paise', coalesce(s.paise, 0), 'n', coalesce(s.n, 0), 'open', coalesce(o.s, 0), 'rows', coalesce(s.r, '[]'::jsonb),
            'check', case when k.day is not null then jsonb_build_object('paise', k.paise, 'n', k.n, 'at', k.checked_at) end) order by d.day desc) into v_days
        from d left join (select m.day, sum(m.paise)::bigint paise, count(*)::integer n, jsonb_agg(jsonb_build_object('id', m.id, 'company_id', m.company_id, 'business', m.business,
                'paise', m.paise, 'at', m.at, 'utr', m.utr, 'payer', m.payer, 'how', m.how, 'months', m.months,
                'coupon', (select z.parts->'coupon' from drillrig.payment z where z.id = m.id), 'balance', (select z.balance_used from drillrig.payment z where z.id = m.id)) order by m.at desc, m.id desc) r from m group by m.day) s on s.day = d.day
            left join o on o.d = d.day left join k on k.day = d.day;
    return jsonb_build_object('today', v_today, 'month', v_from, 'first', (date_trunc('month', v_today) - interval '12 months')::date, 'days', coalesce(v_days, '[]'::jsonb),
        'paise', (select coalesce(sum((e->>'paise')::bigint), 0) from jsonb_array_elements(coalesce(v_days, '[]'::jsonb)) e),
        'n', (select coalesce(sum((e->>'n')::integer), 0) from jsonb_array_elements(coalesce(v_days, '[]'::jsonb)) e));
end;
$$;

create or replace function public.drillrig_admin_coupon_uses(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
    perform drillrig.require_admin();
    return coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'company_id', c.id, 'company', c.name, 'by', us.email, 'at', u.used_at,
                'days', u.days_added, 'discount_kind', u.discount_kind, 'discount_value', u.discount_value, 'settled_at', u.settled_at,
                'payment', (select jsonb_build_object('id', p.id, 'off', p.parts #> '{coupon,off}', 'status', p.status, 'at', coalesce(p.decided_at, p.created_at))
                    from drillrig.payment p where p.coupon_use_id = u.id and p.status <> 'rejected' order by p.id desc limit 1)) order by u.used_at desc)
            from drillrig.coupon_use u join drillrig.company c on c.id = u.company_id left join auth.users us on us.id = u.user_id
            where u.coupon_id = p_id), '[]'::jsonb);
end;
$$;

revoke all on function public.drillrig_my_payments(uuid), public.drillrig_admin_collection(date), public.drillrig_admin_coupon_uses(uuid) from public, anon;
grant execute on function public.drillrig_my_payments(uuid), public.drillrig_admin_collection(date), public.drillrig_admin_coupon_uses(uuid) to authenticated;

commit;
