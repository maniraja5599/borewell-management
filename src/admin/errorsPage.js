// "App errors" (owner, 23 Dec 2026; server: supabase/drillrig/0049): what broke on people's phones, how many
// people, which page and version. "Fixed" moves it to Closed for 30 days, with Undo (0076); if it comes again it is listed again.
import { APP_VERSION } from '../config/version.js';
export const PAGES = { home: 'Home', bill: 'New Bill', history: 'Bills', customers: 'Customers', rates: 'Rates', expenses: 'Expenses', brand: 'Menu', signin: 'Sign-in page', front: 'Front page' };
export const pageName = (p) => PAGES[p] || p || 'Opening the app';
const OS = { android: 'Android', ios: 'iPhone', windows: 'Windows', mac: 'Mac', linux: 'Linux', other: 'Other' };
const osText = (l) => (l || []).map((o) => OS[o] || o).join(', ');
/** Seen in the last 3 days = still happening (pure). */
export const isNew = (x, now = Date.now()) => now - Date.parse(x.last_at) < 3 * 864e5;
const s = (n, one, many = `${one}s`) => `${n} ${Number(n) === 1 ? one : many}`;
/** All the words for whoever fixes it (pure). */
export const errorText = (x) => [`DrillRig error: ${x.message}`, `Page: ${pageName(x.page)}`, `Place: ${x.place || 'not known'}`, `Version: ${x.version || 'not known'}`, `Phones: ${osText(x.os) || 'not known'}`,
    `${s(x.people, 'person', 'people')}, ${s(x.times, 'time')}. First ${String(x.first_at).slice(0, 10)}, last ${String(x.last_at).slice(0, 10)}.`].join('\n');

export function createErrorsUi({ h, body, cachedRpc, write, toast, rowsOf, rowItem, openSheet, closeSheet, kv, sureButton, go, num, when, isMissing, openBusiness }) {
    async function errors() {
        let list;
        try { list = await cachedRpc('drillrig_admin_errors'); }
        catch (e) {
            if (!isMissing(e) && !/drillrig_admin_errors/.test(e?.message || '')) throw e;
            body.replaceChildren(h('div', { class: 'card empty' }, [h('strong', { text: 'App errors are not installed on the server yet' }),
                h('p', { class: 'note', text: 'Run supabase/drillrig/0049_app_errors.sql in the Supabase SQL editor, then tap Refresh.' })]));
            return;
        }
        list = list || [];
        let closed = [];
        try { closed = await cachedRpc('drillrig_admin_errors_closed') || []; } catch (e) { if (!isMissing(e)) throw e; } // before 0076
        const fixed = async (sig) => {
            try { await write('drillrig_admin_fixed_in', { p_sig: sig, p_version: APP_VERSION }); if (sig) closeSheet(); toast(sig ? 'Moved to Closed. Undo is there for 30 days.' : 'All moved to Closed. Undo is there for 30 days.'); go('errors'); }
            catch (e) { toast(e.message); }
        };
        const undo = async (sig) => {
            try { const n = await write('drillrig_admin_error_undo', { p_sig: sig }); closeSheet(); toast(n ? 'Back on the list.' : 'It is not in Closed any more.'); go('errors'); }
            catch (e) { toast(e.message); }
        };
        const openClosed = (x) => {
            const sheet = openSheet({ mono: 'check', title: pageName(x.page), sub: `Closed ${when(x.closed_at)}` });
            sheet.append(h('p', { class: 'er-msg', text: x.message }),
                kv([['Page', pageName(x.page)], ['Place in the code', x.place || 'Not known'], ['App version', x.version || 'Not known'], ...(x.fixed_in ? [['Fixed in', x.fixed_in]] : []), ['Phones', osText(x.os) || 'Not known'], ['How often', `${s(num(x.people), 'person', 'people')}, ${s(num(x.times), 'time')}`], ['First time', when(x.first_at)], ['Last time', when(x.last_at)]]),
                h('div', { class: 'er-acts' }, [h('button', { type: 'button', class: 'btn primary', text: 'Undo, put it back', onclick: (e) => { e.currentTarget.disabled = true; undo(x.sig); } })]),
                ...(x.back ? [h('p', { class: 'note', text: 'It came again after you closed it: it is on the list above too. Undo joins the two.' })] : []));
        };
        const open = (x) => {
            const copy = h('button', { type: 'button', class: 'btn primary', text: 'Copy for fixing', onclick: async () => { try { await navigator.clipboard.writeText(errorText(x)); toast('Copied.'); } catch { toast('This browser did not allow copying.'); } } });
            const sheet = openSheet({ mono: 'wrench', title: pageName(x.page), sub: `${s(num(x.people), 'person', 'people')} · ${s(num(x.times), 'time')}` });
            sheet.append(h('p', { class: 'er-msg', text: x.message }),
                kv([['Page', pageName(x.page)], ['Place in the code', x.place || 'Not known'], ['App version', x.version || 'Not known'], ...(x.old ? [['Fixed in', x.fixed_in]] : []), ['Phones', osText(x.os) || 'Not known'], ['First time', when(x.first_at)], ['Last time', when(x.last_at)]]),
                h('div', { class: 'er-acts' }, [copy, sureButton('Fixed, take it off', () => fixed(x.sig), 'btn')]),
                h('h3', { text: 'Who had it' }),
                rowsOf((x.who || []).map((w) => rowItem({ name: w.name, title: w.name, sub: [osText(w.os ? [w.os] : []), w.version ? `v${w.version}` : ''].filter(Boolean).join(' · '), meta: `${s(num(w.times), 'time')} · last ${when(w.last_at)}`, onOpen: () => { if (w.company_id && openBusiness) { closeSheet(); openBusiness(w.company_id); } } })), 'Nobody'));
        };
        const now = list.filter((x) => isNew(x)); const old = list.filter((x) => !isNew(x));
        const row = (x) => rowItem({ mono: 'wrench', title: x.message, tag: h('span', { class: `chip ${Number(x.people) > 1 && !x.old ? 'warn' : ''}`, text: x.old ? 'Fixed, old version' : s(num(x.people), 'person', 'people') }),
            sub: `${pageName(x.page)}${x.version ? ` · v${x.version}` : ''}`, meta: `${s(num(x.times), 'time')} · last ${when(x.last_at)}`, onOpen: () => open(x) });
        const card = (title, rows, empty) => h('div', { class: 'card' }, [h('div', { class: 'card-head' }, [h('h2', { text: title })]), rowsOf(rows.map(row), empty)]);
        const closedRow = (x) => rowItem({ mono: 'check', title: x.message, tag: h('span', { class: `chip ${x.back ? 'warn' : ''}`, text: x.back ? 'Came again' : 'Closed' }),
            sub: `${pageName(x.page)}${x.version ? ` · v${x.version}` : ''}`, meta: `closed ${when(x.closed_at)}`, onOpen: () => openClosed(x) });
        body.replaceChildren(...[
            card('Last 3 days', now, 'No errors. All good.'),
            old.length ? card('Older', old, '') : null,
            h('p', { class: 'note', text: 'Only the error, page, app version and kind of phone come here. No customer, no amount, nothing typed. Older than 60 days goes by itself. Tap Fixed when the new version is live: the people who had it badly are told once, on that version.' }),
            list.length ? sureButton('All fixed, clear the list', () => fixed('')) : null,
            closed.length ? h('div', { class: 'card', id: 'erClosed' }, [h('div', { class: 'card-head' }, [h('h2', { text: 'Closed, last 30 days' })]), rowsOf(closed.map(closedRow), '')]) : null
        ].filter(Boolean));
    }
    return { errors };
}
