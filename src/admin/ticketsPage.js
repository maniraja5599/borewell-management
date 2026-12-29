// "Tickets" (owner, 24 Dec 2026; server: supabase/drillrig/0056): what users write from Menu > Support > Write to us.
// Read, answer (in English), New / Looking / Done, WhatsApp, call. The answer shows in the user's app and as a phone message.
import { kindOf, letters, textProblem, whenText, MAX } from '../features/support/ticketMath.js';
import { pageName } from './errorsPage.js';

const OS = { android: 'Android', ios: 'iPhone', windows: 'Windows', mac: 'Mac', linux: 'Linux', other: 'Other' };
const STATES = [['new', 'New'], ['looking', 'Looking'], ['done', 'Done']];
const ROLE = { owner: 'Owner', manager: 'Manager', office: 'Office staff', viewer: 'View only' };
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const appLine = (t) => [t.version ? `v${t.version}` : '', OS[t.os] || t.os].filter(Boolean).join(', ') || 'Not known';
/** Which tickets a filter shows (pure). */
export const shownBy = (rows, f) => rows.filter((t) => (f === 'done' ? t.state === 'done' : t.state !== 'done' && (f === 'open' || t.kind === f)));

export function createTicketsUi({ h, body, rpc, cachedRpc, write, toast, openSheet, kv, segmented, slot3d, num, when, waLink, isMissing, openBusiness, onChange }) {
    let filter = 'open';
    const chip = (text, cls) => h('span', { class: `tk-chip is-${cls}`, text });
    const stateChip = (t) => (t.ok === false && !t.answered && t.state !== 'done' ? chip('Not OK yet', 'problem') : chip(STATES.find((s) => s[0] === t.state)[1], t.state));

    async function tickets() {
        let d;
        try { d = await cachedRpc('drillrig_admin_tickets'); }
        catch (e) {
            if (!isMissing(e)) throw e;
            body.replaceChildren(h('div', { class: 'card empty' }, [h('strong', { text: 'Tickets are not installed on the server yet' }), h('p', { class: 'note', text: 'Run supabase/drillrig/0056_tickets.sql in the Supabase SQL editor, then tap Refresh.' })]));
            return;
        }
        const rows = d?.rows || [];
        const row = (t) => h('button', { type: 'button', class: 'tk-row', 'data-id': t.id, onclick: () => open(t.id) }, [
            h('span', { class: 'tk-top' }, [chip(kindOf(t.kind).label, t.kind), h('span', { class: 'tk-no', text: `#T-${t.id}` }), stateChip(t)]),
            h('strong', { text: t.text || '' }), h('small', { text: t.business }), h('small', { text: `${cap(whenText(t.last_at))} · ${appLine(t)}` })]);
        const list = h('div', { class: 'card tk-card' });
        const draw = () => { const l = shownBy(rows, filter); list.replaceChildren(l.length ? h('div', {}, l.map(row)) : h('div', { class: 'empty', text: filter === 'done' ? 'Nothing done yet' : 'Nothing waiting. All answered.' })); };
        body.replaceChildren(
            h('p', { class: 'note', text: `${num(d?.new)} new, ${num(d?.looking)} looking, ${num(d?.done)} done` }),
            segmented([['open', `Open ${num(Number(d?.new || 0) + Number(d?.looking || 0))}`], ['problem', 'Problem'], ['idea', 'Idea'], ['question', 'Question'], ['done', 'Done']], filter, (k) => { filter = k; draw(); }, 'tk-seg'),
            list,
            h('div', { class: 'card tk-bell' }, [slot3d('', 'bell', 30), h('span', {}, [h('strong', { text: Number(d?.phones) ? 'Alert on your phone is on' : 'No alert on your phone yet' }),
                h('small', { text: Number(d?.phones) ? 'For every new ticket and every "Not yet"' : 'In the app: Menu, Phone alerts. Turn it on.' })])]));
        draw();
    }

    async function open(id) {
        let t;
        try { t = await rpc('drillrig_admin_ticket', { p_id: id }); } catch (e) { toast(e.message); return; }
        // Ready answers (owner, 24 Dec 2026): Help topics that fit the first message. Only fills the box; you send.
        const help = await import('../features/help/helpMatch.js').catch(() => null); // no signal: the ticket opens without them
        const seen = t.help ? help?.topicOf(t.help)?.title || t.help : '';
        const ready = (help?.matchTopics(t.says?.[0]?.text || t.text || '', 3) || []).filter((x) => x.id !== t.help).slice(0, 2);
        const k = kindOf(t.kind);
        const sheet = openSheet({ mono: k.ic, title: `${k.label} #T-${t.id}`, sub: t.business });
        const again = async () => { onChange?.(); await tickets(); await open(id); };
        const run = async (name, args, said) => {
            sheet.querySelectorAll('button').forEach((b) => { b.disabled = true; });
            try { const r = await write(name, args); toast(said(r)); await again(); return true; }
            catch (e) { toast(e.message); sheet.querySelectorAll('button').forEach((b) => { b.disabled = false; }); return false; }
        };
        const who = [t.name, ROLE[t.role] || 'Not in a business now'].filter(Boolean).join(', ');
        const err = Number(t.errors?.count) || 0;
        const box = h('textarea', { id: 'tkAnswer', maxlength: '1000', rows: '4', class: 'tk-text', placeholder: 'Thank you for telling us. …' });
        box.value = kept.get(id) || '';
        const count = h('p', { class: 'note', id: 'tkCount' });
        const paint = () => { kept.set(id, box.value); count.textContent = `${num(letters(box.value))} of ${num(MAX)} letters`; };
        box.addEventListener('input', () => { paint(); drawReady(); }); paint();
        const list = h('div', { class: 'tk-ready' });
        // In the box = "Used"; a second tap takes it out. What you typed yourself always stays.
        const without = () => ready.reduce((v, x) => v.replace(help.answerText(x, MAX), ''), box.value).trim();
        const drawReady = () => list.replaceChildren(...ready.map((x) => {
            const text = help.answerText(x, MAX), on = box.value.includes(text);
            const use = () => {
                const own = without(), next = on ? own : [own, text].filter(Boolean).join('\n\n');
                if (!on && letters(next) > MAX) { toast('Too long with what you typed. Take some words out first.'); return; }
                box.value = next; paint(); drawReady(); box.focus(); box.scrollTop = 0;
            };
            return h('div', { class: `tk-rr${on ? ' is-on' : ''}`, 'data-topic': x.id }, [slot3d('', help.artOf(x), 28), h('span', {}, [h('strong', { text: x.title }), h('small', { text: help.stepsText(x) })]),
                h('button', { type: 'button', class: `btn${on ? ' primary' : ''}`, 'aria-label': `${on ? 'Used' : 'Use'}: ${x.title}`, text: on ? 'Used' : 'Use', onclick: use })]);
        }));
        drawReady();
        sheet.append(
            h('div', { class: 'tk-talk' }, (t.says || []).map((s) => h('div', { class: `tk-say${s.us ? ' is-us' : ''}` }, [h('b', { text: `${s.us ? 'DrillRig' : who}, ${whenText(s.at)}` }), h('p', { text: s.text })]))),
            kv([...(seen ? [['Help seen', seen]] : []), ['Last page', pageName(t.page)], ['App', appLine(t)], ['Bills made', num(t.bills)], ['App errors', err ? `${num(err)} in 7 days, last ${when(t.errors.last_at)}: ${t.errors.message}` : 'None in 7 days', true]]),
            segmented(STATES, t.state, (s) => { if (s !== t.state) run('drillrig_admin_ticket_state', { p_id: id, p_state: s }, () => `Now: ${STATES.find((x) => x[0] === s)[1]}`); }, 'tk-seg is-state'),
            ...(ready.length ? [h('p', { class: 'tk-lbl', text: 'Ready answers' }), list] : []),
            h('label', { class: 'tk-lbl', for: 'tkAnswer', text: 'Your answer (in English)' }), box, count,
            h('button', { type: 'button', class: 'btn primary tk-send', text: 'Send answer', onclick: () => {
                const bad = textProblem(box.value);
                if (bad) { toast(bad); box.focus(); return; }
                run('drillrig_admin_ticket_answer', { p_id: id, p_text: box.value }, (r) => { kept.delete(id); box.value = ''; return Number(r?.told) ? 'Sent. A phone message went too.' : 'Sent. They see it when they open the app.'; });
            } }),
            h('div', { class: 'tk-two' }, t.phone ? [h('a', { class: 'btn', href: waLink(t.phone, `Hello${t.name ? ` ${String(t.name).split(' ')[0]}` : ''},\n\nthis is DrillRig, about your message T-${t.id}: `), target: '_blank', rel: 'noopener', text: 'WhatsApp' }), h('a', { class: 'btn', href: `tel:${t.phone}`, text: 'Call' })]
                : [h('span', { class: 'note', text: 'No mobile number saved.' })]),
            ...(t.company_id ? [h('button', { type: 'button', class: 'btn', text: 'Open the business', onclick: () => openBusiness(t.company_id) })] : []));
    }
    const kept = new Map(); // answers typed and not sent yet
    return { tickets };
}
