// The front page (owner picked "A in 3D", 27 Dec 2026): what a person sees who opens drillrig.in for the first time in a browser.
// The Google button on top, a drill and a bill that follow the slider, and six cards: a tap shows that part of the app (made-up names).
// Everybody else (bills on this phone, signed in here before, an invitation, the installed app …) gets the sign-in page as before.
// signInGate.js owns the Google buttons and puts this page in its own full-screen box. Styles: src/styles/front-page.css.
import { earlyAccessEndLabel, isEarlyAccess } from '../../config/plans.js';
import { versionLabel } from '../../config/version.js';
import { el } from '../../ui/sheet.js';
import { CALL, pic } from '../support/contact.js';
import { pushBack } from '../../ui/backGuard.js';
import { drillTo, sceneSvg } from './frontScene.js';

const HERE = 'drillrig_signed_in_here'; // somebody signed in on this phone once: never the front page again
export const markSignedInHere = () => { try { localStorage.setItem(HERE, '1'); } catch { /* private window */ } };
export const signedInHere = () => { try { return localStorage.getItem(HERE) === '1'; } catch { return false; } };

/** Only for a person who does not know DrillRig yet. Any sign of knowing it = the sign-in page. */
export const wantsFrontPage = ({ bills = 0, installed = false, invited = false, mail = '', myWork = false, before = false } = {}) => !(bills || installed || invited || mail || myWork || before);

// The example bill of the slider: the same way the app counts, with example rates.
const STEPS = [[300, 90], [400, 100], [500, 120], [600, 150], [700, 190], [800, 240]];
export function exampleBill(feet) {
    const rows = [];
    let from = 0;
    for (const [to, rate] of STEPS) {
        if (feet <= from) break;
        const end = Math.min(feet, to);
        rows.push({ name: `${from + 1} to ${end} ft`, rate, amount: (end - from) * rate });
        from = to;
    }
    rows.push({ name: 'Casing pipe, 40 ft', rate: 400, amount: 16000 }, { name: 'Bore bata', amount: 2000 });
    return { rows, total: rows.reduce((t, r) => t + r.amount, 0) };
}
const rs = (n) => `₹${n.toLocaleString('en-IN')}`;

// A small piece of the app: [words, amount, colour, small line], or for the calendar [rig, colour, names]
const line = ([a, b, c, s]) => el('p', {}, [el('span', { text: a }, s ? [el('small', { text: s })] : []), el('b', { class: c ? `fp-${c}` : null, text: b })]);
const bar = (part, ok) => el('div', { class: 'fp-bar' }, [el('u', { class: ok ? 'fp-ok' : null, style: `width:${part}%` })]);
const week = ([rig, c, names]) => el('p', {}, [el('span', { text: rig }), ...names.map((n) => el('i', { class: n ? `fp-${c}` : null, text: n }))]);
const ui = (kids, cls = '') => el('div', { class: `fp-ui${cls}` }, kids);

const CARDS = [
    { k: 'wa', ic: 'file-text', head: 'The customer gets a clean bill', text: 'A PDF on WhatsApp with every step, your name and your UPI QR.', shot: ['bill', 700, 1437],
        ui: () => ui([['1 to 300 ft', '₹27,000'], ['301 to 400 ft', '₹10,000'], ['Total, 620 ft', '₹1,18,100', 'grn']].map(line)),
        more: ['Every step of feet is on its own line, so the customer can check it.', 'The advance is taken off by itself.', 'Four bill looks in eight colours, with your own logo.', 'The customer pays by scanning the UPI QR on the bill.'] },
    { k: 'due', ic: 'indian-rupee', head: 'You know who has to pay', text: 'All unpaid bills in one list, with the total on top.', shot: ['dues', 700, 1465],
        ui: () => ui([['Prakash Poultry Farm', '₹88,100', 'red'], ['Divya Textiles', '₹73,500', 'red'], ['To collect', '₹1,61,600']].map(line)),
        more: ['Billed, received and due, always on top.', 'Write each payment in the bill; the balance changes at once.', 'Tap the WhatsApp button on a bill to send it again.'] },
    { k: 'pipe', ic: 'cylinder', head: 'Pipe does not run out at the site', text: 'Every bill takes its pipe from stock and warns you when it is low.',
        ui: () => ui([line(['7" casing pipe', '40 ft left', 'red']), bar(12), line(['10" casing pipe', '260 ft left']), bar(68, true)]),
        more: ['Write the pipe you buy once. Each bill takes off what it used.', 'New Bill tells you when a bill needs more pipe than you have.', 'Bits, hammers and diesel are kept in the same place.'] },
    { k: 'cal', ic: 'booking', head: 'No two bores for one rig on one day', text: 'Write the day you promised. The calendar shows each rig.', shot: ['cal', 700, 874],
        ui: () => ui([['Rig 1', 'g', ['Ravi', 'Selvi', '', 'Raja']], ['Rig 2', 'b', ['Kumar', '', 'Anbu', '']]].map(week), ' fp-wk'),
        more: ['Name, village, rig and advance in one booking.', 'At 6 in the morning your phone tells you the bores of the day.', 'Your own link and QR: customers can ask for a bore themselves.'] },
    { k: 'day', ic: 'trending-up', head: 'You are at home, you still know', text: 'Feet, money got and money spent, for every rig.', shot: ['home', 700, 1465],
        ui: () => ui([['Feet today', '520 ft'], ['Money got', '₹35,000', 'grn'], ['Money spent', '₹12,400']].map(line)),
        more: ['Your staff write from the site; you see it on your own phone.', 'One message in the evening with the whole day.', 'You choose what each person on your team can see.'] },
    { k: 'off', ic: 'database-backup', head: 'No signal? The bill is still made', text: 'It is saved on the phone, and goes online when the signal comes.',
        ui: () => ui([['Bill SM-118', 'Saved', 'grn', 'No signal at the site'], ['Bill SM-117', 'Online', 'grn', 'Signal is back']].map(line)),
        more: ['The whole bill works without internet.', 'You do not have to press anything when the signal is back.', 'On a new phone, sign in and your bills are there.'] }
];
const ask = () => [
    ['What does it cost?', [isEarlyAccess() ? `Free until ${earlyAccessEndLabel()}, with everything in it. After that, bills` : 'Bills', ' on your phone stay free. Cloud, staff and more rigs have a price for each rig: ', link('see the prices', './terms.html'), '.']],
    ['Can my staff use it?', 'Yes. You choose what each person sees.'],
    ['If my phone is lost?', 'Sign in on the new phone. Every bill that went online is there.'],
    ['Android or iPhone?', 'Both, and the computer in the office too.']
];

const link = (text, href, page = true) => el('a', page ? { href, target: '_blank', rel: 'noopener', text } : { href, text });
const kids = (...list) => list.filter(Boolean);
const icon = (name) => { const s = pic(name, 84); s.classList.add('fp-ic'); return s; };

/** The drill in the earth, the slider and the bill that follows it. */
function stage() {
    const art = el('div'); art.innerHTML = sceneSvg(); // fixed drawing, no outside words
    const svg = art.firstElementChild;
    const feet = el('output', { for: 'fpFeet' });
    const total = el('b');
    const rows = el('div', { class: 'fp-rows' });
    const slide = el('input', { id: 'fpFeet', type: 'range', min: '100', max: '800', step: '10', value: '500' });
    const show = () => {
        const n = Number(slide.value); const bill = exampleBill(n);
        feet.textContent = `${n} ft`; total.textContent = rs(bill.total);
        rows.replaceChildren(...bill.rows.map((r) => el('p', {}, [el('span', { text: r.name }), el('span', { text: r.rate ? `× ₹${r.rate}` : '' }), el('b', { text: rs(r.amount) })])));
        slide.style.setProperty('--p', `${(n - 100) / 7}%`);
        drillTo(svg, n);
    };
    slide.addEventListener('input', show); show();
    return el('div', { class: 'fp-stage' }, [svg, el('div', { class: 'fp-calc' }, [
        el('div', { class: 'fp-q' }, [el('label', { for: 'fpFeet', text: 'How many feet did you drill?' }), feet]), slide,
        el('div', { class: 'fp-tot' }, [el('span', { text: 'Total bill' }), total]),
        el('details', { class: 'fp-how' }, [el('summary', { text: 'See how it is worked out' }), rows])
    ])]);
}

/** What a tap on a card opens: that part of the app, and what it does for the person. */
function openCard(card, page) {
    const x = el('button', { type: 'button', class: 'fp-x', 'aria-label': 'Close', text: '✕' });
    const start = el('button', { type: 'button', class: 'fp-start' }, [el('span', { text: 'Start free' }), el('span', { 'aria-hidden': 'true', text: '→' })]);
    const box = el('dialog', { class: 'fp-more', 'aria-label': card.head }, [
        el('div', { class: 'fp-dh' }, [el('h3', { text: card.head }), x]),
        el('div', { class: 'fp-db' }, [
            el('div', { class: 'fp-ph' }, [card.shot ? el('img', { src: `./front/${card.shot[0]}.webp`, width: card.shot[1], height: card.shot[2], alt: card.head }) : card.ui()]),
            el('div', {}, [el('ul', {}, card.more.map((m) => el('li', { text: m }))), start])
        ])
    ]);
    const release = pushBack(() => box.close()); // the phone's back button closes this, not the page
    box.addEventListener('close', () => { release(); box.remove(); });
    box.addEventListener('click', (e) => { if (e.target === box) box.close(); });
    x.addEventListener('click', () => box.close());
    start.addEventListener('click', () => { box.close(); page.closest('.signin-gate')?.scrollTo({ top: 0, behavior: 'smooth' }); });
    page.append(box);
    box.showModal();
}

/** slot, msg: the Google button and its message on top; slot2, msg2: the same at the end; onSignIn: "Sign in" for people who have DrillRig. */
export function buildFrontPage({ slot, msg, slot2, msg2, onSignIn }) {
    const card = (c) => el('article', { class: `fp-c fp-${c.k}` }, [
        icon(c.ic), el('h3', { text: c.head }), el('p', { text: c.text }), c.ui(),
        el('span', { class: 'fp-mo', 'aria-hidden': 'true' }, ['See it in the app', el('i', { text: '→' })]),
        el('button', { type: 'button', class: 'fp-hit', 'aria-label': `${c.head}: see it in the app`, onclick: () => openCard(c, page) })
    ]);
    const page = el('div', { class: 'fp' }, [
        el('div', { class: 'fp-hero' }, [el('div', { class: 'fp-w' }, [
            el('header', {}, [
                el('img', { src: 'drillrig_logo_light.webp', alt: 'DrillRig.', width: '863', height: '214' }),
                el('nav', { 'aria-label': 'DrillRig' }, [link('Borewell bill format', './borewell-bill-format.html'), link('Call us', CALL, false), el('button', { type: 'button', class: 'fp-si', id: 'fpSignIn', text: 'Sign in', onclick: onSignIn })])
            ]),
            el('div', { class: 'fp-first' }, [
                el('div', {}, kids(
                    el('h1', { id: 'signInGateTitle' }, ['The bore is over.', el('br'), 'So is the bill.']),
                    el('p', { class: 'fp-l', text: 'Slide the feet and watch the bill. DrillRig works it out from your own rates.' }),
                    el('div', { class: 'fp-go' }, [slot, msg]),
                    isEarlyAccess() ? el('p', { class: 'fp-small', text: `Free until ${earlyAccessEndLabel()}, everything included` }) : null,
                    el('p', { class: 'fp-legal' }, ['By continuing you agree to the ', link('Terms', './terms.html'), ' and ', link('Privacy Policy', './privacy.html'), '.'])
                )),
                stage()
            ])
        ])]),
        el('section', { class: 'fp-adv' }, [el('div', { class: 'fp-w' }, [
            el('h2', { text: 'What you get from it' }), el('p', { class: 'fp-sub', text: 'Tap a card to see it in the app.' }),
            el('div', { class: 'fp-grid' }, CARDS.map(card))
        ])]),
        el('section', { class: 'fp-asks' }, [el('div', { class: 'fp-w' }, [
            el('h2', { text: 'Questions' }),
            el('div', { class: 'fp-ask' }, ask().map(([q, a]) => el('details', {}, [el('summary', { text: q }), el('p', {}, [].concat(a))])))
        ])]),
        el('section', { class: 'fp-end' }, [el('div', { class: 'fp-w' }, [
            el('div', {}, [el('h2', { text: 'Make your first bill today' }), el('p', { text: 'Customer, feet, your rates. That is all it asks.' })]),
            el('div', { class: 'fp-go' }, [slot2, msg2])
        ])]),
        el('footer', { class: 'fp-foot' }, [el('div', { class: 'fp-w' }, [
            link('Borewell bill format', './borewell-bill-format.html'), link('Prices', './terms.html'), link('Privacy policy', './privacy.html'), link('Terms', './terms.html'), link('Call us', CALL, false),
            el('span', { class: 'fp-version', text: `DrillRig ${versionLabel()}` })
        ])])
    ]);
    return page;
}
