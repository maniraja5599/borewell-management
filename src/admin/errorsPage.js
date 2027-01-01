// "App errors" (owner, 23 Dec 2026; server: supabase/drillrig/0049): what broke on people's phones, how many
// people, which page and version, in plain words (30 Dec 2026). Since 31 Dec 2026 (0095) the most important one is on top, with 14
// days as bars, what they did just before, what the phones share, and every part of the app; the page works that out itself (errorLearn.js). "Mark fixed" moves it to Closed for 30 days, with Undo (0076); if it comes again it is listed again.
import { APP_VERSION } from '../config/version.js';
import { LEVEL, buttonWords, byImportance, causesOf, doingWords, healthOf, kindOf, momentsOf, osName, pageName, partsOf, repeatWords, stepWords, trendOf, whyWords } from './errorLearn.js';
export { pageName };
const osText = (l) => (l || []).map(osName).join(', ');
/** Seen in the last 3 days = still happening (pure). */
export const isNew = (x, now = Date.now()) => now - Date.parse(x.last_at) < 3 * 864e5;
const s = (n, one, many = `${one}s`) => `${n} ${Number(n) === 1 ? one : many}`;
const last = (x) => (x.who || []).find((w) => w.steps?.length)?.steps || [];
/** "Today, 10:08:15 pm": the exact time in India (pure). */
export function exactTime(at, now = Date.now(), short = false) {
    const day = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }); const t = Date.parse(at);
    if (!(t > 0)) return 'Not known';
    const time = new Date(t).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', ...(short ? {} : { second: '2-digit' }), hour12: true, timeZone: 'Asia/Kolkata' });
    return `${day(t) === day(now) ? 'Today' : day(t) === day(now - 864e5) ? 'Yesterday' : day(t)}, ${time}`;
}
/** Room on our server in words; the free plan ends at 500 MB (pure). */
export const roomWords = (r) => { const m = (b) => (b / 1048576 < 1 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${Math.round(b / 1048576)} MB`); return r?.all > 0 ? `This list takes ${m(Number(r.errors) || 0)} on our server. All together: ${m(Number(r.all))} of 500 MB.` : ''; };
/** All the words for whoever fixes it (pure). */
export const errorText = (x, h = null) => [`DrillRig error: ${x.message}`, `Page: ${pageName(x.page)}`, `Place: ${x.place || 'not known'}`, `Version: ${x.version || 'not known'}${x.first_version && x.first_version !== x.version ? `, first in ${x.first_version}` : ''}`, `Phones: ${osText(x.os) || 'not known'}`,
    `${s(x.people, 'person', 'people')}, ${s(x.times, 'time')}. First ${String(x.first_at).slice(0, 10)}, last ${String(x.last_at).slice(0, 10)}.`,
    ...momentsOf(x).slice(0, 10).map((q) => `At ${q.at}: ${doingWords(q)} (${osName(q.os)} v${q.v || '?'})`),
    ...(x.days ? [`Last 14 days: ${x.days.join(' ')} (${trendOf(x)[1]})`] : []), ...causesOf(x, h).map((t) => `Likely: ${t}`),
    ...(x.who || []).filter((w) => w.steps?.length || w.env).slice(0, 5).map((w, i) => `Phone ${i + 1}: ${osName(w.os)} v${w.version} ${JSON.stringify(w.env || {})}${w.steps?.length ? ` | before: ${w.steps.map((q) => `${q.p || '?'}/${q.b || '-'} ${q.s ?? '?'}s`).join(' > ')}` : ''}`)].join('\n');

/** An error in plain words: [picture, words]. The real text stays in See details (pure). */
export const plainError = (message) => { const k = kindOf(message); return [k.pic, k.words]; };
/** "After a tap on pdfBtn, on Bills" (pure). */
export const whereText = (x) => { const tap = last(x).filter((q) => q.b).pop(); const m = /after [A-Z]+#([\w-]+)/.exec(x.place || '') || (tap && /^Button did/.test(x.message) === false ? [0, buttonWords(tap.b)] : null); const on = x.page ? `on ${pageName(x.page)}` : 'while opening the app'; return (m ? `After a tap on ${m[1]}, ${on}` : on).replace(/^./, (c) => c.toUpperCase()); };
/** Closed errors in two: some of the people still have the old version, and everybody has the new one. up = [{ sig, people, have }] (pure). */
export function splitClosed(closed, up) {
    const by = new Map((up || []).map((x) => [x.sig, x]));
    const all = closed.map((x) => ({ ...x, up: by.get(x.sig) || null }));
    const waits = (x) => x.up && Number(x.up.have) < Number(x.up.people);
    return { fixed: all.filter(waits), done: all.filter((x) => !waits(x)) };
}
const FIRST = 10;
/** Which phones have it: rows of [name, value] (pure). h = health of all phones or null. */
export function phoneRows(x, h) {
    const who = x.who || []; const env = who.filter((w) => w.env); const n = env.length;
    const of = (k) => (k === n ? (n === 1 ? 'Yes' : `All ${n}`) : k ? `${k} of ${n}` : 'No');
    const vs = [...new Set(who.map((w) => w.version).filter(Boolean))]; const mem = env.map((w) => w.env.mem).filter(Boolean);
    return [['Phones', `${x.people}${h?.phones ? ` of ${h.phones}` : ''}${x.os?.length ? `, ${x.os.length === 1 && x.people > 1 ? 'all ' : ''}${osText(x.os)}` : ''}`],
        ['Versions', vs.length ? `${vs.slice(0, 3).join(', ')}${vs.length > 3 ? ` and ${vs.length - 3} more` : ''}` : x.version || 'Not known'], ...(x.first_version ? [['First came in', x.first_version]] : []),
        ...(n ? [['Small phone, 2 GB or less', mem.length ? of(env.filter((w) => w.env.mem && w.env.mem <= 2).length) : 'Not told'], ['Little free space', of(env.filter((w) => w.env.free < 100).length)],
            ['No signal or weak', of(env.filter((w) => ['off', '2g', 'slow-2g'].includes(w.env.net)).length)], ['Bills on the phone', n === 1 ? String(env[0].env.bills ?? 'Not known') : `${Math.min(...env.map((w) => w.env.bills || 0))} to ${Math.max(...env.map((w) => w.env.bills || 0))}`]] : []),
        ...(x.old || x.fixed_in ? [['Fixed in', x.fixed_in]] : [])];
}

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
        const [shut, up, tell, got] = await Promise.all([soft(cachedRpc('drillrig_admin_errors_closed')), soft(cachedRpc('drillrig_admin_errors_updated')), soft(cachedRpc('drillrig_admin_alerts')), soft(cachedRpc('drillrig_admin_error_health'))]); // before 0076, 0090, 0062, 0095
        const health = got && !Array.isArray(got) && got.days ? got : null;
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
        const pill = ([words, tone]) => h('span', { class: `er-pill is-${tone}`, text: words });
        const word = (x) => { const [, words, tone] = trendOf(x); return pill([words, tone]); };
        /** 14 days as bars; the highest and today carry their number. */
        const bars = (days, what, small) => { const max = Math.max(1, ...days); const top = days.indexOf(Math.max(...days));
            return h('div', { class: small ? 'er-spark' : 'er-bars', role: 'img', 'aria-label': `${what}, last 14 days: ${days.join(', ')}` }, days.map((n, i) => h('span', {}, [small ? null : h('b', { text: n && (i === top || i === days.length - 1) ? num(n) : '' }), h('i', { class: n ? 'on' : null, style: n ? `height:${Math.max(small ? 12 : 6, (n / max) * (small ? 100 : 76))}%` : null })]))); };
        const ago = (n) => { const d = new Date(Date.now() - n * 864e5); return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }); };
        const axis = () => h('div', { class: 'er-ax' }, [h('span', { text: ago(13) }), h('span', { text: 'Today' })]);
        const secs = (n) => (n < 2 ? 'just before' : n < 90 ? `${n} seconds before` : n < 5400 ? `${Math.round(n / 60)} minutes before` : 'long before');
        const sec = (title, kids) => h('section', { class: 'sh-sec er-sec' }, [h('h4', { text: title }), ...kids]);
        /** When exactly and what they were doing: 5, the rest on a tap. */
        const moments = (x) => {
            const l = momentsOf(x); if (!l.length) return null;
            const li = (q) => h('li', {}, [h('strong', { text: exactTime(q.at) }), h('span', { text: doingWords(q) }), h('small', { text: [osName(q.os), q.v ? `v${q.v}` : '', q.name].filter(Boolean).join(' · ') })]);
            const ol = h('ol', { class: 'er-when' }, l.slice(0, 5).map(li));
            return sec('When, and what they were doing', [ol, l.length > 5 ? h('button', { type: 'button', class: 'btn wide-btn', text: `Show all ${num(l.length)}`, onclick: (e) => { e.currentTarget.remove(); ol.append(...l.slice(5).map(li)); } }) : null].filter(Boolean));
        };
        const open = (x) => {
            const k = kindOf(x.message); const steps = last(x);
            const copy = h('button', { type: 'button', class: 'btn', text: 'Copy for fixing', onclick: async () => { try { await navigator.clipboard.writeText(errorText(x, health)); toast('Copied.'); } catch { toast('This browser did not allow copying.'); } } });
            const sheet = openSheet({ mono: 'wrench', title: k.words, sub: whereText(x) });
            sheet.append(...[h('div', { class: 'er-pills' }, [pill(LEVEL[k.level]), word(x)]), x.days ? h('p', { class: 'er-why', text: whyWords(x, health) }) : null, h('p', { class: 'er-msg', text: x.message }),
                moments(x), steps.length ? sec('What they did just before', [h('ol', { class: 'er-steps' }, [...steps.map((q) => h('li', {}, [h('span', { text: stepWords(q) }), h('small', { text: secs(q.s ?? 0) })])), h('li', { class: 'is-last' }, [h('span', { text: k.words })])]), h('p', { class: 'note', text: 'Only page and button names. Nothing they typed, no customer, no amount.' })]) : null,
                x.days ? sec('How it repeats', [bars(x.days.map(Number), 'Times', false), axis(), h('p', { class: 'note', text: repeatWords(x) })]) : null,
                sec('Which phones', [kv([...phoneRows(x, health), ['Place in the code', x.place || 'Not known'], ['First time', exactTime(x.first_at)], ['Last time', exactTime(x.last_at)]])]),
                h('div', { class: 'er-acts' }, [sureButton('Mark fixed', () => fixed(x.sig), 'btn primary'), copy]),
                h('h3', { text: 'Who had it' }),
                rowsOf((x.who || []).map((w) => rowItem({ who: w.company_id || null, name: w.name, title: w.name, sub: [osText(w.os ? [w.os] : []), w.version ? `v${w.version}` : ''].filter(Boolean).join(' · '), meta: `${s(num(w.times), 'time')} · last ${when(w.last_at)}`, onOpen: () => { if (w.company_id && openBusiness) { closeSheet(); openBusiness(w.company_id); } } })), 'Nobody')].filter(Boolean));
        };
        const open3 = byImportance(list.filter((x) => !x.old)); const again = list.filter((x) => x.old); // again = it came once more from a phone that has not updated
        const line = (x) => `${s(num(x.times), 'time')} on ${s(num(x.people), 'phone')}, last ${exactTime(x.last_at, Date.now(), true)}`;
        const card = (x) => {
            const { pic, words, level } = kindOf(x.message);
            return h('article', { class: 'card er-card' }, [h('div', { class: 'er-top' }, [slot3d('td-pic', pic, 38), h('div', {}, [h('strong', { text: words }), h('span', { text: whereText(x) })]), pill(LEVEL[level])]),
                h('div', { class: 'er-go' }, word(x)), h('div', { class: 'er-mid' }, [h('div', {}, [h('small', { text: line(x) })]), x.days ? bars(x.days.map(Number), 'Times', true) : null]),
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
        const well = healthOf(health);
        const top = [health ? h('div', { class: 'td-hero er-hero' }, [h('small', { text: 'Phones without a problem today' }), h('strong', { text: well ? `${num(well.good)} of ${num(well.used)}` : 'Nobody yet' }), well?.before ? h('p', { text: well.before }) : null]) : null,
            health ? h('div', { class: 'card er-days' }, [h('h2', { text: 'Phones with a problem, day by day' }), bars(health.days.map((d) => Number(d.bad)), 'Phones with a problem', false), axis()]) : null];
        const MARK = [['check', 'Good'], ['alert', 'Look'], ['alert', 'Bad'], ['wait', 'Waits']];
        const parts = () => h('div', { class: 'card td-list er-parts' }, [h('h2', { text: 'Every part of the app' }), ...partsOf(list.filter((x) => !x.old), health, APP_VERSION).map(([pic, name, words, state]) =>
            h('div', { class: 'er-part' }, [slot3d('td-pic', pic, 30), h('strong', { text: name }), h('span', { class: state ? 'is-on' : null, text: words }), h('i', { class: `er-dot is-${state}`, role: 'img', 'aria-label': MARK[state][1] })]))]);
        const slot = h('div', { class: 'stack' });
        const draw = () => slot.replaceChildren(...(tab === 'open' ? [
            open3.length ? h('div', { class: 'er-hrow' }, [head('Most important first'), open3[0].days ? h('small', { text: 'Bars: last 14 days' }) : null]) : null,
            ...(open3.length ? open3.slice(0, FIRST).map(card) : [h('div', { class: 'card empty', text: 'No errors. All good.' })]),
            open3.length > FIRST ? h('button', { type: 'button', class: 'btn wide-btn', text: `Show all ${num(open3.length)}`, onclick: (e) => e.currentTarget.replaceWith(...open3.slice(FIRST).map(card)) }) : null,
            waits.length ? head('Fixed, waiting for their update') : null, waits.length ? rows(waits.slice(0, 3), '') : null,
            health ? parts() : null, tellRow, open3.length > 1 ? sureButton('All fixed, clear the list', () => fixed(''), 'btn wide-btn') : null,
            health?.room ? h('p', { class: 'note', text: roomWords(health.room) }) : null,
            h('p', { class: 'note', text: 'Only the error, its time, page and button names, app version and kind of phone come here. No customer, no amount, nothing typed. Older than 60 days goes by itself. Tap Mark fixed when the new version is live: the people who had it badly are told once, on that version.' })
        ] : tab === 'fixed' ? [
            rows(waits, 'Nobody waits for an update.'),
            again.length ? head('Came again on an old version') : null, again.length ? h('div', { class: 'card td-list' }, again.map((x) => h('button', { type: 'button', class: 'td-row', onclick: () => open(x) }, [slot3d('td-pic', plainError(x.message)[0], 34), h('div', { class: 'td-main' }, [h('strong', { text: plainError(x.message)[1] }), h('small', { text: `Fixed in v${x.fixed_in}, seen on v${x.version}` })])]))) : null
        ] : [rows(done, 'Nothing closed in the last 30 days.'), h('p', { class: 'note', text: 'Closed ones stay here for 30 days, with Undo.' })]).filter(Boolean));
        const seg = segmented([['open', `Open ${num(open3.length)}`], ['fixed', `Fixed ${num(waits.length + again.length)}`], ['closed', `Closed ${num(done.length)}`]], tab, (k) => { tab = k; draw(); }, 'big');
        draw();
        body.replaceChildren(...[...top, seg, slot].filter(Boolean));
    }
    return { errors };
}
