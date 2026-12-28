// The front page (owner's pick, 28 Dec 2026): what a person sees who opens drillrig.in for the first time in a browser: real pages of
// the app on phones, a bill that adds itself, expenses, stock, why, the price for their rigs, the guide.
// Everybody else (bills on this phone, signed in here before, an invitation, the installed app …) gets the sign-in page as before.
// signInGate.js owns the Google buttons and puts this page in its own full-screen box. Styles: src/styles/front-page.css.
// All words here are fixed (nothing a person typed), so the page is written as HTML.
import { LIST_PRICES, earlyAccessEndLabel, isEarlyAccess } from '../../config/plans.js';
import { versionLabel } from '../../config/version.js';
import { svg3d } from '../../ui/icons3d.js';
import { askPrices } from '../pay/listPrices.js';
import { payQuote } from '../pay/payMath.js';
import { CALL } from '../support/contact.js';

const HERE = 'drillrig_signed_in_here'; // somebody signed in on this phone once: never the front page again
export const markSignedInHere = () => { try { localStorage.setItem(HERE, '1'); } catch { /* private window */ } };
export const signedInHere = () => { try { return localStorage.getItem(HERE) === '1'; } catch { return false; } };

/** Only for a person who does not know DrillRig yet. Any sign of knowing it = the sign-in page. */
export const wantsFrontPage = ({ bills = 0, installed = false, invited = false, mail = '', myWork = false, before = false } = {}) => !(bills || installed || invited || mail || myWork || before);

const rs = (n) => `₹${n.toLocaleString('en-IN')}`;
const num = (n) => n.toLocaleString('en-IN');

// The example bill: the same way the app counts, with example rates.
const STEPS = [[300, 90], [400, 100], [500, 120], [600, 150], [700, 190], [800, 240], [900, 300], [1000, 370]];
const PIPE = { name: 'Casing 7"', count: 80, rate: 400, amount: 32000 };
const BATA = { name: 'Bata', amount: 2000 };
export function exampleBill(feet) {
    const rows = [];
    let from = 0;
    for (const [to, rate] of STEPS) {
        if (feet <= from) break;
        const end = Math.min(feet, to);
        rows.push({ name: `${from + 1} to ${end}`, count: end - from, rate, amount: (end - from) * rate });
        from = to;
    }
    rows.push(PIPE, BATA);
    return { rows, sums: rows.length - 1, total: rows.reduce((t, r) => t + r.amount, 0) };
}

/** What `rigs` rigs cost: { now (half in the first year for who joins early), full, rows: [[name, rupees]] }; the rows add up to `now`. */
export function rigPrice(rigs, months, early, prices = LIST_PRICES) {
    const pay = (n) => (n ? payQuote({ rigs: Array.from({ length: n }, (_, i) => ({ id: i, picked: true })), months, prices, plan: { early } }) : { after: 0, sum: 0 });
    const all = pay(rigs);
    const rows = Array.from({ length: Math.min(rigs, 4) }, (_, i) => [i === 3 && rigs > 4 ? `4th to ${rigs}th rig` : `${['1st', '2nd', '3rd', '4th'][i]} rig`, pay(i === 3 ? rigs : i + 1).after - pay(i).after]);
    return { now: all.after, full: all.sum, rows };
}

// [colour, picture, 3D icon, name, words, height of the picture]
const PARTS = [
    ['b', 'bill', 'receipt', 'Bills and quotations', 'Your own rates, casing, bata, advance and GST. Your logo and UPI QR on a clean PDF, sent on WhatsApp.', 896],
    ['b', 'home', 'rig', 'Every rig, from home', 'Bores, feet, money got and money spent for each rig. Your team writes from the site, you see it.', 872],
    ['', 'dues', 'wallet', 'Money to collect', 'Billed, received and due on top. Unpaid bills in one list.', 872],
    ['c', 'cal', 'booking', 'Bookings', 'Each promised bore with its day, rig and advance. A message at 6 AM with the bores of the day.', 699],
    ['', 'stock', 'cylinder', 'Stock', 'Pipes, bits, hammers and diesel. Low pipe turns red before you leave.', 872],
    ['c', 'staff', 'users', 'Staff', 'Attendance, advance and wages left to pay, for each person.', 872],
    ['', 'alerts', 'bell', 'Reminders', 'Insurance, FC, service and low stock, told before it is late.', 763],
    ['c', 'reports', 'file-text', 'Reports', 'GST bills, payments, expenses and dealers as Excel or PDF for your auditor.', 872]
];
const WHY = [
    ['calculator', 'One wrong step in the total is your loss.', 'The app adds every step of feet. You only type the depth.'],
    ['indian-rupee', 'A due that nobody wrote down is forgotten.', 'Every unpaid bill stays in the list until the money comes.'],
    ['cylinder', 'The lorry reaches the site and the pipe is short.', 'Each bill takes its pipe from stock, and a low count tells you early.'],
    ['database-backup', 'A lost notebook takes the whole year with it.', 'Sign in on a new phone. Every bill that went online is there.'],
    ['x-phone', 'No signal at the site.', 'The bill is still made. It goes online when the signal comes back.']
];
// [3D icon, words, free without a plan]
const TABLE = [['receipt', 'Bills, quotations, GST bill', 1], ['message-circle', 'PDF and WhatsApp', 1], ['database-backup', 'Safe online, more phones'], ['users', 'Staff and attendance'], ['booking', 'Bookings and calendar'],
    ['cylinder', 'Pipe, diesel, bit stock'], ['x-tea', 'Expenses and profit'], ['bell', 'Reminders on the phone'], ['file-text', 'Excel and PDF reports']];
const SPEND = [['utensils', 'Food', 650], ['x-tea', 'Tea', 120], ['x-water', 'Water', 80], ['x-tyre', 'Puncture', 250], ['truck', 'Transport', 900], ['cog', 'Spares', 1450], ['wrench', 'Service', 700], ['x-petrol', 'Petrol', 300],
    ['x-toll', 'Toll', 185], ['x-weld', 'Welding', 400], ['x-oil', 'Oil', 1200], ['coins', 'Bata', 500], ['fuel', 'Diesel', 9300], ['x-snack', 'Snacks', 90], ['x-room', 'Room', 800]];
const GUIDE = [['new-bill', 'receipt', 'Make a bill'], ['whatsapp', 'message-circle', 'Send a bill on WhatsApp'], ['payment', 'wallet', 'Record a payment'], ['rates', 'calculator', 'Change my rates']];
const MENU = [['#fp-price', 'coins', 'Price'], ['#fp-parts', 'receipt', 'Features'], ['#fp-calc', 'calculator', 'Bill calculation'], ['#fp-spend', 'x-tea', 'Daily expenses'], ['#fp-stock', 'fuel', 'Diesel and pipe stock'],
    ['#fp-why', 'indian-rupee', 'Why DrillRig'], ['./guide.html', 'file-text', 'Guide'], ['#fp-qa', 'message-circle', 'Questions']];
const YES = '<i class="fp-y" role="img" aria-label="Yes"></i>';
const NO = '<i class="fp-x" role="img" aria-label="No"></i>';
const asks = (early, END) => [
    ['Do I need a computer?', 'No. It works on Android and iPhone. The same account opens on the office computer too.'],
    ['Can my staff use it?', 'Yes. You add them and choose what each person can see.'],
    ['Can I use my old rates?', 'Yes. Type your own rate for each step of feet once. Every bill takes it.'],
    [early ? `What if I do not pay after ${END}?` : 'What if I do not pay?', 'Bills on your phone stay free, and your old bills stay open.']
];

const html = (early, END) => `<nav data-no-logo><div class="fp-w"><img src="./drillrig_logo.webp" alt="DrillRig" width="863" height="214"><a href="#fp-parts">Features</a><a href="#fp-why">Why DrillRig</a><a href="#fp-price" class="fp-k">Price</a><a href="./guide.html">Guide</a><button type="button" class="fp-in" id="fpSignIn">Sign in</button><button type="button" id="fp-mb" aria-expanded="false" aria-controls="fp-mn" aria-label="Menu"><span aria-hidden="true"></span></button></div><div id="fp-mn" hidden>${MENU.map(([h, ic, t]) => `<a href="${h}">${svg3d(ic, 32)}<span>${t}</span></a>`).join('')}<button type="button" class="fp-ms">Sign in</button></div></nav>
        <main id="fp-top"><section class="fp-hero"><svg class="fp-sky" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs><linearGradient id="fp-sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfeaff"/><stop offset=".62" stop-color="#fff8dc"/></linearGradient><linearGradient id="fp-h1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfe3c4"/><stop offset="1" stop-color="#a9cf9f"/></linearGradient><linearGradient id="fp-h2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8cc48a"/><stop offset="1" stop-color="#5da868"/></linearGradient></defs><path fill="url(#fp-sk)" d="M0 0h1440v900H0z"/><circle cx="1130" cy="430" r="150" fill="#ffe680" opacity=".35"/><circle cx="1130" cy="430" r="74" fill="#ffe27a"/><g fill="#fff" opacity=".85"><path d="M120 250a34 34 0 0 1 62-18 28 28 0 0 1 48 18 20 20 0 0 1 0 40H124a20 20 0 0 1-4-40z"/><path d="M1180 170a26 26 0 0 1 48-14 22 22 0 0 1 38 14 16 16 0 0 1 0 32h-84a16 16 0 0 1-2-32z"/></g><path fill="url(#fp-h1)" d="M0 610c160-90 290-96 430-40s250 40 420-30 360-60 590 40v320H0z"/><path fill="url(#fp-h2)" d="M0 700c220-70 420-50 640-10s480 10 800-60v270H0z"/><path fill="#14713a" d="M0 790c300-46 620-26 860-6s400 6 580-24v140H0z"/></svg><div class="fp-w"><h1 id="signInGateTitle">Type the feet.<br>The bill comes right.</h1><p class="fp-lead">The billing app made for borewell owners. Bills, bookings, pipe stock, staff and money of every rig, on your phone.</p><div class="fp-g" data-google></div><p class="fp-ok">${early ? `Free till ${END}. ` : ''}Android, iPhone and computer.</p><p class="fp-legal">By continuing you agree to the <a href="./terms.html" target="_blank" rel="noopener">Terms</a> and <a href="./privacy.html" target="_blank" rel="noopener">Privacy Policy</a>.</p>
        <div class="fp-fan"><i class="fp-fl fp-f1" data-i="rig"></i><i class="fp-fl fp-f2" data-i="coins"></i><i class="fp-fl fp-f3" data-i="drill"></i><i class="fp-fl fp-f4" data-i="x-tea"></i><i class="fp-fl fp-f5" data-i="cylinder"></i><i class="fp-fl fp-f6" data-i="calendar-check"></i><div class="fp-p fp-p2"><img src="./front/dues.webp" width="560" height="872" alt="Bills page with money billed, received and due"></div><div class="fp-p fp-p1"><img src="./front/bill.webp" width="560" height="896" alt="A finished bill in the app"></div><div class="fp-p fp-p3"><img src="./front/home.webp" width="560" height="872" alt="Home page with the next bores"></div><div class="fp-tag fp-t2">Money to collect<b>₹5,90,200</b></div><div class="fp-tag fp-t1">Sent on WhatsApp<b>Bill as PDF</b></div></div></div></section>
        <section class="fp-calc fp-band" id="fp-calc"><div class="fp-w fp-cg"><div><h2>No adding by hand, so no wrong total</h2><p class="fp-lead">Every 100 feet has its own rate. Change the feet and see each step count again.</p><div class="fp-ft"><button type="button" id="fp-less" aria-label="10 feet less">−</button><output id="fp-feet"></output><button type="button" id="fp-plus" aria-label="10 feet more">+</button></div><input type="range" id="fp-r" min="100" max="1000" step="10" value="620" aria-label="Feet drilled"><p class="fp-sum" id="fp-sum"></p></div>
        <div class="fp-paper"><header><span><b>Your company name</b>New bore, 6.5"</span><span>Example rates</span></header><table><thead><tr><th>Feet</th><th>Count</th><th>Rate</th><th>Amount</th></tr></thead><tbody id="fp-rows"></tbody></table><div class="fp-pay"><span>Total</span><b id="fp-tt"></b></div></div></div></section>
        <section class="fp-band" id="fp-parts"><div class="fp-w"><h2>Everything the rig needs, in one app</h2><p class="fp-lead">These are real screens of the app, with sample names.</p><div class="fp-fg" id="fp-fg">${PARTS.map(([c, k, ic, name, text, h]) => `<article class="fp-f${c ? ` fp-${c}` : ''}"><h3>${svg3d(ic, 46)}${name}</h3><p>${text}</p><div class="fp-s"><img src="./front/${k}.webp" width="560" height="${h}" loading="lazy" alt="${name} in the app"></div></article>`).join('')}</div></div></section>
        <section class="fp-exb fp-band" id="fp-spend"><div class="fp-w fp-eg2"><div><h2>Tea, food, diesel: one tap on the picture</h2><p class="fp-lead">Type the amount, tap the picture, saved. Try it here.</p><div class="fp-xs" id="fp-xs"></div><div class="fp-day"><div class="fp-dh"><span>Today, Rig 1</span><b id="fp-xt"></b></div><ul id="fp-xl"></ul><button type="button" id="fp-xu">Take the last one off</button></div></div><div class="fp-p fp-xp"><img loading="lazy" src="./front/exp.webp" width="560" height="955" alt="Add expense page of the app, with a picture for each kind of expense"></div></div></section>
        <section class="fp-stk fp-band" id="fp-stock"><div class="fp-w"><h2>See what is left before the lorry leaves</h2><p class="fp-lead">Diesel in the tank, casing pipes on the rig, feet on the hammer. Finish a bore and watch them change.</p>
        <div class="fp-sg"><div class="fp-rs"><div id="fp-gd"><div class="fp-gh"><i data-i="fuel" data-s="40"></i>Diesel, support lorry<b></b></div><div class="fp-gb2"><i></i></div><p class="fp-gn"></p></div><div id="fp-gr"><div class="fp-gh"><i data-i="rig" data-s="40"></i>Diesel, rig lorry<b></b></div><div class="fp-gb2"><i></i></div><p class="fp-gn"></p></div><div id="fp-gh"><div class="fp-gh"><i data-i="hammer" data-s="40"></i>Hammer<b></b></div><div class="fp-gb2"><i></i></div><p class="fp-gn"></p></div></div><div class="fp-rs"><div id="fp-g7"><div class="fp-gh"><i data-i="cylinder" data-s="38"></i>7" casing<b></b></div><div class="fp-gb2"><i></i></div><p class="fp-gn"></p></div><div id="fp-g10"><div class="fp-gh"><i data-i="cylinder" data-s="38"></i>10" casing<b></b></div><div class="fp-gb2"><i></i></div><p class="fp-gn"></p></div><div class="fp-sb"><button type="button" id="fp-bore">Finish a 600 ft bore</button><button type="button" id="fp-buy">Fill everything again</button></div></div></div>
        <div class="fp-al" role="status"><span id="fp-ai"></span><span id="fp-at"></span></div></div></section>
        <section class="fp-band fp-why" id="fp-why"><div class="fp-w"><h2>Why owners need it</h2><div class="fp-wg" id="fp-wg">${WHY.map(([ic, a, c]) => `<div><b>${svg3d(ic, 48)}<span>${a}</span></b><p>${c}</p></div>`).join('')}</div></div></section>
        <section class="fp-band fp-prs" id="fp-price"><div class="fp-w"><h2>${early ? 'Free now. Half price in your first year.' : 'One price for each rig'}</h2><p class="fp-lead">${early ? 'One price for each rig. ' : ''}Any number of vehicles and staff, no extra charge.</p>
        ${early ? `<ol class="fp-ps3"><li class="fp-now"><span>Now, till ${END}</span><b>₹0</b><small>Everything is open, for every rig</small></li><li><span>First year</span><b id="fp-p1"></b><small id="fp-p1s"></small></li><li><span>From the second year</span><b id="fp-p2"></b><small id="fp-p2s"></small></li></ol>` : ''}
        <div class="fp-pg"><div class="fp-pc"><h3>Your price</h3><div class="fp-seg"><button type="button" id="fp-yr" aria-pressed="true">1 year<small id="fp-sv"></small></button><button type="button" id="fp-mo" aria-pressed="false">1 month<small>pay as you go</small></button></div>
        <p class="fp-q">How many rigs?</p><div class="fp-rn" id="fp-rq" role="group" aria-label="How many rigs"></div><div class="fp-tot"><b id="fp-pt"></b><span id="fp-pu"></span><s id="fp-pf"></s></div><p class="fp-dayp" id="fp-pd"></p><div id="fp-pb"></div><div class="fp-pe"><div class="fp-g" data-google></div>${early ? `<p>Nothing to pay till ${END}</p>` : ''}</div></div>
        <div class="fp-cmp"><table><thead><tr><th>What you get</th><th>Free always</th><th>With the plan</th></tr></thead><tbody id="fp-cm">${TABLE.map(([ic, t, free]) => `<tr><td><span>${svg3d(ic, 32)}${t}</span></td><td>${free ? YES : NO}</td><td>${YES}</td></tr>`).join('')}</tbody></table><p class="fp-pn">Free always means on your own phone, also when you have no plan. Money is never taken by itself: we remind you, you pay by UPI.</p></div></div></div></section>
        <section class="fp-gd"><div class="fp-w"><div><h2>See how each job is done</h2><p>Steps, pictures and an example with real numbers for each part of the app. Read it before you sign in.</p><a class="fp-gb" href="./guide.html">Open the guide</a></div><ul id="fp-gl">${GUIDE.map(([id, ic, t]) => `<li><a href="./guide.html#${id}">${svg3d(ic, 34)}<span>${t}</span></a></li>`).join('')}</ul></div></section>
        <section class="fp-band"><div class="fp-w"><h2>Questions</h2><div id="fp-qa">${asks(early, END).map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('')}</div></div></section>
        <section class="fp-end fp-band"><div class="fp-w fp-eg"><div><h2>Make your first bill today</h2><div class="fp-g" data-google></div>${early ? `<p class="fp-ok">Free till ${END}</p>` : ''}</div><img src="signin-lorry.webp" alt="Borewell lorry"></div></section></main>
        <footer><div class="fp-w"><a href="./guide.html">Guide</a><a href="#fp-price">Price</a><a href="./borewell-bill-format.html">Borewell bill format</a><a href="./terms.html">Terms</a><a href="./privacy.html">Privacy</a><a href="${CALL}">Call us</a><span class="fp-version">DrillRig ${versionLabel()}</span></div></footer>`;

/** The bill that adds itself. */
function bill($) {
    const feet = $('r');
    const show = () => {
        const f = Number(feet.value); const b = exampleBill(f);
        $('rows').innerHTML = b.rows.map((r) => `<tr><td>${r.name}</td><td>${r.count || ''}</td><td>${r.rate ? rs(r.rate) : ''}</td><td>${rs(r.amount)}</td></tr>`).join('');
        $('tt').textContent = rs(b.total); $('feet').textContent = `${f} ft`;
        $('sum').innerHTML = `By hand: <b>${b.sums} multiplications and one long total.</b> Here: only the feet.`;
    };
    feet.addEventListener('input', show);
    $('less').addEventListener('click', () => { feet.stepDown(); show(); });
    $('plus').addEventListener('click', () => { feet.stepUp(); show(); });
    show();
}

/** Expenses: a tap on a picture writes it down. */
function spend($) {
    const day = [1, 0, 12];
    const show = () => {
        $('xt').textContent = rs(day.reduce((t, i) => t + SPEND[i][2], 0));
        $('xl').innerHTML = day.slice(-3).reverse().map((i) => `<li>${svg3d(SPEND[i][0], 38)}<span>${SPEND[i][1]}</span><b>${rs(SPEND[i][2])}</b></li>`).join('') || '<li>Tap a picture</li>';
        $('xu').disabled = !day.length;
    };
    $('xs').innerHTML = SPEND.map(([ic, name]) => `<button type="button">${svg3d(ic, 44)}<span>${name}</span></button>`).join('');
    [...$('xs').children].forEach((b, i) => b.addEventListener('click', () => { day.push(i); show(); }));
    $('xu').addEventListener('click', () => { day.pop(); show(); });
    show();
}

/** Stock bars: a 600 ft bore takes 210 L, 30 L in the lorry, 4 pipes of 7", 1 of 10" and wears the hammer. */
function stock($) {
    let s;
    const full = () => { s = { diesel: 2100, lorry: 280, p7: 20, p10: 9, hammer: 7600 }; };
    const row = (id, big, part, words, low) => { const e = $(id); e.querySelector('b').textContent = big; e.querySelector('.fp-gb2 i').style.width = `${Math.min(100, part)}%`; e.querySelector('.fp-gn').textContent = words; e.classList.toggle('fp-lo', low); };
    const pipes = (id, n, of) => row(id, `${n} pipe${n === 1 ? '' : 's'}`, (n / of) * 100, n ? `${n * 20} ft on Rig 1${n < 5 ? ', low' : ''}` : 'Nothing left on Rig 1', n < 5);
    const show = () => {
        const more = Math.floor(s.diesel / 210);
        row('gd', `${num(s.diesel)} L`, s.diesel / 30, `Of a 3,000 L tank, enough for about ${more} more bore${more === 1 ? '' : 's'} of 600 ft`, s.diesel < 600);
        row('gr', `${s.lorry} L`, s.lorry / 4, 'Of a 400 L tank, warn below 80 L', s.lorry < 80);
        row('gh', `${num(s.hammer)} ft`, s.hammer / 100, s.hammer >= 10000 ? '10,000 ft done, time to check it' : `${num(10000 - s.hammer)} ft to the 10,000 ft check`, s.hammer >= 10000);
        pipes('g7', s.p7, 30); pipes('g10', s.p10, 15);
        const low = [s.p7 < 5 && ['cylinder', `7" pipe low: ${s.p7} left. Buy before the next bore.`], s.p10 < 5 && ['cylinder', `10" pipe low: ${s.p10} left. Buy before the next bore.`],
            s.diesel < 600 && ['fuel', `Diesel low: ${num(s.diesel)} L left in the support lorry.`], s.lorry < 80 && ['fuel', `Diesel low: ${s.lorry} L left in the rig lorry.`], s.hammer >= 10000 && ['hammer', `Hammer has done ${num(s.hammer)} ft. Time to check it.`]].filter(Boolean);
        $('ai').innerHTML = svg3d(low[0]?.[0] || 'bell', 40);
        $('at').textContent = low.length ? `${low[0][1]}${low.length > 1 ? ` And ${low.length - 1} more.` : ''}` : 'Nothing is low now. A message comes to your phone when it is.';
        $('bore').disabled = s.p7 < 4 || s.diesel < 210 || s.lorry < 30;
    };
    $('bore').addEventListener('click', () => { s = { diesel: s.diesel - 210, lorry: s.lorry - 30, p7: s.p7 - 4, p10: Math.max(0, s.p10 - 1), hammer: s.hammer + 600 }; show(); });
    $('buy').addEventListener('click', () => { full(); show(); });
    full(); show();
}

/** The price for their number of rigs, for a year or a month. */
function price($, early) {
    let rigs = 1; let year = true; let prices = LIST_PRICES;
    $('rq').innerHTML = [1, 2, 3, 4, 5].map((n) => `<button type="button" data-n="${n}">${n}</button>`).join('') + '<button type="button" data-n="+" aria-label="One rig more">+</button>';
    const show = () => {
        const p = rigPrice(rigs, year ? 12 : 1, early, prices); const saves = Math.floor(100 - (prices.year[0] * 100) / (prices.month[0] * 12)); const many = `${rigs} rig${rigs > 1 ? 's' : ''}`;
        if (early) { $('p1').textContent = rs(p.now); $('p2').textContent = rs(p.full); for (const id of ['p1s', 'p2s']) $(id).textContent = year ? many : `a month, ${many}`; }
        $('sv').textContent = saves > 0 ? `saves ${saves}%` : 'one payment';
        $('pt').textContent = rs(p.now); $('pf').textContent = early ? rs(p.full) : '';
        $('pu').textContent = [year ? (early ? '' : 'a year') : 'a month', early ? 'first year' : ''].filter(Boolean).join(', ');
        $('pd').textContent = `${many}, about ${rs(Math.round(p.now / (year ? 365 : 30)))} a day`;
        $('yr').setAttribute('aria-pressed', String(year)); $('mo').setAttribute('aria-pressed', String(!year));
        for (const b of $('rq').children) b.setAttribute('aria-pressed', String(b.dataset.n === String(rigs)));
        const last = $('rq').lastElementChild; last.textContent = rigs > 5 ? rigs : '+'; last.setAttribute('aria-pressed', String(rigs > 5));
        $('pb').innerHTML = p.rows.map(([name, r]) => `<div class="fp-pl">${svg3d('rig', 34)}<span>${name}</span><b>${rs(r)}</b></div>`).join('');
    };
    $('rq').addEventListener('click', (e) => { const n = e.target.closest('button')?.dataset.n; if (!n) return; rigs = n === '+' ? Math.min(20, Math.max(6, rigs + 1)) : Number(n); show(); });
    $('yr').addEventListener('click', () => { year = true; show(); });
    $('mo').addEventListener('click', () => { year = false; show(); });
    show();
    askPrices().then((now) => { if (now) { prices = now; show(); } }); // the server's prices, as soon as they are here
}

/** slots: three [Google button, its message], from the top down; onSignIn: "Sign in" for people who have DrillRig. */
export function buildFrontPage({ slots, onSignIn }) {
    const early = isEarlyAccess();
    const page = document.createElement('div');
    page.className = 'fp';
    page.innerHTML = html(early, earlyAccessEndLabel());
    const $ = (id) => page.querySelector(`#fp-${id}`);
    page.querySelectorAll('[data-google]').forEach((box, i) => box.append(...slots[i]));
    page.querySelectorAll('[data-i]').forEach((e) => { e.innerHTML = svg3d(e.dataset.i, Number(e.dataset.s) || 100); });
    bill($); spend($); stock($); price($, early);
    const menu = (open) => { $('mn').hidden = !open; $('mb').setAttribute('aria-expanded', String(open)); };
    $('mb').addEventListener('click', () => menu($('mn').hidden));
    page.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('mn').hidden) { menu(false); $('mb').focus(); } });
    page.addEventListener('click', (e) => {
        if (e.target.closest('#fpSignIn, .fp-ms')) { onSignIn(); return; }
        const a = e.target.closest('a[href^="#"]');
        if (a) { e.preventDefault(); page.querySelector(a.getAttribute('href'))?.scrollIntoView(); } // the page scrolls in its own box, the address stays
        if (a || !e.target.closest('nav')) menu(false);
    });
    if (location.hash === '#price') setTimeout(() => $('price').scrollIntoView(), 0); // from the guide
    return page;
}
