// Menu → Company profile (owner pick A, 23 Dec 2026): the short list, one popup per row, the logo popup.
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/company.e2e.mjs                             (in another)
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish, popupProblems } = await startHarness('company');
const top = `[...document.querySelectorAll('.tt-overlay')].pop()`;
const n = () => app(() => document.querySelectorAll('.tt-overlay').length);
const headSave = async () => { await app((ts) => eval(ts).querySelector('.tt-head-save').click(), top); await wait(450); };
const closeX = async () => { await app((ts) => eval(ts).querySelector('.is-close').click(), top); await wait(400); };
const setVal = (id, v) => app((i, x) => { const e = document.getElementById(i); e.value = x; e.dispatchEvent(new Event('input', { bubbles: true })); }, id, v);
const tap = async (key) => { await app((k) => document.querySelector(`.cp-row[data-row="${k}"]`).click(), key); await wait(400); };
const row = (key) => app((k) => document.querySelector(`.cp-row[data-row="${k}"]`).textContent.replace(/\s+/g, ' ').trim(), key);
const brand = () => app(() => { const b = window.boreBillApp.brand; return { ...b, saved: window.boreBillApp.loadFromStorage('borebill_brand', {}) }; });
const say = () => app((ts) => eval(ts).querySelector('.tt-msg').textContent, top);
const sizes = async (name, fn = () => popupProblems(name)) => {
    for (const w of [360, 411, 430]) {
        await p.setViewport({ width: w, height: 860, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); await wait(200);
        const probs = await fn();
        check(`${name} ${w}px clean`, probs.length === 0, probs);
        if (w === 411) await p.screenshot({ path: `${OUT}/${name.split(' ')[0]}.png` });
    }
    await p.setViewport({ width: 411, height: 860, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); await wait(150);
};

await freshCompany();
await p.reload({ waitUntil: 'networkidle0' }); await wait(700);

await step('L the list', async () => {
    await app(() => { window.boreBillApp.switchTab('tab-brand', false, false); window.boreBillApp.switchSettingsView('set-view-company'); }); await wait(500);
    const keys = await app(() => [...document.querySelectorAll('.cp-row')].map((x) => x.dataset.row).join(','));
    check('L1 rows: name, what you do, contact, numbers, gst, upi, note, see my bill', keys === 'name,work,contact,numbers,gst,upi,note,see', keys);
    check('L2 what is empty says Add', /Add$/.test(await row('gst')) && !/Add$/.test(await row('name')), [await row('gst'), await row('name')]);
    await sizes('L list', () => app(() => {
        const out = document.documentElement.scrollWidth > innerWidth + 1 ? ['page is wider than the phone'] : [];
        for (const r of document.querySelectorAll('.cp-row')) if (r.offsetHeight < 56 || r.getBoundingClientRect().right > innerWidth) out.push(r.dataset.row);
        for (const s of document.querySelectorAll('.cp-row strong')) if (s.scrollWidth > s.clientWidth + 1) out.push(`cut: ${s.textContent}`);
        return out;
    }));
});

await step('N name', async () => {
    await tap('name'); await sizes('N name');
    await setVal('cpName', '  '); await headSave();
    check('N1 an empty name is not saved', (await n()) === 1 && /Enter your business name/.test(await say()));
    await setVal('cpName', ' Kaveri   Borewells '); await setVal('cpSlogan', 'Deep bores'); await headSave();
    const b = await brand();
    check('N2 saved: page, bill and phone storage', (await n()) === 0 && b.companyName === 'Kaveri Borewells' && b.saved.companyName === 'Kaveri Borewells' && b.saved.tagline === 'Deep bores'
        && await app(() => document.getElementById('receiptCompanyName').textContent === 'Kaveri Borewells' && document.querySelector('.cp-hero h2').textContent === 'Kaveri Borewells' && /Kaveri/.test(document.getElementById('headerCompanyName').textContent)), b);
    await app(() => window.boreBillApp.switchTab('tab-home')); await wait(200);
    check('N3 changing the page keeps it', (await brand()).saved.companyName === 'Kaveri Borewells');
    await app(() => { window.boreBillApp.switchTab('tab-brand', false, false); window.boreBillApp.switchSettingsView('set-view-company'); }); await wait(300);
});

await step('C phone and address', async () => {
    await app(() => window.boreBillApp.saveCompany({ phones: '98427 12345, 04286 220011, 98653 22110' }));
    await tap('contact');
    const v = await app(() => [1, 2, 3].map((i) => document.getElementById(`cpPhone${i}`)?.value));
    check('C1 three saved numbers = three boxes, none lost', v.join('|') === '98427 12345|04286 220011|98653 22110', v);
    await sizes('C contact');
    await setVal('cpPhone3', '12345 67890'); await app(() => document.getElementById('cpPhone3').dispatchEvent(new Event('blur')));
    check('C2 a wrong number: said under the boxes', await app(() => /Check this number: 12345 67890/.test(document.querySelector('.cp-warn').textContent) && !document.querySelector('.cp-warn').hidden));
    await setVal('cpPhone3', ''); await setVal('cpAddress', '12, Main Road, Namakkal'); await setVal('cpWeb', 'www.kaveri.in'); await headSave();
    const b = await brand();
    check('C3 saved with +91, address and website on the bill', b.saved.phones === '+91 98427 12345, +91 04286 220011' && b.saved.address === '12, Main Road, Namakkal'
        && await app(() => /98427 12345/.test(document.getElementById('receiptCompanyPhone').textContent) && document.getElementById('rcptWebsiteText').textContent === 'www.kaveri.in'), b.saved);
    check('C4 the row shows it', /98427 12345, 04286 220011 · 12, Main Road/.test(await row('contact')), await row('contact'));
    await tap('contact'); await setVal('cpPhone1', '99999'); await closeX();
    check('C5 closing after a change asks first', await app(() => !!document.querySelector('.unsaved-overlay')));
    await app(() => [...document.querySelectorAll('.unsaved-overlay button')].find((x) => /don.t save|discard|leave/i.test(x.textContent)).click()); await wait(400);
    check('C6 not saved', (await n()) === 0 && /98427 12345/.test((await brand()).phones));
});

await step('B bill numbers', async () => {
    await tap('numbers');
    await setVal('cpPrefix', 'kb-'); await setVal('cpNextBill', '215'); await setVal('cpNextQuote', '131'); await wait(100);
    check('B1 the example line follows', await app(() => /KB-215/.test(document.querySelector('.cp-see').textContent) && /KB-Q131/.test(document.querySelector('.cp-see').textContent)));
    await sizes('B numbers');
    await setVal('cpNextBill', '0'); await headSave();
    check('B2 0 is not a bill number', (await n()) === 1 && /1 or more/.test(await say()));
    await setVal('cpNextBill', '215'); await headSave();
    const b = await brand();
    check('B3 saved; New Bill has the new number', b.saved.billPrefix === 'KB' && b.saved.nextBillSeq === 215 && b.saved.nextQuoteSeq === 131 && /KB-(Q131|215)/.test(await app(() => document.getElementById('billNoInput').value)), b.saved);
    check('B4 the row: Next bill KB-215 · quotation KB-Q131', /Next bill KB-215 · quotation KB-Q131/.test(await row('numbers')), await row('numbers'));
});

await step('G GST number', async () => {
    await tap('gst'); await sizes('G gst');
    await setVal('gstGateInput', '33abcde1234f1z'); check('G1 a wrong number cannot be saved', await app(() => document.querySelector('.gg-save').disabled));
    await setVal('gstGateInput', '33abcde1234f1z7'); await app(() => document.querySelector('.gg-save').click()); await wait(400);
    check('G2 saved and shown', (await brand()).saved.gstNumber === '33ABCDE1234F1Z7' && /33ABCDE1234F1Z7/.test(await row('gst')));
    await tap('gst'); await app((ts) => [...eval(ts).querySelectorAll('button')].find((x) => x.textContent.trim() === 'Remove').click(), top); await wait(400);
    check('G3 Remove: the row says Add again', (await brand()).saved.gstNumber === '' && /Add$/.test(await row('gst')));
});

await step('T note under the bill', async () => {
    await tap('note');
    await app(() => [...document.querySelectorAll('.cp-chips button')].find((x) => /for your business/.test(x.textContent)).click()); await wait(100);
    await sizes('T note');
    await app(() => document.querySelector('input[name="cpNoteDoc"][value="quote"]').click()); await wait(100);
    check('T1 the quotation has its own note, in English', await app(() => document.getElementById('cpNote').value === 'The final price can change with the soil, rock, depth and diesel price.'));
    await app(() => [...document.querySelectorAll('.cp-chips button')].find((x) => x.textContent === 'The same in Tamil').click()); await wait(100);
    check('T1a the Tamil note is one tap away', await app(() => /[\u0B80-\u0BFF]/.test(document.getElementById('cpNote').value) && [...document.querySelectorAll('.cp-chips .is-on')].map((x) => x.textContent).join() === 'The same in Tamil'));
    await sizes('T1b note');
    await setVal('cpNote', 'Rate can change\nwith the soil'); await headSave();
    const b = await brand();
    check('T2 both saved, on one line each', b.saved.finalBillTermsNote === 'Thank you for your business!' && b.saved.termsNote === 'Rate can change with the soil', b.saved);
    await tap('note'); await app(() => [...document.querySelectorAll('.cp-chips button')].find((x) => x.textContent === 'No note').click()); await headSave();
    check('T3 no note: nothing on the bill, the row says so', (await brand()).saved.finalBillTermsNote === '' && /No note/.test(await row('note')), await row('note'));
});

await step('P logo and See my bill', async () => {
    await app(() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#b45309'; x.fillRect(0, 0, 64, 64); window.boreBillApp.brand.logoDataUrl = c.toDataURL(); window.boreBillApp.applyBrandToUI(); }); await wait(200);
    await app(() => document.querySelector('.cp-logo').click()); await wait(400);
    await sizes('P logo');
    await app((ts) => [...eval(ts).querySelectorAll('button')].find((x) => /Remove the logo/.test(x.textContent)).click(), top); await wait(400);
    await app(() => document.getElementById('confirmDelActionBtn').click()); await wait(500);
    check('P1 Remove asks, then the logo is gone', (await brand()).logoDataUrl === '' && await app(() => /icon\.svg/.test(document.querySelector('.cp-logo img').getAttribute('src'))));
    await tap('see');
    check('P2 See my bill: the sample with this name', await app(() => /Kaveri Borewells/.test(document.getElementById('sampleBillSheet')?.textContent || '')));
    await p.screenshot({ path: `${OUT}/see.png` });
});

await finish();
