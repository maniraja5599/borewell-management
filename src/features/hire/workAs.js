// "What do you do?" (owner, 23 Dec 2026, canvas "DrillRig for agents" 1): asked once when a new business is made,
// changed later in Company profile. brand.workAs; nothing saved = "I own a rig", as every business before.
import { el, openSheet } from '../../ui/sheet.js';
import { slot3d } from '../../ui/icons3d.js';
import { workAs } from './hireStore.js';

export const WORK_AS = [
    { key: 'rig', ic: 'rig', label: 'I own a rig', sub: 'Bills, diesel, bits, staff and rig stock.' },
    { key: 'agent', ic: 'handshake', label: 'I am an agent', sub: 'I take bores, hire a rig and bill the party.' },
    { key: 'both', ic: 'support', label: 'Both', sub: 'I have my own rig and also hire other rigs.' }
];
export const workAsText = (app) => WORK_AS.find((w) => w.key === workAs(app)).label;

/** The three cards. onPick(key). */
export function workAsCards(value, onPick) {
    const box = el('div', { class: 'wa-cards', role: 'radiogroup', 'aria-label': 'What do you do?' });
    const paint = (now) => box.replaceChildren(...WORK_AS.map((w) => el('button', { type: 'button', role: 'radio', 'data-as': w.key, 'aria-checked': String(w.key === now), class: w.key === now ? 'is-on' : '', onclick: () => { paint(w.key); onPick(w.key); } }, [
        slot3d('wa-ic', w.ic, 40), el('span', {}, [el('strong', { text: w.label }), el('small', { text: w.sub })]), el('i', { 'aria-hidden': 'true' })
    ])));
    paint(value);
    return box;
}

export function saveWorkAs(app, key) {
    if (key === workAs(app)) return;
    app.saveCompany({ workAs: key });
    window.dispatchEvent(new CustomEvent('drillrig:work-as'));
}

export function openWorkAs(app) {
    let now = workAs(app);
    const sheet = openSheet({ title: 'What do you do?', sub: 'The app shows only what you need', ic: 'building-2', save: { onSave: () => { sheet.close(); saveWorkAs(app, now); app.showToast?.('✅ Saved'); } } });
    const kept = el('input', { type: 'hidden', value: now }); // so closing after a change asks "Save your changes?"
    sheet.body.append(workAsCards(now, (k) => { now = k; kept.value = k; kept.dispatchEvent(new Event('change', { bubbles: true })); }), kept,
        el('p', { class: 'lg-hint', text: 'Nothing is deleted. Your bills, stock and expenses stay, whatever you choose.' }));
    return sheet;
}
