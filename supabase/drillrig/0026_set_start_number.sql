-- DrillRig 0026: the owner sets where bill / quotation numbers start (Settings → "starts at").
--
-- drillrig_claim_number only ever counts UP, so after "Final Bill starts at 1" the next claim
-- still returned the old high number. This sets the counter so the next claim gives p_next.
-- The phone itself skips any number a saved bill with the same prefix already has, so a
-- lower start never makes a duplicate number. Owner only. Safe to run again.

begin;

create or replace function public.drillrig_set_start_number(p_company uuid, p_doc_type text, p_next integer, p_rig uuid default null)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
    v_rig uuid := coalesce(p_rig, drillrig.default_rig(p_company));
begin
    perform drillrig.require_owner(p_company);
    if p_doc_type not in ('INVOICE', 'QUOTATION') then
        raise exception 'unknown document type';
    end if;
    if p_next is null or p_next < 1 or p_next > 99999999 then
        raise exception 'start number must be 1 or more';
    end if;
    if not exists (select 1 from drillrig.rig r where r.id = v_rig and r.company_id = p_company) then
        raise exception 'no such rig' using errcode = '42501';
    end if;

    insert into drillrig.doc_counter as dc (company_id, rig_id, doc_type, last_seq)
    values (p_company, v_rig, p_doc_type, p_next - 1)
    on conflict (company_id, rig_id, doc_type) do update set last_seq = p_next - 1;
    return p_next;
end;
$$;

revoke all on function public.drillrig_set_start_number(uuid, text, integer, uuid) from public, anon;
grant execute on function public.drillrig_set_start_number(uuid, text, integer, uuid) to authenticated;

commit;
