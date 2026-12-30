// Hide a rig: it asks first, and says what happens to the plan: nothing (owner, 28 Dec 2026, SQL 0078). Its paid time waits for it or for a new lorry.
// Hidden = archived_at on the server; nothing is deleted, "Show again" (rigActions.js) brings it back.
import { getSupabase } from '../../cloud/auth.js';
import { applyRig, getAccess, visibleRigs } from '../../cloud/access.js';
import { syncNow } from '../../cloud/sync.js';
import { storage, STORAGE_KEYS } from '../../data/storage.js';
import { el, btn, openSheet } from '../../ui/sheet.js';
import { paintIcons } from '../../ui/icon.js';
import { dayLabel } from './rigPlan.js';
import { canAddRig } from './addRig.js';
import { KINDS, TOOL_KINDS, isKind } from '../tools/toolsMath.js';

const OFFLINE = 'No internet. Try again when the phone has signal.';
const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

/** Call the server, put the rig on screen, tell the open pages. */
export async function rigRpc(name, args) {
    if (offline()) throw new Error(OFFLINE);
    const sb = await getSupabase();
    const { data, error } = await sb.rpc(name, { p_company: getAccess()?.companyId, ...args });
    if (error) throw new Error(error.message || 'Could not save');
    const { others, days, got, took, ...rig } = data || {}; // others: a rig that is shown again can take the paid time of another hidden one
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
        ...TOOL_KINDS.map((k) => count(tools.filter((t) => isKind(t, k)).length, KINDS[k].one, KINDS[k].many)),
        count(of(STORAGE_KEYS.workers).filter((w) => w.status !== 'left').length, 'staff', 'staff')
    ].filter(Boolean).join(', ');
}

/**
 * What the popup says about the plan (one last date for all rigs, owner 28 Dec 2026): { title, lines, can: [what can be done till then], rule, next } or null when nothing is paid. Pure.
 * q = the answer of drillrig_hide_check.
 */
export function hideWords(name, q, now = Date.now()) {
    const checking = Number(q?.waits) > 0 ? `A payment for ${name} is being checked. What it pays for waits here too.` : '';
    if (!q?.till) return checking ? { title: 'Your plan does not change', lines: [checking], can: [], next: '' } : null;
    const till = dayLabel(q.till); const n = Number(q.paid) || 1;
    return { title: 'Your plan does not change', lines: [`${n === 1 ? 'This rig is' : `${n} rigs are`} paid till ${till}. Your other rigs get no more days, and no money comes back.`, checking].filter(Boolean),
        can: [`Show ${name} again, nothing to pay`, Date.parse(q.place_from || '') > now ? `Add a new lorry in its place from ${dayLabel(q.place_from)}, nothing to pay` : 'Add a new lorry in its place, nothing to pay'],
        rule: 'A paid place moves to another lorry once in 30 days.', next: 'You pay only for the rigs in use.' };
}

/** After "Show again". */
export const shownText = (name, r) => (r?.active === false ? `${name} is back. Pay for it to make bills on it.` : `${name} is back.`);

/** Hide a rig: asks first, in plain words. */
export function hideRig(app, rig, { onDone = null } = {}) {
    if (!canAddRig()) return;
    if (visibleRigs().length < 2) { app?.showToast?.('This is your only rig. Add another rig before hiding it.'); return; }
    const on = stillOnRig(rig.id);
    let q = null; let failed = ''; let busy = false; let closed = false;
    const sheet = openSheet({ title: `Hide ${rig.name}?`, sub: 'Its bills and work stay safe', ic: 'rig', onClose: () => { closed = true; } });
    const card = (title, kids, id) => el('div', { class: 'pb-card pb-pd', id }, [title ? el('h4', { text: title }) : null, ...kids]);

    async function hide() {
        if (busy) return;
        busy = true; paint();
        try {
            await rigRpc('drillrig_archive_rig', { p_rig: rig.id, p_archived: true });
            app?.showToast?.(`${rig.name} is hidden. Its bills stay in the bill book.`);
            if (!closed) sheet.close();
            onDone?.();
        } catch (err) { busy = false; paint(); sheet.say(err.message); }
    }
    function paint() {
        const w = hideWords(rig.name, q);
        const short = rig.name.length <= 20;
        sheet.body.replaceChildren(...[
            ...(failed ? [card('', [el('p', { text: failed }), btn('Try again', { ic: 'refresh-cw', cls: 'tt-wide', onclick: load })])]
                : !q ? [card('', [el('p', { role: 'status', text: 'Checking its plan…' })])]
                : w ? [card(w.title, w.lines.map((text) => el('p', { text })), 'hdPlan'),
                    w.can.length ? card(`Till ${dayLabel(q.till)} you can`, w.can.map((text) => el('div', { class: 'pb-ok' }, [el('i', { 'aria-hidden': 'true', text: '✓' }), el('span', { text })])).concat(el('p', { text: w.rule }))) : null,
                    w.next ? card('When you renew', [el('p', { text: w.next })]) : null] : []),
            card('On this rig', [el('p', { text: 'No new bills on it. A manager who is only on this rig needs another rig to make bills.' }),
                on ? el('p', { class: 'tt-hint is-warn', text: `Still on it: ${on}. Move them to another rig first if you use them.` }) : null]),
            btn(busy ? 'Hiding…' : `Hide ${short ? rig.name : 'this rig'}`, { kind: 'pri', cls: 'tt-wide hd-go', onclick: hide, disabled: busy || !q }),
            btn(`Keep ${short ? rig.name : 'it'}`, { cls: 'tt-wide hd-keep', onclick: () => sheet.close(), disabled: busy }),
            el('p', { class: 'hd-foot', text: 'You can show it again any time. One rig always stays.' })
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
        } catch (err) { failed = err.message; }
        if (!closed) paint();
    }
    load();
    return sheet;
}
