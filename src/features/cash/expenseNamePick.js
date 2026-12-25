// "What did you spend on?" (owner, 24 Dec 2026, canvas D1 and D2). All names with their pictures, group by group; type
// two letters and only what fits stays. A name that is not there: its picture comes by itself, or tap another one, Save.
// A person's name or "driver", "salary" … asks first: that money belongs to Staff, or the salary comes out wrong.
//   openNamePick(app, { title, sub, start, make (only make a new name), onPick(name), onPerson({ worker }) })
// openNameEdit / openNames: the owner's list (canvas D3).
import { can, isOwnerOrLocal } from '../../cloud/access.js';
import { el, btn, input, label, openSheet } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { readWorkers } from '../workers/workersUI.js';
import { isActive } from '../workers/attendanceMath.js';
import { GROUPS, PICTURES, artOf, personIn } from './expenseArt.js';
import { exactName, findNames, groupedNames } from './expenseNames.js';
import { keepName, learned, namePic, readNames } from './expenseStore.js';

const nice = (s) => { const t = String(s || '').replace(/\s+/g, ' ').trim().slice(0, 40); return t ? t[0].toUpperCase() + t.slice(1) : ''; };
/** One picture with its name under it. */
export const nameTile = (n, onclick, on = false) => el('button', { type: 'button', class: `ex-t${on ? ' is-on' : ''}`, 'data-name': n.key, 'aria-pressed': String(on), onclick }, [namePic(n, 32), el('span', { text: n.label })]);
const grid = (kids) => el('div', { class: 'ex-grid' }, kids);

/** All pictures to choose from. onPick('x-tea'). */
function picGrid(now, onPick) {
    const box = grid(PICTURES.map((p) => el('button', { type: 'button', class: `ex-t is-only${p.ic === now ? ' is-on' : ''}`, 'data-pic': p.ic, 'aria-label': `Picture: ${p.label}`, 'aria-pressed': String(p.ic === now), onclick: () => {
        box.querySelectorAll('.ex-t').forEach((b) => { const on = b.dataset.pic === p.ic; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); });
        onPick(p.ic);
    } }, [namePic(p, 34)])));
    return box;
}

export function openNamePick(app, { title = 'What was it for?', sub = 'Tap a picture, or type', start = '', make = false, onPick, onPerson } = {}) {
    const sheet = openSheet({ title, sub, ic: 'x-more' });
    sheet.body.closest('.tt-sheet')?.classList.add('is-names');
    const names = readNames(app).filter((n) => !n.off);
    const staff = can('workers') ? readWorkers().filter((w) => w && isActive(w)) : [];
    const box = input('exName', { type: 'text', maxlength: '40', placeholder: 'Type here: tea, welding …', value: start, 'aria-label': 'What did you spend on?', enterkeyhint: 'done' });
    const list = el('div', { class: 'ex-names' });
    let pic = ''; // tapped by hand
    let notPerson = ''; // "No, keep it as an expense" was said for this text
    const choose = (n) => { sheet.close(); onPick?.(n); };

    function save() {
        const text = nice(box.value);
        const r = keepName(app, { label: text, ic: pic });
        if (r.error) { sheet.say(r.error); return; }
        choose(r.name);
    }
    function newCard(text) {
        const now = { label: text, ic: artOf({ label: text, ic: pic }, learned()) };
        const show = el('div', { class: 'ex-new' });
        const paint = () => show.replaceChildren(namePic(now, 54), el('span', {}, [el('strong', { text }), el('small', { text: now.ic ? 'This picture fits. Or tap another one.' : 'No picture yet. Tap one below, or save it: we make one.' })]));
        paint();
        return [show, btn(`Save “${text}”`, { kind: 'pri', ic: 'check', cls: 'ex-wide', onclick: save }), label('All pictures'), picGrid(now.ic, (ic) => { pic = ic; now.ic = ic; paint(); })];
    }
    function personCard(text, who) {
        const name = who.worker?.name || '';
        return [el('div', { class: 'ex-person' }, [
            el('div', { class: 'ex-new is-ask' }, [namePic({ ic: 'worker-helper' }, 54), el('span', {}, [el('strong', { text: 'Is this a person?' }), el('small', { text: 'Put money for staff under Staff. Then the salary at the month end is right.' })])]),
            btn(name ? `Give money to ${name}` : 'Give money to staff', { kind: 'pri', cls: 'ex-wide', onclick: () => { sheet.close(); onPerson(who); } }),
            btn('No, keep it as an expense', { cls: 'ex-wide', onclick: () => { notPerson = text; draw(); } })
        ])];
    }
    function draw() {
        const text = nice(box.value);
        const found = text && !make ? findNames(names, text) : [];
        const same = text ? exactName(names, text) : null;
        const who = text && onPerson && text !== notPerson && !same ? personIn(text, staff) : null;
        list.replaceChildren(...(!text
            ? (make ? [el('p', { class: 'tt-empty', text: 'Type the name. A picture comes by itself.' })] : groupedNames(names, GROUPS).flatMap((g) => [label(g.label), grid(g.names.map((n) => nameTile(n, () => choose(n))))]))
            : [
                found.length ? grid(found.slice(0, 15).map((n) => nameTile(n, () => choose(n), n === same))) : null,
                make && same ? el('p', { class: 'tt-empty', text: `${same.label} is already there.` }) : null,
                ...(same ? [] : who ? personCard(text, who) : newCard(text))
            ].filter(Boolean)));
        paintIcons();
    }
    box.addEventListener('input', () => { pic = ''; draw(); });
    box.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const same = exactName(names, box.value);
        if (same && !make) choose(same); else box.blur();
    });
    sheet.body.append(el('label', { class: 'ex-ask', for: 'exName' }, [el('span', { text: 'What did you spend on?' }), box]), list);
    draw();
    if (make) setTimeout(() => box.focus(), 80);
    return sheet;
}

/** Rename, another picture, take it off the list. The owner only. */
function openNameEdit(app, n, onDone) {
    let pic = n.pic;
    const box = input('exNameEdit', { type: 'text', maxlength: '40', value: n.label });
    const keep = (more) => {
        const r = keepName(app, { key: n.key, label: nice(box.value), ic: pic, ...more });
        if (r.error) { sheet.say(r.error); return; }
        sheet.close();
        onDone();
    };
    const sheet = openSheet({ title: n.label, sub: 'Name and picture', ic: n.ic || 'x-more', save: { onSave: () => keep() } });
    sheet.body.append(
        el('label', { class: 'ex-ask', for: 'exNameEdit' }, [el('span', { text: 'Name' }), box]),
        label('Picture'), picGrid(n.ic, (ic) => { pic = ic; }),
        el('small', { class: 'tt-hint', text: 'Old entries keep the name they were saved with.' }),
        ...(n.key === 'other' ? [] : [btn('Take it off the list', { cls: 'ex-wide', ic: 'eye-off', onclick: () => keep({ label: n.label, off: true }) })])
    );
    paintIcons();
}

/** "Expense names": what this company uses, most used first. */
export function openNames(app, onChange) {
    if (!isOwnerOrLocal()) return;
    const sheet = openSheet({ title: 'Expense names', sub: 'Most used come first by themselves', ic: 'x-more' });
    const done = () => { draw(); onChange?.(); };
    function draw() {
        const used = readNames(app).filter((n) => !n.off && (n.month || n.score || n.group === 'own')).sort((a, b) => b.month - a.month || b.score - a.score || a.label.localeCompare(b.label));
        const row = (n) => el('div', { class: 'ex-nr', 'data-name': n.key }, [
            namePic(n, 32),
            el('span', {}, [el('strong', { text: n.label }), el('small', { text: [n.month ? `${n.month} time${n.month === 1 ? '' : 's'} this month` : 'Not used this month', n.own ? 'your own' : '', n.ic ? '' : 'picture on the way'].filter(Boolean).join(', ') })]),
            el('button', { type: 'button', class: 'tt-icon-btn', 'aria-label': `Change ${n.label}`, onclick: () => openNameEdit(app, n, done) }, [icon('pencil')])
        ]);
        sheet.body.replaceChildren(...[
            used.length ? el('div', { class: 'tt-card ex-list' }, used.map(row)) : el('p', { class: 'tt-empty', text: 'Names come here when you add expenses.' }),
            btn('New expense name', { kind: 'pri', ic: 'plus', cls: 'ex-wide', onclick: () => openNamePick(app, { title: 'New expense', sub: 'A picture comes by itself', make: true, onPick: done }) })
        ]);
        paintIcons();
    }
    draw();
}
