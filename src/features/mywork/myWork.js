// "My work" (owner, 25 Dec 2026, canvas boards 22 and 23): a labourer, driver or manager sees only their own days
// and money. Three ways in, one page:
//   ?staff=CODE from WhatsApp, on a phone that does not use DrillRig: this page is the whole app (startMyWork)
//   the same link on a phone that is signed in: a popup over DrillRig, closing it goes back
//   Menu > My work: a manager or office staff the owner connected to their staff record (no link, no code)
// A link works once. After "Yes, I am Ramu" the phone keeps a key; the server knows only its hash (SQL 0061).
import { plainRpc } from '../../cloud/plainRpc.js';
import { getAccess } from '../../cloud/access.js';
import { el, btn, field, input, openSheet } from '../../ui/sheet.js';
import { lineBox, lineBtn, lineRow } from '../../ui/lineRow.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { phoneBox } from '../../ui/phoneBox.js';
import { cleanMobile, mobileHelp } from '../../core/phone.js';
import { inr, monthName, totals } from '../../ui/ledger.js';
import { shortDate } from '../tools/toolsMath.js';
import { addDays, halfDays } from '../workers/attendanceMath.js';
import { todayYmd, typeOf } from '../workers/workersMath.js';
import { aadhaarProblem, digits } from '../workers/aadhaar.js';
import { appUrl, dayWord } from '../workers/staffApp.js';
import { hasMyWork } from '../workers/staffAppStore.js';
import { liveFace } from '../ask/chittu.js';
import { noteError } from '../../cloud/errorLog.js';
import { cleanCode, firstMonth, keepPage, monthOf, sayDays } from './myWorkMath.js';

const PAGES = 'drillrig_my_work'; // [{ key, who, name, company, code }]
const CODE = 'drillrig_my_work_link';
const LAST = 'drillrig_my_work_last'; // { [key]: { at, data } }: what was there, for a day without signal
let chittu = null; // the popup where they ask; fetched a little after the page, so it opens at once and without signal
const loadChittu = () => (chittu ||= import('./myAskPage.js').catch((e) => { chittu = null; throw e; }));
const readJson = (k, empty) => { try { return JSON.parse(localStorage.getItem(k) || 'null') || empty; } catch { return empty; } };
const writeJson = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* full: works until closed */ } };

export const myPages = () => { const l = readJson(PAGES, []); return Array.isArray(l) ? l.filter((p) => p?.key && p.name) : []; };
const waitingCode = () => cleanCode(readJson(CODE, ''));
const forget = (key) => { writeJson(PAGES, myPages().filter((p) => p.key !== key)); const l = readJson(LAST, {}); delete l[key]; writeJson(LAST, l); };
export const hasMyWorkHere = () => hasMyWork() || myPages().length > 0;

/** Read ?staff= from the address, keep it for this start, take it out of the address (it must not be shared on). */
export function captureStaffCode() {
    try {
        const url = new URL(window.location.href);
        const code = cleanCode(url.searchParams.get('staff'));
        if (!code) return;
        writeJson(CODE, code);
        url.searchParams.delete('staff');
        window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    } catch { /* ignore */ }
}
/** This phone shows only My work: a link or a page is here, and nobody signs in to DrillRig on it. */
export const onlyMyWork = (signedIn) => !signedIn && Boolean(waitingCode() || myPages().length) && new URLSearchParams(window.location.search).get('app') !== '1';

const OFFLINE = 'No internet. Try again when there is signal.';
const ask = (name, args) => plainRpc(name, args, { offline: OFFLINE });
const card = (kids, cls = '') => el('div', { class: `tt-card${cls ? ` ${cls}` : ''}` }, kids);
const para = (text, cls = '') => el('p', { class: `ln-p${cls ? ` ${cls}` : ''}`, text });
const WORD = { present: 'Present', half: 'Half day', absent: 'Leave', holiday: 'Holiday' };
const HOW = { cash: 'cash', upi: 'UPI', bank: 'bank' };
const WHAT = { advance: 'Advance', wage: 'Salary paid', opening: 'Advance before joining' };
const wa = (text) => `https://wa.me/?text=${encodeURIComponent(text)}`;

/**
 * The page itself, drawn into `host.body`. host: { body, head(title, sub), say(text, ok) }.
 * signed = the signed-in manager's own page, else the pages this phone has (a new link first).
 */
function mount(host, { signed = false } = {}) {
    let page = null; // { key, who, name, company }
    let data = null;
    let at = 0; // when `data` came
    let old = false; // from this phone, not from the server now
    let month = '';
    const draw = (...kids) => { host.body.replaceChildren(...kids.filter(Boolean)); paintIcons(); };
    const first = () => String(page?.name || '').trim().split(/\s+/)[0] || 'you';

    // ── A link ──
    async function fromLink(code) {
        const have = myPages().find((p) => p.code === code); // the same message tapped again: the page is here already
        if (have) { writeJson(CODE, null); show(have); return; }
        host.head('My work', '');
        draw(para('Opening the link...'));
        let who;
        try { who = await ask('drillrig_staff_peek', { p_code: code }); } catch (e) {
            const used = e.why === 'said';
            if (used) writeJson(CODE, null);
            draw(card([el('h2', { class: 'mw-h', text: used ? 'This link does not work any more' : 'Could not open the link' }), para(used ? 'A link works once, on one phone, for 7 days. Ask your owner to send a new one.' : e.message)]),
                used ? null : btn('Try again', { kind: 'pri', cls: 'tt-wide su-big', onclick: () => fromLink(code) }), otherPages());
            return;
        }
        const family = who.who === 'family';
        host.head('My work', who.company || '');
        const yes = btn(family ? 'Yes, show me' : `Yes, I am ${who.name}`, { kind: 'pri', cls: 'tt-wide su-big', onclick: async () => {
            yes.disabled = true;
            try {
                const { key } = await ask('drillrig_staff_open', { p_code: code });
                const p = { key, who: who.who, name: who.name, company: who.company || '', code };
                writeJson(PAGES, keepPage(myPages(), p)); writeJson(CODE, null);
                show(p);
            } catch (e) { yes.disabled = false; if (e.why === 'said') fromLink(code); else host.say(e.message); }
        } });
        draw(card([el('h2', { class: 'mw-h', text: family ? `See the days and salary of ${who.name}?` : `This page is for ${who.name}` }),
            para(family ? 'You can only look. Nothing can be changed here.' : `Are you ${who.name}? The link works once, on one phone. It stays on this phone.`)]),
        yes, btn(family ? 'Not now' : `No, I am not ${who.name}`, { cls: 'tt-wide', onclick: () => {
            writeJson(CODE, null);
            draw(card([el('h2', { class: 'mw-h', text: 'The link is not used' }), para(`Send the same WhatsApp message to ${who.name}. It opens on the phone where they tap Yes.`)]), otherPages());
        } }));
    }
    /** Pages this phone has already (a link that is not theirs must not hide their own page). */
    function otherPages() {
        const l = myPages().filter((p) => p.key !== page?.key);
        return l.length ? lineBox(l.map((p) => lineRow({ art: p.who === 'family' ? 'users' : 'hard-hat', title: p.name, sub: p.company, onclick: () => show(p) }))) : null;
    }

    // ── Their page ──
    async function show(p) {
        page = p; data = null; old = false; month = '';
        host.head('My work', [p.name, p.company].filter(Boolean).join(' · '));
        const last = readJson(LAST, {})[p.key];
        if (last?.data?.worker) { data = last.data; at = last.at; old = true; paint(); } else draw(para('Loading...'));
        await load();
    }
    async function load(note = '') {
        const p = page;
        try {
            const got = await ask('drillrig_staff_mine', { p_key: p.key });
            if (page !== p) return;
            data = got; at = Date.now(); old = false;
            if (!signed) {
                writeJson(LAST, { ...readJson(LAST, {}), [p.key]: { at, data } });
                if (got.worker?.name && (got.worker.name !== p.name || got.company !== p.company)) { page = { ...p, name: got.worker.name, company: got.company || '' }; writeJson(PAGES, myPages().map((x) => (x.key === p.key ? page : x))); }
            } else page = { ...p, name: got.worker?.name || p.name, company: got.company || '' };
            host.head('My work', [page.name, page.company].filter(Boolean).join(' · '));
            paint();
            if (note) host.say(note, true);
        } catch (e) {
            if (page !== p) return;
            if (e.why === 'said') { closed(e.data?.error === 'left', e.data?.company || p.company); return; }
            if (data) { paint(); if (e.why !== 'offline') host.say(e.message); } else draw(card([el('h2', { class: 'mw-h', text: 'Could not open' }), para(e.message)]), btn('Try again', { kind: 'pri', cls: 'tt-wide su-big', onclick: () => load() }), otherPages());
        }
    }
    function closed(left, company) {
        const p = page;
        host.say('');
        if (!signed) { const l = readJson(LAST, {}); delete l[p.key]; writeJson(LAST, l); } // closed means closed: nothing stays to read
        draw(card([el('h2', { class: 'mw-h', text: 'This page is closed' }),
            para(left ? `You do not work at ${company || 'this business'} now. Your owner can tell you more.` : p.who === 'family' ? `Ask ${p.name} for a new link.` : 'Your owner closed it, or it is open on your new phone. Ask your owner for a new link.')]),
        btn('Try again', { cls: 'tt-wide', onclick: () => load() }),
        signed ? null : btn('Take it off this phone', { kind: 'danger', cls: 'tt-wide', onclick: () => { forget(p.key); const next = myPages()[0]; if (next) show(next); else nothing(); } }), otherPages());
    }
    const nothing = () => { host.head('My work', ''); draw(card([el('h2', { class: 'mw-h', text: 'Nothing here now' }), para('Ask your owner for a link. It opens your days and salary on this phone.')])); };

    // ── "I came today" ──
    function markCard(today) {
        if (!data.mark || page.who === 'family') return null;
        const tell = async (day, status) => {
            box.classList.add('is-busy');
            try { await ask('drillrig_staff_mark', { p_key: page.key, p_day: day, p_status: status }); await load(status === 'none' ? 'Taken back.' : 'Told your owner. It counts after the OK.'); } catch (e) { if (e.message !== 'closed') host.say(e.message); if (e.why === 'said') load(); } finally { box.classList.remove('is-busy'); }
        };
        const rows = sayDays(data, today).filter((d) => d.day === today || d.state !== 'marked');
        const box = card(rows.map((d) => {
            const now = d.day === today;
            const text = d.state === 'marked' ? `${WORD[d.status] || ''}. Marked by your owner` : d.state === 'new' ? `You said: ${WORD[d.status]}. Waiting for the OK` : d.state === 'no' ? 'Your owner says this is not right. Talk to them.' : now ? 'Tell your owner' : 'Not marked yet';
            return el('div', { class: `mw-say${now ? '' : ' is-old'}`, 'data-day': d.day }, [
                el('span', { class: 'su-tx' }, [el('strong', { text: now ? `Today, ${shortDate(d.day)}` : `Yesterday, ${shortDate(d.day)}` }), el('small', { class: `is-${d.state}`, text })]),
                d.state === 'ask' ? el('div', { class: 'mw-say-b' }, [['present', now ? 'I came today' : 'I came'], ['half', 'Half day'], ['absent', 'Leave']].map(([k, t]) => el('button', { type: 'button', class: `ln-btn${k === 'present' ? ' is-pri' : ''}`, text: t, onclick: () => tell(d.day, k) }))) : null,
                d.state === 'new' ? lineBtn('Change', () => tell(d.day, 'none')) : null
            ]);
        }), 'mw-mark');
        return box;
    }

    function calendar(m, today) {
        const [y, mo] = month.split('-').map(Number);
        const n = new Date(y, mo, 0).getDate();
        const lead = (new Date(y, mo - 1, 1).getDay() + 6) % 7;
        const said = new Map((data.said || []).filter((x) => x[2] === 'new').map((x) => [x[0], x[1]]));
        const step = (to, dir) => el('button', { type: 'button', class: 'tt-icon-btn', 'aria-label': dir < 0 ? 'Month before' : 'Next month', disabled: dir < 0 ? to < firstMonth(data, today) : to > today.slice(0, 7), onclick: () => { month = to; paint(); } }, [icon(dir < 0 ? 'chevron-left' : 'chevron-right')]);
        const c = m.count;
        return card([
            el('div', { class: 'mw-top' }, [step(addDays(`${month}-01`, -1).slice(0, 7), -1),
                el('span', { class: 'su-tx' }, [el('strong', { text: `${halfDays(m.days)} day${m.days === 1 ? '' : 's'} in ${monthName(month).split(' ')[0]}` }), el('small', { text: [`${c.present} full`, `${c.half} half`, `${c.absent} absent`, c.holiday ? `${c.holiday} holiday` : ''].filter(Boolean).join(', ') })]),
                step(addDays(`${month}-28`, 5).slice(0, 7), 1)]),
            el('div', { class: 'sp-cal-g' }, [...['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x) => el('span', { class: 'sp-cal-w', text: x })), ...Array.from({ length: lead }, () => el('span', { 'aria-hidden': 'true' })),
                ...Array.from({ length: n }, (_, i) => {
                    const day = `${month}-${String(i + 1).padStart(2, '0')}`;
                    const st = m.marks.get(day) || '';
                    const wait = !st && said.has(day);
                    return el('span', { class: `mw-d${st ? ` is-${st}` : wait ? ' is-wait' : ''}`, 'aria-label': `${i + 1}: ${st ? WORD[st] : wait ? 'waiting for the OK' : 'not marked'}`, text: st === 'half' ? `${i + 1}½` : String(i + 1) });
                })])
        ], 'mw-cal');
    }

    /** "How much is my salary balance?": Chittu answers from what this page shows (owner, 29 Dec 2026). */
    function askCard() {
        if (!data.days && !data.money) return null;
        const openIt = () => loadChittu().then((m) => m.openMyAsk({
            get: () => ({ data, today: todayYmd(), family: page.who === 'family', name: first(), staleDay: old ? dayWord(new Date(at).toISOString()) : '' }), go: { wrong, details, family }
        })).catch((e) => { noteError(e, 'my work ask open'); host.say('Could not open. Check the internet and try again.'); });
        setTimeout(() => loadChittu().catch(() => {}), 4000);
        return el('button', { type: 'button', class: 'mw-ask', id: 'mwAsk', onclick: openIt }, [el('span', { class: 'mw-ask-b' }, [liveFace()]),
            el('span', { class: 'su-tx' }, [el('strong', { text: 'Ask Chittu' }), el('small', { text: data.money ? (page.who === 'family' ? 'How much is the salary balance?' : 'How much is my salary balance?') : 'How many days this month?' })]), icon('chevron-right')]);
    }

    function paint() {
        const today = todayYmd();
        month = month || today.slice(0, 7);
        const m = monthOf(data, month, today);
        const self = page.who !== 'family';
        const owe = m.balance < 0;
        const d = data.details;
        draw(
            old ? para(`No signal. This is from ${dayWord(new Date(at).toISOString())}.`, 'is-warn') : null,
            markCard(today),
            askCard(),
            data.days ? calendar(m, today) : null,
            data.money ? card([
                data.days ? null : el('strong', { class: 'mw-month', text: monthName(month) }),
                totals([['Salary', inr(m.salary)], ['Given', inr(m.given)], [owe ? 'Advance left' : 'Balance', inr(Math.abs(m.balance)), owe ? 'owe' : 'ok']]),
                m.before ? para(m.before > 0 ? `With ${inr(m.before)} still to get from before ${monthName(month).split(' ')[0]}.` : `With ${inr(-m.before)} advance from before ${monthName(month).split(' ')[0]}.`) : null
            ], 'mw-money') : null,
            data.money && m.money.length ? lineBox(m.money.map((c) => lineRow({ art: c.paidBy === 'cash' || !c.paidBy ? 'hand-coins' : 'indian-rupee', title: `${inr(c.amount)}${HOW[c.paidBy] ? ` ${HOW[c.paidBy]}` : ''}`, sub: `${shortDate(c.date)} · ${WHAT[c.type] || 'Money'}` }))) : null,
            data.money && !m.money.length ? para('No money given this month.') : null,
            self ? lineBox([
                lineRow({ art: 'headphones', title: 'Something wrong?', sub: 'Tell your owner', onclick: wrong }),
                lineRow({ art: 'file-check', title: 'My details', sub: d === 'new' ? 'Sent. Your owner checks them' : d === 'again' ? 'Not right yet. Check and send again' : 'Address, family, Aadhaar', onclick: details }),
                lineRow({ art: 'users', title: 'Show my family', sub: data.family ? `${data.family} phone${data.family > 1 ? 's' : ''} can see this` : 'They can only look', onclick: family })
            ]) : null,
            otherPages(),
            btn('Refresh', { cls: 'tt-wide', onclick: () => load('This is the latest.') }),
            para(`${typeOf(data.worker.type).label}${data.worker.code ? ` · ${data.worker.code}` : ''}. ${self ? 'Only you' : `Only ${first()} and the family`} and the owner can see this page.`)
        );
    }

    // ── Popups from the page ──
    function wrong() {
        const sheet = openSheet({ title: 'Something wrong?', sub: 'Your owner reads it', ic: 'headphones' });
        const text = el('textarea', { id: 'mwWrong', class: 'tt-input mw-text', rows: '4', maxlength: '300', placeholder: 'Example: I came on 12 Dec, it says absent' });
        const day = input('mwWrongDay', { type: 'date', max: todayYmd() });
        const send = btn('Send to the owner', { kind: 'pri', ic: 'send', cls: 'tt-wide su-big', onclick: async () => {
            if (!text.value.trim()) { sheet.say('Write what is wrong.'); return; }
            send.disabled = true;
            try { await ask('drillrig_staff_send', { p_key: page.key, p_kind: 'wrong', p_data: { text: text.value.trim(), day: day.value } }); sheet.close(); host.say('Sent to your owner.', true); } catch (e) { send.disabled = false; sheet.say(e.message === 'closed' ? 'This page is closed.' : e.message); }
        } });
        sheet.body.replaceChildren(card([field('mwWrong', 'What is wrong?', text), field('mwWrongDay', 'Which day? (if it is about a day)', day)], 'mw-form'), send);
        paintIcons();
    }

    function details() {
        const mine = data.mine || {};
        const sheet = openSheet({ title: 'My details', sub: 'Your owner checks them', ic: 'file-check' });
        const box = (id, attrs) => input(id, attrs);
        const name = box('mwName', { value: data.worker.name || '', maxlength: '80' });
        const address = box('mwAddress', { value: mine.address || '', maxlength: '200' });
        const dob = box('mwDob', { type: 'date', value: mine.dob || '', max: todayYmd() });
        const joined = box('mwJoined', { type: 'date', value: data.worker.joinedOn || '', max: todayYmd() });
        const phone = phoneBox(null, 'mwPhone', { value: mine.phone || '', placeholder: '98765 43210' });
        const person = box('mwPerson', { value: mine.emergency || '', maxlength: '80', placeholder: 'Sita, wife' });
        const theirs = phoneBox(null, 'mwTheirs', { value: mine.emergencyPhone || '', placeholder: '98765 43210' });
        const no = box('mwId', { inputmode: 'numeric', maxlength: '14', placeholder: mine.aadhaarLast4 ? `XXXX XXXX ${mine.aadhaarLast4}` : '12 digits' });
        const tick = el('input', { type: 'checkbox', id: 'mwAgree' });
        const send = btn('Send to the owner', { kind: 'pri', ic: 'send', cls: 'tt-wide su-big', onclick: async () => {
            const bad = !name.value.trim() ? 'Write your name.' : [[phone, 'Mobile'], [theirs, 'Family mobile']].map(([b, l]) => (b.value && !cleanMobile(b.value) ? `${l}: ${mobileHelp(b.value)}` : '')).find(Boolean) || aadhaarProblem(no.value) || (digits(no.value) && !tick.checked ? 'Tick the box to give your Aadhaar number.' : '');
            if (bad) { sheet.say(bad); return; }
            send.disabled = true;
            try {
                await ask('drillrig_staff_send', { p_key: page.key, p_kind: 'details', p_number: digits(no.value) || null, p_agree: tick.checked, p_data: {
                    name: name.value.trim(), address: address.value.trim(), dob: dob.value, joinedOn: joined.value, phone: cleanMobile(phone.value) || '', emergency: person.value.trim(), emergencyPhone: cleanMobile(theirs.value) || '' } });
                no.value = '';
                sheet.close(); load('Sent. Your owner checks them.');
            } catch (e) { send.disabled = false; sheet.say(e.message === 'closed' ? 'This page is closed.' : e.message); }
        } });
        sheet.body.replaceChildren(
            ...(data.details === 'again' ? [para('Your owner asked you to check these again.', 'is-warn')] : []),
            card([field('mwName', 'Full name', name), field('mwAddress', 'Home address, village, state', address), el('div', { class: 'mw-two' }, [field('mwDob', 'Date of birth', dob), field('mwJoined', 'Joined on', joined)]),
                field('mwPhone', 'My mobile number', phone.el), field('mwPerson', 'Family person to call', person), field('mwTheirs', 'Their mobile number', theirs.el), field('mwId', 'Aadhaar number', no)], 'mw-form'),
            el('label', { class: 'mw-tick', for: 'mwAgree' }, [tick, el('span', { text: 'I give my Aadhaar number to my owner. Only the owner, and one person the owner allows, can open it.' })]),
            send);
        paintIcons();
    }

    function family() {
        const sheet = openSheet({ title: 'Show my family', sub: 'They can only look', ic: 'users' });
        let link = '';
        const msg = () => [`You can see the days and salary of ${page.name} on your phone.`, link, 'Open it on your own phone. The link works once, for 7 days.'].join('\n\n');
        const go = async () => {
            const win = window.open('about:blank', '_blank');
            try {
                const { code } = await ask('drillrig_staff_family', { p_key: page.key });
                link = `${appUrl()}?staff=${code}`;
                if (win) win.location.href = wa(msg()); else window.location.href = wa(msg());
                put(); sheet.say('The link is ready. Choose the person in WhatsApp.', true);
            } catch (e) { win?.close(); sheet.say(e.message === 'closed' ? 'This page is closed.' : e.message); }
        };
        const put = () => {
            const n = data.family || 0;
            sheet.body.replaceChildren(...[
                para('Send a link to your wife, father or brother. They see your days and money. They cannot change anything, and they do not see your Aadhaar number.'),
                n ? lineBox([lineRow({ art: 'users', title: `${n} phone${n > 1 ? 's' : ''} can see it`, sub: 'Two phones at most', end: lineBtn('Stop', async () => { try { await ask('drillrig_staff_family', { p_key: page.key, p_stop: true }); await load(); put(); sheet.say('Stopped. They cannot see it any more.', true); } catch (e) { sheet.say(e.message); } }) })]) : null,
                n >= 2 ? para('To send it to someone else, stop these two first.') : btn('Send a link on WhatsApp', { kind: 'pri', ic: 'message-circle', cls: 'tt-wide su-big', onclick: go })
            ].filter(Boolean));
            paintIcons();
        };
        put();
    }

    const again = () => { if (document.visibilityState === 'visible' && data && Date.now() - at > 5 * 60e3 && !document.querySelector('.tt-overlay .mw-form')) load(); };
    document.addEventListener('visibilitychange', again);
    if (signed) show({ key: getAccess()?.companyId, who: 'own', name: '', company: '' });
    else if (waitingCode()) fromLink(waitingCode());
    else if (myPages().length) show(myPages()[0]);
    else nothing();
    return () => document.removeEventListener('visibilitychange', again);
}

/** Over DrillRig: from the Menu, the sign-in page, or a link on a phone that is signed in. */
export function openMyWork({ link = false } = {}) {
    let stop = null;
    const signed = !link && hasMyWork();
    const sheet = openSheet({ title: 'My work', sub: '', ic: 'calendar-check', onClose: () => stop?.() });
    stop = mount({ body: sheet.body, head: (_, sub) => sheet.setSub(sub), say: sheet.say }, { signed });
    return sheet;
}
export function initMyWork(app) {
    app.openMyWork = () => openMyWork();
    if (waitingCode()) setTimeout(() => openMyWork({ link: true }), 600);
}

/** The whole app is this page: nothing of the billing app starts. */
export function startMyWork() {
    document.documentElement.classList.add('mw-only');
    document.title = 'My work · DrillRig';
    const sub = el('p', {});
    const msg = el('div', { class: 'tt-msg', role: 'alert', hidden: true });
    const body = el('div', { class: 'tt-content' });
    const pic = el('img', { src: 'icon-192.png', alt: '', width: '44', height: '44' });
    const own = el('a', { class: 'mw-own', href: '?app=1', text: 'I have my own borewell business. Open DrillRig' });
    document.body.append(el('div', { class: 'mw-app', id: 'myWorkApp' }, [
        el('header', { class: 'mw-head' }, [pic, el('div', {}, [el('h1', { text: 'My work' }), sub])]),
        el('main', { class: 'mw-body' }, [msg, body, own])
    ]));
    let timer = 0;
    mount({
        body, head: (_, t) => { sub.textContent = t; },
        say: (text, ok = false) => { clearTimeout(timer); msg.hidden = !text; msg.className = `tt-msg${ok ? ' is-ok' : ''}`; if (!text) return; msg.replaceChildren(icon(ok ? 'circle-check' : 'circle-alert'), el('span', { text })); paintIcons(); window.scrollTo({ top: 0, behavior: 'smooth' }); timer = setTimeout(() => { msg.hidden = true; }, 6000); }
    });
}
