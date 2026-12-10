-- 0029 (10 Dec 2026): Supabase security check "Public can execute SECURITY DEFINER function".
-- Shared borewell-dev DB (Flutter app + DrillRig). Nothing either app calls loses access:
--  * app_seed_new_owner had no caller check; only an admin runs it from the SQL editor.
--  * Trigger / event-trigger functions still fire; nobody calls them through the API.
--  * Invite / platform-user / bill-number functions already refuse callers who are not
--    signed in; signed-in users keep them.
--  * app_writable_owner_id / app_owner_for_auth_user are NOT touched: the Flutter tables'
--    RLS policies call them for every role.
-- These are the Flutter app's functions: a database without them (the SQL tests) skips them.

do $$
declare
    f text;
begin
    foreach f in array array[
        'public.app_seed_new_owner(uuid, uuid)',
        'public.app_invite_if_already_employed()',
        'public.app_log_edit()',
        'public.app_post_casing_consumption()',
        'public.app_post_diesel_consumption()',
        'public.app_seed_bore_sizes()',
        'public.app_sync_water_found()',
        'public.rls_auto_enable()'
    ] loop
        if to_regprocedure(f) is not null then
            execute format('revoke execute on function %s from public, anon, authenticated', f);
        end if;
    end loop;

    foreach f in array array[
        'public.app_accept_membership(uuid)',
        'public.app_decline_membership(uuid)',
        'public.app_pending_memberships()',
        'public.app_platform_user_for_caller()',
        'public.app_allocate_document_number(uuid)'
    ] loop
        if to_regprocedure(f) is not null then
            execute format('revoke execute on function %s from public, anon', f);
            execute format('grant execute on function %s to authenticated', f);
        end if;
    end loop;
end $$;
