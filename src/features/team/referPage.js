// "Refer and earn" (owner, 22 Dec 2026): Menu tile, the line on Home, the phone message and My plan open it.
// Both sides see how far it is: the owner sees each friend's first bills as a count, the friend sees
// their own count and who brought them. All rules and rupees come from the server (SQL 0058, owner 24 Dec 2026:
// money off the rig fee instead of free days, kept in "My balance"; 6 bills and 10 days since joining).
// The three steps to the money stand on the page itself, each friend shows bills and days as two bars,
// Share stays at the bottom; many friends = the closest three here, the rest in "Your friends" (owner, 24 Dec 2026).
import { getAccess } from '../../cloud/access.js';
import { el, btn, input, openSheet, seg } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { slot3d } from '../../ui/icons3d.js';
import { cachedRewards, inr, loadRewards, needOf, onTheWay, waitDays } from './rewardsStore.js';
import { codeBox } from './rewards.js';
import { dayLabel } from './rigPlan.js';

const s = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const appUrl = () => location.origin + location.pathname.replace(/[^/]*$/, '');
const waLink = (text) => `https://wa.me/?text=${encodeURIComponent(text)}`;
const wa = (label, text, cls = 'is-pri') => el('a', { class: `tt-btn ${cls}`, href: waLink(text), target: '_blank', rel: 'noopener' }, [el('span', { text: label })]);
/** Said wherever an amount is shown big (owner 24 Dec 2026). */
const NO_CASH = 'You cannot withdraw this money. You can use it to buy your DrillRig plan.';
export const canRefer = () => getAccess()?.role === 'owner' && cachedRewards()?.rules?.on !== false;

export const remindText = (left) => `${left > 0 ? `Make ${s(left, 'more bill')} in DrillRig` : 'Make one more bill in DrillRig on another day'} and we both get money off our DrillRig plan. ${appUrl()}`;

/** How far one friend is: bills still to make, days still to wait, and the days they need (0 = no days asked). */
function progress(x, r) {
    const need = needOf(x, r);
    const wait = waitDays(x);
    const total = r.rules?.min_days > 0 ? Math.max(r.rules.min_days, wait) : wait;
    const bills = Math.min(x.bills || 0, need);
    return { need, bills, left: need - bills, wait, total, days: total - wait };
}

/** The same in words. */
function friendLine(x, r) {
    if (x.status === 'rewarded') return `Finished on ${dayLabel(x.done_at, false)}`;
    if (x.status === 'rejected') return 'Not counted';
    const { bills, left, wait } = progress(x, r);
    const days = wait ? s(wait, 'more day') : '';
    if (x.other_day) return '1 more bill, on another day';
    if (!left) return days ? `Bills done. ${days}` : 'Bills done';
    if (!bills) return `Joined ${dayLabel(x.at, false)}, no bill yet`;
    return `${s(left, 'more bill')}${days ? ` and ${days}` : ' to go'}`;
}

/** The money of one friend: "+₹300" given, "₹300 soon" when only a little is left, else "₹300". */
function friendTag(x, way) {
    const tag = (text, cls = '') => el('b', { class: `rp-tag${cls}`, text });
    if (x.status === 'rejected') return null;
    if (x.status === 'rewarded') return tag(x.rupees ? `+${inr(x.rupees)}` : x.days ? `+${s(x.days, 'day')}` : 'Done', ' is-ok');
    const w = way.find((f) => f.x === x);
    if (!w) return null;
    return w.money ? tag(`${inr(w.money)}${w.left <= 1 ? ' soon' : ''}`) : tag('₹0', ' is-none'); // over the friends of this year
}

/** One friend in a list: name, what is left, the money, and two bars while they are on the way. */
function friendRow(x, r, way) {
    const p = progress(x, r);
    const bar = (label, n, of) => el('span', { class: 'rp-meter' }, [
        el('span', {}, [el('span', { text: label }), el('b', { class: n >= of ? 'is-ok' : '', text: `${n} of ${of}` })]),
        el('i', { 'aria-hidden': 'true' }, [el('i', { style: `width:${Math.round(100 * n / of)}%` })])
    ]);
    return el('button', { type: 'button', class: 'rp-friend', onclick: () => openFriend(x, r) }, [
        el('span', { class: 'rp-fr-top' }, [el('span', { class: 'rp-fr-t' }, [el('strong', { text: x.name }), el('small', { text: friendLine(x, r) })]), friendTag(x, way)]),
        x.status === 'pending' ? el('span', { class: 'rp-meters' }, [bar('Bills', p.bills, p.need), p.total ? bar('Days', p.days, p.total) : null]) : null
    ]);
}

/** Closest to the money first, then the finished ones (newest first), then what is not counted. */
function inOrder(r, way = onTheWay(r)) {
    const of = (st) => (r.referrals || []).filter((x) => x.status === st);
    return { way: way.map((f) => f.x), done: of('rewarded').sort((a, b) => String(b.done_at).localeCompare(String(a.done_at))), no: of('rejected') };
}

/** The steps with a line between them: [{ ok, title, sub }]. A finished one has a tick, else its number. */
const stepList = (rows) => el('ol', { class: 'rp-road' }, rows.filter(Boolean).map((x, i) => el('li', { class: x.ok ? 'is-ok' : '' }, [
    el('span', { class: 'rp-road-n', 'aria-label': x.ok ? 'Done' : null }, x.ok ? [icon('check')] : [String(i + 1)]),
    el('span', { class: 'rp-st-t' }, [el('strong', { text: x.title }), x.sub ? el('small', { text: x.sub }) : null])
])));

/** Joined, bills, days: how far this one is (a friend of mine, or me with the code of a friend). */
function progressSteps(x, r, joined) {
    const p = progress(x, r);
    const done = x.status === 'rewarded';
    const billSub = !done && x.other_day ? 'One more bill on another day' : !done && p.left ? (p.bills ? `${p.left} more to go` : 'No bill yet') : x.last_at ? `Last bill on ${dayLabel(x.last_at, false)}` : '';
    return stepList([
        { ok: true, title: joined, sub: dayLabel(x.at) },
        { ok: done || (!p.left && !x.other_day), title: `${p.bills} of ${s(p.need, 'bill')} made`, sub: billSub },
        p.total ? { ok: done || !p.wait, title: done || !p.wait ? `${s(p.total, 'day')} done` : `${p.days} of ${s(p.total, 'day')} with DrillRig`, sub: x.from ? `${done || !p.wait ? 'On' : 'Done on'} ${dayLabel(x.from, false)}` : '' } : null
    ]);
}

/** "1 more bill", "1 more bill and 5 days", … or '' when nothing is left. */
function whatIsLeft(x, r) {
    const { left, wait } = progress(x, r);
    if (x.other_day) return '1 more bill on another day';
    return [left ? s(left, 'more bill') : '', wait ? s(wait, left ? 'day' : 'more day') : ''].filter(Boolean).join(' and ');
}

function openFriend(x, r) {
    const sheet = openSheet({ title: x.name, sub: `Joined ${dayLabel(x.at, false)} with your code`, ic: 'users' });
    const done = x.status === 'rewarded';
    const out = x.status === 'rejected';
    const money = onTheWay(r).find((f) => f.x === x)?.money || 0;
    const { need, left } = progress(x, r);
    const rest = whatIsLeft(x, r);
    const full = 'You have your friends of this year, so no money for this one';
    const big = out ? 'Not counted' : done ? (x.rupees ? `You got ${inr(x.rupees)}` : x.days ? `You got ${s(x.days, 'free day')}` : 'Finished')
        : money ? (rest ? `${rest}, then you get ${inr(money)}` : `${inr(money)} comes soon`) : rest ? `${rest} to go` : 'Bills done';
    sheet.body.replaceChildren(...[
        el('div', { class: 'rp-card' }, [
            el('strong', { class: 'rp-big', text: big }),
            out ? null : progressSteps(x, r, 'Joined with your code'),
            done ? el('p', { class: 'rp-note', text: x.rupees || x.days ? `It came on ${dayLabel(x.done_at)}.` : `${full}.` }) : null,
            !done && !out ? el('p', { class: 'rp-note', text: money ? (r.rules.friend ? `${x.name} gets ${inr(r.rules.friend)} at the same time.` : 'The money comes by itself.') : `${full}.` }) : null
        ]),
        el('p', { class: 'rp-note', text: `You see only the first ${need} bills as a count. You never see their customers or money.` }),
        done || out || (!left && !x.other_day) ? null : wa('Remind on WhatsApp', remindText(left))
    ].filter(Boolean));
    paintIcons();
}

const PAGE = 30;
/** Many friends: on the way, finished, all; a search from 9 friends on; 30 at a time. */
function openFriends() {
    const sheet = openSheet({ title: 'Your friends', ic: 'users', onClose: () => window.removeEventListener('drillrig:rewards-changed', paint) });
    let show = ''; let max = PAGE;
    const q = input('rpFriendQ', { type: 'search', placeholder: 'Search name', 'aria-label': 'Search friends', enterkeyhint: 'search' });
    const find = el('div', { class: 'ag-search' }, [icon('search'), q]);
    const tabs = el('div'); const box = el('div', { class: 'rp-card' }); const more = el('div');
    q.addEventListener('input', () => { max = PAGE; list(); });
    function list() {
        const r = cachedRewards();
        if (!r?.rules) return;
        const way = onTheWay(r); const o = inOrder(r, way);
        const text = q.value.trim().toLowerCase();
        const all = (show === 'way' ? o.way : show === 'done' ? o.done : [...o.way, ...o.done, ...o.no]).filter((x) => !text || String(x.name).toLowerCase().includes(text));
        box.replaceChildren(...(all.length ? all.slice(0, max).map((x) => friendRow(x, r, way)) : [el('p', { text: text ? `No friend matches "${q.value.trim()}".` : 'Nobody here yet.' })]));
        more.replaceChildren(all.length > max ? btn(`Show more · ${all.length - max} left`, { cls: 'tt-wide', onclick: () => { max += PAGE; list(); } }) : '');
        paintIcons();
    }
    function paint() {
        const r = cachedRewards();
        if (!r?.rules) return;
        const o = inOrder(r); const n = r.referrals.length;
        const came = o.done.reduce((t, x) => t + (x.rupees || 0), 0);
        show ||= o.way.length ? 'way' : 'all';
        sheet.setSub(`${n} joined with your code${came ? `, ${inr(came)} came` : ''}`);
        find.hidden = n < 9;
        tabs.replaceChildren(seg('rpFriendTab', [{ key: 'way', label: `On the way ${o.way.length}` }, { key: 'done', label: `Finished ${o.done.length}` }, { key: 'all', label: `All ${n}` }], show, (k) => { show = k; max = PAGE; list(); sheet.scroller.scrollTop = 0; }));
        list();
    }
    sheet.body.replaceChildren(tabs, find, box, more);
    window.addEventListener('drillrig:rewards-changed', paint);
    paint();
    return sheet;
}

function openRules(r) {
    const st = r.rules;
    const sheet = openSheet({ title: 'All rules', sub: 'Same rules for everyone', ic: 'list-checks' });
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
                g ? row('gift', 'Your joining gift', friendLine(g, r), inr(g.rupees), 'is-wait') : null,
                ...way.slice(0, 20).map((f) => row('users', f.x.name, friendLine(f.x, r), inr(f.money), 'is-wait'))]) : null,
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

/** The friend's side: who brought me, and the same steps for my own gift. */
function giftCard(r) {
    const g = r.referred_by;
    if (!g) return null;
    const gift = g.rupees ? inr(g.rupees) : g.days ? s(g.days, 'free day') : '';
    if (g.status !== 'pending') return g.status === 'rewarded' && gift ? el('p', { class: 'rp-note', text: `You joined through ${g.name} and got ${gift}.` }) : null;
    const rest = whatIsLeft(g, r);
    return el('div', { class: 'rp-card is-gift' }, [
        el('h3', { text: `Your joining gift from ${g.name}` }),
        el('strong', { class: 'rp-big', text: rest ? `${rest}${gift ? `, then you get ${gift}` : ' to go'}` : `${gift || 'The gift'} comes soon` }),
        progressSteps(g, r, 'Joined with a code'),
        el('p', { class: 'rp-note', text: `${g.name} gets ${inr(r.rules.you)} too. They see your business name and how many of the first ${needOf(g, r)} bills are done. Nothing else.` })
    ]);
}

export function openRefer(app) {
    if (getAccess()?.role !== 'owner') { app?.showToast?.('Only the owner can refer and earn.'); return null; }
    const sheet = openSheet({ title: 'Refer and earn', sub: 'For every borewell friend who joins', ic: 'gift', onClose: () => window.removeEventListener('drillrig:rewards-changed', paint) });
    let failed = '';
    const foot = el('div', { class: 'rp-foot', hidden: true }); // code and Share: always in sight, under the part that scrolls
    sheet.scroller.after(foot);
    let codeIn = null; // one box for the whole visit: a repaint must not lose a code being typed
    function paint() {
        const typing = document.activeElement;
        const r = cachedRewards();
        foot.hidden = !r?.rules?.on;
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
        const o = inOrder(r, way);
        const few = list.length > 4 ? [...o.way, ...o.done].slice(0, 3) : [...o.way, ...o.done, ...o.no];
        const full = me.left <= 0;
        const big = [3, 5, 10].filter((n) => n > me.done);
        const year = st.max ? `Up to ${st.max} friends in a year` : 'Bring as many friends as you like';
        foot.replaceChildren(
            el('div', { class: 'rp-code' }, [
                el('span', {}, [el('small', { text: 'Your code' }), el('b', { text: r.code })]),
                btn('Copy link', { onclick: () => navigator.clipboard?.writeText(link).then(() => app?.showToast?.('📋 Link copied')).catch(() => app?.showToast?.(link)) })
            ]),
            el('a', { class: 'tt-btn is-pri rp-share', href: waLink(share), target: '_blank', rel: 'noopener', text: 'Share on WhatsApp' }));
        sheet.body.replaceChildren(...[
            giftCard(r),
            el('div', { class: 'rp-hero is-row' }, [slot3d('rp-ic', 'gift', 54), el('div', {}, [
                el('span', { text: full ? `You have your ${st.max} friends of this year` : me.next_double ? 'Your next friend gives double' : list.length ? 'Your next friend' : 'For each friend' }),
                el('strong', { class: full ? 'is-long' : '', text: !full ? `You get ${inr(me.each)}` : st.friend ? `Your friend gets ${inr(st.friend)}` : 'Thank you' }),
                st.friend && !full ? el('span', { text: `Your friend gets ${inr(st.friend)}` }) : null
            ])]),
            list.length || r.balance.now ? purse : null,
            list.length ? el('div', { class: 'rp-card' }, [
                el('h3', { text: list.length > 4 ? `Your friends: ${o.way.length} on the way, ${o.done.length} finished` : 'Your friends' }),
                ...few.map((x) => friendRow(x, r, way)),
                list.length > 4 ? el('button', { type: 'button', class: 'rp-more', onclick: () => openFriends() }, [el('span', { text: `See all ${list.length} friends` }), icon('chevron-right')]) : null
            ]) : null,
            el('div', { class: 'rp-card' }, [
                el('h3', { class: 'rp-h', text: `When does the ${full ? 'money' : inr(me.each)} come?` }),
                stepList([
                    { title: 'A new business joins', sub: 'With your link, on a new mobile number' },
                    { title: `They make ${s(st.min_bills, 'real bill')}`, sub: `${st.min_bills > 1 ? 'On 2 or more days. ' : ''}Quotations do not count` },
                    st.min_days > 0 ? { title: `They use DrillRig for ${s(st.min_days, 'day')}`, sub: `Then the ${full ? 'money' : inr(me.each)} comes to My balance` } : null
                ])
            ]),
            el('div', { class: 'rp-card is-soon rp-side' }, [slot3d('rp-ic', 'wallet', 32), el('span', { class: 'rp-st-t' }, [el('strong', { text: 'Only to buy your DrillRig plan' }), el('small', { text: 'You cannot withdraw it as cash. No end date.' })])]),
            big.length && !full ? el('div', { class: 'rp-card rp-side' }, [slot3d('rp-ic', 'medal', 36), el('span', { class: 'rp-st-t' }, [
                el('strong', { text: big.length === 3 ? `Friends 3, 5 and 10 give ${inr(st.you * 2)}` : big.length === 2 ? `Friends 5 and 10 give ${inr(st.you * 2)}` : `Friend 10 gives ${inr(st.you * 2)}` }),
                el('small', { text: `${me.done ? `${me.done} of ${big[0]} done. ` : ''}${year}` })])]) : null,
            r.can_enter_referral ? (codeIn ||= codeBox({ app, onDone: refresh })) : null,
            el('button', { type: 'button', class: 'rp-more', onclick: () => openRules(r) }, [el('span', { text: 'All rules' }), icon('chevron-right')])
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
