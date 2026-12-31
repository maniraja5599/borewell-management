// Profit & Loss in a phone-sized browser (owner, 31 Dec 2026): the same profit on Bills, in the Menu and on the page; the
// month adds up; bores, price check, the owner's pencil, what DrillRig has learned and its questions; a manager sees none.
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/pnl.e2e.mjs                                 (in another)
import { startHarness, wait } from './harness.mjs';
import { pnlSeed } from './pnlSeed.mjs';

const { p, OUT, check, app, step, freshCompany, finish } = await startHarness('pnl');
const pad = (n) => String(n).padStart(2, '0');
const d = new Date();
const T = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const R1 = '00000000-0000-4000-8000-00000000aa01';
const R2 = '00000000-0000-4000-8000-00000000aa02';
const S = pnlSeed(T, R1, R2);
const top = () => app(() => [...document.querySelectorAll('.tt-sheet')].pop()?.innerText || '');
const shut = async () => { for (let i = 0; i < 4 && await app(() => { const x = [...document.querySelectorAll('.tt-sheet .is-close')].pop(); x?.click(); return !!x; }); i++) await wait(250); };
const tab = async (i) => { await app((n) => [...document.querySelectorAll('.pl-tabs button')][n].click(), i); await wait(350); };
const num = (t) => { const m = String(t).replace(/,/g, '').match(/(−|-)?₹(\d+)/); return m ? (m[1] ? -1 : 1) * Number(m[2]) : NaN; };
/** Nothing cut or too wide, no "null" / "NaN" on the page. */
const clean = async (name) => {
    const bad = await app(() => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); const w = innerWidth; const t = s.innerText; return { words: (t.match(/null|undefined|NaN|Infinity|\[object/g) || []), wide: [...s.querySelectorAll('.tt-body *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && !e.classList.contains('sr-only') && !e.closest('svg') && (r.right > w + 1 || r.left < -1 || (e.scrollWidth > e.clientWidth + 2 && e.clientWidth > 0 && getComputedStyle(e).display !== 'inline')); }).slice(0, 3).map((e) => `${e.className} ${e.textContent.slice(0, 40)}`) }; });
    check(`${name}: nothing cut, no stray word`, !bad.words.length && !bad.wide.length, bad);
};
const access = (role, rigs = [R1, R2]) => app((role, rigs) => localStorage.setItem('drillrig_access_v1', JSON.stringify({ userId: 'u1', userName: 'Mani', companyId: 'c1', companyName: 'Sri Murugan Borewells', role, perms: {},
    rigs: rigs.map((id, i) => ({ id, name: `Rig ${i + 1}`, bill_prefix: i ? 'SN' : 'SM', is_default: !i, active: true, archived: false })), companies: [], invites: [], currentRigId: rigs[0], updatedAt: Date.now() })), role, rigs);
const reload = async () => { await p.reload({ waitUntil: 'networkidle0' }); await wait(900); };

await freshCompany();
await step('P0 nothing entered yet', async () => {
    await app(() => window.boreBillApp.switchTab('tab-history')); await wait(400);
    check('P0 no bills yet: no card of zeros on Bills', await app(() => !document.getElementById('historyTotalsStrip').offsetParent));
    await app(() => window.boreBillApp.openMoney()); await wait(400);
    check('P0b the month says so in one line', /No bill and no expense in/.test(await top()), await top());
    await tab(1); check('P0c bores too', /No bore of your own rig/.test(await top()), await top());
    await tab(2); check('P0d the price check works from day one', /You would (earn|lose)[\s\S]*Do not go below/.test(await top()), await top()); await clean('P0');
    await shut();
});
await access('owner'); await reload();
await app((S) => { const a = window.boreBillApp; a.history = S.bills; a.saveToStorage('borebill_history', S.bills); for (const k of ['cash', 'workers', 'attendance', 'stock']) a.saveToStorage(`borebill_${k}`, S[k]); }, S);
await wait(1500); // the phone writes 1,400 records one list after the other
await reload();

let month = 0;
await step('P1 one profit everywhere', async () => {
    await app(() => { window.boreBillApp.renderHistoryList(''); window.boreBillApp.switchTab('tab-history'); });
    await p.waitForFunction(() => { const l = document.getElementById('moneyLine'); return l && !l.hidden; }, { timeout: 8000 });
    const line = await app(() => document.getElementById('moneyLine').innerText);
    month = num(line);
    check('P1 Bills: the totals card ends with the profit of this month', /^[A-Z][a-z]+ (profit|loss)\s+about ₹[\d,]+$/.test(line.trim()), line);
    await app(() => window.boreBillApp.switchTab('tab-brand')); await wait(500);
    const tile = await app(() => { const b = [...document.querySelectorAll('.menu-tile')].find((x) => /^Profit & Loss/.test(x.innerText.trim())); return b ? { t: b.innerText, art: !!b.querySelector('svg') } : null; });
    check('P1b Menu: the tile Profit & Loss has the same number', tile?.art && Math.abs(num(tile.t)) === month, { tile, month });
    check('P1c "Coming soon" is gone', await app(() => !document.getElementById('comingSoonCard')));
    await app(() => [...document.querySelectorAll('.menu-tile')].find((x) => /^Profit & Loss/.test(x.innerText.trim())).click()); await wait(500);
    const h = await app(() => document.querySelector('.pl-hero').innerText);
    check('P1d the page: the same number, only the owner sees it', Math.abs(num(h)) === month && /Only the owner sees this/.test(await top()), h);
});
await step('P2 the month adds up', async () => {
    const x = await app(() => { const c = [...document.querySelectorAll('.pl-card')].find((e) => /^How it adds up/.test(e.innerText)); return [...c.querySelectorAll('li')].map((l) => [l.querySelector('b').textContent, l.querySelector('.pl-row > strong').textContent, l.classList.contains('is-sum')]); });
    const rows = x.map(([l, v, s]) => ({ l, v: num(v), s }));
    const add = rows.filter((r) => !r.s).reduce((t, r) => t + r.v, 0); const last = rows.at(-1);
    check('P2 every row together is the profit, to the rupee or two', Math.abs(add - last.v) <= rows.length, { add, last, rows });
    check('P2b diesel, pipes, bits, staff, food, agent and the rest of the month', ['Diesel', 'Casing pipes', 'Bit and hammer', 'Staff', 'Food', 'Agent', 'Bores earned'].every((l) => rows.some((r) => r.l === l)), rows.map((r) => r.l));
    await clean('P2'); await p.screenshot({ path: `${OUT}/month.png` });
});
await step('P3 each rig, the month before, money that moved', async () => {
    const all = num(await app(() => document.querySelector('.pl-hero strong').innerText));
    const each = await app(() => [...document.querySelectorAll('.pl-rigs button strong')].map((e) => e.textContent));
    check('P3 the rigs together are the whole (rounded)', each.length === 2 && Math.abs(each.reduce((t, v) => t + num(v), 0) - all) <= 1500, { each, all });
    await app(() => document.querySelectorAll('.pl-rigs button')[1].click()); await wait(300);
    check('P3b a tap on Rig 2 shows Rig 2', Math.abs(num(await app(() => document.querySelector('.pl-hero strong').innerText))) === Math.abs(num(each[1])) && !/Each rig/.test(await top()), each);
    await app(() => [...document.querySelectorAll('.pl-seg input, .tt-seg label')].find((x) => /All rigs/.test(x.textContent || ''))?.click()); await wait(300);
    const was = await app(() => document.querySelector('.pl-months strong').textContent);
    await app(() => document.querySelector('.pl-months button').click()); await wait(300);
    const now = await app(() => document.querySelector('.pl-months strong').textContent);
    check('P3c the arrow goes to the month before, and the bars mark it', was !== now && await app(() => document.querySelectorAll('.pl-bars [aria-pressed="true"]').length === 1), { was, now });
    await app(() => document.querySelectorAll('.pl-months button')[1].click()); await wait(300);
    await app(() => document.querySelector('.pl-paid summary').click()); await wait(200);
    const paid = await app(() => document.querySelector('.pl-paid').innerText);
    check('P3d money that moved: what was paid, by group', /Got ₹[\d,]+ · paid out ₹[\d,]+/.test(paid) && /Diesel\s*₹/.test(paid) && /Loan EMI|Food/.test(paid), paid);
});
await step('P4 bores', async () => {
    await tab(1);
    const n = await app(() => document.querySelectorAll('.pl-bore').length);
    check('P4 every bore with its feet, day and profit', n > 3 && /\d+ bores? (earned|lost) about/.test(await top()), n); await clean('P4');
    await app(() => [...document.querySelectorAll('.pl-chips button')].find((x) => x.textContent === 'Best first').click()); await wait(250);
    const v = (await app(() => [...document.querySelectorAll('.pl-bore .pl-bt strong')].map((e) => e.textContent))).map((t) => num(t.replace('+', '')));
    check('P4b Best first', v.every((x, i) => !i || v[i - 1] >= x), v.slice(0, 6));
    await p.screenshot({ path: `${OUT}/bores.png` });
});
let before = '';
await step('P5 one bore and the pencil', async () => {
    const id = await app(() => document.querySelector('.pl-bore').dataset.id);
    before = await app((id) => JSON.stringify(window.boreBillApp.history.find((b) => b.id === id)), id);
    await app(() => document.querySelector('.pl-bore').click()); await wait(400);
    const big = () => app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('.pl-hero strong').innerText);
    const was = num(await big());
    check('P5 about how much it earned, a range, every compressor hour', /Most likely between ₹|Most likely between −₹/.test(await top()) && /Every compressor hour (gave|cost) you/.test(await top()), (await top()).slice(0, 300)); await clean('P5');
    const cost = await app(() => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); s.querySelector('.pl-pen[data-g="food"]').click(); const v = document.getElementById('plFix').value; document.getElementById('plFix').value = String(Number(v) + 5000); return Number(v); });
    await clean('P5 pencil');
    await app(() => [...document.querySelectorAll('.pl-edit .tt-btn')].find((x) => /Save/.test(x.textContent)).click()); await wait(300);
    const t = await top();
    check('P5b ₹5,000 more for food = ₹5,000 less profit, and it says who changed it', Math.abs(was - num(await big()) - 5000) <= 500 && /Food\s*Changed by you/.test(t), { was, now: await big(), cost });
    check('P5c the bill itself did not change', before === await app((id) => JSON.stringify(window.boreBillApp.history.find((b) => b.id === id)), id));
    await shut(); await reload();
    await app(() => window.boreBillApp.openMoney({ tab: 'bores' })); await wait(700);
    await app((id) => { [...document.querySelectorAll('.pl-more')][0]?.click(); document.querySelector(`.pl-bore[data-id="${id}"]`).click(); }, id); await wait(400);
    check('P5d remembered after the app is opened again', /Food\s*Changed by you/.test(await top()), (await top()).slice(0, 700));
    await app(() => { [...document.querySelectorAll('.tt-sheet')].pop().querySelector('.pl-pen[data-g="food"]').click(); [...document.querySelectorAll('.pl-edit .tt-btn')].find((x) => /DrillRig/.test(x.textContent)).click(); }); await wait(300);
    check('P5e DrillRig\'s number brings the old one back', num(await big()) === was && !/Changed by you/.test(await top()), { was, now: await big() });
    await shut();
});
await step('P6 price check', async () => {
    await app(() => window.boreBillApp.openMoney({ tab: 'price' })); await wait(400);
    const at = async (v) => { await app((v) => { const i = document.getElementById('plTryrate'); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, v); await wait(150); return app(() => document.querySelector('.pl-hero').innerText); };
    const low = await at('20'); const high = await at('250');
    check('P6 ₹20 a foot loses and says the least to ask, ₹250 earns', /You would lose[\s\S]*Ask at least ₹\d+ a foot/.test(low) && /You would earn/.test(high), { low, high }); await clean('P6');
    const least = num(await app(() => document.querySelector('.pl-pair strong').textContent));
    const edge = await at(String(least));
    check('P6b at "Do not go below" nothing is lost', /You would earn/.test(edge) && num(edge) < 1500, { least, edge });
    await p.screenshot({ path: `${OUT}/price.png` }); await shut();
});
await step('P7 what it has learned, and its questions', async () => {
    await app(() => { const a = window.boreBillApp; const c = JSON.parse(JSON.stringify(a.loadFromStorage('borebill_cash', []))); const f = c.filter((e) => e.category === 'food').sort((x, y) => y.date.localeCompare(x.date))[1]; f.amount *= 10; window.__odd = [f.id, f.amount]; a.saveToStorage('borebill_cash', c); }); await wait(300);
    await app(() => window.boreBillApp.openMoney()); await wait(500);
    check('P7 the month says that something looks wrong', /One thing looks wrong or missing/.test(await top()), (await top()).slice(0, 400));
    await app(() => document.querySelector('.pl-link').click()); await wait(400);
    const t = await top();
    check('P7b one 0 too many is asked, one question at a time', /One 0 too many\?/.test(t) && await app(() => document.querySelectorAll('.pl-ask').length === 1), t.slice(0, 400));
    check('P7c litres an hour, speed, staff, food, wear, pipes: each with how sure', ['litres an hour', 'ft an hour', 'a working day', 'for every foot', 'a foot', 'Sure'].every((w) => t.includes(w)) && /How near was it\?/.test(t), t); await clean('P7');
    await p.screenshot({ path: `${OUT}/learned.png` });
    await app(() => [...document.querySelectorAll('.pl-ask .tt-btn')].find((x) => /^\s*Make it/.test(x.textContent)).click()); await wait(400);
    check('P7d "Make it ₹…" puts the entry right and the question goes', await app(() => window.boreBillApp.loadFromStorage('borebill_cash', []).find((e) => e.id === window.__odd[0]).amount * 10 === window.__odd[1]) && !/One 0 too many/.test(await top()), await app(() => window.__odd));
    await shut();
    await app(() => { const a = window.boreBillApp; const s = JSON.parse(JSON.stringify(a.loadFromStorage('borebill_stock', []))); s[0].cost1 *= 600; a.saveToStorage('borebill_stock', s); }); await wait(200);
    await app(() => window.boreBillApp.openMoney()); await wait(500);
    const loss = num(await app(() => document.querySelector('.pl-hero strong').innerText));
    await app(() => document.querySelector('.pl-link').click()); await wait(400);
    check('P7e the price of the whole load in the box of one pipe: asked, and the profit does not go mad', /Is this the price of one pipe\?/.test(await top()) && Math.abs(loss - month) < 150000, { loss, month, t: (await top()).slice(0, 300) });
    await shut(); { const left = await app(() => [...document.querySelectorAll('.tt-sheet h2')].map((e) => e.textContent)); check('P7f closed: nothing is left open', !left.length, left); }
    await app(() => { const a = window.boreBillApp; const s = JSON.parse(JSON.stringify(a.loadFromStorage('borebill_stock', []))); s[0].cost1 /= 600; a.saveToStorage('borebill_stock', s); }); await wait(200);
});
await step('P8 on the bill', async () => {
    const id = S.bills.at(-1).id;
    await shut(); await app((id) => window.boreBillApp.openBillDetailModal(id), id); await wait(600);
    const row = await app(() => document.getElementById('bdmProfitRow')?.innerText || '');
    check('P8 the popup of a saved bill has the profit', /(earned|lost) about ₹[\d,]+/.test(row), row);
    await p.screenshot({ path: `${OUT}/bill-popup.png` });
    await app(() => document.getElementById('bdmProfitRow').click()); await wait(400);
    check('P8b a tap opens the bore', /How we got there/.test(await top()), (await top()).slice(0, 200)); await shut();
    await app((id) => { window.boreBillApp.closeBillDetailModal(); window.boreBillApp.loadBillFromHistory(id, false, true); }, id); await wait(800);
    const after = await app(() => { window.boreBillApp.isBillSavedAndReadyToShare = true; window.boreBillApp.calculateAndRender(); const e = document.getElementById('profitAfterSave'); return e ? { t: e.innerText, one: document.querySelectorAll('#profitAfterSave').length === 1 } : null; });
    check('P8c under a saved bill: one line with the profit', after?.one && /(earned|lost) about ₹/.test(after.t), after);
});
await step('P9 small phone, one rig', async () => {
    await access('owner', [R1]); await reload();
    await p.setViewport({ width: 360, height: 760, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }); await wait(1200);
    await app(() => window.boreBillApp.openMoney()); await wait(600);
    check('P9 one rig: no rigs to choose', !/All rigs|Each rig/.test(await top()), (await top()).slice(0, 300)); await clean('P9 month');
    await tab(1); await clean('P9 bores'); await p.screenshot({ path: `${OUT}/bores360.png` });
    await tab(2); await clean('P9 price'); await p.screenshot({ path: `${OUT}/price360.png` });
    await app(() => { [...document.querySelectorAll('.pl-tabs button')][1].click(); document.querySelector('.pl-bore').click(); document.querySelector('.pl-pen').click(); }); await wait(500); await clean('P9 bore');
    await shut();
});
await step('P10 a manager', async () => {
    await access('manager'); await reload();
    await app(() => window.boreBillApp.switchTab('tab-history')); await wait(1500);
    const x = await app(() => { const l = document.getElementById('moneyLine'); const a = window.boreBillApp; a.openMoney(); a.openBillDetailModal(a.history[0]?.id); a.switchTab('tab-brand'); return { line: !!l && !l.hidden, row: !!document.getElementById('bdmProfitRow'), page: !!document.querySelector('.pl-tabs'), tile: [...document.querySelectorAll('.menu-tile')].some((e) => /Profit & Loss/.test(e.innerText)) }; });
    check('P10 a manager sees no profit anywhere', !x.line && !x.row && !x.page && !x.tile, x);
});
await finish();
