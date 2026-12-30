-- DrillRig 0089: how often a question is written down by Google (owner, 30 Dec 2026: Chittu hears on iPhone too).
--  drillrig.hear_use          one row = one person, one day, how many times. Not the voice, not the words.
--  drillrig.hear_take(user)   called by the server function drillrig-hear before it asks Google: 'ok', 'full' or 'sign'.
-- Google's free limit is 300 a day for the whole app, counted from midnight in California; one person gets 40 of them.
-- New things only; no table of bills, money or people changes. Safe to run again.
begin;

create table if not exists drillrig.hear_use (
    day      date not null,
    user_id  uuid not null references auth.users(id) on delete cascade,
    n        integer not null default 0 check (n >= 0),
    primary key (day, user_id)
);
alter table drillrig.hear_use enable row level security; -- no policies: only the server reads and writes it
revoke all on drillrig.hear_use from public, anon, authenticated;

create or replace function drillrig.hear_take(p_user uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
    v_day date := (now() at time zone 'America/Los_Angeles')::date;
    v_mine integer;
begin
    if p_user is null or not exists (select 1 from drillrig.member m where m.user_id = p_user and m.status = 'active') then return 'sign'; end if;
    perform pg_advisory_xact_lock(hashtext('drillrig.hear_use')); -- two at the same moment are counted one after the other
    if (select coalesce(sum(h.n), 0) from drillrig.hear_use h where h.day = v_day) >= 290 then return 'full'; end if;
    select h.n into v_mine from drillrig.hear_use h where h.day = v_day and h.user_id = p_user;
    if coalesce(v_mine, 0) >= 40 then return 'full'; end if;
    insert into drillrig.hear_use as h (day, user_id, n) values (v_day, p_user, 1)
    on conflict (day, user_id) do update set n = h.n + 1;
    delete from drillrig.hear_use h where h.day < v_day - 90;
    return 'ok';
end;
$$;
revoke all on function drillrig.hear_take(uuid) from public, anon, authenticated;

commit;
