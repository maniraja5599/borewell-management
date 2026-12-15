-- DrillRig 0035: a phone's reminder row can only be taken over by the same browser (audit 15 Dec 2026).
-- Before: drillrig_push_save upserted on the push endpoint alone, so anyone signed in as an owner or
-- manager who somehow knew another phone's endpoint URL could move that row to their company and keys.
-- Now an existing row changes only when it is the caller's own row, or when the caller sends the same
-- secret `auth` key (only that browser's push subscription has it — e.g. a second person signing in
-- on the same phone). Otherwise nothing changes and the app gets ok:false.
-- Same name, same arguments, same grants as 0034. Safe to run again.

begin;

create or replace function public.drillrig_push_save(p_company uuid, p_endpoint text, p_p256dh text, p_auth text, p_hour integer, p_kinds text[])
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_kinds text[];
begin
    perform drillrig.require_push(p_company);
    if p_endpoint is null or p_endpoint !~ '^https://' then return jsonb_build_object('ok', false, 'error', 'This phone did not give a push address.'); end if;
    select coalesce(array_agg(k), array[]::text[]) into v_kinds from unnest(coalesce(p_kinds, array[]::text[])) k
        where k in ('papers', 'service', 'emi', 'payments', 'stock', 'readings');
    insert into drillrig.push_sub as s (company_id, user_id, endpoint, p256dh, auth, send_hour, kinds)
    values (p_company, auth.uid(), p_endpoint, p_p256dh, p_auth, least(greatest(coalesce(p_hour, 8), 0), 23), v_kinds)
    on conflict (endpoint) do update set company_id = excluded.company_id, user_id = excluded.user_id,
        p256dh = excluded.p256dh, auth = excluded.auth, send_hour = excluded.send_hour, kinds = excluded.kinds,
        fails = 0, updated_at = now()
        where s.user_id = auth.uid() or s.auth = excluded.auth;
    if not found then
        return jsonb_build_object('ok', false, 'error', 'Reminders on this phone belong to another sign-in.');
    end if;
    return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.drillrig_push_save(uuid, text, text, text, integer, text[]) from public, anon;
grant execute on function public.drillrig_push_save(uuid, text, text, text, integer, text[]) to authenticated;

commit;
