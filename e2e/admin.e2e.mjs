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
const liveCalls = [];
const DAYS14 = [...Array(14)].map((_, i) => new Date(now + 5.5 * 36e5 - (13 - i) * 864e5).toISOString().slice(0, 10));
const person = (id, business, name, o) => ({ user_id: id, business, name, email: `${id}@example.com`, phone: '98765000' + id.slice(1).padStart(2, '0'), company_id: COMPANY.id, role: 'owner', created_at: iso(-60), last_at: iso(-0.01), today: false, days7: 0, days30: 0, min1: 0, min7: 0, min30: 0, opens1: 0, bills1: 0, bills7: 0, bills30: 0, bills: 0, opened_as: 'play', os: 'android', version: '2.109.0', ...o });
const MOCK = {
    drillrig_admin_usage: { today: DAYS14[13], since: DAYS14[10], daily: DAYS14.map((d, i) => ({ d, came: [8, 6, 8, 5, 6, 7, 5, 6, 4, 9, 72, 26, 16, 3][i], new: [3, 1, 2, 1, 0, 2, 0, 0, 1, 0, 66, 17, 5, 1][i] })), people: [
        person('p1', 'Raju Borewells', 'Raju Kumar', { today: true, min1: 48, opens1: 4, min7: 310, days7: 7, days30: 20, min30: 900, bills1: 2, bills7: 14, bills30: 30, bills: 44 }),
        person('p2', 'Vel Borewells', 'Vel Kumar', { today: true, created_at: iso(0), min1: 12, min7: 12, days7: 1, days30: 1, min30: 12 }),
        person('p3', 'Senthil Rigs', 'Senthil', { today: true, days7: 3, days30: 9, bills1: 1, bills7: 9, bills30: 12, bills: 12, min7: 155, min30: 155 }),
        person('p4', 'Prabhu Borewells', 'Prabhu', { last_at: iso(-9), days30: 2, bills: 12, bills30: 2 }),
        person('p5', 'Logu Drilling', 'Logu', { last_at: iso(-21), days30: 1 }),
        person('p6', 'Old Rigs', 'Mani', { last_at: iso(-45), phone: null })] },
    drillrig_admin_steps: [['new@example.com', null, 1, 1, 0], ['Vel', '9876500001', 3, 2, 0], ['Senthil', '9876500003', 3, 5, 0], ['Kumar', '9876500004', 4, 6, 0], ['Anand', '9876500002', 5, 9, 1], ['Raju', '9876500005', 6, 60, 12]].map(([n, phone, step, ago, bills], i) => ({
        user_id: `st${i}`, name: step === 1 ? null : `${n} K`, email: step === 1 ? n : `${n.toLowerCase()}@example.com`, phone, company_id: step === 1 ? null : `cs${i}`, business: step === 1 ? null : `${n} Borewells`, step, bills, created_at: new Date(Date.now() - ago * 864e5).toISOString(), last_at: new Date(Date.now() - (ago - 1) * 864e5).toISOString() })),
    drillrig_admin_day_message: { on: true, phones: 2 }, drillrig_admin_day_test: { phones: 2 },
    drillrig_admin_usage_person: DAYS14.map((d, i) => ({ d, came: true, minutes: [0, 5, 10, 25, 60, 30, 12, 8, 44, 31, 9, 20, 15, 48][i], opens: 2, bills: 1 })),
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
    drillrig_admin_errors: [
        { sig: 'a'.repeat(32), message: 'start Money Cannot read properties of undefined (reading payments)', place: 'main-p9ux88Y2.js:1:23456', page: 'history', version: '2.111.0', os: ['android', 'ios'], people: 3, times: 12, first_at: iso(-2), last_at: iso(0),
            who: [{ name: 'Raju Borewells', company_id: COMPANY.id, times: 9, last_at: iso(0), os: 'android', version: '2.111.0' }, { name: 'Vel Borewells', company_id: null, times: 3, last_at: iso(-1), os: 'ios', version: '2.111.0' }] },
        { sig: 'b'.repeat(32), message: 'save QuotaExceededError', place: '', page: '', version: '2.110.0', os: ['android'], people: 1, times: 1, first_at: iso(-20), last_at: iso(-20), who: [] }],
    drillrig_admin_error_fixed: 1,
    drillrig_admin_notices: { today: iso(0).slice(0, 10), people: { me: { all: 1, phones: 1 }, all: { all: 98, phones: 12 }, owners: { all: 80, phones: 9 }, quiet: { all: 31, phones: 2 } }, rows: [
        { id: 2, pic: 'star', title: 'New: dealers', body: 'What you owe each shop', from: iso(0).slice(0, 10), till: iso(2).slice(0, 10), who: 'owners', phone: true, told: 9, stopped: false, created_at: iso(0) },
        { id: 1, pic: 'gift', title: 'Old wish', body: '', from: iso(-9).slice(0, 10), till: iso(-7).slice(0, 10), who: 'all', phone: false, told: 0, stopped: false, created_at: iso(-9) }] },
    drillrig_admin_testers: { waiting_to_see: 25, live_at: null, told_at: null, store_people: 98, store_phones: 3, rows: [
        { user_id: 't1', name: 'Raju Kumar', login: 'raju@gmail.com', mail: 'raju.play@gmail.com', phone: '9876500009', business: 'Raju Borewells', state: 'yes', shown_at: iso(-1), answered_at: iso(-0.5) },
        { user_id: 't2', name: 'Kannan', login: 'kannan@gmail.com', mail: 'kannan@gmail.com', phone: '9876500010', business: 'Kannan Rigs', state: 'installed', shown_at: iso(-9), answered_at: iso(-9), added_at: iso(-8), play_first: iso(-8), play_last: iso(-0.1) },
        { user_id: 't3', name: 'Velu', login: 'velu@gmail.com', mail: null, phone: '9876500011', business: 'Velu Drilling', state: 'no', shown_at: iso(-2), answered_at: iso(-2) }] },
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
const noticeCalls = [];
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
        if (m[1] === 'drillrig_admin_notice_send' || m[1] === 'drillrig_admin_notice_stop') { noticeCalls.push([m[1].slice(-4), JSON.parse(r.postData() || '{}')]); return r.respond({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ ok: true, id: 3, told: 2 }) }); }
        if (m[1] === 'drillrig_admin_play_live') { liveCalls.push(JSON.parse(r.postData() || '{}')); MOCK.drillrig_admin_testers.live_at = iso(0); return r.respond({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ ok: true, told: 3 }) }); }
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
    const rep = await app(() => document.querySelector('dialog.biz[open]')?.innerText || '');
    check(`${label} 6 report money in lakh, the month bars too`, /₹15\.73 L/.test(rep) && /This month/.test(rep) && /1\.4Cr/.test(rep), rep.slice(0, 900));
    const sideways = await app(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    check(`${label} 6b report fits the screen`, !sideways);
    await shot(`${label}-report`);
}
// Every tab at phone width: nothing scrolls sideways after the compact spacing.
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true });
for (const tab of ['overview', 'menu', 'usage', 'businesses', 'steps', 'fleet', 'agents', 'users', 'testers', 'validity', 'payments', 'coupons', 'referrals', 'log']) {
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
await app(() => document.querySelector('dialog.sheet[open]')?.close()); await wait(250);
// Rigs & vehicles tab (0032): every rig with its business; tap one for full vehicle details.
await p.goto('about:blank');
await p.goto(`${BASE}/admin.html#tab=fleet`, { waitUntil: 'networkidle0' }); await wait(600);
const fl = await app(() => document.body.innerText);
check('fleet tab: rigs registered, vehicles by type, papers due', /Rigs registered\s*2/.test(fl) && /1 Rig vehicle · 1 Compressor/.test(fl) && /Papers due \(15 days\)\s*1/.test(fl) && /TN45AB1234, Elgi/.test(fl) && /Ended/.test(fl), fl.slice(0, 700));
await app(() => document.querySelector('.rw')?.click()); await wait(500);
const fs2 = await app(() => ({ t: document.querySelector('dialog.sheet[open]')?.innerText || '', ic: document.querySelectorAll('dialog.sheet[open] .fl-ic svg').length }));
check('rig sheet: each vehicle with 3D icon, km, hours, papers, service', fs2.ic === 2 && /62,300 km/.test(fs2.t) && /3,100 hrs/.test(fs2.t) && /FC \(fitness\)/.test(fs2.t) && /Engine oil: every 10,000 km/.test(fs2.t) && /private to the owner/.test(fs2.t), fs2);
await shot('phone-tab-fleet-sheet');
// Where people stop (0042): steps with how many got there, who stopped, a WhatsApp message for that step.
await p.goto('about:blank');
await p.goto(`${BASE}/admin.html#tab=steps`, { waitUntil: 'networkidle0' }); await wait(600);
const stp = () => app(() => ({ st: [...document.querySelectorAll('.st')].map((x) => x.innerText.replace(/\s+/g, ' ')), worst: document.querySelector('.st.worst b')?.textContent, top: document.querySelector('.st-top')?.innerText || '', rows: [...document.querySelectorAll('#stopList .rw')].map((x) => x.innerText.replace(/\s+/g, ' ')), wa: [...document.querySelectorAll('#stopList a.wa-btn')].map((a) => decodeURIComponent(a.href)) }));
const s1 = await stp();
check('steps: six steps, the worst one is opened', s1.st.length === 6 && /Signed in 5/.test(s1.st[0]) && /1 stopped after this/.test(s1.st[0]) && s1.worst === '3. Saved company details' && /2 of 5/.test(s1.top) && s1.rows.length === 2 && /Hi Vel, .*Where did you get stuck/.test(s1.wa[0] || ''), s1);
await shot('phone-tab-steps');
await clickText('.fchip', 'Everyone'); await wait(150);
await app(() => document.querySelectorAll('.st')[5].click()); await wait(150);
const s2 = await stp();
check('steps: Everyone counts the older ones; tapping a step shows those people', /Signed in 6/.test(s2.st[0]) && s2.rows.length === 1 && /Raju Borewells/.test(s2.rows[0]), s2);
await app(() => document.querySelectorAll('.st')[0].click()); await wait(150);
await app(() => document.querySelector('#stopList .rw').click()); await wait(400);
const s3 = await app(() => { const d = document.querySelector('dialog.sheet[open]'); return { t: d?.innerText || '', on: d?.querySelectorAll('.st-list .on').length, mail: d?.querySelector('a[href^=mailto]')?.href || '' }; });
check('steps: a person without a mobile gets a mail button', s3.on === 1 && /new@example/.test(s3.mail), s3);
await shot('phone-steps-person');
await app(() => document.querySelector('dialog.sheet[open]').close()); await wait(250);
// Play testers tab (0039): mails to add, copy, "Added" sends only the new ones; WhatsApp steps for who is added.
await p.goto('about:blank');
await p.goto(`${BASE}/admin.html#tab=testers`, { waitUntil: 'networkidle0' }); await wait(600);
const tt = await app(() => ({ t: document.body.innerText, badge: document.querySelector('.tabs button[data-tab=testers] .tab-badge')?.textContent }));
check('testers tab: counts, the mail to add, badge', /3 asked · 2 interested · 1 installed · 25 more/.test(tt.t) && /raju\.play@gmail\.com/.test(tt.t) && /1\. Copy 1 mail/.test(tt.t) && tt.badge === '1', tt);
const listNow = () => app(() => ({ t: document.getElementById('testerList')?.innerText || '', links: [...document.querySelectorAll('#testerList a')].map((a) => a.href) }));
const keen = await listNow();
check('interested people: mobile numbers, Call and WhatsApp; not the ones who said no', /Interested 2/.test(tt.t) && /9876500009/.test(keen.t) && /9876500010/.test(keen.t) && !/Velu/.test(keen.t)
    && keen.links.includes('tel:9876500009') && keen.links.some((u) => u.startsWith('https://wa.me/919876500009') && /thank%20you/.test(u)) && keen.links.some((u) => u.startsWith('https://wa.me/919876500010') && /Become%20a%20tester/.test(u)), keen);
await clickText('.seg button', 'Not interested 1'); await wait(150);
const nope = await listNow();
check('not interested: own list with the mobile number, Call and an empty WhatsApp chat', /Velu/.test(nope.t) && /9876500011/.test(nope.t) && !/Raju|Kannan/.test(nope.t) && nope.links.join() === 'tel:9876500011,https://wa.me/919876500011', nope);
await clickText('.seg button', 'Interested 2'); await wait(150);
await shot('phone-tab-testers-list');
await app(() => [...document.querySelectorAll('.rw')].find((r) => /Kannan/.test(r.textContent)).click()); await wait(400);
const ts = await app(() => ({ t: document.querySelector('dialog.sheet[open]')?.innerText || '', wa: document.querySelector('dialog.sheet[open] a.wa-btn')?.href || '' }));
check('tester sheet: installed, WhatsApp with the join link', /Installed/.test(ts.t) && ts.wa.startsWith('https://wa.me/919876500010?text=') && decodeURIComponent(ts.wa).includes('play.google.com/apps/testing/in.drillrig.app'), ts);
await app(() => document.querySelector('dialog.sheet[open]')?.close()); await wait(250);
await app(() => [...document.querySelectorAll('button')].find((b) => /^2\. Added/.test(b.textContent))?.click()); await wait(500);
check('testers: Added sends only the new person', JSON.stringify(addedCalls) === '[{"p_users":["t1"]}]', addedCalls);
// It is on Play Store (0041): says who gets it, needs two taps.
const lc = () => app(() => document.getElementById('launchCard')?.innerText || '');
check('launch card: how many people and phones, and not before', /98 people/.test(await lc()) && /3 of them get a phone message/.test(await lc()) && /Not before/.test(await lc()), await lc());
await app(() => document.querySelector('#launchCard button').click()); await wait(150);
check('launch: the first tap only asks', !liveCalls.length && /Sure\?/.test(await lc()));
await app(() => document.querySelector('#launchCard button').click()); await wait(600);
check('launch: the second tap tells everyone', JSON.stringify(liveCalls) === '[{"p_on":true}]' && /Everyone is being told/.test(await lc()) && /Stop telling people/.test(await lc()), await lc());
MOCK.drillrig_admin_testers.live_at = null;
// Payments tab (0033): owner's UTR waiting; Confirm sends ok = true for that payment.
await p.goto('about:blank');
await p.goto(`${BASE}/admin.html#tab=payments`, { waitUntil: 'networkidle0' }); await wait(600);
const pt = await app(() => ({ t: document.body.innerText, badge: document.querySelector('.tabs button[data-tab=payments] .tab-badge')?.textContent }));
check('payments tab: UTR, amount, rigs, badge', /434512345678/.test(pt.t) && /₹2,694/.test(pt.t) && /Rig 1, Rig 2/.test(pt.t) && pt.badge === '1', pt);
await app(() => [...document.querySelectorAll('button')].find((b) => /^Confirm ·/.test(b.textContent))?.click()); await wait(500);
check('payments: Confirm sends ok for payment 7', decided.length === 1 && decided[0].p_id === 7 && decided[0].p_ok === true, decided);
await shot('phone-tab-payments');
// Home, Menu, Usage (0040): bottom bar on a phone, side menu on a computer.
const at = async (tab) => { await p.goto('about:blank'); await p.goto(`${BASE}/admin.html#tab=${tab}`, { waitUntil: 'networkidle0' }); await wait(600); };
const text = () => app(() => document.getElementById('root').innerText);
await at('overview');
const hm = await text();
check('home: today, 14-day chart, what waits, newest users', /3\s*Came\s*1\s*New\s*2\s*Made bills\s*3\s*Bills/.test(hm) && /Payments to check/.test(hm) && /Play testers to add/.test(hm) && /Newest users/.test(hm), hm.slice(0, 700));
check('home: 14 bars with the total on top', await app(() => { const c = [...document.querySelectorAll('.sb-c')]; return c.length === 14 && c[10].textContent === '72' && c[10].querySelector('.nw').offsetHeight > c[10].lastChild.offsetHeight; }));
const dm = await app(() => { const s = document.querySelector('#dayMsg'); return { t: s?.innerText.replace(/\s+/g, ' ') || '', on: s?.querySelector('[role=switch]').getAttribute('aria-checked'), low: [...(s?.querySelectorAll('button') || [])].filter((b) => b.offsetHeight < 44).length }; });
check('home: 9 PM message with a switch and Send now', /9 PM message/.test(dm.t) && /2 of your phones/.test(dm.t) && dm.on === 'true' && !dm.low, dm);
await app(() => document.querySelector('#dayMsg').scrollIntoView({ block: 'center' })); await wait(200); await shot('phone-day-message');
await clickText('#dayMsg button', 'Send now'); await wait(300);
check('home: Send now says so', /Sent\. It shows on your phone/.test(await app(() => document.body.innerText)));
await app(() => { const d = document.querySelector('.all-nums'); d.open = true; }); await wait(400);
check('home: all the old numbers are still there', /Customers in cloud/i.test(await text()) && /Database/i.test(await text()));
const bar = await app(() => { const b = [...document.querySelectorAll('.tabs button')].filter((x) => x.offsetParent); const r = document.querySelector('.tabs').getBoundingClientRect(); return { n: b.map((x) => x.querySelector('.tab-t').textContent), bottom: Math.round(r.bottom), low: innerHeight, small: b.filter((x) => x.offsetHeight < 44).length, pay: document.querySelector('.tabs [data-tab=payments] .tab-badge')?.textContent }; });
check('phone: five in the bottom bar, red number on Payments', bar.n.join() === 'Home,Business,Users,Payments,Menu' && bar.bottom === bar.low && !bar.small && bar.pay === '1', bar);
await app(() => document.querySelector('.tabs [data-tab=menu]').click()); await wait(200);
const mn = await app(() => [...document.querySelectorAll('.mt')].map((x) => x.querySelector('b').textContent + (x.querySelector('.tab-badge')?.textContent || '')));
check('menu: eleven pages, number on Play testers and App errors', mn.length === 11 && mn.includes('Play testers1') && mn.includes('App errors1') && mn[0] === 'Usage', mn);
await app(() => document.querySelector('.mt[data-tab=usage]').click()); await wait(400);
const u1 = await text();
check('usage today: who came, last time, bills, minutes', /Raju Borewells/.test(u1) && /48 min/.test(u1) && /2 bills/.test(u1) && /Vel Borewells\s*New/.test(u1) && !/Prabhu/.test(u1) && /Minutes are counted from/.test(u1), u1.slice(0, 600));
await clickText('.fchip', 'New1'); await wait(100);
check('usage today: New shows only who joined today', await app(() => document.querySelectorAll('.rw').length) === 1);
await clickText('.seg button', 'Most used'); await wait(150);
const u2 = await app(() => [...document.querySelectorAll('.rw')].map((r) => r.innerText.replace(/\s+/g, ' ')));
check('most used: longest first', u2.length === 3 && /Raju.*5 h 10 m/.test(u2[0]) && /Senthil.*2 h 35 m/.test(u2[1]), u2);
await shot('phone-usage-most');
await clickText('.seg button', 'Not using'); await wait(150);
const u3 = await app(() => ({ r: [...document.querySelectorAll('.rw')].map((r) => r.innerText.replace(/\s+/g, ' ')), wa: [...document.querySelectorAll('.cb.wa-btn')].map((a) => decodeURIComponent(a.href)) }));
check('not using: 7 to 30 days with Call and WhatsApp', u3.r.length === 2 && /Prabhu.*9 days ago.*12 bills before/.test(u3.r[0]) && /Hi Prabhu/.test(u3.wa[0]) && /first borewell bill/.test(u3.wa[1]), u3);
await shot('phone-usage-away');
await app(() => document.querySelector('.rw').click()); await wait(500);
const ps = await app(() => ({ t: document.querySelector('dialog.sheet[open]')?.innerText || '', bars: document.querySelectorAll('dialog.sheet[open] .sb-c').length }));
check('person: 14 bars, last used, phone', ps.bars === 14 && /Last used/.test(ps.t) && /Play Store app/.test(ps.t) && /9 days ago/.test(ps.t), ps);
await shot('phone-usage-person');
await app(() => document.querySelector('dialog.sheet[open]').close()); await wait(250);
await p.goBack(); await wait(300);
check('phone Back: Usage goes back to Menu', /Sign out/.test(await text()) && await app(() => location.hash) === '#tab=menu');
// ---------- message to users ----------
await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); await at('errors');
{
    const t = await app(() => document.querySelector('.stack').innerText);
    check('App errors: new ones on top with people, page, version; older apart', /Last 3 days[\s\S]*reading payments[\s\S]*3 people[\s\S]*Bills · v2\.111\.0[\s\S]*12 times[\s\S]*Older[\s\S]*Quota/.test(t), t);
    await p.screenshot({ path: `${OUT}/errors.png` });
    await app(() => document.querySelector('.stack .rw').click()); await wait(300);
    const d = await app(() => document.querySelector('dialog[open]')?.innerText || '');
    check('App errors: one error, where and who', /main-p9ux88Y2\.js:1:23456/.test(d) && /Android, iPhone/.test(d) && /Raju Borewells/.test(d) && /Copy for fixing/.test(d), d);
    await p.screenshot({ path: `${OUT}/errors-one.png` });
    await app(() => [...document.querySelectorAll('dialog[open] button')].find((b) => /^Fixed/.test(b.textContent)).click()); await wait(100);
    check('App errors: Fixed asks once more', /Sure\?/.test(await app(() => document.querySelector('dialog[open]').innerText)));
    await app(() => [...document.querySelectorAll('dialog[open] button')].find((b) => /Sure/.test(b.textContent)).click()); await wait(400);
    check('App errors: then closes', !(await app(() => !!document.querySelector('dialog[open]'))));
}
await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); await at('notices');
const setIn = (id, v) => app((id, v) => { const i = document.getElementById(id); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }, id, v);
const sendTxt = () => app(() => document.getElementById('ntSend').textContent);
check('message: Only me is picked first, so a test never goes to everyone', /^Send only to me$/.test(await sendTxt()) && /Phone alerts are on for you/.test(await app(() => document.getElementById('ntPhone').innerText)));
for (const w of [360, 390]) { await p.setViewport({ width: w, height: 844, isMobile: true, hasTouch: true }); await wait(150); check(`message: four choices fit at ${w}`, await app(() => { const b = [...document.querySelectorAll('.nt-form .seg button')]; return b.length === 4 && b.every((x) => x.scrollWidth <= x.clientWidth); })); }
await shot('phone-message-me');
await clickText('.nt-form .seg button', 'Everyone'); await wait(80);
check('message: Everyone says how many people', /98 people/.test(await sendTxt()));
await app(() => document.getElementById('ntSend').click()); await wait(100);
check('message: no title = says so, nothing sent', /Type a title/.test(await app(() => document.querySelector('.nt-err').innerText)) && !noticeCalls.length);
await setIn('ntTitle', 'Happy <b>Pongal</b>!'); await setIn('ntBody', 'Good bores this year. From DrillRig');
await clickText('.nt-form .seg button', 'Not using'); await app(() => document.getElementById('ntPhone').click()); await wait(100);
const nl = await app(() => ({ look: document.getElementById('ntLook').innerText, b: document.querySelectorAll('#ntLook b').length, sw: document.getElementById('ntPhone').getAttribute('aria-checked') + document.getElementById('ntPhone').innerText, send: document.getElementById('ntSend').textContent, small: [...document.querySelectorAll('.nt-form button, .nt-form input')].filter((x) => x.offsetHeight < 38).length }));
check('message: how it looks, who, phones; typed code is only text', /Happy <b>Pongal<\/b>!/.test(nl.look) && nl.b === 0 && /^true/.test(nl.sw) && /2 of them/.test(nl.sw) && /31 people/.test(nl.send) && !nl.small, nl);
await shot('phone-message'); await app(() => document.getElementById('ntSend').click()); await wait(80);
check('message: asks once more before it goes', /Sure\?/.test(await sendTxt()) && !noticeCalls.length);
await app(() => document.getElementById('ntSend').click()); await wait(500);
check('message: sent once with everything', noticeCalls.length === 1 && noticeCalls[0][1].p.who === 'quiet' && noticeCalls[0][1].p.phone === true && noticeCalls[0][1].p.pic === 'gift', noticeCalls);
const nr = await app(() => [...document.querySelectorAll('.rw')].map((r) => r.innerText.replace(/\s+/g, ' ')));
check('message: the list says Showing / Over, Stop only on what is showing', /Showing/.test(nr[0]) && /Stop/.test(nr[0]) && /Over/.test(nr[1]) && !/Stop/.test(nr[1]), nr);
await app(() => document.querySelector('.rw').click()); await wait(200);
check('message: tapping a sent one copies it to the form', await app(() => document.getElementById('ntTitle').value) === 'New: dealers');
await clickText('.rw button', 'Stop'); await wait(80); await clickText('.rw button', 'Sure?'); await wait(400);
check('message: Stop stops that one', noticeCalls.length === 2 && noticeCalls[1][1].p_id === 2, noticeCalls);
for (const w of [360, 411, 430]) { await p.setViewport({ width: w, height: 800, isMobile: true, hasTouch: true });
    for (const t of ['overview', 'menu', 'usage', 'steps', 'notices', 'errors', 'testers']) { await at(t); const o = await app(() => document.documentElement.scrollWidth - innerWidth); check(`${w} ${t} fits`, o <= 1, String(o)); } }
await p.setViewport({ width: 1440, height: 900 });
await at('overview');
const dk = await app(() => ({ rows: [...document.querySelectorAll('.tabs button')].filter((x) => x.offsetParent).length, logo: document.querySelector('.side-logo').naturalWidth, head: document.querySelector('header').offsetHeight, left: document.querySelector('.tabs').getBoundingClientRect().right, main: document.querySelector('.stack').getBoundingClientRect().left }));
check('computer: side menu with the DrillRig logo and all 15 pages', dk.rows === 15 && dk.logo > 100 && dk.head === 0 && dk.main >= dk.left, dk);
await shot('desk-home');
for (const t of ['usage', 'steps', 'businesses', 'users', 'validity', 'coupons', 'referrals']) { await at(t); await shot(`desk-${t}`); }
const vp = await app(() => document.querySelector('meta[name=viewport]').content + ' ' + getComputedStyle(document.body).overflowX);
check('admin page cannot zoom or slide sideways', /user-scalable=no/.test(vp) && / clip$/.test(vp), vp);
await shot('phone-tab-agents');
check('no page errors', !errors.length, errors);

await browser.close();
const passed = results.filter((r) => r.ok).length;
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.ok ? '' : `  -> ${r.detail}`}`);
console.log(`${passed}/${results.length} passed  (screenshots: ${OUT})`);
process.exit(passed === results.length ? 0 : 1);
