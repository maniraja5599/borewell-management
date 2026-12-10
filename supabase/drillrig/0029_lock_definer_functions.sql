-- 0029 (10 Dec 2026): Supabase security check "Public can execute SECURITY DEFINER function".
-- Shared borewell-dev DB (Flutter app + DrillRig). Nothing either app calls loses access:
--  * app_seed_new_owner had no caller check; only an admin runs it from the SQL editor.
--  * Trigger / event-trigger functions still fire; nobody calls them through the API.
--  * Invite / platform-user / bill-number functions already refuse callers who are not
--    signed in; signed-in users keep them.
--  * app_writable_owner_id / app_owner_for_auth_user are NOT touched: the Flutter tables'
--    RLS policies call them for every role.

revoke execute on function public.app_seed_new_owner(uuid, uuid) from public, anon, authenticated;

revoke execute on function public.app_invite_if_already_employed() from public, anon, authenticated;
revoke execute on function public.app_log_edit()                  from public, anon, authenticated;
revoke execute on function public.app_post_casing_consumption()   from public, anon, authenticated;
revoke execute on function public.app_post_diesel_consumption()   from public, anon, authenticated;
revoke execute on function public.app_seed_bore_sizes()           from public, anon, authenticated;
revoke execute on function public.app_sync_water_found()          from public, anon, authenticated;
revoke execute on function public.rls_auto_enable()               from public, anon, authenticated;

revoke execute on function public.app_accept_membership(uuid)        from public, anon;
revoke execute on function public.app_decline_membership(uuid)       from public, anon;
revoke execute on function public.app_pending_memberships()          from public, anon;
revoke execute on function public.app_platform_user_for_caller()     from public, anon;
revoke execute on function public.app_allocate_document_number(uuid) from public, anon;
grant  execute on function public.app_accept_membership(uuid)        to authenticated;
grant  execute on function public.app_decline_membership(uuid)       to authenticated;
grant  execute on function public.app_pending_memberships()          to authenticated;
grant  execute on function public.app_platform_user_for_caller()     to authenticated;
grant  execute on function public.app_allocate_document_number(uuid) to authenticated;
