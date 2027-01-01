-- DrillRig 0097 (1 Jan 2027): a person deletes their own account inside the app. Safe to run again. Needs 0096.
-- Owner's choice A: signed out at once, everything is gone for good after 30 days, and until then a sign-in can take it back.
--  drillrig_account_state()   what would go (businesses where I am the only owner) and the last day, if I already asked
--  drillrig_account_delete()  ask for it; drillrig_account_keep() takes it back
--  drillrig.account_delete_tick()  every night: removes the accounts whose 30 days are over
-- The sign-in record (auth.users) is shared with the older phone app on this server: a person who uses that app keeps the
-- sign-in record, and only everything of DrillRig goes.
begin;

create table if not exists drillrig.account_close (
    user_id  uuid primary key references auth.users(id) on delete cascade,
    asked_at timestamptz not null default now(),
    due_at   timestamptz not null default now() + interval '30 days'
);
alter table drillrig.account_close enable row level security;
revoke all on drillrig.account_close from public, anon, authenticated;
create index if not exists account_close_due on drillrig.account_close (due_at);

/** The businesses that go with this person: they are an owner, and nobody else is. */
create or replace function drillrig.only_owner_of(p_user uuid)
returns setof uuid language sql stable security definer set search_path = '' as $$
    select m.company_id from drillrig.member m
    where m.user_id = p_user and m.role = 'owner' and m.status = 'active'
      and not exists (select 1 from drillrig.member o
                      where o.company_id = m.company_id and o.user_id <> p_user and o.role = 'owner' and o.status = 'active');
$$;

create or replace function public.drillrig_account_state()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
    if v_uid is null then raise exception 'not signed in'; end if;
    return jsonb_build_object(
        'due', (select a.due_at from drillrig.account_close a where a.user_id = v_uid),
        'businesses', coalesce((select jsonb_agg(jsonb_build_object('name', c.name,
                'bills', (select count(*) from drillrig.record r where r.company_id = c.id and r.kind = 'bill' and not r.deleted),
                'people', (select count(*) from drillrig.member m where m.company_id = c.id and m.user_id <> v_uid and m.status = 'active')) order by c.created_at)
            from drillrig.company c where c.id in (select drillrig.only_owner_of(v_uid))), '[]'::jsonb));
end;
$$;

create or replace function public.drillrig_account_delete()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
    if v_uid is null then raise exception 'not signed in'; end if;
    if exists (select 1 from drillrig.admin a where a.user_id = v_uid) then
        raise exception 'This account runs DrillRig and cannot be deleted here';
    end if;
    insert into drillrig.account_close (user_id) values (v_uid) on conflict (user_id) do nothing; -- asked twice: the first day counts
    delete from drillrig.push_sub p where p.user_id = v_uid; -- no more phone messages
    return public.drillrig_account_state();
end;
$$;

create or replace function public.drillrig_account_keep()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
    if auth.uid() is null then raise exception 'not signed in'; end if;
    delete from drillrig.account_close a where a.user_id = auth.uid();
    return public.drillrig_account_state();
end;
$$;

/** One account, for good. Bills this person made in somebody else's business stay there, without their name. */
create or replace function drillrig.account_erase(p_user uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
    v_ids uuid[];
    v_old boolean := false;
    v_hit boolean;
    f record;
begin
    if not exists (select 1 from drillrig.account_close a where a.user_id = p_user and a.due_at <= now()) then
        raise exception 'this account is not due';
    end if;
    if exists (select 1 from drillrig.admin a where a.user_id = p_user) then raise exception 'an admin account stays'; end if;

    v_ids := array(select drillrig.only_owner_of(p_user));
    delete from drillrig.activity a where a.company_id = any (v_ids);
    delete from drillrig.record r where r.company_id = any (v_ids);
    delete from drillrig.company c where c.id = any (v_ids); -- members, rigs, invites, payments, pictures cascade

    -- a business this person once made that another owner runs now
    update drillrig.company c set created_by = o.user_id
      from (select distinct on (m.company_id) m.company_id, m.user_id from drillrig.member m
            where m.status = 'active' and m.user_id <> p_user
            order by m.company_id, (m.role = 'owner') desc, m.created_at) o
     where c.created_by = p_user and o.company_id = c.id;

    delete from drillrig.push_sub p where p.user_id = p_user;
    delete from drillrig.staff_app s where s.user_id = p_user;
    delete from drillrig.id_person i where i.user_id = p_user;
    delete from drillrig.answer_key k where k.user_id = p_user;

    -- every DrillRig table that points to the sign-in record: own rows go, a name on somebody else's row is taken off
    for f in
        select c.conrelid::regclass::text as tbl, a.attname as col, a.attnotnull as needed, c.confdeltype::text as how
        from pg_catalog.pg_constraint c
        join pg_catalog.pg_class t on t.oid = c.conrelid and t.relnamespace = 'drillrig'::regnamespace
        join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
        where c.contype = 'f' and c.confrelid = 'auth.users'::regclass and c.conrelid <> 'drillrig.account_close'::regclass
    loop
        if f.how = 'c' then execute format('delete from %s where %I = $1', f.tbl, f.col) using p_user;
        elsif not f.needed then execute format('update %s set %I = null where %I = $1', f.tbl, f.col, f.col) using p_user;
        end if;
    end loop;

    -- the older phone app on the same server
    for f in select * from (values ('public.user_account'), ('public.platform_user')) as v(tbl) loop
        if to_regclass(f.tbl) is not null then
            execute format('select exists (select 1 from %s where auth_user_id = $1)', f.tbl) into v_hit using p_user;
            v_old := v_old or v_hit;
        end if;
    end loop;
    v_old := v_old or exists (select 1 from drillrig.company c where c.created_by = p_user);

    delete from drillrig.account_close a where a.user_id = p_user;
    if not v_old then delete from auth.users u where u.id = p_user; end if;

    insert into drillrig.admin_log (admin_id, action, company_id, target, details)
    values (null, 'account_deleted', null, null, jsonb_build_object('businesses', cardinality(v_ids), 'sign_in_kept', v_old));
    return jsonb_build_object('businesses', cardinality(v_ids), 'sign_in_kept', v_old);
end;
$$;

create or replace function drillrig.account_delete_tick()
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare v_user uuid; v_done integer := 0;
begin
    for v_user in select a.user_id from drillrig.account_close a where a.due_at <= now() order by a.due_at limit 50 loop
        begin
            perform drillrig.account_erase(v_user);
            v_done := v_done + 1;
        exception when others then -- one that fails must not stop the others; nothing of it is half deleted
            insert into drillrig.admin_log (admin_id, action, company_id, target, details)
            values (null, 'account_delete_failed', null, null, jsonb_build_object('why', left(sqlerrm, 200)));
            update drillrig.account_close a set due_at = now() + interval '1 day' where a.user_id = v_user;
        end;
    end loop;
    return v_done;
end;
$$;

revoke all on function drillrig.only_owner_of(uuid), drillrig.account_erase(uuid), drillrig.account_delete_tick(),
    public.drillrig_account_state(), public.drillrig_account_delete(), public.drillrig_account_keep() from public, anon, authenticated;
grant execute on function public.drillrig_account_state(), public.drillrig_account_delete(), public.drillrig_account_keep() to authenticated;

-- every night 01:40 in India
do $$
begin
    if exists (select 1 from pg_catalog.pg_extension where extname = 'pg_cron') then
        perform cron.schedule('drillrig-account-delete', '10 20 * * *', $c$ select drillrig.account_delete_tick() $c$);
    end if;
end $$;

commit;
