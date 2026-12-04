// Team & Rigs → "Offers & referrals" (owners; server migration 0021). Three things:
//  - a coupon code box (free days are added to every rig at once; discounts are kept for the
//    next renewal),
//  - this business's own referral code with a WhatsApp share link (drillrig.in/?ref=CODE),
//  - for a NEW business, "Were you referred?" (filled in by itself from a ?ref= link).
// Older servers (before 0021): the card is simply not shown. Nothing here touches bills.
import { getSupabase } from '../../cloud/auth.js';
import { getAccess, onAccessChange } from '../../cloud/access.js';
import { syncNow } from '../../cloud/sync.js';
import { storage } from '../../data/storage.js';
import { icon, paintIcons } from '../../ui/icon.js';

const REF_KEY = 'drillrig_ref_code';
const clean = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);
const appUrl = () => location.origin + location.pathname.replace(/[^/]*$/, '');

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

async function rpc(name, args) {
    const sb = await getSupabase();
    const { data, error } = await sb.rpc(name, args);
    if (error) {
        const e = new Error(error.message || 'Request failed');
        e.missing = /function .* does not exist|schema cache|Could not find/i.test(error.message || '');
        throw e;
    }
    return data;
}

/**
 * After sign-in: an owner of a business that came through a ?ref= link gets the code saved once.
 * Quiet: a toast only when it worked. Kept for later if the server is not ready (0021 missing).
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
            if (r?.ok) { app?.showToast?.(`🎁 ${r.message}`); syncNow(); }
        } catch (err) {
            if (!err.missing) clearRefCode();
        } finally { busy = false; }
    };
    onAccessChange(() => { tryIt(); });
    tryIt();
}

function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null || v === false) continue;
        if (k === 'text') node.textContent = v;
        else if (k === 'class') node.className = v;
        else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
        else node.setAttribute(k, v === true ? '' : v);
    }
    for (const c of [].concat(children)) if (c) node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    return node;
}
const button = (label, ic, cls, onclick) => el('button', { type: 'button', class: `tt-btn is-sm ${cls}`, onclick }, [ic ? icon(ic) : null, el('span', { text: label })]);
const STATUS = { pending: 'Waiting', rewarded: 'Rewarded', rejected: 'Not counted' };

/**
 * The card for the Team page. Returns a placeholder at once and fills it; removes itself when
 * the server has no rewards yet. onChanged() runs after days were added (refresh the rigs).
 */
export function rewardsCard({ company, app, onChanged }) {
    const card = el('div', { class: 'tt-card tt-rewards' }, [el('p', { class: 'tt-loading', text: 'Loading offers…' })]);
    const say = (box, text, ok) => { box.hidden = !text; box.className = `tt-rw-msg${ok ? ' is-ok' : ' is-bad'}`; box.textContent = text || ''; };

    async function load() {
        let r;
        try { r = await rpc('drillrig_my_rewards', { p_company: company }); } catch (err) {
            if (err.missing) { card.previousElementSibling?.classList.contains('tt-label') && card.previousElementSibling.remove(); card.remove(); return; }
            card.replaceChildren(el('p', { class: 'tt-loading is-bad', text: `Could not load offers: ${err.message}` }));
            return;
        }
        const s = r.settings || {};
        const link = `${appUrl()}?ref=${encodeURIComponent(r.code)}`;
        const shareText = `I use DrillRig for borewell bills on my phone.${s.referee_days ? ` Join with my link and get ${s.referee_days} free days:` : ' Try it:'} ${link}`;

        // Coupon
        const couponIn = el('input', { class: 'tt-input', type: 'text', placeholder: 'Coupon code', maxlength: 20, autocapitalize: 'characters', 'aria-label': 'Coupon code' });
        const couponMsg = el('p', { hidden: true });
        const apply = button('Apply', 'ticket', 'is-pri', async () => {
            const code = clean(couponIn.value);
            if (!code) { say(couponMsg, 'Type the coupon code first.'); return; }
            apply.disabled = true;
            try {
                const res = await rpc('drillrig_redeem_coupon', { p_company: company, p_code: code });
                say(couponMsg, res.ok ? `✅ ${res.message}` : res.error, res.ok);
                if (res.ok) { couponIn.value = ''; onChanged?.(); app?.showToast?.(`🎁 ${res.message}`); }
            } catch (err) { say(couponMsg, err.message); } finally { apply.disabled = false; }
        });

        // Were you referred?
        let referredBox = null;
        if (r.referred_by) {
            referredBox = el('p', { class: 'tt-note' }, [icon('heart-handshake'), el('span', { text: `You joined through ${r.referred_by.name}${r.referred_by.days ? ` · you got ${r.referred_by.days} free days` : ''}.` })]);
        } else if (r.can_enter_referral) {
            const refIn = el('input', { class: 'tt-input', type: 'text', placeholder: 'Their referral code', maxlength: 20, value: pendingRefCode() || '', 'aria-label': 'Referral code' });
            const refMsg = el('p', { hidden: true });
            const save = button('Save', 'check', '', async () => {
                const code = clean(refIn.value);
                if (!code) { say(refMsg, 'Type the code from the person who told you about DrillRig.'); return; }
                save.disabled = true;
                try {
                    const res = await rpc('drillrig_use_referral', { p_company: company, p_code: code });
                    if (res.ok) { clearRefCode(); onChanged?.(); app?.showToast?.(`🎁 ${res.message}`); load(); return; }
                    say(refMsg, res.error);
                } catch (err) { say(refMsg, err.message); } finally { save.disabled = false; }
            });
            referredBox = el('div', { class: 'tt-rw-block' }, [
                el('span', { class: 'tt-mini', text: 'Did someone tell you about DrillRig?' }),
                el('div', { class: 'tt-rw-row' }, [refIn, save]), refMsg]);
        }

        const referrals = r.referrals || [];
        card.replaceChildren(...[
            el('div', { class: 'tt-rw-block' }, [
                el('span', { class: 'tt-mini', text: 'Have a coupon?' }),
                el('div', { class: 'tt-rw-row' }, [couponIn, apply]), couponMsg,
                (r.coupons || []).length ? el('p', { class: 'tt-rw-used', text: `Used: ${r.coupons.map((c) => `${c.code} (${c.kind === 'days' ? `+${c.days} days` : c.kind === 'percent' ? `${Number(c.value)}% off${c.given ? ', given' : ', at next renewal'}` : `₹${Number(c.value)} off${c.given ? ', given' : ', at next renewal'}`})`).join(' · ')}` }) : null
            ]),
            s.on ? el('div', { class: 'tt-rw-block tt-rw-ref' }, [
                el('span', { class: 'tt-mini', text: 'Refer a borewell owner' }),
                el('p', { class: 'tt-rw-lead', text: `When a new business joins with your code and makes ${s.min_bills || 0} bill${s.min_bills === 1 ? '' : 's'}, you get ${s.referrer_days} free days on every rig.${s.referee_days ? ` They get ${s.referee_days} free days too.` : ''}` }),
                el('div', { class: 'tt-rw-code' }, [el('strong', { text: r.code }), el('small', { text: 'Your referral code' })]),
                el('div', { class: 'tt-rw-row' }, [
                    el('a', { class: 'tt-btn is-sm is-pri', href: `https://wa.me/?text=${encodeURIComponent(shareText)}`, target: '_blank', rel: 'noopener' }, [icon('share-2'), el('span', { text: 'Share on WhatsApp' })]),
                    button('Copy link', 'copy', '', () => navigator.clipboard?.writeText(link).then(() => app?.showToast?.('📋 Link copied')).catch(() => {}))
                ]),
                el('p', { class: 'tt-rw-used', text: referrals.length ? `${referrals.length} joined · ${r.earned_days || 0} free days earned` : 'Nobody has joined with your code yet.' }),
                referrals.length ? el('div', { class: 'tt-rw-list' }, referrals.slice(0, 10).map((x) => el('div', { class: 'tt-rw-item' }, [
                    el('span', { text: x.name }),
                    el('small', { class: `is-${x.status}`, text: x.status === 'pending' ? `${STATUS.pending} · ${x.bills}/${s.min_bills} bills` : x.status === 'rewarded' ? `+${x.days} days` : STATUS[x.status] })
                ]))) : null
            ]) : null,
            referredBox
        ].filter(Boolean));
        paintIcons();
    }
    load();
    return card;
}
