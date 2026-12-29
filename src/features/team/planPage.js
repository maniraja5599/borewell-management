// "My plan" (owner, 28 Dec 2026): one last date for all rigs, then a bill with a line for each rig. Adding a rig changes the amount, never
// the date. Three pages in one: free now, paid, time to renew (30 days before the end, with a tick for each rig).
// Opened from Menu › My plan and the "N rigs" chip. Dates come from the rigs (rigPlan.js), quotes from
// payMath.js, and server numbers from rewardsStore.js.
import { getAccess, hasRigs, visibleRigs } from '../../cloud/access.js';
import { PLANS, isEarlyAccess, renewLink } from '../../config/plans.js';
import { el, btn, openSheet } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { slot3d } from '../../ui/icons3d.js';
import { cachedRewards, inr, loadRewards, planPrices, rigsInOrder } from './rewardsStore.js';
import { oneDate, payQuote, payRows, periodText, rigEnd } from '../pay/payMath.js';
import { couponBox } from './rewards.js';
import { placeFree } from './addRig.js';
import { EARLY_END as EARLY, dayLabel, planDays, planSummary, rigTill } from './rigPlan.js';
import { isAgent } from '../hire/hireStore.js';

const s = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const DAY = 864e5;
const longDate = (t) => { const d = new Date(t); return isNaN(d) ? '' : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }); };

/** { till, days, key: 'free'|'ok'|'soon'|'ended', first } from the rig that ends first; null without rigs. */
export function planNow(rigs = visibleRigs(), now = Date.now()) {
    const list = rigs.filter(Boolean).sort((a, b) => planDays(a, now) - planDays(b, now) || rigTill(a, now) - rigTill(b, now));
    if (!list.length) return null;
    const first = list[0]; const till = rigTill(first, now); const days = planDays(first, now);
    return { first, till, days, last: rigTill(list[list.length - 1], now), key: days <= 0 ? 'ended' : isEarlyAccess(now) ? 'free' : days <= 7 ? 'soon' : 'ok' };
}

/** The Menu tile's line. */
export function planTileSub(rigs, now) {
    const p = planNow(rigs, now);
    if (!p) return 'Your rigs and validity';
    const name = p.last - p.till < DAY ? '' : p.first.name; // one date: all rigs end together
    return p.key === 'ended' ? `${name || 'Plan'} ended · renew` : p.key === 'soon' ? `${name ? `${name}: ` : ''}${s(p.days, 'day')} left` : `${p.key === 'free' ? 'Free till' : 'Till'} ${dayLabel(p.till)}`;
}

/** Every rate, what this owner really pays: [{ name, year, wasYear, month }] (was = 0 without the early user's half). The last one is for every rig after it too. */
export function rateRows(prices, founding) {
    if (!prices) return [];
    const n = Math.max(prices.year.length, prices.month.length);
    const of = (months) => payQuote({ rigs: Array.from({ length: n }, (_, i) => ({ id: i, picked: true })), months, prices, plan: { early: Boolean(founding) } }).rigs;
    const [year, month] = [of(12), of(1)];
    return year.map((yl, i) => {
        const ml = month[i];
        const place = ['1st', '2nd', '3rd'][i] || `${i + 1}th`;
        return { name: n === 1 ? 'Each rig' : `${place} rig${i === n - 1 ? ' and more, each' : ''}`, year: yl.pay, wasYear: founding ? yl.amount : 0, month: ml.pay };
    });
}

function rateCard(prices, founding) {
    const rows = rateRows(prices, founding);
    return [el('table', { class: 'rp-rates', 'aria-label': 'Rates for each rig' }, [
            el('thead', {}, [el('tr', {}, [el('td'), el('th', { scope: 'col', text: '1 year' }), el('th', { scope: 'col', text: '1 month' })])]),
            el('tbody', {}, rows.map((x) => el('tr', {}, [el('th', { scope: 'row', text: x.name }),
                el('td', {}, [el('b', { text: inr(x.year) }), x.wasYear ? el('s', { 'aria-label': `full price ${inr(x.wasYear)}`, text: inr(x.wasYear) }) : null]), el('td', {}, [el('b', { text: inr(x.month) })])])))]),
        el('p', { text: `${founding ? 'Half price in the first year. ' : ''}Vehicles and staff are free.` })];
}

function eventRow(e) {
    const on = dayLabel(e.at);
    const [art, title, sub, right] = e.kind === 'friend' ? ['users', `${e.name} joined`, `${on}${e.rigs > 1 ? ` · on ${e.rigs} rigs` : ''}`, `+${s(e.days, 'day')}`]
        : e.kind === 'gift' ? ['gift', `Joining gift from ${e.name}`, on, `+${s(e.days, 'day')}`]
        : e.kind === 'coupon' ? ['percent', `Coupon ${e.name}`, on, `+${s(e.days, 'day')}`]
        : e.kind === 'moved' || e.kind === 'back' ? ['rig', e.kind === 'back' ? `${e.to} shown again` : `${e.from} hidden`, `${on} · from ${e.from} to ${e.to}`, e.got && e.got !== e.days ? `${e.days} → ${s(e.got, 'day')}` : s(e.days, 'day')]
        : e.kind === 'team' ? ['medal', 'Added by the DrillRig team', on, `+${s(e.days, 'day')}`]
        : ['wallet', `${e.status === 'pending' ? 'Payment being checked' : 'Paid'}${e.rigs_text ? ` for ${e.rigs_text}` : ''}`, `${on} · ${e.months ? s(e.months, 'month') : 'Till the same date'}${e.balance ? ` · ${inr(e.balance)} from My balance` : ''}`, inr(e.amount)];
    return el('div', { class: 'rp-ev' }, [slot3d('rp-ic', art, 30), el('span', { class: 'rp-ev-t' }, [el('strong', { text: title }), el('small', { text: sub })]), el('b', { text: right })]);
}

/** A row that opens in its place. */
function fold(open, id, art, title, kids) {
    const d = el('details', { class: 'pb-card pb-fold', id, open: open.has(id) }, [
        el('summary', { class: 'pb-link' }, [slot3d('rp-ic', art, 34), el('span', { class: 'pb-link-txt' }, [el('b', { text: title })]), el('span', { class: 'pb-ar', 'aria-hidden': 'true' }, [icon('chevron-right')])]),
        el('div', { class: 'pb-fold-in' }, kids)]);
    d.addEventListener('toggle', () => { if (d.open) open.add(id); else open.delete(id); });
    return d;
}
const linkRow = (art, title, sub, onclick) => el('button', { type: 'button', class: 'pb-card pb-link', onclick }, [slot3d('rp-ic', art, 34),
    el('span', { class: 'pb-link-txt' }, [el('b', { text: title }), sub ? el('small', { text: sub }) : null]), el('span', { class: 'pb-ar', 'aria-hidden': 'true' }, [icon('chevron-right')])]);
const heroBox = (warn, top, date, line) => el('div', { class: `pb-hero${warn ? ' is-warn' : ''}`, id: 'planHero' }, [el('small', { text: top }), el('b', { class: 'pb-dt', text: date }), el('small', { text: line })]);
const billBox = (head, rows, foot) => el('div', { class: 'pb-card pb-bl' }, [el('div', { class: 'pb-bh' }, head.map((text) => el('span', { text }))), ...rows,
    foot ? el('div', { class: 'pb-bf' }, [el('span', { text: foot[0] }), el('b', { text: foot[1] })]) : null]);

export function openPlan(app, vehicles = () => []) {
    const a = getAccess();
    if (!a || a.role !== 'owner' || !hasRigs()) { app?.showToast?.('Only the owner can open the plan.'); return null; }
    let months = 12;
    const out = new Set(); // rigs without a tick
    const open = new Set(); // the rows that are open: they stay so after a repaint
    let failed = false;
    let coupon = null; // one box for the whole visit: a repaint must not lose a code being typed
    const sheet = openSheet({ title: 'My plan', sub: '', ic: 'plan', onClose: () => window.removeEventListener('drillrig:rewards-changed', onRewards) });
    const go = (fn) => () => { sheet.close(); fn(); };
    const pay = (opts) => go(() => app.openPay(opts));

    function paint() {
        const typing = document.activeElement; const focus = typing?.dataset?.pb;
        const acc = getAccess(); const now = Date.now();
        const rigs = rigsInOrder(visibleRigs()); const n = rigs.length;
        // An agent has no rig of its own: one fee for the account, hired rigs are free (owner, 23 Dec 2026).
        const agent = isAgent(app) && n === 1;
        const hidden = acc.rigs.filter((x) => x.archived);
        sheet.setSub(agent ? 'Agent account · one fee, hired rigs are free' : `${s(n, 'rig')} in use`);
        if (!n) { sheet.body.replaceChildren(el('p', { class: 'tt-empty', text: 'No rig yet. Add one in Menu › Rigs & vehicles.' })); return; }
        const one = oneDate(acc.rigs, now);
        const r = cachedRewards();
        const prices = app?.openPay ? planPrices() : null; // never in the Play app
        const plan = { ...r?.plan, early: r?.plan?.early ?? r?.plan?.founding };
        const quote = (x) => payQuote({ hidden, prices, plan, now, ...x });
        const paid = (r?.events || []).some((e) => e.kind === 'paid' && e.status === 'confirmed'); // else the days came from a coupon or a friend
        const numbers = new Map(planSummary(acc.rigs, vehicles(), now).rows.map((x) => [x.rig.id, x.number]));
        const nameOf = (rig) => (agent ? 'Agent account' : rig.name || 'Rig');
        const words = (rig, more) => { const no = agent ? '' : numbers.get(rig.id); return el('span', {}, [el('b', { text: nameOf(rig) }), no && no !== rig.name ? el('small', { text: no }) : null, more ? el('small', { class: 'pb-d', text: more }) : null]); };

        const off = rigs.every((x) => x.active === false);
        const over = off ? [] : rigs.filter((x) => x.active === false && !one.short.includes(x)); // ended while the others still have free time
        const free = isEarlyAccess(now) && !off && !over.length && !paid && !one.short.length; // a coupon or a friend can make the free time longer
        const till = one.till || (free ? EARLY : Math.max(...rigs.map((x) => rigTill(x, now))));
        const days = off ? 0 : Math.max(0, Math.ceil((till - now) / DAY));
        const ended = !days;
        const renew = days <= 30;
        const holds = one.on.length + one.idle.length || n; // paid places, a hidden rig keeps its own
        const hero = ended ? heroBox(true, 'Your plan ended on', till ? dayLabel(till) : 'Ended', r?.plan?.free_used && !paid ? 'The free days were used before, on this phone or this mobile number. Another business? Call us.' : 'Renew to use cloud and staff again')
            : heroBox(renew, free ? (agent ? 'Free till' : 'Free for all rigs till') : agent ? `Your plan, ${paid ? 'paid ' : ''}till` : one.idle.length ? `${paid ? 'Paid' : 'Plan'} for ${s(holds, 'rig')}, till` : `${s(holds, 'rig')}, ${paid ? 'paid' : 'plan'} till`,
                dayLabel(till), free && !renew ? 'Nothing to pay now' : `${s(days, 'day')} left`);
        const cards = [];
        let first = false; // a green button is on the page already

        if (renew && prices) {
            const q = quote({ rigs: rigs.map((x) => ({ ...x, picked: !out.has(x.id) })), months, offers: r?.offers, balance: r?.balance?.now });
            cards.push(el('h3', { class: 'pb-h5', id: 'pbRenewH', text: 'Renew for' }),
                el('div', { class: 'pb-tb', role: 'group', 'aria-labelledby': 'pbRenewH' }, [...PLANS.periods].reverse().map((p) => el('button', { type: 'button', 'aria-pressed': String(p.months === months), class: `pb-tab${p.months === months ? ' is-on' : ''}`,
                    'data-pb': `m${p.months}`, text: periodText(p.months), onclick: () => { months = p.months; paint(); } }))),
                billBox([agent ? 'Account' : 'Rig', periodText(months)], [
                    ...rigs.map((rig) => {
                        const line = q.ok ? q.rigs.find((x) => x.id === rig.id) : null;
                        const box = el('input', { type: 'checkbox', checked: !out.has(rig.id), 'data-pb': rig.id });
                        box.addEventListener('change', () => { if (box.checked) out.delete(rig.id); else out.add(rig.id); paint(); });
                        return el('label', { class: `pb-br pb-tk2${line ? '' : ' is-out'}` }, [el('span', { class: 'pb-tk-l' }, [box, words(rig, line?.days ? `with ${s(line.days, 'day')} till ${dayLabel(till)}` : '')]),
                            el('b', { class: 'pb-pr2', text: line ? inr(line.pay) : 'Not renewed' })]);
                    }),
                    ...(q.ok ? payRows({ ...q, founding: 0 }).slice(1).map(([k, v]) => el('div', { class: 'pb-br' }, [el('span', { text: k }), el('b', { class: 'pb-z', text: `− ${inr(-v)}` })])) : [])
                ], ['Total', inr(q.ok ? q.total : 0)]),
                n > 1 ? el('p', { class: 'pb-nt pb-af', text: 'Not using a rig next year? Take its tick away.' }) : null,
                btn(!q.ok ? 'Choose a rig' : q.total ? `Pay ${inr(q.total)}, till ${dayLabel(q.till)}` : `Renew, till ${dayLabel(q.till)}`, { kind: 'pri', cls: 'tt-wide pb-pay plan-pay', disabled: !q.ok, onclick: pay({ rigs: rigs.filter((x) => !out.has(x.id)).map((x) => x.id), months }) }));
            first = true;
        } else if (free) {
            cards.push(billBox([agent ? 'Account' : 'Rig', prices ? 'To pay' : ''], rigs.map((rig) => el('div', { class: 'pb-br' }, [words(rig), el('b', { class: 'pb-z', text: prices ? inr(0) : 'Free' })])), prices ? ['Today', inr(0)] : null));
            const q = quote({ rigs: rigs.map((x) => ({ ...x, picked: true })), months: 12 });
            if (q.ok) {
                const half = q.founding > 0; const small = (text) => el('small', { text });
                cards.push(el('div', { class: 'pb-card pb-pd', id: 'planPrice' }, [el('h4', { text: `From ${longDate(till + DAY)}, for 1 year` }),
                    el('div', { class: half ? 'pb-t3' : 'pb-t2' }, [small(''), small(half ? 'First year' : 'A year'), half ? small('After that') : null,
                        ...rigs.flatMap((rig) => { const x = q.rigs.find((y) => y.id === rig.id); return [el('span', { text: nameOf(rig) }), el('b', { text: inr(x.pay) }), half ? el('span', { text: inr(x.amount) }) : null]; }),
                        ...(rigs.length > 1 ? [el('b', { class: 'pb-sum', text: `${s(rigs.length, 'rig')} together` }), el('b', { class: 'pb-sum', text: inr(q.after) }), half ? el('b', { class: 'pb-sum', text: inr(q.rigs.reduce((t, x) => t + x.amount, 0)) }) : null] : [])].filter(Boolean)),
                    btn('Pay now, keep the free days', { cls: 'tt-wide plan-pay', onclick: pay({}) })]));
            }
        } else {
            const gap = one.short.length ? quote({ rigs: rigs.map((x) => ({ ...x, picked: one.short.includes(x) })), months: 0 }) : { ok: false };
            const state = paid ? 'Paid' : 'On';
            cards.push(billBox([agent ? 'Account' : 'Rig', gap.ok ? 'To pay' : ''], [
                ...rigs.map((rig) => {
                    if (!one.short.includes(rig) && !over.includes(rig) && !ended) return el('div', { class: 'pb-br' }, [words(rig), el('b', { class: 'pb-z', text: state })]);
                    const end = rigEnd(rig); const line = gap.ok ? gap.rigs.find((x) => x.id === rig.id) : null;
                    return el('div', { class: 'pb-br' }, [words(rig, `${end > now ? 'Till' : 'Ended'} ${dayLabel(end)}`), el('b', { class: 'pb-d', text: line ? inr(line.pay) : end > now ? '' : 'Ended' })]);
                }),
                ...one.idle.map((x) => el('div', { class: 'pb-br' }, [el('span', {}, [el('b', { text: placeFree(x, now) ? '1 rig free to use' : '1 paid place waits' }), el('small', { text: `${x.name || 'Rig'} is hidden${placeFree(x, now) ? '' : `. For a new lorry from ${dayLabel(x.place_from)}`}` })]), el('b', { class: 'pb-z', text: state })]))
            ], prices && !ended && !over.length ? ['To pay now', inr(gap.ok ? gap.after : 0)] : null));
            if (over.length && prices) { first = true; cards.push(btn(`Pay for ${over.length === 1 ? nameOf(over[0]) : s(over.length, 'rig')}`, { kind: 'pri', cls: 'tt-wide pb-pay plan-pay', onclick: pay({ rigs: over.map((x) => x.id) }) })); }
            if (gap.ok) {
                first = true;
                cards.push(btn(`Pay ${inr(gap.after)}, till ${dayLabel(till)}`, { kind: 'pri', cls: 'tt-wide pb-pay plan-pay', onclick: pay({ rigs: gap.rigs.map((x) => x.id), months: 0 }) }));
            }
            if (!agent && !ended && app?.openAddRig) cards.push(linkRow('rig', 'Add a rig', one.idle.some((x) => placeFree(x, now)) ? 'Nothing to pay, a paid place is free' : prices ? 'Pay only for the days till the same date' : 'It has the same last date', go(() => app.openAddRig())));
        }
        const gone = hidden.filter((x) => !one.idle.includes(x));
        if (gone.length) cards.push(el('p', { class: 'pb-nt', text: `Hidden rigs are not counted: ${gone.map((x) => x.name).join(', ')}` }));
        if (renew || over.length) cards.push(el('a', { class: 'tt-btn plan-renew', href: renewLink({ companyName: acc.companyName, rigName: rigs.map((x) => x.name).join(', '), rigId: rigs[0].id }), target: '_blank', rel: 'noopener' }, [icon('message-circle'), el('span', { text: 'Renew on WhatsApp' })]));

        const events = [...(r?.events || []), ...(r?.moves || [])].sort((x, y) => Date.parse(y.at) - Date.parse(x.at));
        const row = (art, title, sub, right) => el('div', { class: 'rp-ev' }, [slot3d('rp-ic', art, 30), el('span', { class: 'rp-ev-t' }, [el('strong', { text: title }), el('small', { text: sub })]), el('b', { text: right })]);
        sheet.body.replaceChildren(...[
            hero, ...cards,
            r?.balance?.now || r?.offers?.length ? el('div', { class: 'rp-card' }, [el('h3', { text: 'Money off your next payment' }),
                ...(r.offers || []).map((o) => row('percent', `Coupon ${o.code}`, 'Taken off by itself, one coupon for one payment', o.kind === 'percent' ? `${Number(o.value)}%` : inr(o.value))),
                r.balance?.now ? el('button', { type: 'button', class: 'rp-ev rp-friend', onclick: () => app?.openBalance?.() }, [slot3d('rp-ic', 'wallet', 30), el('span', { class: 'rp-ev-t' }, [el('strong', { text: 'My balance' }), el('small', { text: 'Used by itself when you pay' })]), el('b', { text: inr(r.balance.now) })]) : null]) : null,
            app?.openPayments ? linkRow('receipt', 'My payments', 'How much, when, and the receipts', () => app.openPayments()) : null,
            prices && !agent ? fold(open, 'planRates', 'indian-rupee', 'Rates for each rig', rateCard(prices, r?.plan?.founding)) : null,
            fold(open, 'planGives', 'star', 'What the plan gives', [el('p', { text: 'Cloud copy of your bills, staff and managers, bookings and reports, on every phone of your business.' }), el('p', { text: 'Bills on your phone stay free without a plan.' }),
                el('p', { text: 'We remind you before it ends. Money is never taken by itself. Your old bills and payments stay open always.' }), el('a', { class: 'plan-details', href: './terms.html#pricing', target: '_blank', rel: 'noopener', text: 'Read more about plans' })]),
            fold(open, 'planEvents', 'calendar-check', 'How you got your days', [...events.map(eventRow), row('gift', 'Free time for early users', `Till ${dayLabel(EARLY)}`, 'Free'),
                !r && failed ? el('p', { text: 'Free days and payments show here when the phone has internet.' }) : null]),
            r ? (coupon ||= couponBox({ app, onDone: refresh })) : null,
            app?.openRefer && r?.rules?.on !== false ? btn('Refer and earn', { kind: first ? '' : 'pri', cls: 'tt-wide', onclick: go(() => app.openRefer()) }) : null
        ].filter(Boolean));
        if (focus) sheet.body.querySelector(`[data-pb="${focus}"]`)?.focus();
        else if (coupon?.contains(typing)) typing.focus();
        paintIcons();
    }
    function onRewards() { paint(); }
    async function refresh() { try { await loadRewards({ force: true }); failed = false; } catch { failed = true; } if (sheet.body.isConnected) paint(); }
    window.addEventListener('drillrig:rewards-changed', onRewards);
    paint();
    refresh();
    return sheet;
}
