-- DrillRig 0075: hiding or showing a rig never makes paid days more (owner, 26 Dec 2026). Run after 0067 and 0070.
--
--  * THE HOLE: 0067 kept the MONEY of a rig and counted it again at the price of its new place. Hide two rigs, pay one year for the
--    third as if it was the first, show the two again: 365 days became 1,101. Nobody used it (nobody had paid yet).
--  * NOW each rig keeps two counts of what was paid: its money (as before) and its days. It has the SMALLER one.
--        96 days of a second rig are fewer on the first (its price is higher), and 96 again when it comes back;
--        365 days of a first rig stay 365 on any other place. What is held back is kept (fee_more, fee_spare), so nothing is lost on the way back.
--  * A moved rig gives its days in the same way, and gets back what is left of them.
--  * drillrig_save_rig: 30 free days only for the first rig of a business. Before, each further rig got them after 31 March 2027
--    while no rig was hidden: one more rig every month was a plan for nothing.
--  * rig_json tells the day a rig was hidden (the Rigs page shows it).
-- No date changes when this runs. Safe to run again.

begin;

alter table drillrig.rig add column if not exists fee_more bigint not null default 0;  -- money for more days than it has, in seconds at the price of its place
alter table drillrig.rig add column if not exists fee_spare bigint not null default 0; -- paid days that its money does not reach on this place, in seconds
alter table drillrig.rig_move add column if not exists day_secs bigint;                -- the paid days that went over (secs = their money)
update drillrig.rig_move m set day_secs = m.gave_secs where m.day_secs is null;
alter table drillrig.rig_move alter column day_secs set default 0;
alter table drillrig.rig_move alter column day_secs set not null;

/** The money of a rig's paid days that are left, as seconds at the price of its place. All used up: nothing waits. */
create or replace function drillrig.paid_worth(g drillrig.rig)
returns bigint language sql stable set search_path = '' as $$ select case when drillrig.paid_left(g) > 0 then drillrig.paid_left(g) + g.fee_more else 0 end; $$;
/** The paid days that are left, as they were paid. */
create or replace function drillrig.paid_count(g drillrig.rig)
returns bigint language sql stable set search_path = '' as $$ select case when drillrig.paid_left(g) > 0 then drillrig.paid_left(g) + g.fee_spare else 0 end; $$;

/** The only place that writes paid days: a rig has the smaller of its money (at the price of this place) and its days. Free days before them stay. */
create or replace function drillrig.set_paid(p_rig uuid, p_step integer, p_worth bigint, p_count bigint)
returns void language sql security definer set search_path = '' as $$
    update drillrig.rig g set fee_step = p_step, fee_secs = x.has, fee_more = greatest(p_worth, 0) - x.has, fee_spare = greatest(p_count, 0) - x.has,
        paid_until = case when x.has = x.was then g.paid_until when x.was = 0 then greatest(now(), drillrig.rig_end(g)) + make_interval(secs => x.has)
                          else g.paid_until + make_interval(secs => x.has - x.was) end
    from (select r.id, drillrig.paid_left(r) as was, greatest(least(p_worth, p_count), 0) as has from drillrig.rig r where r.id = p_rig) x
    where g.id = x.id;
$$;

create or replace function drillrig.add_paid(p_rig uuid, p_secs bigint)
returns void language sql security definer set search_path = '' as $$
    select drillrig.set_paid(g.id, g.fee_step, drillrig.paid_worth(g) + p_secs, drillrig.paid_count(g) + p_secs) from drillrig.rig g where g.id = p_rig and p_secs > 0;
$$;

/** After a rig was hidden or shown: a rig on a new place has its money counted at the new price, never more days than were paid. */
create or replace function drillrig.reprice(p_company uuid)
returns void language sql security definer set search_path = '' as $$
    select drillrig.set_paid(g.id, s.step, drillrig.at_price(drillrig.paid_worth(g), g.fee_step, s.step), drillrig.paid_count(g))
        from drillrig.rig g join drillrig.rig_steps(p_company) s on s.id = g.id where g.fee_step <> s.step;
$$;

/** The paid months of one payment on its rigs (0064, 0067). A rig that was hidden meanwhile: on the rig that has its days now. */
create or replace function drillrig.pay_extend(p_company uuid, p_rigs uuid[], p_months integer, p_steps integer[])
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer := 0; r record; v_path uuid[]; e drillrig.rig; v_month bigint; v_secs bigint; v_was bigint;
begin
    perform 1 from drillrig.company c where c.id = p_company for update;
    perform drillrig.reprice(p_company);
    for r in select g.id, coalesce(p_steps[u.i], g.fee_step) as step from unnest(p_rigs) with ordinality u(id, i) join drillrig.rig g on g.id = u.id where g.company_id = p_company order by g.created_at, g.id loop
        v_path := drillrig.move_path(r.id);
        select * into e from drillrig.rig g where g.id = v_path[cardinality(v_path)];
        v_month := extract(epoch from (greatest(now(), drillrig.rig_end(e)) + make_interval(months => p_months)) - greatest(now(), drillrig.rig_end(e)))::bigint;
        v_secs := drillrig.at_price(v_month, r.step, e.fee_step);
        v_was := drillrig.paid_left(e);
        perform drillrig.set_paid(e.id, e.fee_step, drillrig.paid_worth(e) + v_secs, drillrig.paid_count(e) + v_month); -- never more days than were paid for
        select * into e from drillrig.rig g where g.id = e.id;
        update drillrig.rig_move m set gave_secs = m.gave_secs + v_month, moved_secs = m.moved_secs + drillrig.paid_left(e) - v_was, secs = m.secs + drillrig.at_price(v_month, r.step, 1), day_secs = m.day_secs + v_month
            where m.back_at is null and m.from_rig = any(v_path) and m.from_rig <> e.id;
        n := n + 1;
    end loop;
    update drillrig.member m set access_rev = m.access_rev + 1 where m.company_id = p_company; -- phones refresh access
    return n;
end;
$$;

create or replace function public.drillrig_hide_check(p_company uuid, p_rig uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare g drillrig.rig; v_secs bigint; v_worth bigint; v_count bigint; v_from timestamptz; v_step integer;
begin
    perform drillrig.require_owner(p_company);
    select * into g from drillrig.rig x where x.id = p_rig and x.company_id = p_company and x.archived_at is null;
    if not found then raise exception 'rig not found' using errcode = '02000'; end if;
    v_secs := drillrig.paid_left(g); v_worth := drillrig.paid_worth(g); v_count := drillrig.paid_count(g);
    if v_secs > 0 then v_from := drillrig.move_from(p_rig); end if;
    select s.step into v_step from drillrig.rig_steps(p_company) s where s.id = p_rig;
    return jsonb_build_object(
        'days', drillrig.days_of(v_secs),
        'free', drillrig.days_of(floor(extract(epoch from drillrig.rig_end(g) - greatest(now(), g.trial_ends_at)))::bigint - v_secs), -- of a coupon, a friend: they stay
        'from', v_from,
        'pending', (select count(*) from drillrig.payment y where y.company_id = p_company and y.status = 'pending' and p_rig = any(y.rig_ids)),
        'to', drillrig.next_to_end(p_company, p_rig),
        'step', v_step,
        -- Only when the places cost different money: then the popup says why the days are not the same.
        'price', (select jsonb_build_object('steps', to_jsonb(p.month_inr), 'half', drillrig.is_founding(p_company)) from drillrig.plan_settings p where p.id and p.fee_on and p.month_inr[1] > p.month_inr[cardinality(p.month_inr)]),
        -- For each rig that can get the days: gets = days it gets; own = its own paid days now, owns = the same money at its price after this;
        -- after = till when without the days, then = with them; was / step = its place now and after this.
        'rigs', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'till', x.till, 'was', x.was, 'step', x.step, 'own', drillrig.days_of(x.own), 'owns', drillrig.days_of(x.owns), 'gets', drillrig.days_of(x.gets),
                        'after', x.till + make_interval(secs => x.owns - x.own), 'then', greatest(now(), x.till) + make_interval(secs => x.owns - x.own + x.gets)) order by x.step), '[]'::jsonb)
                 from (select y.id, y.name, y.till, y.was, y.step, y.own, least(y.worth, y.cnt) as owns,
                              case when v_from is null then least(y.worth + drillrig.at_price(v_worth, g.fee_step, y.step), y.cnt + v_count) - least(y.worth, y.cnt) else 0 end as gets
                       from (select r.id, r.name, drillrig.rig_end(r) as till, a.step as was, b.step, drillrig.paid_left(r) as own, drillrig.at_price(drillrig.paid_worth(r), r.fee_step, b.step) as worth, drillrig.paid_count(r) as cnt
                             from drillrig.rig r join drillrig.rig_steps(p_company) a on a.id = r.id join drillrig.rig_steps(p_company, p_rig) b on b.id = r.id) y) x));
end;
$$;

create or replace function public.drillrig_archive_rig(p_company uuid, p_rig uuid, p_archived boolean, p_to uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare g drillrig.rig; e drillrig.rig; v_to uuid := p_to; v_gave bigint := 0; v_got bigint := 0; v_base bigint := 0; v_worth bigint := 0; v_count bigint := 0; v_was bigint; v_path uuid[];
begin
    perform drillrig.require_owner(p_company);
    perform 1 from drillrig.company c where c.id = p_company for update; -- one after the other: a day never counts twice
    if p_archived and (select count(*) from drillrig.rig x where x.company_id = p_company and x.archived_at is null and x.id <> p_rig) = 0 then
        raise exception 'keep at least one rig' using errcode = '22023';
    end if;
    perform drillrig.reprice(p_company);
    select * into g from drillrig.rig x where x.id = p_rig and x.company_id = p_company;
    if not found then raise exception 'rig not found' using errcode = '02000'; end if;

    if p_archived and g.archived_at is null then
        if v_to is null then v_to := drillrig.next_to_end(p_company, p_rig);
        elsif not exists (select 1 from drillrig.rig x where x.id = v_to and x.company_id = p_company and x.archived_at is null and x.id <> p_rig) then
            raise exception 'Choose a rig that is in use for the paid days' using errcode = '22023';
        end if;
        if drillrig.move_from(p_rig) is null then
            v_gave := drillrig.paid_left(g); v_worth := drillrig.paid_worth(g); v_count := drillrig.paid_count(g);
            perform drillrig.set_paid(p_rig, g.fee_step, 0, 0);
            insert into drillrig.rig_move (company_id, from_rig, to_rig, gave_secs, secs, day_secs) values (p_company, p_rig, v_to, v_gave, drillrig.at_price(v_worth, g.fee_step, 1), v_count);
        end if;
        update drillrig.rig x set archived_at = now() where x.id = p_rig;
        perform drillrig.reprice(p_company); -- the rigs after it move up one place
        if v_gave > 0 then
            select * into e from drillrig.rig x where x.id = v_to; v_was := drillrig.paid_left(e);
            perform drillrig.set_paid(v_to, e.fee_step, drillrig.paid_worth(e) + drillrig.at_price(v_worth, g.fee_step, e.fee_step), drillrig.paid_count(e) + v_count);
            select drillrig.paid_left(x) - v_was into v_got from drillrig.rig x where x.id = v_to;
            update drillrig.rig_move m set moved_secs = v_got where m.from_rig = p_rig and m.back_at is null;
        end if;
    elsif not p_archived and g.archived_at is not null then
        v_path := drillrig.move_path(p_rig); v_to := v_path[cardinality(v_path)];
        if v_to <> p_rig then
            select * into e from drillrig.rig x where x.id = v_to;
            -- What is left: never more than went over, never the days the other rig paid for itself.
            select least(drillrig.at_price(drillrig.paid_worth(e), e.fee_step, 1), min(m.secs)), least(drillrig.paid_count(e), min(m.day_secs)) into v_base, v_count from drillrig.rig_move m where m.back_at is null and m.from_rig = any(v_path) and m.from_rig <> v_to;
            v_worth := least(drillrig.at_price(v_base, 1, e.fee_step), drillrig.paid_worth(e)); v_was := drillrig.paid_left(e);
            if v_worth > 0 and v_count > 0 then
                perform drillrig.set_paid(v_to, e.fee_step, drillrig.paid_worth(e) - v_worth, drillrig.paid_count(e) - v_count);
                select v_was - drillrig.paid_left(x) into v_gave from drillrig.rig x where x.id = v_to;
            else v_worth := 0; v_count := 0; end if;
        end if;
        update drillrig.rig x set archived_at = null where x.id = p_rig;
        perform drillrig.reprice(p_company); -- it has its old place again
        if v_to <> p_rig then
            select * into g from drillrig.rig x where x.id = p_rig; v_was := drillrig.paid_left(g);
            perform drillrig.set_paid(p_rig, g.fee_step, drillrig.paid_worth(g) + drillrig.at_price(v_worth, e.fee_step, g.fee_step), drillrig.paid_count(g) + v_count);
            select drillrig.paid_left(x) - v_was into v_got from drillrig.rig x where x.id = p_rig;
            update drillrig.rig_move m set secs = greatest(m.secs - v_base, 0), day_secs = greatest(m.day_secs - v_count, 0), back_gave = case when m.from_rig = p_rig then v_gave else m.back_gave end, back_secs = case when m.from_rig = p_rig then v_got else m.back_secs end,
                    back_at = case when m.from_rig = p_rig then now() end
                where m.back_at is null and m.from_rig = any(v_path) and m.from_rig <> v_to;
        end if;
    end if;
    update drillrig.member m set access_rev = m.access_rev + 1 where m.company_id = p_company; -- the other phones too
    select * into g from drillrig.rig x where x.id = p_rig;
    -- days = what the hidden rig gave or got back, others = the rigs in use: the app shows their new dates at once.
    return drillrig.rig_json(g) || jsonb_build_object('days', drillrig.days_of(case when p_archived then v_gave else v_got end), 'got', drillrig.days_of(v_got),
        'others', (select coalesce(jsonb_agg(drillrig.rig_json(x) order by x.created_at, x.id), '[]'::jsonb) from drillrig.rig x where x.company_id = p_company and x.archived_at is null and x.id <> p_rig));
end;
$$;

CREATE OR REPLACE FUNCTION public.drillrig_save_rig(p_company uuid, p_rig uuid, p_name text, p_prefix text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
    v_prefix text := upper(trim(coalesce(p_prefix, '')));
    v_rig drillrig.rig;
begin
    perform drillrig.require_owner(p_company);
    if v_prefix !~ '^[A-Z0-9]{1,6}$' then
        raise exception 'bill prefix must be 1-6 letters or numbers' using errcode = '22023';
    end if;
    if length(trim(coalesce(p_name, ''))) not between 1 and 60 then
        raise exception 'rig name must be 1-60 characters' using errcode = '22023';
    end if;
    -- A hidden rig keeps its letters: its bills are still in the bill book, and it can be shown again.
    if exists (select 1 from drillrig.rig r where r.company_id = p_company and r.bill_prefix = v_prefix
               and r.id is distinct from p_rig) then
        raise exception 'another rig already uses prefix %', v_prefix using errcode = '23505';
    end if;

    if p_rig is null then
        if (select count(*) from drillrig.rig r where r.company_id = p_company) >= 50 then
            raise exception 'too many rigs' using errcode = '54000';
        end if;
        insert into drillrig.rig (company_id, name, bill_prefix, created_by)
        values (p_company, trim(p_name), v_prefix, auth.uid())
        returning * into v_rig;
        -- Free days are for a new business, not for every further rig (else a rig added each month is a plan for nothing).
        -- Till 31 March 2027 all rigs are free; after it a further rig starts when it is paid.
        if exists (select 1 from drillrig.rig r where r.company_id = p_company and r.id <> v_rig.id) then
            update drillrig.rig set trial_ends_at = greatest(now(), '2027-03-31 18:29:59+00'::timestamptz) where id = v_rig.id returning * into v_rig;
        end if;
    else
        update drillrig.rig set name = trim(p_name), bill_prefix = v_prefix
        where id = p_rig and company_id = p_company
        returning * into v_rig;
        if not found then raise exception 'rig not found' using errcode = '02000'; end if;
    end if;
    return drillrig.rig_json(v_rig);
end;
$function$;

create or replace function drillrig.rig_json(r drillrig.rig)
returns jsonb language sql stable set search_path = '' as $$
    select jsonb_build_object(
        'id', r.id, 'name', r.name, 'bill_prefix', r.bill_prefix, 'color', r.color,
        'trial_ends_at', r.trial_ends_at, 'paid_until', r.paid_until,
        'archived', r.archived_at is not null, 'archived_at', r.archived_at,
        'active', r.archived_at is null and now() < greatest(r.trial_ends_at, coalesce(r.paid_until, '-infinity'::timestamptz))
    );
$$;

revoke all on function drillrig.paid_worth(drillrig.rig), drillrig.paid_count(drillrig.rig), drillrig.set_paid(uuid, integer, bigint, bigint), drillrig.add_paid(uuid, bigint), drillrig.reprice(uuid) from public, anon, authenticated;

commit;
