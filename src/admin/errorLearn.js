// What "App errors" works out by itself (owner, 31 Dec 2026): how bad an error is, whether it grows, stops or came again after
// it was fixed, what the phones that have it share, and which one matters most. Pure: only numbers in, words out. Nothing is set
// by hand: every error is compared with its own usual level, and its phones with all phones of the last 14 days (SQL 0095).
export const PAGES = { home: 'Home', bill: 'New Bill', history: 'Bills', customers: 'Customers', rates: 'Rates', expenses: 'Expenses', brand: 'Menu', signin: 'Sign-in page', front: 'Front page' };
export const pageName = (p) => PAGES[p] || p || 'Opening the app';
const OS = { android: 'Android', ios: 'iPhone', windows: 'Windows', mac: 'Mac', linux: 'Linux', other: 'Other' };
export const osName = (o) => OS[o] || o;
const AS = { play: 'the Play Store app', installed: 'the installed app', browser: 'the browser' };
const s = (n, one, many = `${one}s`) => `${n} ${Number(n) === 1 ? one : many}`;
const DAY = 864e5;

// [text of the error, picture, plain words, part of the app, how bad]. lost > stopped > slow > small > look > hint.
const KINDS = [
    [/^Screen was stuck for 8/, 'clock', 'The screen stood still for 8 seconds or more', 'pages', 'slow'], [/^Screen was stuck/, 'clock', 'The screen stood still for 3 to 8 seconds', 'pages', 'slow'],
    [/^Popup: the page shows bright/, 'phone-user', 'The page behind a popup was bright', 'pages', 'look'], [/^Popup is not at the bottom/, 'phone-user', 'A popup stood in the wrong place', 'pages', 'look'],
    [/^Page is wider/, 'phone-user', 'The page was wider than the phone', 'pages', 'look'], [/^Page is empty/, 'phone-user', 'A page came up empty', 'pages', 'stopped'],
    [/^Button did nothing: (.*)/, 'phone-user', (m) => `"${buttonWords(m[1])}" was tapped 3 times and nothing moved`, 'pages', 'look'],
    [/^App closed by itself/, 'phone-user', 'The app closed by itself', 'pages', 'stopped'], [/^File is missing/, 'file-text', 'A picture or file of the app was missing', 'pages', 'look'],
    [/^Opening took.*slow internet/, 'clock', 'Slow internet: the app took long to open', 'open', 'hint'],
    [/^A tap was answered.*?: (.*)/, 'clock', (m) => `"${buttonWords(m[1])}" answered after 1 to 3 seconds`, 'pages', 'small'], [/^A tap was answered/, 'clock', 'A tap was answered after 1 to 3 seconds', 'pages', 'small'],
    [/^caught ([\w /-]+):/, 'wrench', (m) => `A small part did not work (${m[1]}). The app went on`, 'pages', 'small'],
    [/^Opening took 10/, 'clock', 'The app took more than 10 seconds to open', 'open', 'slow'], [/^Opening took/, 'clock', 'The app took 5 to 10 seconds to open', 'open', 'slow'],
    [/^Phone space/, 'package', 'The phone has almost no space left', 'save', 'hint'],
    [/quota|storage is full|disk/i, 'package', 'The phone had no space to save', 'save', 'lost'], [/^save\b/, 'receipt', 'Something was not saved', 'save', 'lost'],
    [/^sync marks\b/, 'receipt', 'Something was not saved', 'sync', 'lost'],
    [/^Not in the cloud/, 'cloud', 'Work waits for the cloud for more than a day', 'sync', 'lost'], [/^Phone and cloud have/, 'cloud', 'The phone and the cloud have different bills', 'sync', 'lost'],
    [/^Server said no: (.*)/, 'cloud', 'Our server gave an error', 'server', 'stopped'], [/^Sign-in/, 'lock', 'Sign-in did not work', 'sign', 'stopped'],
    [/^boot\b/, 'phone-user', 'The app did not open well', 'open', 'stopped'], [/^WhatsApp did/, 'file-text', 'WhatsApp did not open', 'pdf', 'stopped'], [/^Print did/, 'file-text', 'Print did not open', 'pdf', 'stopped'],
    [/\bpdf\b|^bill picture/i, 'file-text', 'The PDF did not open', 'pdf', 'stopped'], [/^Voice did/, 'message-circle', 'Speaking to Ask DrillRig did not start', 'ask', 'stopped'],
    [/^ask\b|^my work ask/i, 'message-circle', 'Chittu could not answer', 'ask', 'stopped'], [/^pay/i, 'wallet', 'The Pay page had a problem', 'pay', 'stopped'],
    [/^start:? ?(\w+)/, 'wrench', (m) => `The ${m[1]} part did not start`, 'pages', 'stopped']
];
const WEIGHT = { lost: 100, stopped: 40, slow: 14, small: 9, look: 6, hint: 2 };
export const LEVEL = { lost: ['Work lost', 'bad'], stopped: ['Stopped', 'bad'], slow: ['Slow', 'warn'], small: ['Small', 'calm'], look: ['Look', 'calm'], hint: ['Hint', 'calm'] };

/** { pic, words, part, level } of an error's text. */
export function kindOf(message) {
    for (const [re, pic, words, part, level] of KINDS) { const m = re.exec(String(message || '')); if (m) return { pic, words: typeof words === 'string' ? words : words(m), part, level }; }
    return { pic: 'wrench', words: 'Something in the app broke', part: 'pages', level: 'stopped' };
}
/** "saveBillBtn" or "tab-history" as words: "Save bill", "History". */
export function buttonWords(id) {
    const w = String(id || '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_\d]+/g, ' ').toLowerCase().split(' ').filter((x) => x && !['btn', 'button', 'tab', 'nav', 'item', 'b', 'tt', 'is'].includes(x)).join(' ');
    if (/^tab-/.test(id) && PAGES[w]) return PAGES[w];
    return w ? (w[0].toUpperCase() + w.slice(1)).replace(/\b(pdf|gst|upi|qr|sms)\b/gi, (x) => x.toUpperCase()).replace(/^Wa\b/, 'WhatsApp') : 'A button';
}
/** One step before the error in words: "New Bill: Save bill". */
export const stepWords = (x) => (x.b ? `${pageName(x.p)}: ${buttonWords(x.b)}${x.n > 1 ? `, ${x.n} taps` : ''}` : `${pageName(x.p)} open`);

const sum = (l) => l.reduce((a, b) => a + (Number(b) || 0), 0);
/** Where an error goes: ['back'|'grow'|'less'|'once'|'new'|'quiet'|'same', words, colour]. days = times on 14 days, the last is
 *  today; before = times in the 46 days before them. It is measured by its own usual level: 5 a day is calm for one, much for another. */
export function trendOf(x, now = Date.now()) {
    const days = x.days?.length ? x.days.map(Number) : null; const times = Number(x.times) || 0;
    if (x.closed || x.back) return ['back', x.closed?.in ? `Came again after ${String(x.closed.in).replace(/\.0$/, '')}` : 'Came again', 'bad'];
    if (times <= 1) return ['once', 'Once only', 'calm'];
    if (!days) return now - Date.parse(x.last_at) < 3 * DAY ? ['same', 'Still comes', 'warn'] : ['quiet', 'Not seen for 3 days', 'ok'];
    const late = sum(days.slice(-3)); const early = days.slice(0, -3);
    const known = Math.min(57, 11 + (Number(x.before) ? 46 : 0)); // days it could have come before the last three
    const usual = (sum(early) + (Number(x.before) || 0)) / known * 3;
    if (!late) return ['quiet', 'Not seen for 3 days', 'ok'];
    if (!usual) return late >= 3 ? ['grow', 'New and growing', 'bad'] : ['new', 'New', 'warn'];
    if (late >= 3 && late > usual * 2) return ['grow', 'Growing', 'bad'];
    if (late < usual / 2) return ['less', 'Getting less', 'ok'];
    return ['same', 'Keeps coming', 'warn'];
}
/** "7 times on 5 phones in 14 days, about every second day." */
export function repeatWords(x) {
    const days = (x.days || []).map(Number); const on = days.filter(Boolean).length; const n = sum(days);
    if (!n) return 'Not once in the last 14 days.';
    if (n === 1) return 'Once in 14 days.';
    const first = days.findIndex(Boolean); const span = days.length - first; const every = span / on;
    const how = on === 1 ? 'all on one day' : every <= 1.3 ? 'nearly every day' : every <= 2.5 ? 'about every second day' : every <= 5 ? `about every ${Math.round(every)} days` : 'now and then';
    return `${s(n, 'time')} on ${s(Number(x.people), 'phone')} in 14 days, ${how}.`;
}

/** How likely it is that all of these phones share something only by chance: the share of all phones, once for each phone. */
const byChance = (share, n) => share ** n;
const most = (list) => { const m = new Map(); for (const v of list) if (v !== undefined && v !== null && v !== '') m.set(v, (m.get(v) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1])[0] || [null, 0]; };
const lastStep = (w) => (w.steps || []).filter((x) => x.b).pop();

/** "internet 6.2 s, phone 1.3 s, first time" of a slow opening, or null (pure). */
export function openTimes(place) { const m = /^open:internet ([\d.]+) s, phone ([\d.]+) s, (first time|opened before)/.exec(String(place || '')); return m ? { net: Number(m[1]), phone: Number(m[2]), first: m[3] === 'first time' } : null; }
/** Every known moment of an error, the newest first: { at, p, b, s, v, os, name } (pure). */
export const momentsOf = (x) => (x.who || []).flatMap((w) => (w.seen || []).map((q) => ({ ...q, os: w.os, name: w.name }))).filter((q) => Date.parse(q.at) > 0).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
/** "On New Bill, 3 seconds after a tap on Save bill" (pure). */
export function doingWords(q) {
    const on = q.p ? `on ${pageName(q.p)}` : 'while opening the app';
    return (q.b ? `${on}, ${q.s > 1 ? `${q.s} seconds` : q.s === 1 ? '1 second' : 'right'} after a tap on ${buttonWords(q.b)}` : on).replace(/^./, (c) => c.toUpperCase());
}

/** What the phones with this error share and the others do not: sentences, the surest first. h = drillrig_admin_error_health. */
export function causesOf(x, h) {
    const who = (x.who || []).filter((w) => w.os || w.env || w.steps); const n = who.length; const out = [];
    const add = (sure, text) => out.push([sure, text]);
    const all = Number(h?.phones) || 0;
    const share = (map, k) => (all && map ? (Number(map[k]) || 0) / all : 0);
    const op = who.map((w) => openTimes(w.place)).filter(Boolean);
    if (op.length) {
        const net = op.filter((o) => o.net > o.phone).length; const a = op.reduce((q, o) => ({ net: q.net + o.net / op.length, phone: q.phone + o.phone / op.length }), { net: 0, phone: 0 }); const f = op.filter((o) => o.first).length;
        add(.97, `${net >= op.length / 2 ? 'Mostly the internet' : 'Mostly the phone itself'}: ${a.net.toFixed(1)} seconds for the internet, ${a.phone.toFixed(1)} for starting.${f ? ` ${op.length === 1 ? 'It was the first opening.' : `First opening on ${f} of ${op.length}.`}` : ''}`);
    }
    const low = who.filter((w) => w.env?.free !== undefined && w.env.free < 100).length;
    if (low && low >= n / 2) add(.96 * low / n, n === 1 ? 'The phone had almost no free space.' : `${low} of ${n} phones had almost no free space.`);
    if (n >= 2) {
        const [os, k] = most(who.map((w) => w.os)); const sh = share(h?.os, os);
        if (k === n && sh < 1 && sh > 0 && byChance(sh, n) < .15) add(1 - byChance(sh, n), `Only on ${osName(os)}: ${n} of ${n}, although ${Math.round((1 - sh) * 100)}% of all phones are others.`);
        const [as, a] = most(who.map((w) => w.env?.as)); const sa = share(h?.as, as);
        if (a === n && sa < 1 && sa > 0 && byChance(sa, n) < .15) add(1 - byChance(sa, n), `Only in ${AS[as] || as}.`);
        const step = most(who.map((w) => { const l = lastStep(w); return l ? stepWords({ ...l, n: 1 }) : null; }));
        if (step[1] >= 2 && step[1] >= n * .6) add(.9, `${step[1]} of ${n} did the same just before (${step[0]}).`);
        const small = who.filter((w) => w.env?.mem && w.env.mem <= 2).length;
        if (small >= 2 && small >= n * .7) add(.85, `${small} of ${n} are small phones with 2 GB memory or less.`);
        const many = who.filter((w) => w.env?.bills >= 300).length;
        if (many >= 2 && many >= n * .7) add(.8, `${many} of ${n} have more than 300 bills on the phone.`);
        const weak = who.filter((w) => ['off', '2g', 'slow-2g'].includes(w.env?.net)).length;
        if (weak >= 2 && weak >= n * .7) add(.8, `${weak} of ${n} had no signal or a weak one.`);
    } else if (n === 1 && Number(x.times) >= 3) add(.7, 'Only one phone has it, again and again: it may be that phone.');
    const vs = [...new Set(who.map((w) => w.version).filter(Boolean))];
    const sv = vs.length === 1 ? share(h?.versions, vs[0]) : 1;
    if (n >= 3 && vs.length === 1 && sv > 0 && byChance(sv, n) < .15) add(.9, `Only in version ${vs[0]}.`);
    else if (x.first_version && Number(x.before) === 0 && n >= 2 && vs.length > 1) add(.4, `It began with version ${x.first_version}.`);
    return out.sort((a, b) => b[0] - a[0]).map((q) => q[1]).slice(0, 3);
}
/** One line on top of a card's details: the likely reason, and what is still not known. */
export function whyWords(x, h) {
    const l = causesOf(x, h);
    if (l.length) return l.join(' ');
    return Number(x.times) <= 1 ? 'It came only once. One more time, and this page can compare the phones.' : 'The phones have nothing special in common yet. It may be the code itself: Copy for fixing has all the details.';
}

/** Higher = look at it first: how bad x how many people x where it goes x how fresh. */
export function importance(x, now = Date.now()) {
    const { level } = kindOf(x.message); const [t] = trendOf(x, now);
    const far = { back: 2, grow: 2, new: 1.2, same: 1, once: .6, less: .5, quiet: .25 }[t] || 1;
    const go = level === 'lost' && t !== 'quiet' ? Math.max(1, far) : far; // lost work counts in full the first time
    const age = Math.max(0, (now - Date.parse(x.last_at)) / DAY) || 0;
    return WEIGHT[level] * (1 + Math.log2(Math.max(1, Number(x.people) || 1)) + Math.log10(Math.max(1, Number(x.times) || 1))) * go / (1 + age / 7);
}
export const byImportance = (list, now = Date.now()) => [...list].sort((a, b) => importance(b, now) - importance(a, now) || Date.parse(b.last_at) - Date.parse(a.last_at));

const minor = (v) => { const m = /^(\d+)\.(\d+)\./.exec(String(v || '')); return m ? Number(m[1]) * 1000 + Number(m[2]) : null; };
/** Phones opened since yesterday that are more than 10 versions behind. */
export const behind = (now, version) => Object.entries(now || {}).reduce((n, [v, k]) => (minor(v) !== null && minor(version) - minor(v) > 10 ? n + Number(k) : n), 0);

/** Every part of the app with its state now: [picture, name, words, 0 good | 1 look | 2 bad | 3 waits]. Only errors of the last 3 days count. */
export function partsOf(list, h, version, now = Date.now()) {
    const fresh = list.filter((x) => now - Date.parse(x.last_at) < 3 * DAY);
    const of = (part) => {
        const l = byImportance(fresh.filter((x) => kindOf(x.message).part === part && kindOf(x.message).level !== 'hint'), now);
        if (!l.length) return ['All good', 0];
        const { level } = kindOf(l[0].message); const n = sum(l.map((x) => x.people));
        return [`${s(n, 'phone')}${{ lost: ', not saved', stopped: '', slow: ', slow', small: ', small', look: ', look' }[level]}`, level === 'lost' ? 2 : 1];
    };
    const v = h?.server || {}; const pay = of('pay'); const money = (Number(v.mails) || 0) + (Number(v.waiting) || 0); const old = behind(h?.now, version);
    const push = Number(v.alerts) ? [`${s(Number(v.alerts), 'message')} did not go out`, 2] : Number(v.push_bad) ? [`${s(Number(v.push_bad), 'phone')} of ${v.push} not reached`, 1] : ['All good', 0];
    return [['receipt', 'Saving', ...of('save')], ['cloud', 'Sync between phones', ...of('sync')], ['file-text', 'PDF, WhatsApp, print', ...of('pdf')], ['house', 'Opening the app', ...of('open')], ['lock', 'Sign-in', ...of('sign')],
        ['message-circle', 'Ask DrillRig', ...of('ask')], ['bell', 'Phone messages', ...push], ['wallet', 'Payments', ...(money ? [`${s(money, 'payment')} not matched`, 2] : pay)],
        ['phone-user', 'Buttons and pages', ...of('pages')], ['database-backup', 'Our server', ...of('server')], ['download', 'Old versions', ...(old ? [`${s(old, 'phone')} behind`, 3] : ['All good', 0])]];
}
/** "60 of 63" today and what it was a week ago; null while nobody has used it today. */
export function healthOf(h) {
    const d = h?.days || []; const t = d[d.length - 1]; const w = d[d.length - 8];
    if (!t?.used) return null;
    return { good: t.used - t.bad, used: t.used, before: w?.used ? `A week ago it was ${w.used - w.bad} of ${w.used}.` : '' };
}
