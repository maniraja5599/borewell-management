-- 0086 (29 Dec 2026): "New: Your Borewell Company" on the super admin's phone. The business is made at sign-in, about 40 seconds before
-- the owner has typed its name, so the message always had the app's own name. Now it goes when the name is typed. Somebody who does not
-- type one comes as "New: name not typed yet" with the next full hour (15 minutes or more later). Safe to run again. Needs 0062, 0069.
begin;

/** The name the app itself gives, before the owner has typed one. */
create or replace function drillrig.no_name_yet(p_name text)
returns boolean language sql immutable set search_path = '' as $$
    select lower(btrim(coalesce(p_name, ''))) in ('', 'your borewell company', 'my borewell company', 'my borewells');
$$;

/** Tells the super admin about a new business: at once with its name, or later without one. Only the first business of a person who is alone in it. */
create or replace function drillrig.admin_tell_person(p_company uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_name text; v_user uuid; v_n bigint;
begin
    select c.name into v_name from drillrig.company c where c.id = p_company;
    select m.user_id into v_user from drillrig.member m where m.company_id = p_company and m.role = 'owner' and m.status = 'active' limit 1;
    if v_user is null or drillrig.is_admin_company(p_company)
       or exists (select 1 from drillrig.member m where m.user_id = v_user and m.company_id <> p_company)
       or exists (select 1 from drillrig.member m where m.company_id = p_company and m.user_id <> v_user) then return; end if;
    v_n := greatest(1, (select count(*) from drillrig.new_people(drillrig.india_day(), drillrig.india_day())));
    delete from drillrig.alert_queue q where q.kind = 'adm_user' and q.sent_at is null and q.data->>'id' = p_company::text and q.data ? 'noname';
    if drillrig.no_name_yet(v_name) then
        insert into drillrig.alert_queue (company_id, kind, only_to, data, not_before)
        select distinct s.company_id, 'adm_user', s.user_id,
               jsonb_build_object('id', p_company, 'business', 'name not typed yet', 'n', v_n, 'noname', true, 'held', true),
               drillrig.admin_when(now() + interval '15 minutes', false, a.quiet)
        from drillrig.admin_phones() s join drillrig.admin_alert a on a.id = 1 and a.person;
    else
        perform drillrig.admin_tell('person', 'adm_user', jsonb_build_object('id', p_company, 'business', left(v_name, 60), 'n', v_n),
            (select count(distinct q.data->>'id') from drillrig.alert_queue q where q.kind = 'adm_user' and not q.data ? 'noname' and q.made_at > now() - interval '1 hour') >= 3);
    end if;
end;
$$;

create or replace function drillrig.admin_alert_person()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
    begin
        if new.role = 'owner' and new.status = 'active' then perform drillrig.admin_tell_person(new.company_id); end if;
    exception when others then raise warning 'drillrig admin alert: %', sqlerrm; end;
    return null;
end;
$$;

/** The name is typed (only the first time, and only a business made in the last day). A message that cannot be made never stops the name. */
create or replace function drillrig.admin_alert_named()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
    begin
        if drillrig.no_name_yet(old.name) and not drillrig.no_name_yet(new.name) and new.created_at > now() - interval '1 day' then
            perform drillrig.admin_tell_person(new.id);
        end if;
    exception when others then raise warning 'drillrig admin alert: %', sqlerrm; end;
    return null;
end;
$$;
drop trigger if exists company_admin_alert on drillrig.company;
create trigger company_admin_alert after update of name on drillrig.company for each row when (old.name is distinct from new.name) execute function drillrig.admin_alert_named();

revoke all on function drillrig.no_name_yet(text), drillrig.admin_tell_person(uuid), drillrig.admin_alert_person(), drillrig.admin_alert_named() from public, anon, authenticated;

commit;
