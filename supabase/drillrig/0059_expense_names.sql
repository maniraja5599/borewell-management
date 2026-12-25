-- 0059 (25 Dec 2026): pictures for expense names that people typed themselves (owner: "the app must keep learning").
-- Safe to run again. Needs 0007. The app works before and after it.
--  drillrig.expense_pic                a name ("sand bags") and the picture the super admin chose for it. No business in it.
--  drillrig.expense_top                the known names most businesses used in the last 60 days, counted again once a day.
--  drillrig_expense_pics()             the app asks once a day: { pics: { "sand bags": "x-cement" }, top: ["food", "tea"] }.
--                                      Everyone signed in. `top`: only names that 3 or more businesses use, nothing else.
--  drillrig_admin_expense_names()      super admin: every name in the expenses, how many businesses use it, the picture
--                                      most of them chose. Never an amount, a note, a business or a person.
--  drillrig_admin_set_expense_pic()    super admin: choose a picture, or '' = take it away.
begin;

create table if not exists drillrig.expense_pic (
    name     text primary key check (length(name) between 1 and 60),
    pic      text not null check (pic ~ '^[a-z0-9-]{1,30}$'),
    made_at  timestamptz not null default now()
);
alter table drillrig.expense_pic enable row level security; -- no policies: only through the functions below
revoke all on drillrig.expense_pic from public, anon, authenticated;

create table if not exists drillrig.expense_top (
    one      boolean primary key default true check (one),
    keys     jsonb not null default '[]'::jsonb,
    made_at  timestamptz not null default '2000-01-01'
);
insert into drillrig.expense_top (one) values (true) on conflict do nothing;
alter table drillrig.expense_top enable row level security;
revoke all on drillrig.expense_top from public, anon, authenticated;

drop function if exists public.drillrig_expense_pics();
create function public.drillrig_expense_pics()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
    if auth.uid() is null then raise exception 'Sign in first.'; end if;
    -- The first one of the day counts; the others do not wait for it.
    perform 1 from drillrig.expense_top t where t.made_at < now() - interval '1 day' for update skip locked;
    if found then
        update drillrig.expense_top t set made_at = now(), keys = coalesce((
            select jsonb_agg(x.k order by x.n desc, x.k)
            from (
                select r.data->>'category' as k, count(distinct r.company_id) as n
                from drillrig.record r
                where r.kind = 'cash' and not r.deleted and r.data->>'type' = 'expense'
                  and r.data->>'category' ~ '^[a-z0-9_]{1,40}$' and left(r.data->>'date', 10) >= to_char(now() - interval '60 days', 'YYYY-MM-DD')
                group by 1 having count(distinct r.company_id) >= 3
                order by 2 desc, 1 limit 15
            ) x), '[]'::jsonb)
        where t.one; -- Supabase refuses an UPDATE without WHERE when the app calls it
    end if;
    return jsonb_build_object(
        'pics', coalesce((select jsonb_object_agg(p.name, p.pic) from drillrig.expense_pic p), '{}'::jsonb),
        'top', coalesce((select t.keys from drillrig.expense_top t), '[]'::jsonb));
end;
$$;

create or replace function public.drillrig_admin_expense_names()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
    perform drillrig.require_admin();
    return jsonb_build_object(
        'pics', coalesce((select jsonb_object_agg(p.name, p.pic) from drillrig.expense_pic p), '{}'::jsonb),
        'names', coalesce((
            select jsonb_agg(jsonb_build_object('name', x.name, 'n', x.n, 'ic', x.ic, 'last', x.last) order by x.n desc, x.name)
            from (
                select min(e.label) as name, count(distinct e.company_id) as n, mode() within group (order by e.ic) as ic, max(e.day) as last
                from (
                    select r.company_id, left(btrim(regexp_replace(r.data->>'categoryLabel', '\s+', ' ', 'g')), 40) as label,
                           nullif(r.data->>'ic', '') as ic, left(r.data->>'date', 10) as day
                    from drillrig.record r
                    where r.kind = 'cash' and not r.deleted and r.data->>'type' = 'expense' and coalesce(btrim(r.data->>'categoryLabel'), '') <> ''
                ) e
                group by lower(e.label)
                order by 2 desc, 1
                limit 600
            ) x), '[]'::jsonb));
end;
$$;

create or replace function public.drillrig_admin_set_expense_pic(p_name text, p_pic text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_name text := btrim(coalesce(p_name, '')); v_pic text := btrim(coalesce(p_pic, ''));
begin
    perform drillrig.require_admin();
    if length(v_name) not between 1 and 60 then raise exception 'Which name?'; end if;
    if v_pic = '' then
        delete from drillrig.expense_pic p where p.name = v_name;
    else
        if v_pic !~ '^[a-z0-9-]{1,30}$' then raise exception 'Choose a picture.'; end if;
        insert into drillrig.expense_pic (name, pic) values (v_name, v_pic)
        on conflict (name) do update set pic = excluded.pic, made_at = now();
    end if;
    perform drillrig.admin_note('expense_pic', null, v_name, jsonb_build_object('pic', v_pic));
end;
$$;

revoke all on function public.drillrig_expense_pics() from public, anon;
revoke all on function public.drillrig_admin_expense_names() from public, anon;
revoke all on function public.drillrig_admin_set_expense_pic(text, text) from public, anon;
grant execute on function public.drillrig_expense_pics() to authenticated;
grant execute on function public.drillrig_admin_expense_names() to authenticated;
grant execute on function public.drillrig_admin_set_expense_pic(text, text) to authenticated;

commit;
