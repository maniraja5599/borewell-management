// 2 Charging, option A (owner, 13 Dec 2026): Menu → Your plan → Pay. Choose rigs and months, pay the
// DrillRig UPI (8300030123@ybl), send the 12-digit UTR; the admin checks it and the rigs show
// "Paid till …" (SQL 0033). A saved coupon and My balance come off by themselves (SQL 0058); when they cover
// everything there is no UPI and no UTR. Owner only. Nothing locks before Free Early Access ends (31 March 2027);
// paid months always start after the free / paid time already given.
import { getSupabase } from '../../cloud/auth.js';
import { getAccess, visibleRigs, onAccessChange } from '../../cloud/access.js';
import { syncNow } from '../../cloud/sync.js';
import { PLANS, isEarlyAccess, earlyAccessEndLabel } from '../../config/plans.js';
import { el, btn, openSheet } from '../../ui/sheet.js';
import { payRow } from '../reminders/cardRows.js';
import { rigPlanStatus, rigTill } from '../team/rigPlan.js';
import { slot3d } from '../../ui/icons3d.js';
import { rigSlot } from '../../ui/rigArt.js';
import { cachedRewards, inr as rupees, firstRig, loadRewards, planMore, planPrice } from '../team/rewardsStore.js';
import { payQuote, payRows, upiLink, cleanUtr, rigsToRenew } from './payMath.js';

const inr = (n) => `${n < 0 ? '− ' : ''}${rupees(Math.abs(n))}`;
const s = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const dayLabel = (t) => (t ? new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '');
/** "Second rig, ₹100 less every month": why this rig costs what it costs (only when a further rig costs less). */
const rigWord = (i, less) => (i === 0 ? 'First rig' : `${['', 'Second', 'Third'][i] || 'One more'} rig, ${inr(less)} less every month`);
const isOwner = () => getAccess()?.role === 'owner';

async function rpc(name, args) {
    const sb = await getSupabase();
    const { data, error } = await sb.rpc(name, args);
    if (error) throw new Error(/function .* does not exist|schema cache/i.test(error.message || '') ? 'Payments are not switched on yet. Please try again later.' : (error.message || 'Could not reach DrillRig'));
    return data;
}

const STATUS = { pending: ['Checking', 'warn'], confirmed: ['Paid', 'ok'], rejected: ['Not found', 'bad'] };

export function openPay(app, { rigId = null } = {}) {
    const a = getAccess();
    if (!a || !isOwner()) return null;
    const rigs = visibleRigs();
    const st = { picked: new Set(rigId ? [rigId] : rigs.map((r) => r.id)), months: 6, step: 'choose', utr: '' };
    let founding; let r;
    const fresh = () => { r = cachedRewards(); founding = r?.plan ? r.plan.founding : isEarlyAccess(); };
    fresh();
    const sh = openSheet({ title: 'Pay for your rigs', sub: rigs.length > 1 ? 'One payment for all of them' : 'Vehicles and staff are free', ic: 'wallet' });

    const prices = () => {
        const one = firstRig(rigs);
        return { count: st.picked.size, price: planPrice(), more: planMore(), first: st.picked.has(one?.id), ended: one && rigTill(one) <= Date.now() ? one.name || 'Rig' : '', founding };
    };
    const quote = () => payQuote({ ...prices(), months: st.months, offers: r?.offers, balance: r?.balance?.now });
    const history = el('div', { class: 'py-hist' });
    rpc('drillrig_my_payments', { p_company: a.companyId }).then((list) => {
        if (!Array.isArray(list) || !list.length) return;
        history.replaceChildren(el('h3', { text: 'Your payments' }), ...list.slice(0, 5).map((p) => {
            const [label, cls] = STATUS[p.status] || [p.status, ''];
            return el('div', { class: 'py-hrow' }, [
                el('span', {}, [el('strong', { text: inr(p.amount) }), el('small', { text: [dayLabel(p.created_at), s(p.months, 'month'), p.balance ? `${inr(p.balance)} from My balance` : '', p.utr ? `UTR ${p.utr}` : ''].filter(Boolean).join(' · ') })]),
                el('span', { class: `tt-pill is-${cls}`, text: label })
            ]);
        }));
    }).catch(() => {});

    function choose() {
        const q = quote();
        const head = isEarlyAccess()
            ? el('div', { class: 'py-free' }, [`🎁 Free until ${earlyAccessEndLabel()}. ${founding ? 'You joined early: 50% off for life. ' : ''}Nothing stops before then — paid months start after it.`])
            : null;
        const all = st.picked.size === rigs.length;
        const price = planPrice(); const more = planMore();
        const one = firstRig(rigs);
        const order = more ? [one, ...rigs.filter((r) => r !== one)] : rigs;
        const rigBox = el('div', { class: 'py-card' }, [el('div', { class: 'py-rh' }, [
            el('h3', { text: rigs.length > 3 ? `Which rigs? · ${st.picked.size} of ${rigs.length}` : 'Which rigs?' }),
            rigs.length > 3 ? el('button', { type: 'button', class: 'py-all', text: all ? 'Clear all' : 'Tick all', onclick: () => { st.picked = new Set(all ? [] : rigs.map((r) => r.id)); choose(); } }) : null
        ]), ...order.map((r, i) => {
            const plan = rigPlanStatus(r);
            const cb = el('input', { type: 'checkbox', checked: st.picked.has(r.id) });
            cb.addEventListener('change', () => { if (cb.checked) st.picked.add(r.id); else st.picked.delete(r.id); choose(); });
            return el('label', { class: 'py-rig' }, [cb, more ? rigSlot('py-rig-ic', r, 34) : null, el('span', {}, [el('strong', { text: r.name || 'Rig' }), more ? el('small', { text: rigWord(i, price - more) }) : null, el('small', { text: plan.line })]),
                more ? el('b', { class: 'py-price', text: inr(i ? more : price) }) : null]);
        })]);
        const periods = el('div', { class: 'py-periods' }, PLANS.periods.map((p) => {
            // One price: for one rig. Two prices: for the rigs that are ticked, else the numbers say nothing.
            const one = more && st.picked.size ? payQuote({ ...prices(), ended: '', months: p.months }) : payQuote({ count: 1, months: p.months, price, founding });
            return el('button', { type: 'button', class: `py-period${p.months === st.months ? ' is-on' : ''}`, 'aria-pressed': String(p.months === st.months), onclick: () => { st.months = p.months; choose(); } }, [
                el('strong', { text: p.months === 12 ? '1 year' : `${p.months} month${p.months === 1 ? '' : 's'}` }),
                el('span', { text: one.ok ? `${inr(more && one.count > 1 ? Math.round(one.after / p.months) : one.perMonth)}/month` : '' }),
                p.offPct ? el('small', { text: `SAVE ${p.offPct}%` }) : null
            ]);
        }));
        const total = q.ok ? el('div', { class: 'py-card py-total' }, [
            ...payRows(q).map(([k, v]) => el('div', { class: `py-trow${v < 0 ? ' is-off' : ''}` }, [el('span', { text: k }), el('b', { text: inr(v) })])),
            el('div', { class: 'py-trow is-sum' }, [el('span', { text: 'To pay' }), el('b', { text: inr(q.total) })])
        ]) : el('div', { class: 'py-card py-soon' }, [q.reason === 'price'
            ? `The price will be shown here before 1 March 2027. Till ${earlyAccessEndLabel()} everything is free.`
            : q.reason === 'first' ? `${q.name} has ended. Tick it too, or hide it in Rigs & vehicles if you do not use it.`
            : 'Choose at least one rig.']);
        const later = more && rigs.length > 1 ? el('div', { class: 'py-card py-left' }, [slot3d('rp-ic', 'calendar-check', 34), el('span', {}, [el('strong', { text: 'If you hide a rig later' }), el('small', { text: 'Its money goes to your other rig. The days can be fewer, because the first rig costs more.' })])]) : null;
        sh.body.replaceChildren(...[head, rigBox, el('h3', { class: 'py-h', text: 'How long?' }), periods, total,
            q.ok && q.balance && q.left ? el('div', { class: 'py-card py-left' }, [slot3d('rp-ic', 'wallet', 30), el('span', {}, [el('strong', { text: `${inr(q.left)} left in My balance` }), el('small', { text: 'It stays for your next payment' })])]) : null, later,
            q.ok && !q.total ? btn(q.balance ? 'Use my balance' : 'Use my coupon', { kind: 'pri', cls: 'py-go', onclick: (e) => useBalance(e.currentTarget, q) })
                : btn(q.ok ? `Pay ${inr(q.total)} by UPI` : 'Pay by UPI', { kind: 'pri', cls: 'py-go', disabled: !q.ok, onclick: (e) => check(e.currentTarget) }),
            history].filter(Boolean));
    }

    const ask = (name, args) => rpc(name, { p_company: a.companyId, p_rigs: [...st.picked], p_months: st.months, ...args });
    /** Before any money is sent the server says the amount: a coupon or a price can be newer than what this phone knows. */
    async function check(b) {
        b.disabled = true;
        try {
            const q = await ask('drillrig_pay_quote', {});
            if (!q?.ok) { sh.say(q?.error || 'Could not check the amount. Try again.'); b.disabled = false; return; }
            if (q.total !== quote().total) { await again('The amount changed. Check it once more.'); return; }
            st.step = 'upi'; upi(q);
        } catch (e) { sh.say(e.message); b.disabled = false; }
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
            paid('Paid', `${s(st.picked.size, 'rig')} · ${s(st.months, 'month')} added.${q.balance ? ` ${inr(q.balance)} came from My balance, ${inr(res.left)} is left.` : ''}`);
        } catch (e) { sh.say(e.message); b.disabled = false; }
    }

    function upi(q) {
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
                    loadRewards({ force: true }).catch(() => {});
                    paid('Sent. Thank you!', `DrillRig will check your ${inr(q.total)} payment, usually within a few hours. The rigs then show "Paid till …" here and in Rigs & vehicles.`);
                } catch (e) { sh.say(e.message); send.disabled = false; }
            }
        });
        sh.body.replaceChildren(
            el('div', { class: 'py-card py-upi' }, [
                el('small', { text: 'Pay to DrillRig' }), el('strong', { class: 'py-amt', text: inr(q.total) }),
                el('span', { class: 'py-upiid', text: PLANS.upiId }),
                el('small', { text: `${s(st.picked.size, 'rig')} · ${s(st.months, 'month')}` })
            ]),
            el('a', { class: 'tt-btn is-pri py-go', href: upiLink(q.total), text: 'Open GPay / PhonePe / Paytm' }),
            el('button', { type: 'button', class: 'tt-btn py-go', text: 'Copy UPI ID', onclick: () => navigator.clipboard?.writeText(PLANS.upiId).then(() => app?.showToast?.('UPI ID copied')).catch(() => {}) }),
            el('div', { class: 'py-card' }, [el('h3', { text: 'After paying' }), el('div', { class: 'tt-field' }, [el('label', { for: 'payUtr', text: 'The 12-digit UTR from the payment' }), utrIn])]),
            send,
            el('button', { type: 'button', class: 'tt-btn py-back', text: '‹ Change rigs or months', onclick: () => { st.step = 'choose'; choose(); } })
        );
    }

    function paid(title, text) {
        st.step = 'done';
        sh.body.replaceChildren(el('div', { class: 'py-card py-done' }, [
            el('strong', { text: title }),
            el('p', { text }),
            btn('Done', { kind: 'pri', onclick: () => sh.close() })
        ]));
    }

    choose();
    loadRewards({ force: true }).then(() => { fresh(); if (st.step === 'choose' && sh.body.isConnected) choose(); }).catch(() => { /* no signal: the last known numbers */ });
    return sh;
}

/** Bills card for the owner: a rig's free / paid time ends within 15 days (only once it means something). */
export function initPayReminder(app) {
    if (typeof document === 'undefined' || !app) return;
    app.openPay = (opts) => openPay(app, opts);
    const anchor = document.getElementById('emiCard') || document.getElementById('readingsCard');
    if (!anchor) return;
    const card = el('div', { class: 'un-card pp-card', id: 'payCard', hidden: true });
    anchor.insertAdjacentElement('afterend', card);
    const render = () => {
        // Only once there is a price to pay (planPrice); before that "Pay now" could not be pressed.
        const list = isOwner() && planPrice() ? rigsToRenew(visibleRigs()) : [];
        card.hidden = !list.length;
        if (!list.length) { card.replaceChildren(); return; }
        const x = list[0];
        const head = x.days < 0 ? `${x.rig.name} ended` : x.days === 0 ? `${x.rig.name} ends today` : `${x.rig.name}: ${isEarlyAccess() ? 'free time' : 'paid time'} ends in ${x.days} day${x.days === 1 ? '' : 's'}`;
        card.classList.toggle('is-over', x.days < 0);
        card.ntRow = payRow({ rig: x.rig.name, days: x.days, free: isEarlyAccess(), more: list.length - 1 });
        card.replaceChildren(
            el('div', { class: 'un-card-txt' }, [el('strong', { text: head }), el('small', { text: list.length > 1 ? `+${list.length - 1} more rig${list.length === 2 ? '' : 's'} · pay by UPI` : 'Pay by UPI to keep cloud sync and staff' })]),
            el('div', { class: 'un-card-acts' }, [btn('Pay now', { kind: 'pri', onclick: () => openPay(app, { rigId: list.length === 1 ? x.rig.id : null }) })])
        );
    };
    onAccessChange(() => { try { render(); } catch { /* ignore */ } });
    window.addEventListener('drillrig:rewards-changed', () => { try { render(); } catch { /* ignore */ } });
    render();
}
