-- 0060 (25 Dec 2026): the super admin sees a bill in the design and colour its business chose (Menu, Bill look).
-- Safe to run again. Needs 0043. The app and the admin console work before and after it (before: the first design).
--  drillrig_admin_bill_full()   the same as in 0043, plus billLook, billColor and theme in 'brand'.
begin;

create or replace function public.drillrig_admin_bill_full(p_company uuid, p_bill text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r drillrig.record; v_brand jsonb; v_logo text;
begin
    perform drillrig.require_admin();
    select * into r from drillrig.record x where x.company_id = p_company and x.kind = 'bill' and x.id = p_bill;
    if r.id is null then raise exception 'bill not found' using errcode = 'P0002'; end if;
    perform drillrig.admin_note('view_bill', p_company, p_bill);
    select x.data into v_brand from drillrig.record x where x.company_id = p_company and x.kind = 'setting' and x.id = 'brand' and not x.deleted;
    v_logo := coalesce(v_brand->>'logoDataUrl', '');
    return jsonb_build_object(
        'bill', r.data, 'deleted', r.deleted, 'updated_at', r.updated_at,
        'day', drillrig.bill_day(r.data), 'total', drillrig.bill_total(r.data), 'paid', drillrig.bill_paid(r.data), 'due', drillrig.bill_due(r.data),
        'company', (select c.name from drillrig.company c where c.id = p_company),
        'rig_id', r.rig_id, 'rig', (select g.name from drillrig.rig g where g.id = r.rig_id),
        'made_by', (select u.email from auth.users u where u.id = r.created_by),
        'names', drillrig.work_names(p_company, array[r.data->'work']),
        'brand', jsonb_strip_nulls(jsonb_build_object(
            'companyName', v_brand->'companyName', 'tagline', v_brand->'tagline', 'phones', v_brand->'phones', 'address', v_brand->'address', 'gstNumber', v_brand->'gstNumber',
            'casing1Name', v_brand->'casing1Name', 'casing2Name', v_brand->'casing2Name', 'finalBillTermsNote', v_brand->'finalBillTermsNote', 'termsNote', v_brand->'termsNote',
            'billLook', v_brand->'billLook', 'billColor', v_brand->'billColor', 'theme', v_brand->'theme',
            'logoDataUrl', case when length(v_logo) between 1 and 300000 then v_logo end)));
end;
$$;

commit;
