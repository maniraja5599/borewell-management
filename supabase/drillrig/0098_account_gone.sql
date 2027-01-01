-- DrillRig 0098 (1 Jan 2027): "Your account is deleted" on the phone that asked for it. Safe to run again. Needs 0097.
-- Apple wants an app to say when a deletion is finished. Then there is no account and no address any more, so the phone keeps a
-- long random word (the receipt) and only its fingerprint stays here: nothing in it says who it was.
--  drillrig_account_receipt(word)  right after drillrig_account_delete(), by the same person
--  drillrig_account_gone(word)     without a sign-in: is the account of this receipt deleted for good?
begin;

alter table drillrig.account_close add column if not exists receipt bytea;
create table if not exists drillrig.account_gone (
    receipt bytea primary key,
    gone_at timestamptz not null default now()
);
alter table drillrig.account_gone enable row level security;
revoke all on drillrig.account_gone from public, anon, authenticated;

create or replace function public.drillrig_account_receipt(p_receipt text)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
    if auth.uid() is null then raise exception 'not signed in'; end if;
    if coalesce(p_receipt, '') !~ '^[0-9a-f]{48}$' then return false; end if;
    update drillrig.account_close a set receipt = sha256(convert_to(p_receipt, 'UTF8')) where a.user_id = auth.uid();
    return found;
end;
$$;

create or replace function public.drillrig_account_gone(p_receipt text)
returns boolean language sql stable security definer set search_path = '' as $$
    select coalesce(p_receipt, '') ~ '^[0-9a-f]{48}$'
       and exists (select 1 from drillrig.account_gone g where g.receipt = sha256(convert_to(p_receipt, 'UTF8')));
$$;

-- as in 0097, and the receipt is marked in the same step as the deletion
create or replace function drillrig.account_delete_tick()
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare v_user uuid; v_receipt bytea; v_done integer := 0;
begin
    for v_user, v_receipt in select a.user_id, a.receipt from drillrig.account_close a where a.due_at <= now() order by a.due_at limit 50 loop
        begin
            perform drillrig.account_erase(v_user);
            if v_receipt is not null then insert into drillrig.account_gone (receipt) values (v_receipt) on conflict do nothing; end if;
            v_done := v_done + 1;
        exception when others then -- one that fails must not stop the others; nothing of it is half deleted
            insert into drillrig.admin_log (admin_id, action, company_id, target, details)
            values (null, 'account_delete_failed', null, null, jsonb_build_object('why', left(sqlerrm, 200)));
            update drillrig.account_close a set due_at = now() + interval '1 day' where a.user_id = v_user;
        end;
    end loop;
    delete from drillrig.account_gone g where g.gone_at < now() - interval '1 year';
    return v_done;
end;
$$;

revoke all on function drillrig.account_delete_tick(), public.drillrig_account_receipt(text), public.drillrig_account_gone(text) from public, anon, authenticated;
grant execute on function public.drillrig_account_receipt(text) to authenticated;
grant execute on function public.drillrig_account_gone(text) to anon, authenticated;

commit;
