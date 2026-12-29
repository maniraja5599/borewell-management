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
    'landmark', 'indian-rupee', 'cylinder', 'gauge', 'database-backup', 'compressor', 'drill', 'hammer', 'fuel', 'calendar-check', 'clock', 'star', 'rig', 'booking',
    'f-christmas', 'f-newyear', 'f-pongal', 'f-flag', 'f-ramzan', 'f-bakrid', 'f-lamp', 'f-ugadi', 'f-mayday', 'f-ganesh', 'f-ayudha', 'f-deepavali'];
const TICKET_PIC = { problem: 'wrench', idea: 'sparkles', question: 'headphones' };
const open = (t) => [{ a: 'open', t }];
/** ₹85,400 · ₹18.4 L · ₹1.4 Cr */
export const shortRupee = (n) => { const v = Math.round(Number(n) || 0); const c = (x) => String(Number(x.toFixed(1))); return v >= 1e7 ? `₹${c(v / 1e7)} Cr` : v >= 1e5 ? `₹${c(v / 1e5)} L` : rupee(v); };
const n = (v, one, many = `${one}s`) => `${(Number(v) || 0).toLocaleString('en-IN')} ${Number(v) === 1 ? one : many}`;
const nth = (v) => `${v}${v % 100 > 10 && v % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][v % 10] || 'th'}`;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "2027-03-10" is "10 Mar" */
const dayText = (ymd) => { const [, m, d] = String(ymd || '').split('-').map(Number); return MON[m - 1] ? `${d} ${MON[m - 1]}` : 'the day'; };
const OS = { android: 'Android', ios: 'iPhone', windows: 'Windows', mac: 'Mac', linux: 'Linux' };
const PAGE = { home: 'Home', bill: 'New Bill', history: 'Bills', customers: 'Customers', rates: 'Rates', expenses: 'Expenses', brand: 'Menu' };
/** "2 hours", from minutes. */
const howLong = (min) => { const m = Number(min) || 0; return m < 2 ? '' : m < 60 ? `${m} minutes` : m < 1440 ? n(Math.round(m / 60), 'hour') : n(Math.round(m / 1440), 'day'); };

/** To the super admin's own phones (SQL 0062, canvas board 5). */
function adminMessage(kind, d) {
    const who = cut(d.business || 'A business', 45);
    // step (SQL 0070, money found by the bank mail): got = the plan is on, whose = nobody fits.
    if (kind === 'adm_pay' && d.step === 'silent') return { title: 'The bank mail script is silent', body: `${who} is paying now. Their plan does not start by itself: check the payment by hand, and run the script again.`, url: './admin.html#tab=payments', tag: 'adm-pay-silent', pic: 'wallet', acts: open('Open') };
    if (kind === 'adm_pay' && d.step) {
        const sum = `₹${(Number(d.paise) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        return { ...(d.step === 'got' ? { title: `${sum} received`, body: `${who}. Their plan is on${d.till ? ` till ${dayText(d.till)} ${String(d.till).slice(0, 4)}` : ''}.` }
            : { title: `${sum}: whose is it?`, body: `${d.payer ? `From ${cut(d.payer, 40)}. ` : ''}Tap to choose the business.`, acts: open('Choose') }), url: './admin.html#tab=payments', tag: `adm-pay-${d.id}`, pic: 'wallet' };
    }
    if (kind === 'adm_pay') return { title: `${Number(d.amount) > 0 ? rupee(d.amount) : '₹'} payment to check`, body: `${who} sent the UPI number.`, url: './admin.html#tab=payments', tag: `adm-pay-${d.id}`, pic: 'wallet', acts: open('Check') };
    if (kind === 'adm_user') return { title: `New: ${who}`, body: `${nth(Math.max(1, Number(d.n) || 1))} new user today.`, url: './admin.html#tab=overview', tag: `adm-user-${d.id}`, pic: 'users' };
    if (kind === 'adm_first') { const t = howLong(d.minutes); return { title: `First bill: ${who}`, body: t ? `They joined ${t} ago.` : 'They joined just now.', url: './admin.html#tab=overview', tag: `adm-first-${d.id}`, pic: 'sparkles' }; }
    // why (SQL 0069): save = a save failed, often = the same person again and again, people = on more phones; back = it was marked Fixed.
    if (kind === 'adm_error') {
        const one = Number(d.people) === 1 && d.business; const page = PAGE[d.page] ? `${PAGE[d.page]} page` : 'Opening the app';
        const what = d.back ? 'It came back' : d.why === 'save' ? 'Could not save' : 'App error';
        return { title: cut(d.back || d.why === 'save' || d.why === 'often' ? `${what}: ${one ? who : n(d.people, 'phone')}` : `App error on ${n(d.people, 'phone')}`, 70),
            body: [`${page}${Number(d.times) > 1 && d.why !== 'people' ? `, ${d.times} times` : ''}`, OS[d.os], d.version ? `version ${d.version}` : ''].filter(Boolean).join(', '),
            url: './admin.html#tab=errors', tag: `adm-error-${d.id}`, pic: 'wrench', acts: open('See it') };
    }
    if (kind === 'adm_tester') return { title: `Wants to test: ${who}`, body: 'Add the mail to the Play list.', url: './admin.html#tab=testers', tag: `adm-tester-${d.id}`, pic: 'play-store', acts: open('Open') };
    if (kind === 'adm_bill') return { title: `${d.docType === 'INVOICE' ? 'Bill' : 'Quotation'} ${rupee(d.total)}`, body: [who, Number(d.feet) > 0 ? `${Number(d.feet).toLocaleString('en-IN')} ft` : ''].filter(Boolean).join(', '), url: './admin.html#tab=overview', tag: `adm-bill-${d.id}`, pic: 'receipt' };
    // A festival whose day moves (SQL 0063): no wish goes without a yes. id 'set' = days of the new year are still open.
    if (kind === 'adm_fest') return { ...(d.id === 'set' ? { title: `Festivals of ${d.year}: ${n(d.n, 'day')} to set`, body: 'Without a day no wish goes.' }
        : { title: `${d.name || 'A festival'}: is ${dayText(d.day)} right?`, body: `${Number(d.left) === 1 ? 'It is tomorrow.' : `In ${n(d.left, 'day')}.`} Say yes, or change the day. Without a yes no wish goes.` }), url: './admin.html#tab=festivals', tag: `adm-fest-${d.id}`, pic: 'calendar-check', acts: open('Open') };
    if (kind === 'adm_stopped') return Number(d.stopped) > 0 ? { title: `${d.stopped} stopped using DrillRig`, body: 'No bill for 10 days. Tap to call them.', url: './admin.html#tab=overview&to=stopped', tag: 'adm-stopped', pic: 'clock', acts: open('Call them') } : null;
    return null;
}
/** What waited for the hour or for the morning comes as one message. */
function adminMany(kind, list) {
    const names = [...new Set(list.map((r) => r.data.business).filter(Boolean))].join(', ');
    const t = { adm_user: `${list.length} new users`, adm_first: `First bill of ${list.length} businesses`, adm_error: `${list.length} app errors`, adm_tester: `${list.length} want to test`, adm_bill: `${list.length} bills, ${shortRupee(list.reduce((s, r) => s + (Number(r.data.total) || 0), 0))}` }[kind];
    const m = adminMessage(kind, list[0].data);
    return t && m ? { title: t, body: cut(names || m.body, 180), url: m.url, tag: `many-${kind}`, pic: m.pic, ...(m.acts ? { acts: m.acts } : {}) } : null;
}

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
        return { title: cut(`${d.by} joined`, 70), body: `They can use DrillRig now as ${role}.`, url: './?reminders=1&card=team', tag: `joined-${d.by}`, pic: 'users' };
    }
    // From a staff person's own page "My work" (SQL 0061): their details to check, or "something is wrong". Never a number.
    if (kind === 'staff') {
        const details = d.what === 'details';
        return { title: cut(details ? `${d.by || 'Staff'} sent the details` : `${d.by || 'Staff'}: something is wrong`, 70), body: details ? 'Check once, then it is saved.' : cut(d.text || 'Open DrillRig to see it.', 180), url: './?reminders=1', tag: `staff-${d.what}-${d.by}`, pic: details ? 'file-text' : 'headphones', acts: open(details ? 'Check' : 'Read') };
    }
    // A customer asked for a bore on the business's own link (SQL 0073). Never the mobile number.
    if (kind === 'request') {
        const when = { week: 'this week', month: 'this month' }[d.when] || 'only asking';
        return { title: cut(`New request: ${[d.name, d.village].filter(Boolean).join(', ')}`, 70), body: `${d.job === 'rebore' ? 'Re-bore' : 'New bore'}, ${when}. From your link.`, url: './?reminders=1&card=bookings', tag: `request-${d.name}-${d.village}`, pic: 'booking', acts: open('Open') };
    }
    // Staff spent money (SQL 0074). was = the entry was smaller before.
    if (kind === 'spent') {
        const what = d.type === 'diesel' ? 'Diesel' : d.type === 'advance' ? `Advance${d.worker ? ` to ${d.worker}` : ''}` : d.type === 'wage' ? `Wages${d.worker ? ` to ${d.worker}` : ''}` : d.label || 'Expense';
        const how = { cash: 'paid by cash', upi: 'paid by UPI', bank: 'paid by bank', later: 'pay later' }[d.how] || '';
        const more = [d.type === 'diesel' && Number(d.litres) > 0 ? `${Number(d.litres).toLocaleString('en-IN')} litres` : '', how].filter(Boolean).join(', ');
        return { title: cut(`${Number(d.was) > 0 ? 'Changed to' : 'Spent'} ${rupee(d.amount)}: ${what}`, 70),
            body: cut([Number(d.was) > 0 ? `It was ${rupee(d.was)}` : '', [d.by || 'Staff', d.rig].filter(Boolean).join(', '), more.charAt(0).toUpperCase() + more.slice(1), d.note].filter(Boolean).join('. '), 180),
            url: `./?reminders=1&card=expenses${/^\d{4}-\d\d-\d\d$/.test(d.date || '') ? `-${d.date}` : ''}`, tag: `spent-${d.id}`,
            pic: { diesel: 'fuel', advance: 'users', wage: 'users' }[d.type] || { bits_hammers: 'drill', casing_pipes: 'cylinder', service: 'wrench', vehicle_papers: 'file-text' }[d.cat] || 'wallet', acts: open('Open') };
    }
    if (kind.startsWith('adm_')) return adminMessage(kind, d);
    if (kind === 'tester') return { title: 'Your Play Store app is ready', body: 'Tap here to install it. It takes 1 minute.', url: './?playapp=1', tag: 'play-app', pic: 'play-store', acts: open('Install') };
    if (kind === 'store') return { title: 'DrillRig is on Play Store', body: 'Tap here to install it. All your bills are already there.', url: './?playapp=1', tag: 'play-app', pic: 'play-store', acts: open('Install') };
    // The super admin's 9 PM message (SQL 0042, 0062): only counts, no names.
    if (kind === 'day') {
        const by = n(d.makers, 'business', 'businesses');
        const body = [Number(d.bills) > 0 ? (Number(d.amount) > 0 ? `${shortRupee(d.amount)} billed by ${by}${Number(d.feet) > 0 ? `, ${Number(d.feet).toLocaleString('en-IN')} ft` : ''}` : `By ${by}`) : `${n(d.came, 'person', 'people')} opened the app`,
            Number(d.first) > 0 ? `${d.first} made their first bill` : '', Number(d.payments) > 0 ? `${n(d.payments, 'payment')} to check` : '', Number(d.testers) > 0 ? `${n(d.testers, 'Play tester')} to add` : '', Number(d.errors) > 0 ? n(d.errors, 'app error') : ''].filter(Boolean).join('. ');
        return { title: `Today: ${Number(d.new) || 0} new, ${n(d.bills, 'bill')}`, body: `${body}.`, url: './admin.html#tab=overview', tag: 'day-message', pic: 'bar-chart-3' };
    }
    // 8 PM to the owner (SQL 0044): the same numbers as the Today card on Home.
    if (kind === 'today') {
        const bores = Number(d.bores) || 0;
        return { title: bores ? `Today: ${bores} bore${bores === 1 ? '' : 's'}, ${(Number(d.feet) || 0).toLocaleString('en-IN')} ft` : 'Today: no bore', body: `Got ${rupee(d.got)}, spent ${rupee(d.spent)}`, url: './', tag: 'today', pic: 'trending-up' };
    }
    // A wish or message from the super admin (SQL 0046).
    if (kind === 'notice') return d.title ? { title: cut(d.title, 70), body: cut(d.body || 'Open DrillRig to see it.', 180), url: './', tag: `notice-${d.id}`, pic: MESSAGE_PICS.includes(d.pic) ? d.pic : 'bell' } : null;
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
        const m = d.step === 'joined' ? [`${d.name} joined with your code`, `When they make ${d.need} bills${d.use_days > 0 ? `${d.pay ? ',' : ' and'} use DrillRig for ${d.use_days} days` : ''}${d.pay ? ' and pay for their plan' : ''}, you get ${money ? `${got} off your plan` : 'your gift'}.`]
            : d.step === 'pay' ? [`${d.name}: payment pending`, `Their first bills are done. ${money ? `Your ${got} comes` : 'Your gift comes'} after they pay for their plan.`] // SQL 0065
            : d.step === 'done' ? [some ? `You got ${got}` : `${d.name} finished`, some ? `${d.name} ${d.pay ? 'paid for their plan' : 'made their first bills'}. ${money ? 'It is in My balance: use it to buy your DrillRig plan. It cannot be withdrawn.' : 'Tap to see your plan date.'}` : 'You reached this year\'s limit of friends.']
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

const MANY_PIC = { bill: 'receipt', paid: 'coins', spent: 'wallet', joined: 'users' };
/** Many of one kind at once (a phone that was offline all day): one message, not ten. Asks and answers never join. */
export function joinAlerts(rows, max = 3) {
    const out = [];
    for (const kind of ['ask', 'answer', 'staff', 'request', 'bill', 'paid', 'spent', 'joined', 'tester', 'store', 'day', 'today', 'refer', 'notice', 'ticket', 'ticket_answer', 'adm_pay', 'adm_user', 'adm_first', 'adm_error', 'adm_tester', 'adm_bill', 'adm_stopped', 'adm_fest']) {
        const list = rows.filter((r) => r.kind === kind);
        if (!list.length) continue;
        if (kind.startsWith('adm_')) {
            const held = list.filter((r) => r.data?.held);
            const many = held.length > 1 ? adminMany(kind, held) : null;
            out.push(...(many ? [...list.filter((r) => !r.data?.held), { kind, many }] : list));
            continue;
        }
        if (kind === 'ask' || kind === 'answer' || kind === 'staff' || kind === 'refer' || kind === 'notice' || kind.startsWith('ticket') || list.length <= max) { out.push(...list); continue; }
        if (kind === 'request') { out.push({ kind, many: { title: `${list.length} new requests`, body: cut([...new Set(list.map((r) => r.data.name).filter(Boolean))].join(', '), 180), url: './?reminders=1&card=bookings', tag: 'many-request', pic: 'booking', acts: open('Open') } }); continue; }
        const sum = list.reduce((t, r) => t + (Number(kind === 'paid' || kind === 'spent' ? r.data.amount : r.data.total) || 0), 0);
        const people = [...new Set(list.map((r) => r.data.by).filter(Boolean))].join(', ');
        out.push({ kind, many: { title: kind === 'bill' ? `${list.length} new bills, ${rupee(sum)}` : kind === 'paid' ? `Got ${rupee(sum)}, ${list.length} payments` : kind === 'spent' ? `Spent ${rupee(sum)}, ${list.length} entries` : `${list.length} people joined`, body: cut(people, 180), url: `./?reminders=1&card=${{ spent: 'expenses', joined: 'team' }[kind] || 'bills'}`, tag: `many-${kind}`, pic: MANY_PIC[kind] || 'bell' } });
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
/**
 * The bores booked for a day (25 Dec 2026, canvas boards 21 to 21B), to a phone's lock screen: never a mobile number or an advance.
 * list = [{ name, agent, village, place, job, feet, rig }]; many = the business has more than one rig; pipe = '7" pipes low: 40 ft left' (evening).
 */
export function boresMessage(list, { tomorrow = false, many = false, pipe = '' } = {}) {
    const all = (Array.isArray(list) ? list : []).filter(Boolean);
    if (!all.length) return null;
    const who = (b) => [cut(b.name || (b.agent ? `${b.agent}'s customer` : 'No name'), 40), cut(b.village, 30)].filter(Boolean).join(', ');
    const work = (b) => [b.job === 'rebore' ? 're-bore' : 'new bore', Number(b.feet) > 0 ? `${Number(b.feet).toLocaleString('en-IN')} ft` : ''].filter(Boolean).join(', ');
    const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
    const rigOf = (b) => cut(b.rig, 25) || 'No rig yet';
    const word = tomorrow ? 'Tomorrow' : 'Today';
    const lines = [];
    let title;
    if (all.length === 1) {
        const b = all[0];
        title = `${word}: ${who(b)}`;
        lines.push(many ? `${rigOf(b)}, ${work(b)}` : cap(work(b)), cut(b.place, 60));
    } else {
        // With many rigs: one line for each rig in its order, and the bores without a rig at the end.
        const has = many ? all.filter((b) => b.rig).sort((a, b) => String(a.rig).localeCompare(String(b.rig), 'en', { numeric: true })) : all;
        const none = many ? all.filter((b) => !b.rig) : [];
        const rigs = new Set(has.map((b) => b.rig)).size;
        title = tomorrow ? `Tomorrow: ${all.length} bores` : `${all.length} bores today${many && rigs > 1 ? `, ${rigs} rigs` : ''}`;
        const full = all.length <= 3;
        const show = has.slice(0, full ? 3 : 4);
        lines.push(...show.map((b) => (many ? `${rigOf(b)}: ${who(b)}${full ? `, ${work(b)}` : ''}` : `${who(b)}: ${work(b)}`)));
        if (has.length > show.length) lines.push(`and ${has.length - show.length} more`);
        if (none.length) lines.push(`${none.length} ${none.length === 1 ? 'has' : 'have'} no rig yet: ${who(none[0])}${none.length > 1 ? ` and ${none.length - 1} more` : ''}`);
    }
    if (tomorrow && pipe) lines.push(cut(pipe, 80));
    return { title: cut(title, 70), body: lines.filter(Boolean).join('\n'), url: './?reminders=1&card=bookings', tag: tomorrow ? 'bores-tomorrow' : 'bores-today', pic: 'booking', acts: open('Open') };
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
