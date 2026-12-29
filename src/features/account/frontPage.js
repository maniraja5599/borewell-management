// The front page (owner's pick B "One day", 28 Dec 2026, canvas "DrillRig front page, one day"): what a person sees who opens
// drillrig.in for the first time in a browser. One day of a rig from 6 AM to 9 PM; ONE depth, chosen on top, moves the pipes,
// the diesel, the bill and the money of the whole page. Then real screens, the price for their rigs, questions.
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
    return { rows, total: rows.reduce((t, r) => t + r.amount, 0) };
}

/** What `rigs` rigs cost: { now (half in the first year for who joins early), full, rows: [[name, rupees]] }; the rows add up to `now`. */
export function rigPrice(rigs, months, early, prices = LIST_PRICES) {
    const pay = (n) => (n ? payQuote({ rigs: Array.from({ length: n }, (_, i) => ({ id: i, picked: true })), months, prices, plan: { early } }) : { after: 0, sum: 0 });
    const all = pay(rigs);
    const rows = Array.from({ length: Math.min(rigs, 4) }, (_, i) => [i === 3 && rigs > 4 ? `4th to ${rigs}th rig` : `${['1st', '2nd', '3rd', '4th'][i]} rig`, pay(i === 3 ? rigs : i + 1).after - pay(i).after]);
    return { now: all.after, full: all.sum, rows };
}

// The example day. Ravi paid 5,000 in advance and 50,000 to the manager.
const ADVANCE = 5000;
const PAID = 50000;
const CREW = [['worker-operator', 'Selvam', 'Operator', 1200], ['worker-driver', 'Raja', 'Driver', 950], ['worker-helper', 'Arun', 'Helper', 650], ['worker-labour', 'Babu', 'Labour', 600]];
const SPEND = [['utensils', 'Food', 650], ['x-tea', 'Tea', 120], ['fuel', 'Diesel', 9300], ['x-tyre', 'Puncture', 250], ['x-toll', 'Toll', 185], ['x-water', 'Water', 80], ['cog', 'Spares', 1450], ['x-weld', 'Welding', 400]];

/** Pipes, diesel and hammer after a bore of so many feet: [icon, name, number, 0..1 left, words, low]. */
export function exampleStock(feet) {
    const litres = Math.round(feet * 0.35); const left = 420 - litres; const hammer = 1000 - feet;
    return [
        ['cylinder', '7" pipes on the rig', '16 left', 16 / 20, '20 before, this bore took 4 (80 ft)', false],
        ['fuel', 'Diesel in the tank', `${left} L`, left / 420, left < 100 ? `Took ${litres} L. Low: fill before the next bore` : `420 L before, this bore took ${litres} L`, left < 100],
        ['hammer', 'Hammer', hammer ? `${hammer.toLocaleString('en-IN')} ft left` : 'Service now', hammer / 1000, hammer <= 200 ? 'Check the hammer: 10,000 ft is near' : `Checked every 10,000 ft, ran ${(10000 - hammer).toLocaleString('en-IN')} ft`, hammer <= 200]
    ];
}

const DAY = [
    ['6 AM', '6:00 AM', "Your phone tells you today's bores", 'booking calendar for each rig, your own booking link with QR and Nalla Neram.'],
    ['7:30', '7:30 AM', 'Tap who came. Wages add up.', 'salary and advance, lorry papers with reminders, own rights for each manager, Aadhaar kept locked, a page for each staff.'],
    ['11 AM', '11:00 AM', 'The bore takes its own stock', '10", 7" and 5" pipes, bit size in mm, tank of every vehicle, stock moved between rigs.'],
    ['2 PM', '2:00 PM', 'The bill is ready before the rig leaves', 'quotation, re-bore with only the new feet, many bores in one bill, GST bill and file, discount, 4 looks in 8 colours with your logo.'],
    ['6 PM', '6:00 PM', 'Know who has the cash', 'UPI with its number, what you owe each shop, agents and commission, who still owes you with a Call button.', 'Ravi paid ₹50,000 to your manager Mani. Tap a picture for each expense.'],
    ['9 PM', '9:00 PM', 'One look, then sleep', 'profit of the month, reports in Excel and PDF, works without signal and copies itself to the cloud, same account on Android, iPhone and computer, a partner who can only look.']
];
const CARDS = [
    '<div class="fp-card fp-msg"><img src="./icon-192.png" alt="" width="96" height="96"><div><b>2 bores today</b><p>Rig 1: Ravi, Paramathi, <span data-ft></span></p><p>Rig 2: Kumar, Mohanur, re-bore 300 ft</p><small>Advance from Ravi: ₹5,000</small></div></div>',
    '<div class="fp-card"><div id="fp-staff"></div><div class="fp-sum"><span id="fp-came"></span><b id="fp-wage"></b></div></div>',
    '<div class="fp-card" id="fp-stock"></div>',
    `<div class="fp-card fp-paper"><header><b>Final bill</b><span>Ravi, Paramathi<br>New bore, 6.5"</span></header><table><thead><tr><th>Feet</th><th>Count</th><th>Rate</th><th>Amount</th></tr></thead><tbody id="fp-rows"></tbody></table>
        <div class="fp-tot"><span>Total</span><b data-tot></b></div><button class="fp-send" type="button" id="fp-send">Send on WhatsApp</button><div class="fp-chat" id="fp-chat" role="status"><div>${svg3d('file-text', 34)}<span>Bill SM-101.pdf<small>1 page, with your UPI QR</small></span></div><p>Total <b data-tot></b>. Thank you, Ravi.</p></div></div>`,
    `<div class="fp-card"><div class="fp-pics" id="fp-pics">${SPEND.map(([ic, name], i) => `<button type="button" data-n="${i}">${svg3d(ic, 32)}${name}</button>`).join('')}</div><div class="fp-sm"><span>Mani got from Ravi</span><b>${rs(PAID)}</b></div><div class="fp-sm"><span id="fp-spn"></span><b id="fp-spent"></b></div><div class="fp-sm"><span>Cash with Mani now</span><b class="fp-gr" id="fp-mani"></b></div><button class="fp-undo" type="button" id="fp-undo">Take the last expense off</button></div>`,
    `<div class="fp-day fp-sky"><div class="fp-luna" aria-hidden="true"></div><h3>Billed today</h3><p class="fp-big" data-tot></p><div class="fp-sm"><span>Drilled</span><b data-ft></b></div><div class="fp-sm"><span>Got from Ravi, with advance</span><b class="fp-gr">${rs(ADVANCE + PAID)}</b></div><div class="fp-sm"><span>Ravi still owes</span><b class="fp-red" id="fp-owes"></b></div><div class="fp-sm"><span>Spent, and wages of the day</span><b id="fp-out"></b></div></div>`
];
// The menu, each with the picture this thing has in the app (owner, 28 Dec 2026): [picture, name, link, only on phones]
const LINKS = [['price', 'Price', '#fp-price'], ['image', 'Real app screens', '#fp-screens', true], ['book-open', 'Guide', './guide.html'], ['message-circle', 'Questions', '#fp-faq'], ['phone-user', 'Call us', CALL, true]];
const links = (size, phone = false) => LINKS.filter((x) => phone || !x[3]).map(([ic, name, to]) => `<a href="${to}">${svg3d(ic, size)}${name}</a>`).join('');
// [picture in public/front, name, its height at 560 wide]
const SCREENS = [['home', 'Home', 872], ['new', 'New bill', 872], ['bill', 'The bill', 896], ['cal', 'Bookings', 699], ['stock', 'Stock', 872], ['exp', 'Expenses', 955], ['reports', 'Reports', 872]];
const asks = (early, END) => [
    ['Does it work without signal?', 'Yes. Make bills at the site. Everything is copied to the cloud when the signal is back.'],
    ['What can my manager and staff see?', 'You choose. A manager sees only their rigs and what you allow. Staff see only their own page. A partner can only look.'],
    ['Can I set my own rates?', 'Yes. Your slab for every 100 feet, pipe rates, bata and your logo, once. Every bill uses them.'],
    [early ? `What if I do not pay after ${END}?` : 'What if I do not pay?', 'Your bills stay. You can still make bills on your phone and send them. The other parts wait till you take the plan.']
];
const land = (back) => `<svg class="fp-land" viewBox="0 0 1200 200" preserveAspectRatio="none" aria-hidden="true">${back ? '<path d="M0 95 150 55 330 100 520 40 700 92 880 50 1040 90 1200 58V200H0z" fill="var(--h1)"/>' : ''}<path d="M0 135 220 100 460 140 720 104 960 142 1200 108V200H0z" fill="var(--h2)"/></svg>`;

const html = (early, END) => `<div class="fp-top"><div class="fp-w fp-bar"><a href="#fp-main" aria-label="DrillRig, top of the page"><img src="./drillrig_logo.webp" alt="DrillRig" width="863" height="214"></a>
        <nav class="fp-links" aria-label="Main">${links(24)}<button type="button" class="fp-in" id="fpSignIn">Sign in</button></nav>
        <details class="fp-menu" id="fp-menu"><summary aria-label="Menu"><i></i></summary><nav aria-label="Phone menu">${links(32, true)}<button type="button" class="fp-in">${svg3d('key', 26)}Sign in</button></nav></details></div>
        <nav class="fp-rail" aria-label="The day"><div class="fp-w"><div class="fp-path" aria-hidden="true"><div class="fp-sun" id="fp-sun"></div></div>${DAY.map(([t], i) => `<a href="#fp-s${i + 1}">${t}</a>`).join('')}</div></nav></div>
        <main id="fp-main">
        <section class="fp-hero"><div class="fp-w"><h1 id="signInGateTitle">Your whole rig day, on one phone.</h1><p class="fp-sub">Bookings, staff, stock, bills and money. Made for borewell owners.</p><div class="fp-g" data-google></div><p class="fp-free">${early ? `Free till ${END}` : 'Bills on your phone are free'}</p><p class="fp-legal">By continuing you agree to the <a href="./terms.html">Terms</a> and <a href="./privacy.html">Privacy Policy</a>.</p></div>
        <div class="fp-scene"><div class="fp-disc"></div>${land(true)}<div class="fp-ground"></div><img src="./front/lorry.webp" alt="Borewell lorry on the road in the morning" width="1120" height="722" fetchpriority="high"></div></section>
        <section class="fp-ask"><div class="fp-w"><h2>Ravi wants a bore today. How deep?</h2><div class="fp-dep"><button type="button" id="fp-less" aria-label="10 feet less">−</button><output id="fp-feet" for="fp-depth"></output><button type="button" id="fp-plus" aria-label="10 feet more">+</button></div><input type="range" id="fp-depth" min="300" max="1000" step="10" value="620" aria-label="Depth in feet"><p>Move it. Pipes, bill and money below change with it.</p></div></section>
        ${DAY.map(([, time, title, also, lead], i) => `<section class="fp-s fp-s${i + 1}" id="fp-s${i + 1}"><div class="fp-w"><div class="fp-l"><p class="fp-t">${time}</p><h2>${title}</h2>${lead ? `<p class="fp-lead">${lead}</p>` : ''}<p class="fp-also"><b>Also:</b> ${also}</p></div>${CARDS[i]}</div></section>`).join('\n        ')}
        <section class="fp-strip" id="fp-screens"><div class="fp-w"><h2>The real app</h2><p>Swipe. Names and numbers are samples.</p></div><div class="fp-row" tabindex="0" role="group" aria-label="App screens">${SCREENS.map(([k, name, h]) => `<figure><img src="./front/${k}.webp" alt="${name}, a page of the app" width="560" height="${h}" loading="lazy"><figcaption>${name}</figcaption></figure>`).join('')}</div></section>
        <section class="fp-price" id="fp-price"><div class="fp-w fp-pr"><div><h2>${early ? 'Free now. Half price in your first year.' : 'One price for each rig'}</h2><p class="fp-lead">You pay by the number of rigs. Vehicles, staff and bills are not counted.</p>
        ${early ? `<div class="fp-way"><div>Now<b>₹0</b>till ${END.replace('March', 'Mar')}</div><div>First year<b id="fp-p1"></b><span data-many></span></div><div>After that<b id="fp-p2"></b><span data-many></span></div></div>` : ''}</div>
        <div class="fp-card"><div class="fp-seg" role="group" aria-label="Pay for"><button type="button" id="fp-yr" aria-pressed="true">1 year</button><button type="button" id="fp-mo" aria-pressed="false">1 month</button></div><div class="fp-cnt"><span>How many rigs?</span><div><button type="button" id="fp-rl" aria-label="One rig less">−</button><output id="fp-rc"></output><button type="button" id="fp-rm" aria-label="One rig more">+</button></div></div>
        <div class="fp-big2"><b id="fp-pt"></b><span id="fp-pu"></span><s id="fp-pf"></s></div><div id="fp-pb"></div><details class="fp-stay"><summary>What stays free without a plan?</summary><p>Bills on your own phone, PDF and WhatsApp stay free always. The plan gives the cloud copy, staff, more rigs, stock, expenses and reports. No auto debit.</p></details></div></div></section>
        <section class="fp-faq" id="fp-faq"><div class="fp-w"><h2>Questions</h2>${asks(early, END).map(([q, a]) => `<details class="fp-q"><summary>${q}</summary><p>${a}</p></details>`).join('')}<a class="fp-gd" href="./guide.html"><span>Guide: every job step by step</span><span aria-hidden="true">›</span></a></div></section>
        <section class="fp-end"><div class="fp-disc"></div>${land(false)}<div class="fp-w"><h2>Tomorrow, 6 AM. Start with your next bore.</h2><div class="fp-g" data-google></div>${early ? `<p class="fp-free">Free till ${END}</p>` : ''}</div></section></main>
        <footer class="fp-foot"><div class="fp-w"><a href="./guide.html">Guide</a><a href="#fp-price">Price</a><a href="./borewell-bill-format.html">Borewell bill format</a><a href="./borewell-slab-rate-calculator.html">Slab rate calculator</a><a href="./terms.html">Terms</a><a href="./privacy.html">Privacy</a><a href="${CALL}">Call us</a><span class="fp-version">DrillRig ${versionLabel()}</span></div></footer>`;

/** The day: one depth, who came and what was spent move every number on the page. */
function day($, all) {
    let feet = 620; const came = CREW.map(() => 1); const spent = [2, 0, 1];
    $('stock').innerHTML = exampleStock(feet).map(([ic, name]) => `<div class="fp-m"><div>${svg3d(ic, 30)}<span>${name}</span><b></b></div><u><i></i></u><small></small></div>`).join('');
    $('staff').innerHTML = CREW.map(([ic, name, job, wage], i) => `<div class="fp-li">${svg3d(ic, 38)}<span>${name}<small>${job}, ${rs(wage)} a day</small></span><div class="fp-pa" role="group" aria-label="${name}">${[[1, 'P', 'Present'], [0.5, '½', 'Half day'], [0, 'A', 'Absent']].map(([v, t, l]) => `<button type="button" data-n="${i}" data-v="${v}" aria-label="${l}" aria-pressed="${v === 1}">${t}</button>`).join('')}</div></div>`).join('');
    const total = () => spent.reduce((t, i) => t + SPEND[i][2], 0);
    const show = () => {
        const b = exampleBill(feet); const wages = CREW.reduce((t, c, i) => t + c[3] * came[i], 0); const out = total();
        $('feet').textContent = `${feet} ft`; $('depth').value = feet;
        all('[data-ft]').forEach((e) => { e.textContent = `${feet} ft`; }); all('[data-tot]').forEach((e) => { e.textContent = rs(b.total); });
        $('rows').innerHTML = b.rows.map((r) => `<tr><td>${r.name}</td><td>${r.count || ''}</td><td>${r.rate ? rs(r.rate) : ''}</td><td>${rs(r.amount)}</td></tr>`).join('');
        exampleStock(feet).forEach(([, , big, part, words, low], i) => {
            const e = $('stock').children[i];
            e.classList.toggle('fp-lo', low); e.querySelector('b').textContent = big; e.querySelector('small').textContent = words;
            e.querySelector('u i').style.transform = `scaleX(${Math.max(0.02, Math.min(1, part))})`;
        });
        $('wage').textContent = rs(wages); $('came').textContent = `Wages today, ${came.filter(Boolean).length} of ${CREW.length} came`;
        const last = SPEND[spent.at(-1)];
        $('spn').textContent = last ? `Spent, last: ${last[1]} ${rs(last[2])}` : 'Spent'; $('spent').textContent = `${out ? '− ' : ''}${rs(out)}`; $('mani').textContent = rs(PAID - out); $('undo').disabled = !last;
        $('owes').textContent = rs(b.total - ADVANCE - PAID); $('out').textContent = rs(out + wages);
    };
    const to = (f) => { feet = Math.max(300, Math.min(1000, f)); show(); };
    $('depth').addEventListener('input', (e) => to(Number(e.target.value)));
    $('less').addEventListener('click', () => to(feet - 10)); $('plus').addEventListener('click', () => to(feet + 10));
    $('staff').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; came[b.dataset.n] = Number(b.dataset.v); for (const x of b.parentNode.children) x.setAttribute('aria-pressed', String(x === b)); show(); });
    $('pics').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && total() + SPEND[b.dataset.n][2] <= PAID) { spent.push(Number(b.dataset.n)); show(); } }); // never more than Mani has
    $('undo').addEventListener('click', () => { spent.pop(); show(); });
    $('send').addEventListener('click', () => { $('chat').classList.add('fp-on'); $('send').textContent = 'Sent (sample)'; });
    show();
}

/** The price for their number of rigs, for a year or a month. */
function price($, all, early) {
    let rigs = 1; let year = true; let prices = LIST_PRICES;
    const show = () => {
        const p = rigPrice(rigs, year ? 12 : 1, early, prices); const many = `${rigs} rig${rigs > 1 ? 's' : ''}`;
        if (early) { $('p1').textContent = rs(p.now); $('p2').textContent = rs(p.full); all('[data-many]').forEach((e) => { e.textContent = `${many}, a ${year ? 'year' : 'month'}`; }); }
        $('pt').textContent = rs(p.now); $('pf').textContent = early ? rs(p.full) : ''; $('rc').textContent = many;
        $('pu').textContent = year ? (early ? 'for the first year' : 'a year') : (early ? 'a month in the first year' : 'a month');
        $('yr').setAttribute('aria-pressed', String(year)); $('mo').setAttribute('aria-pressed', String(!year));
        $('pb').innerHTML = rigs > 1 ? p.rows.map(([name, r]) => `<div class="fp-sm">${name}<b>${rs(r)}</b></div>`).join('') : '';
    };
    $('rl').addEventListener('click', () => { rigs = Math.max(1, rigs - 1); show(); });
    $('rm').addEventListener('click', () => { rigs = Math.min(20, rigs + 1); show(); });
    $('yr').addEventListener('click', () => { year = true; show(); });
    $('mo').addEventListener('click', () => { year = false; show(); });
    show();
    askPrices().then((now) => { if (now) { prices = now; show(); } }); // the server's prices, as soon as they are here
}

/** The sun walks along the line of the day; the cards come up softly. box = the element that scrolls. */
function walk(page, box, $, all) {
    const links = all('.fp-rail a'); const stops = links.map((a) => page.querySelector(a.getAttribute('href'))); const sun = $('sun');
    let busy = false;
    const go = () => {
        busy = false;
        const y = 170; let k = -1;
        stops.forEach((s, i) => { if (s.getBoundingClientRect().top < y) k = i; });
        const r = stops[k]?.getBoundingClientRect();
        const at = r ? k + Math.max(0, Math.min(1, (y - r.top) / r.height)) * (k < 5 ? 1 : 0) : 0;
        sun.style.left = `${(at / 5) * 100}%`; sun.classList.toggle('fp-moon', at >= 4.6);
        links.forEach((a, i) => (i === k ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
    };
    box.addEventListener('scroll', () => { if (!busy) { busy = true; requestAnimationFrame(go); } }, { passive: true });
    go();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((list) => { for (const e of list) if (e.isIntersecting) { e.target.classList.add('fp-in3'); e.target.classList.remove('fp-in2'); io.unobserve(e.target); } }, { root: box, rootMargin: '60px' });
    for (const e of all('.fp-s .fp-card, .fp-day')) if (e.getBoundingClientRect().top > innerHeight) { e.classList.add('fp-in2'); io.observe(e); }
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
    day($, all); price($, all, early);
    all('.fp-row img')[0].addEventListener('load', () => all('.fp-row img').forEach((i) => { i.loading = 'eager'; }), { once: true }); // the first screen is near: bring the others before the swipe
    const menu = $('menu');
    page.addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu.open) { menu.open = false; menu.querySelector('summary').focus(); } });
    page.addEventListener('click', (e) => {
        if (e.target.closest('.fp-in')) { onSignIn(); return; }
        const a = e.target.closest('a[href^="#"]');
        if (a) { e.preventDefault(); page.querySelector(a.getAttribute('href'))?.scrollIntoView(); } // the page scrolls in its own box, the address stays
        if (a || !e.target.closest('.fp-menu')) menu.open = false;
    });
    setTimeout(() => { // now it stands in its box
        if (!page.parentElement) return;
        walk(page, page.parentElement, $, all);
        if (location.hash === '#price') $('price').scrollIntoView(); // from the guide
    }, 0);
    return page;
}
