-- DrillRig 0093: "Services we use" in the super admin (owner, 30 Dec 2026): what the app stands on, on which mail each one is, the next date.
--  drillrig.service                 one row = one service. The mails are only here: this file and the whole repo are public, so none is written below.
--  drillrig_admin_services()        the list
--  drillrig_admin_service_save(p)   change one, or add one (no id)
--  drillrig_admin_service_delete(id)
-- Never a password or a key: only WHERE a key is kept. A text that looks like a key is refused.
-- New things only; no table of bills, money or people changes. Safe to run again: what was typed stays.
begin;

create table if not exists drillrig.service (
    id         text primary key check (id ~ '^[a-z0-9-]{2,40}$'),
    grp        text not null check (length(grp) between 1 and 40),
    name       text not null check (length(name) between 1 and 60),
    what       text not null default '' check (length(what) <= 120),
    stops      text not null default '' check (length(stops) <= 200),
    url        text not null default '' check (url = '' or (url ~ '^https://[^\s<>"'']+$' and length(url) <= 300)),
    mail       text not null default '' check (length(mail) <= 120),
    plan       text not null default '' check (length(plan) <= 60),
    pays       text not null default '' check (length(pays) <= 60),
    project    text not null default '' check (length(project) <= 80),
    key_place  text not null default '' check (length(key_place) <= 160),
    next_on    date,
    next_what  text not null default '' check (length(next_what) <= 120),
    note       text not null default '' check (length(note) <= 500),
    sort       integer not null default 500,
    updated_at timestamptz not null default now()
);
alter table drillrig.service enable row level security; -- no policies: only through the functions below
revoke all on drillrig.service from public, anon, authenticated;

create or replace function public.drillrig_admin_services()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
    perform drillrig.require_admin();
    return (select coalesce(jsonb_agg(to_jsonb(s) order by s.sort, s.name), '[]'::jsonb) from drillrig.service s);
end;
$$;

create or replace function public.drillrig_admin_service_save(p jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
    v_id text := nullif(trim(p->>'id'), '');
    v_new boolean := v_id is null;
    v_name text := trim(coalesce(p->>'name', ''));
    v_url text := trim(coalesce(p->>'url', ''));
    v_mail text := lower(trim(coalesce(p->>'mail', '')));
    v_day text := trim(coalesce(p->>'next_on', ''));
    v_date date;
    v_all text;
begin
    perform drillrig.require_admin();
    if jsonb_typeof(p) is distinct from 'object' then raise exception 'Nothing to save.'; end if;
    if v_name = '' then raise exception 'Type the name of the service.'; end if;
    if v_mail <> '' and v_mail !~ '^[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}$' then raise exception 'That mail does not look right.'; end if;
    if v_url <> '' and v_url !~ '^https://[^\s<>"'']+$' then raise exception 'The address must start with https://'; end if;
    if v_day <> '' then
        begin v_date := v_day::date; exception when others then raise exception 'That date does not look right.'; end;
    end if;
    select string_agg(x.value, ' ') into v_all from jsonb_each_text(p) x;
    if v_all ~ '(AIza[0-9A-Za-z_-]{20}|\msk[-_][0-9A-Za-z_-]{16}|\mgh[opsu]_[0-9A-Za-z]{16}|github_pat_|\meyJ[0-9A-Za-z_-]{16}|\msb[p]?_[0-9A-Za-z_]{16}|GOCSPX-|\mAQ\.[0-9A-Za-z_-]{20}|BEGIN [A-Z ]*PRIVATE KEY)' then
        raise exception 'That looks like a key. Write only where the key is kept.';
    end if;
    if v_new then
        if (select count(*) from drillrig.service) >= 100 then raise exception 'There are already 100 services.'; end if;
        v_id := trim(both '-' from left(regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g'), 24)) || '-' || substr(md5(random()::text || clock_timestamp()::text), 1, 6);
        v_id := trim(both '-' from v_id);
        insert into drillrig.service (id, grp, name) values (v_id, 'Other', left(v_name, 60));
    end if;
    -- A field that was not sent stays as it is.
    update drillrig.service s set
        name = v_name,
        grp = coalesce(nullif(trim(p->>'grp'), ''), s.grp),
        what = coalesce(trim(p->>'what'), s.what), stops = coalesce(trim(p->>'stops'), s.stops),
        url = case when p ? 'url' then v_url else s.url end, mail = case when p ? 'mail' then v_mail else s.mail end,
        plan = coalesce(trim(p->>'plan'), s.plan), pays = coalesce(trim(p->>'pays'), s.pays), project = coalesce(trim(p->>'project'), s.project),
        key_place = coalesce(trim(p->>'key_place'), s.key_place), next_on = case when p ? 'next_on' then v_date else s.next_on end,
        next_what = coalesce(trim(p->>'next_what'), s.next_what), note = coalesce(trim(p->>'note'), s.note), updated_at = now()
    where s.id = v_id;
    if not found then raise exception 'This service is not in the list any more.'; end if;
    perform drillrig.admin_note(case when v_new then 'service_add' else 'service_change' end, null, v_name, null); -- which one, never the mail
    return v_id;
exception when check_violation then raise exception 'One of the texts is too long.';
end;
$$;

create or replace function public.drillrig_admin_service_delete(p_id text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_name text;
begin
    perform drillrig.require_admin();
    delete from drillrig.service s where s.id = p_id returning s.name into v_name;
    if v_name is not null then perform drillrig.admin_note('service_delete', null, v_name, null); end if;
end;
$$;

revoke all on function public.drillrig_admin_services() from public, anon;
revoke all on function public.drillrig_admin_service_save(jsonb) from public, anon;
revoke all on function public.drillrig_admin_service_delete(text) from public, anon;
grant execute on function public.drillrig_admin_services() to authenticated;
grant execute on function public.drillrig_admin_service_save(jsonb) to authenticated;
grant execute on function public.drillrig_admin_service_delete(text) to authenticated;

-- The first list, only into an empty table, so that one that was deleted does not come back.
insert into drillrig.service (id, grp, name, what, stops, url, project, key_place, sort)
select v.* from (values
    ('dynadot', 'App and data', 'Dynadot', 'The name drillrig.in', 'Not renewed: the name is lost and the app does not open.', 'https://www.dynadot.com/account/', 'drillrig.in', '', 10),
    ('github', 'App and data', 'GitHub', 'The code, the website, the nightly backup', 'The app does not open and no new version can go out.', 'https://github.com/maniraja5599/borewell-management', 'borewell-management', 'GitHub secrets: BACKUP_PASSPHRASE, SUPABASE_DB_URL', 20),
    ('supabase', 'App and data', 'Supabase', 'All data, sign-in and our server', 'No sign-in and no sync. Bills on the phones stay.', 'https://supabase.com/dashboard/projects', 'borewell-dev', 'Supabase > Edge Functions > Secrets', 30),
    ('google-sign-in', 'App and data', 'Google sign-in', 'The "Continue with Google" button', 'Nobody new can sign in.', 'https://console.cloud.google.com/auth/clients', 'DrillRig Web', '', 40),
    ('google-drive', 'App and data', 'Google Drive', 'Second copy of the nightly backup', 'Only the copy on GitHub is left.', 'https://drive.google.com/drive/', 'DrillRig backups', '', 50),
    ('google-ai-studio', 'Chittu', 'Google AI Studio', 'Chittu hears: a spoken question becomes words', 'Speaking to Chittu does not work on an iPhone. Typing works.', 'https://aistudio.google.com/', '', 'Supabase secrets: GEMINI_API_KEY', 60),
    ('google-cloud', 'Chittu', 'Google Cloud', 'Chittu speaks with a human voice', 'Chittu speaks with the voice of the phone.', 'https://console.cloud.google.com/billing', 'DrillRig Voice', 'Supabase secrets: GOOGLE_TTS_KEY', 70),
    ('play-console', 'Play Store and visitors', 'Play Console', 'The Android app and its testers', 'No new Android version. The app on the phones goes on.', 'https://play.google.com/console', 'Drill Rig', '', 80),
    ('search-console', 'Play Store and visitors', 'Search Console', 'How drillrig.in shows in Google', 'Nothing in the app stops.', 'https://search.google.com/search-console', 'drillrig.in', '', 90),
    ('google-analytics', 'Play Store and visitors', 'Google Analytics', 'Counts visits and screens', 'Nothing in the app stops.', 'https://analytics.google.com/', '', '', 100),
    ('youtube', 'Videos and posts', 'YouTube', 'The videos', 'Nothing in the app stops.', 'https://studio.youtube.com/', 'Anjaneya Borewells', '', 110),
    ('facebook', 'Videos and posts', 'Facebook', 'Page and group posts', 'Nothing in the app stops.', 'https://business.facebook.com/', 'Anjaneya Borewells', '', 120),
    ('instagram', 'Videos and posts', 'Instagram', 'Reels and stories', 'Nothing in the app stops.', 'https://www.instagram.com/', 'Anjaneya Borewells', '', 130),
    ('claude', 'Making the app', 'Claude', 'Makes and checks the app', 'No new work. The app goes on.', 'https://claude.ai/', '', '', 140),
    ('antigravity', 'Making the app', 'Antigravity', 'Second helper, drafts and looking things up', 'Nothing in the app stops.', 'https://antigravity.google/', '', '', 150)
) v(id, grp, name, what, stops, url, project, key_place, sort)
where not exists (select 1 from drillrig.service);

commit;
