// Super admin, one business in full, with the server MOCKED (no cloud traffic): the bottom bar never moves when the
// page scrolls; business → rigs, bills, work log, customers; tap a bill → the full paper; phone Back; wrong and
// hostile data; a server without 0043.
//   npm run build && npx vite preview --port 4173     node e2e/adminbiz.e2e.mjs
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const BASE = process.env.E2E_BASE || 'http://localhost:4173';
const OUT = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'drillrig-adminbiz-'));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = '') => results.push({ ok: !!ok, name, detail: typeof detail === 'string' ? detail : JSON.stringify(detail) });
const iso = (d) => new Date(Date.now() + d * 864e5).toISOString();
const CO = '11111111-1111-4111-8111-111111111111'; const CO2 = '22222222-2222-4222-8222-222222222222';
const months = Array.from({ length: 12 }, (_, i) => { const d = new Date(Date.now() + 5.5 * 36e5); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 11 + i, 1)).toISOString().slice(0, 7); });
const M = (list) => months.map((month, i) => ({ month, bills: list[i] || 0, feet: (list[i] || 0) * 640, billed: (list[i] || 0) * 71000, received: 0 }));
const EVIL = '<img src=x onerror="window.__hacked=1"><script>window.__hacked=1</script>';
const RIGS = [
    { id: 'r1', name: 'Rig 1', prefix: 'AB', bill_prefix: 'AB', state: 'free', trial_ends_at: iso(20), paid_until: null, archived_at: null, created_at: iso(-90), staff: [{ name: 'Murugan', type: 'operator' }, { name: EVIL, type: 'helper' }],
        stats: { bills: 25, feet: 16000, billed: 1773330, received: 400000, due: 1373330, last_day: '2026-12-20', worked: 14, hours: 212.5, speed: 76, month_bills: 3, month_feet: 1920, month_billed: 213000 }, months: M([0, 0, 0, 0, 0, 1, 3, 4, 5, 5, 4, 3]) },
    { id: 'r2', name: 'Rig 2 with a long long name', prefix: 'R2', bill_prefix: 'R2', state: 'ended', trial_ends_at: iso(-3), paid_until: null, archived_at: null, created_at: iso(-40), staff: [], stats: null, months: null },
    { id: 'r3', name: 'Old rig', prefix: 'OL', bill_prefix: 'OL', state: 'archived', trial_ends_at: iso(-90), paid_until: null, archived_at: iso(-60), created_at: iso(-200), staff: [], stats: null, months: null }];
const BILLS = Array.from({ length: 60 }, (_, i) => ({ id: `b${i}`, bill_no: `AB-${160 - i}`, doc: 'bill', day: '2026-12-10', customer: i === 1 ? EVIL : `Customer ${i}`, phone: `98765${String(i).padStart(5, '0')}`, place: 'Rasipuram', depth: 640, total: 71000, paid: i % 2 ? 71000 : 10000, due: i % 2 ? 0 : 61000, rig: 'Rig 1', work: i < 14 }));
const billOf = (id) => ({ company: 'Anand borewell', rig: 'Rig 1', made_by: 'anand@example.com', updated_at: iso(-1), deleted: false, day: '2026-12-10', total: 71000, paid: 10000, due: 61000,
    brand: { companyName: 'Anand Borewells', phones: '98765 00000', address: 'Namakkal', finalBillTermsNote: 'Thank you !' }, names: { workers: { w1: 'Murugan', w2: 'Selvam' }, tools: { t1: { tool: 'hammer', size: '6.5', brand: 'Mission' }, t2: { tool: 'bit', code: 'KB-7' } } },
    bill: { id, billNo: 'AB-160', billDate: '2026-12-10', createdAt: '2026-12-10T08:00:00Z', custName: id === 'b1' ? EVIL : 'Customer 0', custPhone: '9876500000', custLocation: id === 'b1' ? EVIL : 'Rasipuram',
        snapshot: id === 'b2' ? null : { docType: 'INVOICE', drillingType: 'new', boreDia: '6.5"', totalDepth: 640, baseDrillingRate: 90, drillingCost: 57600, slabDetails: [{ slabIndex: 0, range: '0-300', depth: 300, rate: 90, cost: 27000 }, { slabIndex: 1, range: '300-640', depth: 340, rate: 90, cost: 30600 }],
            pvc7Length: 20, pvc7Rate: 400, pvc7Cost: 8000, boreBataCost: 3000, extraItems: [{ name: id === 'b1' ? EVIL : 'Welding', qty: 0, amount: 2400 }], grossSubtotal: 71000, grandTotal: 71000, advancePaidAmount: 10000, initialAdvanceAmount: 10000, balancePayable: 61000, customNote: id === 'b1' ? EVIL : 'Water at 420 ft' },
        payments: id === 'b2' ? 'broken' : [{ amount: 10000, date: '2026-12-10', mode: 'Cash' }], work: id === 'b3' ? undefined : { v: 1, operatorId: 'w1', helperIds: ['w2', 'gone'], compStart: 7100, compEnd: 7108.5, obFeet: 0, hammerId: 't1', bits: [{ toolId: 't2', mm: 164.5 }], waterIn: 2.5, note: '' } } });
let mode = {}; const calls = [];
const RPC = {
    drillrig_admin_whoami: () => ({ admin: true }), drillrig_admin_companies: () => ({ total: 2, rows: [{ id: CO, name: 'Anand borewell', owner_email: 'anand@example.com', rigs: ['free'], members: 1, bills: 25, billed: 1773330, customers: 9, created_at: iso(-90), last_change: iso(-1) }, { id: CO2, name: 'Second', owner_email: 's@example.com', rigs: ['free'], members: 1, bills: 0, customers: 0, created_at: iso(-9), last_change: null }] }),
    drillrig_admin_company: (a) => ({ company: { id: a.p_company, name: a.p_company === CO ? 'Anand borewell' : 'Second', created_at: iso(-90), suspended_at: null }, members: [{ email: 'anand@example.com', name: 'Anand', role: 'owner', status: 'active', last_sign_in: iso(-1) }], rigs: RIGS.map((r) => ({ ...r, bills: r.stats?.bills || 0 })), invites: [],
        activity: [{ at: iso(-0.1), kind: 'bill', record_id: 'b0', action: 'edit', by: 'anand@example.com', summary: { billNo: 'AB-160' } }, { at: iso(-0.2), kind: 'customer', record_id: 'c1', action: 'delete', by: null, summary: { name: 'Raju' } }], counts: { bill: 25, customer: 9 }, bytes: 150000, last_change: iso(-0.1) }),
    drillrig_admin_report: () => ({ quotes: 2, all: { bills: 25, feet: 16000, billed: 1773330, received: 400000, due: 1373330, unpaid_bills: 13 }, this_month: { bills: 3, feet: 1920, billed: 213000, received: 10000 }, last_month: { bills: 4, feet: 2560, billed: 284000, received: 90000 }, months: M([0, 0, 0, 0, 0, 1, 3, 4, 5, 5, 4, 3]), top_dues: [{ customer: 'Customer 0', phone: '9876500000', due: 61000, bills: 1, oldest: '2026-12-10' }], rigs: [] }),
    drillrig_admin_rig_stats: () => (mode.no43 ? null : { owner: { name: 'Anand', phone: '+919876500000' }, rigs: RIGS, no_rig: { stats: { bills: 2, feet: 900, billed: 90000 }, months: M([]) } }),
    drillrig_admin_fleet: () => [{ rig_id: 'r1', rig_name: 'Rig 1', company_id: CO, company_name: 'Anand borewell', trial_ends_at: iso(20), created_at: iso(-20), vehicle_count: 1, vehicles: [{ id: 'v1', type: 'rig', number: 'TN45AB1234', km: { now: 62300 }, papers: [{ key: 'fc', till: iso(5).slice(0, 10) }] }] }],
    drillrig_admin_bills: (a) => { let r = BILLS; if (a.p_search) r = r.filter((b) => [b.customer, b.phone, b.bill_no].join(' ').toLowerCase().includes(a.p_search.toLowerCase())); if (a.p_status === 'due') r = r.filter((b) => b.due > 0); return { total: r.length, sum: { billed: 0, received: 0, due: 0 }, rows: r.slice(a.p_offset, a.p_offset + a.p_limit) }; },
    drillrig_admin_bill_full: (a) => billOf(a.p_bill),
    drillrig_admin_work: () => ({ bills: 25, total: 14, feet: 8960, hours: 118.5, speed: 76, operators: [{ name: 'Murugan', bores: 12, feet: 7680, hours: 101 }], names: billOf('b0').names, rows: BILLS.slice(0, 14).map((b) => ({ ...b, new_ft: 640, hours: 8.5, work: billOf('b0').bill.work })) }),
    drillrig_admin_customers: () => ({ total: 2, rows: [{ id: 'c1', name: 'Customer 0', phone: '9876500000', village: 'Rasipuram', bills: 1, billed: 71000, due: 61000, last_day: '2026-12-10' }, { id: 'c2', name: 'New one', phone: '', village: '', bills: 0, billed: 0, due: 0 }] }),
    drillrig_admin_profile: () => ({ owner: { name: 'Anand', email: 'anand@example.com', signed_up: iso(-90) }, brand: { companyName: 'Anand Borewells', phones: '9876500000', upiId: 'a@ybl', logoDataUrl: 'javascript:alert(1)' }, rateCards: [{ name: 'Normal', base: 90, pvc7: 400, bata: 3000, slabs: 5, maxDepth: 1000, isDefault: true }] }),
    drillrig_admin_extend: () => ({ ok: true }), drillrig_admin_pause: () => { throw new Error('server said no'); }, drillrig_admin_set_rig_dates: () => ({})
};

const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
const p = await browser.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load|net::ERR/.test(m.text())) errors.push(m.text()); });
await p.setRequestInterception(true);
p.on('request', async (r) => {
    const u = r.url();
    if (!/supabase\.co/.test(u)) return /accounts\.google\.com/.test(u) ? r.abort() : r.continue();
    const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
    const json = (body, status = 200) => r.respond({ status, headers, contentType: 'application/json', body: JSON.stringify(body) }).catch(() => {});
    if (r.method() === 'OPTIONS') return r.respond({ status: 204, headers });
    const fn = u.match(/\/rpc\/([a-z0-9_]+)/)?.[1];
    if (!fn) return json(/\/user/.test(u) ? { id: 'u1', email: 'admin@example.com', aud: 'authenticated' } : {});
    const a = JSON.parse(r.postData() || '{}');
    calls.push({ fn, a });
    if (mode.no43 && /rig_stats|bill_full|admin_work/.test(fn)) return json({ code: 'PGRST202', message: `Could not find the function public.${fn}(p_company) in the schema cache` }, 404);
    if (mode.slow?.(fn, a)) await wait(mode.slow(fn, a));
    try { return json(RPC[fn] ? RPC[fn](a) : []); } catch (e) { return json({ message: e.message }, 400); }
});
await p.evaluateOnNewDocument(() => {
    if (location.protocol === 'about:') return;
    localStorage.setItem('drillrig_auth', JSON.stringify({ access_token: 'x.eyJzdWIiOiJ1MSJ9.y', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'u1', email: 'admin@example.com', aud: 'authenticated', app_metadata: {}, user_metadata: {} } }));
});
const app = (fn, ...a) => p.evaluate(fn, ...a);
const shot = (n) => p.screenshot({ path: path.join(OUT, `${n}.png`) });
const phone = (w = 390, hh = 844) => p.setViewport({ width: w, height: hh, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true });
const at = async (tab) => { await p.goto('about:blank'); await p.goto(`${BASE}/admin.html#tab=${tab}`, { waitUntil: 'networkidle0' }); await wait(400); };
const click = async (sel, text, ms = 350) => { const ok = await app((sel, text) => { const b = [...document.querySelectorAll(sel)].filter((x) => x.offsetParent !== null || x.closest('dialog[open]')).find((x) => !text || x.textContent.includes(text)); if (!b) return false; b.click(); return true; }, sel, text); await wait(ms); return ok; };
const sheet = () => app(() => document.querySelector('dialog.sheet[open]')?.innerText || '');
const biz = () => app(() => document.querySelector('dialog.biz[open]')?.innerText || '');
const over = () => app(() => { const bad = []; for (const s of ['.pg', 'dialog.biz[open] .biz-body', 'dialog.sheet[open] .sh-body']) { const e = document.querySelector(s); if (e && e.scrollWidth > e.clientWidth + 1) bad.push(`${s} ${e.scrollWidth}>${e.clientWidth}`); } if (document.documentElement.scrollWidth > innerWidth) bad.push('page'); return bad; });
const small = (root) => app((root) => [...document.querySelectorAll(`${root} button, ${root} select, ${root} a`)].filter((b) => b.offsetParent && !b.closest('.seg, .act-row, .mb') && b.offsetHeight < 40).map((b) => `${b.textContent.slice(0, 20)} ${b.offsetHeight}`), root);
const openCo = async (name = 'Anand') => { await click('.rw', name, 700); };

// ---------- the bottom bar ----------
await phone();
await at('businesses');
const bar = () => app(() => { const r = document.querySelector('.tabs').getBoundingClientRect(); return { b: Math.round(r.bottom), h: innerHeight, hit: !!document.elementFromPoint(innerWidth / 2, innerHeight - 20)?.closest('.tabs') }; });
await app(() => { const x = document.createElement('div'); x.style.cssText = 'height:3000px;flex:none'; document.querySelector('.pg').append(x); });
const bars = [];
const cdp = await p.createCDPSession();
for (const [from, to] of [[700, 150], [700, 150], [200, 760]]) { await cdp.send('Input.synthesizeScrollGesture', { x: 195, y: from, yDistance: to - from, speed: 1600 }); bars.push(await bar()); }
const doc = await app(() => ({ doc: document.documentElement.scrollHeight - innerHeight, y: scrollY, pg: document.querySelector('.pg').scrollTop }));
check('bottom bar: at the bottom through every scroll; only the page box moves', bars.every((b) => b.b === b.h && b.hit) && doc.doc <= 0 && doc.y === 0 && doc.pg > 100, { bars, doc });
await phone(390, 780); await wait(200); // the address bar comes back: a smaller screen
check('bottom bar: still at the bottom when the screen height changes', (await bar()).b === 780, await bar());
await phone();

// ---------- business ----------
await at('businesses');
await openCo();
const ov = await biz();
check('overview: money, this and last month, rigs, dues, owner contact', /₹17\.73 L/.test(ov) && /To collect/.test(ov) && /This month/.test(ov) && /Rig 1/.test(ov) && /Customer 0/.test(ov) && /Call owner/.test(ov) && !/Old rig/.test(ov), ov.slice(0, 500));
await shot('1-overview');
check('nothing small to tap in the popup', !(await small('dialog.biz')).length, await small('dialog.biz'));
await app(() => document.querySelectorAll('dialog.biz .mb-c')[8].click()); await wait(500);
const mc = calls.filter((c) => c.fn === 'drillrig_admin_bills').at(-1).a;
check('tap a month → its bills', mc.p_month === months[8] && await app((m) => document.querySelector('dialog.biz select[aria-label=Month]').value === m, months[8]), mc);
await click('.biz-tabs button', 'Rigs', 500); await shot('2-rigs');
check('rigs: every rig, the hidden one, and bills without a rig', /Rig 2 with a long/.test(await biz()) && /Hidden/.test(await biz()) && /Bills without a rig/.test(await biz()));
await click('.rig-big', 'Rig 1', 500);
const rg = await sheet();
check('a rig: numbers, vehicles, people, speed', /212|213/.test(rg) && /TN45AB1234/.test(rg) && /Murugan/.test(rg) && /76 ft an hour/.test(rg) && /14 of 25 bills/.test(rg), rg.slice(0, 700));
await shot('3-rig');
await click('dialog.sheet .btn', 'Work log', 600);
const wk = await biz();
check('rig → its work log', !(await sheet()) && /Feet by operator/.test(wk) && /75 ft\/hr/.test(wk) && /KB-7/.test(wk) && calls.at(-1).a.p_rig === 'r1', wk.slice(0, 500));
await shot('4-work');
await app(() => { document.querySelector('.biz-body').scrollTop = 300; }); await wait(100);
await click('dialog.biz .rw', 'AB-159', 700);
await p.goBack(); await wait(300);
check('phone Back: the bill closes, the business stays where it was', !(await sheet()) && /Feet by operator/.test(await biz()) && await app(() => document.querySelector('.biz-body').scrollTop) === 300);
await click('dialog.biz .rw', 'AB-160', 700);
const bl = await app(() => { const s = document.querySelector('dialog.sheet[open]'); return { t: s.innerText, paper: s.querySelector('.bill-receipt-card')?.innerText || '', w: s.querySelector('.bill-receipt-card')?.getBoundingClientRect().width }; });
check('full bill paper: company, customer, lines, total, balance, words', /Anand Borewells/i.test(bl.paper) && /Customer 0/.test(bl.paper) && /300/.test(bl.paper) && /Welding/.test(bl.paper) && /₹71,000/.test(bl.paper) && /₹61,000/.test(bl.paper) && /Sixty-One Thousand/.test(bl.paper) && /Water at 420 ft/.test(bl.paper), bl.paper);
check('bill: payments and work details with names', /₹10,000[\s\S]*Cash/.test(bl.t) && /Murugan/.test(bl.t) && /Selvam, Removed person/.test(bl.t) && /7,100 to 7,108\.5/.test(bl.t) && /8\.5 hrs/.test(bl.t) && /75 ft an hour/.test(bl.t) && /KB-7 · 164\.5 mm · 20 to 640 ft/.test(bl.t) && /2\.5 inch/.test(bl.t), bl.t.slice(-900));
await shot('5-bill');
await app(() => { document.querySelector('.sh-body').scrollTop = 560; }); await wait(150); await shot('6-bill-work');
await click('dialog.sheet .sh-close', '✕');
// hostile and broken data
await click('.biz-tabs button', 'Bills', 600);
await shot('7-bills');
await click('dialog.biz .rw', 'AB-159', 700);
check('typed HTML in a bill stays text', await app(() => !window.__hacked && !document.querySelector('dialog img[onerror], dialog script') && /<img src=x/.test(document.querySelector('.bill-receipt-card').innerText)));
await click('dialog.sheet .sh-close', '✕');
await click('dialog.biz .rw', 'AB-158', 700);
check('a bill with missing parts still opens', /AB-160/.test(await sheet()) && /Quotation/.test(await sheet()) && !!(await app(() => document.querySelector('.bill-receipt-card'))), (await sheet()).slice(0, 400));
await click('dialog.sheet .sh-close', '✕');
await click('dialog.biz .rw', 'AB-157', 700);
check('a bill without work details says so', /did not fill work details/.test(await sheet()));
await click('dialog.sheet .sh-close', '✕');
// load more and fast typing
await click('dialog.biz .wide-btn', 'Load more', 500);
const n60 = await app(() => ({ n: document.querySelectorAll('dialog.biz .rw').length, more: document.querySelector('dialog.biz .card > .wide-btn').hidden }));
check('Load more adds the rest once', n60.n === 60 && n60.more, n60);
mode = { slow: (fn, a) => (fn === 'drillrig_admin_bills' && a.p_search === 'cust' ? 900 : 0) };
const type = (v) => app((v) => { const i = document.querySelector('dialog.biz input[type=search]'); i.value = v; i.dispatchEvent(new Event('input')); }, v);
await type('cust'); await wait(400); await type('ab-140'); await wait(1300);
check('fast typing: a slow old answer never covers the new one', await app(() => document.querySelectorAll('dialog.biz .rw').length) === 1 && /AB-140/.test(await biz()), (await biz()).slice(0, 300));
mode = {};
// customers, profile, manage
await click('.biz-tabs button', 'Customers', 600);
await click('dialog.biz .rw', 'New one'); check('customer without bills only says so', /No bills for this customer/.test(await app(() => document.body.innerText)));
await click('dialog.biz .rw', 'Customer 0', 600);
check('customer → that customer\'s bills', calls.at(-1).a.p_search === '9876500000' && await app(() => document.querySelectorAll('dialog.biz .rw').length) === 1);
await click('.biz-tabs button', 'Profile', 600); await shot('8-profile');
check('profile: details, rate card opens, a strange logo is not used', /a@ybl/.test(await biz()) && !(await app(() => document.querySelector('dialog.biz .logo-row img'))) && await click('dialog.biz .rw', 'Normal') && /₹90\/ft/.test(await sheet()));
await click('dialog.sheet .sh-close', '✕');
await click('.biz-tabs button', 'Manage', 500); await shot('9-manage');
calls.length = 0;
await app(() => { const b = [...document.querySelectorAll('dialog.biz .btn')].find((x) => x.textContent === '+30 days'); b.click(); b.click(); }); await wait(700);
check('two quick taps on +30 add 30 once', calls.filter((c) => c.fn === 'drillrig_admin_extend').length === 1);
calls.length = 0;
await app(() => { const b = [...document.querySelectorAll('dialog.biz .btn')].find((x) => x.textContent === '+12 months'); b.click(); b.click(); }); await wait(700);
check('two quick taps on +12 months add once, and Manage stays open', calls.filter((c) => c.fn === 'drillrig_admin_set_rig_dates').length === 1 && await app(() => document.querySelector('.biz-tabs .on').textContent) === 'Manage');
await click('dialog.biz .btn', 'Pause cloud sync', 400);
check('a refusal from the server is shown, above the popup', await app(() => { const t = document.querySelectorAll('.toast'); return t.length === 1 && /server said no/.test(t[0].textContent) && t[0].matches(':popover-open') && t[0].getBoundingClientRect().bottom < innerHeight; }));
await click('dialog.biz .rw', 'AB-160', 600); check('recent activity → the bill', /Work details/.test(await sheet()));
await p.goBack(); await wait(250);
check('delete stays locked until the name is typed', await app(() => { const b = [...document.querySelectorAll('.danger .btn')][0]; const i = document.querySelector('.danger input'); const locked = b.disabled; i.value = 'anand borewell'; i.dispatchEvent(new Event('input')); const still = b.disabled; i.value = 'Anand borewell'; i.dispatchEvent(new Event('input')); return locked && still && !b.disabled; }));
await p.goBack(); await wait(300);
check('phone Back again: the business closes, the list stays', !(await biz()) && /2 of 2 businesses/.test(await app(() => document.querySelector('.pg').innerText)) && await app(() => location.hash) === '#tab=businesses');
// Back after closing with X goes to the page before, not to an empty step
await click('.tabs [data-tab=users]', '', 500); await click('.tabs [data-tab=businesses]', '', 600);
await openCo(); await click('dialog.biz .sh-close', '✕', 500);
await p.goBack(); await wait(400);
check('close with X, then Back: the page before', await app(() => location.hash) === '#tab=users' && !(await biz()));
// two businesses quickly: the last one wins
await at('businesses');
mode = { slow: (fn, a) => (fn === 'drillrig_admin_company' && a.p_company === CO ? 900 : 0) };
await openCo('Anand'); await app(() => [...document.querySelectorAll('.rw')].find((r) => /Second/.test(r.textContent)).click()); await wait(1400);
check('two businesses tapped quickly: the last one shows', /^\S?\s*Second/.test(await biz()), (await biz()).slice(0, 80));
mode = {};
// rig from Rigs & vehicles
await at('fleet'); await click('.rw', 'Rig 1'); await click('dialog.sheet .btn', 'Bills, feet and work log', 900);
check('Rigs & vehicles → that rig of the business', /People on this rig/.test(await sheet()) && !!(await biz()));
await click('dialog.sheet .sh-close', '✕'); await click('dialog.biz .sh-close', '✕');
// the numbers on Home open their list
// a server without 0043
mode = { no43: true };
await at('businesses'); await openCo();
check('no 0043 on the server: the money still shows and it says what to run', /₹17\.73 L/.test(await biz()) && /0043_admin_business_details/.test(await biz()));
await click('.biz-tabs button', 'Bills', 600); await click('dialog.biz .rw', 'AB-160', 500);
check('no 0043: the bill says it too', /0043_admin_business_details/.test(await sheet()));
mode = {};
// every size
for (const w of [360, 411, 430]) {
    await phone(w, 800); await at('businesses'); await openCo(); const bad = [];
    for (const t of ['Overview', 'Rigs', 'Bills', 'Work log', 'Customers', 'Profile', 'Manage']) { await click('.biz-tabs button', t, 350); bad.push(...(await over()).map((x) => `${t}: ${x}`)); }
    await click('.biz-tabs button', 'Rigs'); await click('.rig-big', 'Rig 1'); bad.push(...(await over()).map((x) => `rig: ${x}`)); await click('dialog.sheet .sh-close', '✕');
    await click('.biz-tabs button', 'Bills', 500); await click('dialog.biz .rw', 'AB-160', 500); bad.push(...(await over()).map((x) => `bill: ${x}`));
    check(`${w}: nothing wider than the screen`, !bad.length, bad);
    if (w === 360) await shot('10-bill-360');
}
await p.setViewport({ width: 1366, height: 800 }); await at('businesses'); await openCo(); await shot('11-desk');
await click('.biz-tabs button', 'Bills', 500); await click('dialog.biz .rw', 'AB-160', 700); await shot('12-desk-bill');
check('computer: the bill opens beside the business', !!(await sheet()) && !!(await biz()) && !(await over()).length);
// 312 businesses (31 Dec 2026: all of them at once made the page stick): 40 first, the rest come while scrolling
const many = Array.from({ length: 312 }, (_, i) => ({ id: `${String(i).padStart(8, '0')}-1111-4111-8111-111111111111`, name: `Business ${i}`, owner_email: `o${i}@example.com`, rigs: ['free'], members: 1, bills: 312 - i, billed: 9000, customers: 1, bytes: 1e5, created_at: iso(-i), last_change: iso(-i / 5), suspended_at: null }));
const two = RPC.drillrig_admin_companies;
RPC.drillrig_admin_companies = (a) => ({ total: 312, rows: many.slice(a.p_offset || 0, (a.p_offset || 0) + 200) });
for (const [name, size, box] of [['phone', { width: 390, height: 844, isMobile: true, hasTouch: true }, '.pg'], ['computer', { width: 1366, height: 800 }, 'html']]) {
    await p.setViewport(size); await at('businesses');
    const drawn = () => app(() => document.querySelectorAll('.pg .rows > .rw').length); const first = await drawn();
    const down = async (y) => { await app((b, y) => { document.querySelector(b).scrollTop = y; }, box, y); await wait(250); };
    await down(1500); const next = await drawn();
    check(`${name}: 312 businesses, only the first part is drawn, more on the way down`, first <= 80 && next > first && next < 200, { first, next });
    for (let k = 0; k < 12; k++) await down(1e6);
    const end = await app(() => { const r = [...document.querySelectorAll('.pg .rows > .rw')]; return { n: r.length, different: new Set(r.map((x) => x.querySelector('strong').textContent)).size, last: r.at(-1).querySelector('strong').textContent, left: !!document.querySelector('.rows-end') }; });
    check(`${name}: at the bottom all 312 are there, each once`, end.n === 312 && end.different === 312 && end.last === 'Business 311' && !end.left, end);
    await click('.fchip', 'New 30', 300); check(`${name}: a filter shows its own rows`, (await drawn()) === 30, await drawn());
    await click('.fchip', 'All', 300); check(`${name}: back to All: a part again, not all 312`, (await drawn()) <= 160, await drawn());
}
RPC.drillrig_admin_companies = two;
check('no page errors', !errors.length && !(await app(() => window.__hacked)), errors);

await browser.close();
const passed = results.filter((r) => r.ok).length;
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.ok ? '' : `  -> ${r.detail}`}`);
console.log(`${passed}/${results.length} passed  (screenshots: ${OUT})`);
process.exit(passed === results.length ? 0 : 1);
