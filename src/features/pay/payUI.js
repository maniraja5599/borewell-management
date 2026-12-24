// 2 Charging, option A (owner, 13 Dec 2026): Menu → Your plan → Pay. Choose rigs and months, pay the
// DrillRig UPI (8300030123@ybl), send the 12-digit UTR; the admin checks it and the rigs show
// "Paid till …" (SQL 0033). Owner only. Nothing locks before Free Early Access ends (31 March 2027);
// paid months always start after the free / paid time already given.
import { getSupabase } from '../../cloud/auth.js';
import { getAccess, visibleRigs, onAccessChange } from '../../cloud/access.js';
import { PLANS, isEarlyAccess, earlyAccessEndLabel } from '../../config/plans.js';
import { el, btn, openSheet } from '../../ui/sheet.js';
import { payRow } from '../reminders/cardRows.js';
import { rigPlanStatus } from '../team/rigPlan.js';
import { payQuote, upiLink, cleanUtr, isFounding, rigsToRenew } from './payMath.js';

const inr = (n) => `${n < 0 ? '− ' : ''}₹${Math.abs(Math.round(n)).toLocaleString('en-IN')}`;
const dayLabel = (t) => (t ? new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '');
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
    const founding = isFounding(rigs);
    const sh = openSheet({ title: 'Pay for your rigs', sub: 'One charge per rig · vehicles and staff free', ic: 'wallet' });

    const quote = () => payQuote({ count: st.picked.size, months: st.months, founding });
    const history = el('div', { class: 'py-hist' });
    rpc('drillrig_my_payments', { p_company: a.companyId }).then((list) => {
        if (!Array.isArray(list) || !list.length) return;
        history.replaceChildren(el('h3', { text: 'Your payments' }), ...list.slice(0, 5).map((p) => {
            const [label, cls] = STATUS[p.status] || [p.status, ''];
            return el('div', { class: 'py-hrow' }, [
                el('span', {}, [el('strong', { text: inr(p.amount) }), el('small', { text: `${dayLabel(p.created_at)} · ${p.months} month${p.months === 1 ? '' : 's'} · UTR ${p.utr}` })]),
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
        const rigBox = el('div', { class: 'py-card' }, [el('div', { class: 'py-rh' }, [
            el('h3', { text: rigs.length > 3 ? `Which rigs? · ${st.picked.size} of ${rigs.length}` : 'Which rigs?' }),
            rigs.length > 3 ? el('button', { type: 'button', class: 'py-all', text: all ? 'Clear all' : 'Tick all', onclick: () => { st.picked = new Set(all ? [] : rigs.map((r) => r.id)); choose(); } }) : null
        ]), ...rigs.map((r) => {
            const s = rigPlanStatus(r);
            const cb = el('input', { type: 'checkbox', checked: st.picked.has(r.id) });
            cb.addEventListener('change', () => { if (cb.checked) st.picked.add(r.id); else st.picked.delete(r.id); choose(); });
            return el('label', { class: 'py-rig' }, [cb, el('span', {}, [el('strong', { text: r.name || 'Rig' }), el('small', { text: s.line })])]);
        })]);
        const periods = el('div', { class: 'py-periods' }, PLANS.periods.map((p) => {
            const one = payQuote({ count: 1, months: p.months, founding });
            return el('button', { type: 'button', class: `py-period${p.months === st.months ? ' is-on' : ''}`, 'aria-pressed': String(p.months === st.months), onclick: () => { st.months = p.months; choose(); } }, [
                el('strong', { text: p.months === 12 ? '1 year' : `${p.months} month${p.months === 1 ? '' : 's'}` }),
                el('span', { text: one.ok ? `${inr(one.perMonth)}/month` : '' }),
                p.offPct ? el('small', { text: `SAVE ${p.offPct}%` }) : null
            ]);
        }));
        const total = q.ok ? el('div', { class: 'py-card py-total' }, [
            ...q.rows.map(([k, v]) => el('div', { class: `py-trow${v < 0 ? ' is-off' : ''}` }, [el('span', { text: k }), el('b', { text: inr(v) })])),
            el('div', { class: 'py-trow is-sum' }, [el('span', { text: 'To pay' }), el('b', { text: inr(q.total) })])
        ]) : el('div', { class: 'py-card py-soon' }, [q.reason === 'price'
            ? `The price will be shown here before 1 March 2027. Till ${earlyAccessEndLabel()} everything is free.`
            : 'Choose at least one rig.']);
        sh.body.replaceChildren(...[head, rigBox, el('h3', { class: 'py-h', text: 'How long?' }), periods, total,
            btn(q.ok ? `Pay ${inr(q.total)} by UPI` : 'Pay by UPI', { kind: 'pri', cls: 'py-go', disabled: !q.ok, onclick: () => { st.step = 'upi'; upi(); } }),
            history].filter(Boolean));
    }

    function upi() {
        const q = quote();
        if (!q.ok) return choose();
        const utrIn = el('input', { class: 'tt-input', id: 'payUtr', inputmode: 'numeric', maxlength: 16, placeholder: 'e.g. 434512345678', value: st.utr });
        utrIn.addEventListener('input', () => { st.utr = utrIn.value; });
        const send = btn('I have paid — send', {
            kind: 'pri', cls: 'py-go', onclick: async () => {
                const utr = cleanUtr(utrIn.value);
                if (!utr) { sh.say('The UTR is the 12-digit number on the payment (in GPay: "UPI transaction ID").'); return; }
                send.disabled = true;
                try {
                    const r = await rpc('drillrig_submit_payment', { p_company: a.companyId, p_rigs: [...st.picked], p_months: st.months, p_amount: q.total, p_utr: utr });
                    if (!r?.ok) { sh.say(r?.error || 'Could not send. Try again.'); send.disabled = false; return; }
                    done(q.total);
                } catch (e) { sh.say(e.message); send.disabled = false; }
            }
        });
        sh.body.replaceChildren(
            el('div', { class: 'py-card py-upi' }, [
                el('small', { text: 'Pay to DrillRig' }), el('strong', { class: 'py-amt', text: inr(q.total) }),
                el('span', { class: 'py-upiid', text: PLANS.upiId }),
                el('small', { text: `${st.picked.size} rig${st.picked.size === 1 ? '' : 's'} · ${st.months} month${st.months === 1 ? '' : 's'}` })
            ]),
            el('a', { class: 'tt-btn is-pri py-go', href: upiLink(q.total), text: 'Open GPay / PhonePe / Paytm' }),
            el('button', { type: 'button', class: 'tt-btn py-go', text: 'Copy UPI ID', onclick: () => navigator.clipboard?.writeText(PLANS.upiId).then(() => app?.showToast?.('UPI ID copied')).catch(() => {}) }),
            el('div', { class: 'py-card' }, [el('h3', { text: 'After paying' }), el('div', { class: 'tt-field' }, [el('label', { for: 'payUtr', text: 'The 12-digit UTR from the payment' }), utrIn])]),
            send,
            el('button', { type: 'button', class: 'tt-btn py-back', text: '‹ Change rigs or months', onclick: () => { st.step = 'choose'; choose(); } })
        );
    }

    function done(amount) {
        sh.body.replaceChildren(el('div', { class: 'py-card py-done' }, [
            el('strong', { text: 'Sent. Thank you!' }),
            el('p', { text: `DrillRig will check your ${inr(amount)} payment, usually within a few hours. The rigs then show "Paid till …" here and in Rigs & vehicles.` }),
            btn('Done', { kind: 'pri', onclick: () => sh.close() })
        ]));
    }

    choose();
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
        // Only once there is a price to pay (PLANS.pricePerRigMonthlyInr); before that "Pay now" could not be pressed.
        const list = isOwner() && PLANS.pricePerRigMonthlyInr > 0 ? rigsToRenew(visibleRigs()) : [];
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
    render();
}
