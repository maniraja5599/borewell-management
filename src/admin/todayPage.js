// The first page of the super admin, "Today", and "My messages" (owner's pick, canvas boards 4 and 6, 25 Dec 2026;
// server: supabase/drillrig/0062). Today: six numbers beside the time before, who is new and how far they came, whose
// last bill is 10 days old. My messages: what comes to the phone at once, and the 9 PM report.
// 30 Dec 2026 (owner's pick "look A", server 0090): new users big and green with the last 14 days, four boxes, Chittu, what waits, who is new.
import { shortRupee } from '../../supabase/functions/drillrig-push/messages.js';
import { chittuLines } from './chittuPage.js';
import bird from './pics/chittu.webp';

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
/** The four white boxes: [picture, name, number, line under it, tab a tap opens]. */
export function boxes(d) {
    const a = d.now, b = d.before, w = BEFORE[d.span] || 'before';
    const num = (n) => Number(n || 0).toLocaleString('en-IN');
    return [
        ['phone-user', 'Opened the app', num(a.came), `${w} ${num(b.came)}`, 'usage'],
        ['receipt', 'Bills made', num(a.bills), a.bills ? `by ${s(a.makers, 'business', 'businesses')}` : `${w} ${num(b.bills)}`, ''],
        ['indian-rupee', 'Bill amount', shortRupee(a.amount), `${w} ${shortRupee(b.amount)}`, ''],
        ['drill', 'Drilled', `${num(a.feet)} ft`, a.bores ? s(a.bores, 'bore') : `${w} ${num(b.feet)} ft`, '']
    ];
}
/** "7 more than yesterday" / "3 less than yesterday" / "the same as yesterday". */
export function against(d) {
    const k = Number(d.now.new || 0) - Number(d.before.new || 0); const w = BEFORE[d.span] || 'before';
    return k ? `${Math.abs(k).toLocaleString('en-IN')} ${k > 0 ? 'more' : 'less'} than ${w}` : `the same as ${w}`;
}
/** Which of the 14 bars belong to the days chosen: those are white. */
export const inSpan = (span, i, n = 14) => (span === 'today' ? i === n - 1 : span === 'yesterday' ? i === n - 2 : span === 'week' ? i >= n - 7 : true);
export const AT_ONCE = [
    ['payment', 'wallet', 'Payment to check', ''], ['ticket', 'headphones', 'Help ticket', ''], ['person', 'users', 'New user', 'More than 3 in an hour come as one'], ['first', 'sparkles', 'First bill of a new user', ''],
    ['error', 'wrench', 'App error', 'Same error on 2 phones or more'], ['tester', 'play-store', 'Play Store tester', ''], ['bill', 'receipt', 'Every bill', 'Too many, better at 9 PM']];

const FEW = 4;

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
    /** A heading with "See all 32" beside it, and the first four; one tap shows all. */
    function part(title, items, draw, empty, { id, note } = {}) {
        const card = h('div', { class: 'card td-list' });
        const all = items.length > FEW ? h('button', { type: 'button', class: 'td-all', text: `See all ${num(items.length)}`, onclick: () => { card.replaceChildren(rowsOf(items.map(draw), empty)); all.remove(); } }) : null;
        card.replaceChildren(rowsOf(items.slice(0, FEW).map(draw), empty));
        return h('section', { class: 'td-part', id }, [h('div', { class: 'td-hrow' }, [h('h2', { class: 'td-h', text: title }), all]), note ? h('p', { class: 'td-note', text: note }) : null, card]);
    }
    /** New users: the number, against the time before, and 14 days (the server before 0090 sends no days). */
    function hero(d, more) {
        const list = more?.days || []; const top = Math.max(1, ...list.map((x) => Number(x.n))); const dd = (x) => new Date(`${x.day}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
        const up = Number(d.now.new) > Number(d.before.new); const down = Number(d.now.new) < Number(d.before.new);
        return h('button', { type: 'button', class: 'td-hero', 'data-box': 'users', onclick: () => go('users') }, [
            h('span', { class: 'td-hero-t' }, [h('span', {}, [h('small', { text: 'New users' }), h('strong', { text: num(d.now.new) })]), h('em', { class: up ? 'up' : down ? 'down' : '', text: against(d) })]),
            list.length ? h('span', { class: 'td-hbars', 'aria-hidden': 'true' }, list.map((x, i) => h('i', { class: inSpan(d.span, i, list.length) ? 'on' : null, title: `${dd(x)}: ${x.n}`, style: `height:${Math.max(6, (Number(x.n) / top) * 100)}%` }))) : null,
            list.length ? h('span', { class: 'td-hax' }, [h('span', { text: dd(list[0]) }), h('span', { text: `${list.length} days` }), h('span', { text: dd(list.at(-1)) })]) : null].filter(Boolean));
    }
    function chittuCard(c) {
        const [a, b, bad] = chittuLines(c);
        return h('button', { type: 'button', class: 'td-chittu', onclick: () => go('chittu') }, [h('img', { src: bird, alt: '', width: '78', height: '78' }), h('span', {}, [h('strong', { text: a }), h('small', { text: b }), bad ? h('small', { class: 'bad', text: bad }) : null]), h('i', { class: 'td-go', 'aria-hidden': 'true' })]);
    }

    const getDay = (k) => cachedRpc('drillrig_admin_today', { p_span: k }, 60e3);
    const getMore = (k) => cachedRpc('drillrig_admin_today_more', { p_span: k }, 60e3).catch(() => null); // before 0090: no bars, no Chittu
    const warm = () => { getDay(kept).catch(() => {}); getMore(kept); };

    /** The top of the first page. null = the server does not have 0062 yet (the page shows the older parts). */
    async function todayTop(todoCard = null, stepsCard = null, cameCard = null) {
        const toStopped = wantsStopped();
        let span = toStopped ? 'today' : kept;
        let d; let more;
        try { [d, more] = await Promise.all([getDay(span), getMore(span)]); } catch (e) { if (notThere(e)) return null; return h('div', { class: 'card empty', text: e.message }); }
        if (!d?.now) return null;
        const box = h('section', { id: 'todayTop', class: 'stack' });
        const chips = h('div', { class: 'td-chips', role: 'group', 'aria-label': 'Which days' }, SPANS.map(([k, label]) => h('button', { type: 'button', 'data-span': k, text: label, onclick: () => pick(k) })));
        const slot = h('div', { class: 'td-slot' });
        let asked = 0;
        async function pick(k) {
            const mine = ++asked;
            span = kept = k; paint(); slot.classList.add('is-wait');
            try { const [x, m] = await Promise.all([getDay(k), getMore(k)]); if (mine !== asked) return; d = x; more = m; draw(); } catch (e) { if (mine === asked) toast(e.message); }
            if (mine === asked) slot.classList.remove('is-wait');
        }
        const paint = () => chips.querySelectorAll('button').forEach((b) => { const on = b.dataset.span === span; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
        function draw() {
            const first = Number(d.now.first) || 0;
            slot.replaceChildren(...[
                hero(d, more),
                h('div', { class: 'td-grid' }, boxes(d).map(([pic, name, big, small, tab]) => h(tab ? 'button' : 'div', { class: 'card td-box', type: tab ? 'button' : null, 'data-box': pic, onclick: tab ? () => go(tab) : null }, [
                    h('span', { class: 'td-name' }, [slot3d('td-ic', pic, 24), name]), h('strong', { text: big }), h('small', { text: small })]))),
                cameCard,
                more?.chittu ? h('section', { class: 'td-part is-chittu' }, chittuCard(more.chittu)) : null,
                todoCard,
                part(NEW_IN[d.span], d.people, personRow, 'Nobody new', { note: first ? `${s(first, 'business', 'businesses')} made the first bill ever` : '' }),
                d.stopped.length ? part('No bill for 10 days', d.stopped, stoppedRow, '', { id: 'tdStopped' }) : null,
                stepsCard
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
    return { todayTop, alerts, warm };
}
