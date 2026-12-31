// "App errors" (owner, 23 Dec 2026; server: supabase/drillrig/0049): what broke on people's phones, how many
// people, which page and version, in plain words (30 Dec 2026). "Mark fixed" moves it to Closed for 30 days, with Undo (0076); if it comes again it is listed again.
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

/** An error in plain words: [picture, words, what they saw]. The real text stays in See details (pure). */
const PLAIN = [
    [/^Screen was stuck for 8/, 'clock', 'The screen stood still for 8 seconds or more'], [/^Screen was stuck/, 'clock', 'The screen stood still for 3 to 8 seconds'],
    [/^Popup: the page shows bright/, 'phone-user', 'The page behind a popup was bright'], [/^Popup is not at the bottom/, 'phone-user', 'A popup stood in the wrong place'],
    [/^Page is wider/, 'phone-user', 'The page was wider than the phone'], [/^App closed by itself/, 'phone-user', 'The app closed by itself'], [/^File is missing/, 'file-text', 'A picture or file of the app was missing'],
    [/quota|storage is full|disk/i, 'package', 'The phone had no space to save'], [/^(save|sync marks)\b/, 'receipt', 'Something was not saved'], [/^boot\b/, 'phone-user', 'The app did not open well'],
    [/\bpdf\b/i, 'file-text', 'The PDF did not open'], [/^ask\b|^my work ask/, 'message-circle', 'Chittu could not answer'], [/^start:? ?(\w+)/, 'wrench', (m) => `The ${m[1]} part did not start`]
];
export function plainError(message) {
    for (const [re, pic, words] of PLAIN) { const m = re.exec(String(message || '')); if (m) return [pic, typeof words === 'string' ? words : words(m)]; }
    return ['wrench', 'Something in the app broke'];
}
/** "After a tap on pdfBtn, on Bills" (pure). */
export const whereText = (x) => { const m = /after [A-Z]+#([\w-]+)/.exec(x.place || ''); const on = x.page ? `on ${pageName(x.page)}` : 'while opening the app'; return (m ? `After a tap on ${m[1]}, ${on}` : on).replace(/^./, (c) => c.toUpperCase()); };
/** Closed errors in two: some of the people still have the old version, and everybody has the new one. up = [{ sig, people, have }] (pure). */
export function splitClosed(closed, up) {
    const by = new Map((up || []).map((x) => [x.sig, x]));
    const all = closed.map((x) => ({ ...x, up: by.get(x.sig) || null }));
    const waits = (x) => x.up && Number(x.up.have) < Number(x.up.people);
    return { fixed: all.filter(waits), done: all.filter((x) => !waits(x)) };
}
const FIRST = 10;

export function createErrorsUi({ h, body, cachedRpc, write, toast, rowsOf, rowItem, openSheet, closeSheet, kv, sureButton, go, num, when, isMissing, openBusiness, slot3d, segmented }) {
    let tab = 'open';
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
        const soft = (p) => p.catch(() => null);
        const [shut, up, tell] = await Promise.all([soft(cachedRpc('drillrig_admin_errors_closed')), soft(cachedRpc('drillrig_admin_errors_updated')), soft(cachedRpc('drillrig_admin_alerts'))]); // before 0076, 0090, 0062
        const { fixed: waits, done } = splitClosed(Array.isArray(shut) ? shut : [], Array.isArray(up) ? up : null);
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
                rowsOf((x.who || []).map((w) => rowItem({ who: w.company_id || null, name: w.name, title: w.name, sub: [osText(w.os ? [w.os] : []), w.version ? `v${w.version}` : ''].filter(Boolean).join(' · '), meta: `${s(num(w.times), 'time')} · last ${when(w.last_at)}`, onOpen: () => { if (w.company_id && openBusiness) { closeSheet(); openBusiness(w.company_id); } } })), 'Nobody'));
        };
        const open3 = list.filter((x) => !x.old); const again = list.filter((x) => x.old); // again = it came once more from a phone that has not updated
        const line = (x) => `${s(num(x.people), 'person', 'people')}, ${osText(x.os) || 'phone not known'}, ${when(x.last_at)}`;
        const card = (x) => {
            const [pic, words] = plainError(x.message);
            return h('article', { class: 'card er-card' }, [h('div', { class: 'er-top' }, [slot3d('td-pic', pic, 38), h('div', {}, [h('strong', { text: words }), h('span', { text: whereText(x) }), h('small', { text: line(x) }), h('small', { class: 'er-raw', text: x.message }),
                h('span', { class: `er-pill${isNew(x) ? '' : ' is-old'}`, text: isNew(x) ? 'Not fixed yet' : 'Not seen for 3 days' })])]),
            h('div', { class: 'er-two' }, [h('button', { type: 'button', class: 'btn primary', text: 'Mark fixed', onclick: (e) => { e.currentTarget.disabled = true; fixed(x.sig); } }), h('button', { type: 'button', class: 'btn', text: 'See details', onclick: () => open(x) })])]);
        };
        const row = (x) => {
            const [pic, words] = plainError(x.message); const n = x.up;
            const sub = !n ? `Closed ${when(x.closed_at)}` : `Fixed in v${x.fixed_in}, ${Number(n.have) >= Number(n.people) ? 'everyone has it' : `${num(n.have)} of ${num(n.people)} have it`}`;
            return h('button', { type: 'button', class: 'td-row', onclick: () => openClosed(x) }, [slot3d('td-pic', pic, 34), h('div', { class: 'td-main' }, [h('strong', { text: words }), h('small', { text: sub })]),
                h('span', { class: `er-pill ${x.back ? 'is-old' : 'is-ok'}`, text: x.back ? 'Came again' : n ? (Number(n.have) >= Number(n.people) ? 'Done' : `${Math.round((Number(n.have) / Number(n.people)) * 100)}%`) : 'Closed' })]);
        };
        const rows = (l, empty) => h('div', { class: 'card td-list' }, rowsOf(l.map(row), empty));
        const head = (text) => h('h2', { class: 'td-h', text });
        const tellRow = tell && !Array.isArray(tell) ? h('div', { class: 'card td-list' }, h('button', { type: 'button', class: 'sw-row td-sw', role: 'switch', 'aria-checked': String(tell.error), onclick: async (e) => {
            const b = e.currentTarget; const to = b.getAttribute('aria-checked') !== 'true'; b.disabled = true;
            try { const r = await write('drillrig_admin_alerts', { p: { error: to } }); b.setAttribute('aria-checked', String(r.error)); toast(r.error ? 'On' : 'Off'); } catch (err) { toast(err.message); }
            b.disabled = false;
        } }, [slot3d('td-pic', 'bell', 34), h('span', {}, [h('strong', { text: 'Tell me on my phone' }), h('small', { text: 'When the same error comes on 2 phones' })]), h('i', { class: 'sw', 'aria-hidden': 'true' })])) : null;
        const slot = h('div', { class: 'stack' });
        const draw = () => slot.replaceChildren(...(tab === 'open' ? [
            ...(open3.length ? open3.slice(0, FIRST).map(card) : [h('div', { class: 'card empty', text: 'No errors. All good.' })]),
            open3.length > FIRST ? h('button', { type: 'button', class: 'btn wide-btn', text: `Show all ${num(open3.length)}`, onclick: (e) => e.currentTarget.replaceWith(...open3.slice(FIRST).map(card)) }) : null,
            waits.length ? head('Fixed, waiting for their update') : null, waits.length ? rows(waits.slice(0, 3), '') : null,
            tellRow, open3.length > 1 ? sureButton('All fixed, clear the list', () => fixed(''), 'btn wide-btn') : null,
            h('p', { class: 'note', text: 'Only the error, page, app version and kind of phone come here. No customer, no amount, nothing typed. Older than 60 days goes by itself. Tap Mark fixed when the new version is live: the people who had it badly are told once, on that version.' })
        ] : tab === 'fixed' ? [
            rows(waits, 'Nobody waits for an update.'),
            again.length ? head('Came again on an old version') : null, again.length ? h('div', { class: 'card td-list' }, again.map((x) => h('button', { type: 'button', class: 'td-row', onclick: () => open(x) }, [slot3d('td-pic', plainError(x.message)[0], 34), h('div', { class: 'td-main' }, [h('strong', { text: plainError(x.message)[1] }), h('small', { text: `Fixed in v${x.fixed_in}, seen on v${x.version}` })])]))) : null
        ] : [rows(done, 'Nothing closed in the last 30 days.'), h('p', { class: 'note', text: 'Closed ones stay here for 30 days, with Undo.' })]).filter(Boolean));
        const seg = segmented([['open', `Open ${num(open3.length)}`], ['fixed', `Fixed ${num(waits.length + again.length)}`], ['closed', `Closed ${num(done.length)}`]], tab, (k) => { tab = k; draw(); }, 'big');
        draw();
        body.replaceChildren(seg, slot);
    }
    return { errors };
}
