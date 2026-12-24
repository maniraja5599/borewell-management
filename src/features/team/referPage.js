// "Refer and earn" (owner, 22 Dec 2026): Menu tile, the line on Home, the phone message and My plan open it.
// Both sides see how far it is: the owner sees each friend's first bills as a count, the friend sees
// their own count and who brought them. All rules and rupees come from the server (SQL 0058, owner 24 Dec 2026:
// money off the rig fee instead of free days, kept in "My balance"; 6 bills and 10 days since joining).
import { getAccess } from '../../cloud/access.js';
import { el, btn, openSheet } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { slot3d } from '../../ui/icons3d.js';
import { cachedRewards, inr, loadRewards, needOf, onTheWay, waitDays } from './rewardsStore.js';
import { codeBox } from './rewards.js';
import { dayLabel } from './rigPlan.js';

const s = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const appUrl = () => location.origin + location.pathname.replace(/[^/]*$/, '');
const waLink = (text) => `https://wa.me/?text=${encodeURIComponent(text)}`;
const wa = (label, text, cls = 'is-pri') => el('a', { class: `tt-btn ${cls}`, href: waLink(text), target: '_blank', rel: 'noopener' }, [el('span', { text: label })]);
const steps = (n, need) => el('span', { class: 'rp-steps', role: 'img', 'aria-label': `${n} of ${s(need, 'bill')}` }, Array.from({ length: need }, (_, i) => el('i', { class: i < n ? 'is-on' : '' })));
/** Said wherever an amount is shown big (owner 24 Dec 2026). */
const NO_CASH = 'You cannot withdraw this money. You can use it to buy your DrillRig plan.';
export const canRefer = () => getAccess()?.role === 'owner' && cachedRewards()?.rules?.on !== false;

export const remindText = (left) => `${left > 0 ? `Make ${s(left, 'more bill')} in DrillRig` : 'Make one more bill in DrillRig on another day'} and we both get money off our DrillRig plan. ${appUrl()}`;

/** How far one friend is, in words. */
function friendLine(x, need) {
    if (x.status === 'rewarded') return `${need} of ${s(need, 'bill')} · given on ${dayLabel(x.done_at, false)}`;
    if (x.status === 'rejected') return 'Not counted';
    if (x.other_day) return `${need} of ${s(need, 'bill')} · 1 more on another day`;
    if (x.bills >= need) return `${need} of ${s(need, 'bill')} · ${waitDays(x) ? `${s(waitDays(x), 'day')} to go` : 'money comes soon'}`;
    return x.bills ? `${x.bills} of ${s(need, 'bill')} · ${s(need - x.bills, 'more bill')} to go` : `Joined ${dayLabel(x.at, false)} · no bill yet`;
}

const TAG = (money) => el('b', { class: 'rp-tag', text: money });
/** The money of one friend: "+₹300" given, "₹300 soon" when only a little is left, else "₹300". */
function friendTag(x, way) {
    if (x.status === 'rejected') return null;
    if (x.status === 'rewarded') return el('b', { class: 'rp-tag is-ok', text: x.rupees ? `+${inr(x.rupees)}` : x.days ? `+${s(x.days, 'day')}` : 'Done' });
    const w = way.find((f) => f.x === x);
    return w?.money ? TAG(`${inr(w.money)}${w.left <= 1 ? ' soon' : ''}`) : null;
}

function openFriend(x, r) {
    const need = needOf(x, r);
    const left = waitDays(x);
    const sheet = openSheet({ title: x.name, sub: `Joined with your code on ${dayLabel(x.at, false)}`, ic: 'users' });
    const done = x.status === 'rewarded';
    const money = onTheWay(r).find((f) => f.x === x)?.money || 0;
    const step = (state, title, sub) => el('li', { class: `rp-st is-${state}` }, [el('span', { class: 'rp-st-n', 'aria-hidden': 'true', text: state === 'ok' ? '✓' : '' }), el('span', { class: 'rp-st-t' }, [el('strong', { text: title }), sub ? el('small', { text: sub }) : null])]);
    const enough = done || x.bills >= need;
    sheet.body.replaceChildren(...[
        el('ol', { class: 'rp-card rp-list' }, [
            step('ok', 'Joined with your code', dayLabel(x.at)),
            step(enough ? 'ok' : 'now', `${x.bills} of ${s(need, 'bill')} made`, x.last_at ? `Last bill on ${dayLabel(x.last_at, false)}` : ''),
            need > 1 ? step(done ? 'ok' : enough ? 'now' : 'wait', 'Bills on 2 different days', x.other_day ? 'One more bill on another day' : '') : null,
            x.from && Date.parse(x.from) > Date.parse(x.at) + 864e5 ? step(done || !left ? 'ok' : enough ? 'now' : 'wait', 'Uses DrillRig for some days', done || !left ? '' : `Till ${dayLabel(x.from, false)} (${s(left, 'day')} to go)`) : null,
            done ? step('ok', x.rupees ? `${inr(x.rupees)} came to My balance` : x.days ? `${s(x.days, 'free day')} added` : 'Finished', x.rupees || x.days ? dayLabel(x.done_at) : 'You reached the limit of this year')
                : step('wait', 'The money comes by itself', [money ? `You: ${inr(money)}.` : 'You reached the limit of this year.', r.rules.friend ? `They: ${inr(r.rules.friend)}.` : ''].join(' ').trim())
        ]),
        el('p', { class: 'rp-note', text: `You see only the first ${need} bills as a count. You never see their customers or money.` }),
        done || x.status === 'rejected' || (enough && !x.other_day) ? null : wa('Remind on WhatsApp', remindText(need - x.bills))
    ].filter(Boolean));
}

function openRules(r) {
    const st = r.rules;
    const sheet = openSheet({ title: 'How it works', sub: 'Same rules for everyone', ic: 'list-checks' });
    const rule = (t, sub) => el('div', { class: 'rp-rule' }, [el('strong', { text: t }), el('small', { text: sub })]);
    sheet.body.replaceChildren(el('div', { class: 'rp-card' }, [
        rule('A new business only', `A new owner and a new mobile number. The code is saved in the first ${s(st.new_business_days, 'day')}. Your own second business does not count.`),
        rule(s(st.min_bills, 'real bill'), `${st.min_bills > 1 ? 'Made on 2 or more different days. ' : ''}Quotations, the sample bill and deleted bills do not count.`),
        st.min_days > 0 ? rule(`${s(st.min_days, 'day')} with DrillRig`, `The money comes ${s(st.min_days, 'day')} after they joined, or later when the bills are done.`) : null,
        rule('Same money for 1 rig or 10 rigs', `${inr(st.you)} for you${st.friend ? `, ${inr(st.friend)} for your friend` : ''}.`),
        rule(st.max ? `Up to ${st.max} friends in a year` : 'Bring as many friends as you like', `Friends 3, 5 and 10 give ${inr(st.you * 2)}.`),
        rule('Only to buy your DrillRig plan', 'You cannot withdraw it as cash or give it to another business. It has no end date.')
    ]), btn('OK', { kind: 'pri', cls: 'tt-wide', onclick: () => sheet.close() }));
}

const ENTRY = {
    friend: (e) => ['users', `${e.name || 'A friend'} finished their bills`], gift: (e) => ['gift', `Joining gift from ${e.name || 'a friend'}`],
    pay: () => ['wallet', 'Used for your plan'], back: () => ['wallet', 'Came back: payment not found']
};
/** What is in it, what is on the way, and every rupee that came or went. */
export function openBalance(app, { fromRefer = false } = {}) {
    if (getAccess()?.role !== 'owner') { app?.showToast?.('Only the owner can see the balance.'); return null; }
    const sheet = openSheet({ title: 'My balance', sub: 'Money off your DrillRig plan', ic: 'wallet', onClose: () => window.removeEventListener('drillrig:rewards-changed', paint) });
    const row = (art, title, sub, right, cls = '') => el('div', { class: 'rp-ev' }, [slot3d('rp-ic', art, 30), el('span', { class: 'rp-ev-t' }, [el('strong', { text: title }), el('small', { text: sub })]), el('b', { class: cls, text: right })]);
    function paint() {
        const r = cachedRewards();
        if (!r?.balance) { sheet.body.replaceChildren(el('p', { class: 'tt-loading', text: 'Loading…' })); return; }
        const way = onTheWay(r).filter((f) => f.money);
        const g = r.referred_by?.status === 'pending' && r.referred_by.rupees ? r.referred_by : null;
        const list = r.balance.list;
        sheet.body.replaceChildren(...[
            el('div', { class: 'rp-hero' }, [el('span', { text: 'My balance' }), el('strong', { class: 'rp-bal', text: inr(r.balance.now) }), el('span', { text: NO_CASH })]),
            way.length || g ? el('div', { class: 'rp-card' }, [el('h3', { text: 'On the way' }),
                g ? row('gift', 'Your joining gift', friendLine(g, needOf(g, r)), inr(g.rupees), 'is-wait') : null,
                ...way.slice(0, 20).map((f) => row('users', f.x.name, friendLine(f.x, needOf(f.x, r)), inr(f.money), 'is-wait'))]) : null,
            list.length ? el('div', { class: 'rp-card' }, [el('h3', { text: 'What came and went' }), ...list.map((e) => { const [art, title] = (ENTRY[e.kind] || ENTRY.back)(e); return row(art, title, dayLabel(e.at), `${e.amount < 0 ? '− ' : '+'}${inr(Math.abs(e.amount))}`, e.amount < 0 ? '' : 'is-in'); })])
                : el('p', { class: 'rp-note', text: way.length ? 'The money comes here when a friend finishes.' : 'Nothing yet. When a friend joins and finishes their first bills, the money comes here.' }),
            r.rules.on ? btn('Tell a friend', { kind: 'pri', cls: 'tt-wide', onclick: () => { sheet.close(); if (!fromRefer) openRefer(app); } }) : null
        ].filter(Boolean));
    }
    window.addEventListener('drillrig:rewards-changed', paint);
    paint();
    loadRewards({ force: true }).catch(() => { /* no signal: the last known numbers */ });
    return sheet;
}

/** The friend's side: who brought me, how many bills are left. */
function giftCard(r) {
    const g = r.referred_by; const need = needOf(g, r);
    if (!g) return null;
    const gift = g.rupees ? inr(g.rupees) : g.days ? s(g.days, 'free day') : '';
    if (g.status !== 'pending') return g.status === 'rewarded' && gift ? el('p', { class: 'rp-note', text: `You joined through ${g.name} and got ${gift}.` }) : null;
    const left = need - g.bills;
    const days = waitDays(g);
    const get = gift ? ` and you get ${gift}` : '';
    return el('div', { class: 'rp-card is-gift' }, [
        el('strong', { class: 'rp-big', text: g.other_day ? `1 more bill on another day${get}` : left > 0 ? `${s(left, 'more bill')}${get}` : `Bills done. ${gift || 'The gift'} comes ${days ? `in ${s(days, 'day')}` : 'soon'}` }),
        el('p', { text: `${g.name} told you about DrillRig. They get ${inr(r.rules.you)} too.` }),
        steps(g.bills, need),
        left > 0 && days ? el('p', { class: 'rp-note', text: `The money comes on ${dayLabel(g.from, false)} or later, when the bills are done.` }) : null,
        el('p', { class: 'rp-note', text: `${g.name} can see your business name and how many of the first ${need} bills are done. Nothing else.` })
    ]);
}

export function openRefer(app) {
    if (getAccess()?.role !== 'owner') { app?.showToast?.('Only the owner can refer and earn.'); return null; }
    const sheet = openSheet({ title: 'Refer and earn', sub: 'Money off your DrillRig plan', ic: 'gift', onClose: () => window.removeEventListener('drillrig:rewards-changed', paint) });
    let failed = '';
    let codeIn = null; // one box for the whole visit: a repaint must not lose a code being typed
    function paint() {
        const typing = document.activeElement;
        const r = cachedRewards();
        if (!r?.rules) { // never loaded, or an older server
            const old = r && !failed ? 'This opens after the next update.' : failed;
            sheet.body.replaceChildren(el('p', { class: old ? 'rp-msg is-bad' : 'tt-loading', text: old || 'Loading…' }), old ? btn('Try again', { onclick: refresh }) : '');
            return;
        }
        const st = r.rules; const me = r.me;
        const purse = el('button', { type: 'button', class: 'rp-purse', onclick: () => openBalance(app, { fromRefer: true }) }, [slot3d('rp-ic', 'wallet', 36),
            el('span', { class: 'rp-purse-t' }, [el('small', { text: 'My balance' }), el('strong', { text: inr(r.balance.now) })]), el('b', { text: 'For your plan' }), icon('chevron-right')]);
        if (!st.on) { sheet.body.replaceChildren(r.balance.now ? purse : '', el('p', { class: 'tt-empty', text: 'Refer and earn is switched off right now.' })); paintIcons(); return; }
        const link = `${appUrl()}?ref=${encodeURIComponent(r.code)}`;
        const share = `I make my borewell bills on the phone with DrillRig. Join with my link${st.friend ? `, make ${s(st.min_bills, 'bill')}${st.min_days ? `, use it for ${st.min_days} days` : ''} and get ${inr(st.friend)} off your DrillRig plan` : ''}: ${link}`;
        const list = r.referrals || [];
        const way = onTheWay(r);
        const next = [3, 5, 10].find((n) => n > me.done);
        const half = (n, who) => el('span', {}, [el('strong', { text: inr(n) }), el('small', { text: who })]);
        sheet.body.replaceChildren(...[
            giftCard(r),
            el('div', { class: 'rp-hero' }, [
                el('span', { text: me.left <= 0 ? `You have your ${st.max} friends of this year` : me.next_double ? 'Your next friend gives double' : 'For every borewell friend who joins' }),
                el('div', { class: 'rp-halves' }, [half(me.left > 0 ? me.each : 0, 'for you'), st.friend ? half(st.friend, 'for your friend') : null]),
                el('p', { class: 'rp-nocash', text: NO_CASH }),
                el('div', { class: 'rp-code' }, [
                    el('span', {}, [el('small', { text: 'Your code' }), el('b', { text: r.code })]),
                    el('button', { type: 'button', text: 'Copy link', onclick: () => navigator.clipboard?.writeText(link).then(() => app?.showToast?.('📋 Link copied')).catch(() => app?.showToast?.(link)) })
                ]),
                el('a', { class: 'rp-share', href: waLink(share), target: '_blank', rel: 'noopener', text: 'Share on WhatsApp' })
            ]),
            purse,
            list.length ? el('div', { class: 'rp-card' }, [
                el('h3', { text: 'Your friends' }),
                ...list.slice(0, 30).map((x) => el('button', { type: 'button', class: 'rp-friend', onclick: () => openFriend(x, r) }, [
                    el('span', { class: 'rp-fr-t' }, [el('strong', { text: x.name }), el('small', { text: friendLine(x, needOf(x, r)) }), x.status === 'rejected' ? null : steps(x.bills, needOf(x, r))]),
                    friendTag(x, way)
                ]))
            ]) : el('p', { class: 'rp-note', text: 'Nobody has joined with your code yet. When a friend joins, you see here how far they are.' }),
            next && me.left > 0 ? el('div', { class: 'rp-card' }, [
                el('div', { class: 'rp-medal' }, [slot3d('rp-ic', 'medal', 40), el('span', {}, [el('strong', { text: `Friend ${next} gives ${inr(st.you * 2)}` }), el('small', { text: `${me.done} of ${next} done.${next < 10 ? ` ${next === 3 ? 'Friends 5 and 10 give' : 'Friend 10 gives'} ${inr(st.you * 2)} too.` : ''}` })])]),
                el('span', { class: 'rp-steps', 'aria-hidden': 'true' }, Array.from({ length: next }, (_, i) => el('i', { class: i < me.done ? 'is-on' : '' })))
            ]) : null,
            r.can_enter_referral ? (codeIn ||= codeBox({ app, onDone: refresh })) : null,
            btn('How it works', { cls: 'tt-wide', onclick: () => openRules(r) })
        ].filter(Boolean));
        if (codeIn?.contains(typing)) typing.focus();
        paintIcons();
    }
    async function refresh() {
        failed = '';
        try { await loadRewards({ force: true }); } catch (e) { failed = e.missing ? 'This opens after the next update.' : e.message; }
        paint();
    }
    window.addEventListener('drillrig:rewards-changed', paint);
    paint();
    refresh();
    return sheet;
}

/** The phone message "… joined with your code" opens this page (drillrig-push → ./?refer=1). */
export function initRefer(app) {
    app.openRefer = () => openRefer(app);
    app.openBalance = () => openBalance(app);
    navigator.serviceWorker?.addEventListener?.('message', (e) => { if (e.data?.type === 'drillrig-open-refer') openRefer(app); });
    try {
        const u = new URL(window.location.href);
        if (u.searchParams.get('refer') === '1') { u.searchParams.delete('refer'); history.replaceState(history.state, '', u.pathname + (u.search || '') + u.hash); setTimeout(() => openRefer(app), 1500); }
    } catch { /* ignore */ }
}
