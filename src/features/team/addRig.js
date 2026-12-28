// "Add rig" (owner): one form, opened from Menu → Rigs & vehicles and from My plan (owner, 22 and 28 Dec 2026).
// One last date for all rigs: a new rig changes the amount, never the date. The page says the amount first; the rig is saved, then the Pay page opens.
import { getSupabase } from '../../cloud/auth.js';
import { applyRig, getAccess, getRole, hasRigs, nextRigPrefix, prefixTaken, visibleRigs } from '../../cloud/access.js';
import { syncNow } from '../../cloud/sync.js';
import { isEarlyAccess, earlyAccessEndLabel } from '../../config/plans.js';
import { cachedRewards, inr, loadRewards, planPrices, rigsInOrder } from './rewardsStore.js';
import { oneDate, payQuote, periodText } from '../pay/payMath.js';
import { EARLY_END, dayLabel } from './rigPlan.js';
import { el, openSheet } from '../../ui/sheet.js';
import { paintIcons } from '../../ui/icon.js';
import { slot3d } from '../../ui/icons3d.js';

const DAY = 864e5;
const s = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export const canAddRig = () => hasRigs() && (getRole() || 'owner') === 'owner';

/**
 * What one more rig costs: a new one, or own = a hidden one that is shown again. rigs = getAccess().rigs (hidden ones too), the rigs in use in the order of their price. Pure.
 *   place  a paid place is free (a hidden rig): nothing to pay        { till, paid, used }
 * A paid place moves to another lorry once in 30 days (owner, 28 Dec 2026): until then the answer also has wait = the day it may move.
 *   free   the free time is on and nobody has a plan: nothing to pay   { till, year, full } (year = its first year, null without prices)
 *   gap    only the days till the date of the others                   { till, days, total, price, per, half }
 *   soon   less than 30 days left: renew together, or only the gap     { till, days, total, all, allTill }
 *   start  no plan is on (ended): all rigs for a year                  { all, allTill }
 *   ask    no price is known on this phone                             { till }
 */
export function addRigPlan({ rigs, prices, plan = {}, own = null, now = Date.now() }) {
    const use = rigs.filter((r) => !r.archived); const hidden = rigs.filter((r) => r.archived && r.id !== own?.id);
    const all = oneDate(rigs, now); const { till } = all;
    const idle = all.idle.filter((r) => placeFree(r, now) || r.id === own?.id);
    const waits = all.idle.filter((r) => !idle.includes(r)).map((r) => Date.parse(r.place_from)); const wait = waits.length ? { wait: Math.min(...waits) } : {};
    const place = idle.reduce((a, r) => (Date.parse(r.paid_until) > Date.parse(a?.paid_until || 0) ? r : a), null);
    if (place && Date.parse(place.paid_until) >= till - DAY / 2) return { kind: 'place', till: Date.parse(place.paid_until), paid: use.length + idle.length, used: use.length };
    const extra = { trial_ends_at: use.map((r) => r.trial_ends_at).filter(Boolean).sort().pop() || null, paid_until: null, ...own, archived: false, id: 'new', picked: true };
    const quote = (months, all) => payQuote({ rigs: [...use.map((r) => ({ ...r, picked: all })), extra], hidden, months, prices, plan, now });
    if (!till && isEarlyAccess(now)) {
        const y = quote(12, true); const x = y.ok ? y.rigs.find((r) => r.id === 'new') : null;
        return { kind: 'free', till: EARLY_END, year: x ? x.pay : null, full: x ? x.amount : null };
    }
    if (!prices) return { kind: 'ask', till, ...wait };
    const year = quote(12, true);
    if (!till) return { kind: 'start', all: year.after, allTill: year.till };
    const g = quote(0, false);
    if (!g.ok) return { kind: 'free', till, year: null, full: null }; // its free time runs as long as the plan of the others
    const x = g.rigs[0]; const out = { kind: 'gap', till, days: x.days, total: g.after, sum: x.gap, off: x.off, ...wait };
    return Math.ceil((till - now) / DAY) <= 30 ? { ...out, kind: 'soon', all: year.after, allTill: year.till } : out;
}

/** The place came to this lorry less than 30 days ago: it stays there for now. Pure. */
export const placeFree = (r, now = Date.now()) => !(Date.parse(r?.place_from || '') > now);
export const waitText = (wait) => `The paid place of the hidden rig can move to another lorry from ${dayLabel(wait)}. A place moves once in 30 days.`;

const amount = (top, big, line) => el('div', { class: 'pb-hero is-amt', id: 'arAmount' }, [el('small', { text: top }), el('b', { class: 'pb-dt', text: big }), el('small', { text: line })]);
const say = (title, text) => el('div', { class: 'pb-card pb-pd pb-say' }, [slot3d('rp-ic', 'rig', 36), el('span', {}, [el('b', { text: title }), el('small', { text })])]);

export function openAddRig(app, { onDone = null } = {}) {
    const company = getAccess()?.companyId;
    if (!company || !canAddRig()) { app?.showToast?.('Only the owner can add a rig.'); return null; }
    const name = el('input', { type: 'text', id: 'arName', placeholder: 'e.g. TN 28 AB 1234', maxlength: '60', class: 'tt-input', autocomplete: 'off' });
    const prefix = el('input', { type: 'text', id: 'arPrefix', value: nextRigPrefix({ brandPrefix: app?.brand?.billPrefix }), maxlength: '6', class: 'tt-input tt-prefix', autocomplete: 'off' });
    const no = visibleRigs().length + 1; const title = `Rig ${no}`;
    let busy = false; let whole = true; // less than 30 days left: renew all together is the first choice
    let q; let pay = null; // what opens after the rig is saved
    const save = el('button', { type: 'button', class: 'tt-btn is-pri tt-wide pb-pay', id: 'arGo', onclick: () => add() });
    const sheet = openSheet({ title: 'Add rig', sub: title, ic: 'rig', onClose: () => window.removeEventListener('drillrig:rewards-changed', paint) });
    async function add() {
        if (busy) return;
        if (!name.value.trim()) { sheet.say('Type the rig name or lorry number.'); name.focus(); return; }
        const taken = prefixTaken(prefix.value, { brandPrefix: app?.brand?.billPrefix });
        if (taken) { sheet.say(taken); prefix.focus(); return; }
        busy = true; save.disabled = true;
        const then = pay;
        try {
            const sb = await getSupabase();
            const { data, error } = await sb.rpc('drillrig_save_rig', { p_company: company, p_rig: null, p_name: name.value.trim(), p_prefix: prefix.value.trim() });
            if (error) throw new Error(error.message || 'Could not add the rig');
            const { others, ...rig } = data || {};
            applyRig(rig); // in the list now; the sync brings the rest
            (others || []).forEach((r) => applyRig(r));
            syncNow();
            sheet.close();
            app?.showToast?.('Rig added');
            window.dispatchEvent(new CustomEvent('drillrig:vehicles-changed'));
            onDone?.(rig);
            if (then && app?.openPay) app.openPay(then === 'all' ? { months: 12 } : { rigs: [rig.id], months: 0 });
        } catch (err) { sheet.say(err.message); } finally { busy = false; save.disabled = false; }
    }
    const info = el('div', { class: 'ar-info' });
    function paint() {
        const plan = cachedRewards()?.plan;
        const prices = app?.openPay ? planPrices() : null; // never in the Play app
        q = addRigPlan({ rigs: [...rigsInOrder(visibleRigs()), ...getAccess().rigs.filter((r) => r.archived)], prices, plan: { ...plan, early: plan?.early ?? plan?.founding } });
        const both = no === 2 ? 'Both rigs' : 'All rigs';
        const same = q.till ? say(`${both} end on ${dayLabel(q.till)}`, no === 2 ? 'The date of your first rig does not change' : 'The dates of your other rigs do not change') : null;
        const choice = (on, t, sub, price, pick) => el('button', { type: 'button', class: `pb-card pb-ch${on ? ' is-on' : ''}`, 'aria-pressed': String(on), onclick: () => { whole = pick; paint(); } }, [el('i', { 'aria-hidden': 'true' }), el('span', {}, [el('b', { text: t }), el('small', { text: sub })]), el('b', { text: inr(price) })]);
        let text = 'Add rig'; pay = null; let box = [];
        if (q.kind === 'place') box = [amount('To pay now', inr(0), `You have paid for ${s(q.paid, 'rig')} and use ${q.used}`), say(`Till ${dayLabel(q.till)}`, 'It takes the paid place of the hidden rig')];
        else if (q.kind === 'free') box = [amount('To pay now', inr(0), `Free till ${dayLabel(q.till)}`), q.year !== null ? el('div', { class: 'pb-card pb-pd' }, [el('h4', { text: `${title}, after that` }),
            el('div', { class: 'pb-kv' }, [el('span', { text: q.year < q.full ? 'First year' : 'A year' }), el('b', { text: inr(q.year) })]), q.year < q.full ? el('div', { class: 'pb-kv' }, [el('span', { text: 'Then, a year' }), el('b', { text: inr(q.full) })]) : null]) : null];
        else if (q.kind === 'gap') {
            box = [amount(`To pay now for ${title}`, inr(q.total), `for ${s(q.days, 'day')}, till ${dayLabel(q.till)}`),
                q.off ? el('div', { class: 'pb-card pb-pd' }, [el('h4', { text: 'How it is counted' }), el('div', { class: 'pb-kv' }, [el('span', { text: `${title}, ${s(q.days, 'day')}` }), el('b', { text: inr(q.sum) })]), el('div', { class: 'pb-kv' }, [el('span', { text: 'First year, half price' }), el('b', { text: `− ${inr(q.off)}` })])]) : null, same];
            pay = 'gap'; text = `Add rig and pay ${inr(q.total)}`;
        } else if (q.kind === 'soon') {
            const left = Math.max(1, Math.ceil((q.till - Date.now()) / DAY));
            box = [el('p', { class: 'pb-nt', text: `Your plan ends in ${s(left, 'day')}, on ${dayLabel(q.till)}.` }),
                choice(whole, `Add and renew for ${periodText(12)}`, `${both} till ${dayLabel(q.allTill)}`, q.all, true), choice(!whole, `Only till ${dayLabel(q.till)}`, `Then renew ${no === 2 ? 'both' : 'all'} rigs`, q.total, false)];
            pay = whole ? 'all' : 'gap'; text = `Add rig and pay ${inr(whole ? q.all : q.total)}`;
        } else if (q.kind === 'start') {
            box = [amount(`To pay for ${s(no, 'rig')}, ${periodText(12)}`, inr(q.all), `till ${dayLabel(q.allTill)}`), say('Your plan has ended', 'One payment starts it again for all rigs')];
            pay = 'all'; text = `Add rig and pay ${inr(q.all)}`;
        } else box = [say('It has its own bill numbers', q.till ? `The same last date as your other rigs, ${dayLabel(q.till)}` : `Everything is free till ${earlyAccessEndLabel()}`)];
        if (q.wait) box.push(el('p', { class: 'pb-nt', id: 'arWait', text: waitText(q.wait) }));
        save.textContent = text;
        info.replaceChildren(...box.filter(Boolean), save);
        paintIcons();
    }
    sheet.body.replaceChildren(el('div', { class: 'tt-card tt-form' }, [
        el('div', { class: 'tt-fields' }, [
            el('div', { class: 'tt-field' }, [el('label', { for: 'arName', text: 'Rig name / lorry number' }), name]),
            el('div', { class: 'tt-field is-short' }, [el('label', { for: 'arPrefix', text: 'Bill prefix' }), prefix])
        ])]), info);
    window.addEventListener('drillrig:rewards-changed', paint);
    paint();
    loadRewards({ force: true }).catch(() => { /* no signal: the last known prices */ });
    return sheet; // no cursor in the name by itself: the keyboard would hide what there is to pay
}
