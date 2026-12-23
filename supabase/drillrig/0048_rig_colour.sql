-- 0048 Lorry colour of a rig (owner, 23 Dec 2026): six colours, so many rigs are easy to tell apart.
-- Everyone in the business sees it. It is only a picture: bills, plans and records do not change.
-- Rigs of today and new rigs get a colour in turn (1st green, 2nd blue …); the owner can change it.
-- Safe to run again.
begin;

alter table drillrig.rig add column if not exists color text;
do $$ begin
    if not exists (select 1 from pg_constraint where conname = 'rig_color_check' and conrelid = 'drillrig.rig'::regclass) then
        alter table drillrig.rig add constraint rig_color_check check (color in ('green', 'blue', 'red', 'orange', 'violet', 'teal'));
    end if;
end $$;

create or replace function drillrig.rig_color_at(p_n bigint)
returns text language sql immutable set search_path = '' as $$
    select (array['green', 'blue', 'red', 'orange', 'violet', 'teal'])[1 + (p_n % 6)::int];
$$;
revoke all on function drillrig.rig_color_at(bigint) from public, anon, authenticated;

update drillrig.rig g set color = drillrig.rig_color_at(x.n)
from (select id, row_number() over (partition by company_id order by created_at, id) - 1 as n from drillrig.rig) x
where x.id = g.id and g.color is null;

create or replace function drillrig.rig_give_color()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
    if new.color is null then
        new.color := drillrig.rig_color_at((select count(*) from drillrig.rig r where r.company_id = new.company_id));
    end if;
    return new;
end;
$$;
revoke all on function drillrig.rig_give_color() from public, anon, authenticated;
drop trigger if exists rig_give_color on drillrig.rig;
create trigger rig_give_color before insert on drillrig.rig for each row execute function drillrig.rig_give_color();

create or replace function drillrig.rig_json(r drillrig.rig)
returns jsonb language sql stable set search_path = '' as $$
    select jsonb_build_object(
        'id', r.id, 'name', r.name, 'bill_prefix', r.bill_prefix, 'color', r.color,
        'trial_ends_at', r.trial_ends_at, 'paid_until', r.paid_until,
        'archived', r.archived_at is not null,
        'active', r.archived_at is null and now() < greatest(r.trial_ends_at, coalesce(r.paid_until, '-infinity'::timestamptz))
    );
$$;

create or replace function public.drillrig_rig_color(p_company uuid, p_rig uuid, p_color text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_rig drillrig.rig;
begin
    perform drillrig.require_owner(p_company);
    if p_color is null or p_color not in ('green', 'blue', 'red', 'orange', 'violet', 'teal') then
        raise exception 'choose one of the six colours' using errcode = '22023';
    end if;
    update drillrig.rig set color = p_color where id = p_rig and company_id = p_company returning * into v_rig;
    if not found then raise exception 'rig not found' using errcode = '02000'; end if;
    return drillrig.rig_json(v_rig);
end;
$$;
revoke all on function public.drillrig_rig_color(uuid, uuid, text) from public, anon;
grant execute on function public.drillrig_rig_color(uuid, uuid, text) to authenticated;

commit;
