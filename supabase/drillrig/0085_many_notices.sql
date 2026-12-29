-- 0085 (29 Dec 2026): more than one message from DrillRig at the same time (the app shows them one after the other). A festival wish comes first,
-- then the newest; five at most. drillrig_notice() stays as it is, for phones with an older app. Only reads. Safe to run again. Needs 0063.
begin;

/** [{ id, pic, title, body, from, till, link? }]: the messages for the signed-in person today. */
create or replace function public.drillrig_notices()
returns jsonb language sql stable security definer set search_path = '' as $$
    select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'pic', x.pic, 'title', x.title, 'body', x.body, 'from', x.from_day, 'till', x.till_day)
        || case when x.link is null then '{}'::jsonb else jsonb_build_object('link', x.link) end order by x.wish desc, x.id desc), '[]'::jsonb)
    from (select n.*, n.fest is not null as wish from drillrig.notice n
        where auth.uid() is not null and n.stopped_at is null and drillrig.india_day() between n.from_day and n.till_day
          and (n.who = 'all'
            or (n.who = 'owners' and exists (select 1 from drillrig.member m where m.user_id = auth.uid() and m.role = 'owner' and m.status = 'active'))
            or (n.who in ('quiet', 'me') and auth.uid() = any (n.only_to)))
        order by n.fest is not null desc, n.id desc limit 5) x;
$$;
revoke all on function public.drillrig_notices() from public, anon;
grant execute on function public.drillrig_notices() to authenticated;

commit;
