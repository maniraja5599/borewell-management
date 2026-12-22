// Super admin in a real browser with the server MOCKED (no cloud traffic): coupon form options and
// alignment at phone and desktop width, one-business picker, % off + free days, and short ₹ (L / Cr).
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/admin.e2e.mjs                               (in another)
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const BASE = process.env.E2E_BASE || 'http://localhost:4173';
const OUT = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'drillrig-admin-'));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = '') => results.push({ ok: !!ok, name, detail: typeof detail === 'string' ? detail : JSON.stringify(detail) });

const now = Date.now();
const iso = (d) => new Date(now + d * 864e5).toISOString();
const COMPANY = { id: '11111111-1111-4111-8111-111111111111', name: 'Anand borewell', owner_email: 'anand@example.com', rigs: ['free'], members: 1, bills: 31, customers: 9, bytes: 1000, created_at: iso(-20), last_change: iso(-1) };
const saved = [];
const decided = [];
const addedCalls = [];
const MOCK = {
    drillrig_admin_whoami: { admin: true },
    drillrig_admin_users: [
        { user_id: 'u1', name: 'Vel Kumar', email: 'vel@example.com', phone: '9876500001', created_at: iso(-2), last_sign_in: iso(-1), devices: [], businesses: [{ name: 'Vel Borewells', role: 'owner', bills: 0 }] },
        { user_id: 'u2', name: 'Anand', email: 'anand@example.com', phone: '9876500002', created_at: iso(-30), last_sign_in: iso(-1), devices: [], businesses: [{ name: 'Anand Drilling', role: 'owner', bills: 12 }] },
        { user_id: 'u3', name: 'Staff', email: 'staff@example.com', phone: '', created_at: iso(-3), last_sign_in: iso(-1), devices: [], businesses: [{ name: 'Anand Drilling', role: 'manager', bills: 12 }] }
    ],
    drillrig_admin_overview: { businesses: 1, users: 1, rigs: {}, database_bytes: 1e6 },
    drillrig_admin_analytics: { error: 'x' },
    drillrig_admin_companies: { total: 1, rows: [COMPANY] },
    drillrig_admin_validity: [],
    drillrig_admin_agents: [
        { company_id: COMPANY.id, company_name: COMPANY.name, id: 'a1', name: 'Murugan Broker', phone: '9876543210', place: 'Salem', rule: { type: 'perft', drill: 5 }, given: 2000, bores: 3, billed: 1573330, commission: 6000, due: 40000, last_bill: '2026-12-05', created_at: '2026-11-20' },
        { company_id: COMPANY.id, company_name: COMPANY.name, id: 'a2', name: 'Selvam', phone: '', place: '', rule: { type: 'none' }, given: 0, bores: 0, billed: 0, commission: 0, due: 0, last_bill: null, created_at: '2026-12-01' }
    ],
    drillrig_admin_testers: { waiting_to_see: 25, rows: [
        { user_id: 't1', name: 'Raju Kumar', login: 'raju@gmail.com', mail: 'raju.play@gmail.com', phone: '9876500009', business: 'Raju Borewells', state: 'yes', shown_at: iso(-1), answered_at: iso(-0.5) },
        { user_id: 't2', name: 'Kannan', login: 'kannan@gmail.com', mail: 'kannan@gmail.com', phone: '9876500010', business: 'Kannan Rigs', state: 'installed', shown_at: iso(-9), answered_at: iso(-9), added_at: iso(-8), play_first: iso(-8), play_last: iso(-0.1) },
        { user_id: 't3', name: 'Velu', login: 'velu@gmail.com', mail: null, phone: '', business: 'Velu Drilling', state: 'no', shown_at: iso(-2), answered_at: iso(-2) }] },
    drillrig_admin_fleet: [
        { rig_id: 'r1', rig_name: 'Rig 1', company_id: COMPANY.id, company_name: COMPANY.name, trial_ends_at: iso(20), paid_until: null, created_at: iso(-20), vehicle_count: 2,
          vehicles: [{ id: 'v1', type: 'rig', number: 'TN45AB1234', km: { now: 62300, on: '2026-12-01' }, hrs: { now: 7140 }, papers: [{ key: 'fc', till: iso(5).slice(0, 10) }, { key: 'insurance', till: '2027-12-26' }],
                      service: { on: true, items: [{ key: 'oil', label: 'Engine oil', meter: 'km', every: 10000, lastAt: 60000 }] } },
                     { id: 'v2', type: 'compressor', name: 'Elgi', hrs: { now: 3100 } }] },
        { rig_id: 'r2', rig_name: 'Rig 2', company_id: COMPANY.id, company_name: COMPANY.name, trial_ends_at: iso(-3), paid_until: null, created_at: iso(-5), vehicle_count: 0, vehicles: [] }
    ],
    drillrig_admin_payments: [
        { id: 7, company_id: COMPANY.id, company_name: COMPANY.name, rigs: [{ id: 'r1', name: 'Rig 1', paid_until: null }, { id: 'r2', name: 'Rig 2', paid_until: null }],
          months: 6, amount: 2694, utr: '434512345678', status: 'pending', by_email: 'anand@example.com', created_at: iso(-0.1) }
    ],
    drillrig_admin_coupons: [
        { id: 'c1', code: 'FREE30', kind: 'days', value: 30, per_business: 1, min_rigs: 1, active: true, ends_at: iso(30), uses: 0 },
        { id: 'c2', code: 'ANAND10', kind: 'percent', value: 10, bonus_days: 15, for_company: COMPANY.id, for_company_name: COMPANY.name, per_business: 1, min_rigs: 1, active: true, ends_at: iso(30), uses: 0 }
    ],
    drillrig_admin_company: { company: { ...COMPANY }, members: [], rigs: [], invites: [], activity: [], counts: {}, bytes: 0, last_change: null },
    drillrig_admin_report: { quotes: 0, all: { bills: 31, feet: 11279, billed: 1573330, received: 0, due: 1573330, unpaid_bills: 31 },
        this_month: { bills: 31, feet: 11279, billed: 1573330, received: 0 }, last_month: { bills: 0, feet: 0, billed: 0, received: 0 },
        months: [{ month: '2026-12', bills: 31, feet: 11279, billed: 13814900, received: 85400 }], top_dues: [], rigs: [] }
};

const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
const p = await browser.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await p.setRequestInterception(true);
p.on('request', (r) => {
    const u = r.url();
    if (!/supabase\.co/.test(u)) return /accounts\.google\.com/.test(u) ? r.abort() : r.continue();
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
    if (r.method() === 'OPTIONS') return r.respond({ status: 204, headers: cors });
    const m = u.match(/\/rpc\/([a-z_]+)/);
    if (m) {
        if (m[1] === 'drillrig_admin_save_coupon') { const body = JSON.parse(r.postData() || '{}'); saved.push(body.p); return r.respond({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ ...body.p, code: String(body.p.code).toUpperCase() }) }); }
        if (m[1] === 'drillrig_admin_confirm_payment') { decided.push(JSON.parse(r.postData() || '{}')); return r.respond({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ ok: true, rigs: 2 }) }); }
        if (m[1] === 'drillrig_admin_testers_added') { addedCalls.push(JSON.parse(r.postData() || '{}')); return r.respond({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ ok: true, added: 1, told: 1 }) }); }
        if (m[1] in MOCK) return r.respond({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify(MOCK[m[1]]) });
        return r.respond({ status: 200, headers: cors, contentType: 'application/json', body: '[]' });
    }
    if (/\/auth\/v1\/user/.test(u)) return r.respond({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ id: 'u1', email: 'admin@example.com', aud: 'authenticated' }) });
    return r.respond({ status: 200, headers: cors, contentType: 'application/json', body: '{}' });
});
await p.evaluateOnNewDocument(() => {
    if (location.protocol === 'about:') return;
    const exp = Math.floor(Date.now() / 1000) + 3600;
    localStorage.setItem('drillrig_auth', JSON.stringify({ access_token: 'x.eyJzdWIiOiJ1MSJ9.y', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: exp,
        user: { id: 'u1', email: 'admin@example.com', aud: 'authenticated', app_metadata: {}, user_metadata: { full_name: 'Admin' } } }));
});

const app = (fn, ...a) => p.evaluate(fn, ...a);
const shot = (n) => p.screenshot({ path: path.join(OUT, `${n}.png`), fullPage: true });
const clickText = (sel, text) => app((sel, text) => { const b = [...document.querySelectorAll(sel)].find((x) => x.textContent.trim() === text); if (!b) return false; b.click(); return true; }, sel, text);

// Every visible field in a row of the coupon grid: control tops line up, nothing spills outside the form.
const alignment = () => app(() => {
    const form = document.querySelector('.coupon-form'); if (!form) return { ok: false, why: 'no form' };
    const fr = form.getBoundingClientRect();
    const bad = [];
    for (const grid of form.querySelectorAll('.cf-grid')) {
        const flds = [...grid.children].filter((f) => f.offsetParent !== null);
        const rows = new Map();
        for (const f of flds) {
            const r = f.getBoundingClientRect();
            const key = Math.round(r.top);
            const ctl = f.children[1]?.getBoundingClientRect();
            if (!rows.has(key)) rows.set(key, []);
            rows.get(key).push({ label: f.children[0]?.textContent, ctlTop: Math.round(ctl?.top || 0), ctlH: Math.round(ctl?.height || 0) });
            if (r.left < fr.left - 1 || r.right > fr.right + 1) bad.push(`${f.children[0]?.textContent} spills out`);
        }
        for (const row of rows.values()) {
            const tops = new Set(row.map((x) => x.ctlTop)); const hs = new Set(row.map((x) => x.ctlH));
            if (tops.size > 1) bad.push(`tops differ: ${row.map((x) => `${x.label}@${x.ctlTop}`).join(', ')}`);
            if (hs.size > 1) bad.push(`heights differ: ${row.map((x) => `${x.label}=${x.ctlH}`).join(', ')}`);
        }
    }
    if (document.documentElement.scrollWidth > window.innerWidth + 1) bad.push(`page scrolls sideways (${document.documentElement.scrollWidth} > ${window.innerWidth})`);
    return { ok: !bad.length, bad };
});

for (const [label, vp] of [['phone', { width: 390, height: 844, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }], ['desktop', { width: 1280, height: 900 }]]) {
    await p.setViewport(vp);
    await p.goto('about:blank');
    await p.goto(`${BASE}/admin.html#tab=coupons`, { waitUntil: 'networkidle0' });
    await wait(800);
    const list = await app(() => document.body.innerText);
    check(`${label} 1 coupon list shows one-business + bonus days`, /ANAND10/.test(list) && /10% off \+ 15 free days/.test(list) && /only Anand borewell/.test(list), list.slice(0, 300));
    await clickText('button', '+ New coupon'); await wait(300);
    for (const kind of ['Free days', '% off', '₹ off']) {
        await clickText('.coupon-form .seg button', kind); await wait(150);
        for (const who of ['Everyone', 'One business']) {
            await clickText('.coupon-form .seg button', who); await wait(150);
            const a = await alignment();
            check(`${label} 2 aligned: ${kind} / ${who}`, a.ok, a.bad);
            const bonusShown = await app(() => [...document.querySelectorAll('.coupon-form .fld')].some((f) => f.offsetParent !== null && /Extra free days/.test(f.textContent)));
            if (who === 'Everyone') check(`${label} 2b extra days field only for % / ₹: ${kind}`, bonusShown === (kind !== 'Free days'));
        }
    }
    await shot(`${label}-form-one-business`);
    // pick a business through the search
    await p.type(".bp input", "anand"); await wait(700);
    await app(() => document.querySelector('.bp-opt')?.click()); await wait(200);
    const chosen = await app(() => document.querySelector('.bp-chosen')?.textContent || '');
    check(`${label} 3 business picked`, /Anand borewell/.test(chosen), chosen);
    await clickText('.coupon-form .seg button', '% off');
    await app(() => { const s = (lbl, v) => { const i = document.querySelector(`.coupon-form input[aria-label="${lbl}"]`); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }; s('Coupon code', 'ANAND15'); s('Amount', '15'); s('Extra free days', '20'); });
    await wait(150);
    const sum = await app(() => document.querySelector('.cf-summary')?.textContent || '');
    check(`${label} 4 summary reads % off + days, one business`, /15% off \+ 20 free days/.test(sum) && /only Anand borewell/.test(sum) && /once per business/.test(sum), sum);
    const a2 = await alignment();
    check(`${label} 4b aligned after picking`, a2.ok, a2.bad);
    await shot(`${label}-form-filled`);
    saved.length = 0;
    await clickText('.coupon-form button', 'Create coupon'); await wait(500);
    const s0 = saved[0] || {};
    check(`${label} 5 save sends bonus_days + for_company, once per business`, s0.kind === 'percent' && s0.bonus_days === 20 && s0.for_company === COMPANY.id && String(s0.per_business) === '1' && s0.max_uses === null, s0);

    // Businesses → open → Report: short money
    await p.goto('about:blank');
    await p.goto(`${BASE}/admin.html#tab=businesses`, { waitUntil: 'networkidle0' }); await wait(700);
    await app(() => document.querySelector('.rw')?.click()); await wait(800);
    await clickText('button', 'Report'); await wait(700);
    const rep = await app(() => document.body.innerText);
    check(`${label} 6 report money in lakh / crore`, /₹15\.73 L/.test(rep) && /₹1\.38 Cr/.test(rep) && /₹85,400/.test(rep), rep.slice(0, 900));
    const sideways = await app(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    check(`${label} 6b report fits the screen`, !sideways);
    await shot(`${label}-report`);
}
// Every tab at phone width: nothing scrolls sideways after the compact spacing.
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true });
for (const tab of ['overview', 'businesses', 'notstarted', 'fleet', 'agents', 'users', 'testers', 'validity', 'payments', 'coupons', 'referrals', 'log']) {
    await p.goto('about:blank');
    await p.goto(`${BASE}/admin.html#tab=${tab}`, { waitUntil: 'networkidle0' }); await wait(600);
    const sw = await app(() => document.documentElement.scrollWidth - window.innerWidth);
    check(`phone tab ${tab} fits the width`, sw <= 1, `${sw}px too wide`);
    await shot(`phone-tab-${tab}`);
}
// Agents tab: each business's agents with billed amount, opens a detail sheet.
await p.goto('about:blank');
await p.goto(`${BASE}/admin.html#tab=agents`, { waitUntil: 'networkidle0' }); await wait(600);
const ag = await app(() => document.body.innerText);
check('agents tab lists agents with billed and business', /Murugan Broker/.test(ag) && /₹15\.73 L/.test(ag) && /Selvam/.test(ag), ag.slice(0, 600));
await app(() => document.querySelector('.rw')?.click()); await wait(500);
const sh = await app(() => document.querySelector('dialog.sheet[open]')?.innerText || '');
check('agent sheet shows mobile, rule and commission', /9876543210/.test(sh) && /₹5\/ft drilling/.test(sh) && /₹6,000/.test(sh), sh.slice(0, 600));
await app(() => document.querySelector('dialog.sheet[open]')?.close());
// Rigs & vehicles tab (0032): every rig with its business; tap one for full vehicle details.
await p.goto('about:blank');
await p.goto(`${BASE}/admin.html#tab=fleet`, { waitUntil: 'networkidle0' }); await wait(600);
const fl = await app(() => document.body.innerText);
check('fleet tab: rigs registered, vehicles by type, papers due', /Rigs registered\s*2/.test(fl) && /1 Rig vehicle · 1 Compressor/.test(fl) && /Papers due \(15 days\)\s*1/.test(fl) && /TN45AB1234, Elgi/.test(fl) && /Ended/.test(fl), fl.slice(0, 700));
await app(() => document.querySelector('.rw')?.click()); await wait(500);
const fs2 = await app(() => ({ t: document.querySelector('dialog.sheet[open]')?.innerText || '', ic: document.querySelectorAll('dialog.sheet[open] .fl-ic svg').length }));
check('rig sheet: each vehicle with 3D icon, km, hours, papers, service', fs2.ic === 2 && /62,300 km/.test(fs2.t) && /3,100 hrs/.test(fs2.t) && /FC \(fitness\)/.test(fs2.t) && /Engine oil: every 10,000 km/.test(fs2.t) && /private to the owner/.test(fs2.t), fs2);
await shot('phone-tab-fleet-sheet');
// Not started tab: owners with no bill, WhatsApp with the ready message.
await p.goto('about:blank');
await p.goto(`${BASE}/admin.html#tab=notstarted`, { waitUntil: 'networkidle0' }); await wait(600);
const ns = await app(() => ({ t: document.body.innerText, wa: [...document.querySelectorAll('a.wa-btn')].map((a) => a.href) }));
check('not started tab: 2 owners, 1 without a bill, WhatsApp ready', /Owners signed up\s*2/.test(ns.t) && /No bill yet\s*1/.test(ns.t) && /Vel Borewells/.test(ns.t) && !/Anand Drilling/.test(ns.t.split('No bill yet ·')[1] || '')
    && ns.wa.length === 1 && ns.wa[0].startsWith('https://wa.me/919876500001?text=Hi%20Vel'), { t: ns.t.slice(0, 500), wa: ns.wa });
await shot('phone-tab-notstarted-list');
// Play testers tab (0039): mails to add, copy, "Added" sends only the new ones; WhatsApp steps for who is added.
await p.goto('about:blank');
await p.goto(`${BASE}/admin.html#tab=testers`, { waitUntil: 'networkidle0' }); await wait(600);
const tt = await app(() => ({ t: document.body.innerText, badge: document.querySelector('.tabs button[data-tab=testers] .tab-badge')?.textContent }));
check('testers tab: counts, the mail to add, badge', /Asked\s*3/.test(tt.t) && /Interested\s*2/.test(tt.t) && /raju\.play@gmail\.com/.test(tt.t) && /1\. Copy 1 mail/.test(tt.t) && tt.badge === '1', tt);
const keen = await app(() => ({ t: document.getElementById('keenCard')?.innerText || '', links: [...document.querySelectorAll('#keenCard a')].map((a) => a.href) }));
check('interested people: own list, mobile numbers, Call and WhatsApp; not the ones who said no', /Interested people \(2\)/.test(keen.t) && /9876500009/.test(keen.t) && /9876500010/.test(keen.t) && !/Velu/.test(keen.t)
    && keen.links.includes('tel:9876500009') && keen.links.some((u) => u.startsWith('https://wa.me/919876500009') && /thank%20you/.test(u)) && keen.links.some((u) => u.startsWith('https://wa.me/919876500010') && /Become%20a%20tester/.test(u)), keen);
await shot('phone-tab-testers-list');
await app(() => [...document.querySelectorAll('.rw')].find((r) => /Kannan/.test(r.textContent)).click()); await wait(400);
const ts = await app(() => ({ t: document.querySelector('dialog.sheet[open]')?.innerText || '', wa: document.querySelector('dialog.sheet[open] a.wa-btn')?.href || '' }));
check('tester sheet: installed, WhatsApp with the join link', /Installed/.test(ts.t) && ts.wa.startsWith('https://wa.me/919876500010?text=') && decodeURIComponent(ts.wa).includes('play.google.com/apps/testing/in.drillrig.app'), ts);
await app(() => document.querySelector('dialog.sheet[open]')?.close());
await app(() => [...document.querySelectorAll('button')].find((b) => /^2\. Added/.test(b.textContent))?.click()); await wait(500);
check('testers: Added sends only the new person', JSON.stringify(addedCalls) === '[{"p_users":["t1"]}]', addedCalls);
// Payments tab (0033): owner's UTR waiting; Confirm sends ok = true for that payment.
await p.goto('about:blank');
await p.goto(`${BASE}/admin.html#tab=payments`, { waitUntil: 'networkidle0' }); await wait(600);
const pt = await app(() => ({ t: document.body.innerText, badge: document.querySelector('.tabs button[data-tab=payments] .tab-badge')?.textContent }));
check('payments tab: UTR, amount, rigs, badge', /434512345678/.test(pt.t) && /₹2,694/.test(pt.t) && /Rig 1, Rig 2/.test(pt.t) && pt.badge === '1', pt);
await app(() => [...document.querySelectorAll('button')].find((b) => /^Confirm ·/.test(b.textContent))?.click()); await wait(500);
check('payments: Confirm sends ok for payment 7', decided.length === 1 && decided[0].p_id === 7 && decided[0].p_ok === true, decided);
await shot('phone-tab-payments');
const vp = await app(() => document.querySelector('meta[name=viewport]').content + ' ' + getComputedStyle(document.body).overflowX);
check('admin page cannot zoom or slide sideways', /user-scalable=no/.test(vp) && / clip$/.test(vp), vp);
await shot('phone-tab-agents');
check('no page errors', !errors.length, errors);

await browser.close();
const passed = results.filter((r) => r.ok).length;
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.ok ? '' : `  -> ${r.detail}`}`);
console.log(`${passed}/${results.length} passed  (screenshots: ${OUT})`);
process.exit(passed === results.length ? 0 : 1);
