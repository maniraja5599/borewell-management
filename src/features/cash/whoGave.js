// "Who gave the money?" (owner, 22 Dec 2026, canvas L2) — the one question for staff money and dealer
// payments. The owner / office staff enter for anyone; a manager's entry is always their own (the
// server refuses anything else), so they are not asked. One person only = no question.
// Who is offered: owners, office staff with the Expenses tick, and managers of the rig the money goes
// under (a manager never sees money of another rig, so their cash in hand would be wrong on their phone).
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { currentUser, getRole, visibleRigs } from '../../cloud/access.js';
import { teamNow, loadTeam } from '../../cloud/teamList.js';
import { el } from '../../ui/sheet.js';
import { slot3d } from '../../ui/icons3d.js';
import { LOCAL_HOLDER, cashBook, inr } from './cashMath.js';
import { billsAndAdvances } from '../bookings/bookingStore.js';

export const meNow = () => currentUser() || LOCAL_HOLDER;

/** [{ id, name, sub, me, pic }] who could have given money for this rig (null = Office); me first. */
export function givers(rigId, team = teamNow()) {
    const me = meNow();
    const role = getRole();
    const mine = { id: me.id, name: me.name || 'Me', sub: role === 'office' ? 'Office staff' : role === 'manager' ? 'Manager' : 'Owner', me: true, pic: 'worker-office' };
    if (role !== 'owner' && role !== 'office') return [mine];
    const rigName = (id) => visibleRigs().find((r) => r.id === id)?.name || '';
    const others = team.filter((p) => p.id !== me.id && (p.role === 'owner' || (p.role === 'office' && p.expenses) || (p.role === 'manager' && rigId && p.rigIds.includes(rigId))))
        .map((p) => ({ id: p.id, name: p.name, sub: p.role === 'owner' ? 'Owner' : p.role === 'office' ? 'Office staff' : ['Manager', rigName(rigId)].filter(Boolean).join(' · '), pic: p.role === 'manager' ? 'worker-operator' : 'worker-office' }));
    return [mine, ...others];
}

/**
 * The cards. Returns { el, who() → { id, name } } — el stays empty while there is only one person.
 * rig() gives the rig now (it can change with the form); call refresh() after it changed.
 */
export function whoGave({ rig = () => null, start = '', onChange } = {}) {
    const box = el('div', { class: 'lg-whobox' });
    let picked = start || meNow().id;
    const people = () => givers(rig() || null);
    const who = () => { const p = people().find((x) => x.id === picked) || people()[0]; return { id: p.id, name: p.me ? meNow().name : p.name, me: p.me === true }; };
    function paint() {
        const list = people();
        if (!list.some((p) => p.id === picked)) picked = list[0].id;
        box.hidden = list.length < 2;
        box.replaceChildren(...(list.length < 2 ? [] : [
            el('span', { class: 'lg-lab', text: 'Who gave the money?' }),
            el('div', { class: 'lg-who', role: 'radiogroup', 'aria-label': 'Who gave the money?' }, list.map((p) => el('button', {
                type: 'button', role: 'radio', 'aria-checked': String(p.id === picked), class: p.id === picked ? 'is-on' : '', 'data-id': p.id,
                onclick: () => { picked = p.id; paint(); onChange?.(); }
            }, [slot3d('', p.pic, 30), el('span', {}, [el('strong', { text: p.me ? `Me (${p.name})` : p.name }), el('small', { text: p.sub })])])))
        ]));
    }
    paint();
    // Names from the server when there is internet; the form is not rebuilt, so nothing typed is lost.
    const role = getRole();
    if (role === 'owner' || role === 'office') loadTeam().then(() => { if (box.isConnected || !box.parentNode) { paint(); onChange?.(); } });
    return { el: box, who, refresh: paint };
}

/** "₹2,000 goes out of Murugan's cash in hand (₹12,500 now)." ('' for UPI / bank). */
export function cashHint(app, { amount, paidBy, who, memo = new Map() }) {
    if (paidBy !== 'cash') return `Paid by ${paidBy === 'upi' ? 'UPI' : 'bank'}: nobody's cash in hand changes.`;
    // memo: the form asks on every key, the cash book is worked out once per person
    if (!memo.has(who.id)) memo.set(who.id, cashBook(storage.getList(STORAGE_KEYS.cash) || [], billsAndAdvances(app), who.id).balance);
    const n = Math.round(Number(amount) || 0);
    return `${n > 0 ? inr(n) : 'It'} goes out of ${who.me ? 'your' : `${who.name}'s`} cash in hand (${inr(memo.get(who.id))} now).`;
}
