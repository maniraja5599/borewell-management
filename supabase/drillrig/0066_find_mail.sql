-- DrillRig 0066: "Which mail did I use?" (owner, 25 Dec 2026, canvas boards 15, 15A, 15B).
-- A new phone, and the person does not know with which Google mail their bills are kept.
--  public.drillrig_find_mail(phone, device)  mobile number → the mail with its middle hidden: sel••••••an@gmail.com
--      without sign-in: from the sign-in page · signed in: the OTHER accounts with this number that have bills (never the caller's own)
--  drillrig.mail_try                          counts the tries (no number, no address: only a hash), kept for one day
-- Never the whole mail, never a business name. The dots are always six, so not even the length shows.
-- Run after 0065. Safe to run again.
begin;

create table if not exists drillrig.mail_try (
    id   bigint generated always as identity primary key,
    kind text not null check (kind in ('ip', 'dev', 'num')),
    who  text not null,
    at   timestamptz not null default now()
);
create index if not exists mail_try_who_idx on drillrig.mail_try (kind, who, at);
create index if not exists mail_try_at_idx on drillrig.mail_try (at);
alter table drillrig.mail_try enable row level security;
revoke all on drillrig.mail_try from public, anon, authenticated;

/** selvakumaran@gmail.com → sel••••••an@gmail.com. A short name shows less. */
create or replace function drillrig.mask_mail(p_mail text)
returns text language sql immutable set search_path = '' as $$
    select case when p_mail is null or position('@' in p_mail) < 2 then null
        else left(n, least(3, greatest(1, length(n) / 4 + case when length(n) >= 7 then 1 else 0 end)))
             || '••••••' || case when length(n) >= 10 then right(n, 2) when length(n) >= 5 then right(n, 1) else '' end || substr(p_mail, length(n) + 1) end
    from (select split_part(p_mail, '@', 1) as n) x;
$$;

/** One more try of this kind? Counts it. */
create or replace function drillrig.mail_try_ok(p_kind text, p_who text, p_max integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_who text := encode(sha256(convert_to(p_kind || ':' || current_date || ':' || coalesce(p_who, ''), 'UTF8')), 'hex');
begin
    if (select count(*) from drillrig.mail_try t where t.kind = p_kind and t.who = v_who and t.at > now() - interval '1 hour') >= p_max then return false; end if;
    insert into drillrig.mail_try (kind, who) values (p_kind, v_who);
    return true;
end;
$$;

create or replace function public.drillrig_find_mail(p_phone text, p_device text default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
    v_me uuid := auth.uid(); v_phone text; v_local text; v_head jsonb; v_ip text; v_ok boolean; v_out jsonb;
begin
    begin v_phone := drillrig.clean_phone(p_phone); exception when others then v_phone := null; end;
    if v_phone is null then return jsonb_build_object('ok', false, 'error', 'Enter a valid mobile number.'); end if;
    begin v_head := nullif(current_setting('request.headers', true), '')::jsonb; exception when others then v_head := null; end;
    v_ip := coalesce(v_head->>'cf-connecting-ip', trim(split_part(coalesce(v_head->>'x-forwarded-for', ''), ',', 1)), '');
    delete from drillrig.mail_try t where t.at < now() - interval '1 day';
    -- A mobile network puts many phones on one address, so the address gets more tries than the phone.
    v_ok := drillrig.mail_try_ok('dev', v_ip || '|' || left(coalesce(p_device, ''), 64), 5) and (v_ip = '' or drillrig.mail_try_ok('ip', v_ip, 30)) and drillrig.mail_try_ok('num', v_phone, 10)
            and (select count(*) from drillrig.mail_try t where t.kind = 'dev' and t.at > now() - interval '1 hour') <= 600;
    if not v_ok then return jsonb_build_object('ok', false, 'many', true, 'error', 'Too many tries. Try again after one hour, or call us.'); end if;

    v_local := case when left(v_phone, 3) = '+91' then right(v_phone, 10) else substr(v_phone, 2) end;
    with who as (
        select p.user_id from drillrig.profile p where p.phone = v_phone
        union
        -- the number printed on the bills of the business: its owners
        select m.user_id from drillrig.record r join drillrig.member m on m.company_id = r.company_id and m.role = 'owner' and m.status = 'active'
        where r.kind = 'setting' and r.id = 'brand' and not r.deleted
          and regexp_replace(coalesce(r.data->>'phones', ''), '[^0-9,/]', '', 'g') like '%' || v_local || '%'
    ), acc as (
        select u.id, u.email, coalesce((select count(*) from drillrig.member m join drillrig.record b on b.company_id = m.company_id and b.kind = 'bill' and not b.deleted
            where m.user_id = u.id and m.status = 'active'), 0) as bills, u.last_sign_in_at
        from who join auth.users u on u.id = who.user_id
        where u.email is not null and u.id is distinct from v_me
    )
    -- An empty account made by mistake is not the one they look for: with bills only, if there is one with bills.
    select coalesce(jsonb_agg(jsonb_build_object('mail', drillrig.mask_mail(q.email), 'bills', q.bills > 0) order by q.bills desc, q.last_sign_in_at desc nulls last), '[]'::jsonb) into v_out
    from (select * from acc a where a.bills > 0 or (v_me is null and not exists (select 1 from acc z where z.bills > 0)) order by a.bills desc, a.last_sign_in_at desc nulls last limit 3) q;
    return jsonb_build_object('ok', true, 'mails', v_out);
end;
$$;

revoke all on function drillrig.mask_mail(text), drillrig.mail_try_ok(text, text, integer) from public, anon, authenticated;
revoke all on function public.drillrig_find_mail(text, text) from public;
grant execute on function public.drillrig_find_mail(text, text) to anon, authenticated;

commit;
