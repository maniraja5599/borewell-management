// Customer place (owner, 21 Dec 2026): State + District typeahead for every customer, the last place
// is remembered (with Change), "+ Add full address" (optional pincode), offline GSTIN check, and the
// bill shows "Address:" and "Site: <place>, <district> Dt, <state>". Old bills stay as they were.
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/custplace.e2e.mjs                          (in another)
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish, popupProblems } = await startHarness('custplace');
const sugs = () => app(() => [...document.querySelectorAll('#pfSugs .pf-sug')].filter((b) => b.offsetParent).map((b) => b.textContent.trim()));
const val = (id) => app((id) => document.getElementById(id)?.value ?? null, id);
const squashed = () => app(() => [...document.querySelectorAll('#crmCustomerFormDrawer input, #crmCustomerFormDrawer textarea')]
    .filter((e) => e.offsetParent && e.type !== 'hidden').filter((e) => e.getBoundingClientRect().height < 36).map((e) => `${e.id}:${Math.round(e.getBoundingClientRect().height)}`));

await freshCompany();
await app(() => localStorage.removeItem('drillrig_last_place'));

await step('C1 new customer: state + district typeahead', async () => {
    await app(() => window.boreBillApp.openCustomerPopupModal({ fromBill: true })); await wait(400);
    check('C1 district waits for state', (await app(() => document.getElementById('crmCustDistrict').placeholder)) === 'Pick state first');
    await p.type('#crmCustName', 'Senthil'); await p.type('#crmCustPhone', '9876512345'); await p.type('#crmCustVillage', 'Pallipalayam');
    await p.click('#crmCustState'); await p.type('#crmCustState', 'tam'); await wait(200);
    const s1 = await sugs();
    check('C1a "tam" suggests Tamil Nadu first', s1[0] === 'Tamil Nadu', s1);
    await p.click('#pfSugs .pf-sug'); await wait(200);
    check('C1b state picked, district box focused', (await val('crmCustState')) === 'Tamil Nadu' && (await app(() => document.activeElement?.id)) === 'crmCustDistrict');
    await p.type('#crmCustDistrict', 'nam'); await wait(200);
    const s2 = await sugs();
    check('C1c "nam" suggests Namakkal (not Tiruvannamalai)', s2[0] === 'Namakkal' && !s2.includes('Tiruvannamalai'), s2);
    await p.click('#pfSugs .pf-sug'); await wait(200);
    check('C1d district picked', (await val('crmCustDistrict')) === 'Namakkal');
});

await step('C2 address + pincode + GSTIN check', async () => {
    await p.click('#pfAddAddrBtn'); await wait(150);
    await p.type('#crmCustAddress', '3/45, Kongu Nagar, near Murugan temple, Erode Main Road');
    await p.type('#crmCustPincode', '63a7303'); await wait(300); // the number pad has moved the popup up
    check('C2 pincode keeps digits only', (await val('crmCustPincode')) === '637303', await val('crmCustPincode'));
    await p.click('#pfAddGstBtn'); await wait(150);
    await p.type('#crmCustGst', '33abcde1234f1'); await wait(150);
    const bad = await app(() => document.getElementById('pfGstHint').textContent);
    check('C2a short GSTIN: says 15 letters', /15 letters/.test(bad) && /13/.test(bad), bad);
    await p.type('#crmCustGst', 'z7'); await wait(150);
    const ok = await app(() => document.getElementById('pfGstHint').textContent);
    check('C2b right GSTIN: "Looks right · Tamil Nadu (33)", upper case', /Looks right/.test(ok) && /Tamil Nadu \(33\)/.test(ok) && (await val('crmCustGst')) === '33ABCDE1234F1Z7', ok);
    for (const w of [360, 411, 430]) {
        await p.setViewport({ width: w, height: 800, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }); await wait(300);
        const sq = await squashed();
        check(`C2c ${w}px: no squashed boxes`, sq.length === 0, sq);
        const probs = await popupProblems(`Customer ${w}`);
        check(`C2d ${w}px: popup clean`, probs.length === 0, probs);
        await app(() => { document.querySelector('#crmCustomerFormDrawer .cust-popup-body').scrollTop = 9999; });
        await p.screenshot({ path: `${OUT}/custplace-${w}.png` });
    }
    await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }); await wait(200);
});

await step('C3 save: customer keeps the place', async () => {
    await p.click('#saveCrmCustomerBtn'); await wait(700);
    const c = await app(() => { const c = window.boreBillApp.customers.find((x) => x.name === 'Senthil'); return c && { state: c.state, district: c.district, address: c.address, pincode: c.pincode, gst: c.gstNumber }; });
    check('C3 customer record has state, district, address, pincode, GSTIN', c && c.state === 'Tamil Nadu' && c.district === 'Namakkal' && /Kongu Nagar/.test(c.address) && c.pincode === '637303' && c.gst === '33ABCDE1234F1Z7', c);
});

await step('C4 next new customer: same place with Change', async () => {
    await app(() => window.boreBillApp.openCustomerPopupModal({ fromBill: false })); await wait(400);
    const s = await app(() => ({ vis: document.getElementById('pfSummary').offsetParent !== null, t: document.getElementById('pfSummary').textContent.replace(/\s+/g, ' ').trim(), st: document.getElementById('crmCustState').value, addr: document.getElementById('crmCustAddress').value, gst: document.getElementById('crmCustGst').value }));
    check('C4 summary "Namakkal, Tamil Nadu · Same as last customer · Change"; address/GST empty', s.vis && /Namakkal, Tamil Nadu/.test(s.t) && /Same as last customer/.test(s.t) && /Change/.test(s.t) && s.st === 'Tamil Nadu' && !s.addr && !s.gst, s);
    await p.click('#pfChangeBtn'); await wait(200);
    check('C4a Change opens the state/district boxes', await app(() => document.getElementById('crmCustState').offsetParent !== null));
    await app(() => document.getElementById('closeCrmFormDrawerBtn').click()); await wait(300);
});

await step('C5 edit customer: fields filled in', async () => {
    await app(() => { const a = window.boreBillApp; a.openCustomerPopupModal({ editCust: a.customers.find((x) => x.name === 'Senthil') }); }); await wait(400);
    const e = await app(() => ({ t: document.getElementById('pfSummary').textContent, addr: document.getElementById('crmCustAddress').value, pin: document.getElementById('crmCustPincode').value, gst: document.getElementById('crmCustGst').value }));
    check('C5 edit shows saved place, address, pincode, GSTIN', /Saved for this customer/.test(e.t) && /Kongu Nagar/.test(e.addr) && e.pin === '637303' && e.gst === '33ABCDE1234F1Z7', e);
    await app(() => document.getElementById('closeCrmFormDrawerBtn').click()); await wait(300);
});

await step('C6 bill: Address + Site with district and state; saved bill keeps them', async () => {
    await app(() => { const a = window.boreBillApp; a.switchTab?.('tab-bill'); Object.assign(a.state, { totalDepth: 500, pvc7Length: 40 }); a.restoreRememberedSessionUI?.(); a.calculateAndRender(); a.syncProgressiveBillSections?.(); });
    await wait(500);
    await app(() => document.getElementById('openBillPreviewBtn').click()); await wait(1000);
    const r = await app(() => ({ addr: document.getElementById('rcptCustAddr')?.textContent, loc: document.getElementById('rcptCustLoc')?.textContent?.replace(/\u00a0/g, ' ') }));
    check('C6 live bill: Address with pincode, Site with "Namakkal Dt, Tamil Nadu"', /Kongu Nagar.*637303/.test(r.addr || '') && r.loc === 'Pallipalayam, Namakkal Dt, Tamil Nadu', r);
    await p.screenshot({ path: `${OUT}/custplace-bill.png` });
    await app(() => document.getElementById('saveBillHistoryBtn').click()); await wait(1000);
    const b = await app(() => { const b = window.boreBillApp.history[0]; return b && { addr: b.custAddress, d: b.custDistrict, s: b.custState, loc: b.custLocation }; });
    check('C6a saved bill copies address, district, state', b && /637303/.test(b.addr) && b.d === 'Namakkal' && b.s === 'Tamil Nadu', b);
    await app(() => { const a = window.boreBillApp; a.openBillDetailModal(a.history[0].id); }); await wait(800);
    const paper = await app(() => document.querySelector('.sbv-paper')?.textContent.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ') || '');
    check('C6b saved bill paper shows Address and Site with district + state', /Address:.*Kongu Nagar/.test(paper) && /Site:\s*Pallipalayam, Namakkal Dt, Tamil Nadu/.test(paper), paper.slice(0, 400));
    await p.screenshot({ path: `${OUT}/custplace-saved.png` });
    await app(() => window.boreBillApp.closeBillDetailModal()); await wait(300);
});

await step('C7 old bill without place fields: paper has no Address row, Site is just the place', async () => {
    const paper = await app(() => {
        const a = window.boreBillApp;
        const old = JSON.parse(JSON.stringify(a.history[0]));
        old.id = 'old-' + Date.now(); delete old.custAddress; delete old.custDistrict; delete old.custState;
        a.history.push(old);
        a.openBillDetailModal(old.id);
        const t = document.querySelector('.sbv-paper')?.textContent.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ') || '';
        a.closeBillDetailModal(); a.history.pop();
        return t;
    });
    check('C7 old bill unchanged (no Address, no district/state)', !/Address:/.test(paper) && /Site:\s*Pallipalayam/.test(paper) && !/Namakkal Dt/.test(paper), paper.slice(0, 400));
});

await finish();
