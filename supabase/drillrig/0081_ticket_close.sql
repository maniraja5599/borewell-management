-- 0081 (29 Dec 2026): a person closes their own help ticket (Menu > Support > My tickets > Close this ticket).
-- Safe to run again. Needs 0056. Writing in a closed ticket opens it again (drillrig_ticket_more, as before).
begin;

/** My own ticket is closed, answered or not. A second tap changes nothing. No phone message: the super admin sees it under Done. */
create or replace function public.drillrig_ticket_close(p_id bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare t drillrig.ticket;
begin
    if auth.uid() is null then raise exception 'Sign in first.'; end if;
    select * into t from drillrig.ticket where id = p_id and user_id = auth.uid() for update;
    if not found then raise exception 'This ticket is not there any more.'; end if;
    if t.state = 'done' then return jsonb_build_object('ok', true, 'again', true); end if;
    insert into drillrig.ticket_say (ticket_id, text) values (p_id, 'I closed this ticket.');
    update drillrig.ticket set state = 'done', last_at = now(), last_admin = false, seen_at = null where id = p_id;
    return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.drillrig_ticket_close(bigint) from public, anon;
grant execute on function public.drillrig_ticket_close(bigint) to authenticated;

commit;
