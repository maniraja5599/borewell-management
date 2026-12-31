// The front page (owner's pick A "all features at one look", 31 Dec 2026, canvas "DrillRig front page and install"): what a person
// sees who opens drillrig.in for the first time in a browser. The bill first, then every other part of the app, real screens,
// Chittu, how to install it, the price for their rigs, questions.
// Everybody else (bills on this phone, signed in here before, an invitation, the installed app …) gets the sign-in page as before.
// signInGate.js owns the Google buttons and puts this page in its own full-screen box. Styles: src/styles/front-page.css.
// All words here are fixed (nothing a person typed), so the page is written as HTML.
import { LIST_PRICES, earlyAccessEndLabel, isEarlyAccess } from '../../config/plans.js';
import { versionLabel } from '../../config/version.js';
import { svg3d } from '../../ui/icons3d.js';
import { askPrices } from '../pay/listPrices.js';
import { payQuote } from '../pay/payMath.js';
import { CALL } from '../support/contact.js';
import { iosSymbol, isApple, openInstall, safariWay, watchFrontInstall } from '../../pwa/installPopup.js';

const HERE = 'drillrig_signed_in_here'; // somebody signed in on this phone once: never the front page again
export const markSignedInHere = () => { try { localStorage.setItem(HERE, '1'); } catch { /* private window */ } };
export const signedInHere = () => { try { return localStorage.getItem(HERE) === '1'; } catch { return false; } };

/** Only for a person who does not know DrillRig yet. Any sign of knowing it = the sign-in page. */
export const wantsFrontPage = ({ bills = 0, installed = false, invited = false, mail = '', myWork = false, before = false } = {}) => !(bills || installed || invited || mail || myWork || before);

const rs = (n) => `₹${n.toLocaleString('en-IN')}`;

/** What `rigs` rigs cost: { now (half in the first year for who joins early), full, rows: [[name, rupees]] }; the rows add up to `now`. */
export function rigPrice(rigs, months, early, prices = LIST_PRICES) {
    const pay = (n) => (n ? payQuote({ rigs: Array.from({ length: n }, (_, i) => ({ id: i, picked: true })), months, prices, plan: { early } }) : { after: 0, sum: 0 });
    const all = pay(rigs);
    const rows = Array.from({ length: Math.min(rigs, 4) }, (_, i) => [i === 3 && rigs > 4 ? `4th to ${rigs}th rig` : `${['1st', '2nd', '3rd', '4th'][i]} rig`, pay(i === 3 ? rigs : i + 1).after - pay(i).after]);
    return { now: all.after, full: all.sum, rows };
}

// [picture, name, words]: the picture a thing has in the app
const BILL = [
    ['calculator', 'New bore and re&#8209;bore', 'Your own rate for every 100 feet'],
    ['file-text', 'Quotation', 'One tap makes it the final bill'],
    ['percent', 'GST bill', 'With the file for your auditor'],
    ['palette', '8 looks, 8 colours', 'Your logo and your name on top'],
    ['qr-code', 'UPI QR on the bill', 'The customer scans and pays'],
    ['message-circle', 'PDF on WhatsApp', 'Sent before the rig leaves']
];
const PARTS = [
    ['booking', 'Bookings', 'Calendar for each rig, link for customers'],
    ['hard-hat', 'Staff and wages', 'Attendance, salary, advance'],
    ['stock', 'Pipes, bits, hammers', 'The bill takes them off the stock'],
    ['fuel', 'Diesel', 'What is left in every tank'],
    ['wallet', 'Expenses', 'Type the amount, tap a picture'],
    ['hand-coins', 'Cash and dues', 'Who has it, who still owes'],
    ['handshake', 'Agents', 'Commission for each bore'],
    ['store', 'Shops', 'What you owe each dealer'],
    ['trending-up', 'Reports', 'Profit of the month, Excel, PDF'],
    ['bell', 'Reminders', 'Lorry papers, service, loan'],
    ['shield', 'Managers', 'Each sees only what you allow'],
    ['database-backup', 'No signal? Fine', 'Saves on the phone, copies later']
];
// Every part by its name, for the person who looks for one thing.
const ALL = [
    ['Bills', ['Many bores in one bill', 'Re-bore with only the new feet', 'Extra items, discount and advance', 'Customer list with old bores and dues', 'Bill words in WhatsApp as you like them', 'Deleted bills kept 30 days']],
    ['Bookings', ['Your own booking link and QR', 'Bores of today on your phone at 6 AM', 'Nalla Neram and Tamil calendar', 'Advance goes into the bill']],
    ['Staff', ['A page for each staff on their own phone', 'Aadhaar kept locked, police and hospital page', 'Money given to staff and salary due', 'A partner who can only look']],
    ['Rig and stock', ['10", 7" and 5" pipes, bit size in mm', 'Feet of every bit and hammer', 'Compressor and hammer service', 'Stock moved between rigs', 'Insurance, FC, permit and loan dates', 'Rigs you hire']],
    ['Money', ['Cash with each manager', 'Alert when staff spend a big amount', 'Profit of every bore', 'GST file, Excel and PDF of every list']],
    ['On every phone', ['Android, iPhone and computer, one account', 'Copy in the cloud, and a file for yourself', 'Help by call and WhatsApp']]
];
// [picture in public/front, name]
const SCREENS = [['cal', 'Bookings'], ['staff', 'Staff'], ['stock', 'Stock'], ['exp', 'Expenses'], ['bills', 'All bills']];
const asks = (early, END) => [
    ['Does it work without signal?', 'Yes. Make bills at the site. Everything is copied to the cloud when the signal is back.'],
    ['What can my manager and staff see?', 'You choose. A manager sees only their rigs and what you allow. Staff see only their own page. A partner can only look.'],
    ['Can I set my own rates?', 'Yes. Your slab for every 100 feet, pipe rates, bata and your logo, once. Every bill uses them.'],
    [early ? `What if I do not pay after ${END}?` : 'What if I do not pay?', 'Your bills stay. You can still make bills on your phone and send them. The other parts wait till you take the plan.']
];
const phone = (k, alt, cls = '') => `<div class="fp-phone ${cls}"><img src="./front/${k}.webp" alt="${alt}" width="560" height="1020"${cls ? '' : ' loading="lazy"'}></div>`;
const chip = (symbol, text) => `<b class="fp-chip">${symbol ? iosSymbol(symbol, 20) : ''}${text}</b>`;
const list = (rows, cls, size) => rows.map(([ic, name, words]) => `<div class="${cls}">${svg3d(ic, size)}<div><h3>${name}</h3><p>${words}</p></div></div>`).join('');

const html = (early, END) => `<header class="fp-top"><div class="fp-w"><a class="fp-logo" href="#fp-main" aria-label="DrillRig, top of the page"><img src="./drillrig_logo.webp" alt="DrillRig" width="863" height="214"></a>
        <nav class="fp-links" aria-label="Main"><a href="#fp-features">Features</a><a href="#fp-price">Price</a><a href="./guide.html">Guide</a><a href="#fp-faq">Questions</a></nav><button type="button" class="fp-in" id="fpSignIn">Sign in</button></div></header>
        <main id="fp-main">
        <section class="fp-hero"><div class="fp-w fp-two"><div class="fp-first"><h1 id="signInGateTitle">Borewell bills in one minute</h1><p class="fp-sub">Bookings, staff, stock, diesel and cash of every rig in the same app.</p>
        <div class="fp-g" data-google></div><div class="fp-inst"><button type="button" data-install="android">${svg3d('play-store', 36)}<span><b>Android</b>Install, one tap</span></button><button type="button" data-install="iphone"><img src="./icon-192.png" alt="" width="36" height="36"><span><b>iPhone</b>Add to iPhone</span></button></div>
        <p class="fp-free">${early ? `Free till ${END}` : 'Bills on your phone are free'}</p><p class="fp-legal">By continuing you agree to the <a href="./terms.html">Terms</a> and <a href="./privacy.html">Privacy Policy</a>.</p></div>
        <div class="fp-panel">${phone('home', 'The home page of the app', 'is-back')}<div class="fp-phone is-front"><img src="./front/bill.webp" alt="A finished bill of 620 feet, total ₹1,01,800" width="640" height="1233" fetchpriority="high"></div></div></div></section>
        <section class="fp-sec"><div class="fp-w"><div class="fp-h"><h2>Every bill a borewell needs</h2><p>Type the feet. The app counts drilling, casing pipe, bata and transport.</p></div>
        <div class="fp-two"><div class="fp-pts">${list(BILL, 'fp-pt', 46)}</div><img class="fp-paper" src="./front/bill.webp" alt="A bill with drilling, casing pipe, bata, total and UPI QR" width="640" height="1233" loading="lazy"></div></div></section>
        <section class="fp-sec is-soft" id="fp-features"><div class="fp-w"><div class="fp-h"><h2>And the rest of your work</h2></div><div class="fp-tiles">${list(PARTS, 'fp-tile', 44)}</div>
        <details class="fp-more"><summary>See every feature</summary><div class="fp-all">${ALL.map(([name, rows]) => `<div><h3>${name}</h3><ul>${rows.map((x) => `<li>${x}</li>`).join('')}</ul></div>`).join('')}</div></details></div></section>
        <section class="fp-sec" id="fp-screens"><div class="fp-w"><div class="fp-h"><h2>The real app</h2><p>Names and numbers are samples.</p></div></div><div class="fp-row" tabindex="0" role="group" aria-label="App screens">${SCREENS.map(([k, name]) => `<figure>${phone(k, `${name}, a page of the app`)}<figcaption>${name}</figcaption></figure>`).join('')}</div></section>
        <section class="fp-sec is-green"><div class="fp-w fp-two"><div class="fp-ask"><div class="fp-h"><h2>Ask Chittu</h2><p>Type in your language. It answers from your own numbers, in English, Tamil, Hindi, Kannada, Telugu or Malayalam.</p></div><p class="fp-q1">Who still owes me?</p><div class="fp-a1"><img src="./front/chittu.webp" alt="Chittu, the bird" width="116" height="116" loading="lazy"><p>8 people owe <b>₹6,03,600</b>. Divya Textiles owes ₹73,500.</p></div></div>${phone('ask', 'Ask Chittu, a page of the app')}</div></section>
        <section class="fp-sec" id="fp-install"><div class="fp-w"><div class="fp-h"><h2>Put it on your phone</h2><p>No file to download. It opens like any other app.</p></div><div class="fp-cards">
        <div class="fp-card"><div class="fp-ct">${svg3d('play-store', 44)}<h3>Android</h3></div><ol><li>Tap the green button</li><li><span>Tap ${chip('', 'Install')} in the box of your phone</span></li></ol><button type="button" class="fp-big" data-install="android">Install</button></div>
        <div class="fp-card"><div class="fp-ct"><img src="./icon-192.png" alt="" width="44" height="44"><h3>iPhone</h3></div><ol><li><span>In Safari tap ${{ page: `${chip('page', '')}, then `, dots: `${chip('dots', '')}, then `, share: '' }[safariWay()]}${chip('share', 'Share')}</span></li><li><span>Tap ${safariWay() === 'share' ? '' : `${chip('', 'View More')}, then `}${chip('add', 'Add to Home Screen')}</span></li><li><span>Tap ${chip('', 'Add')} at the top</span></li></ol><button type="button" class="fp-big is-line" data-install="iphone">Show me how</button></div></div></div></section>
        <section class="fp-sec is-soft" id="fp-price"><div class="fp-w fp-two"><div class="fp-h"><h2>${early ? `Free till ${END}` : 'One price for each rig'}</h2><p>${early ? 'After that, bills on your phone stay free. The other parts are one price for each rig. Who joins now pays half in the first year.' : 'Bills on your phone are free. The other parts are one price for each rig.'} Vehicles, staff and bills are not counted.</p></div>
        <div class="fp-card"><div class="fp-seg" role="group" aria-label="Pay for"><button type="button" id="fp-yr" aria-pressed="true">1 year</button><button type="button" id="fp-mo" aria-pressed="false">1 month</button></div><div class="fp-cnt"><b>How many rigs?</b><div><button type="button" id="fp-rl" aria-label="One rig less">−</button><output id="fp-rc"></output><button type="button" id="fp-rm" aria-label="One rig more">+</button></div></div>
        <div class="fp-sums"><p class="fp-sm is-big"><span id="fp-pu"></span><b id="fp-pt"></b></p>${early ? '<p class="fp-sm"><span>After the first year</span><b id="fp-pf"></b></p>' : ''}</div><div id="fp-pb"></div>
        <details class="fp-q"><summary>What stays free without a plan?</summary><p>Bills on your own phone, PDF and WhatsApp stay free always. The plan gives the cloud copy, staff, more rigs, stock, expenses and reports. No auto debit.</p></details></div></div></section>
        <section class="fp-sec" id="fp-faq"><div class="fp-w fp-two"><div class="fp-h"><h2>Questions</h2><a class="fp-gd" href="./guide.html">Guide: every job step by step</a></div><div>${asks(early, END).map(([q, a]) => `<details class="fp-q"><summary>${q}</summary><p>${a}</p></details>`).join('')}</div></div></section>
        <section class="fp-sec is-green fp-end"><div class="fp-w"><h2>Start with your next bore</h2><div class="fp-g" data-google></div>${early ? `<p class="fp-free">Free till ${END}</p>` : ''}</div></section></main>
        <footer class="fp-foot"><div class="fp-w"><a href="./guide.html">Guide</a><a href="#fp-price">Price</a><a href="./borewell-bill-format.html">Borewell bill format</a><a href="./borewell-slab-rate-calculator.html">Slab rate calculator</a><a href="./terms.html">Terms</a><a href="./privacy.html">Privacy</a><a href="${CALL}">Call us</a><span class="fp-version">DrillRig ${versionLabel()}</span></div></footer>`;

/** The price for their number of rigs, for a year or a month. */
function price($, early) {
    let rigs = 1; let year = true; let prices = LIST_PRICES;
    const show = () => {
        const p = rigPrice(rigs, year ? 12 : 1, early, prices); const per = year ? 'a year' : 'a month';
        $('pt').textContent = rs(p.now); $('rc').textContent = `${rigs} rig${rigs > 1 ? 's' : ''}`;
        $('pu').textContent = early ? `First year${year ? '' : ', a month'}` : `For ${year ? '1 year' : '1 month'}`;
        if (early) $('pf').textContent = `${rs(p.full)} ${per}`;
        $('yr').setAttribute('aria-pressed', String(year)); $('mo').setAttribute('aria-pressed', String(!year));
        $('pb').innerHTML = rigs > 1 ? p.rows.map(([name, r]) => `<p class="fp-sm"><span>${name}</span><b>${rs(r)}</b></p>`).join('') : '';
    };
    $('rl').addEventListener('click', () => { rigs = Math.max(1, rigs - 1); show(); });
    $('rm').addEventListener('click', () => { rigs = Math.min(20, rigs + 1); show(); });
    $('yr').addEventListener('click', () => { year = true; show(); });
    $('mo').addEventListener('click', () => { year = false; show(); });
    show();
    askPrices().then((now) => { if (now) { prices = now; show(); } }); // the server's prices, as soon as they are here
}

/** slots: two [Google button, its message], from the top down; onSignIn: "Sign in" for people who have DrillRig. */
export function buildFrontPage({ slots, onSignIn }) {
    const early = isEarlyAccess();
    const page = document.createElement('div');
    page.className = 'fp';
    page.innerHTML = html(early, earlyAccessEndLabel());
    const $ = (id) => page.querySelector(`#fp-${id}`);
    const all = (q) => [...page.querySelectorAll(q)];
    all('[data-google]').forEach((box, i) => box.append(...slots[i]));
    // Their own phone first.
    if (isApple()) for (const box of all('.fp-inst, .fp-cards')) box.append(box.firstElementChild);
    price($, early);
    const pics = all('.fp-row img');
    pics[0].addEventListener('load', () => pics.forEach((i) => { i.loading = 'eager'; }), { once: true }); // the first screen is near: bring the others before the swipe
    page.addEventListener('click', (e) => {
        if (e.target.closest('.fp-in')) { onSignIn(); return; }
        const put = e.target.closest('[data-install]');
        if (put) { openInstall({ on: put.dataset.install }); return; }
        const a = e.target.closest('a[href^="#"]');
        if (a) { e.preventDefault(); page.querySelector(a.getAttribute('href'))?.scrollIntoView(); } // the page scrolls in its own box, the address stays
    });
    setTimeout(() => { // now it stands in its box
        if (!page.parentElement) return;
        if (location.hash === '#price') $('price').scrollIntoView(); // from the guide
        watchFrontInstall(page.parentElement);
    }, 0);
    return page;
}
