// Shared setup for the browser walkthroughs in e2e/. A phone-sized headless Chrome with all cloud
// traffic blocked, plus small helpers that drive the page like a user.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

function moveDay(day) {
    const Real = Date; const now = new Real(); const [y, m, d] = day.split('-').map(Number);
    const gap = new Real(y, m - 1, d, now.getHours(), now.getMinutes(), now.getSeconds()) - now;
    globalThis.Date = class Date extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + gap); } static now() { return Real.now() + gap; } };
}
if (process.env.E2E_DAY) moveDay(process.env.E2E_DAY); // the test's own days too
export const BASE = process.env.E2E_BASE || 'http://localhost:4173';
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function startHarness(label, { android = false } = {}) {
    const OUT = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), `drillrig-${label}-`));
    const DL = process.argv[3] || path.join(OUT, 'downloads');
    fs.mkdirSync(DL, { recursive: true });
    for (const f of fs.readdirSync(DL)) fs.unlinkSync(`${DL}/${f}`);

    const results = [];
    const check = (name, ok, detail = '') => results.push({ ok: !!ok, name, detail: typeof detail === 'string' ? detail : JSON.stringify(detail) });

    const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
    const p = await browser.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    p.on('console', (m) => { if (m.type() === 'error' && !/GSI|supabase|Failed to load resource/i.test(m.text())) errors.push('console: ' + m.text()); });
    p.on('dialog', async (d) => { errors.push('native dialog: ' + d.message()); await d.dismiss(); });
    // E2E_ANDROID=1: every suite as an Android phone (the page scrolls inside <body>, src/ui/pageScroll.js).
    if (android || process.env.E2E_ANDROID) await p.setUserAgent('Mozilla/5.0 (Linux; Android 15; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36');
    await p.setRequestInterception(true);
    // Cloud is blocked. A test can answer chosen server calls with fake data: rpcStub('drillrig_team', () => ({...})).
    const stubs = new Map();
    const rpcStub = (name, fn) => stubs.set(name, fn);
    p.on('request', (r) => {
        const m = /supabase\.co\/rest\/v1\/rpc\/([a-z_]+)/.exec(r.url());
        if (m && stubs.has(m[1])) {
            if (r.method() === 'OPTIONS') return r.respond({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST' } });
            let body = {};
            try { body = JSON.parse(r.postData() || '{}'); } catch { /* ignore */ }
            return r.respond({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(stubs.get(m[1])(body)) });
        }
        return /supabase\.co|accounts\.google\.com|googleusercontent\.com|wa\.me|api\.whatsapp/.test(r.url()) ? r.abort() : r.continue();
    });
    const cdp = await p.target().createCDPSession();
    await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL.replace(/\//g, '\\') });
    // Headless Chrome cannot show a share sheet: test the download path (the share path is checked separately).
    await p.evaluateOnNewDocument(() => { Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true, writable: true }); });
    // append(null) writes the word "null" on the screen (Home > Spent for a view-only person, found 23 Dec 2026): every suite fails on it.
    await p.evaluateOnNewDocument(() => {
        for (const C of [Element, Document, DocumentFragment]) for (const m of ['append', 'prepend', 'replaceChildren', 'before', 'after', 'replaceWith']) {
            const f = C.prototype[m]; if (!f) continue;
            C.prototype[m] = function guarded(...a) { if (a.some((x) => x === null || x === undefined)) console.error(`"null" written on the screen: ${m}() on ${this.id || this.className || this.nodeName} ${String(new Error().stack).split('\n')[2] || ''}`); return f.apply(this, a); };
        }
    });
    // E2E_DAY=2027-01-01: every suite as if today were that day (the hour stays), to try a new year or a month's end.
    if (process.env.E2E_DAY) await p.evaluateOnNewDocument(moveDay, process.env.E2E_DAY);
    // "Work details before the next bill" (v2.98.0) would stop most suites' second bill: only work.e2e tests it.
    await p.evaluateOnNewDocument(() => { window.__e2eNoWorkGate = true; });
    // Like most phones: this computer has "less motion" on, which hid a broken style file from every suite (25 Dec 2026).
    await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true });

    const app = (fn, ...args) => p.evaluate(fn, ...args);
    async function typeInto(id, value) {
        const visible = await app((id) => { const e = document.getElementById(id); return !!e && e.offsetParent !== null; }, id);
        if (visible) {
            await p.$eval(`#${id}`, (e) => { e.focus(); e.select?.(); });
            await p.$eval(`#${id}`, (e) => { e.value = ''; });
            await p.type(`#${id}`, String(value));
            await p.$eval(`#${id}`, (e) => e.dispatchEvent(new Event('change', { bubbles: true })));
            await p.$eval(`#${id}`, (e) => e.blur());
        } else {
            await app((id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, id, String(value));
        }
        return visible;
    }
    const clickId = (id) => app((id) => { const e = document.getElementById(id); if (!e) return false; e.click(); return true; }, id);
    const text = (id) => app((id) => document.getElementById(id)?.textContent.trim() || '', id);
    // E2E_STEPS=^B[12]: only these steps, so that a long suite can run in parts at the same time.
    const only = process.env.E2E_STEPS ? new RegExp(process.env.E2E_STEPS) : null;
    const step = async (name, fn) => { if (only && !only.test(name)) return; try { await fn(); } catch (e) { check(name, false, 'THREW: ' + e.message); } };
    /** Menu → tap a tile by its name ("Staff", "Expenses", "Stock" …). Returns the tile's text, or null when it is not there. */
    async function openTile(title) {
        await app(() => window.boreBillApp.switchTab('tab-brand', false, false));
        await wait(300);
        const t = await app((title) => {
            const b = [...document.querySelectorAll('#menuTiles .menu-tile')].find((x) => x.querySelector('strong')?.textContent.trim() === title);
            if (!b) return null;
            const txt = b.innerText.replace(/\s+/g, ' ').trim();
            b.click();
            return txt;
        }, title);
        await wait(400);
        return t;
    }
    /** What the popup on top says ('' = none open). */
    const topSheet = () => app(() => [...document.querySelectorAll('.tt-sheet')].pop()?.innerText || '');
    /** Close every open popup, the top one first; what was typed and not saved is left ("Don't save"). */
    async function closeSheets() {
        for (let i = 0; i < 8; i++) {
            const more = await app(() => { const b = document.querySelector('.unsaved-overlay .unsaved-discard') || [...document.querySelectorAll('.tt-sheet .is-close')].pop(); b?.click(); return Boolean(b); });
            if (!more) return;
            await wait(60);
        }
    }

    /** A brand-new company with no bills, no customers and the standard rates. */
    async function freshCompany() {
        await p.goto(`${BASE}/index.html`);
        await app(() => {
            localStorage.clear();
            localStorage.setItem('drillrig_setup_skipped', '1'); localStorage.setItem('drillrig_welcome_tour_done', '1'); localStorage.setItem('drillrig_whats_new_seen', '99.0.0');
            localStorage.setItem('drillrig_signin_gate_skip', '1'); // tests cannot sign in to Google
            localStorage.setItem('drillrig_open_reminders_off', '1'); localStorage.setItem('drillrig_home_start_off', '1'); // start on New Bill: only e2e/home tests Home on open
            // "Today's reminders" on open: only e2e/openrem tests it
            localStorage.setItem('drillrig_pwa_prompt_dismissed_at', String(Date.now()));
            localStorage.setItem('borebill_brand', JSON.stringify({ companyName: 'Sri Murugan Borewells', phones: '+91 9842712345', billPrefix: 'SM', nextBillSeq: 101, nextQuoteSeq: 101, upiId: 'murugan@okaxis', upiName: 'Sri Murugan Borewells', address: 'Namakkal' }));
        });
        await p.reload({ waitUntil: 'networkidle0' });
        await wait(800);
    }

    /**
     * The popup on top and the phone's keyboard (owner, 25 Dec 2026: "the popup stands in the middle and the page shows below").
     * 1. The phone says "small" with no keyboard there (an iPhone does): the popup stays where it was.
     * 2. A real keyboard: the popup and the dark layer still reach the bottom edge, its title and the box stay visible.
     */
    async function keyboardProblems(label = '', kb = 330) {
        return app(async (label, kb) => {
            const nap = (ms) => new Promise((r) => setTimeout(r, ms));
            const pops = [...document.querySelectorAll('.tm-overlay, .sw-overlay, .rig-sheet-overlay, .cust-popup-backdrop')].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
            const ov = pops.pop(); if (!ov || innerWidth > 559) return [];
            const sheet = ov.querySelector('.tt-sheet, .tm-sheet, .sw-card, .rig-sheet, .cust-popup-dialog'); if (!sheet) return [];
            const out = []; const H = innerHeight; const vv = visualViewport;
            const rect = (e) => e.getBoundingClientRect();
            const small = (on) => { if (on) Object.defineProperty(vv, 'height', { configurable: true, get: () => H - kb }); else delete vv.height; vv.dispatchEvent(new Event('resize')); };
            const was = document.activeElement; if (was && ov.contains(was) && was.matches('input, textarea, select')) { was.blur(); await nap(420); }
            for (let i = 0; i < 60 && sheet.querySelector('.toast-container'); i++) await nap(100); // a message that folds away makes the popup smaller by itself
            const bottom = rect(sheet).bottom; const top = rect(sheet).top;
            small(true); await nap(60);
            if (Math.abs(rect(sheet).bottom - bottom) > 1 || Math.abs(rect(sheet).top - top) > 1) out.push(`${label}: no keyboard, but the popup moved from ${Math.round(top)}-${Math.round(bottom)} to ${Math.round(rect(sheet).top)}-${Math.round(rect(sheet).bottom)}`);
            const box = [...sheet.querySelectorAll('input, textarea')].find((n) => /^(text|search|email|url|textarea)$/.test(n.type) && n.inputMode !== 'none' && !n.readOnly && !n.disabled && n.getClientRects().length);
            if (box) {
                box.focus({ preventScroll: true }); await nap(420);
                const o = rect(ov); const r = rect(sheet); const b = rect(box);
                if (o.top > 1 || o.bottom < H - 1) out.push(`${label}: keyboard open, the page is bright from ${Math.round(o.bottom)} of ${H}`);
                if (r.bottom < H - 1 && !/^(flex|flow)-start$/.test(getComputedStyle(ov).alignItems)) out.push(`${label}: keyboard open, the popup ends at ${Math.round(r.bottom)} of ${H}`);
                if (r.top < 0) out.push(`${label}: keyboard open, the popup's title is off the top (${Math.round(r.top)})`);
                if (b.bottom > H - kb + 1 || b.top < 0) out.push(`${label}: keyboard open, the box is at ${Math.round(b.top)}-${Math.round(b.bottom)}, visible till ${H - kb}`);
                box.blur(); await nap(420);
            }
            small(false); await nap(60);
            if (document.documentElement.classList.contains('kb-fit')) out.push(`${label}: still fitted after the keyboard`);
            return out;
        }, label, kb);
    }

    /**
     * Popup check (owner, 13 Dec 2026: "no button or box may sit on top of another in any popup").
     * In the topmost popup, every visible button / box is scrolled into view and must be the thing
     * a finger hits at its centre (nothing on top of it: other button, bar, toast …), must not
     * overlap a sibling control, and must not stick out past the popup's sides.
     */
    async function popupProblems(label = '') {
        return app((label) => {
            const pops = [...document.querySelectorAll('.tt-overlay, .tm-overlay, [id$="ModalOverlay"]:not([hidden]), .modal-overlay, .unsaved-overlay, [role="dialog"]')]
                .filter((e) => e.offsetParent !== null || getComputedStyle(e).position === 'fixed')
                .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).display !== 'none'; });
            if (!pops.length) return [`${label}: no popup open`];
            const pop = pops[pops.length - 1];
            const box = (pop.querySelector('[role="dialog"], .tt-sheet, .modal, .modal-content, .bottom-sheet') || pop).getBoundingClientRect();
            const sel = 'button, input:not([type=hidden]):not([type=radio]):not([type=checkbox]), select, textarea, a[href], [role="button"]';
            const vis = (e) => { if (e.checkVisibility && !e.checkVisibility()) return false; /* inside a closed Settings box */ const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 2 && r.height > 2 && cs.visibility !== 'hidden' && cs.opacity !== '0' && e.closest('[hidden]') === null && e.offsetParent !== null; };
            const ctrls = [...pop.querySelectorAll(sel)].filter(vis).filter((e) => !e.closest('label')?.querySelector('input[type=radio], input[type=checkbox]') || e.matches('button, input, select, textarea'));
            const out = [];
            const name = (e) => (e.getAttribute('aria-label') || e.textContent || e.placeholder || e.id || e.className || e.tagName).toString().replace(/\s+/g, ' ').trim().slice(0, 40) || e.tagName;
            const vw = innerWidth;
            const scroller = (e) => { let p = e.parentElement; while (p && p !== document.body) { const o = getComputedStyle(p).overflowY; if ((o === 'auto' || o === 'scroll') && p.scrollHeight > p.clientHeight) return p; p = p.parentElement; } return null; };
            const pinned = (e) => { let p = e; while (p && p !== pop) { const ps = getComputedStyle(p).position; if (ps === 'sticky' || ps === 'fixed') return true; p = p.parentElement; } return false; };
            for (const c of ctrls) {
                c.scrollIntoView({ block: 'center', inline: 'nearest' });
                const r = c.getBoundingClientRect();
                if (r.left < box.left - 1 || r.right > box.right + 1 || r.right > vw + 1) {
                    // inside a sideways-scrolling strip is fine
                    let p = c.parentElement, scrolls = false;
                    while (p && p !== pop) { const o = getComputedStyle(p).overflowX; if ((o === 'auto' || o === 'scroll') && p.scrollWidth > p.clientWidth) { scrolls = true; break; } p = p.parentElement; }
                    if (!scrolls) out.push(`${label}: "${name(c)}" sticks out of the popup (${Math.round(r.left)}–${Math.round(r.right)} of ${Math.round(box.left)}–${Math.round(box.right)})`);
                }
                const x = Math.min(Math.max(r.left + r.width / 2, 1), vw - 1), y = Math.min(Math.max(r.top + r.height / 2, 1), innerHeight - 1);
                if (r.bottom < 0 || r.top > innerHeight) continue;
                const hit = document.elementFromPoint(x, y);
                if (hit && hit !== c && !c.contains(hit) && !hit.contains(c) && !(c.labels && [...c.labels].some((l) => l.contains(hit)))) {
                    out.push(`${label}: "${name(c)}" is covered by "${name(hit.closest(sel) || hit)}"`);
                }
            }
            // Scrolled right to the end (and to the top): a box that stays under a pinned bar / head
            // can never be seen whole.
            const scs = [...new Set(ctrls.map(scroller).filter(Boolean))];
            for (const end of [true, false]) {
                scs.forEach((sc) => { sc.scrollTop = end ? sc.scrollHeight : 0; });
                for (const c of ctrls) {
                    if (pinned(c)) continue;
                    const sc = scroller(c);
                    if (!sc) continue;
                    const r = c.getBoundingClientRect(), sr = sc.getBoundingClientRect();
                    const edgeOk = end ? r.bottom > sr.bottom - 120 : r.top < sr.top + 120; // only the last / first rows
                    if (!edgeOk || r.bottom > innerHeight || r.top < 0) continue;
                    for (const yy of [r.top + 3, r.bottom - 3]) {
                        const hit = document.elementFromPoint(Math.min(r.left + r.width / 2, vw - 1), yy);
                        if (!hit || hit === c || c.contains(hit) || hit.contains(c)) continue;
                        if (pinned(hit) || !sc.contains(hit)) { out.push(`${label}: "${name(c)}" stays under "${name(hit.closest(sel) || hit)}" when scrolled to the ${end ? 'end' : 'top'}`); break; }
                    }
                }
            }
            for (let i = 0; i < ctrls.length; i++) for (let j = i + 1; j < ctrls.length; j++) {
                const a = ctrls[i], b = ctrls[j];
                if (a.contains(b) || b.contains(a)) continue;
                if (scroller(a) !== scroller(b) || pinned(a) || pinned(b)) continue; // a sticky head over scrolled rows is fine
                const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
                const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left), h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
                if (w > 3 && h > 3) out.push(`${label}: "${name(a)}" and "${name(b)}" overlap (${Math.round(w)}×${Math.round(h)})`);
            }
            return [...new Set(out)];
        }, label);
    }

    /**
     * A message while a popup is open (owner, 24 Dec 2026: the bar lay on "Download"). On the popup on top: the message
     * is seen, right under the title, on no button or box; what stands in the list does not move; afterwards everything
     * is back where it was. moves: a popup that hangs from the top of the screen makes room downwards.
     */
    async function messageProblems(label = '', { moves = false } = {}) {
        return app(async (label, moves) => {
            const nap = (ms) => new Promise((r) => setTimeout(r, ms));
            const a = window.boreBillApp, out = [];
            const layer = (n) => Number(getComputedStyle(n).zIndex) || 0;
            const pop = [...document.querySelectorAll('.tm-overlay, .sw-overlay, .rig-sheet-overlay, .cust-popup-backdrop, .bpp-overlay, .dup-bill-overlay, .logo-crop-overlay, .unsaved-overlay, .rw-backdrop')]
                .filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden').reduce((t, e) => (!t || layer(e) >= layer(t) ? e : t), null);
            if (!pop) return [`${label}: no popup open`];
            const old = () => document.querySelector('.toast-msg');
            for (let i = 0; i < 80 && (a._toastShowing || old()); i++) { a._toastQueue = []; a._toastTiming?.finish(); document.querySelector('.toast-undo-bar')?.remove(); await nap(50); }
            await nap(80);
            const name = (e) => (e.getAttribute('aria-label') || e.innerText || e.placeholder || e.id || e.tagName).replace(/\s+/g, ' ').trim().slice(0, 30);
            const head = pop.querySelector('.tt-head, .cust-popup-head, .cdm2-head, .bpp-head, .rw-head, .dup-bill-head, .lc-head, .ob-sheet-head') || pop.querySelector('h2, h3, h4');
            // The part of it that is on screen: cut by every box around it that scrolls or hides.
            const seen = (e) => {
                const r = e.getBoundingClientRect(); const q = { l: r.left, r: r.right, t: r.top, b: r.bottom, y: r.top };
                for (let n = e.parentElement; n && n !== document.body; n = n.parentElement) {
                    if (getComputedStyle(n).overflowY === 'visible') continue;
                    const c = n.getBoundingClientRect(), under = n === row?.parentElement ? row.getBoundingClientRect().bottom : -1; // scrolled away under the row
                    q.t = Math.max(q.t, under); q.l = Math.max(q.l, c.left); q.r = Math.min(q.r, c.right); q.t = Math.max(q.t, c.top); q.b = Math.min(q.b, c.bottom);
                }
                return q.r - q.l > 3 && q.b - q.t > 3 ? q : null;
            };
            const places = () => new Map([...pop.querySelectorAll('button, input:not([type=hidden]):not([type=radio]):not([type=checkbox]), select, textarea, a[href], label, [role="button"]')]
                .filter((e) => !e.closest('.toast-container') && (!e.checkVisibility || e.checkVisibility())).map((e) => [e, seen(e)]).filter(([, q]) => q));
            // A search box that stays on top of its list goes with the top of the list.
            const pinned = (e) => { for (let n = e; n && n !== pop; n = n.parentElement) if (getComputedStyle(n).position === 'sticky') return true; return false; };
            let row = null;
            const before = places();
            a.showToast(`A message on this popup, long enough to need two lines on a phone · ${Math.round(performance.now())}`);
            await nap(340);
            const t = [...document.querySelectorAll('.toast-msg')].pop(), b = t?.getBoundingClientRect();
            if (!b?.height) return [`${label}: the message did not come`];
            const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
            if (!t.contains(hit)) out.push(`${label}: the message is behind "${hit?.className || hit?.nodeName}"`);
            if (b.left < 0 || b.right > innerWidth + 1 || b.top < 0 || b.bottom > innerHeight + 1) out.push(`${label}: the message sticks out of the screen`);
            if (!pop.contains(t)) out.push(`${label}: the message is not in the popup`);
            else if (head && b.top < head.getBoundingClientRect().bottom - 1) out.push(`${label}: the message is not under the title`);
            if (pop.contains(t) && getComputedStyle(t.parentElement.parentElement).overflowY !== 'visible' && t.parentElement.parentElement.scrollTop > 0) row = t.parentElement;
            // A card in the middle of a wide screen goes up for the row; when it fills the screen it cannot go up all the way.
            const card = [...pop.children].find((c) => c.contains(t));
            const slack = innerWidth >= 640 && card && card.getBoundingClientRect().top < 10 ? t.parentElement.offsetHeight / 2 + 12 : 1.5;
            const now = places(); row = null;
            for (const [e, q] of now) if (q.l < b.right - 2 && q.r > b.left + 2 && q.t < b.bottom - 2 && q.b > b.top + 2) out.push(`${label}: the message lies on "${name(e)}"`);
            if (!moves) for (const [e, q] of before) { const n = now.get(e); if (n && !head?.contains(e) && !pinned(e) && Math.abs(n.y - q.y) > slack) { out.push(`${label}: "${name(e)}" moves ${Math.round(n.y - q.y)} px`); break; } }
            a._toastTiming?.finish(); await nap(420);
            const after = places();
            for (const [e, q] of before) { const n = after.get(e); if (n && Math.abs(n.y - q.y) > 1.5) { out.push(`${label}: "${name(e)}" stays ${Math.round(n.y - q.y)} px away after the message`); break; } }
            if (document.getElementById('toastContainer')?.parentElement !== document.body) out.push(`${label}: the message box did not go back to the page`);
            return out;
        }, label, moves);
    }

    async function finish() {
        check('no page errors / native dialogs', errors.length === 0, errors);
        const pass = results.filter((r) => r.ok).length;
        for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.ok ? '' : `  →  ${r.detail}`}`);
        console.log(`\n${pass}/${results.length} passed  (screenshots: ${OUT})`);
        await browser.close();
        process.exitCode = pass === results.length ? 0 : 1;
    }

    return { p, OUT, DL, check, app, typeInto, clickId, text, step, freshCompany, finish, rpcStub, popupProblems, keyboardProblems, messageProblems, openTile, topSheet, closeSheets };
}
