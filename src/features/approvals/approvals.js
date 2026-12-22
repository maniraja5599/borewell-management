// "Ask the owner" (owner, 22 Dec 2026, canvas "Team & Rigs" N1 / N2):
//   staff  askOwner(app, question)     a small page: what, why (optional), Ask → waits for the answer
//   owner  askCards(app)               "Needs your OK" on the Notifications page: Allow / Don't allow
//          (the same two buttons are on the phone message: public/sw.js → edge function drillrig-push)
// After a yes the phone of the person who asked does exactly what was asked, also when the answer comes
// later. A deleted bill is deleted by the server. Rules: approvalRules.js · list: approvalStore.js.
import { getAccess, isOwnerOrLocal, getRole } from '../../cloud/access.js';
import { syncNow } from '../../cloud/sync.js';
import { el, btn, openSheet, field, input } from '../../ui/sheet.js';
import { svg3d } from '../../ui/icons3d.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { isSafeId } from '../../data/sanitize.js';
import { askLine } from '../../../supabase/functions/drillrig-push/messages.js';
import { binAdd } from '../bin/recycleBin.js';
import { readBin } from '../bin/binStore.js';
import { askRuleOn, billSaveQuestion, grantCovers, grantOf } from './approvalRules.js';
import { isStaff, askRpc, askRows, needsMyOk, myAsks, refreshAsks, forgetAsks, putRow, isDone, markDone, grants, addGrant, dropGrant } from './approvalStore.js';

export const KIND_ART = { skip_work: 'clipboard-list', pay_edit: 'wallet', pay_remove: 'wallet', bill_delete: 'trash-2', discount: 'calculator', bill_change: 'file-text' };
/** May the person on this phone ask the owner for this? */
export const canAsk = (app, kind) => isStaff() && askRuleOn(app?.brand, kind);

const pic = (art, size) => { const s = el('span', { class: 'ak-ic', 'aria-hidden': 'true' }); s.innerHTML = svg3d(art, size); return s; };
const plain = (row) => askLine(row.kind, row.info).replace(/\?$/, '');
const ago = (iso) => {
    const m = Math.max(0, Math.round((Date.now() - Date.parse(iso || '')) / 60000));
    return !Number.isFinite(m) ? '' : m < 1 ? 'now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)} hr ago` : `${Math.floor(m / 1440)} d ago`;
};

// ── Staff: ask, wait, do it ──
const doIt = {}; // kind → what to do on this phone after a yes
export const onAllowed = (kind, fn) => { doIt[kind] = fn; };
let openAsk = null; // { id, onYes, close, render }

/** q: { kind, bill, ref, info, onYes } — onYes runs only when the answer comes while this page is open. */
export function askOwner(app, q) {
    openAsk?.close();
    let row = null;
    let phones = true;
    let timer = 0;
    const why = input('askWhy', { maxlength: 200, placeholder: 'Example: customer paid by UPI, not cash' });
    const sheet = openSheet({ title: 'Ask the owner', sub: 'They tap Allow on their phone', ic: 'key', onClose: () => { clearInterval(timer); if (openAsk === me) openAsk = null; } });
    sheet.body.closest('.tt-sheet')?.classList.add('ak-sheet');
    const me = { id: null, close: () => sheet.close(), onYes: q.onYes, render };
    openAsk = me;
    const go = el('button', { type: 'button', class: 'tt-btn is-pri tt-wide ak-send', onclick: send }, [icon('send'), el('span', { text: 'Ask now' })]);
    async function send() {
        go.disabled = true;
        try {
            const res = await askRpc('drillrig_ask', { p_company: getAccess().companyId, p_kind: q.kind, p_bill: String(q.bill), p_ref: String(q.ref || ''), p_info: { ...q.info, note: why.value.trim() } });
            row = res.row; phones = res.phones !== false; me.id = row.id;
            putRow(row);
            timer = setInterval(() => { if (document.visibilityState === 'visible') refreshAsks(); }, 5000);
            render();
        } catch (e) { sheet.say(e.message); }
        go.disabled = false;
    }
    function render() {
        row = askRows().find((r) => r.id === me.id) || row;
        const line = row ? askLine(row.kind, row.info) : askLine(q.kind, q.info);
        const top = (art, title, extra = []) => el('div', { class: 'ak-top' }, [pic(art, 72), el('strong', { class: 'ak-h', text: title }), el('p', { class: 'ak-q', text: line }), ...extra]);
        if (!row) {
            sheet.body.replaceChildren(top(KIND_ART[q.kind] || 'key', 'This needs the owner\'s OK'), field('askWhy', 'Why? (you can leave it empty)', why), go);
        } else if (row.status === 'no') {
            clearInterval(timer);
            sheet.setSub('Answered');
            sheet.body.replaceChildren(top('key', `${row.answered_by || 'The owner'} did not allow it`), btn('Close', { cls: 'tt-wide', onclick: () => sheet.close() }));
        } else {
            sheet.setSub('Waiting for the answer');
            sheet.body.replaceChildren(top('clock', 'Waiting for the owner', [
                el('p', { class: 'ak-mini', text: phones ? 'Sent to the owner\'s phone. You can close this: the answer also comes in 🔔.' : 'The owner has no phone alerts on. Call them: they open 🔔 in DrillRig and tap Allow.' })
            ]), el('div', { class: 'ak-acts' }, [
                btn('Take it back', { cls: 'ak-back', onclick: async () => { try { await askRpc('drillrig_ask_cancel', { p_id: row.id }); putRow({ ...row, status: 'gone' }); } catch (e) { sheet.say(e.message); return; } sheet.close(); } }),
                btn('Close', { kind: 'pri', onclick: () => sheet.close() })
            ]));
        }
        paintIcons();
    }
    render();
    return sheet;
}

/** New answers for this person: do what was allowed, say what was not. Each answer once. */
function takeAnswers(app) {
    if (!isStaff()) return;
    for (const row of myAsks()) {
        if (row.status === 'waiting' || isDone(row.id)) continue;
        markDone(row.id);
        const here = openAsk?.id === row.id ? openAsk : null;
        if (row.status !== 'yes') { if (here) here.render(); else app.showToast?.(`🔒 ${row.answered_by || 'The owner'} did not allow it: ${plain(row)}`); continue; }
        if (row.kind === 'discount' || row.kind === 'bill_change') addGrant(grantOf(row));
        here?.close();
        try {
            if (here?.onYes) here.onYes(row);
            else if (doIt[row.kind]) doIt[row.kind](row);
            else app.showToast?.(`✅ ${row.answered_by || 'The owner'} said yes: ${plain(row)}`);
        } catch (e) { console.warn('[asks]', e); app.showToast?.('⚠️ The owner said yes, but it could not be done here. Try it again.'); }
    }
    openAsk?.render();
}

/** A saved bill's / a new bill's question before saving. true = stopped, the ask page is open. */
function askBeforeBillSave(app, res, cust) {
    if (!isStaff()) return false;
    const old = app.loadedHistoryBillId ? (app.history || []).find((h) => h.id === app.loadedHistoryBillId) || null : null;
    const q = billSaveQuestion(app.brand, { old, res, cust });
    return q ? askUnlessAllowed(app, q, () => app.saveCurrentBillToHistory({ allowDuplicate: true, allowFuture: true })) : false;
}
/** Discount typed with a payment. */
function askBeforePaymentDiscount(app, item, discount, again) {
    if (!canAsk(app, 'discount') || !(discount > 0)) return false;
    return askUnlessAllowed(app, { kind: 'discount', bill: String(item.id), ref: 'pay', info: { billNo: item.billNo, cust: item.custName, total: Math.round(Number(item.snapshot?.grandTotal) || 0), discount } }, again);
}
function askUnlessAllowed(app, q, again) {
    const ok = grants().find((g) => grantCovers(g, q));
    if (ok) { dropGrant(ok.id); return false; } // one OK, one save
    askOwner(app, { ...q, onYes: again });
    return true;
}

// ── Owner: Needs your OK ──
async function answer(app, row, yes, card) {
    card?.classList.add('is-busy');
    try {
        const res = await askRpc('drillrig_decide', { p_company: getAccess().companyId, p_id: row.id, p_yes: yes });
        const now = res.row || { ...row, status: yes ? 'yes' : 'no' };
        if (now.kind === 'bill_delete' && now.status === 'yes') keepInBin(app, [now.bill]);
        putRow(now);
        app.showToast?.(res.already ? (now.status === 'gone' ? 'ℹ️ This question was taken back' : `ℹ️ ${now.answered_by || 'Someone'} already answered: ${now.status === 'yes' ? 'allowed' : 'not allowed'}`)
            : yes ? `✅ Allowed · ${row.by}` : `🔒 Not allowed · ${row.by}`);
        if (now.kind === 'bill_delete' && now.status === 'yes') syncNow();
    } catch (e) { card?.classList.remove('is-busy'); app.showToast?.(`⚠️ ${e.message}`); }
}
/** A bill deleted by an answer also goes to this owner's Recycle bin (30 days), like any deleted bill. */
function keepInBin(app, ids) {
    const have = new Set(readBin().filter((e) => e.kind === 'bill').map((e) => String(e.item?.id)));
    const bills = (app.history || []).filter((h) => ids.includes(String(h.id)) && !have.has(String(h.id)));
    if (bills.length) binAdd('bill', JSON.parse(JSON.stringify(bills)));
}

/** The Notifications page part: owner = questions to answer; staff = what they asked. [] when there is nothing. */
export function askCards(app) {
    if (getRole() === 'owner') {
        const list = needsMyOk();
        if (!list.length) return [];
        return [el('div', { class: 'nt-lbl', text: 'Needs your OK' }), ...list.map((r) => {
            const card = el('div', { class: 'ak-card' }, [
                el('div', { class: 'ak-row' }, [pic(KIND_ART[r.kind] || 'key', 40), el('div', { class: 'ak-tx' }, [
                    el('span', { class: 'ak-who' }, [el('strong', { text: r.by }), el('small', { text: ago(r.at) })]),
                    el('span', { class: 'ak-line', text: askLine(r.kind, r.info) }),
                    r.info?.note ? el('small', { class: 'ak-note', text: `“${r.info.note}”` }) : null])]),
                el('div', { class: 'ak-acts' }, [btn("Don't allow", { cls: 'ak-no', onclick: () => answer(app, r, false, card) }), btn('Allow', { kind: 'pri', cls: 'ak-yes', onclick: () => answer(app, r, true, card) })])
            ]);
            return card;
        })];
    }
    const list = isStaff() ? myAsks().slice(0, 6) : [];
    if (!list.length) return [];
    const say = { waiting: 'Waiting', yes: 'Allowed', no: 'Not allowed' };
    return [el('div', { class: 'nt-lbl', text: 'You asked the owner' }), el('div', { class: 'nt-cards' }, list.map((r) => el('div', { class: 'ak-mine' }, [
        el('span', { class: 'ak-line', text: plain(r) }), el('b', { class: `ak-st is-${r.status}`, text: say[r.status] || '' })])))];
}

// ── A tap on a phone message ──
async function openAlertBill(app, id) {
    if (!isSafeId(String(id || ''))) return;
    const find = () => (app.history || []).find((h) => String(h.id) === String(id));
    if (!find()) { app.showToast?.('Getting the bill…'); syncNow(); }
    for (let i = 0; i < 24 && !find(); i++) await new Promise((r) => setTimeout(r, 500));
    const b = find();
    if (b) app.openBillDetailModal?.(b.id); else app.showToast?.('ℹ️ This bill is not on this phone yet. Look in Bills.');
}

export function initApprovals(app) {
    if (typeof document === 'undefined' || !app) return;
    app.askBeforeBillSave = (res, cust) => askBeforeBillSave(app, res, cust);
    app.askBeforePaymentDiscount = (item, disc, again) => askBeforePaymentDiscount(app, item, disc, again);
    onAllowed('pay_edit', (row) => app.applyAllowedPayment?.(row));
    onAllowed('pay_remove', (row) => app.applyAllowedPayment?.(row));
    onAllowed('bill_delete', (row) => { app.showToast?.(`🗑️ ${row.answered_by || 'The owner'} deleted bill #${row.info?.billNo || ''}`); syncNow(); });
    onAllowed('discount', (row) => app.showToast?.(`✅ Discount ₹${Math.round(row.info?.discount || 0).toLocaleString('en-IN')} allowed. Save it now.`));
    onAllowed('bill_change', (row) => app.showToast?.(`✅ New total of #${row.info?.billNo || ''} allowed. Change the bill and save it now.`));

    let known = null; // questions already on this phone: only a new one gets a toast
    window.addEventListener('drillrig:asks-changed', () => {
        takeAnswers(app);
        const ids = needsMyOk().map((r) => r.id);
        const fresh = known ? needsMyOk().filter((r) => !known.includes(r.id)) : [];
        known = ids;
        if (fresh.length) app.showToast?.(`🔑 ${fresh[0].by} needs your OK. Tap 🔔`);
    });
    // Bills deleted by an answer given on the phone message: keep a copy in the bin before they go.
    app.onCloudRemovedBills = (bills) => {
        if (isOwnerOrLocal() && bills.length <= 20) {
            const copies = JSON.parse(JSON.stringify(bills));
            refreshAsks().then(() => {
                const ok = new Set(askRows().filter((r) => r.kind === 'bill_delete' && r.status === 'yes').map((r) => r.bill));
                const have = new Set(readBin().filter((e) => e.kind === 'bill').map((e) => String(e.item?.id)));
                const keep = copies.filter((b) => ok.has(String(b.id)) && !have.has(String(b.id)));
                if (keep.length) binAdd('bill', keep);
            });
        }
    };

    // When to look: on open, back in front, a push arrived, and now and then after a sync. Few calls.
    const look = (maxAge) => { if (document.visibilityState === 'visible') refreshAsks(maxAge); };
    setTimeout(() => look(0), 2500);
    document.addEventListener('visibilitychange', () => look(20000));
    window.addEventListener('drillrig:sync-status', (e) => { if (e.detail?.kind === 'ok') look(myAsks().some((r) => r.status === 'waiting') ? 20000 : 120000); });
    let company = getAccess()?.companyId || null;
    window.addEventListener('drillrig:sync-status', () => { const c = getAccess()?.companyId || null; if (c !== company) { company = c; known = null; forgetAsks(); look(0); } });
    navigator.serviceWorker?.addEventListener?.('message', (e) => {
        if (e.data?.type === 'drillrig-alert') { refreshAsks(); syncNow(); }
        if (e.data?.type === 'drillrig-open-bill') openAlertBill(app, e.data.id);
    });
    try {
        const u = new URL(location.href);
        const id = u.searchParams.get('openbill');
        if (id) { u.searchParams.delete('openbill'); history.replaceState(history.state, '', u.pathname + (u.search || '') + u.hash); setTimeout(() => openAlertBill(app, id), 1800); }
    } catch { /* ignore */ }
}
