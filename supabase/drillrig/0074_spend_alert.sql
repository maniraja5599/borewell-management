-- 0074: a phone message to the owner when staff spend money (owner's pick A, 26 Dec 2026).
--  * A new kind 'spent' in "Phone alerts", with its own lowest amount for each phone (push_sub.spent_from, 0 = any amount, first 5,000).
--  * An expense, diesel (also "pay later"), an advance or wages, entered by somebody else than that owner. Below the amount: nothing is kept or sent.
--  * An entry made bigger later is told too ("Changed to ..."), or a small first amount would hide a big one.
--  * Phones of owners that already get "New bill" get it too. Safe to run again. An alert never stops an entry from saving.
begin;

alter table drillrig.push_sub add column if not exists spent_from integer not null default 5000;
alter table drillrig.push_sub drop constraint if exists push_sub_spent_from_check;
alter table drillrig.push_sub add constraint push_sub_spent_from_check check (spent_from between 0 and 10000000);

/** What an entry took out, also when it is paid later. Cash received, handed over or moved is not spending. */
create or replace function drillrig.spent_amount(p jsonb)
returns numeric language sql immutable set search_path = '' as $$
    select case when p->>'type' in ('expense', 'diesel', 'advance', 'wage') then greatest(coalesce(drillrig.num(p->'amount'), 0), case when p->>'payLater' = 'true' then coalesce(drillrig.num(p->'dueAmount'), 0) else 0 end) else 0 end;
$$;

create or replace function drillrig.alert_cash_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
    v_now numeric; v_was numeric := 0; v_made timestamptz;
begin
    if new.kind <> 'cash' or new.deleted or new.updated_by is null then return null; end if;
    begin
        v_now := drillrig.spent_amount(new.data);
        if tg_op = 'UPDATE' then
            if not old.deleted then v_was := drillrig.spent_amount(old.data); end if;
        end if;
        if v_now <= 0 or v_now <= v_was then return null; end if;
        if not exists (select 1 from drillrig.push_sub s
                       join drillrig.member m on m.company_id = s.company_id and m.user_id = s.user_id and m.role = 'owner' and m.status = 'active'
                       where s.company_id = new.company_id and 'spent' = any(s.kinds) and s.spent_from <= v_now and s.user_id is distinct from new.updated_by and s.fails < 10) then return null; end if;
        if v_was = 0 then
            -- Old entries sent up for the first time (a new phone, a restored backup) are not news.
            begin v_made := (new.data->>'createdAt')::timestamptz; exception when others then v_made := null; end;
            if v_made is null or v_made < now() - interval '2 days' then return null; end if;
        end if;
        insert into drillrig.alert_queue (company_id, kind, not_to, data)
        values (new.company_id, 'spent', new.updated_by, jsonb_strip_nulls(jsonb_build_object(
            'id', left(new.id, 80), 'by', drillrig.member_name(new.company_id, new.updated_by), 'amount', v_now, 'was', nullif(v_was, 0),
            'type', new.data->>'type', 'cat', left(new.data->>'category', 40), 'label', left(new.data->>'categoryLabel', 40), 'worker', left(new.data->>'workerName', 60),
            'litres', drillrig.num(new.data->'litres'), 'how', case when new.data->>'payLater' = 'true' then 'later' else left(new.data->>'paidBy', 10) end,
            'note', left(new.data->>'note', 120), 'date', left(new.data->>'date', 10),
            'rig', (select left(g.name, 40) from drillrig.rig g where g.id = new.rig_id and g.company_id = new.company_id))));
        perform drillrig.alert_ping();
    exception when others then
        raise warning 'drillrig spend alert: %', sqlerrm;
    end;
    return null;
end;
$$;
drop trigger if exists record_spend_alert on drillrig.record;
create trigger record_spend_alert after insert or update on drillrig.record
    for each row when (new.kind = 'cash') execute function drillrig.alert_cash_change();

alter table drillrig.alert_queue drop constraint if exists alert_queue_kind_check;
alter table drillrig.alert_queue add constraint alert_queue_kind_check check (kind in ('bill', 'paid', 'ask', 'joined', 'answer', 'tester', 'store', 'day', 'refer', 'today', 'notice', 'ticket', 'ticket_answer', 'staff', 'request', 'spent',
    'adm_pay', 'adm_user', 'adm_first', 'adm_error', 'adm_tester', 'adm_bill', 'adm_stopped', 'adm_fest'));

-- One function with one more, optional value: an app from before this version calls it as it did.
drop function if exists public.drillrig_push_save(uuid, text, text, text, integer, text[]);
create or replace function public.drillrig_push_save(p_company uuid, p_endpoint text, p_p256dh text, p_auth text, p_hour integer, p_kinds text[], p_spent_from integer default null)
returns jsonb language plpgsql security definer set search_path = '' as $function$
declare v_kinds text[]; v_from integer := least(greatest(p_spent_from, 0), 10000000);
begin
    perform drillrig.require_push(p_company);
    if p_endpoint is null or length(p_endpoint) > 1000 or p_endpoint !~ '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)/' then return jsonb_build_object('ok', false, 'error', 'This phone did not give a push address.'); end if;
    select coalesce(array_agg(k), array[]::text[]) into v_kinds from unnest(coalesce(p_kinds, array[]::text[])) k
        where k in ('papers', 'service', 'emi', 'payments', 'stock', 'readings', 'bill', 'paid', 'spent', 'ask', 'joined', 'today');
    insert into drillrig.push_sub as s (company_id, user_id, endpoint, p256dh, auth, send_hour, kinds, spent_from)
    values (p_company, auth.uid(), p_endpoint, p_p256dh, p_auth, least(greatest(coalesce(p_hour, 8), 0), 23), v_kinds, coalesce(case when p_spent_from is null then null else v_from end, 5000))
    on conflict (endpoint) do update set company_id = excluded.company_id, user_id = excluded.user_id,
        p256dh = excluded.p256dh, auth = excluded.auth, send_hour = excluded.send_hour, kinds = excluded.kinds,
        spent_from = case when p_spent_from is null then s.spent_from else v_from end,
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

revoke all on function drillrig.spent_amount(jsonb), drillrig.alert_cash_change() from public, anon, authenticated;
revoke all on function public.drillrig_push_save(uuid, text, text, text, integer, text[], integer) from public, anon;
grant execute on function public.drillrig_push_save(uuid, text, text, text, integer, text[], integer) to authenticated;

-- Owners who get "New bill" get this too, as the app does by itself (phoneReminders.js, v < 4).
update drillrig.push_sub s set kinds = s.kinds || array['spent'] where 'bill' = any(s.kinds) and not 'spent' = any(s.kinds)
    and exists (select 1 from drillrig.member m where m.company_id = s.company_id and m.user_id = s.user_id and m.role = 'owner' and m.status = 'active');

commit;
