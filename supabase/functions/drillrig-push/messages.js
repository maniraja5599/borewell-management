// The words on the phone message for instant alerts (22 Dec 2026). Pure: tested in tests/alertMessages.test.js.
const cut = (s, n) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
export const rupee = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
const day = (ymd) => String(ymd || '').split('-').reverse().slice(0, 2).join('/');

/** What is asked, in one line: used on the phone message. info: see drillrig_ask (SQL 0038). */
export function askLine(kind, info = {}) {
    const no = info.billNo ? `bill ${info.billNo}` : 'a new bill';
    const who = info.cust ? ` (${info.cust})` : '';
    switch (kind) {
        case 'skip_work': return `Skip work details for ${no}${who}?`;
        case 'pay_remove': return `Remove the payment ${rupee(info.was)}${info.wasMode ? ` ${info.wasMode}` : ''} from ${no}${who}?`;
        case 'pay_edit': {
            const parts = [];
            if (Number(info.to) !== Number(info.was)) parts.push(`${rupee(info.was)} → ${rupee(info.to)}`);
            else parts.push(rupee(info.was));
            if (info.toMode && info.toMode !== info.wasMode) parts.push(`${info.wasMode || 'Cash'} → ${info.toMode}`);
            if (info.toDate && info.toDate !== info.wasDate) parts.push(`date ${day(info.toDate)}`);
            if (Number(info.toDiscount) > 0) parts.push(`discount ${rupee(info.toDiscount)}`);
            return `Change a payment on ${no}${who}: ${parts.join(', ')}?`;
        }
        case 'bill_delete': return `Delete ${no}${who}, ${rupee(info.total)}?`;
        case 'discount': return `Give ${rupee(info.discount)} discount on ${no}${who}?`;
        case 'bill_change': return `Change ${no}${who} from ${rupee(info.total)} to ${rupee(info.toTotal)}?`;
        default: return `Something needs your OK on ${no}.`;
    }
}

/** One alert → { title, body, url, tag }. `a` (approval) is there for ask / answer. */
export function alertMessage(kind, d = {}, a = null) {
    if (kind === 'bill') {
        const quote = d.docType !== 'INVOICE';
        const body = [d.by, [d.custName, d.place].filter(Boolean).join(', '), Number(d.feet) > 0 ? `${d.feet} ft` : ''].filter(Boolean).join(' · ');
        return { title: cut(`New ${quote ? 'quotation' : 'bill'} · ${d.billNo || ''} · ${rupee(d.total)}`, 70), body: cut(body, 180), url: `./?openbill=${encodeURIComponent(d.billId || '')}`, tag: `bill-${d.billId}` };
    }
    if (kind === 'paid') {
        const left = d.due === undefined || d.due === null ? '' : Number(d.due) > 0 ? `${rupee(d.due)} left` : 'fully paid';
        return { title: cut(`Payment ${rupee(d.amount)}${d.mode ? ` · ${d.mode}` : ''}`, 70), body: cut([`Bill ${d.billNo || ''}${d.custName ? ` (${d.custName})` : ''}`, `taken by ${d.by}`, left].filter(Boolean).join(' · '), 180), url: `./?openbill=${encodeURIComponent(d.billId || '')}`, tag: `paid-${d.billId}-${d.amount}` };
    }
    if (kind === 'joined') {
        const role = { owner: 'an owner', manager: 'a manager', office: 'office staff' }[d.role] || 'staff';
        return { title: cut(`${d.by} joined`, 70), body: `They can use DrillRig now as ${role}.`, url: './?reminders=1', tag: `joined-${d.by}` };
    }
    if (kind === 'tester') return { title: 'Your Play Store app is ready', body: 'Tap here to install it. It takes 1 minute.', url: './?playapp=1', tag: 'play-app' };
    if (kind === 'store') return { title: 'DrillRig is on Play Store', body: 'Tap here to install it. All your bills are already there.', url: './?playapp=1', tag: 'play-app' };
    // The super admin's 9 PM message (SQL 0042): only counts, no names.
    if (kind === 'day') {
        const n = (v, one, many) => `${Number(v) || 0} ${Number(v) === 1 ? one : many}`;
        const body = [Number(d.new) > 0 ? `${d.new} new` : 'Nobody new', Number(d.bills) > 0 ? `${n(d.makers, 'person', 'people')} made bills` : '',
            Number(d.payments) > 0 ? `${n(d.payments, 'payment', 'payments')} to check` : '', Number(d.testers) > 0 ? `${n(d.testers, 'Play tester', 'Play testers')} to add` : ''].filter(Boolean).join(' · ');
        return { title: `Today: ${n(d.came, 'person', 'people')} came, ${n(d.bills, 'bill', 'bills')}`, body, url: './admin.html#tab=usage', tag: 'day-message' };
    }
    // 8 PM to the owner (SQL 0044): the same numbers as the Today card on Home.
    if (kind === 'today') {
        const bores = Number(d.bores) || 0;
        return { title: bores ? `Today: ${bores} bore${bores === 1 ? '' : 's'}, ${(Number(d.feet) || 0).toLocaleString('en-IN')} ft` : 'Today: no bore', body: `Got ${rupee(d.got)} · Spent ${rupee(d.spent)}`, url: './', tag: 'today' };
    }
    // A wish or message from the super admin (SQL 0046).
    if (kind === 'notice') return d.title ? { title: cut(d.title, 70), body: cut(d.body || 'Open DrillRig to see it.', 180), url: './', tag: `notice-${d.id}` } : null;
    // Help tickets (SQL 0056): to the super admin (new, written more, not OK yet), and our answer to the person who asked.
    if (kind === 'ticket') {
        const what = { problem: 'Problem', idea: 'Idea', question: 'Question' }[d.kind] || 'Ticket';
        const title = d.step === 'not_yet' ? `Not OK yet · T-${d.id}` : d.step === 'more' ? `Wrote more · T-${d.id}` : `${what} · T-${d.id}`;
        return { title: cut(title, 70), body: cut([d.business, d.step === 'not_yet' ? '' : d.text].filter(Boolean).join(' · '), 180), url: './admin.html#tab=tickets', tag: `ticket-${d.id}` };
    }
    if (kind === 'ticket_answer') return { title: 'DrillRig answered you', body: cut(d.text || 'Tap to read the answer.', 180), url: `./?ticket=${encodeURIComponent(d.id || '')}`, tag: `ticket-${d.id}` };
    if (kind === 'refer') {
        const days = `${d.days} free day${Number(d.days) === 1 ? '' : 's'}${Number(d.rigs) > 1 ? ' on each rig' : ''}`;
        const m = d.step === 'joined' ? [`${d.name} joined with your code`, `When they make ${d.need} bills${d.use_days > 0 ? ` and use DrillRig for ${d.use_days} days` : ''}, you both get free days.`]
            : d.step === 'done' ? [Number(d.days) > 0 ? `You got ${days}` : `${d.name} finished`, Number(d.days) > 0 ? `${d.name} made their first bills. Tap to see your plan date.` : 'You reached this year\'s limit of friends.']
            : [`You got ${days}`, `You joined through ${d.name} and made your first bills.`];
        return { title: cut(m[0], 70), body: cut(m[1], 180), url: './?refer=1', tag: `refer-${d.step}-${d.name}` };
    }
    if (kind === 'ask' && a) {
        return { title: cut(`${a.by} needs your OK`, 70), body: cut(`${askLine(a.kind, a.info)}${a.info?.note ? ` "${a.info.note}"` : ''}`, 220), url: './?reminders=1', tag: `ask-${a.id}` };
    }
    if (kind === 'answer' && a) {
        const yes = a.status === 'yes';
        const what = askLine(a.kind, a.info).replace(/\?$/, '');
        return { title: cut(yes ? `${a.answered_by} said yes` : `${a.answered_by} did not allow it`, 70), body: cut(yes && a.kind !== 'bill_delete' ? `${what}. Open DrillRig to finish.` : what, 220), url: './?reminders=1', tag: `ask-${a.id}` };
    }
    return null;
}

/** Many of one kind at once (a phone that was offline all day): one message, not ten. Asks and answers never join. */
export function joinAlerts(rows, max = 3) {
    const out = [];
    for (const kind of ['ask', 'answer', 'bill', 'paid', 'joined', 'tester', 'store', 'day', 'today', 'refer', 'notice', 'ticket', 'ticket_answer']) {
        const list = rows.filter((r) => r.kind === kind);
        if (!list.length) continue;
        if (kind === 'ask' || kind === 'answer' || kind === 'refer' || kind === 'notice' || kind.startsWith('ticket') || list.length <= max) { out.push(...list); continue; }
        const sum = list.reduce((t, r) => t + (Number(kind === 'paid' ? r.data.amount : r.data.total) || 0), 0);
        const people = [...new Set(list.map((r) => r.data.by).filter(Boolean))].join(', ');
        out.push({ kind, many: { title: kind === 'bill' ? `${list.length} new bills · ${rupee(sum)}` : kind === 'paid' ? `${list.length} payments · ${rupee(sum)}` : `${list.length} people joined`, body: cut(people, 180), url: './', tag: `many-${kind}` } });
    }
    return out;
}
