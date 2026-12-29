// Coupons and referral codes: what the person brings in (server: SQL 0021, 0044).
//  - ?ref=CODE in the address is kept for 30 days and saved by itself after sign-in;
//  - couponBox() and codeBox(): the two small boxes on "My plan" and "Refer and earn".
// The numbers themselves are in rewardsStore.js; the pages are planPage.js and referPage.js.
import { getAccess, onAccessChange } from '../../cloud/access.js';
import { syncNow } from '../../cloud/sync.js';
import { storage } from '../../data/storage.js';
import { btn, el } from '../../ui/sheet.js';
import { loadRewards, rewardsRpc as rpc } from './rewardsStore.js';

const REF_KEY = 'drillrig_ref_code';
const clean = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);

/** Read ?ref= from the address bar, keep it for 30 days, and remove it from the address. */
export function captureRefCode() {
    try {
        const url = new URL(window.location.href);
        const code = clean(url.searchParams.get('ref'));
        if (!code) return null;
        storage.setRaw(REF_KEY, JSON.stringify({ code, at: Date.now() }));
        url.searchParams.delete('ref');
        window.history.replaceState(null, '', url.pathname + (url.search || '') + url.hash);
        return code;
    } catch { return null; }
}
export function pendingRefCode() {
    try {
        const v = JSON.parse(storage.getRaw(REF_KEY) || 'null');
        if (!v?.code) return null;
        if (Date.now() - (v.at || 0) > 30 * 864e5) { clearRefCode(); return null; }
        return v.code;
    } catch { return null; }
}
export function clearRefCode() { try { storage.remove(REF_KEY); } catch { /* ignore */ } }

/**
 * After sign-in: an owner of a business that came through a ?ref= link gets the code saved once.
 * Quiet: a toast only when it worked. The code goes only when the server has answered: with no signal it stays
 * and is tried again when the internet is back or the app opens again (30 days at the most).
 */
export function initReferralAutoApply(app) {
    let busy = false;
    const tryIt = async () => {
        const code = pendingRefCode();
        const a = getAccess();
        if (!code || busy || !a?.companyId || a.role !== 'owner') return;
        busy = true;
        try {
            const r = await rpc('drillrig_use_referral', { p_company: a.companyId, p_code: code });
            clearRefCode();
            if (r?.ok) { app?.showToast?.(`🎁 ${r.message}`); syncNow(); loadRewards({ force: true }).catch(() => {}); }
        } catch { /* no answer: the code stays for the next try */ } finally { busy = false; }
    };
    onAccessChange(() => { tryIt(); });
    window.addEventListener('online', () => { tryIt(); });
    tryIt();
}

/** A one-line box: type a code, tap the button, the answer under it. */
function askBox({ id, label, placeholder, action, value = '', empty, run }) {
    const inp = el('input', { id, class: 'tt-input rp-code-in', type: 'text', placeholder, maxlength: 20, autocapitalize: 'characters', autocomplete: 'off', value });
    const msg = el('p', { class: 'rp-msg', role: 'status', hidden: true });
    const say = (t, ok) => { msg.hidden = !t; msg.className = `rp-msg ${ok ? 'is-ok' : 'is-bad'}`; msg.textContent = t || ''; };
    const b = btn(action, { kind: 'soft', onclick: async () => {
        const code = clean(inp.value);
        if (!code) { say(empty); inp.focus(); return; }
        b.disabled = true;
        try {
            const res = await run(code);
            say(res.ok ? res.message : res.error, res.ok);
            if (res.ok) inp.value = '';
        } catch (err) { say(err.message); } finally { b.disabled = false; }
    } });
    return el('div', { class: 'rp-card' }, [el('label', { class: 'rp-t', for: id, text: label }), el('div', { class: 'rp-row' }, [inp, b]), msg]);
}

export const couponBox = ({ app, onDone }) => askBox({
    id: 'rpCoupon', label: 'Have a coupon?', placeholder: 'Coupon code', action: 'Apply', empty: 'Type the coupon code first.',
    run: async (code) => {
        const res = await rpc('drillrig_redeem_coupon', { p_company: getAccess()?.companyId, p_code: code });
        if (res.ok) { app?.showToast?.(`🎁 ${res.message}`); syncNow(); await onDone?.(); }
        return res;
    }
});

export const codeBox = ({ app, onDone }) => askBox({
    id: 'rpRef', label: 'Did someone tell you about DrillRig?', placeholder: 'Their code', action: 'Save', value: pendingRefCode() || '',
    empty: 'Type the code from the person who told you about DrillRig.',
    run: async (code) => {
        const res = await rpc('drillrig_use_referral', { p_company: getAccess()?.companyId, p_code: code });
        if (res.ok) { clearRefCode(); app?.showToast?.(`🎁 ${res.message}`); syncNow(); await onDone?.(); }
        return res;
    }
});
