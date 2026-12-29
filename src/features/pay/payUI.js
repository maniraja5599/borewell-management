// 2 Charging, option A (owner, 13 Dec 2026): Menu → Your plan → Pay. Choose rigs and months, pay the
// DrillRig UPI an own amount, and the plan starts by itself (payExact.js, SQL 0070). When that does not work: the 12-digit UTR,
// the admin checks it and the rigs show "Paid till …" (SQL 0033). One last date for all rigs (owner, 28 Dec 2026, SQL 0078). A saved coupon and My balance come off by themselves (SQL 0058); when they cover
// everything there is no UPI and no UTR. Owner only. Nothing locks before Free Early Access ends (31 March 2027);
// paid months always start after the free / paid time already given.
import { getSupabase } from '../../cloud/auth.js';
import { getAccess, visibleRigs, onAccessChange } from '../../cloud/access.js';
import { syncNow } from '../../cloud/sync.js';
import { PLANS, isEarlyAccess, earlyAccessEndLabel } from '../../config/plans.js';
import { el, btn, openSheet } from '../../ui/sheet.js';
import { payRow } from '../reminders/cardRows.js';
import { rigPlanStatus } from '../team/rigPlan.js';
import { slot3d } from '../../ui/icons3d.js';
import { rigSlot } from '../../ui/rigArt.js';
import { cachedRewards, inr as rupees, loadRewards, placeWord, planPrices, rigsInOrder } from '../team/rewardsStore.js';
import { inPlayApp } from '../../platform/playApp.js';
import { forget, payExact, waiting } from './payExact.js';
import { payHelp } from '../support/contact.js';
import { phoneKind, upiAppButtons } from './upiApps.js';
import { openPayments } from './payments.js';
import { oneDate, paiseText, payQuote, payRows, periodText, upiLink, cleanUtr, rigsToRenew } from './payMath.js';

const inr = (n) => `${n < 0 ? '− ' : ''}${rupees(Math.abs(n))}`;
const s = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const dayLabel = (t) => (t ? new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '');
const place = (step) => { const w = placeWord(step); return `${w[0].toUpperCase()}${w.slice(1)} rig`; };
const isOwner = () => getAccess()?.role === 'owner';

async function rpc(name, args) {
    const sb = await getSupabase();
    const { data, error } = await sb.rpc(name, args);
    if (error) throw new Error(/function .* does not exist|schema cache/i.test(error.message || '') ? 'Payments are not switched on yet. Please try again later.' : (error.message || 'Could not reach DrillRig'));
    return data;
}

/** rigs = ids that are ticked, months = 12, 6, 1 or 0 (only till the last date). rigId: this rig; when it ends before the others only its missing days. */
export function openPay(app, { rigId = null, rigs: ids = null, months = null } = {}) {
    const a = getAccess();
    if (!a || !isOwner()) return null;
    const rigs = visibleRigs();
    const short = oneDate(getAccess().rigs).short.map((x) => x.id);
    const alone = rigId && short.includes(rigId);
    const st = { picked: new Set(ids || (alone ? [rigId] : rigs.map((r) => r.id))), months: months ?? (alone ? 0 : 12), step: 'choose', utr: '' };
    let founding; let r;
    const fresh = () => { r = cachedRewards(); founding = r?.plan ? r.plan.founding : isEarlyAccess(); };
    fresh();
    const sh = openSheet({ title: rigs.length > 1 ? 'Pay for your rigs' : 'Pay for your rig', sub: rigs.length > 1 ? 'One payment, one last date for all' : 'Vehicles and staff are free', ic: 'wallet', onClose: () => apps?.stop() });

    const sum = (m, more = {}, all = false) => payQuote({ rigs: rigsInOrder(rigs).map((g) => ({ ...g, picked: all || st.picked.has(g.id) })), hidden: getAccess().rigs.filter((g) => g.archived),
        prices: planPrices(), plan: { early: founding, ...r?.plan }, months: m, ...more });
    /** "1 year", "till 31 Mar 2028". */
    const span = (q) => (st.months ? periodText(st.months) : `till ${dayLabel(q?.till || oneDate(getAccess().rigs).till)}`);
    const quote = () => sum(st.months, { offers: r?.offers, balance: r?.balance?.now });
    const history = el('button', { type: 'button', class: 'tt-btn py-go', text: 'My payments and receipts', onclick: () => openPayments(app) });

    function choose() {
        const q = quote();
        const head = isEarlyAccess()
            ? el('div', { class: 'py-free' }, [`🎁 Free until ${earlyAccessEndLabel()}. ${founding ? 'Your first year is half price. ' : ''}Nothing stops before then — paid months start after it.`])
            : null;
        const all = st.picked.size === rigs.length;
        const prices = planPrices();
        const rigBox = el('div', { class: 'py-card' }, [el('div', { class: 'py-rh' }, [
            el('h3', { text: rigs.length > 3 ? `Which rigs? · ${st.picked.size} of ${rigs.length}` : 'Which rigs?' }),
            rigs.length > 3 ? el('button', { type: 'button', class: 'py-all', text: all ? 'Clear all' : 'Tick all', onclick: () => { st.picked = new Set(all ? [] : rigs.map((r) => r.id)); choose(); } }) : null
        ]), ...rigsInOrder(rigs).map((r) => {
            const plan = rigPlanStatus(r);
            const cb = el('input', { type: 'checkbox', checked: st.picked.has(r.id) });
            cb.addEventListener('change', () => { if (cb.checked) st.picked.add(r.id); else st.picked.delete(r.id); choose(); });
            const line = q.ok ? q.rigs.find((x) => x.id === r.id) : null;
            return el('label', { class: 'py-rig' }, [cb, prices ? rigSlot('py-rig-ic', r, 34) : null, el('span', {}, [el('strong', { text: r.name || 'Rig' }), line ? el('small', { text: place(line.step) }) : null, el('small', { text: plan.line }), line?.days && st.months ? el('small', { text: `with ${s(line.days, 'day')} till the date of the others` }) : null]),
                line ? el('b', { class: 'py-price' }, [inr(line.pay), line.off ? el('small', { class: 'is-less', text: `${inr(line.off)} off` }) : null]) : null]);
        })]);
        const periods = el('div', { class: `py-periods${short.length ? ' is-4' : ''}` }, [...(short.length ? [{ months: 0 }] : []), ...PLANS.periods].map((p) => {
            const x = sum(p.months, {}, !st.picked.size); // for the rigs that are ticked
            const off = !p.months ? 0 : x.ok ? Math.floor((x.ahead * 100) / x.full + 0.05) : p.offPct;
            return el('button', { type: 'button', class: `py-period${p.months === st.months ? ' is-on' : ''}`, 'aria-pressed': String(p.months === st.months), onclick: () => { st.months = p.months; if (!p.months && !short.some((id) => st.picked.has(id))) st.picked = new Set(short); choose(); } }, [
                el('strong', { text: p.months ? periodText(p.months) : `Till ${dayLabel(oneDate(getAccess().rigs).till)}` }),
                el('span', { text: !x.ok ? '' : !p.months ? 'Only the days left' : short.length ? inr(x.after) : `${inr(x.after / p.months)}/month` }),
                off ? el('small', { text: `SAVE ${off}%` }) : null
            ]);
        }));
        const total = q.ok ? el('div', { class: 'py-card py-total' }, [
            ...payRows(q).map(([k, v]) => el('div', { class: `py-trow${v < 0 ? ' is-off' : ''}` }, [el('span', { text: k }), el('b', { text: inr(v) })])),
            el('div', { class: 'py-trow is-sum' }, [el('span', { text: 'To pay' }), el('b', { text: inr(q.total) })]),
            el('p', { class: 'py-till', text: `${q.count === 1 ? 'Paid' : 'All of them paid'} till ${dayLabel(q.till)}.` })
        ]) : el('div', { class: 'py-card py-soon' }, [q.reason === 'price'
            ? `The price will be shown here before 1 March 2027. Till ${earlyAccessEndLabel()} everything is free.`
            : q.reason === 'none' ? 'These rigs already run till the last date. Choose how long to renew.'
            : 'Choose at least one rig.']);
        const later = prices && rigs.length > 1 ? el('div', { class: 'py-card py-left' }, [slot3d('rp-ic', 'calendar-check', 34), el('span', {}, [el('strong', { text: 'If you hide a rig later' }), el('small', { text: 'Its paid time waits. Show it again or add a new lorry in its place, with nothing to pay.' })])]) : null;
        sh.body.replaceChildren(...[head, el('h3', { class: 'py-h', text: 'How long?' }), periods, rigBox, total,
            q.ok && q.balance && q.left ? el('div', { class: 'py-card py-left' }, [slot3d('rp-ic', 'wallet', 30), el('span', {}, [el('strong', { text: `${inr(q.left)} left in My balance` }), el('small', { text: 'It stays for your next payment' })])]) : null, later,
            q.ok && !q.total ? btn(q.balance ? 'Use my balance' : 'Use my coupon', { kind: 'pri', cls: 'py-go', onclick: (e) => useBalance(e.currentTarget, q) })
                : btn(q.ok ? `Pay ${inr(q.total)} by UPI` : 'Pay by UPI', { kind: 'pri', cls: 'py-go', disabled: !q.ok, onclick: (e) => check(e.currentTarget) }),
            q.ok && q.total ? el('p', { class: 'py-note', text: 'The price can go up later. We tell you 30 days before.' }) : null,
            history, payHelp(app)].filter(Boolean));
    }

    const ask = (name, args) => rpc(name, { p_company: a.companyId, p_rigs: [...st.picked], p_months: st.months, ...args });
    /** Before any money is sent the server says the amount: a coupon or a price can be newer than what this phone knows. */
    async function check(b) {
        b.disabled = true;
        try {
            const q = await ask('drillrig_pay_quote', {});
            if (!q?.ok) { sh.say(q?.error || 'Could not check the amount. Try again.'); b.disabled = false; return; }
            if (q.total !== quote().total) { await again('The amount changed. Check it once more.'); return; }
            // The own amount; a server or a sum without one (too small): the way with the UPI number.
            const o = await ask('drillrig_pay_order', {}).catch(() => null);
            if (o?.ok && o.total !== q.total) { await again('The amount changed. Check it once more.'); return; }
            st.step = 'upi';
            if (o?.paise) exact({ id: o.id, company: a.companyId, paise: o.paise, total: q.total, at: Date.now(), rigs: [...st.picked], months: st.months, line: `${s(st.picked.size, 'rig')}, ${span(q)}` });
            else upi(q);
        } catch (e) { sh.say(e.message); b.disabled = false; }
    }
    function exact(o) {
        st.step = 'upi'; st.picked = new Set(o.rigs); st.months = o.months;
        payExact({ sh, app, o, ask: () => rpc('drillrig_pay_state', { p_order: o.id }), back: () => { st.step = 'choose'; choose(); }, byHand: () => upi({ total: o.total }, () => exact(o)),
            onPaid: (x) => { syncNow(); loadRewards({ force: true }).catch(() => {}); paid('Your plan is on', `${x.till ? `Paid till ${dayLabel(x.till)}. ` : ''}${paiseText(x.paise)} received${x.utr ? `, UPI number ${x.utr}` : ''}.`); } });
    }
    async function again(text) { await loadRewards({ force: true }).catch(() => {}); fresh(); choose(); sh.say(text); }
    async function useBalance(b, q) {
        b.disabled = true;
        try {
            const res = await ask('drillrig_submit_payment', { p_amount: 0, p_utr: null });
            if (res?.changed) { await again(res.error); return; }
            if (!res?.ok) { sh.say(res?.error || 'Could not send. Try again.'); b.disabled = false; return; }
            syncNow();
            loadRewards({ force: true }).catch(() => {});
            paid('Paid', `${s(st.picked.size, 'rig')}, ${span(q)}.${q.balance ? ` ${inr(q.balance)} came from My balance, ${inr(res.left)} is left.` : ''}`);
        } catch (e) { sh.say(e.message); b.disabled = false; }
    }

    let apps = null;
    function upi(q, before = null) {
        apps?.stop();
        apps = before || !phoneKind() ? null : upiAppButtons({ amount: q.total });
        const utrIn = el('input', { class: 'tt-input', id: 'payUtr', inputmode: 'numeric', maxlength: 16, placeholder: 'e.g. 434512345678', value: st.utr });
        utrIn.addEventListener('input', () => { st.utr = utrIn.value; });
        const send = btn('I have paid — send', {
            kind: 'pri', cls: 'py-go', onclick: async () => {
                const utr = cleanUtr(utrIn.value);
                if (!utr) { sh.say('The UTR is the 12-digit number on the payment (in GPay: "UPI transaction ID").'); return; }
                send.disabled = true;
                try {
                    const r = await ask('drillrig_submit_payment', { p_amount: q.total, p_utr: utr });
                    if (!r?.ok) { sh.say(r?.error || 'Could not send. Try again.'); send.disabled = false; return; }
                    forget(); loadRewards({ force: true }).catch(() => {});
                    if (r.paid) { syncNow(); paid('Your plan is on', `${s(st.picked.size, 'rig')}, ${span(q)}.`); return; }
                    paid('Sent. Thank you!', `DrillRig will check your ${inr(q.total)} payment, usually within a few hours. The rigs then show "Paid till …" here and in Rigs & vehicles.`);
                } catch (e) { sh.say(e.message); send.disabled = false; }
            }
        });
        sh.body.replaceChildren(...[
            before ? null : el('div', { class: 'py-card py-upi' }, [
                el('small', { text: 'Pay to DrillRig' }), el('strong', { class: 'py-amt', text: inr(q.total) }),
                el('span', { class: 'py-upiid', text: PLANS.upiId }),
                el('small', { text: `${s(st.picked.size, 'rig')}, ${span(q)}` })
            ]),
            before ? null : phoneKind() ? apps.box : el('a', { class: 'tt-btn is-pri py-go', href: upiLink(q.total), text: 'Open a UPI app' }),
            before ? null : el('button', { type: 'button', class: 'tt-btn py-go', text: 'Copy UPI ID', onclick: () => navigator.clipboard?.writeText(PLANS.upiId).then(() => app?.showToast?.('UPI ID copied')).catch(() => {}) }),
            el('div', { class: 'py-card' }, [el('h3', { text: before ? 'UPI number' : 'After paying' }), el('div', { class: 'tt-field' }, [el('label', { for: 'payUtr', text: 'The 12-digit UTR from the payment' }), utrIn])]),
            send,
            el('button', { type: 'button', class: 'tt-btn py-back', text: before ? '‹ Back' : '‹ Change rigs or months', onclick: () => { if (before) { before(); return; } st.step = 'choose'; choose(); } }),
            payHelp(app, `${inr(q.total)}, ${s(st.picked.size, 'rig')}, ${span(q)}`)
        ].filter(Boolean));
    }

    function paid(title, text) {
        st.step = 'done';
        sh.body.replaceChildren(el('div', { class: 'py-card py-done' }, [
            el('strong', { text: title }),
            el('p', { text }),
            btn('Done', { kind: 'pri', cls: 'py-go', onclick: () => sh.close() })
        ]));
    }

    const o = waiting(a.companyId); // they paid and closed the page: go on waiting
    if (o) exact(o); else choose();
    loadRewards({ force: true }).then(() => { fresh(); if (st.step === 'choose' && sh.body.isConnected) choose(); }).catch(() => { /* no signal: the last known numbers */ });
    return sh;
}

/** Bills card for the owner: a rig's free / paid time ends within 15 days (only once it means something). */
export function initPayReminder(app) {
    if (typeof document === 'undefined' || !app || inPlayApp()) return; // no Pay page in the Play Store app
    app.openPay = (opts) => openPay(app, opts);
    app.openPayments = () => openPayments(app);
    const anchor = document.getElementById('emiCard') || document.getElementById('readingsCard');
    if (!anchor) return;
    const card = el('div', { class: 'un-card pp-card', id: 'payCard', hidden: true });
    anchor.insertAdjacentElement('afterend', card);
    const render = () => {
        // Only once there is a price to pay (planPrices); before that "Pay now" could not be pressed.
        const list = isOwner() && planPrices() ? rigsToRenew(visibleRigs()) : [];
        card.hidden = !list.length;
        if (!list.length) { card.replaceChildren(); return; }
        const x = list[0];
        const all = list.length > 1 && list.length === visibleRigs().length && list.every((y) => y.days === x.days); // one date: one line for all rigs
        if (all) x.rig = { ...x.rig, name: 'Your plan' };
        const head = x.days < 0 ? `${x.rig.name} ended` : x.days === 0 ? `${x.rig.name} ends today` : `${x.rig.name}: ${isEarlyAccess() ? 'free time' : 'paid time'} ends in ${x.days} day${x.days === 1 ? '' : 's'}`;
        card.classList.toggle('is-over', x.days < 0);
        card.ntRow = payRow({ rig: x.rig.name, days: x.days, free: isEarlyAccess(), more: all ? 0 : list.length - 1 });
        card.replaceChildren(
            el('div', { class: 'un-card-txt' }, [el('strong', { text: head }), el('small', { text: list.length > 1 && !all ? `+${list.length - 1} more rig${list.length === 2 ? '' : 's'} · pay by UPI` : 'Pay by UPI to keep cloud sync and staff' })]),
            el('div', { class: 'un-card-acts' }, [btn('Pay now', { kind: 'pri', onclick: () => openPay(app, { rigId: list.length === 1 ? x.rig.id : null }) })])
        );
    };
    onAccessChange(() => { try { render(); } catch { /* ignore */ } });
    window.addEventListener('drillrig:rewards-changed', () => { try { render(); } catch { /* ignore */ } });
    render();
}
