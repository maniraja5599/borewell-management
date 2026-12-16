-- DrillRig 0034: phone reminders (1d-2, owner picked A on the canvas, 13 Dec 2026).
-- One message a day at the hour each phone chose, only when something is due.
-- The app works out what is due (the same reminder cards it shows on Bills) and keeps that list
-- here with each phone's push address; the server only sends it:
--   drillrig.push_sub                     one row per phone (push endpoint), owner / manager only
--   drillrig_push_save(company, endpoint, p256dh, auth, hour, kinds)   turn on / change settings
--   drillrig_push_items(company, endpoint, items)                      the app's current list
--   drillrig_push_off(endpoint)                                        turn off on this phone
--   drillrig.push_config                  keys for sending; read by the edge function only
-- The edge function "drillrig-push" runs every hour (pg_cron + pg_net). The cron job and the keys
-- are put in by hand (not in this file). Safe to run again.

begin;

create table if not exists drillrig.push_config (
    id          integer primary key default 1 check (id = 1),
    vapid_public  text not null,
    vapid_private text not null,
    vapid_subject text not null default 'mailto:support@drillrig.in',
    cron_key      text not null
);
alter table drillrig.push_config enable row level security;
revoke all on drillrig.push_config from public, anon, authenticated;

create table if not exists drillrig.push_sub (
    id          bigint generated always as identity primary key,
    company_id  uuid not null references drillrig.company(id) on delete cascade,
    user_id     uuid not null,
    endpoint    text not null unique check (length(endpoint) between 20 and 1000),
    p256dh      text not null check (length(p256dh) between 20 and 200),
    auth        text not null check (length(auth) between 8 and 100),
    send_hour   integer not null default 8 check (send_hour between 0 and 23),
    kinds       text[] not null default array['papers','service','emi','payments','stock'],
    items       jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array' and pg_column_size(items) < 20000),
    items_at    timestamptz,
    last_sent   date,
    fails       integer not null default 0,
    created_at  timestamptz not null default now(),
    updated_at  timestamptz not null default now()
);
create index if not exists push_sub_hour on drillrig.push_sub (send_hour);
create index if not exists push_sub_company on drillrig.push_sub (company_id);
alter table drillrig.push_sub enable row level security; -- only the functions below read or write it
revoke all on drillrig.push_sub from public, anon, authenticated;

create or replace function drillrig.require_push(p_company uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
    if drillrig.my_role(p_company) is null or drillrig.my_role(p_company) not in ('owner', 'manager') then
        raise exception 'Only the owner or a manager can get phone reminders.';
    end if;
end;
$$;
revoke all on function drillrig.require_push(uuid) from public, anon, authenticated;

create or replace function public.drillrig_push_save(p_company uuid, p_endpoint text, p_p256dh text, p_auth text, p_hour integer, p_kinds text[])
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_kinds text[];
begin
    perform drillrig.require_push(p_company);
    if p_endpoint is null or p_endpoint !~ '^https://' then return jsonb_build_object('ok', false, 'error', 'This phone did not give a push address.'); end if;
    select coalesce(array_agg(k), array[]::text[]) into v_kinds from unnest(coalesce(p_kinds, array[]::text[])) k
        where k in ('papers', 'service', 'emi', 'payments', 'stock', 'readings');
    insert into drillrig.push_sub (company_id, user_id, endpoint, p256dh, auth, send_hour, kinds)
    values (p_company, auth.uid(), p_endpoint, p_p256dh, p_auth, least(greatest(coalesce(p_hour, 8), 0), 23), v_kinds)
    on conflict (endpoint) do update set company_id = excluded.company_id, user_id = excluded.user_id,
        p256dh = excluded.p256dh, auth = excluded.auth, send_hour = excluded.send_hour, kinds = excluded.kinds,
        fails = 0, updated_at = now();
    return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.drillrig_push_items(p_company uuid, p_endpoint text, p_items jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
    perform drillrig.require_push(p_company);
    if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 40 then return jsonb_build_object('ok', false); end if;
    update drillrig.push_sub set items = p_items, items_at = now(), updated_at = now()
        where endpoint = p_endpoint and user_id = auth.uid() and company_id = p_company;
    return jsonb_build_object('ok', found);
end;
$$;

create or replace function public.drillrig_push_off(p_endpoint text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
    delete from drillrig.push_sub where endpoint = p_endpoint and user_id = auth.uid();
    return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.drillrig_push_save(uuid, text, text, text, integer, text[]) from public, anon;
revoke all on function public.drillrig_push_items(uuid, text, jsonb) from public, anon;
revoke all on function public.drillrig_push_off(text) from public, anon;
grant execute on function public.drillrig_push_save(uuid, text, text, text, integer, text[]) to authenticated;
grant execute on function public.drillrig_push_items(uuid, text, jsonb) to authenticated;
grant execute on function public.drillrig_push_off(text) to authenticated;

commit;

-- By hand, once (keys are not kept in the repo):
--   create extension if not exists pg_net; create extension if not exists pg_cron;
--   insert into drillrig.push_config (vapid_public, vapid_private, cron_key) values ('…', '…', '…');
--   select cron.schedule('drillrig-push-hourly', '0 * * * *', $$ select net.http_post(
--       url := 'https://xfmienkhenkykgljprsk.supabase.co/functions/v1/drillrig-push',
--       headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-key', (select cron_key from drillrig.push_config where id = 1)),
--       body := '{"mode":"cron"}'::jsonb,
--       timeout_milliseconds := 30000) $$);
--   (30 s wait, set 16 Dec 2026 with cron.alter_job: the function takes 5-6 s, and pg_net's default
--   5 s logged every hourly run as "timed out" although the messages went out.)
