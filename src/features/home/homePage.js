// Home = the Dashboard tab (owner 19 Dec 2026, canvas "Dashboard options").
// v3 (owner 19 Dec 2026: "no question sentences, numbers only; B list with A's bars; compact"):
//   • N2 bar: the most important reminder; "+N more" opens Notifications.
//   • To collect (all bills): fixed card, tap = who owes and how old.
//   • Cash in hand (owner, 20 Dec 2026): company cash now, with whom (me, each manager); tap a name =
//     Expenses with only their lines; hand-overs waiting for "Received ✓".
//   • ◀ Month ▶ list: Billed · Got · Spent with small bars, then Balance (Got − Spent) of this month
//     next to last month's balance. Others with Reports: Billed · Got only.
//   • Stock & tools (with "stock"): Diesel tank bar, casing pipes left, bits (size), hammer (feet left).
//   • Big + New Bill.  • Full report (dashboard.html).
// A brand-new user never lands here: the app opens on Home only after the first bill is saved, and
// only when no bill is being typed (owner: a first user must not be confused).
import { el, openSheet } from '../../ui/sheet.js';
import { can, isOwnerOrLocal, onAccessChange, visibleRigs, currentUser } from '../../cloud/access.js';
import { readCash, openCash } from '../cash/cashUI.js';
import { holders, pendingHandovers, LOCAL_HOLDER } from '../cash/cashMath.js';
import { readTools } from '../tools/toolsUI.js';
import { URGENT_RE } from '../reminders/headerAlerts.js';
import { shownIds } from '../reminders/remindersBox.js';
import { moneyFor, thisMonth, addMonths, monthShort, monthLong, inr } from '../money/moneyMath.js';
import { hasFirstBill, duesSummary, workFor, billedTrend, shortInr, balanceOf, pctOf, bitPct, barTone } from './homeMath.js';
import { svg3d } from '../../ui/icons3d.js';
import { multiRig, billRigId } from '../team/rigFilter.js';
import { stockFor, rigList } from '../stock/stockHub.js';
import { openPipeStock } from '../stock/stockUI.js';
import { openDieselPage } from '../stock/dieselPage.js';
import { rigVehicles } from '../stock/dieselForm.js';
import { levelOf } from '../stock/dieselUI.js';
import { tankOf } from '../stock/dieselMath.js';
import { openTools } from '../tools/toolsUI.js';
import { toolLimits } from '../tools/toolsMath.js';
import { toolFeet, lifeInfo } from '../tools/toolLife.js';
import { toolUsage, lastMm } from '../work/workMath.js';

export const HOME_OFF_KEY = 'drillrig_home_start_off'; // tests only: keep New Bill as the start screen
const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const canSeeHome = () => can('reports') || isOwnerOrLocal();

/** Open on Home when the app starts? After the first bill, with Reports, and no bill half typed. */
export function shouldStartHome(app) {
    try { if (localStorage.getItem(HOME_OFF_KEY) === '1') return false; } catch { /* ignore */ }
    if (!app || !canSeeHome() || !hasFirstBill(app.history)) return false;
    const st = app.state || {};
    if (app.loadedHistoryBillId) return false;
    if (app.isBillFormInProgress ? app.isBillFormInProgress() : (String(st.custName || '').trim() || Number(st.totalDepth) > 0)) return false; // a bill is being typed
    return true;
}

export function initHome(app) {
    if (typeof document === 'undefined' || !app) return;
    const panel = document.getElementById('tab-home');
    if (!panel) return;
    const st = { month: thisMonth() };

    const data = () => ({ bills: app.history || [], cash: readCash(), tools: readTools() });

    // N2: the same reminders the 🔔 counts, most urgent (red) first; set-up to-dos last.
    function noticeBar() {
        let cards = [];
        try { cards = shownIds().map((id) => document.getElementById(id)).filter(Boolean).map((c) => ({ el: c, text: (c.textContent || '').replace(/\s+/g, ' ') })); } catch { cards = []; }
        if (!cards.length) return null;
        cards.forEach((c) => { c.urgent = URGENT_RE.test(c.text); });
        const top = cards.find((c) => c.urgent) || cards[0];
        const txt = (top.el.querySelector('.sh-bc-tx, strong')?.textContent || top.text).replace(/\s+/g, ' ').replace(/Open ›|›/g, '').trim();
        const more = cards.length - 1;
        return el('div', { class: `hm-note ${top.urgent ? 'is-red' : 'is-amber'}` }, [
            el('button', { type: 'button', class: 'hm-note-tx', text: txt, onclick: () => top.el.click() }),
            el('button', { type: 'button', class: 'hm-note-more', text: more ? `+${more} more ›` : 'Open ›', onclick: () => app.openNotifications?.() })
        ]);
    }

    const ic3 = (art) => { const x = el('span', { class: 'hm-ic', 'aria-hidden': 'true' }); x.innerHTML = svg3d(art, 28); return x; };
    const bar = (pct, tone) => (pct === null ? null : el('i', { class: `hm-bar ${tone || ''}` }, [el('b', { style: `width:${Math.max(3, pct)}%` })]));
    // One list row: 3D picture · name + small line + bar · value on the right.
    const row = ({ art, name, sub, value, valueCls = '', pct = null, tone = '', onclick, cls = '' }) => el(onclick ? 'button' : 'div', { type: onclick ? 'button' : undefined, class: `hm-li ${cls}`, onclick }, [
        art ? ic3(art) : null,
        el('span', { class: 'hm-li-tx' }, [
            el('span', { class: 'hm-li-top' }, [el('strong', { text: name }), el('b', { class: valueCls, text: value })]),
            sub ? el('small', { text: sub }) : null,
            bar(pct, tone)
        ]),
        el('span', { class: 'hm-li-go', 'aria-hidden': 'true', text: onclick ? '›' : '' })
    ]);

    // Stock & tools of every rig this person can see, the most worn thing first.
    function stockRows() {
        const n = { casing1: app.getCasing1ShortName?.() || '7"', casing2: app.getCasing2ShortName?.() || '10"' };
        const rigs = rigList();
        const per = rigs.map((r) => ({ r, x: stockFor(app, r.id) }));
        const out = [];
        // Diesel: lowest known tank, money of this month
        let litres = 0; let amount = 0; let worst = null;
        const memo = {};
        for (const { r, x } of per) {
            litres += x.d.litres || 0; amount += x.d.amount || 0;
            for (const v of rigVehicles(r.id)) {
                if (!tankOf(v)) continue;
                let lv = null;
                try { lv = levelOf(app, v, memo); } catch { lv = null; }
                if (lv && lv.pct !== null && (!worst || lv.pct < worst.pct)) worst = { pct: lv.pct, rigId: r.id, low: lv.state === 'low' };
            }
        }
        out.push(row({
            art: 'fuel', name: 'Diesel', value: worst ? `Tank ${worst.pct}%` : `${Math.round(litres).toLocaleString('en-IN')} L`, valueCls: worst?.low ? 'is-red' : '',
            sub: `${monthShort(thisMonth())}: ${Math.round(litres).toLocaleString('en-IN')} L · ${inr(amount)}`,
            pct: worst ? worst.pct : null, tone: worst ? (worst.low ? 'is-red' : barTone(worst.pct)) : '',
            onclick: () => openDieselPage(app, { rigId: worst?.rigId ?? rigs[0]?.id ?? null })
        }));
        // Casing pipes: pipes left of what came in
        for (const key of ['casing1', 'casing2']) {
            const tracking = per.some(({ x }) => x.s.tracking);
            const bal = per.reduce((t, { x }) => t + (x.s[key].balance || 0), 0);
            const inn = per.reduce((t, { x }) => t + (x.s[key].in || 0), 0);
            const pipeFt = per[0]?.x.st.pipeFt || 20;
            const lowAt = per.find(({ x }) => x.low.some((w) => w.key === key));
            const pipes = Math.floor(Math.max(0, bal) / pipeFt);
            const pct = tracking ? pctOf(Math.max(0, bal), inn) : null;
            out.push(row({
                art: 'cylinder', name: `Pipes ${n[key]}`, value: tracking ? `${pipes} pipe${pipes === 1 ? '' : 's'}` : '—', valueCls: lowAt ? 'is-red' : '',
                sub: !tracking ? 'Tap to count the pipes' : `${bal.toLocaleString('en-IN')} ft left${lowAt ? ' · low' : ''}`,
                pct, tone: lowAt ? 'is-red' : barTone(pct),
                onclick: () => openPipeStock(app, { rigId: lowAt?.r.id ?? rigs[0]?.id })
            }));
        }
        // Bits (size) and hammers (feet)
        const ids = new Set(visibleRigs().map((r) => r.id));
        const tools = readTools();
        const mine = tools.filter((t) => t && !t.deleted && (t.status || 'active') === 'active' && (!multiRig() || t.rigId === 'local' || ids.has(t.rigId)));
        const lim = toolLimits(app.brand);
        const bits = mine.filter((t) => t.tool === 'bit');
        const usage = toolUsage(app.history || []);
        const withMm = bits.map((t) => ({ t, mm: lastMm(t, usage) })).filter((x) => x.mm !== null).sort((p, q) => p.mm - q.mm);
        const wb = withMm[0];
        const bp = wb ? bitPct(wb.mm, lim.newBitMm, lim.bitWarnMm) : null;
        const bitWarn = wb && wb.mm <= lim.bitWarnMm;
        out.push(row({
            art: 'drill', name: 'Bits', value: `${bits.length} in use`, valueCls: bitWarn ? 'is-red' : '',
            sub: !bits.length ? 'No bit in use · tap to add' : wb ? `Smallest ${wb.mm} mm · warn at ${lim.bitWarnMm} mm` : 'Size not written yet',
            pct: bp, tone: bitWarn ? 'is-red' : barTone(bp),
            onclick: () => openTools(app, { rigId: wb?.t.rigId ?? bits[0]?.rigId, kind: 'bit' })
        }));
        const hams = mine.filter((t) => t.tool === 'hammer');
        const feet = toolFeet(tools, app.history || [], { sameRig: (b, t) => t.rigId === 'local' || !multiRig() || billRigId(b) === t.rigId });
        const wh = hams.map((t) => ({ t, i: lifeInfo(t, tools, feet, lim) })).sort((p, q) => q.i.pct - p.i.pct)[0];
        const hp = wh ? Math.max(0, 100 - wh.i.pct) : null;
        out.push(row({
            art: 'hammer', name: 'Hammer', value: wh ? `${wh.i.left.toLocaleString('en-IN')} ft left` : `${hams.length} in use`, valueCls: wh?.i.warn ? 'is-red' : '',
            sub: wh ? `Ran ${wh.i.used.toLocaleString('en-IN')} of ${wh.i.life.toLocaleString('en-IN')} ft${hams.length > 1 ? ` · ${hams.length} in use` : ''}` : 'No hammer in use · tap to add',
            pct: hp, tone: wh?.i.warn ? 'is-red' : barTone(hp),
            onclick: () => openTools(app, { rigId: wh?.t.rigId ?? hams[0]?.rigId, kind: 'hammer' })
        }));
        return out;
    }

    /** Cash in hand now: everyone holding company cash (owner only). Null when there is no cash yet. */
    function cashCard(d) {
        if (!isOwnerOrLocal() || !can('expenses')) return null;
        const meNow = currentUser() || LOCAL_HOLDER;
        const hs = holders(d.cash, d.bills, null).filter((h) => h.balance !== 0 || h.pendingCount || h.id === meNow.id);
        if (!hs.length) return null;
        const total = hs.reduce((s, h) => s + h.balance, 0);
        const waiting = pendingHandovers(d.cash);
        return el('div', { class: 'hm-card hm-cash' }, [
            el('div', { class: 'hm-cash-top' }, [el('small', { class: 'hm-lbl', text: 'Cash in hand · now' }), el('strong', { class: total < 0 ? 'is-red' : '', text: inr(total) })]),
            ...hs.map((h) => el('button', { type: 'button', class: 'hm-cash-r', onclick: () => openCash(app, { who: h.id }) }, [
                el('span', { class: 'hm-cash-av', 'aria-hidden': 'true', text: (h.id === meNow.id ? 'Me' : h.name).slice(0, 2).toUpperCase() }),
                el('span', { class: 'hm-cash-n', text: h.id === meNow.id ? 'Me (owner)' : h.name }),
                el('strong', { class: h.balance < 0 ? 'is-red' : '', text: inr(h.balance) }),
                el('span', { class: 'hm-li-go', 'aria-hidden': 'true', text: '›' })
            ])),
            waiting.length ? el('button', { type: 'button', class: 'hm-cash-wait', onclick: () => openCash(app) }, [
                el('span', { text: waiting.length === 1 ? `${waiting[0].holderName || 'Someone'} gave back ${inr(waiting[0].amount)}` : `${waiting.length} cash hand-overs waiting` }),
                el('strong', { text: 'Tick Received ✓ ›' })
            ]) : null
        ]);
    }

    function render() {
        if (!panel.classList.contains('active')) return;
        if (!canSeeHome()) { panel.replaceChildren(el('div', { class: 'hm-wrap' }, [el('p', { class: 'hm-empty', text: 'Your owner has not given you reports.' })])); return; }
        const d = data();
        const owner = isOwnerOrLocal();
        if (!hasFirstBill(d.bills)) {
            panel.replaceChildren(el('div', { class: 'hm-wrap' }, [
                el('div', { class: 'hm-first' }, [el('strong', { text: 'Make your first bill' }), el('span', { text: 'Your numbers show here after the first bill.' })]),
                el('button', { type: 'button', class: 'hm-newbill', text: '+ New Bill', onclick: () => app.switchTab('tab-bill') })
            ]));
            return;
        }
        const now = thisMonth();
        const m = moneyFor({ ...d, month: st.month });
        const prevMonth = addMonths(st.month, -1);
        const pm = moneyFor({ ...d, month: prevMonth });
        const dues = duesSummary(d.bills, ymd());
        const w = workFor({ ...d, month: st.month });
        const atNow = st.month >= now;
        const max = Math.max(1, m.billed, m.got, owner ? m.spent : 0);
        const bal = balanceOf(m);
        const pbal = balanceOf(pm);
        const moneyRows = [
            row({ name: 'Billed', value: inr(m.billed), sub: `${w.bores} bore${w.bores === 1 ? '' : 's'} · ${w.feet.toLocaleString('en-IN')} ft`, pct: pctOf(m.billed, max), tone: 'is-blue', onclick: () => openWork(w) }),
            row({ name: 'Got', value: inr(m.got), valueCls: 'is-green', pct: pctOf(m.got, max), tone: 'is-green' }),
            owner ? row({ name: 'Spent', value: inr(m.spent), valueCls: 'is-amber', sub: m.groups[0] ? `Most: ${m.groups[0].label} ${inr(m.groups[0].amount)}` : '', pct: pctOf(m.spent, max), tone: 'is-amber', onclick: () => openSpent(m) }) : null
        ];
        panel.replaceChildren(el('div', { class: 'hm-wrap' }, [
            noticeBar(),
            el('button', { type: 'button', class: 'hm-due', onclick: () => openDues(dues) }, [
                ic3('wallet'),
                el('span', { class: 'hm-due-tx' }, [
                    el('small', { text: 'To collect · all bills' }),
                    el('strong', { text: inr(dues.total) }),
                    el('span', { text: dues.count ? `${dues.count} customer${dues.count === 1 ? '' : 's'}${dues.over90 ? ` · ${dues.over90} over 90 days` : ''}` : 'Nobody owes you. All paid.' })
                ]),
                el('span', { class: 'hm-li-go', 'aria-hidden': 'true', text: '›' })
            ]),
            cashCard(d),
            el('div', { class: 'hm-card hm-mcard' }, [
                el('div', { class: 'hm-month' }, [
                    el('button', { type: 'button', class: 'hm-arrow', 'aria-label': 'Month before', text: '◀', onclick: () => { st.month = prevMonth; render(); } }),
                    el('strong', { text: monthLong(st.month) }),
                    el('button', { type: 'button', class: 'hm-arrow', 'aria-label': 'Next month', text: '▶', disabled: atNow, onclick: () => { if (!atNow) { st.month = addMonths(st.month, 1); render(); } } })
                ]),
                ...moneyRows.filter(Boolean),
                owner ? el('button', { type: 'button', class: 'hm-bal', onclick: () => openMonths(d) }, [
                    el('span', { class: 'hm-bal-now' }, [el('small', { text: `Balance · ${monthShort(st.month)}` }), el('strong', { class: bal < 0 ? 'is-red' : 'is-green', text: inr(bal) }), el('em', { text: 'Got − Spent' })]),
                    el('span', { class: 'hm-bal-prev' }, [el('small', { text: `Last month · ${monthShort(prevMonth)}` }), el('strong', { class: pbal < 0 ? 'is-red' : '', text: inr(pbal) }),
                        el('em', { class: bal >= pbal ? 'is-green' : 'is-red', text: bal === pbal ? 'Same' : `${bal > pbal ? '▲' : '▼'} ${shortInr(Math.abs(bal - pbal))}` })])
                ]) : null
            ]),
            can('stock') ? el('div', { class: 'hm-card hm-stock' }, [el('small', { class: 'hm-lbl', text: 'Stock & tools' }), ...stockRows()]) : null,
            el('button', { type: 'button', class: 'hm-newbill', text: '+ New Bill', onclick: () => app.switchTab('tab-bill') }),
            el('a', { class: 'hm-full', href: 'dashboard.html', text: 'Full report ›' })
        ]));
    }

    function openDues(dues) {
        const sh = openSheet({ title: 'To collect', sub: 'All final bills, oldest first', ic: 'wallet' });
        const b = dues.buckets;
        const chip = (t, cls) => el('span', { class: `hm-chip ${cls}`, text: t });
        sh.body.replaceChildren(
            el('div', { class: 'hm-card' }, [
                el('small', { class: 'hm-lbl', text: 'Total to collect' }),
                el('strong', { class: 'hm-big is-red', text: inr(dues.total) }),
                el('div', { class: 'hm-chips' }, [chip(`0–30 days ${shortInr(b.fresh)}`, 'is-green'), chip(`31–90 days ${shortInr(b.mid)}`, 'is-amber'), chip(`90+ days ${shortInr(b.old)}`, 'is-red')])
            ]),
            dues.customers.length ? el('div', { class: 'hm-card hm-list' }, dues.customers.map((c) => el('div', { class: 'hm-row' }, [
                el('button', { type: 'button', class: 'hm-row-tx', onclick: () => { if (c.custId && app.openCustomerDetailModal) { sh.close(); app.openCustomerDetailModal(c.custId); } } }, [
                    el('strong', { text: c.name }),
                    el('small', { class: c.days > 90 ? 'is-red' : c.days > 30 ? 'is-amber' : '', text: `${inr(c.due)} · ${c.days} day${c.days === 1 ? '' : 's'} old${c.bills > 1 ? ` · ${c.bills} bills` : ''}` })
                ]),
                c.phone ? el('a', { class: 'hm-call', href: `tel:${c.phone.replace(/\s+/g, '')}`, 'aria-label': `Call ${c.name}`, text: 'Call' }) : null
            ]))) : el('p', { class: 'hm-empty', text: 'Nobody owes you money. All bills are paid.' })
        );
    }

    function openSpent(m) {
        const sh = openSheet({ title: 'Spent', sub: monthLong(st.month), ic: 'wallet' });
        const max = Math.max(1, ...m.groups.map((g) => g.amount));
        sh.body.replaceChildren(
            el('div', { class: 'hm-card' }, [
                el('small', { class: 'hm-lbl', text: `Spent · ${monthLong(st.month)}` }),
                el('strong', { class: 'hm-big is-amber', text: inr(m.spent) }),
                el('span', { class: 'hm-sub', text: `Billed ${inr(m.billed)} − Spent ${inr(m.spent)}${m.refunds ? ` + Refunds ${inr(m.refunds)}` : ''} = ${m.profit < 0 ? 'Loss' : 'Profit'} ${inr(m.profit)}` })
            ]),
            m.groups.length ? el('div', { class: 'hm-card hm-list' }, m.groups.map((g) => el('div', { class: 'hm-sp' }, [
                el('div', { class: 'hm-sp-top' }, [el('span', { text: g.label }), el('strong', { text: `${inr(g.amount)} · ${m.spent ? Math.round((g.amount / m.spent) * 100) : 0}%` })]),
                el('i', { class: 'hm-sp-bar' }, [el('b', { style: `width:${Math.max(3, Math.round((g.amount / max) * 100))}%` })])
            ]))) : el('p', { class: 'hm-empty', text: 'No expenses this month. Add diesel, wages and other costs in Expenses.' }),
            app.openMoney ? el('button', { type: 'button', class: 'hm-link', text: 'Open Money (rig-wise) ›', onclick: () => { sh.close(); app.openMoney(); } }) : null
        );
    }

    function openWork(w) {
        const sh = openSheet({ title: 'Work', sub: monthLong(st.month), ic: 'clipboard-list' });
        const t = (label, value, sub) => el('div', { class: 'hm-tile' }, [el('small', { text: label }), el('strong', { text: value }), sub ? el('span', { text: sub }) : null]);
        sh.body.replaceChildren(el('div', { class: 'hm-tiles' }, [
            t('Bores', String(w.bores), 'final bills'),
            t('Feet drilled', `${w.feet.toLocaleString('en-IN')} ft`, w.bores ? `avg ${w.avgDepth.toLocaleString('en-IN')} ft` : ''),
            t('Rate per ft', w.feet ? inr(w.perFt) : '—', 'billed ÷ feet'),
            t('Diesel per ft', w.dieselPerFt ? inr(w.dieselPerFt) : '—', w.diesel ? `${inr(w.diesel)} diesel` : 'no diesel entered')
        ]), el('a', { class: 'hm-link', href: 'dashboard.html', text: 'Full report: operators, bits, depth ›' }));
    }

    function openMonths(d) {
        const owner = isOwnerOrLocal();
        const sh = openSheet({ title: 'Month by month', sub: owner ? 'Balance (Got − Spent), last 6 months' : 'Billed, last 6 months', ic: 'trending-up' });
        const rows = owner ? [5, 4, 3, 2, 1, 0].map((i) => { const mo = addMonths(st.month, -i); const x = moneyFor({ ...d, month: mo }); return { month: mo, v: balanceOf(x), sub: `Got ${inr(x.got)} · Spent ${inr(x.spent)}` }; })
            : billedTrend(d.bills, st.month, 6, addMonths).map((x) => ({ month: x.month, v: x.billed, sub: `${x.bores} bore${x.bores === 1 ? '' : 's'}` }));
        const max = Math.max(1, ...rows.map((r) => Math.abs(r.v)));
        sh.body.replaceChildren(
            el('div', { class: 'hm-card' }, [el('div', { class: 'hm-chart', role: 'img', 'aria-label': rows.map((r) => `${monthShort(r.month)} ${inr(r.v)}`).join(', ') }, rows.map((r) => el('div', { class: `hm-col${r.v < 0 ? ' is-loss' : ''}${r.month === st.month ? ' is-on' : ''}` }, [
                el('em', { text: shortInr(r.v) }),
                el('i', { style: `height:${Math.max(4, Math.round((Math.abs(r.v) / max) * 90))}px` }),
                el('small', { text: monthShort(r.month) })
            ])))]),
            el('div', { class: 'hm-card hm-list' }, rows.slice().reverse().map((r) => el('button', { type: 'button', class: 'hm-mrow', onclick: () => { st.month = r.month; sh.close(); render(); } }, [
                el('span', {}, [el('strong', { text: monthLong(r.month) }), el('small', { text: r.sub })]),
                el('b', { class: r.v < 0 ? 'is-red' : 'is-green', text: inr(r.v) })
            ]))),
            el('p', { class: 'hm-hint', text: 'Tap a month to see it on Home.' })
        );
    }

    app.renderHome = render;
    app.openHome = () => app.switchTab('tab-home');
    // Fresh numbers whenever Home is opened, a bill is saved or a reminder changes.
    const orig = app.switchTab.bind(app);
    app.switchTab = (tabId, ...rest) => { const r = orig(tabId, ...rest); if (tabId === 'tab-home') { st.month = thisMonth(); render(); } return r; };
    const box2 = document.getElementById('remindersBox');
    if (box2 && typeof MutationObserver !== 'undefined') {
        let t = 0;
        new MutationObserver(() => { clearTimeout(t); t = setTimeout(render, 300); }).observe(box2, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden'] });
    }
    ['drillrig:cash-changed', 'drillrig:tool-saved', 'drillrig:history-changed', 'storage'].forEach((ev) => window.addEventListener(ev, () => render()));
    onAccessChange(render);
    // ⊞ Dashboard in the top bar opens Home (one Dashboard, not two).
    const dash = document.getElementById('headerDashboardBtn');
    if (dash) dash.addEventListener('click', (e) => { if (!canSeeHome()) return; e.preventDefault(); app.switchTab('tab-home'); });
    if (shouldStartHome(app)) app.switchTab('tab-home', false, false);
}
