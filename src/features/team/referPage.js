// "Refer and earn" (owner, 22 Dec 2026): Menu tile, the line on Home, the phone message and My plan open it.
// Both sides see how far it is: the owner sees each friend's first bills as a count, the friend sees
// their own count and who brought them. All rules and days come from the server (SQL 0044, 0055:
// 6 bills and 10 days since joining; a friend who joined before that keeps 3 bills).
import { getAccess, visibleRigs } from '../../cloud/access.js';
import { el, btn, openSheet } from '../../ui/sheet.js';
import { paintIcons } from '../../ui/icon.js';
import { svg3d } from '../../ui/icons3d.js';
import { isEarlyAccess } from '../../config/plans.js';
import { cachedRewards, loadRewards, needOf, referDays, waitDays } from './rewardsStore.js';
import { codeBox } from './rewards.js';
import { EARLY_END, dayLabel, rigTill } from './rigPlan.js';

const s = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const appUrl = () => location.origin + location.pathname.replace(/[^/]*$/, '');
const waLink = (text) => `https://wa.me/?text=${encodeURIComponent(text)}`;
const wa = (label, text, cls = 'is-pri') => el('a', { class: `tt-btn ${cls}`, href: waLink(text), target: '_blank', rel: 'noopener' }, [el('span', { text: label })]);
const steps = (n, need) => el('span', { class: 'rp-steps', role: 'img', 'aria-label': `${n} of ${s(need, 'bill')}` }, Array.from({ length: need }, (_, i) => el('i', { class: i < n ? 'is-on' : '' })));
export const canRefer = () => getAccess()?.role === 'owner' && cachedRewards()?.settings?.on !== false;

export const remindText = (left) => `${left > 0 ? `Make ${s(left, 'more bill')} in DrillRig` : 'Make one more bill in DrillRig on another day'} and we both get free days. ${appUrl()}`;

/** How far one friend is, in words. */
function friendLine(x, need) {
    if (x.status === 'rewarded') return `${need} of ${s(need, 'bill')} · given on ${dayLabel(x.done_at, false)}`;
    if (x.status === 'rejected') return 'Not counted';
    if (x.other_day) return `${need} of ${s(need, 'bill')} · 1 more on another day`;
    if (x.bills >= need) return `${need} of ${s(need, 'bill')} · ${waitDays(x) ? `${s(waitDays(x), 'day')} to go` : 'days come soon'}`;
    return x.bills ? `${x.bills} of ${s(need, 'bill')} · ${s(need - x.bills, 'more bill')} to go` : `Joined ${dayLabel(x.at, false)} · no bill yet`;
}

function openFriend(x, r) {
    const need = needOf(x, r);
    const left = waitDays(x);
    const sheet = openSheet({ title: x.name, sub: `Joined with your code on ${dayLabel(x.at, false)}`, ic: 'users' });
    const done = x.status === 'rewarded';
    const step = (state, title, sub) => el('li', { class: `rp-st is-${state}` }, [el('span', { class: 'rp-st-n', 'aria-hidden': 'true', text: state === 'ok' ? '✓' : '' }), el('span', { class: 'rp-st-t' }, [el('strong', { text: title }), sub ? el('small', { text: sub }) : null])]);
    const enough = done || x.bills >= need;
    sheet.body.replaceChildren(...[
        el('ol', { class: 'rp-card rp-list' }, [
            step('ok', 'Joined with your code', dayLabel(x.at)),
            step(enough ? 'ok' : 'now', `${x.bills} of ${s(need, 'bill')} made`, x.last_at ? `Last bill on ${dayLabel(x.last_at, false)}` : ''),
            need > 1 ? step(done ? 'ok' : enough ? 'now' : 'wait', 'Bills on 2 different days', x.other_day ? 'One more bill on another day' : '') : null,
            x.from && Date.parse(x.from) > Date.parse(x.at) + 864e5 ? step(done || !left ? 'ok' : enough ? 'now' : 'wait', 'Uses DrillRig for some days', done || !left ? '' : `Till ${dayLabel(x.from, false)} (${s(left, 'day')} to go)`) : null,
            step(done ? 'ok' : 'wait', done ? 'Free days added' : 'Free days are added by themselves', done ? (x.days ? `You got ${s(x.days, 'day')} on ${dayLabel(x.done_at)}` : 'You reached the limit of this year') : `You: ${s(r.me.days, 'day')} on each rig. They: ${s(r.settings.referee_days, 'day')}.`)
        ]),
        el('p', { class: 'rp-note', text: `You see only the first ${need} bills as a count. You never see their customers or money.` }),
        done || x.status === 'rejected' || (enough && !x.other_day) ? null : wa('Remind on WhatsApp', remindText(need - x.bills))
    ].filter(Boolean));
}

function openRules(r) {
    const st = r.settings; const base = r.me.base;
    const sheet = openSheet({ title: 'How it works', sub: 'Same rules for everyone', ic: 'list-checks' });
    const rule = (t, sub) => el('div', { class: 'rp-rule' }, [el('strong', { text: t }), el('small', { text: sub })]);
    sheet.body.replaceChildren(el('div', { class: 'rp-card' }, [
        rule('A new business only', `A new owner and a new mobile number, and the code is saved in the first ${s(st.new_business_days, 'day')}. Your own second business does not count.`),
        rule(s(st.min_bills, 'real bill'), `${st.min_bills > 1 ? 'Made on 2 or more different days. ' : ''}Quotations, the sample bill and deleted bills do not count.`),
        st.min_days > 0 ? rule(`${s(st.min_days, 'day')} with DrillRig`, `The free days come ${s(st.min_days, 'day')} after they joined, or later when the bills are done.`) : null,
        rule('More rigs, more days', [1, 2, 3, 4].map((n) => `${s(n, 'rig')}: ${referDays(base, n)} days${n > 1 ? ' each' : ''}`).join('. ') + '.'),
        rule('Only rigs that work count', 'A rig counts when it made a bill in the last 60 days.'),
        rule(`Up to ${st.max} friends in a year`, 'Friend 3, 5 and 10 give double days.'),
        rule('Days are added at the end', 'They start after your present plan ends. No day is lost.')
    ]), btn('OK', { kind: 'pri', cls: 'tt-wide', onclick: () => sheet.close() }));
}

/** The friend's side: who brought me, how many bills are left. */
function giftCard(r) {
    const g = r.referred_by; const need = needOf(g, r);
    if (!g) return null;
    if (g.status !== 'pending') return g.days ? el('p', { class: 'rp-note', text: `You joined through ${g.name} and got ${s(g.days, 'free day')}.` }) : null;
    const left = need - g.bills;
    const days = waitDays(g);
    return el('div', { class: 'rp-card is-gift' }, [
        el('strong', { class: 'rp-big', text: g.other_day ? '1 more bill, on another day' : left > 0 ? s(left, 'more bill') : `Bills done. ${days ? `${s(days, 'day')} to go` : 'Days come soon'}` }),
        el('p', { text: `${g.will_get ? `and you get ${s(g.will_get, 'free day')}. ` : ''}${g.name} gets free days too.` }),
        steps(g.bills, need),
        left > 0 && days ? el('p', { class: 'rp-note', text: `The days come on ${dayLabel(g.from, false)} or later, when the bills are done.` }) : null,
        el('p', { class: 'rp-note', text: `${g.name} can see your business name and how many of the first ${need} bills are done. Nothing else.` })
    ]);
}

export function openRefer(app) {
    if (getAccess()?.role !== 'owner') { app?.showToast?.('Only the owner can refer and earn.'); return null; }
    const sheet = openSheet({ title: 'Refer and earn', sub: 'Free days for you and your friend', ic: 'gift', onClose: () => window.removeEventListener('drillrig:rewards-changed', paint) });
    let failed = '';
    let codeIn = null; // one box for the whole visit: a repaint must not lose a code being typed
    function paint() {
        const typing = document.activeElement;
        const r = cachedRewards();
        if (!r?.me) { // never loaded, or an older server
            sheet.body.replaceChildren(el('p', { class: failed ? 'rp-msg is-bad' : 'tt-loading', text: failed || 'Loading…' }), failed ? btn('Try again', { onclick: refresh }) : '');
            return;
        }
        const st = r.settings; const me = r.me;
        if (!st.on) { sheet.body.replaceChildren(el('p', { class: 'tt-empty', text: 'Refer and earn is switched off right now.' })); return; }
        const link = `${appUrl()}?ref=${encodeURIComponent(r.code)}`;
        const per = me.days * (me.next_double ? 2 : 1);
        const share = `I make my borewell bills on the phone with DrillRig. Join with my link${st.referee_days ? `, make ${s(st.min_bills, 'bill')}${st.min_days ? `, use it for ${st.min_days} days` : ''} and get ${s(st.referee_days, 'free day')}` : ''}: ${link}`;
        const list = r.referrals || [];
        const tills = visibleRigs().map((x) => rigTill(x)).filter(Boolean);
        const till = tills.length ? Math.max(...tills) : 0;
        const next = [3, 5, 10].find((n) => n > me.done);
        const medal = el('span', { class: 'rp-ic', 'aria-hidden': 'true' }); medal.innerHTML = svg3d('medal', 40);
        sheet.body.replaceChildren(...[
            giftCard(r),
            el('div', { class: 'rp-hero' }, [
                el('span', { text: me.next_double ? 'Your next friend gives double' : 'For every borewell friend who joins' }),
                el('strong', { text: `+${s(per, 'day')}` }),
                el('span', { text: `${me.rigs === 1 ? 'for you' : `on each of your ${me.rigs} working rigs`}.${st.referee_days ? ` Your friend gets ${s(st.referee_days, 'day')}.` : ''}` }),
                el('div', { class: 'rp-code' }, [
                    el('span', {}, [el('small', { text: 'Your code' }), el('b', { text: r.code })]),
                    el('button', { type: 'button', text: 'Copy link', onclick: () => navigator.clipboard?.writeText(link).then(() => app?.showToast?.('📋 Link copied')).catch(() => app?.showToast?.(link)) })
                ]),
                el('a', { class: 'rp-share', href: waLink(share), target: '_blank', rel: 'noopener', text: 'Share on WhatsApp' })
            ]),
            list.length ? el('div', { class: 'rp-card' }, [
                el('div', { class: 'rp-three' }, [[String(list.length), 'Joined'], [String(list.filter((x) => x.status === 'rewarded').length), 'Finished'], [s(r.earned_days || 0, 'day'), 'You earned']]
                    .map(([a, b]) => el('span', {}, [el('strong', { text: a }), el('small', { text: b })]))),
                r.earned_days && till ? el('p', { class: 'rp-till' }, ['Your plan now goes till ', el('b', { text: dayLabel(till) }), isEarlyAccess() && till > EARLY_END + 864e5 ? `, not ${dayLabel(EARLY_END)}.` : '.']) : null
            ]) : null,
            list.length ? el('div', { class: 'rp-card' }, [
                el('h3', { text: 'Your friends' }),
                ...list.slice(0, 30).map((x) => el('button', { type: 'button', class: 'rp-friend', onclick: () => openFriend(x, r) }, [
                    el('span', { class: 'rp-fr-t' }, [el('strong', { text: x.name }), el('small', { text: friendLine(x, needOf(x, r)) }), x.status === 'rejected' ? null : steps(x.bills, needOf(x, r))]),
                    x.status === 'rewarded' ? el('b', { class: 'rp-tag is-ok', text: x.days ? `+${s(x.days, 'day')}` : 'Done' })
                        : x.status === 'pending' ? el('b', { class: 'rp-tag', text: x.other_day ? '1 more day' : x.bills >= needOf(x, r) ? (waitDays(x) ? `${s(waitDays(x), 'day')} left` : 'Soon') : `${s(needOf(x, r) - x.bills, 'bill')} left` }) : null
                ]))
            ]) : el('p', { class: 'rp-note', text: 'Nobody has joined with your code yet. When a friend joins, you see here how far they are.' }),
            next && me.left > 0 ? el('div', { class: 'rp-card' }, [
                el('div', { class: 'rp-medal' }, [medal, el('span', {}, [el('strong', { text: `Friend ${next} gives double days` }), el('small', { text: `${me.done} of ${next} done${next < 10 ? `. Next doubles: ${[5, 10].filter((n) => n > next).join(' and ')}` : ''}.` })])]),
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
    navigator.serviceWorker?.addEventListener?.('message', (e) => { if (e.data?.type === 'drillrig-open-refer') openRefer(app); });
    try {
        const u = new URL(window.location.href);
        if (u.searchParams.get('refer') === '1') { u.searchParams.delete('refer'); history.replaceState(history.state, '', u.pathname + (u.search || '') + u.hash); setTimeout(() => openRefer(app), 1500); }
    } catch { /* ignore */ }
}
