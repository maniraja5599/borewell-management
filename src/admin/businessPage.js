// One business in the super admin: numbers, rigs, bills, work log, customers, company details and the controls.
// Everything here can be tapped down to the full bill (owner, 22 Dec 2026). Server: 0007–0009, 0032, 0043.
import { adminBillPaper, workLines, toolText } from './billPaper.js';

/** Last 12 months, newest first: ['2026-12', …] (India time). */
export function lastMonths(now = Date.now(), n = 12) {
    const d = new Date(now + 5.5 * 3600e3);
    return Array.from({ length: n }, (_, i) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)).toISOString().slice(0, 7));
}

/** 3.5L · 71K · 640: short enough for the top of a narrow bar. */
export const tiny = (v) => (v >= 1e7 ? `${+(v / 1e7).toFixed(1)}Cr` : v >= 1e5 ? `${+(v / 1e5).toFixed(1)}L` : v >= 1e4 ? `${Math.round(v / 1e3)}K` : v >= 1e3 ? `${+(v / 1e3).toFixed(1)}K` : String(Math.round(v)));

/** ui = the admin page's own helpers, so every popup looks the same. */
export function businessPages(ui) {
    const { h, num, inr, inrS, when, day, mb, ymd, iso, rpc, cachedRpc, write, toast, slot3d, rowItem, rowsOf, openSheet, sheetSection, kv, segmented, statTile, avatar, chip, validBadge, validOf, validityActions,
        vehicleCard, endOfDayIst, monthLabel, isMissing, openLayer, closeSheet, go, currentTab, waLink } = ui;
    const dlg = h('dialog', { class: 'biz', 'aria-label': 'Business' });
    document.body.append(dlg);
    ui.watchLayer(dlg);

    const plural = (n, one) => `${num(n)} ${one}${Number(n) === 1 ? '' : 's'}`;
    const ft = (n) => `${num(Math.round(Number(n) || 0))} ft`;
    const hrs = (n) => `${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 1 })} hrs`;
    const loading = () => h('div', { class: 'empty', text: 'Loading…' });
    const problem = (e) => (isMissing(e) ? h('div', { class: 'empty' }, [h('strong', { text: 'Not installed on the server yet' }), h('p', { class: 'note', text: 'Run supabase/drillrig/0043_admin_business_details.sql in the Supabase SQL editor, then tap Refresh.' })])
        : h('div', { class: 'empty' }, [h('strong', { text: 'Could not load this' }), h('p', { class: 'note', text: e?.message || 'Check the internet and try again.' })]));
    /** A button that asks the server: cannot be tapped twice, and a refusal is shown, never silent. */
    const askBtn = (cls, text, fn) => { const b = h('button', { type: 'button', class: cls, text, onclick: async () => { b.disabled = true; try { await fn(); } catch (e) { toast(e.message || 'Could not do that'); } finally { b.disabled = false; } } }); return b; };

    /** 12 months as bars; tap one to see its bills. */
    function monthBars(months, onPick) {
        const KEYS = [['billed', 'Billed', inrS], ['bills', 'Bills', num], ['feet', 'Feet', num]];
        let key = 'billed';
        const slot = h('div');
        const draw = () => {
            const fmt = KEYS.find((k) => k[0] === key)[2];
            const max = Math.max(1, ...months.map((m) => Number(m[key]) || 0));
            slot.replaceChildren(segmented(KEYS.map(([k, l]) => [k, l]), key, (k) => { key = k; draw(); }, 'big'),
                h('div', { class: 'mb' }, months.map((m) => { const v = Number(m[key]) || 0; const name = monthLabel(m.month); return h('button', { type: 'button', class: 'mb-c', disabled: !Number(m.bills), 'aria-label': `${name}: ${fmt(v)}. Show the bills`, onclick: () => onPick(m.month) }, [
                    h('span', { text: v ? tiny(v) : '' }), h('i', { style: `height:${v ? Math.max(3, (v / max) * 100) : 0}px` }), h('small', { text: name.slice(0, 3) })]); })),
                h('p', { class: 'note', text: 'Tap a month to see its bills.' }));
        };
        draw();
        return slot;
    }
    const rigNumbers = (s) => h('div', { class: 't4 in' }, [[num(s?.bills), 'Bills'], [num(Math.round(s?.feet || 0)), 'Feet'], [num(Math.round(s?.hours || 0)), 'Hours'], [inrS(s?.billed), 'Billed']].map(([n, l]) => h('div', {}, [h('b', { text: n }), h('small', { text: l })])));

    /* ---------- one bill: the paper the customer got, payments, work details ---------- */
    async function openBill(company, id) {
        const box = openSheet({ title: 'Bill', mono: 'receipt', back: true, body: [loading()] });
        let f;
        try { f = await rpc('drillrig_admin_bill_full', { p_company: company, p_bill: id }); } catch (e) { box.replaceChildren(problem(e)); return; }
        if (!box.isConnected) return; // closed while it was loading
        const b = f.bill || {};
        const quote = (b.snapshot?.docType || 'QUOTATION') !== 'INVOICE';
        const pays = Array.isArray(b.payments) ? b.payments : [];
        const work = workLines(b, f.names);
        const head = box.parentElement.querySelector('.sh-title');
        head.replaceChildren(h('h3', { text: `${b.billNo || 'No number'} · ${b.custName || 'Direct bill'}` }), h('span', { class: 'sub', text: [f.day ? day(f.day) : '', f.rig, f.company].filter(Boolean).join(' · ') }),
            h('div', { class: 'sh-chips' }, [quote ? chip('paid', 'Quotation') : Number(f.due) > 0 ? chip('ended', `Due ${inr(f.due)}`) : chip('free', 'Paid'), f.deleted ? chip('ended', 'Deleted') : null].filter(Boolean)));
        let paper;
        try { paper = h('div', { class: 'bill-host' }, adminBillPaper(h, f)); } catch { paper = h('p', { class: 'note', text: 'This bill cannot be shown as a paper. Its data is below.' }); }
        box.replaceChildren(paper, ...[
            quote ? null : sheetSection('Payments', pays.length ? h('div', { class: 'plain' }, pays.map((p) => h('div', {}, [h('div', {}, [h('strong', { text: inr(p.amount) }), h('small', { text: [p.date ? day(p.date) : '', p.mode, Number(p.discount) > 0 ? `discount ${inr(p.discount)}` : '', p.note].filter(Boolean).join(' · ') })])])))
                : h('p', { class: 'note', text: Number(f.paid) > 0 ? `${inr(f.paid)} paid with the bill.` : 'No money received yet.' })),
            quote ? null : sheetSection('Work details', work.length ? kv(work) : h('p', { class: 'note', text: 'The owner did not fill work details for this bore.' })),
            sheetSection('More', kv([['Rig', f.rig || 'No rig'], ['Made by', f.made_by || '—'], ['Made on', b.createdAt ? `${day(b.createdAt)} · ${when(b.createdAt)}` : null], ['Last change', f.updated_at ? when(f.updated_at) : null], ['Agent', b.agentName || null], ['Private note', b.privateNote || null]])),
            h('details', { class: 'raw' }, [h('summary', { text: 'All saved data of this bill' }), h('pre', { text: JSON.stringify(b, null, 2) })])
        ].filter(Boolean));
        box.scrollTop = 0;
    }

    let seq = 0;
    /** at = { view, rig, month, search, status }: where to land. */
    async function openBusiness(id, at = {}) {
        const mine = ++seq;
        closeSheet();
        dlg.replaceChildren(h('div', { class: 'dlg-head' }, [h('h3', { text: 'Business' }), closeBtn()]), h('div', { class: 'biz-body' }, loading()));
        openLayer(dlg);
        let d;
        try { d = await rpc('drillrig_admin_company', { p_company: id }); } catch (e) { if (mine === seq) dlg.lastChild.replaceChildren(problem(e)); return; }
        if (mine !== seq || !dlg.open) return;
        draw(d, at);
    }
    const closeBtn = () => h('button', { type: 'button', class: 'sh-close', 'aria-label': 'Close', text: '✕', onclick: () => dlg.close() });

    function draw(d, at) {
        const c = d.company;
        const id = c.id;
        const liveRigs = (d.rigs || []).filter((r) => !r.archived_at);
        const until = liveRigs.length ? Math.max(...liveRigs.map(validOf)) : 0;
        const stats = () => cachedRpc('drillrig_admin_rig_stats', { p_company: id });
        const VIEWS = [['overview', 'Overview'], ['rigs', 'Rigs'], ['bills', 'Bills'], ['work', 'Work log'], ['customers', 'Customers'], ['profile', 'Profile'], ['manage', 'Manage']];
        const pane = h('div', { class: 'biz-body' });
        const tabs = h('div', { class: 'biz-tabs', role: 'tablist' }, VIEWS.map(([k, label]) => h('button', { type: 'button', role: 'tab', 'data-view': k, text: label, onclick: () => show(k) })));
        let now = '';
        const reload = async (view) => { const x = await rpc('drillrig_admin_company', { p_company: id }).catch((e) => { toast(e.message); return null; }); if (x && dlg.open) draw(x, { view }); };
        function show(k, opt = {}) {
            now = k;
            tabs.querySelectorAll('button').forEach((b) => { const on = b.dataset.view === k; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); if (on) b.scrollIntoView({ inline: 'center', block: 'nearest' }); });
            const box = h('div', { class: 'biz-pane' }, loading());
            pane.replaceChildren(box);
            pane.scrollTop = 0;
            Promise.resolve(({ overview, rigs, bills, work, customers, profile, manage })[k](box, opt)).catch((e) => box.replaceChildren(problem(e)));
        }
        // From a sheet on top (a rig, a customer) back to a page of this business.
        const jump = (k, opt) => { closeSheet(); show(k, opt); };

        /* ----- Overview ----- */
        async function overview(box) {
            const [r, s] = await Promise.all([cachedRpc('drillrig_admin_report', { p_company: id }), stats().catch((e) => { if (isMissing(e)) return null; throw e; })]);
            const phone = s?.owner?.phone;
            const tile = (label, value, note, icon, tone, onOpen) => statTile(label, value, note, icon, tone, onOpen);
            const rigRows = (s?.rigs || []).filter((g) => !g.archived_at);
            box.replaceChildren(...[
                phone ? h('div', { class: 'two-btn' }, [h('a', { class: 'btn', href: `tel:${phone}`, text: 'Call owner' }), h('a', { class: 'btn primary', href: waLink(phone), target: '_blank', rel: 'noopener', text: 'WhatsApp' })]) : null,
                h('div', { class: 'tiles' }, [
                    tile('Billed', inrS(r.all.billed), `${plural(r.all.bills, 'bill')} · ${ft(r.all.feet)}`, 'receipt', 'green', () => show('bills')),
                    tile('To collect', inrS(r.all.due), plural(r.all.unpaid_bills, 'unpaid bill'), 'wallet', 'amber', () => show('bills', { status: 'due' })),
                    tile('This month', inrS(r.this_month.billed), `${plural(r.this_month.bills, 'bill')} · got ${inrS(r.this_month.received)}`, 'trending-up', 'blue', () => show('bills', { month: lastMonths()[0] })),
                    tile('Last month', inrS(r.last_month.billed), `${plural(r.last_month.bills, 'bill')} · got ${inrS(r.last_month.received)}`, 'calendar-check', 'violet', () => show('bills', { month: lastMonths()[1] }))]),
                h('section', { class: 'card' }, [h('h2', { text: '12 months' }), monthBars(r.months || [], (m) => show('bills', { month: m }))]),
                s ? h('section', { class: 'card' }, [h('h2', { text: 'Rigs' }), rowsOf(rigRows.map((g) => rigItem(g)), 'No rig')]) : problem({ message: 'function drillrig_admin_rig_stats does not exist' }),
                h('section', { class: 'card' }, [h('h2', { text: 'Biggest dues' }), rowsOf((r.top_dues || []).slice(0, 5).map((x) => rowItem({ name: x.customer, title: x.customer, sub: `${plural(x.bills, 'unpaid bill')}${x.oldest ? ` · oldest ${day(x.oldest)}` : ''}`, side: [h('strong', { class: 'due', text: inrS(x.due) })],
                    onOpen: () => show('bills', { status: 'due', search: x.customer === 'Direct bill' && !x.phone ? '' : x.phone || x.customer }) })), 'No dues')]),
                Number(r.quotes) ? h('button', { type: 'button', class: 'btn wide-btn', text: `${plural(r.quotes, 'quotation')} ›`, onclick: () => show('bills', { status: 'quote' }) }) : null
            ].filter(Boolean));
        }

        /* ----- Rigs: each one's numbers, vehicles and people ----- */
        const rigItem = (g) => rowItem({ mono: 'rig', title: g.name, sub: g.stats ? `${plural(g.stats.bills, 'bill')} · ${ft(g.stats.feet)}${Number(g.stats.hours) ? ` · ${hrs(g.stats.hours)}` : ''}` : 'No bills yet',
            side: [g.stats ? h('strong', { text: inrS(g.stats.billed) }) : null, g.archived_at ? chip('archived', 'Hidden') : validBadge(validOf(g), true)], onOpen: () => rigSheet(g) });
        const vehiclesOf = async (rigId) => ((await cachedRpc('drillrig_admin_fleet').catch(() => [])) || []).find((x) => x.rig_id === rigId)?.vehicles || [];
        async function rigSheet(g) {
            const s = g.stats;
            const veh = h('div', {}, h('p', { class: 'note', text: 'Loading…' }));
            openSheet({ title: g.name, mono: 'rig', sub: `${c.name} · bills ${g.prefix}`, chips: [g.archived_at ? chip('archived', 'Hidden') : chip(g.state)], back: true, body: [
                rigNumbers(s),
                h('div', { class: 'two-btn' }, [h('button', { type: 'button', class: 'btn', text: 'Bills', onclick: () => jump('bills', { rig: g.id }) }), h('button', { type: 'button', class: 'btn', text: 'Work log', onclick: () => jump('work', { rig: g.id }) })]),
                g.months ? sheetSection('12 months', monthBars(g.months, (m) => jump('bills', { rig: g.id, month: m }))) : null,
                kv([['This month', s ? `${plural(s.month_bills, 'bill')} · ${ft(s.month_feet)} · ${inrS(s.month_billed)}` : null], ['Received', s ? inr(s.received) : null], ['To collect', s ? inr(s.due) : null],
                    ['Speed', s?.speed ? `${num(s.speed)} ft an hour` : null], ['Work details filled', s ? `${num(s.worked)} of ${num(s.bills)} bills` : null], ['Last bill', s?.last_day ? day(s.last_day) : null],
                    ['Plan', g.archived_at ? null : `${g.paid_until ? 'Paid' : 'Free'} till ${day(iso(validOf(g)))}`], ['Added', day(g.created_at)]]),
                sheetSection('Vehicles', veh, 'Value and loan stay private to the owner.'),
                sheetSection('People on this rig', (g.staff || []).length ? h('div', { class: 'plain' }, g.staff.map((p) => h('div', {}, h('div', {}, [h('strong', { text: p.name || '—' }), h('small', { text: p.type || '' })])))) : h('p', { class: 'note', text: 'Nobody added.' }))
            ] });
            const list = await vehiclesOf(g.id);
            veh.replaceChildren(...(list.length ? list.map(vehicleCard) : [h('p', { class: 'note', text: g.archived_at ? 'Not shown for a hidden rig.' : 'No vehicles added yet.' })]));
        }
        async function rigs(box, opt) {
            const s = await stats();
            const none = s.no_rig?.stats;
            box.replaceChildren(...[...s.rigs.map((g) => h('button', { type: 'button', class: 'card rig-big', onclick: () => rigSheet(g) }, [
                h('div', { class: 'rig-big-h' }, [slot3d('av mono', 'rig', 28), h('strong', { text: g.name }), g.archived_at ? chip('archived', 'Hidden') : chip(g.state), h('span', { class: 'rw-chev', 'aria-hidden': 'true', text: '›' })]), rigNumbers(g.stats),
                h('small', { text: [g.stats?.speed ? `${num(g.stats.speed)} ft an hour` : '', g.stats?.last_day ? `last bill ${day(g.stats.last_day)}` : 'no bill yet', plural((g.staff || []).length, 'person').replace('persons', 'people')].filter(Boolean).join(' · ') })])),
            none ? h('div', { class: 'card' }, rowsOf([rowItem({ mono: 'receipt', title: 'Bills without a rig', sub: `${plural(none.bills, 'bill')} · ${ft(none.feet)}`, side: [h('strong', { text: inrS(none.billed) })], onOpen: () => show('bills', { rig: 'none' }) })])) : null,
            s.rigs.length ? null : h('div', { class: 'card empty', text: 'No rig' })].filter(Boolean));
            const pick = opt.rig && s.rigs.find((g) => g.id === opt.rig);
            if (pick) rigSheet(pick);
        }

        /** Rig and month pickers (Bills and Work log): the same two boxes. */
        async function pickers(st, onChange) {
            const s = await stats().catch(() => null);
            const sel = (label, value, options, set) => { const x = h('select', { 'aria-label': label, onchange: () => { set(x.value); onChange(); } }, options.map(([v, t]) => h('option', { value: v, text: t }))); x.value = value || ''; return x; };
            const list = s?.rigs || d.rigs || [];
            const months = lastMonths();
            if (st.month && !months.includes(st.month)) months.push(st.month);
            return h('div', { class: 'pick2' }, [list.length > 1 || st.rig ? sel('Rig', st.rig, [['', 'All rigs'], ...list.map((g) => [g.id, g.name]), ...(s?.no_rig ? [['none', 'No rig']] : [])], (v) => { st.rig = v; }) : null,
                sel('Month', st.month, [['', 'All months'], ...months.map((m) => [m, monthLabel(m)])], (v) => { st.month = v; })]);
        }
        /** Pages of rows; an older answer never lands on top of a newer one. */
        function pager(box, call, item, top, empty) {
            let turn = 0; let offset = 0;
            const rows = h('div', { class: 'rows' });
            const head = h('div', { class: 'biz-pane' });
            const more = askBtn('btn wide-btn', 'Load more', () => load(false));
            more.hidden = true;
            async function load(reset = true) {
                const mine = ++turn;
                if (reset) { offset = 0; rows.replaceChildren(loading()); more.hidden = true; }
                let r;
                try { r = await call(offset); } catch (e) { if (mine !== turn) return; if (reset) { head.replaceChildren(); rows.replaceChildren(problem(e)); } else throw e; return; }
                if (mine !== turn) return;
                if (reset) { rows.replaceChildren(); head.replaceChildren(...[top(r)].flat().filter(Boolean)); }
                offset += r.rows.length;
                rows.append(...r.rows.map((x) => item(x, r)));
                if (!offset) rows.replaceChildren(h('div', { class: 'empty', text: empty }));
                more.hidden = !r.rows.length || offset >= r.total;
            }
            box.append(head, h('div', { class: 'card' }, [rows, more]));
            return load;
        }
        const searchBox = (placeholder, value, onType) => { let t; const x = h('input', { type: 'search', placeholder, 'aria-label': placeholder, value: value || '', oninput: () => { clearTimeout(t); t = setTimeout(() => onType(x.value.trim()), 300); } }); return x; };
        const billItem = (b) => rowItem({ mono: 'receipt', title: b.customer || 'Direct bill', sub: [b.bill_no, b.day ? day(b.day) : '', Number(b.depth) ? ft(b.depth) : ''].filter(Boolean).join(' · '), meta: [b.place, b.rig, b.work ? 'work details' : ''].filter(Boolean).join(' · '),
            side: [h('strong', { text: inr(b.total) }), b.doc === 'quote' ? chip('paid', 'Quotation') : Number(b.due) > 0 ? h('small', { class: 'due', text: `due ${inr(b.due)}` }) : chip('free', 'Paid')], onOpen: () => openBill(id, b.id) });

        /* ----- Bills ----- */
        async function bills(box, opt) {
            const st = { status: 'all', search: '', rig: '', month: '', ...opt };
            const seg = h('div');
            const drawSeg = () => seg.replaceChildren(segmented([['all', 'All'], ['due', 'Unpaid'], ['paid', 'Paid'], ['quote', 'Quotes']], st.status, (k) => { st.status = k; drawSeg(); load(); }, 'big'));
            const pick = await pickers(st, () => load());
            box.replaceChildren(searchBox('Bill no, customer, phone, place', st.search, (v) => { st.search = v; load(); }), seg, pick);
            drawSeg();
            const load = pager(box, (offset) => rpc('drillrig_admin_bills', { p_company: id, p_search: st.search || null, p_status: st.status, p_limit: 50, p_offset: offset, ...(st.rig ? { p_rig: st.rig } : {}), ...(st.month ? { p_month: st.month } : {}) }),
                billItem, (r) => h('p', { class: 'sum-line', text: st.status === 'quote' ? plural(r.total, 'quotation') : `${plural(r.total, 'bill')} · billed ${inrS(r.sum.billed)} · got ${inrS(r.sum.received)} · due ${inrS(r.sum.due)}` }), 'No bills here');
            await load();
        }

        /* ----- Work log ----- */
        async function work(box, opt) {
            const st = { rig: '', month: '', ...opt };
            box.replaceChildren(await pickers(st, () => load()));
            const load = pager(box, (offset) => rpc('drillrig_admin_work', { p_company: id, p_rig: st.rig || null, p_month: st.month || null, p_limit: 30, p_offset: offset }),
                (x, r) => { const w = x.work || {}; const who = [w.operatorId, w.operator2Id].map((k) => r.names?.workers?.[k]).filter(Boolean).join(' and '); const bit = (w.bits || [])[0]; return rowItem({ mono: 'drill', title: `${x.bill_no || 'No number'} · ${x.customer || 'Direct bill'}`,
                    sub: [x.day ? day(x.day) : '', ft(x.depth), x.hours !== null ? hrs(x.hours) : ''].filter(Boolean).join(' · '), meta: [who, bit?.toolId ? toolText(r.names?.tools?.[bit.toolId]) : '', x.rig].filter(Boolean).join(' · '),
                    side: [Number(x.hours) > 0 && Number(x.new_ft) > 0 ? h('strong', { text: `${num(Math.round(x.new_ft / x.hours))} ft/hr` }) : null], onOpen: () => openBill(id, x.id) }); },
                (r) => [h('div', { class: 'card' }, h('div', { class: 't4 in' }, [[num(r.total), 'Bores'], [num(Math.round(r.feet)), 'Feet'], [num(Math.round(r.hours)), 'Hours'], [r.speed ? num(r.speed) : '—', 'Ft an hour']].map(([n, l]) => h('div', {}, [h('b', { text: n }), h('small', { text: l })])))),
                    h('p', { class: 'sum-line', text: `Work details filled on ${num(r.total)} of ${num(r.bills)} bills.` }),
                    r.operators.length ? h('div', { class: 'card' }, [h('h2', { text: 'Feet by operator' }), h('div', { class: 'plain' }, r.operators.map((o) => h('div', {}, [h('div', {}, [h('strong', { text: o.name }), h('small', { text: `${plural(o.bores, 'bore')}${Number(o.hours) ? ` · ${hrs(o.hours)}` : ''}` })]), h('strong', { text: ft(o.feet) })])))]) : null,
                    h('h2', { class: 'pane-h', text: 'Bores' })], 'No work details here');
            await load();
        }

        /* ----- Customers: tap for that customer's bills ----- */
        async function customers(box) {
            const st = { search: '' };
            box.replaceChildren(searchBox('Name, phone, village', '', (v) => { st.search = v; load(); }));
            const load = pager(box, (offset) => rpc('drillrig_admin_customers', { p_company: id, p_search: st.search || null, p_limit: 50, p_offset: offset }),
                (x) => rowItem({ name: x.name, title: x.name || '—', sub: [x.phone, x.village].filter(Boolean).join(' · ') || 'No phone', meta: `${plural(x.bills, 'bill')}${x.last_day ? ` · last ${day(x.last_day)}` : ''}`,
                    side: [h('strong', { text: inrS(x.billed) }), Number(x.due) > 0 ? h('small', { class: 'due', text: `due ${inrS(x.due)}` }) : null], onOpen: () => (Number(x.bills) ? show('bills', { search: x.phone || x.name }) : toast('No bills for this customer yet')) }),
                (r) => h('p', { class: 'sum-line', text: `${plural(r.total, 'customer')} · biggest due first · tap for the bills` }), 'No customers here');
            await load();
        }

        /* ----- Profile: what the owner typed in the app (0009) ----- */
        async function profile(box) {
            const p = await rpc('drillrig_admin_profile', { p_company: id });
            const b = p.brand; const o = p.owner || {};
            const val = (v) => (v === undefined || v === null || String(v).trim() === '' ? h('span', { class: 'muted', text: 'Not filled' }) : String(v));
            const list = (rows) => kv(rows.map(([k, v]) => [k, val(v)]));
            const phone = b?.phones ? `${b.phoneCountryCode && !String(b.phones).startsWith('+') ? `${b.phoneCountryCode} ` : ''}${b.phones}` : '';
            const cards = p.rateCards || [];
            const rs = (v, unit = '') => (v === null || v === undefined || v === '' ? null : `₹${num(v)}${unit}`);
            box.replaceChildren(
                h('section', { class: 'card' }, [h('h2', { text: 'Company details' }), b ? h('div', {}, [
                    h('div', { class: 'logo-row' }, [/^data:image\//.test(b.logoDataUrl || '') ? h('img', { src: b.logoDataUrl, alt: 'Logo' }) : null, h('div', {}, [h('strong', { text: b.companyName || '—' }), h('small', { text: b.tagline || (b.hasLogo ? '' : 'No logo') })])]),
                    list([['Phone', phone], ['Address', b.address], ['GSTIN', b.gstNumber], ['UPI ID', b.upiId], ['UPI name', b.upiName], ['Website', b.website], ['Next bill no.', b.billPrefix && b.nextBillSeq ? `${b.billPrefix}-${b.nextBillSeq}` : b.nextBillSeq],
                        ['Next quotation no.', b.billPrefix && b.nextQuoteSeq ? `${b.billPrefix}-Q${b.nextQuoteSeq}` : b.nextQuoteSeq], ['Pipe 1 name', b.casing1Name], ['Pipe 2 name', b.casing2Name], ['Final bill footer', b.finalBillTermsNote], ['Quotation footer', b.termsNote]])])
                    : h('div', { class: 'empty', text: 'This business has not saved its company details yet.' })]),
                h('section', { class: 'card' }, [h('h2', { text: 'Owner (Google account)' }), list([['Name', o.name], ['Mail', o.email], ['Joined', o.signed_up ? day(o.signed_up) : ''], ['Last sign-in', o.last_sign_in ? when(o.last_sign_in) : '']])]),
                h('section', { class: 'card' }, [h('h2', { text: `Rate cards (${cards.length})` }), rowsOf(cards.map((x) => rowItem({ mono: 'receipt', title: x.name || 'Rate card', sub: [rs(x.base, '/ft drilling'), x.isDefault ? 'default' : ''].filter(Boolean).join(' · '), onOpen: () => openSheet({ title: x.name || 'Rate card', mono: 'receipt', sub: c.name, back: true, body: [
                    kv([['Drilling', rs(x.base, '/ft')], ['7" pipe', rs(x.pvc7, '/ft')], ['10" pipe', rs(x.pvc10, '/ft')], ['Bata', rs(x.bata)], ['Flush', rs(x.flush, '/ft')], ['Grace', x.grace != null ? `${x.grace} ft` : null], ['GST', x.gst != null ? `${x.gst}%` : null], ['Depth steps', `${x.slabs || 0}${x.maxDepth ? ` · to ${ft(x.maxDepth)}` : ''}`]])] }) })), 'No rate cards saved yet')]));
        }

        /* ----- Manage: plan, people, sync, export, delete ----- */
        function manage(box) {
            const counts = d.counts || {};
            const reason = h('input', { type: 'text', placeholder: 'Reason shown to the user', 'aria-label': 'Reason shown to the user' });
            const confirmName = h('input', { type: 'text', placeholder: `Type "${c.name}" to delete`, 'aria-label': 'Type the business name to delete' });
            const del = askBtn('btn bad', 'Delete business and all its cloud data', async () => {
                const r = await write('drillrig_admin_delete_company', { p_company: id, p_confirm_name: confirmName.value });
                dlg.close(); toast(`Deleted ${r.deleted}`); go(currentTab());
            });
            del.disabled = true;
            confirmName.addEventListener('input', () => { del.disabled = confirmName.value !== c.name; });
            const again = () => reload('manage');
            box.replaceChildren(...[
                liveRigs.length ? h('section', { class: 'card' }, [h('h2', { text: 'Plan of every rig' }), h('p', { class: 'sum-line' }, [`Valid till ${day(iso(until))} `, validBadge(until)]), validityActions({ company: id, name: c.name, until, rig: null, reload: again, noOpen: true, compact: true })]) : null,
                ...(d.rigs || []).map((r) => rigCard(r, again)),
                h('section', { class: 'card' }, [h('h2', { text: 'People' }), h('div', { class: 'plain' }, d.members.map((m) => h('div', {}, [h('div', {}, [h('strong', { text: m.name || m.email || '—' }), h('small', { text: [m.name ? m.email : '', m.status !== 'active' ? m.status : '', `last sign-in ${m.last_sign_in ? when(m.last_sign_in) : 'never'}`].filter(Boolean).join(' · ') })]), chip(m.role === 'owner' ? 'free' : 'archived', m.role)]))),
                    d.invites.length ? h('p', { class: 'note', text: `Waiting invites: ${d.invites.map((i) => `${i.email || 'mobile'} (${i.role})`).join(', ')}` }) : null]),
                h('section', { class: 'card' }, [h('h2', { text: 'Recent activity' }), activity()]),
                h('section', { class: 'card' }, [h('h2', { text: 'Cloud' }), kv([['Joined', day(c.created_at)], ['Last active', d.last_change ? when(d.last_change) : 'Never'], ['Bills and customers', `${num(counts.bill)} and ${num(counts.customer)}`], ['Deleted items', num((counts.bill_deleted || 0) + (counts.customer_deleted || 0))], ['Cloud data', mb(d.bytes)], ['Business id', h('code', { text: id })]]),
                    askBtn('btn wide-btn', 'Export all cloud data (JSON)', () => exportBusiness(id, c.name)), h('p', { class: 'note', text: 'For support or the owner\'s own request. Every export is logged.' })]),
                h('section', { class: 'card' }, [h('h2', { text: 'Cloud sync' }), c.suspended_at
                    ? h('div', { class: 'col' }, [h('p', { class: 'sum-line' }, [chip('paused', `Paused ${day(c.suspended_at)}`), ` ${c.suspended_reason || ''}`]), askBtn('btn primary wide-btn', 'Resume cloud sync', async () => { await write('drillrig_admin_pause', { p_company: id, p_pause: false }); toast('Resumed'); await again(); })])
                    : h('div', { class: 'col' }, [reason, askBtn('btn warn wide-btn', 'Pause cloud sync', async () => { await write('drillrig_admin_pause', { p_company: id, p_pause: true, p_reason: reason.value }); toast('Paused'); await again(); })]),
                h('p', { class: 'note', text: 'Paused: no sync and no staff invites. Bills on their phones stay, and billing on the phone keeps working.' })]),
                h('section', { class: 'danger col' }, [h('h2', { text: 'Delete (only when the owner asks)' }), confirmName, del, h('p', { class: 'note', text: 'Removes the business, its people, rigs and every cloud record. Phones keep their own copy until they sign out.' })])
            ].filter(Boolean));
        }
        function activity() {
            const PIC = { bill: 'receipt', customer: 'users', worker: 'users', vehicle: 'support', tool: 'drill', cash: 'wallet' };
            const items = d.activity || [];
            return rowsOf(items.map((a) => { const gone = /delete/i.test(a.action); return rowItem({ mono: PIC[a.kind] || 'cog', title: a.summary?.billNo || a.summary?.name || `${a.action} ${a.kind}`, sub: `${a.action} ${a.kind}${a.by ? ` · ${a.by}` : ''}`, side: [h('small', { class: 'rw-time', text: when(a.at) })],
                onOpen: a.kind === 'bill' ? () => openBill(id, a.record_id) : () => openSheet({ title: a.summary?.name || `${a.action} ${a.kind}`, mono: PIC[a.kind] || 'cog', sub: c.name, back: true, body: [kv([['What', `${a.action} ${a.kind}`], ['When', `${day(a.at)} · ${when(a.at)}`], ['By', a.by || '—'], ...Object.entries(a.summary || {}).filter(([, v]) => typeof v !== 'object').map(([k, v]) => [k, String(v)])]), gone ? h('p', { class: 'note', text: 'Deleted in the app.' }) : null] }) }); }), 'No activity yet');
        }

        const s0 = d.members?.find((m) => m.role === 'owner');
        dlg.replaceChildren(h('div', { class: 'dlg-head' }, [avatar(c.name, id), h('div', { class: 'sh-title' }, [h('h3', { text: c.name }), h('span', { class: 'sub', text: [s0?.name || s0?.email, d.last_change ? `active ${when(d.last_change)}` : ''].filter(Boolean).join(' · ') })]),
            c.suspended_at ? chip('paused', 'Paused') : null, closeBtn()]), tabs, pane);
        show(at.view || 'overview', at);
        return now;
    }

    /** One rig's plan dates. */
    function rigCard(r, again) {
        const trial = h('input', { type: 'date', value: ymd(r.trial_ends_at), 'aria-label': `${r.name} free until` });
        const paid = h('input', { type: 'date', value: ymd(r.paid_until), 'aria-label': `${r.name} paid until` });
        const save = async (args) => { await write('drillrig_admin_set_rig_dates', { p_rig: r.id, p_trial_ends_at: null, p_paid_until: null, p_clear_paid: false, ...args }); toast(`${r.name} updated`); await again(); };
        const addMonths = (n) => { const d = new Date(Math.max(Date.now(), Date.parse(r.paid_until || '') || 0)); const day = d.getDate(); d.setMonth(d.getMonth() + n); if (d.getDate() !== day) d.setDate(0); return save({ p_paid_until: endOfDayIst(d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })) }); };
        return h('section', { class: 'card rig-plan' }, [h('div', { class: 'rig-card-head' }, [h('strong', { text: `${r.name} · ${r.bill_prefix}` }), chip(r.state), r.archived_at ? null : validBadge(validOf(r), true)]),
            h('div', { class: 'date2' }, [h('label', {}, [h('span', { text: 'Free until' }), trial]), h('label', {}, [h('span', { text: 'Paid until' }), paid])]),
            h('div', { class: 'three-btn' }, [askBtn('btn', 'Save dates', () => save({ p_trial_ends_at: endOfDayIst(trial.value), p_paid_until: endOfDayIst(paid.value), p_clear_paid: !paid.value })), askBtn('btn', '+1 month', () => addMonths(1)), askBtn('btn', '+12 months', () => addMonths(12))])]);
    }

    async function exportBusiness(id, name) {
        const data = await rpc('drillrig_admin_export', { p_company: id });
        const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })), download: `drillrig-${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${new Date().toISOString().slice(0, 10)}.json` });
        document.body.append(a);
        a.click();
        setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
        toast(`Exported ${num(data.records.length)} records`);
    }
    return { openBusiness, openBill, dialog: dlg };
}
