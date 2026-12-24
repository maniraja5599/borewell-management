-- DrillRig, 0057: which Help topic the person opened before sending a ticket (owner, 24 Dec 2026).
-- Support > Write to us shows Help topics that fit while typing. When one was opened and the message is sent all the
-- same, the topic's short id (for example "whatsapp") goes with the ticket, so the super admin does not say it again.
-- Needs 0056. Safe to run again. The app works before and after it.

begin;

alter table drillrig.ticket add column if not exists help text;

/** p: { kind, text, page, version, os, company, help }. Returns { ok, id }. */
create or replace function public.drillrig_ticket_send(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_text text; v_kind text := p->>'kind'; v_co uuid; v_id bigint;
begin
    if v_uid is null then raise exception 'Sign in first.'; end if;
    if v_kind is null or v_kind not in ('problem', 'idea', 'question') then raise exception 'Choose Problem, Idea or Question.'; end if;
    v_text := drillrig.ticket_text(p->>'text');
    perform pg_advisory_xact_lock(hashtext('drillrig.ticket' || v_uid::text)); -- two quick taps go one after the other
    -- The answer to the phone got lost (weak signal) and the person taps Send again: the same ticket.
    select t.id into v_id from drillrig.ticket t
    where t.user_id = v_uid and t.kind = v_kind and t.made_at > now() - interval '1 day'
      and (select s.text from drillrig.ticket_say s where s.ticket_id = t.id order by s.id limit 1) = v_text
    order by t.id desc limit 1;
    if v_id is not null then return jsonb_build_object('ok', true, 'id', v_id, 'again', true); end if;
    if (select count(*) from drillrig.ticket t where t.user_id = v_uid and (t.made_at at time zone 'Asia/Kolkata')::date = drillrig.india_day()) >= 5 then
        raise exception 'You sent 5 today. Write more in one of them, or message us on WhatsApp.';
    end if;
    -- The business open on the phone, only when this person works there.
    select m.company_id into v_co from drillrig.member m
    where m.user_id = v_uid and m.status = 'active'
    order by (m.company_id::text = p->>'company') desc nulls last, (m.role = 'owner') desc, m.created_at limit 1;
    insert into drillrig.ticket (user_id, company_id, kind, page, version, os, help)
    values (v_uid, v_co, v_kind, left(coalesce(p->>'page', ''), 40), left(coalesce(p->>'version', ''), 20), left(coalesce(p->>'os', ''), 30), nullif(left(coalesce(p->>'help', ''), 40), ''))
    returning id into v_id;
    insert into drillrig.ticket_say (ticket_id, text) values (v_id, v_text);
    perform drillrig.ticket_tell_admin(v_id, 'new');
    return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

create or replace function drillrig.ticket_row(t drillrig.ticket)
returns jsonb language sql stable security definer set search_path = '' as $$
    select jsonb_build_object('id', t.id, 'kind', t.kind, 'state', t.state, 'made_at', t.made_at, 'last_at', t.last_at, 'answered', t.last_admin, 'ok', t.ok,
        'page', t.page, 'version', t.version, 'os', t.os, 'help', t.help, 'company_id', t.company_id,
        'business', coalesce((select c.name from drillrig.company c where c.id = t.company_id), 'No business yet'),
        'name', (select coalesce(nullif(u.raw_user_meta_data->>'full_name', ''), split_part(u.email, '@', 1)) from auth.users u where u.id = t.user_id),
        'role', (select m.role from drillrig.member m where m.company_id = t.company_id and m.user_id = t.user_id and m.status = 'active'),
        'text', (select s.text from drillrig.ticket_say s where s.ticket_id = t.id order by s.id limit 1));
$$;

-- Rights stay as in 0056 ("create or replace" keeps them); said again so that this file is enough by itself.
revoke all on function public.drillrig_ticket_send(jsonb) from public, anon;
grant execute on function public.drillrig_ticket_send(jsonb) to authenticated;
revoke all on function drillrig.ticket_row(drillrig.ticket) from public, anon, authenticated;

commit;
