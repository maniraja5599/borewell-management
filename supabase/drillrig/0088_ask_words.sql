-- DrillRig 0088: Chittu learns for everybody (owner, 29 Dec 2026: "what is useful for all goes to all by itself, but never anything wrong").
--  drillrig.ask_word            one row = one business said what one new word means (only the word as it sounds, and which question)
--  drillrig_ask_teach(w, id)    a phone sends one word. Never the sentence, a name, a village, a number or an amount.
--  drillrig_ask_words()         the words every phone may use: at least 3 businesses said the same and nobody said something else.
-- Who taught a word is never given out. A word of one business stays there, so a name typed by mistake reaches nobody.
-- New things only; no table of bills, money or people changes. Safe to run again.
begin;

create table if not exists drillrig.ask_word (
    word        text not null check (word ~ '^[a-z]{4,24}$'),
    company_id  uuid not null references drillrig.company(id) on delete cascade,
    means       text not null check (means ~ '^[a-z]{2,12}$'),
    at          timestamptz not null default now(),
    primary key (word, company_id)
);
create index if not exists ask_word_company_idx on drillrig.ask_word (company_id, at);
alter table drillrig.ask_word enable row level security; -- no policies: only through the functions below
revoke all on drillrig.ask_word from public, anon, authenticated;

create or replace function public.drillrig_ask_teach(p_word text, p_means text)
returns void language plpgsql security definer set search_path = '' as $$
declare
    v_company uuid;
begin
    if auth.uid() is null or coalesce(p_word, '') !~ '^[a-z]{4,24}$' or coalesce(p_means, '') !~ '^[a-z]{2,12}$' then return; end if;
    -- one business, one voice: however many of its people teach it
    select m.company_id into v_company from drillrig.member m where m.user_id = auth.uid() and m.status = 'active' order by m.created_at limit 1;
    if v_company is null then return; end if;
    if (select count(*) from drillrig.ask_word w where w.company_id = v_company and w.at > now() - interval '1 day') >= 30 then return; end if;
    insert into drillrig.ask_word as w (word, company_id, means) values (p_word, v_company, p_means)
    on conflict (word, company_id) do update set means = excluded.means, at = now();
end;
$$;

create or replace function public.drillrig_ask_words()
returns jsonb language sql stable security definer set search_path = '' as $$
    select coalesce(jsonb_agg(jsonb_build_object('w', x.word, 'id', x.means) order by x.word), '[]'::jsonb)
    from (select w.word, min(w.means) means from drillrig.ask_word w
          where auth.uid() is not null
          group by w.word having count(*) >= 3 and count(distinct w.means) = 1
          order by count(*) desc, w.word limit 500) x;
$$;

revoke all on function public.drillrig_ask_teach(text, text) from public, anon;
revoke all on function public.drillrig_ask_words() from public, anon;
grant execute on function public.drillrig_ask_teach(text, text) to authenticated;
grant execute on function public.drillrig_ask_words() to authenticated;

commit;
