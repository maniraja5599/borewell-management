// "My plan" (owner, 22 Dec 2026: "how and until when my validity is, clearly, on a tap"): till which day,
// every rig, and everything that made it longer (free time, a friend, a coupon, a payment).
// Opened from Menu › My plan and the "N rigs" chip. Dates come from the rigs (rigPlan.js), the list from the
// server (rewardsStore.js). One charge per rig; vehicles and people never change it.
import { getAccess, hasRigs, visibleRigs } from '../../cloud/access.js';
import { isEarlyAccess, renewLink } from '../../config/plans.js';
import { el, btn, openSheet } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { slot3d } from '../../ui/icons3d.js';
import { cachedRewards, inr, loadRewards, planPrices, rigsInOrder } from './rewardsStore.js';
import { payQuote, stepPrice } from '../pay/payMath.js';
import { couponBox } from './rewards.js';
import { EARLY_END as EARLY, dayLabel, planDays, planSummary, rigTill } from './rigPlan.js';
import { rigSlot } from '../../ui/rigArt.js';
import { isAgent } from '../hire/hireStore.js';

const s = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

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
    return p.key === 'ended' ? `${p.first.name} ended · renew` : p.key === 'soon' ? `${p.first.name}: ${s(p.days, 'day')} left` : `${p.key === 'free' ? 'Free till' : 'Till'} ${dayLabel(p.till)}`;
}

/** What this owner pays for all rigs: { year, month, was, half, n }; null while there is no price or in the Play app (planPrices). Days of a coupon or a payment never take it away. */
export function priceAfter(rigs, prices, founding, half = null) {
    if (!prices || !rigs.length) return null;
    const q = (months) => payQuote({ rigs: rigs.map((r) => ({ id: r.id, picked: true, half: half?.[r.id] })), months, prices, founding });
    const y = q(12);
    return { year: y.after, was: y.founding ? y.sum : 0, month: q(1).after, half: Boolean(y.founding), n: rigs.length };
}

/** Every rate, what this owner really pays: [{ name, year, wasYear, month }] (was = 0 without the early user's half). The last one is for every rig after it too. */
export function rateRows(prices, founding) {
    if (!prices) return [];
    const n = Math.max(prices.year.length, prices.month.length);
    const one = (step, months) => { const full = stepPrice(prices, step, months); return [founding ? payQuote({ rigs: Array.from({ length: step }, (_, i) => ({ id: i, picked: i === step - 1 })), months, prices, founding }).after : full, founding ? full : 0]; };
    return Array.from({ length: n }, (_, i) => {
        const [year, wasYear] = one(i + 1, 12); const place = ['1st', '2nd', '3rd'][i] || `${i + 1}th`;
        return { name: n === 1 ? 'Each rig' : `${place} rig${i === n - 1 ? ' and more, each' : ''}`, year, wasYear, month: one(i + 1, 1)[0] };
    });
}

function rateCard(prices, founding) {
    const rows = rateRows(prices, founding);
    return el('div', { class: 'rp-card', id: 'planRates' }, [el('strong', { class: 'rp-t', id: 'planRatesT', text: 'Rates for each rig' }),
        el('table', { class: 'rp-rates', 'aria-labelledby': 'planRatesT' }, [
            el('thead', {}, [el('tr', {}, [el('td'), el('th', { scope: 'col', text: '1 year' }), el('th', { scope: 'col', text: '1 month' })])]),
            el('tbody', {}, rows.map((x) => el('tr', {}, [el('th', { scope: 'row', text: x.name }),
                el('td', {}, [el('b', { text: inr(x.year) }), x.wasYear ? el('s', { 'aria-label': `full price ${inr(x.wasYear)}`, text: inr(x.wasYear) }) : null]), el('td', {}, [el('b', { text: inr(x.month) })])])))]),
        el('p', { text: `${founding ? 'Half price in the first year. ' : ''}Vehicles and staff are free.` })]);
}

function eventRow(e) {
    const on = dayLabel(e.at);
    const [art, title, sub, right] = e.kind === 'friend' ? ['users', `${e.name} joined`, `${on}${e.rigs > 1 ? ` · on ${e.rigs} rigs` : ''}`, `+${s(e.days, 'day')}`]
        : e.kind === 'gift' ? ['gift', `Joining gift from ${e.name}`, on, `+${s(e.days, 'day')}`]
        : e.kind === 'coupon' ? ['percent', `Coupon ${e.name}`, on, `+${s(e.days, 'day')}`]
        : e.kind === 'moved' || e.kind === 'back' ? ['rig', e.kind === 'back' ? `${e.to} shown again` : `${e.from} hidden`, `${on} · from ${e.from} to ${e.to}`, e.got && e.got !== e.days ? `${e.days} → ${s(e.got, 'day')}` : s(e.days, 'day')]
        : e.kind === 'team' ? ['medal', 'Added by the DrillRig team', on, `+${s(e.days, 'day')}`]
        : ['wallet', `${e.status === 'pending' ? 'Payment being checked' : 'Paid'}${e.rigs_text ? ` for ${e.rigs_text}` : ''}`, `${on} · ${s(e.months, 'month')}${e.balance ? ` · ${inr(e.balance)} from My balance` : ''}`, inr(e.amount)];
    return el('div', { class: 'rp-ev' }, [slot3d('rp-ic', art, 30), el('span', { class: 'rp-ev-t' }, [el('strong', { text: title }), el('small', { text: sub })]), el('b', { text: right })]);
}

export function openPlan(app, vehicles = () => []) {
    const a = getAccess();
    if (!a || a.role !== 'owner' || !hasRigs()) { app?.showToast?.('Only the owner can open the plan.'); return null; }
    const n = visibleRigs().length;
    // An agent has no rig of its own: one fee for the account, hired rigs are free (owner, 23 Dec 2026).
    const agent = isAgent(app) && n === 1;
    const nameOf = (r) => (agent ? 'Your plan' : r.name || 'Rig');
    const sheet = openSheet({ title: 'My plan', sub: agent ? 'Agent account · one fee, hired rigs are free' : `${s(n, 'rig')} · one charge per rig`, ic: 'star', onClose: () => window.removeEventListener('drillrig:rewards-changed', paint) });
    const go = (fn) => () => { sheet.close(); fn(); };
    let failed = false;
    let coupon = null; // one box for the whole visit: a repaint must not lose a code being typed
    function paint() {
        const typing = document.activeElement;
        const p = planNow();
        const plan = planSummary(getAccess().rigs, vehicles());
        const r = cachedRewards();
        if (!p) { sheet.body.replaceChildren(el('p', { class: 'tt-empty', text: 'No rig yet. Add one in Menu › Rigs & vehicles.' })); return; }
        const all = p.last - p.till < 864e5; // every rig ends the same day
        const extra = p.key === 'free' ? Math.round((p.till - EARLY) / 864e5) : 0;
        const bad = p.key === 'ended' || p.key === 'soon';
        const pay = app?.openPay ? btn(agent ? 'Pay now' : `Pay for ${p.first.name}`, { kind: 'pri', cls: 'tt-wide plan-pay', onclick: go(() => app.openPay({ rigId: p.first.id })) }) : null;
        const hero = bad ? el('div', { class: `rp-card is-${p.key}`, id: 'planHero' }, [
            el('span', { text: p.key === 'ended' ? `${nameOf(p.first)} ended${p.till ? ` on ${dayLabel(p.till)}` : ''}` : `${nameOf(p.first)} ends in ${s(p.days, 'day')}` }),
            el('strong', { class: 'rp-big', text: p.key === 'ended' ? 'Renew to keep billing' : `Pay before ${dayLabel(p.till, false)}` }),
            pay,
            el('a', { class: 'tt-btn plan-renew', href: renewLink({ companyName: a.companyName, rigName: p.first.name, rigId: p.first.id }), target: '_blank', rel: 'noopener' }, [icon('message-circle'), el('span', { text: 'Renew on WhatsApp' })])
        ]) : el('div', { class: 'rp-hero', id: 'planHero' }, [
            el('span', { text: p.key === 'free' ? 'Free till' : all ? 'Your plan is on till' : 'First rig ends on' }),
            el('strong', { text: dayLabel(p.till) }),
            el('span', { text: `${s(p.days, 'day')} left.${p.key === 'free' ? ' Nothing to pay now.' : ''}${all ? '' : ' Some rigs have more days.'}` }),
            extra > 0 ? el('span', { class: 'rp-bar', role: 'img', 'aria-label': `Free time till ${dayLabel(EARLY)}, then ${s(extra, 'more day')}` }, [el('i', { style: `flex:${Math.max(1, p.days - extra)}` }), el('i', { class: 'is-x', style: `flex:${extra}` })]) : null,
            extra > 0 ? el('span', { class: 'rp-bar-l' }, [el('small', { text: 'Today' }), el('small', { text: dayLabel(EARLY, false) }), el('small', { text: dayLabel(p.till, false) })]) : null
        ]);
        // The price and all rates, always (owner's picks A, 26 Dec 2026). Never in the Play app: no openPay and no prices there.
        const cost = app?.openPay ? priceAfter(rigsInOrder(visibleRigs()), planPrices(), r?.plan?.founding, r?.plan?.half) : null;
        const price = cost ? el('div', { class: 'rp-card', id: 'planPrice' }, [
            el('strong', { class: 'rp-t', text: `${p.key === 'free' ? 'Your price after that' : 'Your price'}${agent ? '' : `, ${s(cost.n, 'rig')}`}` }),
            el('div', { class: 'rp-price' }, [el('strong', { text: inr(cost.year) }), el('span', { text: 'a year' }), cost.was ? el('s', { 'aria-label': `Full price ${inr(cost.was)}`, text: inr(cost.was) }) : null]),
            el('p', { text: `${cost.half ? `Half price in your first year, then ${inr(cost.was)}. ` : ''}Or ${inr(cost.month)} a month.` }),
            el('p', { text: 'Bills on your phone stay free without a plan. The plan is for cloud, staff, bookings and reports.' }),
            p.key === 'free' ? btn('Pay now, keep the free days', { kind: 'pri', cls: 'tt-wide plan-pay', onclick: go(() => app.openPay()) }) : null
        ]) : null;
        const events = [...(r?.events || []), ...(r?.moves || [])].sort((x, y) => Date.parse(y.at) - Date.parse(x.at));
        sheet.body.replaceChildren(...[
            hero, price, cost && !agent ? rateCard(planPrices(), r?.plan?.founding) : null,
            el('div', { class: 'rp-card' }, [el('h3', { text: agent ? 'Your account' : 'Your rigs' }), ...plan.rows.map((x) => {
                const d = planDays(x.rig);
                return el('div', { class: 'rp-ev rp-rig' }, [rigSlot('rp-ic', x.rig, 30),
                    el('span', { class: 'rp-ev-t' }, [el('strong', { text: agent ? 'Agent account' : x.rig.name || 'Rig' }), el('small', { text: `${d > 0 ? 'Till' : 'Ended'} ${rigTill(x.rig) ? dayLabel(rigTill(x.rig)) : ''}${x.vehicles ? ` · ${s(x.vehicles, 'vehicle')}` : ''}` })]),
                    el('b', { class: `rp-tag ${d <= 0 ? 'is-bad' : d <= 7 ? '' : 'is-ok'}`, text: d > 0 ? s(d, 'day') : 'Ended' })]);
            }), plan.archived.length ? el('p', { class: 'rp-note', text: `Hidden rigs are not counted: ${plan.archived.map((x) => x.name).join(', ')}` }) : null]),
            el('div', { class: 'rp-card' }, [el('h3', { text: 'How you got it' }), ...events.map(eventRow),
                el('div', { class: 'rp-ev' }, [slot3d('rp-ic', 'gift', 30), el('span', { class: 'rp-ev-t' }, [el('strong', { text: 'Free time for early users' }), el('small', { text: `Till ${dayLabel(EARLY)}` })]), el('b', { text: 'Free' })]),
                !r && failed ? el('p', { class: 'rp-note', text: 'Free days and payments show here when the phone has internet.' }) : null]),
            el('div', { class: 'rp-card' }, [el('strong', { class: 'rp-t', text: 'When it ends' }), el('p', { text: 'We remind you before it ends. Money is never taken by itself. Your old bills and payments stay open always.' }),
                el('a', { class: 'plan-details', href: './terms.html#pricing', target: '_blank', rel: 'noopener', text: 'Read more about plans' })]),
            r?.balance?.now || r?.offers?.length ? el('div', { class: 'rp-card' }, [el('h3', { text: 'Money off your next payment' }),
                ...(r.offers || []).map((o) => el('div', { class: 'rp-ev' }, [slot3d('rp-ic', 'percent', 30), el('span', { class: 'rp-ev-t' }, [el('strong', { text: `Coupon ${o.code}` }), el('small', { text: 'Taken off by itself, one coupon for one payment' })]), el('b', { text: o.kind === 'percent' ? `${Number(o.value)}%` : inr(o.value) })])),
                r.balance.now ? el('button', { type: 'button', class: 'rp-ev rp-friend', onclick: () => app?.openBalance?.() }, [slot3d('rp-ic', 'wallet', 30), el('span', { class: 'rp-ev-t' }, [el('strong', { text: 'My balance' }), el('small', { text: 'Used by itself when you pay' })]), el('b', { text: inr(r.balance.now) })]) : null]) : null,
            r ? (coupon ||= couponBox({ app, onDone: refresh })) : null,
            app?.openRefer && r?.rules?.on !== false ? btn('Refer and earn', { kind: bad ? '' : 'pri', cls: 'tt-wide', onclick: go(() => app.openRefer()) }) : null,
            !bad && pay && !isEarlyAccess() ? pay : null
        ].filter(Boolean));
        if (coupon?.contains(typing)) typing.focus();
        paintIcons();
    }
    async function refresh() { try { await loadRewards({ force: true }); failed = false; } catch { failed = true; } paint(); }
    window.addEventListener('drillrig:rewards-changed', paint);
    paint();
    refresh();
    return sheet;
}
