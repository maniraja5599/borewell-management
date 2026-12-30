-- DrillRig 0092: how much of Chittu's answers Google says aloud (owner, 30 Dec 2026: a human voice, inside Google's free part).
--  drillrig.say_use                 one row = one person, one day: how many answers, how many letters. Never the words.
--  drillrig.say_take(user, letters) called by the server function drillrig-say before it asks Google: 'ok', 'full' or 'sign'.
-- Google's free part is 1,000,000 letters a month (Chirp 3 HD), counted by the month of California. Our own stop is 900,000, so there is
-- never a bill; after it the phone's own voice speaks. One person: 60 answers and 9,000 letters a day.
-- New things only; no table of bills, money or people changes. Safe to run again.
begin;

create table if not exists drillrig.say_use (
    day      date not null,
    user_id  uuid not null references auth.users(id) on delete cascade,
    n        integer not null default 0 check (n >= 0),
    letters  integer not null default 0 check (letters >= 0),
    primary key (day, user_id)
);
alter table drillrig.say_use enable row level security; -- no policies: only the server reads and writes it
revoke all on drillrig.say_use from public, anon, authenticated;

create or replace function drillrig.say_take(p_user uuid, p_letters integer)
returns text language plpgsql security definer set search_path = '' as $$
declare
    v_day date := (now() at time zone 'America/Los_Angeles')::date;
    v_n integer; v_letters integer;
begin
    if p_user is null or not exists (select 1 from drillrig.member m where m.user_id = p_user and m.status = 'active') then return 'sign'; end if;
    if p_letters is null or p_letters not between 1 and 600 then return 'none'; end if;
    perform pg_advisory_xact_lock(hashtext('drillrig.say_use')); -- two at the same moment are counted one after the other
    if (select coalesce(sum(s.letters), 0) from drillrig.say_use s where s.day >= date_trunc('month', v_day)::date) + p_letters > 900000 then return 'full'; end if;
    select s.n, s.letters into v_n, v_letters from drillrig.say_use s where s.day = v_day and s.user_id = p_user;
    if coalesce(v_n, 0) >= 60 or coalesce(v_letters, 0) + p_letters > 9000 then return 'full'; end if;
    insert into drillrig.say_use as s (day, user_id, n, letters) values (v_day, p_user, 1, p_letters)
    on conflict (day, user_id) do update set n = s.n + 1, letters = s.letters + excluded.letters;
    delete from drillrig.say_use s where s.day < v_day - 120;
    return 'ok';
end;
$$;
revoke all on function drillrig.say_take(uuid, integer) from public, anon, authenticated;

commit;
