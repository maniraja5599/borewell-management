// "Festivals" (owner's pick, canvas board 8, 25 Dec 2026; server: supabase/drillrig/0063): wishes that go at 9 AM by
// themselves. Tap one to change the words or the day; the switch turns it off. A festival whose day moves every year
// goes only after a yes here (asked 7 days before, also as a phone message).
import { FEST_PICS } from '../ui/festPics.js';
import { addDays } from './noticesPage.js';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const shortDay = (ymd, year) => { const [y, m, d] = String(ymd).split('-').map(Number); return `${d} ${MON[m - 1]}${year && y !== year ? ` ${y}` : ''}`; };
/** Waits for a yes now: the day is near, or a new year has no day yet. (pure) */
export const mustCheck = (r, today) => Boolean(r.on && (r.to_set || (r.ask && !r.ok && r.day && r.day <= addDays(today, 7))));
export const festivalsToDo = (d) => (d?.rows || []).filter((r) => mustCheck(r, d.today)).length;
/** The line under the name: [text, colour is orange]. year = the year of the first one in the list. (pure) */
export function dayLine(r, today, year) {
    if (!r.day) return ['Date to set', true];
    const day = shortDay(r.day, year);
    if (!r.ask) return [day, false];
    if (r.ok) return [`${day}, you said yes`, false];
    if (mustCheck(r, today)) return [`${day}: is it right?`, true];
    return [`${['ramzan', 'bakrid'].includes(r.key) ? 'about ' : ''}${day}, asks you 7 days before`, true];
}
/** What is wrong with the form, or ''. The server checks the same again. (pure) */
export function festProblem({ name, title, body, day }, { today, add, had }) {
    if (add && String(name || '').trim().length < 2) return 'Type the name of the festival.';
    if (String(title || '').trim().length < 2) return 'Type a title.';
    if (String(body || '').trim().length > 140) return 'The message can have up to 140 letters.';
    if (!day) return add || had ? 'Pick the day.' : '';
    if (day !== had && day < today) return 'That day is already over.';
    return day > addDays(today, 400) ? 'Pick a day in the next 12 months.' : '';
}

export function createFestivalsUi({ h, body, cachedRpc, write, toast, slot3d, sureButton, openSheet, closeSheet, num, isMissing, busted }) {
    let d;
    const wrote = (r) => { d = r; draw(); busted(); return r; };
    const sentText = (r) => (r.sent ? `Sent now. ${num(r.told)} phones get it.` : 'Saved');
    async function festivals() {
        try { d = await cachedRpc('drillrig_admin_festivals'); }
        catch (e) {
            if (!isMissing(e) && !/drillrig_admin_festivals/.test(e?.message || '')) throw e;
            body.replaceChildren(h('div', { class: 'card empty' }, [h('strong', { text: 'Festivals are not installed on the server yet' }),
                h('p', { class: 'note', text: 'Run supabase/drillrig/0063_festivals.sql in the Supabase SQL editor, then tap Refresh.' })]));
            return;
        }
        draw();
    }
    function draw() {
        const year = Number(String((d.rows.find((r) => r.day) || {}).day || d.today).slice(0, 4));
        const row = (r) => {
            const [text, orange] = dayLine(r, d.today, year);
            const sw = h('button', { type: 'button', class: 'fs-sw', role: 'switch', 'aria-checked': String(r.on), 'aria-label': r.name, onclick: async () => {
                sw.disabled = true; sw.setAttribute('aria-checked', String(!r.on));
                try { const x = wrote(await write('drillrig_admin_festival_save', { p: { key: r.key, on: !r.on } })); toast(x.sent ? sentText(x) : r.on ? `${r.name}: off` : `${r.name}: on`); }
                catch (e) { toast(e.message); sw.disabled = false; sw.setAttribute('aria-checked', String(r.on)); }
            } }, [h('i', { class: 'sw', 'aria-hidden': 'true' })]);
            return h('div', { class: `fs-row${r.on ? '' : ' is-off'}`, 'data-key': r.key }, [
                h('button', { type: 'button', class: 'fs-open', onclick: () => open(r, year) }, [slot3d('td-pic', r.pic, 34), h('span', {}, [h('strong', { text: r.name }), h('small', { class: orange && r.on ? 'is-ask' : null, text })])]), sw]);
        };
        body.replaceChildren(h('div', { class: 'card td-list', id: 'festList' }, d.rows.map(row)),
            h('button', { type: 'button', class: 'btn nt-send', id: 'festAdd', text: 'Add a festival', onclick: () => open(null) }),
            h('p', { class: 'note', text: `Everyone sees the wish on top of the app that day and the next. ${num(d.phones)} people also get it on the phone.` }));
    }
    /** One festival, or a new one. */
    function open(r, year) {
        const add = !r;
        const f = r ? { name: r.name, title: r.title, body: r.body, day: r.day || '', refer: r.refer, pic: r.pic } : { name: '', title: '', body: 'From DrillRig', day: '', refer: true, ask: false, pic: 'gift' };
        const start = JSON.stringify(f); let typedTitle = Boolean(r);
        const look = h('div', { class: 'nt-look' }); const left = h('small', { class: 'muted' }); const err = h('p', { class: 'nt-err', role: 'alert', hidden: true });
        const showLook = () => {
            look.replaceChildren(slot3d('', f.pic, 46), h('span', {}, [h('strong', { text: f.title.trim() || 'Title' }), h('small', { text: f.body.trim() || 'Message' }), f.refer ? h('i', { class: 'fs-btn', text: 'Refer and earn' }) : null]));
            left.textContent = `${f.body.length} of 140 letters`;
            if (yes) yes.hidden = f.day !== r.day;
        };
        const field = (label, id, kid, more) => h('div', { class: 'nt-f' }, [h('label', { for: id, text: label }), kid, more]);
        const text = (id, key, attrs, tag = 'input') => { const i = h(tag, { id, autocomplete: 'off', ...attrs, oninput: () => { f[key] = i.value; if (key === 'title') typedTitle = true; if (key === 'name' && !typedTitle) { f.title = i.value.trim() ? `Happy ${i.value.trim()}!`.slice(0, 50) : ''; title.value = f.title; } err.hidden = true; showLook(); } }); i.value = f[key]; return i; };
        const title = text('fsTitle', 'title', { type: 'text', maxlength: 50 });
        const day = h('input', { id: 'fsDay', type: 'date', min: d.today, max: addDays(d.today, 400), onchange: () => { f.day = day.value; err.hidden = true; showLook(); } }); day.value = f.day;
        const toggle = (key, pic, name, sub) => { const b = h('button', { type: 'button', class: 'sw-row', role: 'switch', 'data-key': key, 'aria-checked': String(f[key]), onclick: () => { f[key] = !f[key]; b.setAttribute('aria-checked', String(f[key])); showLook(); } }, [slot3d('', pic, 34), h('span', {}, [h('strong', { text: name }), h('small', { text: sub })]), h('i', { class: 'sw', 'aria-hidden': 'true' })]); return b; };
        const fail = (e) => { err.textContent = e.message; err.hidden = false; err.scrollIntoView({ block: 'nearest' }); };
        const values = () => ({ ...(add ? { name: f.name, pic: f.pic, ask: f.ask } : { key: r.key }), title: f.title, body: f.body, refer: f.refer, ...(f.day && f.day !== r?.day ? { day: f.day } : {}) });
        const check = () => { const bad = festProblem(f, { today: d.today, add, had: r?.day || '' }); if (bad) { fail({ message: bad }); return false; } return true; };
        /** One tap = one save. */
        const once = (label, id, cls, job) => { const b = h('button', { type: 'button', class: cls, id, text: label, onclick: async () => { if (!check()) return; b.disabled = true; try { await job(); } catch (e) { fail(e); } b.disabled = false; } }); return b; };
        const send = (more) => write('drillrig_admin_festival_save', { p: { ...values(), ...more } }).then(wrote);
        const save = once(add ? 'Add' : 'Save', 'fsSave', 'btn primary nt-send', async () => { const x = await send(); closeSheet(); toast(x.sent ? sentText(x) : add ? 'Added' : 'Saved'); });
        const yes = r?.ask && !r.ok && r.day ? once(`Yes, ${shortDay(r.day, year)} is right`, 'fsYes', 'btn primary nt-send', async () => { const x = await send({ ok: r.day }); closeSheet(); toast(x.sent ? sentText(x) : `${r.name} goes on ${shortDay(r.day, year)} at 9 AM`); }) : null;
        const test = add ? null : once('Test on my phone', 'fsTest', 'btn', async () => {
            if (JSON.stringify(f) !== start) await send();
            const x = await write('drillrig_admin_festival_test', { p_key: r.key });
            closeSheet(); toast(x.told ? 'Sent only to you: on your phone and on top of the app.' : 'Only you see it, on top of the app. For the phone message, turn on Phone alerts in the app.');
        });
        const pics = add ? h('div', { class: 'nt-pics fs-pics', role: 'group', 'aria-label': 'Picture' }, [...FEST_PICS, ['gift', 'Gift'], ['star', 'Star'], ['bell', 'Bell'], ['rig', 'Rig']].map(([k, label]) => h('button', { type: 'button', class: k === f.pic ? 'on' : '', 'aria-pressed': String(k === f.pic), 'aria-label': label, title: label, 'data-pic': k, onclick: (e) => {
            f.pic = k; pics.querySelectorAll('button').forEach((b) => { const on = b === e.currentTarget; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }); showLook();
        } }, [slot3d('', k, 34)]))) : null;
        openSheet({ title: r?.name || 'Add a festival', sub: r?.day ? `${shortDay(r.day, year)}, 9 AM` : 'Goes at 9 AM by itself', mono: r?.pic || 'gift', body: [h('div', { class: 'nt-form' }, [
            look, yes, add ? field('Festival', 'fsName', text('fsName', 'name', { type: 'text', maxlength: 40, placeholder: 'Onam' })) : null, pics,
            field('Day', 'fsDay', day, r?.ask ? h('small', { class: 'muted', text: 'A day you change here counts as your yes.' }) : null),
            field('Title', 'fsTitle', title), field('Message', 'fsBody', text('fsBody', 'body', { rows: 3, maxlength: 140 }, 'textarea'), left),
            toggle('refer', 'gift', 'Refer and earn button', 'Only owners see it'), add ? toggle('ask', 'calendar-check', 'Another day every year', 'Asks you 7 days before') : null,
            err, save, test, r?.own ? sureButton('Delete this festival', async () => { try { wrote(await write('drillrig_admin_festival_delete', { p_key: r.key })); closeSheet(); toast('Deleted'); } catch (e) { fail(e); } }, 'btn bad') : null].filter(Boolean))] });
        if (yes) save.classList.remove('primary');
        showLook();
    }
    return { festivals };
}
