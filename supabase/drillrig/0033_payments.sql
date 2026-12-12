-- DrillRig 0033: owners pay for rigs by UPI; the admin checks the UTR and confirms (owner picked
-- option A on the canvas, 13 Dec 2026; UPI 8300030123@ybl).
-- drillrig.payment: one row per "I have paid" — which rigs, how many months, amount, 12-digit UTR.
--   drillrig_submit_payment(...)   owner only; one pending row per UTR
--   drillrig_my_payments(company)  owner only; their last 20
--   drillrig_admin_payments(status)       admin; newest first, with business and rig names
--   drillrig_admin_confirm_payment(id, ok, note)  admin; ok = each rig's paid_until moves forward by
--       the months, starting from the later of now / trial end / paid till (so never inside the
--       free period); not ok = rejected. Both written to the admin log. A row is decided once.
-- The server stores the amount the owner says they paid; the price itself lives in the app
-- (src/config/plans.js). Safe to run again.

begin;

create table if not exists drillrig.payment (
    id           bigint generated always as identity primary key,
    company_id   uuid not null references drillrig.company(id) on delete cascade,
    rig_ids      uuid[] not null,
    months       integer not null check (months between 1 and 24),
    amount       integer not null check (amount between 1 and 10000000),
    utr          text not null check (utr ~ '^[0-9]{12}$'),
    status       text not null default 'pending' check (status in ('pending', 'confirmed', 'rejected')),
    note         text,
    created_by   uuid not null,
    created_at   timestamptz not null default now(),
    decided_at   timestamptz,
    decided_by   uuid
);
create unique index if not exists payment_utr_once on drillrig.payment (utr) where status <> 'rejected';
create index if not exists payment_company on drillrig.payment (company_id, created_at desc);
alter table drillrig.payment enable row level security; -- only the functions below read or write it
revoke all on drillrig.payment from public, anon, authenticated;

create or replace function public.drillrig_submit_payment(p_company uuid, p_rigs uuid[], p_months integer, p_amount integer, p_utr text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_utr text := regexp_replace(coalesce(p_utr, ''), '\s', '', 'g'); v_id bigint; v_bad integer;
begin
    perform drillrig.require_owner(p_company);
    if v_utr !~ '^[0-9]{12}$' then return jsonb_build_object('ok', false, 'error', 'The UTR is the 12-digit number on the payment. Check it.'); end if;
    if p_months is null or p_months < 1 or p_months > 24 then return jsonb_build_object('ok', false, 'error', 'Choose how many months.'); end if;
    if p_amount is null or p_amount < 1 or p_amount > 10000000 then return jsonb_build_object('ok', false, 'error', 'Enter the amount you paid.'); end if;
    if coalesce(cardinality(p_rigs), 0) = 0 then return jsonb_build_object('ok', false, 'error', 'Choose the rigs.'); end if;
    select count(*) into v_bad from unnest(p_rigs) r
        where not exists (select 1 from drillrig.rig g where g.id = r and g.company_id = p_company and g.archived_at is null);
    if v_bad > 0 then return jsonb_build_object('ok', false, 'error', 'One of these rigs is not in your business.'); end if;
    if exists (select 1 from drillrig.payment where utr = v_utr and status <> 'rejected') then
        return jsonb_build_object('ok', false, 'error', 'This UTR was already sent. We will check it soon.');
    end if;
    insert into drillrig.payment (company_id, rig_ids, months, amount, utr, created_by)
    values (p_company, (select array_agg(distinct r) from unnest(p_rigs) r), p_months, p_amount, v_utr, auth.uid())
    returning id into v_id;
    return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

create or replace function public.drillrig_my_payments(p_company uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
    perform drillrig.require_owner(p_company);
    return coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'rig_ids', p.rig_ids, 'months', p.months, 'amount', p.amount, 'utr', p.utr,
            'status', p.status, 'note', p.note, 'created_at', p.created_at, 'decided_at', p.decided_at) order by p.created_at desc)
        from (select * from drillrig.payment where company_id = p_company order by created_at desc limit 20) p), '[]'::jsonb);
end;
$$;

create or replace function public.drillrig_admin_payments(p_status text default 'pending')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
    perform drillrig.require_admin();
    return coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'company_id', p.company_id, 'company_name', c.name,
            'rigs', (select jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'paid_until', g.paid_until, 'trial_ends_at', g.trial_ends_at))
                     from drillrig.rig g where g.id = any(p.rig_ids)),
            'months', p.months, 'amount', p.amount, 'utr', p.utr, 'status', p.status, 'note', p.note,
            'by_email', (select u.email from auth.users u where u.id = p.created_by),
            'created_at', p.created_at, 'decided_at', p.decided_at) order by p.created_at desc)
        from drillrig.payment p join drillrig.company c on c.id = p.company_id
        where p_status is null or p.status = p_status), '[]'::jsonb);
end;
$$;

create or replace function public.drillrig_admin_confirm_payment(p_id bigint, p_ok boolean, p_note text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p drillrig.payment; n integer := 0;
begin
    perform drillrig.require_admin();
    select * into p from drillrig.payment where id = p_id for update;
    if not found then raise exception 'payment not found' using errcode = '02000'; end if;
    if p.status <> 'pending' then raise exception 'already %', p.status using errcode = '22023'; end if;
    if p_ok then
        update drillrig.rig g set paid_until = greatest(now(), g.trial_ends_at, coalesce(g.paid_until, g.trial_ends_at)) + make_interval(months => p.months)
        where g.company_id = p.company_id and g.archived_at is null and g.id = any(p.rig_ids);
        get diagnostics n = row_count;
        update drillrig.member m set access_rev = m.access_rev + 1 where m.company_id = p.company_id; -- phones refresh access
    end if;
    update drillrig.payment set status = case when p_ok then 'confirmed' else 'rejected' end, note = left(p_note, 200),
        decided_at = now(), decided_by = auth.uid() where id = p_id;
    perform drillrig.admin_note(case when p_ok then 'payment_ok' else 'payment_rejected' end, p.company_id, p.utr,
        jsonb_build_object('payment', p_id, 'months', p.months, 'amount', p.amount, 'rigs', n, 'note', p_note));
    return jsonb_build_object('ok', true, 'rigs', n);
end;
$$;

revoke all on function public.drillrig_submit_payment(uuid, uuid[], integer, integer, text), public.drillrig_my_payments(uuid),
    public.drillrig_admin_payments(text), public.drillrig_admin_confirm_payment(bigint, boolean, text) from public, anon;
grant execute on function public.drillrig_submit_payment(uuid, uuid[], integer, integer, text), public.drillrig_my_payments(uuid),
    public.drillrig_admin_payments(text), public.drillrig_admin_confirm_payment(bigint, boolean, text) to authenticated;

commit;
