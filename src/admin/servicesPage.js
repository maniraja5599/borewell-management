// "Services we use" in the super admin (owner's pick A, 30 Dec 2026; server: supabase/drillrig/0093): what the app stands on, which
// mail each one is on, the next date, and where its key is kept. So that on a bad day everything is found at once.
// The mails come only from the database: this repo is public. Never a password or a key here, only where it is kept.
const LOGOS = import.meta.glob('./pics/svc/*.webp', { eager: true, import: 'default' });
/** The real logo of a service; one added by hand has the first letter instead. */
export const logoOf = (id) => LOGOS[`./pics/svc/${id}.webp`] || '';

const DAY = 864e5;
const SOON = 30; // days before a date that it is counted in the menu
/** Days from today (YYYY-MM-DD) to a date; under 0 = it is over. (pure) */
export const daysTo = (on, today) => Math.round((Date.parse(on) - Date.parse(today)) / DAY);
/** How many dates come within 30 days or are over: the number in the menu. (pure) */
export const dueSoon = (list, today) => (list || []).filter((s) => s.next_on && daysTo(s.next_on, today) <= SOON).length;
/** The service whose date is next, one that is over first. (pure) */
export const nextOf = (list) => [...(list || [])].filter((s) => s.next_on).sort((a, b) => a.next_on.localeCompare(b.next_on))[0] || null;
/** "in 90 days", "tomorrow", "3 days ago". (pure) */
export function inDays(n) {
    if (n === 0) return 'today'; if (n === 1) return 'tomorrow'; if (n === -1) return 'yesterday';
    return n > 0 ? `in ${n.toLocaleString('en-IN')} days` : `${(-n).toLocaleString('en-IN')} days ago`;
}
/** Every mail with how many services are on it, the most used first. (pure) */
export function mailsOf(list) {
    const by = new Map();
    for (const s of list || []) if (s.mail) by.set(s.mail, (by.get(s.mail) || 0) + 1);
    return [...by].map(([mail, n]) => ({ mail, n })).sort((a, b) => b.n - a.n || a.mail.localeCompare(b.mail));
}
const words = (s) => [s.name, s.what, s.mail, s.project, s.plan, s.pays, s.key_place, s.note, s.next_what, s.grp].join(' ').toLowerCase();
/** What the search box and the mail buttons leave. mail: '' = all, '-' = no mail typed yet. (pure) */
export const pickServices = (list, { q = '', mail = '' } = {}) => { const w = q.trim().toLowerCase().split(/\s+/).filter(Boolean); return (list || []).filter((s) => (!mail || (mail === '-' ? !s.mail : s.mail === mail)) && w.every((x) => words(s).includes(x))); };
/** In groups, in the order of the list. (pure) */
export function groupsOf(list) {
    const by = new Map();
    for (const s of list || []) by.set(s.grp, [...(by.get(s.grp) || []), s]);
    return [...by];
}
const facts = (s, day) => [['Mail', s.mail], ['Next date', s.next_on ? `${day(s.next_on)}${s.next_what ? `, ${s.next_what}` : ''}` : ''], ['Plan', s.plan], ['Pays', s.pays], ['Project', s.project], ['Key is in', s.key_place], ['If it stops', s.stops], ['Note', s.note]];
/** The whole list as a text to keep outside the app. (pure) */
export function copyText(list, { day, today }) {
    const one = (s) => [s.what ? `${s.name}: ${s.what}` : s.name, ...[...facts(s, day), ['Address', s.url]].filter(([, v]) => v).map(([k, v]) => `  ${k}: ${v}`)].join('\n');
    return [`DrillRig: services we use (${day(today)})`, 'No password and no key is in this file.', ...groupsOf(list).map(([g, l]) => [`\n== ${g} ==`, ...l.map(one)].join('\n\n'))].join('\n');
}

export function createServicesUi({ h, body, num, day, ymd, cachedRpc, write, toast, openSheet, closeSheet, sureButton, isMissing }) {
    let q = ''; let mail = '';
    const today = () => ymd(new Date().toISOString());
    const logo = (s, px = 44) => { const src = logoOf(s.id); return src ? h('img', { class: 'sv-logo', src, alt: '', width: px, height: px }) : h('span', { class: 'sv-logo is-letter', 'aria-hidden': 'true', text: (s.name.match(/[\p{L}\p{N}]/u) || ['?'])[0].toUpperCase() }); };

    /* ---------- change one, or add one ---------- */
    const FIRST = [['mail', 'Mail', { type: 'email', maxlength: 120, placeholder: 'name@gmail.com', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' }], ['next_on', 'Next date', { type: 'date' }],
        ['next_what', 'What to do on that date', { type: 'text', maxlength: 120, placeholder: 'Renew, or press Upgrade' }], ['plan', 'Plan', { type: 'text', maxlength: 60, placeholder: 'Free' }], ['pays', 'Pays', { type: 'text', maxlength: 60, placeholder: 'Nothing, or how much and when' }]];
    const MORE = [['what', 'What it is for', { type: 'text', maxlength: 120 }], ['stops', 'If it stops', { type: 'text', maxlength: 200 }], ['url', 'Address', { type: 'url', maxlength: 300, placeholder: 'https://' }], ['project', 'Project or account name', { type: 'text', maxlength: 80 }],
        ['key_place', 'Where the key is kept', { type: 'text', maxlength: 160, placeholder: 'Only the place, never the key' }], ['grp', 'Group', { type: 'text', maxlength: 40, placeholder: 'Other' }], ['note', 'Note', { type: 'text', maxlength: 500 }]];
    function edit(s, list) {
        const inputs = {};
        const box = ([id, label, more]) => { const i = h('input', { ...more, 'data-f': id, value: s?.[id] || '' }); inputs[id] = i; return h('label', { class: 'sv-f' }, [h('span', { text: label }), i]); };
        const name = box(['name', 'Name of the service', { type: 'text', maxlength: 60, placeholder: 'Name' }]);
        const [m, ...rest] = FIRST.map(box);
        const used = mailsOf(list).slice(0, 4);
        const quick = used.length ? h('div', { class: 'sv-mails' }, used.map((x) => h('button', { type: 'button', class: 'cpn-pill', text: x.mail, onclick: () => { inputs.mail.value = x.mail; } }))) : null;
        const more = h('details', { class: 'sv-more', open: !s || null }, [h('summary', { text: 'More' }), ...(s ? [name] : []), ...MORE.map(box)]);
        const wrong = h('p', { class: 'sv-wrong', role: 'alert', hidden: true });
        const save = h('button', { type: 'button', class: 'btn primary', text: 'Save', onclick: async () => {
            if (save.disabled) return;
            save.disabled = true; wrong.hidden = true;
            try { await write('drillrig_admin_service_save', { p: { ...(s ? { id: s.id } : {}), ...Object.fromEntries(Object.entries(inputs).map(([k, i]) => [k, i.value.trim()])) } }); closeSheet(); toast('Saved'); await services(); }
            catch (e) { wrong.textContent = e.message; wrong.hidden = false; wrong.scrollIntoView({ block: 'nearest' }); }
            finally { save.disabled = false; }
        } });
        const del = s ? sureButton('Delete', async () => { try { await write('drillrig_admin_service_delete', { p_id: s.id }); closeSheet(); toast(`${s.name} is out of the list`); await services(); } catch (e) { toast(e.message); } }, 'btn bad') : null;
        const sheet = openSheet({ title: s ? s.name : 'Add a service', sub: s ? s.what : 'Something the app needs', mono: 'key', body: [h('div', { class: 'sv-form' }, [s ? null : name, m, quick, ...rest, more, h('p', { class: 'note', text: 'Never write a password or a key here, only where it is kept.' }), wrong, h('div', { class: `sv-go${del ? ' two' : ''}` }, [del, save].filter(Boolean))].filter(Boolean))] });
        if (s) sheet.parentElement.querySelector('.sh-head .av')?.replaceWith(logo(s, 40)); // its own logo, as on the card
    }

    /* ---------- the page ---------- */
    const factRow = ([k, v]) => h('div', {}, [h('span', { text: k }), h('b', { text: v })]);
    function card(s, list) {
        const f = facts(s, day).filter(([k, v]) => v && k !== 'Next date');
        const n = s.next_on ? daysTo(s.next_on, today()) : null;
        return h('section', { class: 'card sv-card', 'data-id': s.id }, [
            h('div', { class: 'sv-h' }, [logo(s), h('div', {}, [h('strong', { text: s.name }), h('small', { text: s.what })]), s.url ? h('a', { class: 'btn sv-open', href: s.url, target: '_blank', rel: 'noopener noreferrer', text: 'Open' }) : null].filter(Boolean)),
            h('div', { class: 'sv-facts' }, [s.mail ? null : h('div', {}, [h('span', { text: 'Mail' }), h('b', { class: 'none', text: 'Not typed yet' })]), ...f.map(factRow)].filter(Boolean)),
            n === null ? null : h('p', { class: `sv-date${n < 0 ? ' is-over' : n <= SOON ? ' is-soon' : ''}` }, [h('b', { text: `${day(s.next_on)}, ${inDays(n)}` }), s.next_what ? h('span', { text: s.next_what }) : null].filter(Boolean)),
            h('button', { type: 'button', class: 'btn sv-edit', text: s.mail ? 'Edit' : 'Add the mail', onclick: () => edit(s, list) })
        ].filter(Boolean));
    }
    function saveCopy(list) {
        const a = h('a', { href: URL.createObjectURL(new Blob([`\ufeff${copyText(list, { day, today: today() })}`], { type: 'text/plain' })), download: `drillrig-services-${today()}.txt` });
        document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
        toast('Saved a copy. Keep it where only you can see it.');
    }
    async function services() {
        let list;
        try { list = await cachedRpc('drillrig_admin_services'); }
        catch (e) {
            if (!isMissing(e)) throw e;
            body.replaceChildren(h('div', { class: 'card empty' }, [h('strong', { text: 'Services are not installed on the server yet' }), h('p', { class: 'note', text: 'Run supabase/drillrig/0093_services.sql in the Supabase SQL editor, then tap Refresh.' })]));
            return;
        }
        list = Array.isArray(list) ? list : [];
        const mails = mailsOf(list); const without = list.filter((s) => !s.mail).length;
        if (mail && mail !== '-' && !mails.some((x) => x.mail === mail)) mail = '';
        if (mail === '-' && !without) mail = '';
        const first = nextOf(list); const left = first ? daysTo(first.next_on, today()) : 0;
        const slot = h('div', { class: 'sv-list' });
        const pills = h('div', { class: 'cpn-pills sv-by', role: 'group', 'aria-label': 'By mail' });
        const draw = () => {
            const shown = pickServices(list, { q, mail });
            pills.replaceChildren(...[['', 'All', list.length], ...mails.map((x) => [x.mail, x.mail, x.n]), ...(without ? [['-', 'No mail yet', without]] : [])].map(([id, t, n]) => h('button', { type: 'button', class: `cpn-pill${id === mail ? ' on' : ''}`, 'aria-pressed': String(id === mail), onclick: () => { mail = id; draw(); } }, [h('span', { text: t }), h('b', { text: num(n) })])));
            slot.replaceChildren(...(shown.length ? groupsOf(shown).map(([g, l]) => h('div', { class: 'sv-g' }, [h('h2', { class: 'td-h', text: g }), h('div', { class: 'sv-grid' }, l.map((s) => card(s, list)))])) : [h('div', { class: 'card empty', text: list.length ? 'Nothing matches' : 'No service yet. Add the first one below.' })]));
        };
        const find = h('input', { type: 'search', class: 'sv-find', value: q, placeholder: 'Search a service or a mail', 'aria-label': 'Search a service or a mail', autocomplete: 'off', oninput: () => { q = find.value; draw(); } });
        body.replaceChildren(...[
            first ? h('button', { type: 'button', class: `sv-next${left < 0 ? ' is-over' : ''}`, onclick: () => { q = ''; mail = ''; find.value = ''; draw(); slot.querySelector(`[data-id="${first.id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }, [logo(first, 40), h('span', {}, [h('strong', { text: `${left < 0 ? 'Date is over' : 'Next date'}: ${day(first.next_on)}` }), h('small', { text: `${first.name}, ${inDays(left)}${first.next_what ? `: ${first.next_what}` : ''}` })])]) : null,
            find, pills, slot,
            h('div', { class: 'sv-foot' }, [h('button', { type: 'button', class: 'btn', text: 'Add a service', onclick: () => edit(null, list) }), list.length ? h('button', { type: 'button', class: 'btn', text: 'Save a copy', onclick: () => saveCopy(list) }) : null].filter(Boolean)),
            h('p', { class: 'note', text: 'Only the super admin sees this page. If our server is down it cannot open, so save a copy now and then.' })
        ].filter(Boolean));
        draw();
    }
    return { services };
}
