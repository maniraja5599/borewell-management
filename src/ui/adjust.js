// Adjust (owner, 29 Dec 2026): the app says one number, the rig has another. ONE popup for every such thing:
// diesel tank, casing pipes, other items, feet of a bit or hammer, cash in hand.
//   App says | Really there → how much less or more → Why? (needed) → Save → "Saved: 152 L → 120 L" with Undo.
// The caller says what it reads and what a save writes; nothing is stored here. The rules: adjustMath.js.
import { currentUser } from '../cloud/access.js';
import { el, btn, input, openSheet } from './sheet.js';
import { adjustState, r1, whyNote } from './adjustMath.js';

/** Who made the change, for the entry: { id, name } (nothing on a phone that is not signed in). */
export const adjustedBy = () => { const u = currentUser(); return u?.id ? { by: { id: u.id, name: String(u.name || '').slice(0, 80) } } : {}; };

/**
 * o = {
 *   title, sub, ic, id,
 *   sizes: [{ key, label }] (7" / 10"), size: the one to start with,
 *   money: true (rupees: commas and the amount in words),
 *   read(size) → what the app says now (null = not known yet), max, step, decimal,
 *   text(n) → "152 L", pack: { of, one, many } (kept in feet, counted in pipes),
 *   ask, look, note, why: ['Leak or spill', …],
 *   save(real, { was, diff, why, note, size }) → { error } or { undo() → true when it is taken back }
 * }
 */
export function openAdjust(o) {
    const sheet = openSheet({ title: o.title, sub: o.sub || '', ic: o.ic, onClose: () => { for (const ev of EVENTS) window.removeEventListener(ev, again); o.onClose?.(); } });
    let size = o.size ?? o.sizes?.[0]?.key ?? null;
    let loose = false; // feet in place of pipes
    let why = '';
    let done = null; // { text, undo }
    const id = o.id || 'adj';
    const real = input(`${id}Real`, { type: 'number', inputmode: o.decimal || o.pack ? 'decimal' : 'numeric', min: '0', step: 'any', class: 'adj-in', 'data-money': o.money ? '1' : null });
    const note = input(`${id}Note`, { type: 'text', maxlength: '120', placeholder: 'Note (optional)', 'aria-label': 'Note' });
    const pack = () => (o.pack && !loose ? o.pack : null);
    const state = () => adjustState({ was: o.read(size), typed: real.value, pack: pack(), max: o.max, whole: !o.decimal && !o.pack });
    /** "12 pipes", with loose feet "12 pipes + 10 ft". */
    const words = (n) => {
        if (!o.pack || loose) return o.text(n);
        const p = Math.floor(Math.max(0, n) / o.pack.of);
        const rest = r1(Math.max(0, n) - p * o.pack.of);
        return n < 0 ? o.text(n) : `${p.toLocaleString('en-IN')} ${p === 1 ? o.pack.one : o.pack.many}${rest ? ` + ${o.text(rest)}` : ''}`;
    };

    const says = el('strong');
    const saysSub = el('small');
    const diff = el('p', { class: 'adj-df', role: 'status' });
    const whyRow = el('div', { class: 'adj-why', role: 'group', 'aria-label': 'Why?' });
    const whyLab = el('div', { class: 'sh-lab', text: 'WHY?' });
    const go = btn('Save', { kind: 'pri', cls: 'tt-wide adj-save', onclick: save });
    const ok = el('div', { class: 'adj-ok', role: 'status', hidden: true });
    const unit = el('small', { class: 'adj-unit' });
    const swap = o.pack ? el('button', { type: 'button', class: 'adj-swap', onclick: () => { loose = !loose; start(); } }) : null;
    const sizeRow = o.sizes?.length > 1 ? el('div', { class: 'adj-why', role: 'group', 'aria-label': 'Which one' }, o.sizes.map((s) => el('button', { type: 'button', 'data-size': s.key, text: s.label, onclick: () => { if (s.key === size) return; size = s.key; why = ''; done = null; start(); } }))) : null;

    /** The box starts with what the app says: − or + for a small change, or type over it. */
    function start() {
        const was = o.read(size);
        const p = pack();
        real.value = was === null ? '' : String(p ? Math.floor(Math.max(0, was) / p.of) : Math.max(0, r1(was)));
        paint();
    }
    function paint() {
        const s = state();
        says.textContent = s.was === null ? 'Not known' : words(s.was);
        saysSub.textContent = pack() && s.was !== null && s.was >= 0 ? o.text(s.was) : '';
        unit.textContent = pack() ? pack().many : o.unit || '';
        if (swap) swap.textContent = loose ? `Count in ${o.pack.many}` : 'Type in feet';
        diff.className = `adj-df${s.diff < 0 ? ' is-less' : s.diff > 0 ? ' is-more' : ''}`;
        const gap = s.diff ? (pack() && Math.abs(s.diff) % pack().of === 0 ? words(Math.abs(s.diff)) : o.text(Math.abs(s.diff))) : '';
        diff.textContent = s.kind === 'empty' ? 'Type the real number' : s.kind === 'first' ? 'The count starts from this number' : s.diff ? `${gap} ${s.diff < 0 ? 'less' : 'more'} than the app says` : 'Same as the app. Nothing to change.';
        const ask = s.kind === 'change';
        whyRow.hidden = whyLab.hidden = !ask;
        for (const b of whyRow.children) b.setAttribute('aria-pressed', String(b.textContent === why));
        for (const b of sizeRow?.children || []) b.setAttribute('aria-pressed', String(b.dataset.size === size));
        note.hidden = !ask && s.kind !== 'first';
        const ready = s.kind === 'first' || (ask && why);
        go.disabled = !ready;
        go.querySelector('span:last-child').textContent = ask && !why ? 'Choose why' : ready ? `Save ${words(s.real)}` : 'Save';
        ok.hidden = !done;
        if (done) ok.replaceChildren(el('span', { text: done.text }), el('button', { type: 'button', text: 'Undo', onclick: undo }));
    }
    function save() {
        const s = state();
        if (s.kind !== 'first' && !(s.kind === 'change' && why)) return;
        const said = s.kind === 'change' ? why : '';
        const res = o.save(s.real, { was: s.was, diff: s.diff, why: said, note: whyNote(said, note.value), size });
        if (res?.error) { sheet.say(res.error); return; }
        sheet.say('');
        done = { text: `Saved: ${s.was === null ? '' : `${words(s.was)} → `}${words(s.real)}.${said ? ` ${said}.` : ''} Today, by you.`, undo: res?.undo || null };
        why = '';
        note.value = '';
        start();
    }
    function undo() {
        const back = done?.undo;
        done = null;
        if (back && back() !== false) sheet.say('Taken back. The old number is there again.', true);
        start();
    }
    const move = (n) => { const v = real.value === '' ? 0 : Number(real.value) || 0; real.value = String(Math.min(o.max, Math.max(0, r1(v + n * (pack() ? 1 : o.step || 1))))); done = null; paint(); };
    /** The number changed under this popup (another phone, a new bill): show the new one, keep what was typed. */
    const again = () => { if (document.activeElement === real || real.value !== '') paint(); else start(); };

    whyRow.append(...o.why.map((t) => el('button', { type: 'button', text: t, onclick: () => { why = t; paint(); } })));
    real.addEventListener('input', () => { done = null; sheet.say(''); paint(); });
    real.addEventListener('focus', () => real.select?.());
    sheet.body.classList.add('adj');
    sheet.body.replaceChildren(...[
        sizeRow,
        el('p', { class: 'adj-ask', text: o.ask }),
        el('div', { class: 'adj-two' }, [
            el('div', {}, [el('span', { text: 'App says' }), says, saysSub]),
            el('div', { class: 'is-real' }, [el('label', { for: real.id, text: 'Really there' }), el('div', { class: 'adj-inrow' }, [real, unit]), o.money ? el('small', { class: 'mb-words', 'data-words-for': real.id }) : null].filter(Boolean))
        ]),
        el('div', { class: 'adj-pm' }, [
            el('button', { type: 'button', 'aria-label': 'Less', text: '−', onclick: () => move(-1) }),
            el('button', { type: 'button', 'aria-label': 'More', text: '+', onclick: () => move(1) })
        ]),
        diff,
        el('div', { class: 'adj-look' }, [el('small', { text: o.look }), swap].filter(Boolean)),
        whyLab, whyRow, note,
        el('p', { class: 'adj-note', text: o.note }),
        go, ok
    ].filter(Boolean));
    for (const ev of EVENTS) window.addEventListener(ev, again);
    start();
    return sheet;
}
const EVENTS = ['drillrig:stock-changed', 'drillrig:cash-changed', 'drillrig:vehicles-changed'];
