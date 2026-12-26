-- DrillRig 0071 (26 Dec 2026, the owner's idea): a round amount is found by its time. Safe to run again. Needs 0070.
--  Somebody types ₹1,249 by hand in place of the own amount ₹1,248.63. When it came within 30 minutes after exactly one business
--  asked for this sum, and no other business asked for it in the 24 hours before, the plan starts by itself.
--  In every other case the super admin is asked, as before: a plan never goes to the wrong business on a guess.
begin;

/** The one order this round amount can be for; nothing when it is not clear. */
create or replace function drillrig.pay_by_time(m drillrig.bank_mail)
returns setof drillrig.pay_order language sql stable security definer set search_path = '' as $$
    with f as (select * from drillrig.pay_order o where o.total * 100 = m.paise and o.created_at > m.at - interval '24 hours' and o.created_at < m.at + interval '5 minutes')
    select * from f where m.sure and f.status = 'open' and f.created_at > m.at - interval '30 minutes'
        and (select count(distinct x.company_id) from f x) = 1 and (select count(*) from f x where x.status = 'open' and x.created_at > m.at - interval '30 minutes') = 1;
$$;

/** p_key = the script's secret. p = [{ utr, paise, payer, at, sure }], 20 at most; [] = "I am running".
    As in 0070, and new: a round amount is matched by its time (pay_by_time). */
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

revoke all on function drillrig.pay_by_time(drillrig.bank_mail) from public, anon, authenticated;
revoke all on function public.drillrig_bank_mail(text, jsonb) from public, anon, authenticated;
grant execute on function public.drillrig_bank_mail(text, jsonb) to anon;

commit;
