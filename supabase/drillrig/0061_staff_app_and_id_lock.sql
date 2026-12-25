-- 0061 (owner, 25 Dec 2026): staff see their own days and salary, and the Aadhaar number is kept locked.
--
-- 1. "My work": a labourer or driver opens a link, no Gmail. drillrig.staff_app = what the owner lets them see,
--    drillrig.staff_phone = the phones (their own, and up to 2 of their family). A link works once, for 7 days, on one
--    phone; only hashes of the link and of the phone's key are kept. They get their own days and money, nothing else.
--    Inactive or deleted staff: the page closes by itself.
--    A manager or office staff who signs in to DrillRig already needs no link: the owner says which staff person they
--    are (staff_app.user_id), and they find "My work" in their Menu.
--    If the owner allows it (staff_app.self_mark), they say "I came today" themselves, today and yesterday only. It waits
--    in drillrig.staff_mark until whoever marks attendance says yes; only then the attendance record is written.
-- 2. drillrig.staff_note: details they typed (saved only after the owner's OK) and "something is wrong".
-- 3. drillrig.id_vault: the full Aadhaar number, encrypted with a key that lives in Supabase Vault (not in this schema,
--    so not in the nightly backup file either). Every phone has only the last 4 digits. Only the owner, or one person
--    they allow, opens it; every opening is noted in drillrig.id_open_log.
--    A trigger on drillrig.record takes a full number out of a staff record from any app version before it is saved.
--
-- The staff functions are for people who are not signed in: they prove who they are with the key of their phone.
-- Needs pgcrypto (schema extensions) and Vault, both there on Supabase. No bill changes. Run after 0060. Safe to run again.
begin;

create table if not exists drillrig.staff_app (
    company_id  uuid not null references drillrig.company(id) on delete cascade,
    worker_id   text not null check (length(worker_id) between 1 and 120),
    show_days   boolean not null default true,
    show_money  boolean not null default true,
    self_mark   boolean not null default false, -- may say "I came today"
    user_id     uuid,                   -- signs in to DrillRig already: this person
    made_at     timestamptz not null default now(),
    primary key (company_id, worker_id)
);
create unique index if not exists staff_app_user on drillrig.staff_app (company_id, user_id) where user_id is not null;

create table if not exists drillrig.staff_phone (
    id          uuid primary key default gen_random_uuid(),
    company_id  uuid not null,
    worker_id   text not null,
    who         text not null check (who in ('own', 'family')),
    code_hash   bytea unique,           -- the link, until it is opened
    code_until  timestamptz,
    key_hash    bytea unique,           -- the phone, from then on
    made_at     timestamptz not null default now(),
    opened_at   timestamptz,
    seen_at     timestamptz,
    foreign key (company_id, worker_id) references drillrig.staff_app (company_id, worker_id) on delete cascade
);
create index if not exists staff_phone_worker on drillrig.staff_phone (company_id, worker_id);

create table if not exists drillrig.staff_note (
    id          uuid primary key default gen_random_uuid(),
    company_id  uuid not null references drillrig.company(id) on delete cascade,
    worker_id   text not null check (length(worker_id) between 1 and 120),
    kind        text not null check (kind in ('details', 'wrong')),
    data        jsonb not null default '{}'::jsonb check (pg_column_size(data) < 4000),
    id_code     bytea,
    id_last4    text,
    status      text not null default 'new' check (status in ('new', 'yes', 'again', 'old')),
    made_at     timestamptz not null default now(),
    done_at     timestamptz
);
create index if not exists staff_note_company on drillrig.staff_note (company_id, status, made_at desc);

-- "I came today", said by the staff person. No wage from it: the attendance record is written when somebody says yes.
create table if not exists drillrig.staff_mark (
    company_id  uuid not null,
    worker_id   text not null,
    day         date not null,
    status      text not null check (status in ('present', 'half', 'absent')),
    state       text not null default 'new' check (state in ('new', 'yes', 'no')),
    made_at     timestamptz not null default now(),
    done_at     timestamptz,
    done_by     uuid,
    primary key (company_id, worker_id, day),
    foreign key (company_id, worker_id) references drillrig.staff_app (company_id, worker_id) on delete cascade
);
create index if not exists staff_mark_new on drillrig.staff_mark (company_id, day) where state = 'new';

create table if not exists drillrig.id_vault (
    company_id  uuid not null references drillrig.company(id) on delete cascade,
    worker_id   text not null check (length(worker_id) between 1 and 120),
    code        bytea not null,
    last4       text not null check (last4 ~ '^\d{4}$'),
    set_by      uuid,
    set_at      timestamptz not null default now(),
    primary key (company_id, worker_id)
);

create table if not exists drillrig.id_open_log (
    id          bigint generated always as identity primary key,
    company_id  uuid not null references drillrig.company(id) on delete cascade,
    worker_id   text not null,
    user_id     uuid not null,
    at          timestamptz not null default now()
);
create index if not exists id_open_log_worker on drillrig.id_open_log (company_id, worker_id, at desc);
create index if not exists id_open_log_user on drillrig.id_open_log (user_id, at desc);

-- The one person besides the owners who may open a number.
create table if not exists drillrig.id_person (
    company_id  uuid primary key references drillrig.company(id) on delete cascade,
    user_id     uuid not null
);

alter table drillrig.staff_app enable row level security;
alter table drillrig.staff_phone enable row level security;
alter table drillrig.staff_note enable row level security;
alter table drillrig.staff_mark enable row level security;
alter table drillrig.id_vault enable row level security;
alter table drillrig.id_open_log enable row level security;
alter table drillrig.id_person enable row level security;
revoke all on drillrig.staff_app, drillrig.staff_phone, drillrig.staff_note, drillrig.staff_mark, drillrig.id_vault, drillrig.id_open_log, drillrig.id_person from public, anon, authenticated;

-- The key: made once, kept in Vault. Never written here, never shown.
do $$
begin
    if to_regnamespace('vault') is null then
        raise notice 'No Vault here: Aadhaar numbers cannot be kept on this server.';
    elsif not exists (select 1 from vault.secrets s where s.name = 'drillrig_id_key') then
        perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'drillrig_id_key', 'DrillRig: opens the Aadhaar numbers in drillrig.id_vault. Do not delete or change.');
    end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Lock and open a number
-- ---------------------------------------------------------------------------
create or replace function drillrig.id_key()
returns text language plpgsql stable security definer set search_path = '' as $$
declare v text;
begin
    select s.decrypted_secret into v from vault.decrypted_secrets s where s.name = 'drillrig_id_key' limit 1;
    if coalesce(length(v), 0) < 32 then raise exception 'the lock for ID numbers is not set up'; end if;
    return v;
end;
$$;

create or replace function drillrig.id_digits(p text)
returns text language sql immutable set search_path = '' as $$
    select case when length(regexp_replace(coalesce(p, ''), '\D', '', 'g')) = 12 then regexp_replace(p, '\D', '', 'g') end;
$$;

create or replace function drillrig.id_lock(p_digits text)
returns bytea language plpgsql volatile security definer set search_path = '' as $$
begin
    return extensions.pgp_sym_encrypt(p_digits, drillrig.id_key(), 'cipher-algo=aes256');
end;
$$;
create or replace function drillrig.id_unlock(p_code bytea)
returns text language plpgsql stable security definer set search_path = '' as $$
begin
    return extensions.pgp_sym_decrypt(p_code, drillrig.id_key());
end;
$$;

create or replace function drillrig.id_keep(p_company uuid, p_worker text, p_code bytea, p_last4 text, p_by uuid)
returns void language sql volatile security definer set search_path = '' as $$
    insert into drillrig.id_vault as v (company_id, worker_id, code, last4, set_by) values (p_company, p_worker, p_code, p_last4, p_by)
    on conflict (company_id, worker_id) do update set code = excluded.code, last4 = excluded.last4, set_by = excluded.set_by, set_at = now();
$$;

-- A staff record never keeps the full number, whichever app version sends it. It gets the last 4 digits instead.
create or replace function drillrig.record_id_lock()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
    v_no text := drillrig.id_digits(new.data->>'aadhaar');
    v_last text;
begin
    if new.deleted then return new; end if;
    if v_no is not null then
        begin
            perform drillrig.id_keep(new.company_id, new.id, drillrig.id_lock(v_no), right(v_no, 4), new.updated_by);
            new.data := (new.data - 'aadhaar') || jsonb_build_object('aadhaarLast4', right(v_no, 4));
        exception when others then
            raise warning 'drillrig id lock: %', sqlerrm; -- the staff record is saved anyway, and nothing is lost
        end;
    elsif new.data ? 'aadhaarLast4' then
        select v.last4 into v_last from drillrig.id_vault v where v.company_id = new.company_id and v.worker_id = new.id;
        if v_last is not null and v_last is distinct from new.data->>'aadhaarLast4' then
            new.data := new.data || jsonb_build_object('aadhaarLast4', v_last);
        end if;
    end if;
    return new;
end;
$$;
drop trigger if exists record_id_lock on drillrig.record;
create trigger record_id_lock before insert or update on drillrig.record
    for each row when (new.kind = 'worker') execute function drillrig.record_id_lock();

-- Numbers saved before today go into the vault now; every phone downloads the short version.
update drillrig.record r set data = r.data, rev = nextval('drillrig.rev_seq'), updated_at = now()
where r.kind = 'worker' and not r.deleted and drillrig.id_digits(r.data->>'aadhaar') is not null and to_regnamespace('vault') is not null;

create or replace function drillrig.can_edit_worker(p_company uuid, p_worker text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
    v_role text := drillrig.my_role(p_company);
    v_rec drillrig.record;
begin
    if v_role = 'owner' then return true; end if;
    if v_role = 'office' then return drillrig.perm(p_company, 'workers'); end if;
    if v_role is distinct from 'manager' then return false; end if;
    select * into v_rec from drillrig.record r where r.company_id = p_company and r.kind = 'worker' and r.id = p_worker;
    -- Not in the cloud yet: somebody this manager is adding now. A number that is there already is not theirs to change.
    if not found then return not exists (select 1 from drillrig.id_vault v where v.company_id = p_company and v.worker_id = p_worker); end if;
    return not v_rec.deleted and v_rec.rig_id is not null and drillrig.can_rig(p_company, v_rec.rig_id);
end;
$$;

create or replace function drillrig.can_open_id(p_company uuid)
returns boolean language sql stable security definer set search_path = '' as $$
    select coalesce(drillrig.my_role(p_company) = 'owner' or (drillrig.my_role(p_company) in ('manager', 'office')
        and exists (select 1 from drillrig.id_person p where p.company_id = p_company and p.user_id = auth.uid())), false);
$$;

/** Keep a number (empty = take it away). Whoever may change the person may write it; writing does not let them read it. */
create or replace function public.drillrig_id_save(p_company uuid, p_worker text, p_number text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_no text := drillrig.id_digits(p_number);
begin
    if p_worker is null or length(p_worker) not between 1 and 120 then raise exception 'invalid person' using errcode = '22023'; end if;
    if not drillrig.can_edit_worker(p_company, p_worker) then raise exception 'not allowed' using errcode = '42501'; end if;
    if v_no is null then
        if coalesce(trim(p_number), '') <> '' then return jsonb_build_object('ok', false, 'error', 'Aadhaar number has 12 digits.'); end if;
        delete from drillrig.id_vault v where v.company_id = p_company and v.worker_id = p_worker;
        return jsonb_build_object('ok', true, 'last4', null);
    end if;
    perform drillrig.id_keep(p_company, p_worker, drillrig.id_lock(v_no), right(v_no, 4), auth.uid());
    return jsonb_build_object('ok', true, 'last4', right(v_no, 4));
end;
$$;

create or replace function drillrig.id_note_open(p_company uuid, p_worker text)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
    if (select count(*) from drillrig.id_open_log l where l.user_id = auth.uid() and l.at > now() - interval '1 hour') >= 40 then
        raise exception 'too many opened' using errcode = 'P0429';
    end if;
    insert into drillrig.id_open_log (company_id, worker_id, user_id) values (p_company, p_worker, auth.uid());
end;
$$;

/** The full number: the owner, or the one person they allow. Each time is noted. */
create or replace function public.drillrig_id_open(p_company uuid, p_worker text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_code bytea;
begin
    if not drillrig.can_open_id(p_company) then raise exception 'not allowed' using errcode = '42501'; end if;
    select v.code into v_code from drillrig.id_vault v where v.company_id = p_company and v.worker_id = p_worker;
    if v_code is null then return jsonb_build_object('ok', false, 'error', 'No Aadhaar number is kept for this person.'); end if;
    perform drillrig.id_note_open(p_company, p_worker);
    return jsonb_build_object('ok', true, 'number', drillrig.id_unlock(v_code));
exception when sqlstate 'P0429' then
    return jsonb_build_object('ok', false, 'error', 'Many numbers were opened in the last hour. Try again later.');
end;
$$;

/** Who may open it, and who did. */
create or replace function public.drillrig_id_info(p_company uuid, p_worker text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_owner boolean := coalesce(drillrig.my_role(p_company) = 'owner', false);
begin
    if not drillrig.can_open_id(p_company) then return jsonb_build_object('ok', true, 'can', false); end if;
    return jsonb_build_object('ok', true, 'can', true, 'owner', v_owner,
        'last4', (select v.last4 from drillrig.id_vault v where v.company_id = p_company and v.worker_id = p_worker),
        'person', case when v_owner then (select jsonb_build_object('id', p.user_id, 'name', drillrig.member_name(p_company, p.user_id)) from drillrig.id_person p where p.company_id = p_company) end,
        'people', case when v_owner then coalesce((select jsonb_agg(jsonb_build_object('id', m.user_id, 'name', drillrig.member_name(p_company, m.user_id), 'role', m.role) order by m.created_at)
                    from drillrig.member m where m.company_id = p_company and m.status = 'active' and m.role in ('manager', 'office')), '[]'::jsonb) end,
        'log', case when v_owner then coalesce((select jsonb_agg(x.j) from (select jsonb_build_object('by', drillrig.member_name(p_company, l.user_id), 'mine', l.user_id = auth.uid(), 'at', l.at) j
                    from drillrig.id_open_log l where l.company_id = p_company and l.worker_id = p_worker order by l.at desc limit 10) x), '[]'::jsonb) end);
end;
$$;

/** The owner allows one person (null = nobody). */
create or replace function public.drillrig_id_allow(p_company uuid, p_user uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
    if drillrig.my_role(p_company) is distinct from 'owner' then raise exception 'not allowed' using errcode = '42501'; end if;
    delete from drillrig.id_person p where p.company_id = p_company;
    if p_user is not null then
        if not exists (select 1 from drillrig.member m where m.company_id = p_company and m.user_id = p_user and m.status = 'active' and m.role in ('manager', 'office')) then
            raise exception 'not a staff member' using errcode = '22023';
        end if;
        insert into drillrig.id_person (company_id, user_id) values (p_company, p_user);
    end if;
    return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- The owner gives the app
-- ---------------------------------------------------------------------------

/** 20 letters and digits, easy to read (no 0/O, 1/I): 100 bits of chance. */
create or replace function drillrig.staff_code()
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
    v_abc constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    v_raw bytea := extensions.gen_random_bytes(20);
    v_out text := '';
begin
    for i in 0..19 loop v_out := v_out || substr(v_abc, 1 + (get_byte(v_raw, i) & 31), 1); end loop;
    return v_out;
end;
$$;

create or replace function drillrig.staff_hash(p text)
returns bytea language sql immutable set search_path = '' as $$ select sha256(convert_to(coalesce(p, ''), 'UTF8')); $$;

create or replace function drillrig.staff_works(p_company uuid, p_worker text)
returns boolean language sql stable security definer set search_path = '' as $$
    select exists (select 1 from drillrig.record r where r.company_id = p_company and r.kind = 'worker' and r.id = p_worker
        and not r.deleted and coalesce(r.data->>'status', 'active') <> 'left');
$$;

/** A new link. The link before it stops working; the phone that is open now stays open until the new one is opened. */
create or replace function public.drillrig_staff_link(p_company uuid, p_worker text, p_days boolean default true, p_money boolean default true, p_mark boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_code text;
begin
    if drillrig.my_role(p_company) is distinct from 'owner' then raise exception 'not allowed' using errcode = '42501'; end if;
    if not drillrig.staff_works(p_company, p_worker) then
        return jsonb_build_object('ok', false, 'error', 'This person is not in the cloud yet. Wait for it to sync, then try again.');
    end if;
    insert into drillrig.staff_app as a (company_id, worker_id, show_days, show_money, self_mark) values (p_company, p_worker, coalesce(p_days, true), coalesce(p_money, true), coalesce(p_mark, false))
    on conflict (company_id, worker_id) do update set show_days = excluded.show_days, show_money = excluded.show_money, self_mark = excluded.self_mark;
    delete from drillrig.staff_phone s where s.company_id = p_company and s.worker_id = p_worker and s.who = 'own' and s.key_hash is null;
    v_code := drillrig.staff_code();
    insert into drillrig.staff_phone (company_id, worker_id, who, code_hash, code_until) values (p_company, p_worker, 'own', drillrig.staff_hash(v_code), now() + interval '7 days');
    return jsonb_build_object('ok', true, 'code', v_code);
end;
$$;

/** What they see. p_open false = take the app back, from every phone. */
create or replace function public.drillrig_staff_set(p_company uuid, p_worker text, p_days boolean, p_money boolean, p_open boolean default true, p_mark boolean default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
    if drillrig.my_role(p_company) is distinct from 'owner' then raise exception 'not allowed' using errcode = '42501'; end if;
    if p_open is false then
        delete from drillrig.staff_app a where a.company_id = p_company and a.worker_id = p_worker;
    else
        update drillrig.staff_app a set show_days = coalesce(p_days, a.show_days), show_money = coalesce(p_money, a.show_money), self_mark = coalesce(p_mark, a.self_mark)
        where a.company_id = p_company and a.worker_id = p_worker;
    end if;
    return jsonb_build_object('ok', true);
end;
$$;

/** This staff person signs in to DrillRig already (a manager, office staff): they see it in their Menu. null = not any more. */
create or replace function public.drillrig_staff_user(p_company uuid, p_worker text, p_user uuid, p_days boolean default true, p_money boolean default true, p_mark boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
    if drillrig.my_role(p_company) is distinct from 'owner' then raise exception 'not allowed' using errcode = '42501'; end if;
    if p_user is null then
        update drillrig.staff_app a set user_id = null where a.company_id = p_company and a.worker_id = p_worker;
        return jsonb_build_object('ok', true);
    end if;
    if not drillrig.staff_works(p_company, p_worker) then
        return jsonb_build_object('ok', false, 'error', 'This person is not in the cloud yet. Wait for it to sync, then try again.');
    end if;
    if not exists (select 1 from drillrig.member m where m.company_id = p_company and m.user_id = p_user and m.status = 'active') then
        raise exception 'not a member' using errcode = '22023';
    end if;
    update drillrig.staff_app a set user_id = null where a.company_id = p_company and a.user_id = p_user and a.worker_id <> p_worker; -- one person, one page
    insert into drillrig.staff_app as a (company_id, worker_id, show_days, show_money, self_mark, user_id) values (p_company, p_worker, coalesce(p_days, true), coalesce(p_money, true), coalesce(p_mark, false), p_user)
    on conflict (company_id, worker_id) do update set show_days = excluded.show_days, show_money = excluded.show_money, self_mark = excluded.self_mark, user_id = excluded.user_id;
    return jsonb_build_object('ok', true);
end;
$$;

/** The owner turns off the family phones. */
create or replace function public.drillrig_staff_phone_off(p_company uuid, p_worker text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
    if drillrig.my_role(p_company) is distinct from 'owner' then raise exception 'not allowed' using errcode = '42501'; end if;
    delete from drillrig.staff_phone s where s.company_id = p_company and s.worker_id = p_worker and s.who = 'family';
    return jsonb_build_object('ok', true);
end;
$$;

/** For the owner: who has the app, and what waits for an answer. */
create or replace function public.drillrig_staff_apps(p_company uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
    if drillrig.my_role(p_company) is distinct from 'owner' then raise exception 'not allowed' using errcode = '42501'; end if;
    -- Deleted staff: 31 days after (the Recycle bin keeps 30) the number and what they sent go too.
    delete from drillrig.id_vault v using drillrig.record r where v.company_id = p_company and r.company_id = p_company and r.kind = 'worker' and r.id = v.worker_id and r.deleted and r.updated_at < now() - interval '31 days';
    -- A number typed for somebody who was never saved.
    delete from drillrig.id_vault v where v.company_id = p_company and v.set_at < now() - interval '31 days' and not exists (select 1 from drillrig.record r where r.company_id = p_company and r.kind = 'worker' and r.id = v.worker_id);
    delete from drillrig.staff_note n using drillrig.record r where n.company_id = p_company and r.company_id = p_company and r.kind = 'worker' and r.id = n.worker_id and r.deleted and r.updated_at < now() - interval '31 days';
    return jsonb_build_object('ok', true,
        'apps', coalesce((select jsonb_agg(jsonb_build_object('worker', a.worker_id, 'days', a.show_days, 'money', a.show_money, 'mark', a.self_mark,
                'sent', p.sent, 'opened', p.opened, 'seen', p.seen, 'family', p.family, 'user', a.user_id))
            from drillrig.staff_app a cross join lateral (
                select max(s.made_at) filter (where s.who = 'own' and s.key_hash is null and s.code_until > now()) as sent,
                       max(s.opened_at) filter (where s.who = 'own' and s.key_hash is not null) as opened,
                       max(s.seen_at) filter (where s.who = 'own') as seen,
                       count(*) filter (where s.who = 'family' and s.key_hash is not null) as family
                from drillrig.staff_phone s where s.company_id = a.company_id and s.worker_id = a.worker_id) p
            where a.company_id = p_company), '[]'::jsonb),
        'people', coalesce((select jsonb_agg(jsonb_build_object('id', m.user_id, 'name', drillrig.member_name(p_company, m.user_id), 'role', m.role) order by m.created_at)
            from drillrig.member m where m.company_id = p_company and m.status = 'active' and m.role in ('manager', 'office')), '[]'::jsonb),
        'notes', coalesce((select jsonb_agg(x.j) from (select jsonb_build_object('id', n.id, 'worker', n.worker_id, 'kind', n.kind, 'data', n.data, 'last4', n.id_last4, 'at', n.made_at) j
            from drillrig.staff_note n where n.company_id = p_company and n.status = 'new' and drillrig.staff_works(p_company, n.worker_id) order by n.made_at desc limit 100) x), '[]'::jsonb));
end;
$$;

/** Details: yes = the number goes into the vault (the phone saves the rest in the staff record), no = asked again. */
create or replace function public.drillrig_staff_note_done(p_company uuid, p_id uuid, p_yes boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v drillrig.staff_note;
begin
    if drillrig.my_role(p_company) is distinct from 'owner' then raise exception 'not allowed' using errcode = '42501'; end if;
    select * into v from drillrig.staff_note n where n.company_id = p_company and n.id = p_id for update;
    if not found or v.status <> 'new' then return jsonb_build_object('ok', false, 'error', 'This was answered already.'); end if;
    if p_yes and v.id_code is not null then perform drillrig.id_keep(p_company, v.worker_id, v.id_code, v.id_last4, auth.uid()); end if;
    -- The number is in the vault now, or refused: it stays nowhere else.
    update drillrig.staff_note n set status = case when p_yes then 'yes' else 'again' end, done_at = now(), id_code = null where n.id = v.id;
    return jsonb_build_object('ok', true, 'last4', case when p_yes then v.id_last4 end);
end;
$$;

/** The number they typed, to compare with the card before saying yes. */
create or replace function public.drillrig_staff_note_id(p_company uuid, p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v drillrig.staff_note;
begin
    if drillrig.my_role(p_company) is distinct from 'owner' then raise exception 'not allowed' using errcode = '42501'; end if;
    select * into v from drillrig.staff_note n where n.company_id = p_company and n.id = p_id;
    if v.id_code is null then return jsonb_build_object('ok', false, 'error', 'No Aadhaar number came with this.'); end if;
    perform drillrig.id_note_open(p_company, v.worker_id);
    return jsonb_build_object('ok', true, 'number', drillrig.id_unlock(v.id_code));
exception when sqlstate 'P0429' then
    return jsonb_build_object('ok', false, 'error', 'Many numbers were opened in the last hour. Try again later.');
end;
$$;

-- ---------------------------------------------------------------------------
-- The staff person's phone (not signed in)
-- ---------------------------------------------------------------------------

/** Whose link is this? Asked before it is used, so a link opened on another phone by mistake still works. */
create or replace function public.drillrig_staff_peek(p_code text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
    select jsonb_build_object('ok', true, 'name', left(r.data->>'name', 80), 'company', c.name, 'who', s.who) into v
    from drillrig.staff_phone s
    join drillrig.company c on c.id = s.company_id
    join drillrig.record r on r.company_id = s.company_id and r.kind = 'worker' and r.id = s.worker_id and not r.deleted and coalesce(r.data->>'status', 'active') <> 'left'
    where s.code_hash = drillrig.staff_hash(p_code) and s.code_until > now();
    return coalesce(v, jsonb_build_object('ok', false, 'error', 'used'));
end;
$$;

/** Use the link: this phone gets its key. */
create or replace function public.drillrig_staff_open(p_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
    v drillrig.staff_phone;
    v_key text;
begin
    select * into v from drillrig.staff_phone s where s.code_hash = drillrig.staff_hash(p_code) and s.code_until > now() for update;
    if not found or not drillrig.staff_works(v.company_id, v.worker_id) then return jsonb_build_object('ok', false, 'error', 'used'); end if;
    v_key := encode(extensions.gen_random_bytes(32), 'hex');
    -- A person has one phone of their own: the new one takes over.
    if v.who = 'own' then delete from drillrig.staff_phone s where s.company_id = v.company_id and s.worker_id = v.worker_id and s.who = 'own' and s.id <> v.id; end if;
    update drillrig.staff_phone s set code_hash = null, code_until = null, key_hash = drillrig.staff_hash(v_key), opened_at = now(), seen_at = now() where s.id = v.id;
    return jsonb_build_object('ok', true, 'key', v_key);
end;
$$;

/** Is this day in the attendance already? */
create or replace function drillrig.staff_marked(p_company uuid, p_worker text, p_day date)
returns boolean language sql stable security definer set search_path = '' as $$
    select exists (select 1 from drillrig.record r where r.company_id = p_company and r.kind = 'attendance' and r.id = 'att_' || p_worker || '_' || to_char(p_day, 'YYYY-MM-DD')
        and not r.deleted and coalesce(r.data->>'status', 'none') <> 'none');
$$;

-- p_key = the key of a phone (64 letters), or the business id when the person is signed in to DrillRig (a manager).
create or replace function drillrig.staff_by_key(p_key text)
returns drillrig.staff_phone language plpgsql stable security definer set search_path = '' as $$
declare p drillrig.staff_phone;
begin
    if length(coalesce(p_key, '')) = 64 then
        select s.* into p from drillrig.staff_phone s where s.key_hash = drillrig.staff_hash(p_key);
    elsif auth.uid() is not null and drillrig.as_uuid(p_key) is not null and drillrig.my_role(drillrig.as_uuid(p_key)) is not null then
        select a.company_id, a.company_id, a.worker_id, 'own' into p.id, p.company_id, p.worker_id, p.who
        from drillrig.staff_app a where a.company_id = drillrig.as_uuid(p_key) and a.user_id = auth.uid();
    end if;
    return p;
end;
$$;

/** Their own days and money. The phone does the sums with the same code as the owner's phone. */
create or replace function public.drillrig_staff_mine(p_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
    p drillrig.staff_phone;
    a drillrig.staff_app;
    w jsonb;
    v_co text;
begin
    p := drillrig.staff_by_key(p_key);
    if p.id is null then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
    select * into a from drillrig.staff_app x where x.company_id = p.company_id and x.worker_id = p.worker_id;
    select r.data into w from drillrig.record r where r.company_id = p.company_id and r.kind = 'worker' and r.id = p.worker_id and not r.deleted;
    select c.name into v_co from drillrig.company c where c.id = p.company_id;
    if w is null or coalesce(w->>'status', 'active') = 'left' then return jsonb_build_object('ok', false, 'error', 'left', 'company', v_co); end if;
    if p.seen_at is null or p.seen_at < now() - interval '10 minutes' then update drillrig.staff_phone s set seen_at = now() where s.id = p.id; end if;
    return jsonb_build_object('ok', true, 'company', v_co, 'who', p.who, 'days', a.show_days, 'money', a.show_money, 'mark', p.who = 'own' and a.self_mark and a.show_days,
        -- What they said themselves and is not in the attendance (yet).
        'said', case when p.who = 'own' and a.self_mark and a.show_days then coalesce((select jsonb_agg(jsonb_build_array(m.day, m.status, m.state) order by m.day) from drillrig.staff_mark m
            where m.company_id = p.company_id and m.worker_id = p.worker_id and m.state in ('new', 'no') and m.day > (now() at time zone 'Asia/Kolkata')::date - 40
              and not drillrig.staff_marked(m.company_id, m.worker_id, m.day)), '[]'::jsonb) else '[]'::jsonb end,
        'worker', jsonb_strip_nulls(jsonb_build_object('id', p.worker_id, 'name', w->'name', 'code', w->'code', 'type', w->'type', 'joinedOn', w->'joinedOn', 'payCycle', w->'payCycle',
            'wages', case when a.show_money then w->'wages' end, 'opening', case when a.show_money then w->'opening' end)),
        'marks', case when a.show_days or a.show_money then coalesce((select jsonb_agg(jsonb_build_array(r.data->>'date', r.data->>'status') order by r.data->>'date')
            from drillrig.record r where r.company_id = p.company_id and r.kind = 'attendance' and not r.deleted and r.data->>'workerId' = p.worker_id and r.data->>'status' <> 'none'), '[]'::jsonb) else '[]'::jsonb end,
        'cash', case when a.show_money then coalesce((select jsonb_agg(jsonb_build_object('type', r.data->>'type', 'amount', r.data->'amount', 'date', r.data->>'date', 'paidBy', r.data->>'paidBy', 'createdAt', r.data->>'createdAt') order by r.data->>'date')
            from drillrig.record r where r.company_id = p.company_id and r.kind = 'cash' and not r.deleted and r.data->>'workerId' = p.worker_id and r.data->>'type' in ('advance', 'wage')), '[]'::jsonb) else '[]'::jsonb end,
        -- What the owner has of them, so the form is not empty (never the Aadhaar number: only its last 4).
        'mine', case when p.who = 'own' then jsonb_strip_nulls(jsonb_build_object('address', w->'address', 'dob', w->'dob', 'emergency', w->'emergency', 'emergencyPhone', w->'emergencyPhone', 'phone', w->'phone', 'aadhaarLast4', w->'aadhaarLast4')) end,
        'details', case when p.who = 'own' then (select n.status from drillrig.staff_note n where n.company_id = p.company_id and n.worker_id = p.worker_id and n.kind = 'details' order by n.made_at desc limit 1) end,
        'family', case when p.who = 'own' then (select count(*) from drillrig.staff_phone s where s.company_id = p.company_id and s.worker_id = p.worker_id and s.who = 'family' and s.key_hash is not null) end);
end;
$$;

/** They send their details, or say what is wrong. Nothing in the business changes: the owner sees it and decides. */
create or replace function public.drillrig_staff_send(p_key text, p_kind text, p_data jsonb, p_number text default null, p_agree boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
    p drillrig.staff_phone;
    v_no text := drillrig.id_digits(p_number);
    v_data jsonb;
begin
    p := drillrig.staff_by_key(p_key);
    if p.id is null or p.who <> 'own' or not drillrig.staff_works(p.company_id, p.worker_id) then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
    if p_kind not in ('details', 'wrong') or jsonb_typeof(coalesce(p_data, '{}'::jsonb)) <> 'object' or pg_column_size(p_data) > 6000 then raise exception 'invalid' using errcode = '22023'; end if;
    if (select count(*) from drillrig.staff_note n where n.company_id = p.company_id and n.worker_id = p.worker_id and n.made_at > now() - interval '1 day') >= 10 then
        return jsonb_build_object('ok', false, 'error', 'You sent many today. Try again tomorrow, or call your owner.');
    end if;
    if p_kind = 'wrong' then
        v_data := jsonb_strip_nulls(jsonb_build_object('text', nullif(left(trim(p_data->>'text'), 300), ''), 'day', case when p_data->>'day' ~ '^\d{4}-\d\d-\d\d$' then p_data->>'day' end));
        if v_data->>'text' is null then return jsonb_build_object('ok', false, 'error', 'Write what is wrong.'); end if;
        v_no := null;
    else
        v_data := jsonb_strip_nulls(jsonb_build_object('name', nullif(left(trim(p_data->>'name'), 80), ''), 'address', nullif(left(trim(p_data->>'address'), 200), ''),
            'dob', case when p_data->>'dob' ~ '^\d{4}-\d\d-\d\d$' then p_data->>'dob' end, 'joinedOn', case when p_data->>'joinedOn' ~ '^\d{4}-\d\d-\d\d$' then p_data->>'joinedOn' end,
            'phone', nullif(left(trim(p_data->>'phone'), 20), ''), 'emergency', nullif(left(trim(p_data->>'emergency'), 80), ''), 'emergencyPhone', nullif(left(trim(p_data->>'emergencyPhone'), 20), '')));
        if v_data->>'name' is null then return jsonb_build_object('ok', false, 'error', 'Write your name.'); end if;
        if coalesce(trim(p_number), '') <> '' and v_no is null then return jsonb_build_object('ok', false, 'error', 'Aadhaar number has 12 digits.'); end if;
        if v_no is not null and p_agree is not true then return jsonb_build_object('ok', false, 'error', 'Tick the box to give your Aadhaar number.'); end if;
        update drillrig.staff_note n set status = 'old', id_code = null where n.company_id = p.company_id and n.worker_id = p.worker_id and n.kind = 'details' and n.status in ('new', 'again');
    end if;
    insert into drillrig.staff_note (company_id, worker_id, kind, data, id_code, id_last4)
    values (p.company_id, p.worker_id, p_kind, v_data, case when v_no is not null then drillrig.id_lock(v_no) end, right(v_no, 4));
    begin -- the owner's phone, the same switch as "Ask the owner"
        if drillrig.alert_wanted(p.company_id, 'ask', null) then
            insert into drillrig.alert_queue (company_id, kind, data)
            select p.company_id, 'staff', jsonb_build_object('by', left(r.data->>'name', 60), 'what', p_kind, 'text', left(v_data->>'text', 120)) from drillrig.record r
            where r.company_id = p.company_id and r.kind = 'worker' and r.id = p.worker_id;
            perform drillrig.alert_ping();
        end if;
    exception when others then raise warning 'drillrig staff alert: %', sqlerrm;
    end;
    return jsonb_build_object('ok', true);
end;
$$;

/** "I came today": today or yesterday, until somebody marked the day. 'none' takes it back while nobody answered. */
create or replace function public.drillrig_staff_mark(p_key text, p_day date, p_status text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
    p drillrig.staff_phone;
    v_today date := (now() at time zone 'Asia/Kolkata')::date;
    v_state text;
begin
    p := drillrig.staff_by_key(p_key);
    if p.id is null or p.who <> 'own' or not drillrig.staff_works(p.company_id, p.worker_id)
        or not exists (select 1 from drillrig.staff_app a where a.company_id = p.company_id and a.worker_id = p.worker_id and a.self_mark and a.show_days) then
        return jsonb_build_object('ok', false, 'error', 'closed');
    end if;
    if p_status is null or p_status not in ('present', 'half', 'absent', 'none') then raise exception 'invalid' using errcode = '22023'; end if;
    if p_day is null or p_day not between v_today - 1 and v_today then return jsonb_build_object('ok', false, 'error', 'Only today and yesterday.'); end if;
    if drillrig.staff_marked(p.company_id, p.worker_id, p_day) then return jsonb_build_object('ok', false, 'error', 'This day is marked already.'); end if;
    select m.state into v_state from drillrig.staff_mark m where m.company_id = p.company_id and m.worker_id = p.worker_id and m.day = p_day;
    if v_state in ('yes', 'no') then return jsonb_build_object('ok', false, 'error', 'This day was answered already. Tell your owner.'); end if;
    if p_status = 'none' then
        delete from drillrig.staff_mark m where m.company_id = p.company_id and m.worker_id = p.worker_id and m.day = p_day and m.state = 'new';
    else
        insert into drillrig.staff_mark (company_id, worker_id, day, status) values (p.company_id, p.worker_id, p_day, p_status)
        on conflict (company_id, worker_id, day) do update set status = excluded.status, made_at = now() where staff_mark.state = 'new';
    end if;
    return jsonb_build_object('ok', true);
end;
$$;

-- Who may answer: whoever marks this person's attendance, but never their own (the owner may).
create or replace function drillrig.can_answer_mark(p_company uuid, p_worker text)
returns boolean language sql stable security definer set search_path = '' as $$
    select drillrig.can_edit_worker(p_company, p_worker) and (drillrig.my_role(p_company) = 'owner'
        or not exists (select 1 from drillrig.staff_app a where a.company_id = p_company and a.worker_id = p_worker and a.user_id = auth.uid()));
$$;

/** mine: this signed-in person has a page of their own (Menu, My work). marks: what waits for a yes, [{ worker, day, status, at }]. Days somebody marked in the meantime are not asked. */
create or replace function public.drillrig_staff_marks(p_company uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
    if drillrig.my_role(p_company) is null then raise exception 'not allowed' using errcode = '42501'; end if;
    return jsonb_build_object('ok', true, 'mine', exists (select 1 from drillrig.staff_app a where a.company_id = p_company and a.user_id = auth.uid()), 'marks', coalesce((select jsonb_agg(jsonb_build_object('worker', m.worker_id, 'day', m.day, 'status', m.status, 'at', m.made_at) order by m.day desc, m.made_at)
        from drillrig.staff_mark m where m.company_id = p_company and m.state = 'new' and m.day > (now() at time zone 'Asia/Kolkata')::date - 40
          and drillrig.staff_works(p_company, m.worker_id) and drillrig.can_answer_mark(p_company, m.worker_id) and not drillrig.staff_marked(p_company, m.worker_id, m.day)), '[]'::jsonb));
end;
$$;

/** Yes or no to some of them: [{ worker, day, status }]. Gives back the ones answered now; the phone writes their attendance. */
create or replace function public.drillrig_staff_marks_done(p_company uuid, p_list jsonb, p_yes boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
    if drillrig.my_role(p_company) is null then raise exception 'not allowed' using errcode = '42501'; end if;
    if jsonb_typeof(p_list) is distinct from 'array' or jsonb_array_length(p_list) > 500 then raise exception 'invalid' using errcode = '22023'; end if;
    with x as (
        update drillrig.staff_mark m set state = case when p_yes then 'yes' else 'no' end, done_at = now(), done_by = auth.uid()
        from (select distinct e->>'worker' worker, e->>'day' as day, e->>'status' status from jsonb_array_elements(p_list) e) l
        where m.company_id = p_company and m.state = 'new' and m.worker_id = l.worker and to_char(m.day, 'YYYY-MM-DD') = l.day and m.status = l.status -- changed since it was shown: asked again
          and drillrig.can_answer_mark(p_company, m.worker_id)
        returning m.worker_id, m.day, m.status)
    select jsonb_agg(jsonb_build_object('worker', x.worker_id, 'day', x.day, 'status', x.status)) into v from x;
    return jsonb_build_object('ok', true, 'done', coalesce(v, '[]'::jsonb));
end;
$$;

/** Their family: a link for one more phone, only to look. Two phones at most; a link not opened makes room for the new one. */
create or replace function public.drillrig_staff_family(p_key text, p_stop boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
    p drillrig.staff_phone;
    v_code text;
begin
    p := drillrig.staff_by_key(p_key);
    if p.id is null or p.who <> 'own' or not drillrig.staff_works(p.company_id, p.worker_id) then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
    delete from drillrig.staff_phone s where s.company_id = p.company_id and s.worker_id = p.worker_id and s.who = 'family' and (p_stop or s.key_hash is null);
    if p_stop then return jsonb_build_object('ok', true); end if;
    if (select count(*) from drillrig.staff_phone s where s.company_id = p.company_id and s.worker_id = p.worker_id and s.who = 'family') >= 2 then
        return jsonb_build_object('ok', false, 'error', 'Two family phones can see it. Stop them first, then send again.');
    end if;
    v_code := drillrig.staff_code();
    insert into drillrig.staff_phone (company_id, worker_id, who, code_hash, code_until) values (p.company_id, p.worker_id, 'family', drillrig.staff_hash(v_code), now() + interval '7 days');
    return jsonb_build_object('ok', true, 'code', v_code);
end;
$$;

alter table drillrig.alert_queue drop constraint if exists alert_queue_kind_check;
alter table drillrig.alert_queue add constraint alert_queue_kind_check check (kind in ('bill', 'paid', 'ask', 'joined', 'answer', 'tester', 'store', 'day', 'refer', 'today', 'notice', 'ticket', 'ticket_answer', 'staff'));

-- Nobody calls the helpers from outside.
do $$
declare f regprocedure;
begin
    for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'drillrig' and p.proname in ('id_key', 'id_digits', 'id_lock', 'id_unlock', 'id_keep', 'record_id_lock', 'can_edit_worker', 'can_open_id', 'id_note_open', 'staff_code', 'staff_hash', 'staff_works', 'staff_by_key', 'staff_marked', 'can_answer_mark') loop
        execute format('revoke all on function %s from public, anon, authenticated', f);
    end loop;
    for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname in ('drillrig_id_save', 'drillrig_id_open', 'drillrig_id_info', 'drillrig_id_allow', 'drillrig_staff_link', 'drillrig_staff_set', 'drillrig_staff_user', 'drillrig_staff_phone_off', 'drillrig_staff_apps', 'drillrig_staff_note_done', 'drillrig_staff_note_id', 'drillrig_staff_marks', 'drillrig_staff_marks_done') loop
        execute format('revoke all on function %s from public, anon', f);
        execute format('grant execute on function %s to authenticated', f);
    end loop;
    -- The staff person's phone has no sign-in: the link or the phone's key is the proof.
    for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname in ('drillrig_staff_peek', 'drillrig_staff_open', 'drillrig_staff_mine', 'drillrig_staff_send', 'drillrig_staff_mark', 'drillrig_staff_family') loop
        execute format('revoke all on function %s from public', f);
        execute format('grant execute on function %s to anon, authenticated', f);
    end loop;
end;
$$;

commit;
