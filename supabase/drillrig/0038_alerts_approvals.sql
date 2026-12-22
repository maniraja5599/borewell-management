-- 0038 (22 Dec 2026): instant phone alerts for owners + "Ask the owner" approvals. Safe to run again.
--  drillrig.approval       one question from staff to the owners: skip work details, change / remove a payment,
--                          delete a bill, give a discount, change a saved bill's total
--  drillrig.alert_queue    what the phones must be told now; the edge function drillrig-push sends it
--                          (pg_net calls it once per saved batch; the hourly run sends anything left over)
--  drillrig.answer_key     one-time keys behind Allow / Don't allow on the phone message (only a hash is kept)
-- New bill / payment / person joined are found by triggers. A trigger can never stop a bill from saving.
-- Needs pg_net and drillrig.push_config (as set up for 0034). No existing row is changed.
begin;

create table if not exists drillrig.approval (
    id           uuid primary key default gen_random_uuid(),
    company_id   uuid not null references drillrig.company(id) on delete cascade,
    rig_id       uuid,
    kind         text not null check (kind in ('skip_work', 'pay_edit', 'pay_remove', 'bill_delete', 'discount', 'bill_change')),
    bill_id      text not null check (length(bill_id) between 1 and 120),
    ref          text not null default '' check (length(ref) <= 120),
    info         jsonb not null default '{}'::jsonb check (pg_column_size(info) < 4000),
    asked_by     uuid not null,
    asked_at     timestamptz not null default now(),
    status       text not null default 'waiting' check (status in ('waiting', 'yes', 'no', 'gone')),
    decided_by   uuid,
    decided_at   timestamptz
);
create index if not exists approval_company_at on drillrig.approval (company_id, asked_at desc);
create unique index if not exists approval_one_waiting on drillrig.approval (company_id, asked_by, kind, bill_id, ref) where status = 'waiting';

create table if not exists drillrig.alert_queue (
    id          bigint generated always as identity primary key,
    company_id  uuid not null references drillrig.company(id) on delete cascade,
    kind        text not null check (kind in ('bill', 'paid', 'ask', 'joined', 'answer')),
    data        jsonb not null default '{}'::jsonb,
    not_to      uuid,   -- the person who did it is not told
    only_to     uuid,   -- an answer goes to the person who asked
    made_at     timestamptz not null default now(),
    sent_at     timestamptz
);
create index if not exists alert_queue_unsent on drillrig.alert_queue (id) where sent_at is null;

create table if not exists drillrig.answer_key (
    hash         bytea primary key,
    approval_id  uuid not null references drillrig.approval(id) on delete cascade,
    user_id      uuid not null,
    made_at      timestamptz not null default now()
);

alter table drillrig.approval enable row level security;
alter table drillrig.alert_queue enable row level security;
alter table drillrig.answer_key enable row level security;
revoke all on drillrig.approval, drillrig.alert_queue, drillrig.answer_key from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Alerts
-- ---------------------------------------------------------------------------

/** Ask the edge function to send what is waiting: once per saved batch, after it is saved. Never fails the caller. */
create or replace function drillrig.alert_ping()
returns void language plpgsql security definer set search_path = '' as $$
begin
    if current_setting('drillrig.pinged', true) = pg_catalog.txid_current()::text then return; end if;
    perform set_config('drillrig.pinged', pg_catalog.txid_current()::text, true);
    perform net.http_post(
        url := 'https://xfmienkhenkykgljprsk.supabase.co/functions/v1/drillrig-push',
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-key', (select c.cron_key from drillrig.push_config c where c.id = 1)),
        body := '{"mode":"instant"}'::jsonb,
        timeout_milliseconds := 30000);
exception when others then
    raise warning 'drillrig alert ping: %', sqlerrm;
end;
$$;

/** Is any other owner's phone waiting for this kind of message? (nothing is kept or sent when not) */
create or replace function drillrig.alert_wanted(p_company uuid, p_kind text, p_actor uuid)
returns boolean language sql stable security definer set search_path = '' as $$
    select exists (
        select 1 from drillrig.push_sub s
        join drillrig.member m on m.company_id = s.company_id and m.user_id = s.user_id and m.role = 'owner' and m.status = 'active'
        where s.company_id = p_company and p_kind = any(s.kinds) and s.user_id is distinct from p_actor and s.fails < 10);
$$;

create or replace function drillrig.member_name(p_company uuid, p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
    select left(coalesce((select coalesce(nullif(trim(m.display_name), ''), split_part(m.email, '@', 1)) from drillrig.member m
                          where m.company_id = p_company and m.user_id = p_user), 'Someone'), 60);
$$;

create or replace function drillrig.alert_bill_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
    v_facts jsonb;
    v_new boolean;
    v_pay jsonb;
    v_made timestamptz;
begin
    if new.kind <> 'bill' or new.deleted or new.updated_by is null then return null; end if;
    v_new := tg_op = 'INSERT';
    if not v_new then
        if old.deleted or old.data->'payments' is not distinct from new.data->'payments' then return null; end if;
    end if;
    begin
        if not drillrig.alert_wanted(new.company_id, case when v_new then 'bill' else 'paid' end, new.updated_by) then return null; end if;
        v_facts := drillrig.activity_facts('bill', new.data)
            || jsonb_build_object('by', drillrig.member_name(new.company_id, new.updated_by), 'billId', new.id,
                                  'due', drillrig.num(new.data #> '{snapshot,balancePayable}'));
        if v_new then
            -- Old bills sent up for the first time (a new phone, a restored backup) are not news.
            begin v_made := (new.data->>'createdAt')::timestamptz; exception when others then v_made := null; end;
            if v_made is null or v_made < now() - interval '2 days' then return null; end if;
            insert into drillrig.alert_queue (company_id, kind, not_to, data)
            values (new.company_id, 'bill', new.updated_by, jsonb_strip_nulls(v_facts || jsonb_build_object(
                'place', left(new.data->>'custLocation', 60),
                'feet', drillrig.num(new.data #> '{snapshot,totalDepth}'))));
        else
            for v_pay in
                select n from jsonb_array_elements(case when jsonb_typeof(new.data->'payments') = 'array' then new.data->'payments' else '[]'::jsonb end) n
                where coalesce(drillrig.num(n->'amount'), 0) > 0 and coalesce(n->>'agentCommission', 'false') <> 'true'
                  and not exists (select 1 from jsonb_array_elements(case when jsonb_typeof(old.data->'payments') = 'array' then old.data->'payments' else '[]'::jsonb end) o
                                  where o->>'id' = n->>'id')
                limit 5
            loop
                insert into drillrig.alert_queue (company_id, kind, not_to, data)
                values (new.company_id, 'paid', new.updated_by, jsonb_strip_nulls(v_facts || jsonb_build_object(
                    'amount', drillrig.num(v_pay->'amount'), 'mode', left(v_pay->>'mode', 30))));
                v_made := now();
            end loop;
            if v_made is null then return null; end if;
        end if;
        perform drillrig.alert_ping();
    exception when others then
        raise warning 'drillrig alert: %', sqlerrm; -- an alert must never stop a bill from saving
    end;
    return null;
end;
$$;

drop trigger if exists record_alert on drillrig.record;
create trigger record_alert after insert or update on drillrig.record
    for each row when (new.kind = 'bill') execute function drillrig.alert_bill_change();

create or replace function drillrig.alert_joined()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
    if new.status is distinct from 'active' then return null; end if;
    if tg_op = 'UPDATE' then
        if old.status = 'active' then return null; end if;
    end if;
    begin
        if drillrig.alert_wanted(new.company_id, 'joined', new.user_id) then
            insert into drillrig.alert_queue (company_id, kind, not_to, data)
            values (new.company_id, 'joined', new.user_id, jsonb_build_object('by', drillrig.member_name(new.company_id, new.user_id), 'role', new.role));
            perform drillrig.alert_ping();
        end if;
    exception when others then
        raise warning 'drillrig alert: %', sqlerrm;
    end;
    return null;
end;
$$;

drop trigger if exists member_alert on drillrig.member;
create trigger member_alert after insert or update of status on drillrig.member
    for each row execute function drillrig.alert_joined();

-- ---------------------------------------------------------------------------
-- Approvals
-- ---------------------------------------------------------------------------

/** Has the owner this rule on? Same defaults as src/features/approvals/approvalRules.js. */
create or replace function drillrig.ask_rule(p_company uuid, p_kind text)
returns boolean language sql stable security definer set search_path = '' as $$
    select coalesce((select (r.data #>> array['approvals', k.key]) = 'true' from drillrig.record r
                     where r.company_id = p_company and r.kind = 'setting' and r.id = 'brand' and not r.deleted
                       and r.data #>> array['approvals', k.key] is not null),
                    k.key in ('skip_work', 'pay_change', 'bill_delete'))
    from (select case when p_kind in ('pay_edit', 'pay_remove') then 'pay_change' else p_kind end as key) k;
$$;

create or replace function drillrig.approval_json(a drillrig.approval)
returns jsonb language sql stable security definer set search_path = '' as $$
    select jsonb_build_object('id', a.id, 'kind', a.kind, 'bill', a.bill_id, 'ref', a.ref, 'info', a.info, 'rig', a.rig_id,
        'status', case when a.status = 'waiting' and a.asked_at < now() - interval '3 days' then 'gone' else a.status end,
        'by', drillrig.member_name(a.company_id, a.asked_by), 'mine', a.asked_by = auth.uid(), 'at', a.asked_at,
        'answered_by', case when a.decided_by is not null then drillrig.member_name(a.company_id, a.decided_by) end, 'answered_at', a.decided_at);
$$;

/** Staff ask the owners. The facts of a saved bill come from the bill itself, never from the phone. */
create or replace function public.drillrig_ask(p_company uuid, p_kind text, p_bill text, p_ref text default '', p_info jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
    v_role text := drillrig.my_role(p_company);
    v_bill drillrig.record;
    v_pay jsonb;
    v_info jsonb;
    v_ref text := coalesce(p_ref, '');
    v_row drillrig.approval;
    v_fresh boolean := false;
begin
    if v_role is null or v_role not in ('manager', 'office') or (v_role = 'office' and not drillrig.perm(p_company, 'bills')) then
        raise exception 'not allowed' using errcode = '42501';
    end if;
    if p_kind is null or p_kind not in ('skip_work', 'pay_edit', 'pay_remove', 'bill_delete', 'discount', 'bill_change')
       or p_bill is null or length(p_bill) not between 1 and 120 or length(v_ref) > 120
       or jsonb_typeof(coalesce(p_info, '{}'::jsonb)) <> 'object' or pg_column_size(p_info) > 3000 then
        raise exception 'invalid question' using errcode = '22023';
    end if;
    if not drillrig.ask_rule(p_company, p_kind) then
        return jsonb_build_object('ok', false, 'error', 'Your owner turned this off.');
    end if;
    -- Only these fields are kept, with their size limited.
    v_info := jsonb_strip_nulls(jsonb_build_object(
        'billNo', left(p_info->>'billNo', 40), 'cust', left(p_info->>'cust', 80), 'note', nullif(left(trim(p_info->>'note'), 200), ''),
        'total', drillrig.num(p_info->'total'), 'toTotal', drillrig.num(p_info->'toTotal'), 'discount', drillrig.num(p_info->'discount'),
        'to', drillrig.num(p_info->'to'), 'toMode', left(p_info->>'toMode', 40), 'toDate', left(p_info->>'toDate', 10),
        'toDiscount', drillrig.num(p_info->'toDiscount'), 'toNote', left(p_info->>'toNote', 120)));

    if p_bill = 'new' then
        if p_kind <> 'discount' then raise exception 'invalid question' using errcode = '22023'; end if;
    else
        select * into v_bill from drillrig.record r where r.company_id = p_company and r.kind = 'bill' and r.id = p_bill and not r.deleted;
        if not found then return jsonb_build_object('ok', false, 'error', 'This bill is not in the cloud yet. Wait for it to sync, then ask.'); end if;
        if not drillrig.can_rig(p_company, v_bill.rig_id) then raise exception 'not allowed' using errcode = '42501'; end if;
        v_info := v_info || jsonb_strip_nulls(jsonb_build_object('billNo', left(v_bill.data->>'billNo', 40), 'cust', left(v_bill.data->>'custName', 80),
            'total', drillrig.num(v_bill.data #> '{snapshot,grandTotal}')));
        if p_kind in ('pay_edit', 'pay_remove') then
            select e into v_pay from jsonb_array_elements(case when jsonb_typeof(v_bill.data->'payments') = 'array' then v_bill.data->'payments' else '[]'::jsonb end) e
                where e->>'id' = v_ref limit 1;
            if v_pay is null then return jsonb_build_object('ok', false, 'error', 'This payment is not in the cloud yet. Wait for it to sync, then ask.'); end if;
            v_info := v_info || jsonb_strip_nulls(jsonb_build_object('was', coalesce(drillrig.num(v_pay->'amount'), 0), 'wasMode', left(v_pay->>'mode', 40), 'wasDate', left(v_pay->>'date', 10)));
        end if;
    end if;

    update drillrig.approval a set status = 'gone' where a.company_id = p_company and a.status = 'waiting' and a.asked_at < now() - interval '3 days';
    delete from drillrig.approval a where a.company_id = p_company and a.asked_at < now() - interval '90 days';

    select * into v_row from drillrig.approval a where a.company_id = p_company and a.asked_by = auth.uid() and a.kind = p_kind
        and a.bill_id = p_bill and a.ref = v_ref and a.status = 'waiting' for update;
    if found then
        if v_row.info is distinct from v_info then
            -- Another amount is another question: buttons already on the owners' phones stop working.
            delete from drillrig.answer_key k where k.approval_id = v_row.id;
            update drillrig.approval set info = v_info, asked_at = now() where id = v_row.id returning * into v_row;
            v_fresh := true;
        end if;
    else
        if (select count(*) from drillrig.approval a where a.company_id = p_company and a.asked_by = auth.uid() and a.asked_at > now() - interval '1 day') >= 40 then
            return jsonb_build_object('ok', false, 'error', 'Too many questions today. Call the owner.');
        end if;
        insert into drillrig.approval (company_id, rig_id, kind, bill_id, ref, info, asked_by)
        values (p_company, v_bill.rig_id, p_kind, p_bill, v_ref, v_info, auth.uid()) returning * into v_row;
        v_fresh := true;
    end if;
    if v_fresh and drillrig.alert_wanted(p_company, 'ask', auth.uid()) then
        insert into drillrig.alert_queue (company_id, kind, not_to, data)
        values (p_company, 'ask', auth.uid(), jsonb_build_object('approval', v_row.id));
        perform drillrig.alert_ping();
    end if;
    return jsonb_build_object('ok', true, 'row', drillrig.approval_json(v_row),
        'phones', drillrig.alert_wanted(p_company, 'ask', auth.uid()));
end;
$$;

/** The answer: from the app (drillrig_decide) or from the button on the phone message (drillrig_answer_key). */
create or replace function drillrig.decide(p_id uuid, p_user uuid, p_yes boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_row drillrig.approval;
begin
    select * into v_row from drillrig.approval a where a.id = p_id for update;
    if not found or p_yes is null then return jsonb_build_object('ok', false, 'error', 'This question is no longer there.'); end if;
    if not exists (select 1 from drillrig.member m where m.company_id = v_row.company_id and m.user_id = p_user and m.role = 'owner' and m.status = 'active') then
        raise exception 'Only the owner can do this' using errcode = '42501';
    end if;
    if v_row.status = 'waiting' and v_row.asked_at < now() - interval '3 days' then
        update drillrig.approval set status = 'gone' where id = p_id returning * into v_row;
    end if;
    if v_row.status <> 'waiting' then
        return jsonb_build_object('ok', true, 'already', true, 'row', drillrig.approval_json(v_row));
    end if;
    if p_yes and v_row.kind = 'bill_delete' then
        update drillrig.record r set deleted = true, rev = nextval('drillrig.rev_seq'), updated_at = now(), updated_by = p_user
            where r.company_id = v_row.company_id and r.kind = 'bill' and r.id = v_row.bill_id and not r.deleted;
    end if;
    update drillrig.approval set status = case when p_yes then 'yes' else 'no' end, decided_by = p_user, decided_at = now()
        where id = p_id returning * into v_row;
    delete from drillrig.answer_key k where k.approval_id = p_id;
    begin
        if exists (select 1 from drillrig.push_sub s where s.company_id = v_row.company_id and s.user_id = v_row.asked_by) then
            insert into drillrig.alert_queue (company_id, kind, only_to, data)
            values (v_row.company_id, 'answer', v_row.asked_by, jsonb_build_object('approval', v_row.id));
            perform drillrig.alert_ping();
        end if;
    exception when others then
        raise warning 'drillrig alert: %', sqlerrm;
    end;
    return jsonb_build_object('ok', true, 'row', drillrig.approval_json(v_row));
end;
$$;

create or replace function public.drillrig_decide(p_company uuid, p_id uuid, p_yes boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
    perform drillrig.require_owner(p_company);
    if not exists (select 1 from drillrig.approval a where a.id = p_id and a.company_id = p_company) then
        return jsonb_build_object('ok', false, 'error', 'This question is no longer there.');
    end if;
    return drillrig.decide(p_id, auth.uid(), p_yes);
end;
$$;

/** Allow / Don't allow on the phone message. Called only by the edge function (no rights for anyone else). */
create or replace function drillrig.decide_by_key(p_key text, p_yes boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_key drillrig.answer_key;
begin
    select * into v_key from drillrig.answer_key k where k.hash = pg_catalog.sha256(pg_catalog.convert_to(coalesce(p_key, ''), 'UTF8')) and k.made_at > now() - interval '3 days';
    if not found then return jsonb_build_object('ok', false, 'error', 'Already answered, or too old. Open DrillRig to see it.'); end if;
    if exists (select 1 from drillrig.approval a join drillrig.company c on c.id = a.company_id where a.id = v_key.approval_id and c.suspended_at is not null) then
        return jsonb_build_object('ok', false, 'error', 'Open DrillRig to answer.');
    end if;
    return drillrig.decide(v_key.approval_id, v_key.user_id, p_yes);
end;
$$;

/** The person who asked takes the question back. */
create or replace function public.drillrig_ask_cancel(p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
    update drillrig.approval set status = 'gone' where id = p_id and asked_by = auth.uid() and status = 'waiting';
    return jsonb_build_object('ok', found);
end;
$$;

/** Owners: every question of the last 7 days. Staff: their own. Waiting ones first. */
create or replace function public.drillrig_approvals(p_company uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_role text := drillrig.my_role(p_company);
begin
    if v_role is null then raise exception 'not a member of this company' using errcode = '42501'; end if;
    return coalesce((select jsonb_agg(drillrig.approval_json(x) order by (x.status = 'waiting') desc, coalesce(x.decided_at, x.asked_at) desc)
        from (select a.* from drillrig.approval a
              where a.company_id = p_company and (v_role = 'owner' or a.asked_by = auth.uid()) and a.status <> 'gone'
                and coalesce(a.decided_at, a.asked_at) > now() - interval '7 days'
                and not (a.status = 'waiting' and a.asked_at < now() - interval '3 days')
              order by (a.status = 'waiting') desc, coalesce(a.decided_at, a.asked_at) desc limit 60) x), '[]'::jsonb);
end;
$$;

-- A change the owner allowed: the person who asked may send exactly that change for 7 days.
create or replace function drillrig.payment_change_allowed(p_company uuid, p_bill text, p_pay jsonb, p_new jsonb)
returns boolean language sql stable security definer set search_path = '' as $$
    select exists (
        select 1 from drillrig.approval a
        where a.company_id = p_company and a.bill_id = p_bill and a.ref = p_pay->>'id' and a.asked_by = auth.uid()
          and a.status = 'yes' and a.decided_at > now() - interval '7 days'
          and ((a.kind = 'pay_remove' and p_new is null)
            or (a.kind = 'pay_edit' and p_new is not null and coalesce(drillrig.num(p_new->'amount'), 0) = coalesce(drillrig.num(a.info->'to'), 0))));
$$;

create or replace function drillrig.staff_payment_broken(p_company uuid, p_old jsonb, p_new jsonb)
returns boolean language sql stable security definer set search_path = '' as $function$
    select exists (
        select 1 from jsonb_array_elements(case when jsonb_typeof(p_old->'payments') = 'array' then p_old->'payments' else '[]'::jsonb end) o
        left join lateral (
            select n from jsonb_array_elements(case when jsonb_typeof(p_new->'payments') = 'array' then p_new->'payments' else '[]'::jsonb end) n
            where n->>'id' = o->>'id' limit 1) x on true
        where o->>'id' is not null and coalesce(drillrig.num(o->'amount'), 0) <> 0
          -- as in the app: the bill's single advance follows the Advance box, the agent's commission follows the Agent row
          and not (coalesce(o->>'isAdvance', 'false') = 'true' and jsonb_array_length(p_old->'payments') = 1)
          and coalesce(o->>'agentCommission', 'false') <> 'true'
          and not (x.n is not null and coalesce(drillrig.num(x.n->'amount'), 0) = coalesce(drillrig.num(o->'amount'), 0))
          and not drillrig.staff_may_change_payment(p_company, o)
          and not drillrig.payment_change_allowed(p_company, p_old->>'id', o, x.n));
$function$;

-- Phone alerts: the four instant kinds can be switched on per phone.
create or replace function public.drillrig_push_save(p_company uuid, p_endpoint text, p_p256dh text, p_auth text, p_hour integer, p_kinds text[])
returns jsonb language plpgsql security definer set search_path = '' as $function$
declare v_kinds text[];
begin
    perform drillrig.require_push(p_company);
    if p_endpoint is null or length(p_endpoint) > 1000 or p_endpoint !~ '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)/' then return jsonb_build_object('ok', false, 'error', 'This phone did not give a push address.'); end if;
    select coalesce(array_agg(k), array[]::text[]) into v_kinds from unnest(coalesce(p_kinds, array[]::text[])) k
        where k in ('papers', 'service', 'emi', 'payments', 'stock', 'readings', 'bill', 'paid', 'ask', 'joined');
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

create or replace function public.drillrig_capabilities()
returns jsonb language sql stable set search_path = '' as $$
    select '["rigs", "roles", "activity", "stock", "office", "workers", "tools", "cash", "attendance", "agents", "vehicles", "assets", "approvals"]'::jsonb;
$$;

revoke all on function drillrig.alert_ping() from public, anon, authenticated;
revoke all on function drillrig.alert_wanted(uuid, text, uuid) from public, anon, authenticated;
revoke all on function drillrig.member_name(uuid, uuid) from public, anon, authenticated;
revoke all on function drillrig.alert_bill_change() from public, anon, authenticated;
revoke all on function drillrig.alert_joined() from public, anon, authenticated;
revoke all on function drillrig.ask_rule(uuid, text) from public, anon, authenticated;
revoke all on function drillrig.approval_json(drillrig.approval) from public, anon, authenticated;
revoke all on function drillrig.decide(uuid, uuid, boolean) from public, anon, authenticated;
revoke all on function drillrig.decide_by_key(text, boolean) from public, anon, authenticated;
revoke all on function drillrig.payment_change_allowed(uuid, text, jsonb, jsonb) from public, anon, authenticated;
revoke all on function drillrig.staff_payment_broken(uuid, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.drillrig_ask(uuid, text, text, text, jsonb) from public, anon;
revoke all on function public.drillrig_decide(uuid, uuid, boolean) from public, anon;
revoke all on function public.drillrig_ask_cancel(uuid) from public, anon;
revoke all on function public.drillrig_approvals(uuid) from public, anon;
revoke all on function public.drillrig_push_save(uuid, text, text, text, integer, text[]) from public, anon;
revoke all on function public.drillrig_capabilities() from public, anon;
grant execute on function public.drillrig_ask(uuid, text, text, text, jsonb) to authenticated;
grant execute on function public.drillrig_decide(uuid, uuid, boolean) to authenticated;
grant execute on function public.drillrig_ask_cancel(uuid) to authenticated;
grant execute on function public.drillrig_approvals(uuid) to authenticated;
grant execute on function public.drillrig_push_save(uuid, text, text, text, integer, text[]) to authenticated;
grant execute on function public.drillrig_capabilities() to authenticated;

commit;
