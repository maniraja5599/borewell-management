// Hide a rig (owner, 25 Dec 2026, canvas board 11): it asks first, and says where the PAID days of the rig go.
// The server decides the days (SQL 0064, drillrig_hide_check): the free time and coupon days stay with their rig.
// Hidden = archived_at on the server; nothing is deleted, "Show again" (rigActions.js) brings back what is left.
import { getSupabase } from '../../cloud/auth.js';
import { applyRig, getAccess, visibleRigs } from '../../cloud/access.js';
import { syncNow } from '../../cloud/sync.js';
import { storage, STORAGE_KEYS } from '../../data/storage.js';
import { el, btn, openSheet } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { rigSlot } from '../../ui/rigArt.js';
import { pickRig } from '../../ui/rigPick.js';
import { isEarlyAccess } from '../../config/plans.js';
import { EARLY_END, dayLabel } from './rigPlan.js';
import { canAddRig } from './addRig.js';
import { placeWord } from './rewardsStore.js';

const OFFLINE = 'No internet. Try again when the phone has signal.';
const daysText = (n, word = '') => `${n} ${word}day${n === 1 ? '' : 's'}`;
const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

/** Call the server, put the rig on screen, tell the open pages. */
export async function rigRpc(name, args) {
    if (offline()) throw new Error(OFFLINE);
    const sb = await getSupabase();
    const { data, error } = await sb.rpc(name, { p_company: getAccess()?.companyId, ...args });
    if (error) throw new Error(error.message || 'Could not save');
    // days that moved with a hidden rig, and the rigs in use: their dates can change with it (SQL 0064)
    const { others, ...rig } = data || {};
    delete rig.days; delete rig.got;
    applyRig(rig);
    (others || []).forEach((r) => applyRig(r));
    window.dispatchEvent(new CustomEvent('drillrig:vehicles-changed'));
    syncNow();
    return data;
}

/** "2 bits, 1 hammer, 4 staff": what is still on a rig, so nothing in use is hidden with it by mistake. */
export function stillOnRig(rigId) {
    const of = (key) => (storage.getList(key) || []).filter((x) => x && !x.deleted && x.rigId === rigId);
    const tools = of(STORAGE_KEYS.tools).filter((t) => !['finished', 'sold'].includes(t.status || 'active'));
    const count = (n, one, many = `${one}s`) => (n ? `${n} ${n === 1 ? one : many}` : '');
    return [
        count(tools.filter((t) => t.tool === 'bit').length, 'bit'), count(tools.filter((t) => t.tool === 'hammer').length, 'hammer'),
        count(of(STORAGE_KEYS.workers).filter((w) => w.status !== 'left').length, 'staff', 'staff')
    ].filter(Boolean).join(', ');
}

const money = (n) => `₹${n % 1 ? n.toFixed(2) : n.toLocaleString('en-IN')}`;
/** Its own days are counted again when a rig moves up to the place, and the price, of the rig before it. */
const turns = (r) => !!r && r.own !== r.owns;

/**
 * What the popup says about the plan: { move (days that go), head, line, note, pays }. Pure.
 * q = the answer of drillrig_hide_check, to = the rig that gets the days (one of q.rigs).
 */
export function hideWords(name, q, to) {
    const days = Number(q?.days) || 0;
    const waits = Number(q?.pending) > 0;
    if (days > 0 && q.from) return { move: 0, head: `${name} has ${daysText(days, 'paid ')} left`, line: `They stay on ${name}. Its days already moved 3 times in 30 days.`, note: `Hide it on ${dayLabel(q.from)} or later and they move.` };
    const later = waits ? `A payment for ${name} is being checked. Its days go to ${to?.name} too.` : '';
    if (days > 0) return { move: days, head: `${name} has ${daysText(days, 'paid ')} left`, line: `They go to ${to?.name}`, note: [later, Number(q.free) > 0 ? `Its ${daysText(Number(q.free), 'free ')} stay on ${name}.` : ''].filter(Boolean).join(' ') };
    return waits ? { move: 0, pays: true, head: `A payment for ${name} is being checked`, line: `Its days go to ${to?.name}`, note: '' } : { move: 0, head: '', line: '', note: '' };
}

/**
 * "Why 57 days and not 96?" (boards 11B, 11C, 17): each place has its own price, so the same money is not the same count of days.
 * null when all rigs cost the same, or nothing changes. Pure. Returns { title, rows: [[name, how, result]], end }.
 */
export function whyWords(rig, q, to) {
    const p = q?.price;
    if (!p?.steps?.length || !to) return null;
    const month = (step) => p.steps[Math.min(step, p.steps.length) - 1] * (p.half ? 0.5 : 1); // what this owner really pays
    const rigs = q.rigs || [];
    const moved = rigs.filter(turns); // rigs on another place after this
    const move = q.from ? 0 : Number(q.days) || 0;
    const only = rigs.length === 1;
    const half = p.half ? ' These are your first year prices, half of the full price.' : '';
    const costs = moved.length > 1 ? `${moved.map((r) => r.name).join(', ')} move up one place, and a higher place costs more.`
        : moved.length ? `${moved[0].name} is your ${only ? 'only' : placeWord(moved[0].step)} rig then, so it costs ${money(month(moved[0].step))} a month${only ? ' like a first rig' : ''}.` : '';
    const own = (r) => [`${r.name} ${r === to && move ? 'had its own days' : 'has its own days'}`, `${daysText(r.own)} at ${money(month(r.was))} are, at ${money(month(r.step))}`, daysText(r.owns)];
    const others = moved.filter((r) => r !== to).map(own);
    if (turns(to) || !move) {
        if (!moved.length) return null;
        return { title: move ? `Why ${daysText(to.gets + to.owns - to.own)} more and not ${to.gets}?` : `Why ${moved.length > 1 ? 'fewer days' : `${daysText(moved[0].own - moved[0].owns)} less`}?`,
            rows: [move ? [`${rig.name} gives all its days`, `${daysText(move)} at ${money(month(q.step))} a month`, daysText(to.gets)] : null, turns(to) ? own(to) : null, move ? [`${to.name} then has`, '', daysText(to.gets + to.owns)] : null, ...others].filter(Boolean),
            end: `You lose no money. ${costs}${half}` };
    }
    const worth = money(Math.round((move * month(q.step)) / 30));
    if (to.gets === move && !others.length) return null;
    return { title: to.gets === move ? 'Why fewer days on the other rigs?' : `Why ${daysText(to.gets)} and not ${move}?`,
        rows: [...(to.gets === move ? [] : [[`${rig.name}, your ${placeWord(q.step)} rig`, `${daysText(move)} at ${money(month(q.step))} a month`, worth], [`${to.name}, your ${placeWord(to.step)} rig`, `${money(month(to.step))} a month, so ${worth} is`, daysText(to.gets)]]), ...others],
        end: `You lose no money. All of the ${worth} goes to ${to.name}.${costs ? ` ${costs}` : ''}${half}` };
}

/** After "Show again". */
export function shownText(name, r) {
    if (Number(r?.days) > 0) return `${name} is back with its ${daysText(Number(r.days), 'paid ')}.`;
    return r?.active === false ? `${name} is back. Its plan has ended: renew to make bills on it.` : `${name} is back. It has its own plan again.`;
}

const endText = ({ till, own }, now = Date.now()) => { const e = Date.parse(till || '') || 0; return e <= now ? `Ended ${dayLabel(e)}` : `${isEarlyAccess(now) && e <= EARLY_END ? 'Free' : own > 0 ? 'Paid' : 'Plan'} till ${dayLabel(e)}`; };

const thenText = (r, end = r.then, n = r.gets + r.owns - r.own) => `Then till ${dayLabel(end)}, ${daysText(Math.abs(n))} ${n < 0 ? 'less' : 'more'}`;

/** Hide a rig: asks first, in plain words. */
export function hideRig(app, rig, { onDone = null } = {}) {
    if (!canAddRig()) return;
    if (visibleRigs().length < 2) { app?.showToast?.('This is your only rig. Add another rig before hiding it.'); return; }
    const on = stillOnRig(rig.id);
    let q = null; let to = null; let failed = ''; let busy = false; let closed = false;
    const sheet = openSheet({ title: `Hide ${rig.name}?`, sub: 'Its bills and work stay safe', ic: 'rig', onClose: () => { closed = true; } });

    async function hide() {
        if (busy) return;
        busy = true; paint();
        const w = hideWords(rig.name, q, to);
        try {
            const done = await rigRpc('drillrig_archive_rig', { p_rig: rig.id, p_archived: true, ...(to && (w.move || w.pays) ? { p_to: to.id } : {}) });
            app?.showToast?.(w.move ? `${rig.name} is hidden. ${to.name} got ${daysText(done?.got || to.gets, 'paid ')}.` : `${rig.name} is hidden. Its bills stay in the bill book.`);
            if (!closed) sheet.close();
            onDone?.();
        } catch (err) { busy = false; paint(); sheet.say(err.message); }
    }
    function paint() {
        const w = hideWords(rig.name, q, to);
        const short = rig.name.length <= 13; // a lorry number does not fit in the button with the days
        const gets = w.move || w.pays;
        const many = (q?.rigs || []).length > 1;
        const why = whyWords(rig, q, to);
        const others = (q?.rigs || []).filter((r) => turns(r) && !(gets && r === to)); // rigs that get nothing, but their own days change
        const plan = [
            w.head ? el('div', { class: 'hd-row' }, [rigSlot('hd-ic', rig, 48), el('span', { class: 'hd-t' }, [el('strong', { text: w.head }), el('small', { text: w.line })])]) : null,
            gets ? el('div', { class: 'hd-row', id: 'hdTo' }, [rigSlot('hd-ic', to.id, 48),
                el('span', { class: 'hd-t' }, [el('strong', { text: to.name }), el('small', { text: endText(to) }), w.move || turns(to) ? el('b', { text: thenText(to) }) : null]),
                many ? el('button', { type: 'button', class: 'tt-btn is-soft', id: 'hdChange', 'aria-label': 'Change the rig that gets the days', onclick: () => pickRig('Which rig gets the days?', q.rigs.map((r) => ({ key: r.id, label: r.name, sub: endText(r) })), to.id, (id) => { to = q.rigs.find((r) => r.id === id); paint(); }) }, [el('span', { text: 'Change' }), icon('chevron-down')]) : null]) : null,
            ...others.map((r) => el('div', { class: 'hd-row hd-other' }, [rigSlot('hd-ic', r.id, 48), el('span', { class: 'hd-t' }, [el('strong', { text: r.name }), el('small', { text: endText(r) }), el('b', { text: thenText(r, r.after, r.owns - r.own) })])]))
        ].filter(Boolean);
        sheet.body.replaceChildren(...[
            failed ? el('div', { class: 'tt-card hd-card' }, [el('p', { class: 'tt-hint', text: failed }), btn('Try again', { ic: 'refresh-cw', cls: 'tt-wide', onclick: load })])
                : !q ? el('div', { class: 'tt-card hd-card' }, [el('p', { class: 'tt-hint', role: 'status', text: 'Checking its plan…' })])
                : plan.length ? el('div', { class: 'tt-card hd-card', id: 'hdDays' }, [...plan, w.note ? el('p', { class: 'tt-hint', text: w.note }) : null]) : null,
            why ? el('div', { class: 'tt-card hd-card hd-why', id: 'hdWhy' }, [el('h3', { text: why.title }),
                ...why.rows.map(([name, how, result]) => el('div', { class: 'hd-row' }, [el('span', { class: 'hd-t' }, [el('strong', { text: name }), how ? el('small', { text: how }) : null]), el('b', { text: result })])),
                el('p', { text: why.end })]) : null,
            el('div', { class: 'tt-card hd-card' }, [
                el('p', { class: 'tt-hint', text: 'No new bills on it, and it is not counted in your plan. A manager who is only on this rig needs another rig to make bills.' }),
                on ? el('p', { class: 'tt-hint is-warn', text: `Still on it: ${on}. Move them to another rig first if you use them.` }) : null
            ]),
            btn(busy ? 'Hiding…' : w.move ? `Hide ${short ? `${rig.name} ` : ''}and move ${turns(to) ? 'its days' : daysText(to.gets)}` : `Hide ${short ? rig.name : 'this rig'}`, { kind: 'pri', cls: 'tt-wide hd-go', onclick: hide, disabled: busy || !q }),
            btn(`Keep ${short ? rig.name : 'it'}`, { cls: 'tt-wide hd-keep', onclick: () => sheet.close(), disabled: busy }),
            el('p', { class: 'hd-foot', text: w.move ? `Show ${short ? rig.name : 'it'} again and its unused days come back.` : 'You can show it again any time. One rig always stays.' })
        ].filter(Boolean));
        paintIcons();
    }
    async function load() {
        failed = ''; q = null; paint();
        try {
            if (offline()) throw new Error(OFFLINE);
            const sb = await getSupabase();
            const { data, error } = await sb.rpc('drillrig_hide_check', { p_company: getAccess()?.companyId, p_rig: rig.id });
            if (error) throw new Error(/fetch|network/i.test(error.message || '') ? OFFLINE : error.message || 'Could not check the plan');
            q = data || {};
            to = (q.rigs || []).find((r) => r.id === q.to) || (q.rigs || [])[0] || null;
        } catch (err) { failed = err.message; }
        if (!closed) paint();
    }
    load();
    return sheet;
}
