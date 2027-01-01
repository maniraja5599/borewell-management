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
// Ramzan is 4 days away and nobody said yes; Ugadi has no day in a new year.
const FEST_ROWS = [['newyear', 'f-newyear', 'New Year', '2027-01-01'], ['pongal', 'f-pongal', 'Pongal', '2027-01-15'], ['republic', 'f-flag', 'Republic Day', '2027-01-26'], ['ramzan', 'f-ramzan', 'Ramzan', iso(4).slice(0, 10), 1], ['ugadi', 'f-ugadi', 'Ugadi', null, 1], ['tamilnewyear', 'f-lamp', 'Tamil New Year', '2027-04-14'], ['mayday', 'f-mayday', 'May Day', '2027-05-01'],
    ['bakrid', 'f-bakrid', 'Bakrid', iso(140).slice(0, 10), 1], ['independence', 'f-flag', 'Independence Day', '2027-08-15'], ['ganesh', 'f-ganesh', 'Vinayagar Chaturthi', iso(250).slice(0, 10), 1], ['ayudha', 'f-ayudha', 'Ayudha Pooja', iso(280).slice(0, 10), 1], ['deepavali', 'f-deepavali', 'Deepavali', iso(300).slice(0, 10), 1], ['christmas', 'f-christmas', 'Christmas', '2027-12-25']];
const FESTS = { today: iso(0).slice(0, 10), phones: 5, rows: FEST_ROWS.map(([key, pic, name, day, ask]) => ({ key, pic, name, title: `Happy ${name}!`, body: 'Good bores and a good year to you and your family. From DrillRig', day, ask: Boolean(ask), ok: false, on: true, refer: true, own: false, to_set: !day })) };
const COMPANY = { id: '11111111-1111-4111-8111-111111111111', name: 'Anand borewell', owner_email: 'anand@example.com', rigs: ['free'], members: 1, bills: 31, customers: 9, bytes: 1000, created_at: iso(-20), last_change: iso(-1) };
const saved = [];
const decided = [];
const addedCalls = [];
const liveCalls = [];
const collCalls = [];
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
    drillrig_admin_photos: { u1: 'a/vel=s96-c', u2: 'a/gone=s96-c', c1: 'a/vel=s96-c' }, // u3: no photo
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
            days: [0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 2, 4, 5], before: 0, first_version: '2.108.0', closed: { at: iso(-5), in: '2.110.0' },
            who: [{ name: 'Raju Borewells', company_id: COMPANY.id, times: 9, last_at: iso(0), os: 'android', version: '2.111.0', place: 'main-p9ux88Y2.js:1:23456', seen: [{ at: iso(0), p: 'history', b: 'pdfBtn', s: 1, v: '2.111.0' }, ...[1, 2, 3, 4, 5].map((d) => ({ at: iso(-d), p: 'history', v: '2.111.0' }))], env: { mem: 2, free: 40, net: '4g', as: 'play', bills: 410 }, steps: [{ p: 'home', b: 'tab-history', s: 14 }, { p: 'history', b: 'openBill', s: 9, n: 2 }, { p: 'history', b: 'pdfBtn', s: 1 }] },
                { name: 'Vel Borewells', company_id: null, times: 3, last_at: iso(-1), os: 'ios', version: '2.111.0', env: { net: '4g', as: 'installed', bills: 12 }, steps: [{ p: 'history', b: 'pdfBtn', s: 2 }] }] },
        { sig: 'b'.repeat(32), message: 'save QuotaExceededError', place: '', page: '', version: '2.110.0', os: ['android'], people: 1, times: 1, first_at: iso(-20), last_at: iso(-20), days: Array(14).fill(0), before: 1, first_version: '2.110.0', closed: null, who: [] },
        { sig: 'e'.repeat(32), message: 'Page is wider than the screen', place: '', page: 'rates', version: '2.110.0', os: ['android'], people: 4, times: 10, first_at: iso(-11), last_at: iso(-3), days: [0, 0, 0, 3, 2, 2, 1, 1, 0, 1, 0, 0, 0, 0], before: 0, first_version: '2.109.0', closed: null, who: [] }],
    drillrig_admin_error_health: { days: DAYS14.map((day, i) => ({ day, used: 50 + i, bad: [3, 2, 4, 1, 2, 3, 9, 6, 5, 3, 2, 1, 2, 3][i] })), phones: 80, os: { android: 60, ios: 20 }, as: { play: 30, installed: 40, browser: 10 }, versions: { '2.111.0': 70, '2.90.0': 4 }, now: { '2.111.0': 20, '2.90.0': 4 },
        room: { errors: 180224, all: 65011712 }, server: { mails: 1, waiting: 0, push: 40, push_bad: 2, alerts: 0 } },
    drillrig_admin_fixed_in: 1, drillrig_admin_error_undo: 1,
    drillrig_admin_errors_closed: [{ sig: 'c'.repeat(32), message: 'App closed by itself', place: '', page: 'signin', version: '2.136.0', os: ['android'], people: 1, times: 2, first_at: iso(-2), last_at: iso(-2), closed_at: iso(-1), fixed_in: '2.136.0', back: false },
        { sig: 'd'.repeat(32), message: 'pdf: broken file', place: '', page: 'history', version: '2.147.0', os: ['android'], people: 5, times: 9, first_at: iso(-3), last_at: iso(-2), closed_at: iso(-1), fixed_in: '2.148.0', back: false }],
    drillrig_admin_errors_updated: [{ sig: 'c'.repeat(32), people: 1, have: 1 }, { sig: 'd'.repeat(32), people: 5, have: 3 }],
    drillrig_admin_chittu: (b) => ({ span: b.p_span, people: 18, n: 64, voice: 21, miss: 5, came: 49, fresh: 6, novoice: 2, days: DAYS14.slice(b.p_span === 'month' ? 0 : -8).map((day, i) => ({ day, typed: 6 + i * 5, voice: i * 3 })), topics: [{ id: 'due', n: 19, people: 9 }, { id: 'diesel', n: 14, people: 6 }, { id: 'profit', n: 11, people: 5 }, { id: 'zzz', n: 2, people: 1 }], missed: [{ id: 'howto', n: 3, people: 2 }, { id: 'papers', n: 2, people: 1 }], langs: [{ id: 'en', n: 31 }, { id: 'ta', n: 22 }, { id: 'hi', n: 6 }], phones: [{ id: 'android', people: 15 }, { id: 'ios', people: 3 }] }),
    drillrig_admin_services: [['dynadot', 'App and data', 'Dynadot', 'The name drillrig.in', 'owner.first@example.com', 300, 'Renew'], ['github', 'App and data', 'GitHub', 'The code, the website, the nightly backup', 'owner.first@example.com'], ['supabase', 'App and data', 'Supabase', 'All data, sign-in and our server', ''],
        ['google-sign-in', 'App and data', 'Google sign-in', 'The "Continue with Google" button', 'owner.first@example.com'], ['google-drive', 'App and data', 'Google Drive', 'Second copy of the nightly backup', ''], ['google-ai-studio', 'Chittu', 'Google AI Studio', 'Chittu hears: a spoken question becomes words', 'owner.first@example.com'],
        ['google-cloud', 'Chittu', 'Google Cloud', 'Chittu speaks with a human voice', 'the.second.long.account.name@example.com', 20, 'Press Upgrade before this day'], ['play-console', 'Play Store and visitors', 'Play Console', 'The Android app and its testers', ''], ['search-console', 'Play Store and visitors', 'Search Console', 'How drillrig.in shows in Google', ''], ['google-analytics', 'Play Store and visitors', 'Google Analytics', 'Counts visits and screens', ''],
        ['youtube', 'Videos and posts', 'YouTube', 'The videos', ''], ['facebook', 'Videos and posts', 'Facebook', 'Page and group posts', ''], ['instagram', 'Videos and posts', 'Instagram', 'Reels and stories', ''], ['claude', 'Making the app', 'Claude', 'Makes and checks the app', ''], ['antigravity', 'Making the app', 'Antigravity', 'Second helper', ''], ['two-1a2b3c', 'Other', 'Own <b>x</b>', 'Typed by hand', '']]
        .map(([id, grp, name, what, mail, next, next_what = ''], i) => ({ id, grp, name, what, mail, next_on: next ? iso(next).slice(0, 10) : null, next_what, stops: 'Nothing in the app stops.', url: 'https://example.com/', plan: i < 3 ? 'Free' : '', pays: '', project: i === 6 ? 'DrillRig Voice' : '', key_place: i === 6 ? 'Supabase secrets: GOOGLE_TTS_KEY' : '', note: '', sort: i })),
    drillrig_admin_expense_names: { pics: { zumba: 'x-rope' }, names: [{ name: 'Qwerty <b>x</b>', n: 4, ic: null, last: '2026-12-24' }, { name: 'zumba', n: 1, ic: null, last: '2026-12-24' }, { name: 'Food', n: 9, ic: null, last: '2026-12-24' }] },
    drillrig_admin_set_expense_pic: null,
    drillrig_admin_festivals: FESTS,
    drillrig_admin_festival_save: { ...FESTS, sent: false, told: 0 },
    drillrig_admin_festival_test: { told: 1 },
    drillrig_admin_tickets: { new: 2, looking: 1, done: 6, phones: 1, rows: [
        { id: 14, kind: 'problem', state: 'new', text: 'The casing amount is not on the PDF <b>bill</b>', business: 'Raju Borewells', company_id: COMPANY.id, version: '2.120.0', os: 'android', page: 'history', last_at: iso(0), answered: false, ok: null },
        { id: 13, kind: 'question', state: 'new', text: 'How do I add my second rig?', business: 'Vel Borewells', version: '2.120.0', os: 'ios', page: 'home', last_at: iso(-0.1), answered: false, ok: false },
        { id: 12, kind: 'idea', state: 'looking', text: 'Show the feet of this month', business: 'Senthil Rigs', version: '2.119.1', os: 'android', page: 'home', last_at: iso(-1), answered: true },
        { id: 9, kind: 'idea', state: 'done', text: 'An old idea', business: 'Senthil Rigs', version: '', os: '', page: '', last_at: iso(-9), answered: false, ok: true }] },
    drillrig_admin_ticket: { id: 14, kind: 'problem', state: 'new', business: 'Raju Borewells', company_id: COMPANY.id, name: 'Raju Kumar', role: 'owner', phone: '+919876500009', version: '2.120.0', os: 'android', page: 'history', help: 'casing', bills: 12, made_at: iso(0), last_at: iso(0), errors: { count: 1, message: 'pdf broke', last_at: iso(0) }, says: [{ us: false, text: 'The casing amount is not on the PDF <b>bill</b>', at: iso(0) }] },
    drillrig_admin_ticket_answer: { ok: true, told: 1 }, drillrig_admin_ticket_state: { ok: true },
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
    drillrig_admin_bank: { made_at: iso(-3), seen_at: new Date().toISOString(), fee: true, open: [{ utr: '434512345670', paise: 124900, payer: 'SELVAM K', at: iso(0), sure: true, fits: [
        { id: 'o1', company_id: COMPANY.id, business: 'Raju Borewells', paise: 124863, months: 12, rigs: 1, at: iso(0) }, { id: 'o2', company_id: COMPANY.id, business: 'Vel Borewells', paise: 124811, months: 12, rigs: 1, at: iso(0) }, { id: 'o3', company_id: COMPANY.id, business: 'Mani Borewells', paise: 124900, months: 12, rigs: 1, at: iso(-9), paid: true }] }] },
    drillrig_admin_collection: { today: '2026-12-26', month: '2026-12-01', first: '2025-12-01', paise: 773763, n: 5, days: [
        { day: '2026-12-26', paise: 249763, n: 2, open: 124900, check: null, rows: [
            { id: 11, company_id: COMPANY.id, business: 'Raju Borewells', paise: 124863, at: '2026-12-26T12:02:00Z', utr: '434512345671', payer: 'RAJU K', how: 'auto', months: 12 },
            { id: 12, company_id: COMPANY.id, business: 'Kaveri Amman Borewells and Company', paise: 124900, at: '2026-12-26T04:10:00Z', utr: '434512345672', payer: null, how: 'hand', months: 12 }] },
        { day: '2026-12-25', paise: 399100, n: 2, open: 0, check: { paise: 249900, n: 1, at: '2026-12-25T15:00:00Z' }, rows: [] },
        { day: '2026-12-24', paise: 124900, n: 1, open: 0, check: { paise: 124900, n: 1, at: '2026-12-24T15:00:00Z' }, rows: [] }] },
    drillrig_admin_prices: { month: [359, 179, 119, 99], year: [2999, 1499, 999, 799], on: true },
    drillrig_admin_bank_pick: { ok: true }, drillrig_admin_bank_key: 'SECRETKEY',
    drillrig_admin_payments: [
        { id: 7, company_id: COMPANY.id, company_name: COMPANY.name, rigs: [{ id: 'r1', name: 'Rig 1', paid_until: null }, { id: 'r2', name: 'Rig 2', paid_until: null }],
          months: 6, amount: 2694, utr: '434512345678', status: 'pending', by_email: 'anand@example.com', created_at: iso(-0.1),
          bank: { paise: 269400, payer: 'ANAND R', sure: true }, due: 2700, balance_used: 300, parts: { coupon: { code: 'RIG10', off: 242 }, balance: 300 } },
        { id: 8, company_id: COMPANY.id, company_name: COMPANY.name, rigs: [{ id: 'r1', name: 'Rig 1', paid_until: null }], months: 12, amount: 1499, due: 1499, utr: '434512349999', status: 'pending', bank: null, by_email: 'anand@example.com', created_at: iso(-0.2) }
    ],
    drillrig_admin_referrals: { settings: { referrals_on: true, referrer_rupees: 300, referee_rupees: 150, min_bills: 6, min_days: 10, min_paid: 300, new_business_days: 30, max_rewards: 0 },
        rows: [{ id: 1, status: 'rewarded', at: iso(-12), decided_at: iso(-1), referrer_rupees: 300, referee_rupees: 150, referrer_days: 0, referee_days: 0, need_bills: 6, referrer_id: COMPANY.id, referrer: COMPANY.name, referred_id: COMPANY.id, referred: 'Ravi Borewells', referred_bills: 9 },
            { id: 2, status: 'pending', at: iso(-2), referrer_rupees: 0, referee_rupees: 150, referrer_days: 0, referee_days: 0, need_bills: 6, free_from: iso(8), referrer_id: COMPANY.id, referrer: COMPANY.name, referred_id: COMPANY.id, referred: 'Selvam Drillers', referred_bills: 2, bills: 2, need_paid: 300, paid: 0, check: false },
            { id: 3, status: 'pending', at: iso(-20), referrer_rupees: 0, referee_rupees: 150, friend_at: iso(-3), need_bills: 6, free_from: iso(-9), referrer_id: COMPANY.id, referrer: COMPANY.name, referred_id: COMPANY.id, referred: 'Kumar Borewells', referred_bills: 11, bills: 11, need_paid: 300, paid: 0, check: false },
            { id: 4, status: 'pending', at: iso(-4), referrer_rupees: 0, referee_rupees: 150, need_bills: 6, free_from: iso(6), referrer_id: COMPANY.id, referrer: COMPANY.name, referred_id: COMPANY.id, referred: 'Second Mail Rigs', referred_bills: 3, bills: 3, need_paid: 300, paid: 0, check: true }],
        top: [{ id: COMPANY.id, name: COMPANY.name, count: 2, rewarded: 1, rupees: 300, days: 0 }] },
    drillrig_admin_reward_settings: { ok: true },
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
const tickCalls = []; const priceCalls = [];
const noticeCalls = []; const photoAsked = [];
let slowRpc = ''; // this one answers a second late
await p.setRequestInterception(true);
p.on('request', (r) => {
    const u = r.url();
    if (/lh3\.googleusercontent\.com/.test(u)) { photoAsked.push([u, r.headers().referer || '']); return /vel/.test(u) ? r.respond({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8" fill="#7dd3fc"/><circle cx="4" cy="3.2" r="1.6" fill="#92400e"/><rect x="1.4" y="5.2" width="5.2" height="3" rx="1.4" fill="#15803d"/></svg>' }) : r.respond({ status: 404 }); }
    if (!/supabase\.co/.test(u)) return /accounts\.google\.com/.test(u) ? r.abort() : r.continue();
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
    if (r.method() === 'OPTIONS') return r.respond({ status: 204, headers: cors });
    const m = u.match(/\/rpc\/([a-z_]+)/);
    if (m) {
        if (slowRpc && m[1] === slowRpc) { slowRpc = ''; setTimeout(() => r.respond({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify(MOCK[m[1]]) }), 1000); return; }
        if (m[1] === 'drillrig_admin_save_coupon') { const body = JSON.parse(r.postData() || '{}'); saved.push(body.p); return r.respond({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ ...body.p, code: String(body.p.code).toUpperCase() }) }); }
        if (m[1] === 'drillrig_admin_confirm_payment') { decided.push(JSON.parse(r.postData() || '{}')); return r.respond({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ ok: true, rigs: 2 }) }); }
        if (/^drillrig_admin_collection/.test(m[1])) collCalls.push([m[1].slice(25), JSON.parse(r.postData() || '{}')]);
        if (m[1] === 'drillrig_admin_collection_check') return r.respond({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ ok: true }) });
        if (m[1] === 'drillrig_admin_testers_added') { addedCalls.push(JSON.parse(r.postData() || '{}')); return r.respond({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ ok: true, added: 1, told: 1 }) }); }
        if (m[1] === 'drillrig_admin_prices') priceCalls.push(JSON.parse(r.postData() || '{}'));
        if (m[1] === 'drillrig_admin_ticket_answer' || m[1] === 'drillrig_admin_ticket_state') tickCalls.push([m[1], JSON.parse(r.postData() || '{}')]);
        if (m[1] === 'drillrig_admin_notice_send' || m[1] === 'drillrig_admin_notice_stop') { noticeCalls.push([m[1].slice(-4), JSON.parse(r.postData() || '{}')]); return r.respond({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ ok: true, id: 3, told: 2 }) }); }
        if (m[1] === 'drillrig_admin_play_live') { liveCalls.push(JSON.parse(r.postData() || '{}')); MOCK.drillrig_admin_testers.live_at = iso(0); return r.respond({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ ok: true, told: 3 }) }); }
        if (m[1] in MOCK) return r.respond({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify(typeof MOCK[m[1]] === 'function' ? MOCK[m[1]](JSON.parse(r.postData() || '{}')) : MOCK[m[1]]) });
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

// Nothing on the page sticks out of its button or box, and the page does not slide sideways.
const fits = () => app(() => {
    const bad = [];
    for (const b of document.querySelectorAll('.pg button, .pg .btn, .cpn-tile, .cpn-row, .cpn-ticket, .cpn-codebox')) {
        if (!b.offsetParent) continue;
        const r = document.createRange(); r.selectNodeContents(b);
        const t = r.getBoundingClientRect(); const q = b.getBoundingClientRect();
        if (t.width && (t.left < q.left - 1 || t.right > q.right + 1 || t.bottom > q.bottom + 2)) bad.push(`${b.textContent.trim().slice(0, 30)} sticks out`);
    }
    if (document.documentElement.scrollWidth > window.innerWidth + 1) bad.push('page scrolls sideways');
    return { ok: !bad.length, bad };
});
const typeIn = (label, v) => app((label, v) => { const i = document.querySelector(`.cpn-form input[aria-label="${label}"]`); i.focus(); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, label, v);
const ticket = () => app(() => [...document.querySelector('.cpn-ticket > div').children].map((x) => x.textContent).join(' | '));
const till = (d) => new Date(now + d * 864e5).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });

for (const [label, vp] of [['phone', { width: 390, height: 844, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }], ['desktop', { width: 1280, height: 900 }]]) {
    await p.setViewport(vp);
    await p.goto('about:blank');
    await p.goto(`${BASE}/admin.html#tab=coupons`, { waitUntil: 'networkidle0' });
    await wait(800);
    const list = await app(() => document.body.innerText);
    check(`${label} 1 coupon list: who, what and until when`, /FREE30/.test(list) && list.includes(`Everyone, till ${till(30)}`) && /10% off \+ 15 free days/.test(list) && /Only Anand borewell, till/.test(list), list.slice(0, 500));
    const pills = await app(() => [...document.querySelectorAll('.cpn-top .cpn-pill')].map((x) => x.textContent));
    check(`${label} 1b filters: All, Live, Off`, pills.join() === 'All 2,Live 2,Off 0', pills);
    await clickText('.cpn-pill', 'Off 0'); await wait(100);
    check(`${label} 1c an empty filter says so`, /None here/.test(await app(() => document.querySelector('.cpn-list').innerText)));
    await clickText('.cpn-pill', 'All 2'); await app(() => { const x = document.querySelector('.cpn-sort select'); x.value = 'code'; x.dispatchEvent(new Event('change')); }); await wait(100);
    check(`${label} 1d sorted by code`, /^ANAND10/.test(await app(() => document.querySelector('.cpn-list').innerText)));
    { const a = await fits(); check(`${label} 1e list fits`, a.ok, a.bad); }
    await shot(`${label}-coupons`);
    await clickText('button', 'New coupon'); await wait(300);
    check(`${label} 2 opens ready to make: 30 days, everyone, 30 days, a code not used yet`, await ticket() === `FREE30B | 30 free days for every rig | Everyone, once each, till ${till(30)}`, await ticket());
    await shot(`${label}-form`);
    for (const kind of ['days', 'percent', 'flat']) for (const who of ['all', 'one']) {
        await app((k, w) => { document.querySelector(`.cpn-tile[data-k=${k}]`).click(); document.querySelector(`.cpn-tile[data-k=${w}]`).click(); }, kind, who); await wait(80);
        const a = await fits(); check(`${label} 2b fits: ${kind} / ${who}`, a.ok, a.bad);
        const seen = await app(() => { const t = (x) => [...document.querySelectorAll('.cpn-sec h2')].some((h) => h.textContent === x && h.offsetParent); return [t('Free days too?'), !!document.querySelector('.bp').offsetParent]; });
        check(`${label} 2c only what is needed shows: ${kind} / ${who}`, seen[0] === (kind !== 'days') && seen[1] === (who === 'one'), seen);
    }
    saved.length = 0;
    await clickText('.cpn-form button', 'Create coupon'); await wait(200);
    check(`${label} 2d no business picked: says so, nothing sent`, /Pick the business/.test(await app(() => document.querySelector('.cpn-err').innerText)) && !saved.length);
    // pick a business through the search
    await p.type('.bp input', 'anand'); await wait(700);
    await app(() => document.querySelector('.bp-opt')?.click()); await wait(200);
    const chosen = await app(() => document.querySelector('.bp-chosen')?.textContent || '');
    check(`${label} 3 business picked`, /Anand borewell/.test(chosen), chosen);
    await app(() => document.querySelector('.cpn-tile[data-k=percent]').click()); await wait(80);
    check(`${label} 3b the code follows the business and the offer`, /^ANAND10B \| 10% off the next renewal \| Only Anand borewell, once, till/.test(await ticket()), await ticket());
    await app(() => { const o = [...document.querySelectorAll('.cpn-pill')].filter((x) => x.textContent === 'Other'); o[0].click(); }); await wait(80);
    await typeIn('Amount', '15');
    await app(() => { const o = [...document.querySelectorAll('.cpn-pill')].filter((x) => x.textContent === 'Other'); o[1].click(); }); await wait(80);
    await typeIn('Extra free days', '20'); await typeIn('Coupon code', 'anand-15'); await wait(100);
    const sum = await ticket();
    check(`${label} 4 ticket reads % off + days, one business, your own code`, /^ANAND15 \| 15% off the next renewal \+ 20 free days \| Only Anand borewell, once, till/.test(sum), sum);
    await clickText('.cpn-pill', '90 days'); await wait(80);
    await app(() => document.querySelector('.cpn-more').click()); await wait(120);
    { const a = await fits(); check(`${label} 4b fits with everything open`, a.ok, a.bad); }
    const rowsSeen = await app(() => [...document.querySelectorAll('.cpn-row')].filter((r) => r.offsetParent).map((r) => r.innerText.trim()));
    check(`${label} 4c one business: no total limit and no new-only rule`, rowsSeen.length === 4 && !rowsSeen.some((x) => /How many|new businesses/.test(x)), rowsSeen);
    await shot(`${label}-form-filled`);
    await app(() => document.querySelector('.cpn-code').focus()); await p.keyboard.press('Enter'); await wait(200);
    check(`${label} 4d Enter on the keyboard does not make the coupon`, !saved.length && await app(() => !!document.querySelector('.cpn-form')));
    await clickText('.cpn-form button', 'Create coupon'); await wait(700);
    const s0 = saved[0] || {};
    check(`${label} 5 save sends bonus_days + for_company, once per business`, saved.length === 1 && s0.kind === 'percent' && s0.value === 15 && s0.bonus_days === 20 && s0.for_company === COMPANY.id && String(s0.per_business) === '1' && s0.max_uses === null && s0.code === 'ANAND15' && s0.active === true && s0.ends_at.slice(0, 10) === new Date(now + 90 * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }), s0);
    check(`${label} 5b back on the list`, await app(() => !document.querySelector('.cpn-form') && !!document.querySelector('.cpn-list')));
    // Edit from the details, then the phone's Back button: the list again, not the page before.
    await app(() => [...document.querySelectorAll('.cpn-list .rw')].find((x) => /ANAND10/.test(x.innerText)).click()); await wait(300);
    await clickText('dialog.sheet button', 'Edit'); await wait(400);
    const ed = await app(() => [document.querySelector('.cpn-head h1')?.textContent, document.querySelector('.bp-chosen')?.textContent]);
    check(`${label} 5c edit opens filled`, ed[0] === 'Edit ANAND10' && /Anand borewell/.test(ed[1]) && /^ANAND10 \| 10% off the next renewal \+ 15 free days/.test(await ticket()), [ed, await ticket()]);
    await p.goBack().catch(() => {}); await wait(500);
    check(`${label} 5d Back closes the form and stays on Coupons`, await app(() => !document.querySelector('.cpn-form') && !!document.querySelector('.cpn-list') && /tab=coupons/.test(location.hash)));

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
// Google photo + number of the row (owner, 31 Dec 2026)
await p.goto('about:blank'); await p.goto(`${BASE}/admin.html#tab=users`, { waitUntil: 'networkidle0' }); await wait(700);
const people = () => app(() => [...document.querySelectorAll('.rw.is-no')].map((r) => { const a = r.querySelector('.av'), i = a.querySelector('img'); const c = getComputedStyle(a, '::after'); return { t: r.querySelector('strong').textContent, letter: a.textContent, photo: !!i && i.naturalWidth > 0, img: !!i, no: c.content !== 'none', low: Math.round(r.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom) }; }));
let ph = await people(); const of1 = (n) => ph.find((x) => x.t === n) || {};
check('users: the Google photo; a letter when Google has none or does not send it', of1('Vel Kumar').photo && !of1('Anand').img && of1('Anand').letter === 'A' && !of1('Staff').img, ph);
check('users: every row has its number and it fits in the row', ph.length === 3 && ph.every((x) => x.no && x.low >= 6), ph);
check('photos: asked from Google without telling the page, once for each', photoAsked.length > 0 && photoAsked.every((x) => x[1] === ''), photoAsked.slice(0, 4)); await shot('phone-users-photos');
await app(() => document.querySelector('.rw.is-no').click()); await wait(400); check('the sheet of a person has the photo too, no number', await app(() => !!document.querySelector('dialog.sheet[open] .sh-head .av') && getComputedStyle(document.querySelector('dialog.sheet[open] .sh-head .av'), '::after').content === 'none'));
await app(() => document.querySelector('dialog.sheet[open]')?.close()); await wait(200);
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
check('payments tab: UTR, amount, rigs, badge', /434512345678/.test(pt.t) && /₹2,694/.test(pt.t) && /Rig 1, Rig 2/.test(pt.t) && pt.badge === '3', pt);
await app(() => [...document.querySelectorAll('button')].find((b) => /^Confirm ·/.test(b.textContent))?.click()); await wait(500);
check('payments: Confirm sends ok for payment 7', decided.length === 1 && decided[0].p_id === 7 && decided[0].p_ok === true, decided);
check('payments: what was due next to what they paid, coupon and balance', /To pay was\s*₹2,700, they say ₹2,694/.test(pt.t) && /Coupon RIG10: ₹242. Their balance: ₹300/.test(pt.t), pt.t.slice(0, 900));
await shot('phone-tab-payments');
// What the bank said about the number; no mail = Confirm asks once more (28 Dec 2026).
check('payments: the bank mail is shown, a number without one says so', /The bank says\s*₹2,694\.00 from ANAND R/.test(pt.t) && /The bank says\s*No mail with this UTR yet/.test(pt.t), pt.t.slice(0, 1500));
const yes = () => app(() => [...document.querySelectorAll('.pay-row')].find((x) => /434512349999/.test(x.innerText)).querySelector('.act-row .primary').click());
await yes(); await wait(300); check('payments: without a bank mail Confirm asks once more', decided.length === 1 && /Sure\?/.test(await app(() => document.body.innerText)), decided);
await yes(); await wait(500); check('payments: then it is sent', decided.length === 2 && decided[1].p_id === 8 && decided[1].p_ok === true, decided);
// The money of each day (0072): the month, the days, one day, Checked, the month before.
const cl = () => app(() => ({ t: document.querySelector('.cl-card').innerText, wide: document.documentElement.scrollWidth - innerWidth, next: document.querySelector('[aria-label="Next month"]').disabled }));
const c1 = await cl();
check('collection: month, days, what is left to check', /Collection\s*2 days to check/.test(c1.t) && /December 2026\s*₹7,737\.63\s*5 payments/.test(c1.t) && /Today\s*2 payments, and ₹1,249\.00 not known whose\s*₹2,497\.63\s*To check/.test(c1.t) && /25 Dec\s*2 payments\s*₹3,991\.00\s*Changed/.test(c1.t) && /24 Dec\s*1 payment\s*₹1,249\.00\s*Checked/.test(c1.t) && c1.next && c1.wide <= 1, c1);
await app(() => document.querySelector('.cl-card').scrollIntoView()); await wait(200); await p.screenshot({ path: `${OUT}/collection.png` });
await app(() => document.querySelectorAll('.cl-day')[1].click()); await wait(300);
check('collection: a changed day says what was checked', /You checked ₹2,499\.00 \(1 payment\)\. It is ₹3,991\.00 now/.test(await app(() => document.querySelector('dialog[open]').innerText)));
await app(() => document.querySelector('dialog.sheet[open]').close()); await wait(250);
await app(() => document.querySelector('.cl-day').click()); await wait(300);
const cd = await app(() => ({ t: document.querySelector('dialog[open]').innerText, over: [...document.querySelectorAll('dialog[open] .pay-row')].some((x) => x.scrollWidth > x.clientWidth + 1) }));
check('collection: who, how, when', /Raju Borewells\s*₹1,248\.63/.test(cd.t) && /5:32 pm/i.test(cd.t) && /Found by itself/.test(cd.t) && /You confirmed the UTR/.test(cd.t) && /434512345672/.test(cd.t) && !cd.over, cd);
await p.screenshot({ path: `${OUT}/collection-day.png` });
await app(() => [...document.querySelectorAll('dialog[open] button')].find((b) => /^Checked:/.test(b.textContent)).click()); await wait(500);
check('collection: Checked sends the day and its sum, then closes', JSON.stringify(collCalls.filter((x) => x[0] === '_check')) === '[["_check",{"p_day":"2026-12-26","p_paise":249763,"p_ok":true}]]' && !(await app(() => !!document.querySelector('dialog[open]'))), collCalls);
await app(() => document.querySelector('[aria-label="Month before"]').click()); await wait(500);
check('collection: the month before is asked', collCalls.at(-1)[1].p_month === '2026-11-01', collCalls.at(-1));
// Money by itself (0070): the card, "whose is it?", and the script.
check('bank: working, one payment nobody was found for', /Money by itself\s*Working/.test(pt.t) && /₹1,249\.00: whose is it\?\s*SELVAM K/.test(pt.t) && /manirajacanara@ybl/.test(pt.t), pt.t.slice(0, 900));
await app(() => document.querySelector('.bk-whose').click()); await wait(300);
const wt = await app(() => document.querySelector('dialog[open]').innerText);
check('bank: who asked for this amount', /From\s*SELVAM K/.test(wt) && /Raju Borewells\s*₹1,248\.63[\s\S]*Vel Borewells\s*₹1,248\.11/.test(wt) && !/signature/.test(wt), wt);
check('bank: the one who paid already has no start button', /Mani Borewells[\s\S]*came a second time/.test(wt) && await app(() => [...document.querySelectorAll('dialog[open] .pay-row .primary')].length === 2), wt);
await p.screenshot({ path: `${OUT}/bank-whose.png` });
const theirs = () => app(() => [...document.querySelectorAll('dialog[open] button')].find((b) => /theirs|Sure\?/.test(b.textContent)).click());
await theirs(); await wait(150); check('bank: asks once more', /Sure\?/.test(await app(() => document.querySelector('dialog[open]').innerText)));
await theirs(); await wait(500); check('bank: then closes', !(await app(() => !!document.querySelector('dialog[open]'))));
await app(() => [...document.querySelectorAll('.bk-bank .btn')].pop().click()); await wait(300);
const mk = () => app(() => [...document.querySelectorAll('dialog[open] button')].find((b) => /Make a new script|Sure\?/.test(b.textContent)).click());
await mk(); await wait(120); await mk(); await wait(400);
const sc = await app(() => ({ v: document.querySelector('.bk-code')?.value || '', t: document.querySelector('dialog[open]').innerText, wide: document.documentElement.scrollWidth - innerWidth }));
check('bank: the script with its secret, and what to do', /SECRETKEY/.test(sc.v) && /drillrig_bank_mail/.test(sc.v) && !/%[A-Z]+%/.test(sc.v) && /script\.google\.com/.test(sc.t) && sc.wide <= 1, sc);
await p.screenshot({ path: `${OUT}/bank-script.png` });
// The prices, in one place (0077).
await app(() => { const x = document.querySelector('dialog[open]'); x?.close(); }); await wait(300);
const prT = await app(() => document.querySelector('.pr-card').innerText.replace(/\s+/g, ' '));
check('prices: the card', /^Prices Shown to users (1 year 1 month )?1st rig ₹2,999 ₹359 2nd rig ₹1,499 ₹179 3rd rig ₹999 ₹119 4th rig and more, each ₹799 ₹99/i.test(prT), prT);
await app(() => document.querySelector('.pr-card .btn').click()); await wait(400);
const setPrice = (i, v) => app((i, v) => { document.querySelectorAll('dialog[open] .pr-in')[i].value = v; }, i, v);
const savePrice = async () => { for (let i = 0; i < 2; i++) { await app(() => [...document.querySelectorAll('dialog[open] .btn')].at(-1).click()); await wait(200); } await wait(400); };
priceCalls.length = 0; await setPrice(0, '12a'); await savePrice();
check('prices: a wrong number is not sent', !priceCalls.length && await app(() => !!document.querySelector('dialog[open] .pr-in')));
await p.screenshot({ path: `${OUT}/prices.png` });
await wait(3000); await setPrice(0, '3,499'); await savePrice();
check('prices: asked twice, then sent and closed', JSON.stringify(priceCalls.filter((x) => x.p)) === '[{"p":{"year":[3499,1499,999,799],"month":[359,179,119,99]}}]' && await app(() => !document.querySelector('dialog[open]')), priceCalls);
await p.goto('about:blank');
await p.goto(`${BASE}/admin.html#tab=referrals`, { waitUntil: 'networkidle0' }); await wait(600);
const refText = () => app(() => document.getElementById('root').innerText);
let rt = await refText();
check('referrals: the check first, then on the way with the closest first, then finished', /Check before the money goes\s*Anand borewell brought Second Mail Rigs\s*Both were opened on the same phone/.test(rt) && rt.indexOf('Kumar Borewells') < rt.indexOf('Selvam Drillers')
    && /Kumar Borewells\s*Brought by Anand borewell\s*Payment pending/.test(rt) && /Selvam Drillers\s*Brought by Anand borewell\s*2 of 6 bills/.test(rt) && /Finished\s*Ravi Borewells\s*Brought by Anand borewell, [^\n]+\s*\+₹300/.test(rt), rt.slice(0, 1200));
check('referrals: the rules, what was given, no double', /They must have paid \(₹\)/.test(rt) && /Given\s*₹600/.test(rt) && /₹300 earned/.test(rt) && !/double/.test(rt), rt.slice(-1500));
check('referrals: the badge shows how many to check', await app(() => document.querySelector('.tabs [data-tab=referrals] .tab-badge')?.textContent) === '1');
for (const w of [360, 411, 430]) { await p.setViewport({ width: w, height: 800, isMobile: true, hasTouch: true }); await wait(80); check(`${w} referrals fit`, await app(() => document.documentElement.scrollWidth <= innerWidth + 1)); }
await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
await shot('phone-tab-referrals');
const refCalls = [];
MOCK.drillrig_admin_referral_same_ok = (b) => { refCalls.push(['ok', b.p_id]); MOCK.drillrig_admin_referrals.rows[3].check = false; return { ok: true, status: 'pending' }; };
MOCK.drillrig_admin_referral_decide = (b) => { refCalls.push([b.p_approve, b.p_id]); return { ok: true }; };
const refTap = (t) => app((x) => [...document.querySelectorAll('.rf-check button')].find((b) => b.textContent === x || (x === 'sure' && b.closest('.two-btn') && b === b.closest('.two-btn').firstChild)).click(), t);
await refTap('Do not count'); await wait(150);
check('referrals: Do not count asks once more', refCalls.length === 0);
await refTap('sure'); await wait(500);
check('referrals: then it is not counted', JSON.stringify(refCalls) === '[[false,4]]', refCalls);
await refTap('It is OK'); await wait(500); rt = await refText();
check('referrals: It is OK takes it off the top', JSON.stringify(refCalls.at(-1)) === '["ok",4]' && !/Check before/.test(rt) && /Second Mail Rigs\s*Brought by Anand borewell\s*3 of 6 bills/.test(rt), rt.slice(0, 500));
await app(() => document.querySelector('.all-nums summary').click()); await wait(300);
check('referrals: the whole list to sort and download is there', await app(() => document.querySelectorAll('.all-nums .rw').length === 4 && /CSV/.test(document.querySelector('.all-nums').innerText)));
// Home, Menu, Usage (0040): bottom bar on a phone, side menu on a computer.
const at = async (tab) => { await p.goto('about:blank'); await p.goto(`${BASE}/admin.html#tab=${tab}`, { waitUntil: 'networkidle0' }); await wait(600); };
const text = () => app(() => document.getElementById('root').innerText);
await at('overview');
const hm = await text();
// The server without 0062 yet: the older parts of the page stay.
check('home before 0062: today, 14-day chart, what waits, newest users', /3\s*Came\s*1\s*New\s*2\s*Made bills\s*3\s*Bills/.test(hm) && /Payments to check/.test(hm) && /Play testers to add/.test(hm) && /Newest users/.test(hm), hm.slice(0, 700));
check('home: 14 bars with the total on top', await app(() => { const c = [...document.querySelectorAll('.sb-c')]; return c.length === 14 && c[10].textContent === '72' && c[10].querySelector('.nw').offsetHeight > c[10].lastChild.offsetHeight; }));
const dm = await app(() => { const s = document.querySelector('#dayMsg'); return { t: s?.innerText.replace(/\s+/g, ' ') || '', on: s?.querySelector('[role=switch]').getAttribute('aria-checked'), low: [...(s?.querySelectorAll('button') || [])].filter((b) => b.offsetHeight < 44).length }; });
check('home: 9 PM message with a switch and Send now', /9 PM message/.test(dm.t) && /2 of your phones/.test(dm.t) && dm.on === 'true' && !dm.low, dm);
await app(() => document.querySelector('#dayMsg').scrollIntoView({ block: 'center' })); await wait(200); await shot('phone-day-message');
await clickText('#dayMsg button', 'Send now'); await wait(300);
check('home: Send now says so', /Sent\. It shows on your phone/.test(await app(() => document.body.innerText)));
await app(() => { const d = document.querySelector('.all-nums'); d.open = true; }); await wait(400);
check('home: all the old numbers are still there', /Customers in cloud/i.test(await text()) && /Database/i.test(await text()));
const bar = await app(() => { const b = [...document.querySelectorAll('.tabs button')].filter((x) => x.offsetParent); const r = document.querySelector('.tabs').getBoundingClientRect(); return { n: b.map((x) => x.querySelector('.tab-t').textContent), bottom: Math.round(r.bottom), low: innerHeight, small: b.filter((x) => x.offsetHeight < 44).length, pay: document.querySelector('.tabs [data-tab=menu] .tab-badge')?.textContent, wide: b.filter((x) => x.querySelector('.tab-t').scrollWidth > x.clientWidth).length }; });
check('phone: five in the bottom bar, number of waiting payments and tickets on Menu', bar.n.join() === 'Today,Business,Users,Plans,Menu' && bar.bottom === bar.low && !bar.small && !bar.wide && bar.pay === '5', bar);
await app(() => document.querySelector('.tabs [data-tab=menu]').click()); await wait(200);
const mn = await app(() => [...document.querySelectorAll('.mt')].map((x) => x.querySelector('b').textContent + (x.querySelector('.tab-badge')?.textContent || '')));
check('menu: seventeen pages in four groups, number on Tickets, Payments, Festivals, Play testers and App errors', mn.length === 17 && mn.includes('Services we use1') && mn.includes('Chittu') && mn.includes('Festivals2') && mn.includes('My messages') && mn.includes('Tickets2') && mn.includes('Payments3') && mn.includes('Play testers1') && mn.includes('App errors1') && await app(() => [...document.querySelectorAll('.mn-groups h2')].map((x) => x.textContent).join()) === 'People,Money,Talk to them,The app', mn);
await app(() => { const i = document.querySelector('.stack .fd input'); i.value = 'an'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await wait(700);
const fd = await app(() => ({ t: [...document.querySelectorAll('.stack .fd-list .td-row')].map((x) => x.innerText.replace(/\s+/g, ' ').trim()), tiles: !!document.querySelector('.mn-groups').offsetParent, low: [...document.querySelectorAll('.stack .fd-list .td-row')].filter((x) => x.offsetHeight < 44).length }));
check('menu: the find box finds pages, businesses and people, and the tiles make room', fd.t.some((x) => /Page$/.test(x)) && fd.t.includes('Anand borewell anand@example.com') && fd.t.some((x) => /^Vel Kumar 9876500001/.test(x)) && !fd.tiles && !fd.low, fd); await shot('phone-find');
await app(() => { const i = document.querySelector('.stack .fd input'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); }); await wait(400);
check('menu: an empty find box brings the tiles back', await app(() => !!document.querySelector('.mn-groups').offsetParent)); await shot('phone-menu');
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
// ---------- Today and My messages (0062, canvas boards 4 and 6) ----------
{
    const spans = []; const sets = [];
    const set = { payment: true, ticket: true, person: true, first: true, error: true, tester: true, bill: false, quiet: true, day: true, phones: 2 };
    const nums = (k) => ({ new: 6 * k, came: 48 * k, bills: 23 * k, makers: 14, amount: 1840000 * k, feet: 14820 * k, bores: 21 * k, first: 2 * k, first_new: 1 * k });
    const who = (i, o) => ({ user_id: `n${i}`, name: `Person ${i}`, email: `n${i}@example.com`, phone: `98000000${String(i).padStart(2, '0')}`, created_at: iso(-0.02), company_id: COMPANY.id, business: `Sample Rigs ${i}`, role: 'owner', color: 'blue', address: '', bills: 0, rates: false, details: false, ...o });
    MOCK.drillrig_admin_today = (b) => { spans.push(b.p_span); return { span: b.p_span, from: iso(0).slice(0, 10), to: iso(0).slice(0, 10), now: b.p_span === 'yesterday' ? { ...nums(0), makers: 0 } : nums(1), before: { ...nums(1), new: b.p_span === 'yesterday' ? 6 : 4, came: 51, amount: 1590000 },
        people: b.p_span === 'yesterday' ? [] : [who(1, { business: 'Example Borewells', color: 'green', address: '12, Main Road, Erode - 638001', bills: 1 }), who(2, { address: 'Salem', rates: true, phone: '' }),
            { ...who(3), company_id: null, business: null, role: null, name: null }, who(4, { role: 'manager', name: 'Kumar <b>K</b>' }), ...Array.from({ length: b.p_span === 'month' ? 60 : 1 }, (_, i) => who(i + 5, { business: 'A very long business name that never ends Borewells and Drilling Company Private Limited' }))],
        stopped: b.p_span === 'today' ? [{ company_id: COMPANY.id, business: 'Quiet Rigs', last_day: '2026-12-15', bills: 12, phone: '+919800000050' }] : [] }; };
    MOCK.drillrig_admin_today_more = (b) => ({ span: b.p_span, days: DAYS14.map((day, i) => ({ day, n: [3, 1, 4, 2, 6, 3, 5, 9, 4, 2, 7, 5, 4, 6][i] })), chittu: { people: 18, n: 64, voice: 21, miss: 5 } });
    MOCK.drillrig_admin_alerts = (b) => { if (b.p) { sets.push(b.p); Object.assign(set, b.p); } return set; };
    const wide = () => app(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('.pg *')].some((e) => { const q = e.getBoundingClientRect(); return q.width && q.right > innerWidth + 1 && getComputedStyle(e.parentElement).overflow !== 'hidden' && !e.closest('.fchips'); }));
    for (const w of [360, 411, 430]) { await p.setViewport({ width: w, height: 890, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }); await at('overview'); check(`Today fits at ${w}`, !(await wide()));
        check(`Today at ${w}: the first name in the list is not cut at the top`, await app(() => { const r = document.querySelector('.card.td-list .td-row'), c = r.closest('.td-list'); return r.getBoundingClientRect().top >= c.getBoundingClientRect().top - 0.5 && r.getBoundingClientRect().left >= c.getBoundingClientRect().left - 0.5; })); await shot(`phone-today-${w}`); }
    const t = await app(() => ({ h: document.querySelector('.pg-head').innerText, box: [...document.querySelectorAll('.td-box')].map((x) => x.innerText.replace(/\s+/g, ' ').trim()), rows: [...document.querySelectorAll('.td-row')].map((x) => x.innerText.replace(/\s+/g, ' ').trim()), tel: [...document.querySelectorAll('.td-call')].map((a) => a.getAttribute('href')),
        low: [...document.querySelectorAll('.td-chips button, .td-call, .td-row')].filter((x) => x.offsetHeight < 44).length, old: /See who|Newest users/.test(document.body.innerText), nine: !!document.querySelector('#dayMsg'), todo: /Waiting for you/.test(document.body.innerText), hero: document.querySelector('.td-hero').innerText.replace(/\s+/g, ' ').trim(), bars: document.querySelectorAll('.td-hbars i').length, on: document.querySelectorAll('.td-hbars i.on').length, ch: document.querySelector('.td-chittu')?.innerText.replace(/\s+/g, ' ').trim() }));
    check('Today: the day under the name, new users big with 14 bars, four numbers beside the time before', /^Today\s+\w+,? \d+ \w+/.test(t.h) && /^New users 6 2 more than yesterday/.test(t.hero) && t.bars === 14 && t.on === 1 && t.box.join('|') === 'Opened the app 48 yesterday 51|Bills made 23 by 14 businesses|Bill amount ₹18.4 L yesterday ₹15.9 L|Drilled 14,820 ft 21 bores', t);
    const came = await app(() => { const c = document.querySelector('.is-came'); const col = (e) => e && getComputedStyle(e).backgroundColor; return { bars: c.querySelectorAll('.sb-c').length, green: col(c.querySelector('.sb-c i:not(.nw)')), yellow: col(c.querySelector('.sb-c i.nw')), t: c.innerText.replace(/\s+/g, ' ').trim(), under: c.getBoundingClientRect().top > document.querySelector('.td-grid').getBoundingClientRect().bottom }; });
    check('Today: the yellow and green bars of 14 days, under the four boxes', came.bars === 14 && came.green === 'rgb(21, 128, 61)' && came.yellow === 'rgb(245, 158, 11)' && came.under && /^People who came, 14 days Open/.test(came.t) && /Came before New that day/.test(came.t), came);
    check('Today: Chittu in one card; a tap opens its page', t.ch === '18 people asked Chittu 64 questions 5 it could not answer', t.ch);
    check('Today: new people with the town and how far they came', t.rows[0] === 'Example Borewells Erode · made the first bill Call' && t.rows[1] === 'Sample Rigs 2 Salem · rates saved, no bill yet No mobile' && /^No business name yet n3@example\.com · signed in \d+ min ago Call$/.test(t.rows[2]) && t.rows[3] === 'Kumar <b>K</b> Staff of Sample Rigs 4 Call', t.rows);
    check('Today: who has no bill for 10 days', t.rows.at(-1) === 'Quiet Rigs 12 bills before, last on 15 Dec Call' && t.tel.at(-1) === 'tel:+919800000050', t.rows);
    check('Today: finger size; the older lists are not there twice; To do stays', !t.low && !t.old && !t.nine && t.todo, t);
    await app(() => document.querySelectorAll('.td-row')[2].click()); await wait(300);
    check('Today: no business yet: mail, number, a ready message', /n3@example\.com/.test(await app(() => document.querySelector('dialog[open]')?.innerText || ''))); await app(() => document.querySelector('dialog[open]').close()); await wait(200);
    await clickText('.td-chips button', 'Yesterday'); await wait(400);
    const y = await text(); check('Today: Yesterday', /New yesterday/.test(y) && /Nobody new/.test(y) && /6 less than the day before/.test(y) && !/No bill for 10 days/.test(y), y.slice(0, 500));
    await clickText('.td-chips button', 'Month'); await wait(400);
    const few = await app(() => document.querySelectorAll('.td-row').length); await clickText('.td-all', 'See all 64'); await wait(100);
    check('Today: a month of 64 new people: 4 first, then all', few === 4 && await app(() => document.querySelectorAll('.td-row').length) === 64 && /2 more than last month/.test(await text()), few);
    await app(() => { const b = [...document.querySelectorAll('.td-chips button')]; b[0].click(); b[1].click(); b[2].click(); }); await wait(500);
    check('Today: three quick taps: the last one is shown', await app(() => document.querySelector('.td-chips .on').textContent) === '7 days' && /New in 7 days/.test(await text()));
    await p.goto('about:blank'); await p.goto(`${BASE}/admin.html#tab=overview&to=stopped`, { waitUntil: 'networkidle0' }); await wait(700);
    check('the 9 PM message "stopped" opens Today at that list', await app(() => { const q = document.querySelector('#tdStopped').getBoundingClientRect(); return q.top > 0 && q.bottom < innerHeight; }));
    await at('alerts'); await shot('phone-my-messages');
    const m = await app(() => ({ h: document.querySelector('.pg-head').innerText.replace(/\s+/g, ' '), rows: [...document.querySelectorAll('.td-sw')].map((b) => `${b.querySelector('strong').textContent}:${b.getAttribute('aria-checked')}`), low: [...document.querySelectorAll('.td-sw, .td-foot .btn')].filter((b) => b.offsetHeight < 44).length }));
    check('My messages: nine switches, only "Every bill" is off', /My messages What comes to your phone/.test(m.h) && m.rows.join() === 'Payment to check:true,Help ticket:true,New user:true,First bill of a new user:true,App error:true,Play Store tester:true,Every bill:false,Day report at 9 PM:true,Quiet from 10 PM to 7 AM:true' && !m.low && !(await wide()), m);
    await app(() => { document.querySelector('[data-key=bill]').click(); document.querySelector('[data-key=bill]').click(); }); await wait(300); await app(() => document.querySelector('[data-key=day]').click()); await wait(300);
    check('My messages: a tap saves only that one; a double tap is one', JSON.stringify(sets) === '[{"bill":true},{"day":false}]' && await app(() => document.querySelector('[data-key=bill]').getAttribute('aria-checked')) === 'true', sets);
    await clickText('.td-foot .btn', 'Send now'); await wait(300); check('My messages: Send now says so', /Sent\. It shows on your phone/.test(await app(() => document.body.innerText)));
    await p.setViewport({ width: 1280, height: 860 }); await at('overview'); check('Today on a computer: the green card beside four boxes, then three lists in a row', !(await wide()) && await app(() => { const q = [...document.querySelectorAll('.td-box')].map((x) => x.getBoundingClientRect().top); const g = document.querySelector('.td-hero').getBoundingClientRect(); const l = ['.is-chittu', '.is-todo'].map((x) => Math.round(document.querySelector(x).getBoundingClientRect().top)); return q[0] === q[1] && q[2] > q[0] && Math.abs(g.top - q[0]) < 2 && l[0] === l[1]; })); await shot('desk-today');
}
// ---------- message to users ----------
await p.setViewport({ width: 411, height: 860, isMobile: true, hasTouch: true }); await at('tickets');
{
    const t = await text(); const n = () => app(() => document.querySelectorAll('.tk-row').length);
    check('tickets: numbers, open ones, the alert line; typed code is only text', /2 new, 1 looking, 6 done/.test(t) && /Open 3/.test(t) && await n() === 3 && /Not OK yet/.test(t) && /v2\.120\.0, iPhone/.test(t) && /Alert on your phone is on/.test(t) && /<b>bill<\/b>/.test(t), t);
    await shot('phone-tickets');
    await clickText('.tk-seg button', 'Idea'); check('tickets: Idea', await n() === 1); await clickText('.tk-seg button', 'Done'); check('tickets: Done', await n() === 1); await clickText('.tk-seg button', 'Open 3');
    await app(() => document.querySelector('.tk-row').click()); await wait(500);
    const d = await app(() => ({ t: document.querySelector('dialog[open]').innerText, a: [...document.querySelectorAll('dialog[open] a')].map((x) => decodeURIComponent(x.href)), wide: document.querySelector('dialog[open] .sh-body').scrollWidth > document.querySelector('dialog[open] .sh-body').clientWidth }));
    check('ticket: words, last page, app, bills, errors, WhatsApp, Call', /Raju Kumar, Owner/.test(d.t) && /Bills/.test(d.t) && /v2\.120\.0, Android/.test(d.t) && /12/.test(d.t) && /1 in 7 days/.test(d.t) && /wa\.me\/919876500009.*T-14/.test(d.a[0].replace(/\n/g, ' ')) && d.a[1] === 'tel:+919876500009' && !d.wide, d);
    await shot('phone-ticket'); await app(() => document.querySelector('.tk-ready').scrollIntoView({ block: 'center' })); const btnOf = (re) => app((s) => { const b = [...document.querySelectorAll('dialog[open] button')].find((x) => new RegExp(s).test(x.textContent)); b.click(); b.click(); }, re);
    const ready = () => app(() => ({ rows: [...document.querySelectorAll('.tk-rr')].map((x) => x.innerText.replace(/\s+/g, ' ').trim()), box: document.getElementById('tkAnswer').value })); const use = () => app(() => document.querySelector('.tk-rr .btn').click()); const own = (v) => app((v) => { const i = document.getElementById('tkAnswer'); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, v);
    const r0 = await ready(); check('ready answers: the topic already seen is told, another one is offered, nothing in the box yet', /Help seen\s+.*casing/i.test(d.t) && r0.rows.length === 1 && r0.rows[0] === 'Send a bill on WhatsApp 5 steps Use' && r0.box === '' && await app(() => { const r = document.querySelector('.tk-rr').getBoundingClientRect(), l = document.querySelector('.tk-ready').getBoundingClientRect(); return r.height >= 60 && l.height >= r.height; }), [r0, d.t]);
    await use(); const r1 = await ready(); check('ready answers: Use fills the box, nothing is sent', /^Thank you for telling us\. Please try this:\n1\. Save the bill\. [^\n]*\n[\s\S]*write here again\.$/.test(r1.box) && / Used$/.test(r1.rows[0]) && !tickCalls.length, r1); await shot('phone-ticket-used');
    await own(`Hello Raju,\n${r1.box}`); await use(); check('ready answers: a second tap takes it out, my own words stay', (await ready()).box === 'Hello Raju,', await ready());
    await own('x'.repeat(900)); await use(); await wait(150); check('ready answers: too long with my words: said so, nothing lost', (await ready()).box.length === 900 && /Too long/.test(await app(() => document.documentElement.innerText))); await own('');
    await btnOf('^Send answer$'); await wait(200); check('ticket: an empty answer does not go', !tickCalls.length);
    await app(() => { const i = document.getElementById('tkAnswer'); i.value = 'It is fixed now. Please open the app again.'; i.dispatchEvent(new Event('input', { bubbles: true })); });
    await btnOf('^Send answer$'); await wait(700);
    check('ticket: two taps send one answer, the box is empty after it', tickCalls.length === 1 && tickCalls[0][1].p_id === 14 && /fixed now/.test(tickCalls[0][1].p_text) && await app(() => document.getElementById('tkAnswer').value === ''), tickCalls);
    await btnOf('^Done$'); await wait(600); check('ticket: Done', tickCalls.length === 2 && tickCalls[1][1].p_state === 'done', tickCalls);
    await p.goBack(); await wait(400); check('ticket: phone Back closes it, the page stays', !(await app(() => !!document.querySelector('dialog[open]'))) && await app(() => location.hash) === '#tab=tickets');
}
{   // Chittu: how many people use it (0090)
    await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }); await at('chittu'); await shot('phone-chittu');
    const c = await text();
    check('Chittu: people, questions, voice, what they ask, what it could not answer', /18 people talked to Chittu\s+of the 49 who opened the app today/.test(c) && /64\s+questions\s+21\s+by voice\s+59\s+answered\s+6\s+first time/.test(c) && /Who has to pay\s+19\s+Diesel left\s+14/.test(c) && /Something else\s+2/.test(c) && /Could not answer, 5\s+How to do something\s+3 times, 2 people\s+Vehicle papers\s+2 times, 1 person/.test(c) && /English 31\s+Tamil 22\s+Hindi 6\s+Android 15 people\s+iPhone 3 people\s+Voice did not work, 2/.test(c), c);
    await clickText('.stack .seg button', '30 days'); await wait(300); check('Chittu: 30 days', /in 30 days/.test(await text()) && await app(() => document.querySelectorAll('.ct-days > div').length) === 14);
    await p.setViewport({ width: 1280, height: 860 }); await at('chittu'); await shot('desk-chittu'); check('Chittu fits on a computer', await app(() => document.documentElement.scrollWidth <= innerWidth + 1));
}
await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); await at('errors');
{
    const t = await app(() => ({ t: document.querySelector('.stack').parentElement.innerText, seg: document.querySelector('.stack .seg').innerText.replace(/\s+/g, ' '), low: [...document.querySelectorAll('.stack button')].filter((b) => b.offsetHeight < 40).map((b) => b.textContent) }));
    check('App errors: how the app is doing, on top', /Phones without a problem today\s+60 of 63\s+A week ago it was 47 of 56\./.test(t.t) && /Phones with a problem, day by day/.test(t.t), t.t);
    check('App errors: the most important first, in plain words, how bad, where it goes', /Most important first[\s\S]*The Money part did not start\s+After a tap on PDF, on Bills\s+Stopped\s+Came again after 2\.110\s+12 times on 3 phones, last [\s\S]*The phone had no space to save[\s\S]*Work lost\s+Once only[\s\S]*The page was wider than the phone[\s\S]*Look\s+Not seen for 3 days/.test(t.t) && t.seg === 'Open 3 Fixed 1 Closed 1' && !t.low.length, t);
    check('App errors: every part of the app has its state', /Every part of the app\s+Saving\s+All good\s+Sync between phones\s+All good[\s\S]*Phone messages\s+2 phones of 40 not reached\s+Payments\s+1 payment not matched\s+Buttons and pages\s+3 phones[\s\S]*Old versions\s+All good|4 phones behind/.test(t.t), t.t);
    check('App errors: what is fixed says how many have the new version, and the phone switch is there', /The PDF did not open\s+Fixed in v2\.148\.0, 3 of 5 have it\s+60%/.test(t.t) && /Tell me on my phone/.test(t.t), t.t);
    await p.screenshot({ path: `${OUT}/errors.png` });
    await clickText('.er-two .btn', 'See details'); await wait(300);
    const d = await app(() => document.querySelector('dialog[open]')?.innerText || '');
    check('App errors: one error, where and who', /main-p9ux88Y2\.js:1:23456/.test(d) && /Android, iPhone/.test(d) && /Raju Borewells/.test(d) && /Copy for fixing/.test(d), d);
    check('App errors: why, the steps before, how it repeats, which phones', /2 of 2 did the same just before \(Bills: PDF\)\./.test(d) && /Home: Bills\s+14 seconds before[\s\S]*Bills: Open bill, 2 taps[\s\S]*just before/.test(d) && /12 times on 3 phones in 14 days/.test(d) && /First came in\s+2\.108\.0/.test(d) && /Little free space\s+1 of 2/.test(d), d);
    check('App errors: the exact time and what they were doing, five first', /When, and what they were doing\s+(Today|Yesterday), \d+:\d\d:\d\d [ap]m\s+On Bills, 1 second after a tap on PDF\s+Android · v2\.111\.0 · Raju Borewells/i.test(d) && /Show all 6/.test(d) && /Last time\s+(Today|Yesterday), \d+:\d\d:\d\d/.test(d), d);
    check('App errors: the room it takes on our server', /This list takes 176 KB on our server\. All together: 62 MB of 500 MB\./.test(t.t), t.t.slice(-600));
    await p.screenshot({ path: `${OUT}/errors-one.png` });
    await app(() => [...document.querySelectorAll('dialog[open] button')].find((b) => /^Mark fixed/.test(b.textContent)).click()); await wait(100);
    check('App errors: Fixed asks once more', /Sure\?/.test(await app(() => document.querySelector('dialog[open]').innerText)));
    await app(() => [...document.querySelectorAll('dialog[open] button')].find((b) => /Sure/.test(b.textContent)).click()); await wait(400);
    check('App errors: then closes', !(await app(() => !!document.querySelector('dialog[open]'))));
    await clickText('.stack .seg button', 'Closed 1'); await wait(150);
    const c = await app(() => document.querySelector('.stack').innerText);
    check('App errors: closed ones stay in Closed for 30 days', /The app closed by itself\s+Fixed in v2\.136\.0, everyone has it\s+Done/.test(c), c);
    await app(() => document.querySelector('.stack .td-row').click()); await wait(300);
    check('App errors: a closed one says the page and version', /Sign-in page/.test(await app(() => document.querySelector('dialog[open]').innerText)) && /2\.136\.0/.test(await app(() => document.querySelector('dialog[open]').innerText)));
    await p.screenshot({ path: `${OUT}/errors-closed.png` });
    const undo = await app(() => { const b = [...document.querySelectorAll('dialog[open] button')].find((x) => /^Undo/.test(x.textContent)); const r = b?.getBoundingClientRect(); b?.click(); return { there: !!b, high: r?.height }; }); await wait(400);
    check('App errors: Undo puts it back and closes the popup', undo.there && undo.high >= 44 && !(await app(() => !!document.querySelector('dialog[open]'))), undo);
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
{   // Expense names (owner, 24 Dec 2026): names people typed; choose a picture, everyone gets it.
    await at('expnames');
    const rows = await app(() => [...document.querySelectorAll('.rw')].map((x) => x.innerText.replace(/\s+/g, ' ').trim()));
    check('expense names: without a picture first, ours (Food) not in the list, typed text stays text', rows.length === 2 && /Qwerty <b>x<\/b>/.test(rows[0]) && /4 businesses/.test(rows[0]) && /No picture yet/.test(rows[0]) && /zumba/.test(rows[1]), rows);
    await shot('expnames');
    let sent = null; const see = (q) => { if (/drillrig_admin_set_expense_pic/.test(q.url()) && q.method() === 'POST') sent = JSON.parse(q.postData()); };
    p.on('request', see);
    await app(() => document.querySelector('.rw').click()); await wait(300);
    const pics = await app(() => ({ n: document.querySelectorAll('.en-pics [data-pic]').length, svg: document.querySelectorAll('.en-pics svg').length, side: document.documentElement.scrollWidth - innerWidth })); await shot('expnames-pick');
    await app(() => document.querySelector('.en-pics [data-pic="x-cement"]').click()); await wait(500); p.off('request', see);
    check('expense names: every picture is drawn; a tap saves it and the popup closes', pics.n > 50 && pics.svg >= pics.n && pics.side <= 1 && sent?.p_pic === 'x-cement' && /^qwerty/.test(sent.p_name) && await app(() => !document.querySelector('dialog[open]')), { pics, sent });
}
{   // Services we use (owner's pick A, 30 Dec 2026): cards with the real logos, by mail, Edit, a copy to keep.
    await at('services');
    const s = () => app(() => ({ cards: [...document.querySelectorAll('.sv-card')].map((x) => x.dataset.id), logos: [...document.querySelectorAll('.sv-card img.sv-logo')].filter((i) => i.naturalWidth === 96).length, letter: document.querySelector('.sv-logo.is-letter')?.textContent, groups: document.querySelectorAll('.sv-g').length, next: document.querySelector('.sv-next')?.innerText.replace(/\s+/g, ' '), pills: [...document.querySelectorAll('.sv-by .cpn-pill')].map((x) => x.innerText.replace(/\s+/g, ' ')),
        low: [...document.querySelectorAll('.pg-new, .sv-card .btn, .sv-by button, .sv-foot button, .sv-find')].filter((x) => x.offsetHeight < 44).length, badge: document.querySelector('.tabs [data-tab=services] .tab-badge')?.textContent, tag: document.querySelectorAll('.sv-h b').length }));
    const a = await s(); await shot('services');
    check('services: every service with its real logo, in groups, the next date on top, one mail = one button', a.cards.length === 16 && a.logos === 15 && a.letter === 'O' && a.groups === 6 && /^Next date: .* Google Cloud, in (19|20|21) days: Press Upgrade/.test(a.next) && a.pills[0] === 'All 16' && a.pills[1] === 'owner.first@example.com 4' && a.pills.at(-1) === 'No mail yet 11' && !a.low && a.badge === '1' && !a.tag, a);
    await app(() => document.querySelectorAll('.sv-by .cpn-pill')[1].click()); await wait(100); const m1 = await s(); await app(() => document.querySelectorAll('.sv-by .cpn-pill')[0].click());
    await app(() => { const i = document.querySelector('.sv-find'); i.value = 'tts_key'; i.dispatchEvent(new Event('input')); }); const m2 = await s(); await app(() => { const i = document.querySelector('.sv-find'); i.value = ''; i.dispatchEvent(new Event('input')); });
    check('services: a mail shows only what is on it; the box finds also by the place of a key', m1.cards.join() === 'dynadot,github,google-sign-in,google-ai-studio' && m2.cards.join() === 'google-cloud', [m1.cards, m2.cards]);
    const calls = []; const see = (q) => { if (/drillrig_admin_service_/.test(q.url()) && q.method() === 'POST') calls.push([q.url().split('/').pop(), JSON.parse(q.postData())]); }; p.on('request', see);
    await app(() => document.querySelector('[data-id="supabase"] .sv-edit').click()); await wait(300); await shot('services-edit');
    const f = await app(() => { const b = document.querySelector('dialog[open] .sh-body'); return { logo: document.querySelector('dialog[open] .sh-head img.sv-logo')?.naturalWidth, side: b.scrollWidth - b.clientWidth, more: document.querySelector('.sv-more').open, quick: [...document.querySelectorAll('.sv-mails button')].map((x) => x.textContent), low: [...b.querySelectorAll('button, .sv-form > .sv-f input, summary')].filter((x) => x.offsetHeight < 44).length }; });
    await app(() => { document.querySelector('.sv-mails button').click(); document.querySelector('dialog[open] .btn.primary').click(); }); await wait(500);
    check('services: a mail used before is one tap; Save sends it and the popup closes', f.logo === 96 && f.side <= 1 && !f.more && f.quick.length === 2 && !f.low && calls[0][0] === 'drillrig_admin_service_save' && calls[0][1].p.id === 'supabase' && calls[0][1].p.mail === 'owner.first@example.com' && calls[0][1].p.next_on === '' && calls[0][1].p.name === 'Supabase' && await app(() => !document.querySelector('dialog[open]')), { f, calls });
    await clickText('.sv-foot .btn', 'Add a service'); await wait(300); const add = await app(() => ({ id: document.querySelector('dialog[open] input').dataset.f, more: document.querySelector('.sv-more').open, del: !!document.querySelector('.sv-go .bad') }));
    await app(() => document.querySelector('dialog[open] .sh-close:last-child').click()); await wait(200); p.off('request', see);
    check('services: adding starts with the name, everything open, no Delete', add.id === 'name' && add.more && !add.del && calls.length === 1, add);
}
{   // Festivals (owner, 25 Dec 2026): wishes that go by themselves; a day that moves needs a yes.
    const calls = []; const see = (q) => { if (/drillrig_admin_festival_/.test(q.url()) && q.method() === 'POST') calls.push([q.url().split('/').pop(), JSON.parse(q.postData())]); }; p.on('request', see);
    await at('overview'); check('festivals: a day to check is under Waiting for you', await app(() => /Festival days to check/.test(document.querySelector('.pg').innerText)));
    await at('festivals');
    const f = await app(() => ({ rows: [...document.querySelectorAll('.fs-row')].map((x) => x.innerText.replace(/\s+/g, ' ').trim()), low: [...document.querySelectorAll('.fs-row button')].filter((b) => b.getBoundingClientRect().height < 44).length, cut: [...document.querySelectorAll('.fs-open strong, .fs-open small')].filter((x) => x.scrollWidth > x.clientWidth + 1).length, sub: document.querySelector('.pg-sub').textContent, svg: document.querySelectorAll('.fs-row svg').length })); await shot('festivals');
    check('festivals: the list as in the canvas', f.rows.length === 13 && f.rows[0] === 'New Year 1 Jan' && /: is it right\?$/.test(f.rows[3]) && f.rows[4] === 'Ugadi Date to set' && /^Bakrid about .*, asks you 7 days before$/.test(f.rows[7]) && f.svg === 13 && !f.low && !f.cut && /9 AM by itself/.test(f.sub), f);
    const tapRow = (k) => app((k) => document.querySelector(`[data-key="${k}"] .fs-open`).click(), k);
    await app(() => document.querySelector('[data-key="mayday"] .fs-sw').click()); await wait(400); check('festivals: the switch turns one off', JSON.stringify(calls[0][1].p) === '{"key":"mayday","on":false}', calls);
    await tapRow('ramzan'); await wait(300); await shot('festivals-yes'); await app(() => document.getElementById('fsYes').click()); await wait(500);
    check('festivals: Yes sends the day that was on the screen and closes', calls[1][1].p.key === 'ramzan' && calls[1][1].p.ok === FESTS.rows[3].day && !('day' in calls[1][1].p) && await app(() => !document.querySelector('dialog[open]')), calls[1]);
    await tapRow('pongal'); await wait(300); check('festivals: no Yes button when the day never moves', await app(() => !document.getElementById('fsYes')));
    await app(() => { const i = document.getElementById('fsTitle'); i.value = 'x'; i.dispatchEvent(new Event('input')); document.getElementById('fsSave').click(); }); await wait(200);
    check('festivals: a wrong title is told, nothing is sent', calls.length === 2 && await app(() => /title/.test(document.querySelector('dialog[open] .nt-err').innerText)));
    await app(() => { const i = document.getElementById('fsTitle'); i.value = 'Pongal wishes <b>!'; i.dispatchEvent(new Event('input')); }); const look = await app(() => document.querySelector('dialog[open] .nt-look').innerText);
    await app(() => document.getElementById('fsTest').click()); await wait(700);
    check('festivals: Test saves the new words first, then sends only to me', /Pongal wishes <b>!/.test(look) && calls[2][1].p.title === 'Pongal wishes <b>!' && /festival_test/.test(calls[3][0]) && calls[3][1].p_key === 'pongal', calls.slice(2));
    await app(() => document.getElementById('festAdd').click()); await wait(300); await app((day) => { const s = (id, v, e) => { const i = document.getElementById(id); i.value = v; i.dispatchEvent(new Event(e)); }; s('fsName', 'Onam', 'input'); s('fsDay', day, 'change'); document.querySelector('[data-pic="f-lamp"]').click(); document.querySelector('dialog[open] [data-key="ask"]').click(); }, iso(30).slice(0, 10)); await shot('festivals-add');
    const side = await app(() => { const s = document.querySelector('dialog[open] .sh-body'); return s.scrollWidth - s.clientWidth; }); await app(() => document.getElementById('fsSave').click()); await wait(500); p.off('request', see);
    check('festivals: add one; the title is filled in from the name', JSON.stringify(calls[4][1].p) === JSON.stringify({ name: 'Onam', pic: 'f-lamp', ask: true, title: 'Happy Onam!', body: 'From DrillRig', refer: true, day: iso(30).slice(0, 10) }) && side <= 1, [calls[4], side]);
}
for (const w of [360, 411, 430]) { await p.setViewport({ width: w, height: 800, isMobile: true, hasTouch: true });
    for (const t of ['overview', 'menu', 'chittu', 'usage', 'steps', 'notices', 'errors', 'services', 'expnames', 'festivals', 'testers', 'tickets']) { await at(t); const o = await app(() => document.documentElement.scrollWidth - innerWidth); check(`${w} ${t} fits`, o <= 1, String(o)); } }
await p.setViewport({ width: 1440, height: 900 });
await at('overview');
const dk = await app(() => ({ rows: [...document.querySelectorAll('.tabs button')].filter((x) => x.offsetParent).length, logo: document.querySelector('.side-logo').naturalWidth, head: document.querySelector('header').offsetHeight, left: document.querySelector('.tabs').getBoundingClientRect().right, main: document.querySelector('.stack').getBoundingClientRect().left }));
check('computer: side menu with the DrillRig logo and all 21 pages, white words on green', await app(() => [...document.querySelectorAll('main > .tabs button.more')].every((b) => getComputedStyle(b).backgroundColor === 'rgba(0, 0, 0, 0)' || b.classList.contains('on'))) && dk.rows === 21 && dk.logo > 100 && dk.head === 0 && dk.main >= dk.left, dk);
await shot('desk-home');
for (const t of ['tickets', 'services', 'usage', 'steps', 'businesses', 'users', 'validity', 'coupons', 'referrals']) { await at(t); await shot(`desk-${t}`); }
{   // Something new while the page is open (0065): a card at once, the numbers of Today fresh, Open goes there.
    const news = []; const asked = [];
    MOCK.drillrig_admin_news = (b) => { asked.push(b.p_after ?? null); return { last: news.at(-1)?.id || 5, rows: b.p_after == null ? [] : news.filter((x) => x.id > b.p_after) }; };
    const look = async () => { await app(() => document.dispatchEvent(new Event('visibilitychange'))); await wait(700); };
    const card = () => app(() => { const c = document.querySelector('.nw-card'); const r = c.getBoundingClientRect(); return { on: !c.hidden, t: c.innerText.replace(/\s+/g, ' ').trim(), right: Math.round(innerWidth - r.right), bottom: Math.round(innerHeight - r.bottom), top: Math.round(r.top), w: Math.round(r.width) }; });
    await at('overview'); let c = await card();
    check('news: opening the page shows nothing old', !c.on && asked[0] === null, [c, asked]);
    news.push({ id: 6, kind: 'adm_user', at: new Date().toISOString(), data: { id: COMPANY.id, business: 'Sri Example Rigs', n: 6 } });
    await look(); c = await card();
    check('news: a new user comes as a card, bottom right on the computer', c.on && /^New: Sri Example Rigs 6th new user today\. ✕ Just now Open$/.test(c.t) && c.right === 24 && c.bottom === 24 && c.w === 380 && asked.at(-1) === 5, [c, asked]);
    await shot('desk-news');
    news.push({ id: 7, kind: 'adm_pay', at: new Date().toISOString(), data: { id: 9, amount: 900, business: 'Sri Example Rigs' } }, { id: 8, kind: 'something_later', at: new Date().toISOString(), data: {} });
    await look(); c = await card();
    check('news: a second one, and what this page does not know is left out', /^₹900 payment to check .* 2 new · just now Open$/.test(c.t), c);
    await app(() => document.querySelector('.nw-open').click()); await wait(600); c = await card();
    check('news: Open goes to the payment, the one before is next', await app(() => document.querySelector('.pg-head h1').textContent) === 'Payments' && /^New: Sri Example Rigs/.test(c.t), c);
    await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); await at('payments'); // a phone opens it fresh
    news.push({ id: 9, kind: 'adm_first', at: new Date().toISOString(), data: { id: COMPANY.id, business: 'Sri Example Rigs', minutes: 40 } });
    await look(); c = await card();
    check('news: on a phone it is on top', c.on && c.top < 120 && c.right === 10, c);
    await shot('phone-news');
    await app(() => document.querySelector('.nw-x').click()); check('news: × closes it', !(await card()).on);
    await p.setViewport({ width: 1440, height: 900 });
}
{   // Two quick taps on a slow signal: the first page answers last and must not cover the second.
    slowRpc = 'drillrig_admin_agents'; await at('overview'); await app(() => document.getElementById('refreshBtn').click()); await wait(300);
    await app(() => document.querySelector('.tabs [data-tab=agents]').click()); await wait(50); await app(() => document.querySelector('.tabs [data-tab=log]').click()); await wait(1700); slowRpc = '';
    const seen = await app(() => [document.querySelector('.pg-head h1').textContent, document.querySelector('.pg').innerText]);
    check('a slow page never covers the page opened after it', seen[0] === 'Admin log' && !/Murugan/.test(seen[1]), seen[1].slice(0, 200));
}
const vp = await app(() => document.querySelector('meta[name=viewport]').content + ' ' + getComputedStyle(document.body).overflowX);
check('admin page cannot zoom or slide sideways', /user-scalable=no/.test(vp) && / clip$/.test(vp), vp);
await shot('phone-tab-agents');
{ // more than 200 people: the server gives 200 at a time, the list goes on by itself (31 Dec 2026)
    const old = MOCK.drillrig_admin_users; const one = old[0]; const many = Array.from({ length: 405 }, (_, i) => ({ ...one, user_id: `many-${i}`, name: `Person ${i + 1}`, email: `m${i}@example.com` }));
    MOCK.drillrig_admin_users = (b) => many.slice(b.p_offset || 0, (b.p_offset || 0) + b.p_limit);
    await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); await at('users'); await wait(500);
    const t = await app(() => document.querySelector('.stack')?.parentElement.innerText || document.body.innerText);
    check('Users: all 405 are there, not only the first 200', /405/.test(t) && !/200 most recent|Loading the rest/.test(t), t.slice(0, 600));
    MOCK.drillrig_admin_users = old;
}
check('no page errors', !errors.length, errors);

await browser.close();
const passed = results.filter((r) => r.ok).length;
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.ok ? '' : `  -> ${r.detail}`}`);
console.log(`${passed}/${results.length} passed  (screenshots: ${OUT})`);
process.exit(passed === results.length ? 0 : 1);
