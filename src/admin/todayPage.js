// The first page of the super admin, "Today", and "My messages" (owner's pick, canvas boards 4 and 6, 25 Dec 2026;
// server: supabase/drillrig/0062). Today: six numbers beside the time before, who is new and how far they came, whose
// last bill is 10 days old. My messages: what comes to the phone at once, and the 9 PM report.
import { shortRupee } from '../../supabase/functions/drillrig-push/messages.js';

/* ---------- pure: used by the tests ---------- */
export const SPANS = [['today', 'Today'], ['yesterday', 'Yesterday'], ['week', '7 days'], ['month', 'Month']];
export const BEFORE = { today: 'yesterday', yesterday: 'the day before', week: '7 days before', month: 'last month' };
const NEW_IN = { today: 'New today', yesterday: 'New yesterday', week: 'New in 7 days', month: 'New this month' };
const s = (n, one, many = `${one}s`) => `${Number(n || 0).toLocaleString('en-IN')} ${Number(n) === 1 ? one : many}`;

/** The town in "2/14, Main Road, Salem - 636 001, Tamil Nadu": the last part that is neither the state nor the PIN. */
export function placeOf(address) {
    const parts = String(address || '').split(/[,\n;]+/).map((x) => x.replace(/\b\d{3}\s?\d{3}\b/g, '').replace(/\bpin(code)?\b/ig, '').replace(/^[\s\-–.:]+|[\s\-–.:]+$/g, '').trim())
        .filter((x) => /\p{L}{3}/u.test(x) && !/^(tamil ?nadu|t\.?n\.?|kerala|karnataka|andhra( pradesh)?|telangana|puducherry|india)$/i.test(x));
    return (parts.at(-1) || '').replace(/\s+/g, ' ').slice(0, 30);
}
/** How far a new person came, in a few words. */
export function howFar(p) {
    const bills = Number(p.bills) || 0;
    return bills > 1 ? s(bills, 'bill') : bills ? 'made the first bill' : p.rates ? 'rates saved, no bill yet' : p.details ? 'details saved, no bill yet' : 'no company details yet';
}
/** The six boxes: [picture, name, number, line under it, tab a tap opens]. */
export function boxes(d) {
    const a = d.now; const b = d.before; const w = BEFORE[d.span]; const num = (n) => Number(n || 0).toLocaleString('en-IN');
    return [
        ['users', 'New users', num(a.new), `${w} ${num(b.new)}`, ''],
        ['phone-user', 'Opened the app', num(a.came), `${w} ${num(b.came)}`, 'usage'],
        ['receipt', 'Bills made', num(a.bills), a.bills ? `by ${s(a.makers, 'business', 'businesses')}` : `${w} ${num(b.bills)}`, ''],
        ['indian-rupee', 'Bill amount', shortRupee(a.amount), `${w} ${shortRupee(b.amount)}`, ''],
        ['drill', 'Drilled', `${num(a.feet)} ft`, a.bores ? s(a.bores, 'bore') : `${w} ${num(b.feet)} ft`, ''],
        ['sparkles', 'First bill ever', num(a.first), a.first && a.new ? `${num(a.first_new)} joined ${{ today: 'today', yesterday: 'that day' }[d.span] || 'in this time'}` : `${w} ${num(b.first)}`, '']
    ];
}
export const AT_ONCE = [
    ['payment', 'wallet', 'Payment to check', ''], ['ticket', 'headphones', 'Help ticket', ''], ['person', 'users', 'New user', 'More than 3 in an hour come as one'], ['first', 'sparkles', 'First bill of a new user', ''],
    ['error', 'wrench', 'App error', 'Same error on 2 phones or more'], ['tester', 'play-store', 'Play Store tester', ''], ['bill', 'receipt', 'Every bill', 'Too many, better at 9 PM']];

const FEW = 8;

/** ui = the admin page's own helpers (h, rowItem, …), so every page looks the same. */
export function todayPages(ui) {
    const { h, body, num, when, cachedRpc, write, toast, slot3d, rowsOf, openSheet, kv, waLink, firstName, firstBillText, go, openBusiness, isMissing } = ui;
    const notThere = (e) => isMissing(e) || /drillrig_admin_(today|alerts)/.test(e?.message || '');
    let kept = 'today'; // the days looked at last; a new visit starts with Today
    let first = /[#&]to=stopped/.test(location.hash); // the 9 PM message "3 stopped using DrillRig" opened this page
    const wantsStopped = () => { const yes = first || /[#&]to=stopped/.test(location.hash); first = false; return yes; };

    const call = (phone) => (phone ? h('a', { class: 'btn td-call', href: `tel:${phone}`, text: 'Call', onclick: (e) => e.stopPropagation(), onkeydown: (e) => e.stopPropagation() }) : h('small', { class: 'rw-time', text: 'No mobile' }));
    const row = ({ pic, title, sub, phone, onOpen }) => h('div', { class: 'td-row', role: 'button', tabindex: 0, onclick: onOpen, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(); } } }, [
        pic, h('div', { class: 'td-main' }, [h('strong', { text: title }), h('small', { text: sub })]), call(phone)]);
    /** Signed in, no business yet: what is known, and a ready message. */
    function noBusiness(p) {
        const wa = waLink(p.phone, firstBillText(p));
        openSheet({ title: p.name || p.email || 'No name', sub: 'No business name yet', mono: 'users', body: [
            p.phone ? h('div', { class: 'two-btn' }, [h('a', { class: 'btn', href: `tel:${p.phone}`, text: 'Call' }), h('a', { class: 'btn primary', href: wa, target: '_blank', rel: 'noopener', text: 'WhatsApp' })]) : null,
            kv([['Signed in', when(p.created_at)], ['Mobile', p.phone || 'Not known'], ['Mail', p.email, true]])] });
    }
    function personRow(p) {
        if (!p.company_id) return row({ pic: slot3d('td-pic', 'users', 34), title: 'No business name yet', sub: `${firstName(p) || p.email || 'Somebody'} · signed in ${when(p.created_at)}`, phone: p.phone, onOpen: () => noBusiness(p) });
        const staff = p.role !== 'owner';
        return row({ pic: slot3d('td-pic', staff ? 'worker-helper' : 'rig', 34, staff ? undefined : p.color || 'green'), title: staff ? p.name || p.email : p.business,
            sub: staff ? `Staff of ${p.business}` : [placeOf(p.address), howFar(p)].filter(Boolean).join(' · '), phone: p.phone, onOpen: () => openBusiness(p.company_id) });
    }
    const stoppedRow = (b) => row({ pic: slot3d('td-pic', 'clock', 34), title: b.business, sub: `${s(b.bills, 'bill')} before, last on ${new Date(`${b.last_day}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`, phone: b.phone, onOpen: () => openBusiness(b.company_id) });
    /** The first 8, then all with one tap. */
    function list(items, draw, empty) {
        const card = h('div', { class: 'card td-list' });
        const paint = (all) => card.replaceChildren(rowsOf((all ? items : items.slice(0, FEW)).map(draw), empty), ...(!all && items.length > FEW ? [h('button', { type: 'button', class: 'btn td-more', text: `Show all ${num(items.length)}`, onclick: () => paint(true) })] : []));
        paint(false);
        return card;
    }

    /** The top of the first page. null = the server does not have 0062 yet (the page shows the older parts). */
    async function todayTop() {
        const toStopped = wantsStopped();
        let span = toStopped ? 'today' : kept;
        const get = (k) => cachedRpc('drillrig_admin_today', { p_span: k }, 60e3);
        let d;
        try { d = await get(span); } catch (e) { if (notThere(e)) return null; return h('div', { class: 'card empty', text: e.message }); }
        if (!d?.now) return null;
        const box = h('section', { id: 'todayTop', class: 'stack' });
        const chips = h('div', { class: 'td-chips', role: 'group', 'aria-label': 'Which days' }, SPANS.map(([k, label]) => h('button', { type: 'button', 'data-span': k, text: label, onclick: () => pick(k) })));
        const slot = h('div', { class: 'stack' });
        let asked = 0;
        async function pick(k) {
            const mine = ++asked;
            span = kept = k; paint(); slot.classList.add('is-wait');
            try { const x = await get(k); if (mine !== asked) return; d = x; draw(); } catch (e) { if (mine === asked) toast(e.message); }
            if (mine === asked) slot.classList.remove('is-wait');
        }
        const paint = () => chips.querySelectorAll('button').forEach((b) => { const on = b.dataset.span === span; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
        function draw() {
            slot.replaceChildren(...[
                h('div', { class: 'td-grid' }, boxes(d).map(([pic, name, big, small, tab]) => h(tab ? 'button' : 'div', { class: 'card td-box', type: tab ? 'button' : null, 'data-box': pic, onclick: tab ? () => go(tab) : null }, [
                    h('span', { class: 'td-name' }, [slot3d('td-ic', pic, 24), name]), h('strong', { text: big }), h('small', { text: small })]))),
                h('h2', { class: 'td-h', text: NEW_IN[d.span] }), list(d.people, personRow, 'Nobody new'),
                d.stopped.length ? h('h2', { class: 'td-h', id: 'tdStopped', text: 'No bill for 10 days' }) : null, d.stopped.length ? list(d.stopped, stoppedRow, '') : null
            ].filter(Boolean));
        }
        paint(); draw();
        box.append(chips, slot);
        if (toStopped) setTimeout(() => box.querySelector('#tdStopped')?.scrollIntoView({ block: 'start' }), 80);
        return box;
    }

    /** What comes to the phone. */
    async function alerts() {
        let d;
        try { d = await cachedRpc('drillrig_admin_alerts'); } catch (e) {
            if (!notThere(e)) throw e;
            body.replaceChildren(h('div', { class: 'card empty' }, [h('strong', { text: 'My messages are not on the server yet' }), h('p', { class: 'note', text: 'Run supabase/drillrig/0062_admin_alerts_today.sql in the Supabase SQL editor, then tap Refresh.' })]));
            return;
        }
        const line = ([key, pic, title, sub]) => {
            const b = h('button', { type: 'button', class: 'sw-row td-sw', role: 'switch', 'data-key': key, 'aria-checked': String(d[key]), onclick: async () => {
                const to = !d[key];
                b.disabled = true; b.setAttribute('aria-checked', String(to));
                try { d = await write('drillrig_admin_alerts', { p: { [key]: to } }); toast(d[key] ? 'On' : 'Off'); } catch (e) { toast(e.message); }
                b.setAttribute('aria-checked', String(d[key])); b.disabled = false;
            } }, [slot3d('td-pic', pic, 34), h('span', {}, [h('strong', { text: title }), sub ? h('small', { text: sub }) : null]), h('i', { class: 'sw', 'aria-hidden': 'true' })]);
            return b;
        };
        const test = h('button', { type: 'button', class: 'btn', text: 'Send now', onclick: async () => {
            test.disabled = true;
            try { const r = await write('drillrig_admin_day_test'); toast(r.phones ? 'Sent. It shows on your phone in a few seconds.' : 'Turn on Phone alerts in the app first.'); } catch (e) { toast(e.message); }
            test.disabled = false;
        } });
        const card = (rows, more) => h('div', { class: 'card td-list' }, [...rows.map(line), more].filter(Boolean));
        body.replaceChildren(
            d.phones ? '' : h('p', { class: 'card note', text: 'No phone yet: open the app, tap the bell and turn on Phone alerts.' }),
            h('h2', { class: 'td-h', text: 'At once' }), card(AT_ONCE),
            h('h2', { class: 'td-h', text: 'Once a day' }), card([['day', 'bar-chart-3', 'Day report at 9 PM', 'Users, bills, amount, feet']], d.phones ? h('div', { class: 'td-foot' }, [h('small', { text: `Goes to ${s(d.phones, 'phone or browser', 'phones or browsers')} of yours` }), test]) : null),
            card([['quiet', 'clock', 'Quiet from 10 PM to 7 AM', 'Only payments and tickets come']]));
    }
    return { todayTop, alerts };
}
