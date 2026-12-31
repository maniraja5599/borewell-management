// "Where people stop" (owner, 22 Dec 2026; server: supabase/drillrig/0042): how far each new owner got, who stopped
// at each step, and a ready WhatsApp message for that step. Also the 9 PM message card on Home.
const DAY = 864e5;
export const STEPS = [
    { n: 1, label: 'Signed in', stopped: 'Signed in, no business', wa: 'you signed in to DrillRig but your business is not set up yet. Send me your business name and I will help you set it up.' },
    { n: 2, label: 'Made the business', stopped: 'No company details yet', wa: 'your business is in DrillRig, only the address and phone are missing. They are printed on every bill. Reply here and I will help you add them.' },
    { n: 3, label: 'Saved company details', stopped: 'No customer yet', wa: 'your company details are ready in DrillRig. Next is your first bill: it takes 1 minute. Where did you get stuck? Reply here and I will help.' },
    { n: 4, label: 'Added a customer', stopped: 'Customer added, no bill', wa: 'you added a customer in DrillRig but the bill is not made yet. Where did you get stuck? Reply here and I will help you finish it.' },
    { n: 5, label: 'Made the first bill', stopped: '1 or 2 bills, then stopped', wa: 'you made your first bill in DrillRig. Is everything fine with it? If something is missing or difficult, reply here and I will help.' },
    { n: 6, label: 'Made 3 bills or more', stopped: 'Use it for real', wa: 'thank you for using DrillRig. If something is missing or difficult, reply here and I will help.' }
];
/* ---------- pure: used by the tests ---------- */
/** span: days since joining, 0 = everyone. Each step: how many got there, how many stopped there. worst = the step most people stopped at. */
export function funnel(people, span, now = Date.now()) {
    const list = people.filter((p) => !span || now - Date.parse(p.created_at) <= span * DAY);
    const steps = STEPS.map((s) => {
        const reached = list.filter((p) => p.step >= s.n).length;
        return { ...s, reached, stay: list.filter((p) => p.step === s.n), pct: list.length ? Math.round((reached / list.length) * 100) : 0 };
    });
    const worst = steps.slice(0, 5).reduce((a, b) => (b.stay.length > (a?.stay.length || 0) ? b : a), null);
    return { total: list.length, steps, worst };
}

export function stepsPages(ui) {
    const { h, body, num, when, day, cachedRpc, write, toast, rowItem, rowsOf, openSheet, kv, slot3d, contactBtns, saveCsv, waLink, firstName, openBusiness, view, rememberView } = ui;
    const nameOf = (p) => p.business || p.name || p.email || '—';
    const waText = (p) => `Hi${firstName(p) ? ` ${firstName(p)}` : ''}, this is Mani from DrillRig. ${STEPS[p.step - 1].wa.replace(/^./, (c) => c.toUpperCase())} https://drillrig.in`;
    const missing = (what) => h('div', { class: 'card empty' }, [h('strong', { text: `${what} is not on the server yet` }), h('p', { class: 'note', text: 'Run supabase/drillrig/0042_steps_and_day_message.sql in the Supabase SQL editor, then tap Refresh.' })]);

    function personSheet(p) {
        openSheet({ who: p.user_id || p.company_id, title: nameOf(p), sub: [p.business ? p.name : '', p.phone].filter(Boolean).join(' · '), chips: [], body: [
            p.phone ? h('div', { class: 'two-btn' }, [h('a', { class: 'btn', href: `tel:${p.phone}`, text: 'Call' }), h('a', { class: 'btn primary', href: waLink(p.phone, waText(p)), target: '_blank', rel: 'noopener', text: 'WhatsApp' })])
                : h('a', { class: 'btn primary', href: `mailto:${p.email}?subject=DrillRig&body=${encodeURIComponent(waText(p))}`, text: 'Send a mail' }),
            h('section', { class: 'sh-sec' }, [h('h4', { text: 'Steps' }), h('div', { class: 'st-list' }, STEPS.map((s) => h('div', { class: p.step >= s.n ? 'on' : null }, [h('i', { 'aria-hidden': 'true', text: p.step >= s.n ? '✓' : String(s.n) }), h('span', { text: s.label }), p.step >= s.n ? null : h('small', { text: 'Not yet' })])))]),
            kv([['Joined', day(p.created_at)], ['Last used', when(p.last_at)], ['Bills', num(p.bills)], ['Mobile', p.phone || 'Not given'], ['Mail', p.email]]),
            p.company_id ? h('button', { type: 'button', class: 'btn', text: 'Open the business', onclick: () => openBusiness(p.company_id) }) : null] });
    }

    /** Where most new people stop, one line for the Today page on a computer. null = nothing to say. */
    async function stopCard(go) {
        try {
            const f = funnel(await cachedRpc('drillrig_admin_steps'), 30);
            return f.worst && f.worst.stay.length ? h('section', { class: 'td-part is-steps' }, [h('div', { class: 'td-hrow' }, [h('h2', { class: 'td-h', text: 'Where new people stop' }), h('button', { type: 'button', class: 'td-all', text: 'Open', onclick: () => go('steps') })]),
                h('div', { class: 'card td-list' }, h('div', { class: 'td-row', role: 'button', tabindex: 0, onclick: () => go('steps') }, [slot3d('td-pic', 'clipboard-list', 34), h('div', { class: 'td-main' }, [h('strong', { text: `After: ${f.worst.label}` }), h('small', { text: `${num(f.worst.stay.length)} of ${num(f.total)} did not go further, 30 days` })])]))]) : null;
        } catch { return null; }
    }

    async function steps() {
        let people;
        try { people = await cachedRpc('drillrig_admin_steps'); } catch (e) { if (!/drillrig_admin_steps/.test(e?.message || '')) throw e; body.replaceChildren(missing('This page')); return; }
        const st = { span: 30, at: null, ...(view.steps || {}) };
        const slot = h('div', { class: 'stack' });
        const set = (x) => { Object.assign(st, x); rememberView('steps', st); draw(); };
        function draw() {
            const f = funnel(people, st.span);
            const at = f.steps.find((s) => s.n === st.at) || f.worst || f.steps[0];
            const list = h('div', { class: 'card', id: 'stopList' }, rowsOf(at.stay.map((p) => rowItem({ who: p.user_id || p.company_id || null, name: nameOf(p), title: nameOf(p),
                sub: `joined ${when(p.created_at)}`, meta: `last used ${when(p.last_at)}${p.step >= 5 ? ` · ${num(p.bills)} bill${p.bills === 1 ? '' : 's'}` : ''}`,
                side: contactBtns(p.phone, waText(p)), onOpen: () => personSheet(p) })), 'Nobody here'));
            slot.replaceChildren(...[
                h('div', { class: 'fchips', role: 'group', 'aria-label': 'Joined in' }, [[7, 'Joined in 7 days'], [30, '30 days'], [0, 'Everyone']].map(([k, label]) =>
                    h('button', { type: 'button', class: `fchip${k === st.span ? ' on' : ''}`, 'aria-pressed': String(k === st.span), text: label, onclick: () => set({ span: k, at: null }) }))),
                f.worst ? h('div', { class: 'card st-top' }, [slot3d('', 'clipboard-list', 38), h('div', {}, [h('strong', { text: `Most people stop after: ${f.worst.label}` }), h('small', { text: `${num(f.worst.stay.length)} of ${num(f.total)} did not go further.` })])]) : null,
                h('div', { class: 'card st-card' }, f.steps.map((s) => h('button', { type: 'button', class: `st${s === at ? ' on' : ''}${s === f.worst ? ' worst' : ''}`, 'aria-pressed': String(s === at), onclick: () => { set({ at: s.n }); document.getElementById('stopHead')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }, [
                    h('span', { class: 'st-t' }, [h('b', { text: `${s.n}. ${s.label}` }), h('strong', { text: num(s.reached) })]),
                    h('span', { class: 'pb' }, h('i', { style: `width:${s.pct}%` })),
                    h('small', { text: s.n === 6 ? `${s.pct}% of all` : s.stay.length ? `${num(s.stay.length)} stopped after this` : 'Nobody stopped here' })]))),
                h('h2', { id: 'stopHead', text: `${at.stopped} · ${num(at.stay.length)}` }), list,
                at.stay.length ? h('button', { type: 'button', class: 'btn', text: 'Download this list (CSV)', onclick: () => saveCsv(`step-${at.n}`, ['Business', 'Name', 'Mobile', 'Mail', 'Joined', 'Last used', 'Bills'], at.stay.map((p) => [p.business || '', p.name || '', p.phone || '', p.email, day(p.created_at), day(p.last_at), p.bills])) }) : null
            ].filter(Boolean));
        }
        body.replaceChildren(slot);
        draw();
    }

    /** Home: the 9 PM message, on or off, and "Send now". Never throws. */
    async function dayCard() {
        let d;
        try { d = await cachedRpc('drillrig_admin_day_message'); } catch { return null; }
        const box = h('section', { id: 'dayMsg' });
        const draw = () => {
            const flip = h('button', { type: 'button', class: 'sw-row', role: 'switch', 'aria-checked': String(d.on), onclick: async () => {
                flip.disabled = true;
                try { d = await write('drillrig_admin_day_message', { p_on: !d.on }); toast(d.on ? 'On. Comes every day at 9 PM.' : 'Off'); } catch (e) { toast(e.message); }
                draw();
            } }, [slot3d('', 'bell', 36), h('span', {}, [h('strong', { text: '9 PM message' }), h('small', { text: 'Who came, new people and bills of the day, on your phone.' })]), h('i', { class: 'sw', 'aria-hidden': 'true' })]);
            const test = h('button', { type: 'button', class: 'btn sm', text: 'Send now', onclick: async () => {
                test.disabled = true;
                try { const r = await write('drillrig_admin_day_test'); toast(r.phones ? 'Sent. It shows on your phone in a few seconds.' : 'Turn on Phone alerts in the app first.'); } catch (e) { toast(e.message); }
                test.disabled = false;
            } });
            box.replaceChildren(h('div', { class: 'card' }, [flip, d.phones ? h('div', { class: 'act-row' }, [h('small', { class: 'muted', text: `Goes to ${num(d.phones)} of your phones or browsers` }), test])
                : h('p', { class: 'note', text: 'No phone yet: open the app, tap the bell and turn on Phone alerts.' })]));
        };
        draw();
        return box;
    }
    return { stopCard, steps, dayCard };
}
