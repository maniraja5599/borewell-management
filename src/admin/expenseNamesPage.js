// "Expense names" (owner, 24 Dec 2026, canvas D4; server: supabase/drillrig/0059): names people typed themselves in
// Expenses. No picture yet = first in the list. Choose one here and everyone who types that name gets it.
// Only the name and how many businesses, never an amount or who.
import { NAMES, PICTURES, artOf, isAuto, norm, sameName } from '../features/cash/expenseArt.js';

const labelOf = (ic) => PICTURES.find((p) => p.ic === ic)?.label || 'Own picture';
/** The names that are not ours: [{ name, key, n, ic, set (chosen here), theirs (chosen by them) }], without a picture first. (pure) */
export function typedNames({ names = [], pics = {} } = {}) {
    const by = new Map();
    for (const x of names) {
        const key = norm(x?.name);
        if (!key || sameName(x.name) || isAuto(key.replace(/ /g, '_'))) continue;
        const was = by.get(key); // "Sand-bags" and "sand bags" are one name
        by.set(key, was ? { ...was, n: Math.max(was.n, Number(x.n) || 0), theirs: was.theirs || x.ic || '' } : { name: x.name, key, n: Number(x.n) || 0, theirs: x.ic || '' });
    }
    return [...by.values()].map((x) => ({ ...x, set: pics[x.key] || '', ic: artOf({ label: x.name }, pics) }))
        .sort((a, b) => Boolean(a.ic) - Boolean(b.ic) || b.n - a.n || a.name.localeCompare(b.name));
}

export function createExpenseNamesUi({ h, body, cachedRpc, write, toast, slot3d, rowsOf, rowItem, openSheet, closeSheet, go, num, isMissing }) {
    async function expenseNames() {
        let d;
        try { d = await cachedRpc('drillrig_admin_expense_names'); }
        catch (e) {
            if (!isMissing(e) && !/drillrig_admin_expense_names/.test(e?.message || '')) throw e;
            body.replaceChildren(h('div', { class: 'card empty' }, [h('strong', { text: 'Expense names are not installed on the server yet' }),
                h('p', { class: 'note', text: 'Run supabase/drillrig/0059_expense_names.sql in the Supabase SQL editor, then tap Refresh.' })]));
            return;
        }
        const list = typedNames(d || {});
        const biz = (n) => `${num(n)} ${n === 1 ? 'business' : 'businesses'}`;
        const save = async (x, ic) => {
            try { await write('drillrig_admin_set_expense_pic', { p_name: x.key, p_pic: ic }); closeSheet(); toast(ic ? 'Saved. Everyone gets it within a day.' : 'Taken away.'); go('expnames'); }
            catch (e) { toast(e.message); }
        };
        const open = (x) => {
            const sheet = openSheet({ title: x.name, sub: `${biz(x.n)}. Tap the picture for this name.` });
            sheet.append(h('div', { class: 'en-pics' }, PICTURES.map((p) => h('button', { type: 'button', class: p.ic === x.ic ? 'on' : '', 'aria-pressed': String(p.ic === x.ic), 'data-pic': p.ic, onclick: () => save(x, p.ic) }, [slot3d('', p.ic, 34), h('span', { text: p.label })]))),
                x.set ? h('button', { type: 'button', class: 'btn', text: 'Take this picture away', onclick: () => save(x, '') }) : '');
        };
        const row = (x) => rowItem({ mono: x.ic || null, name: x.name, title: x.name, sub: biz(x.n),
            tag: h('span', { class: `chip ${x.ic ? '' : 'warn'}`, text: !x.ic ? 'No picture yet' : x.set ? labelOf(x.ic) : `${labelOf(x.ic)}, by itself` }),
            meta: x.theirs && x.theirs !== x.ic ? `They chose: ${labelOf(x.theirs)}` : '', onOpen: () => open(x) });
        const none = list.filter((x) => !x.ic); const has = list.filter((x) => x.ic);
        const card = (title, rows, empty) => h('div', { class: 'card' }, [h('div', { class: 'card-head' }, [h('h2', { text: title })]), rowsOf(rows.map(row), empty)]);
        body.replaceChildren(card('No picture yet', none, 'Every name has a picture.'), card('With a picture', has, 'Nobody typed a name of their own yet.'),
            h('p', { class: 'note', text: `What users typed themselves; ${num(NAMES.length)} names are ready in the app and not listed here. Only the name and how many businesses, never an amount.` }));
    }
    return { expenseNames };
}
