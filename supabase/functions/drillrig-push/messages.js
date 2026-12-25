// The words on the phone message for instant alerts (22 Dec 2026). Pure: tested in tests/alertMessages.test.js.
const cut = (s, n) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
export const rupee = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
const day = (ymd) => String(ymd || '').split('-').reverse().slice(0, 2).join('/');

/** What changes in a payment: "₹5,000 → ₹50,000, Cash → UPI". */
function payChange(info) {
    const parts = [Number(info.to) !== Number(info.was) ? `${rupee(info.was)} → ${rupee(info.to)}` : rupee(info.was)];
    if (info.toMode && info.toMode !== info.wasMode) parts.push(`${info.wasMode || 'Cash'} → ${info.toMode}`);
    if (info.toDate && info.toDate !== info.wasDate) parts.push(`date ${day(info.toDate)}`);
    if (Number(info.toDiscount) > 0) parts.push(`discount ${rupee(info.toDiscount)}`);
    return parts.join(', ');
}
/** The same question in two short lines, for the Notifications page: { ask: 'remove a payment?', about: '₹5,000 Cash, bill AB-168, Murugan' }. */
export function askShort(kind, info = {}) {
    const bill = [info.billNo ? `bill ${info.billNo}` : 'new bill', info.cust].filter(Boolean).join(', ');
    const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
    switch (kind) {
        case 'skip_work': return { ask: 'skip work details?', about: cap(bill) };
        case 'pay_remove': return { ask: 'remove a payment?', about: `${rupee(info.was)}${info.wasMode ? ` ${info.wasMode}` : ''}, ${bill}` };
        case 'pay_edit': return { ask: 'change a payment?', about: `${payChange(info)}, ${bill}` };
        case 'bill_delete': return { ask: 'delete a bill?', about: `${cap(bill)}, ${rupee(info.total)}` };
        case 'discount': return { ask: 'give a discount?', about: `${rupee(info.discount)} on ${bill}` };
        case 'bill_change': return { ask: 'change the bill total?', about: `${rupee(info.total)} → ${rupee(info.toTotal)}, ${bill}` };
        default: return { ask: 'is it OK?', about: cap(bill) };
    }
}

/** What is asked, in one line: used on the phone message. info: see drillrig_ask (SQL 0038). */
export function askLine(kind, info = {}) {
    const no = info.billNo ? `bill ${info.billNo}` : 'a new bill';
    const who = info.cust ? ` (${info.cust})` : '';
    switch (kind) {
        case 'skip_work': return `Skip work details for ${no}${who}?`;
        case 'pay_remove': return `Remove the payment ${rupee(info.was)}${info.wasMode ? ` ${info.wasMode}` : ''} from ${no}${who}?`;
        case 'pay_edit': return `Change a payment on ${no}${who}: ${payChange(info)}?`;
        case 'bill_delete': return `Delete ${no}${who}, ${rupee(info.total)}?`;
        case 'discount': return `Give ${rupee(info.discount)} discount on ${no}${who}?`;
        case 'bill_change': return `Change ${no}${who} from ${rupee(info.total)} to ${rupee(info.toTotal)}?`;
        default: return `Something needs your OK on ${no}.`;
    }
}

/** The picture of a question (also on the Notifications page). */
export const ASK_PIC = { skip_work: 'clipboard-list', pay_edit: 'wallet', pay_remove: 'wallet', bill_delete: 'trash-2', discount: 'calculator', bill_change: 'file-text' };
/** Every picture a message can have: public/msg/<name>.png (scripts/message-pictures.mjs). The phone's own reminders bring theirs in `art`. */
export const MESSAGE_PICS = ['receipt', 'coins', 'users', 'key', 'wallet', 'clipboard-list', 'trash-2', 'calculator', 'file-text', 'play-store', 'bar-chart-3', 'trending-up', 'bell', 'gift', 'wrench', 'sparkles', 'headphones',
    'landmark', 'indian-rupee', 'cylinder', 'gauge', 'database-backup', 'compressor', 'drill', 'hammer', 'fuel', 'calendar-check'];
const TICKET_PIC = { problem: 'wrench', idea: 'sparkles', question: 'headphones' };
const open = (t) => [{ a: 'open', t }];

/** One alert → { title, body, url, tag, pic, acts }. `a` (approval) is there for ask / answer.
 *  pic: public/msg/<pic>.png · acts: buttons under the message ('open' = the same as a tap, 'later' = only closes it). */
export function alertMessage(kind, d = {}, a = null) {
    if (kind === 'bill') {
        const quote = d.docType !== 'INVOICE';
        const site = [d.custName, d.place, Number(d.feet) > 0 ? `${d.feet} ft` : ''].filter(Boolean).join(', ');
        return { title: cut(`New ${quote ? 'quotation' : 'bill'} ${rupee(d.total)}`, 70), body: cut([`${d.by || 'Staff'} made ${d.billNo || 'it'}`, site].filter(Boolean).join('. '), 180), url: `./?openbill=${encodeURIComponent(d.billId || '')}`, tag: `bill-${d.billId}`, pic: 'receipt', acts: open(quote ? 'Open' : 'Open bill') };
    }
    if (kind === 'paid') {
        const left = d.due === undefined || d.due === null ? '' : Number(d.due) > 0 ? `${rupee(d.due)} left` : 'fully paid';
        return { title: cut(`Got ${rupee(d.amount)}${d.mode ? ` by ${d.mode}` : ''}`, 70), body: cut([`Bill ${[d.billNo, d.custName].filter(Boolean).join(', ')}`, `Taken by ${d.by}${left ? `, ${left}` : ''}`].join('. '), 180), url: `./?openbill=${encodeURIComponent(d.billId || '')}`, tag: `paid-${d.billId}-${d.amount}`, pic: 'coins', acts: open('Open bill') };
    }
    if (kind === 'joined') {
        const role = { owner: 'an owner', manager: 'a manager', office: 'office staff' }[d.role] || 'staff';
        return { title: cut(`${d.by} joined`, 70), body: `They can use DrillRig now as ${role}.`, url: './?reminders=1', tag: `joined-${d.by}`, pic: 'users' };
    }
    // From a staff person's own page "My work" (SQL 0061): their details to check, or "something is wrong". Never a number.
    if (kind === 'staff') {
        const details = d.what === 'details';
        return { title: cut(details ? `${d.by || 'Staff'} sent the details` : `${d.by || 'Staff'}: something is wrong`, 70), body: details ? 'Check once, then it is saved.' : cut(d.text || 'Open DrillRig to see it.', 180), url: './?reminders=1', tag: `staff-${d.what}-${d.by}`, pic: details ? 'file-text' : 'headphones', acts: open(details ? 'Check' : 'Read') };
    }
    if (kind === 'tester') return { title: 'Your Play Store app is ready', body: 'Tap here to install it. It takes 1 minute.', url: './?playapp=1', tag: 'play-app', pic: 'play-store', acts: open('Install') };
    if (kind === 'store') return { title: 'DrillRig is on Play Store', body: 'Tap here to install it. All your bills are already there.', url: './?playapp=1', tag: 'play-app', pic: 'play-store', acts: open('Install') };
    // The super admin's 9 PM message (SQL 0042): only counts, no names.
    if (kind === 'day') {
        const n = (v, one, many) => `${Number(v) || 0} ${Number(v) === 1 ? one : many}`;
        const body = [Number(d.new) > 0 ? `${d.new} new` : 'Nobody new', Number(d.bills) > 0 ? `${n(d.makers, 'person', 'people')} made bills` : '',
            Number(d.payments) > 0 ? `${n(d.payments, 'payment', 'payments')} to check` : '', Number(d.testers) > 0 ? `${n(d.testers, 'Play tester', 'Play testers')} to add` : ''].filter(Boolean).join(' · ');
        return { title: `Today: ${n(d.came, 'person', 'people')} came, ${n(d.bills, 'bill', 'bills')}`, body, url: './admin.html#tab=usage', tag: 'day-message', pic: 'bar-chart-3' };
    }
    // 8 PM to the owner (SQL 0044): the same numbers as the Today card on Home.
    if (kind === 'today') {
        const bores = Number(d.bores) || 0;
        return { title: bores ? `Today: ${bores} bore${bores === 1 ? '' : 's'}, ${(Number(d.feet) || 0).toLocaleString('en-IN')} ft` : 'Today: no bore', body: `Got ${rupee(d.got)}, spent ${rupee(d.spent)}`, url: './', tag: 'today', pic: 'trending-up' };
    }
    // A wish or message from the super admin (SQL 0046).
    if (kind === 'notice') return d.title ? { title: cut(d.title, 70), body: cut(d.body || 'Open DrillRig to see it.', 180), url: './', tag: `notice-${d.id}`, pic: 'bell' } : null;
    // Help tickets (SQL 0056): to the super admin (new, written more, not OK yet), and our answer to the person who asked.
    if (kind === 'ticket') {
        const what = { problem: 'Problem', idea: 'Idea', question: 'Question' }[d.kind] || 'Ticket';
        const title = d.step === 'not_yet' ? `Not OK yet · T-${d.id}` : d.step === 'more' ? `Wrote more · T-${d.id}` : `${what} · T-${d.id}`;
        return { title: cut(title, 70), body: cut([d.business, d.step === 'not_yet' ? '' : d.text].filter(Boolean).join(' · '), 180), url: './admin.html#tab=tickets', tag: `ticket-${d.id}`, pic: TICKET_PIC[d.kind] || 'headphones', acts: open('Answer') };
    }
    if (kind === 'ticket_answer') return { title: 'DrillRig answered you', body: cut(d.text || 'Tap to read the answer.', 180), url: `./?ticket=${encodeURIComponent(d.id || '')}`, tag: `ticket-${d.id}`, pic: 'headphones', acts: open('Read') };
    if (kind === 'refer') { // rupees since SQL 0058 (24 Dec 2026); days only for somebody who joined before that
        const money = Number(d.rupees) > 0;
        const got = money ? rupee(d.rupees) : `${d.days} free day${Number(d.days) === 1 ? '' : 's'}${Number(d.rigs) > 1 ? ' on each rig' : ''}`;
        const some = money || Number(d.days) > 0;
        const m = d.step === 'joined' ? [`${d.name} joined with your code`, `When they make ${d.need} bills${d.use_days > 0 ? ` and use DrillRig for ${d.use_days} days` : ''}, you get ${money ? `${got} off your plan` : 'your gift'}.`]
            : d.step === 'done' ? [some ? `You got ${got}` : `${d.name} finished`, some ? `${d.name} made their first bills. ${money ? 'It is in My balance: use it to buy your DrillRig plan. It cannot be withdrawn.' : 'Tap to see your plan date.'}` : 'You reached this year\'s limit of friends.']
            : [`You got ${got}`, `You joined through ${d.name} and made your first bills.${money ? ' It is in My balance.' : ''}`];
        return { title: cut(m[0], 70), body: cut(m[1], 180), url: './?refer=1', tag: `refer-${d.step}-${d.name}`, pic: 'gift' };
    }
    if (kind === 'ask' && a) {
        return { title: cut(`${a.by} needs your OK`, 70), body: cut(`${askLine(a.kind, a.info)}${a.info?.note ? ` "${a.info.note}"` : ''}`, 220), url: './?reminders=1', tag: `ask-${a.id}`, pic: ASK_PIC[a.kind] || 'key' };
    }
    if (kind === 'answer' && a) {
        const yes = a.status === 'yes';
        const what = askLine(a.kind, a.info).replace(/\?$/, '');
        return { title: cut(yes ? `${a.answered_by} said yes` : `${a.answered_by} did not allow it`, 70), body: cut(yes && a.kind !== 'bill_delete' ? `${what}. Open DrillRig to finish.` : what, 220), url: './?reminders=1', tag: `ask-${a.id}`, pic: ASK_PIC[a.kind] || 'key' };
    }
    return null;
}

const MANY_PIC = { bill: 'receipt', paid: 'coins', joined: 'users' };
/** Many of one kind at once (a phone that was offline all day): one message, not ten. Asks and answers never join. */
export function joinAlerts(rows, max = 3) {
    const out = [];
    for (const kind of ['ask', 'answer', 'staff', 'bill', 'paid', 'joined', 'tester', 'store', 'day', 'today', 'refer', 'notice', 'ticket', 'ticket_answer']) {
        const list = rows.filter((r) => r.kind === kind);
        if (!list.length) continue;
        if (kind === 'ask' || kind === 'answer' || kind === 'staff' || kind === 'refer' || kind === 'notice' || kind.startsWith('ticket') || list.length <= max) { out.push(...list); continue; }
        const sum = list.reduce((t, r) => t + (Number(kind === 'paid' ? r.data.amount : r.data.total) || 0), 0);
        const people = [...new Set(list.map((r) => r.data.by).filter(Boolean))].join(', ');
        out.push({ kind, many: { title: kind === 'bill' ? `${list.length} new bills, ${rupee(sum)}` : kind === 'paid' ? `Got ${rupee(sum)}, ${list.length} payments` : `${list.length} people joined`, body: cut(people, 180), url: './', tag: `many-${kind}`, pic: MANY_PIC[kind] || 'bell' } });
    }
    return out;
}

// ── Once a day: the reminders (the phone's own list, see phoneReminders.js collectItems) ──
const KIND_PIC = { papers: 'file-text', service: 'wrench', emi: 'landmark', payments: 'indian-rupee', stock: 'cylinder', readings: 'gauge', storage: 'database-backup' };
/** "Mark today's attendance" (25 Dec 2026): an item with its own hour. marked = how many of its people have a mark today; nobody left = no message. */
export function attendMessage(item, marked) {
    const all = Array.isArray(item?.ids) ? item.ids.length : 0;
    const left = all - Math.max(0, Number(marked) || 0);
    if (!all || left <= 0) return null;
    return { title: 'Mark today\'s attendance', body: left === all ? (all === 1 ? 'Not marked yet.' : 'Nobody is marked yet.') : `${left} of ${all} not marked yet.`, url: './?reminders=1&card=attendance', tag: 'attendance', pic: 'calendar-check', acts: open('Mark now') };
}
const daysTo = (ymd, today) => Math.round((Date.parse(`${ymd}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
const inDays = (n) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`);
const lateBy = (n) => `${-n} day${n === -1 ? '' : 's'}`;
/** The due items of today as one message, or null. An item with `what` and `till` (one paper, one EMI) says the days as they are today. */
export function dailyMessage(items, kinds, today) {
    // "Phone storage full" (kind storage, 16 Dec 2026) always goes: there is no switch for it.
    const due = (items || []).filter((x) => x && x.title && (x.kind === 'storage' || (kinds || []).includes(String(x.kind))) && (!x.on || x.on <= today) && (!x.until || x.until >= today));
    if (!due.length) return null;
    if (due.length > 1) return { title: `${due.length} things to do`, body: cut(due.map((x) => x.title).join(' · '), 180), pic: 'bell', acts: open('Open'), n: due.length };
    const x = due[0];
    const days = x.what && /^\d{4}-\d\d-\d\d$/.test(x.till || '') ? daysTo(x.till, today) : NaN;
    const out = { title: cut(x.title, 60), body: cut(x.text || 'Open DrillRig to see it.', 180), url: `./?reminders=1&card=${encodeURIComponent(x.kind)}`, pic: /^[a-z0-9-]{1,30}$/.test(x.art || '') ? x.art : KIND_PIC[x.kind] || 'bell', acts: open('Open'), n: 1 };
    if (Number.isNaN(days)) return out;
    const later = { a: 'later', t: 'Tomorrow' };
    // The day comes first in the second line: a closed message on Android cuts its title (owner, 24 Dec 2026).
    const emi = x.kind === 'emi';
    const when = emi ? (days < 0 ? `${lateBy(days)} late` : `Due ${inDays(days)}`) : days < 0 ? `Ended ${lateBy(days)} ago` : `Ends ${inDays(days)}`;
    return { ...out, title: cut(x.what, 60), body: cut([when, x.who, x.text].filter(Boolean).join('. '), 180), acts: [...open(emi ? 'Paid' : 'New date'), later] };
}
