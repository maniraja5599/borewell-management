// A copied number with its country code: the box keeps only the number after the code (owner, 24 Dec 2026).
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/phonepaste.e2e.mjs                         (in another)
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish } = await startHarness('phonepaste');
const cdp = await p.target().createCDPSession();
/** Both ways a phone puts copied text in: the Paste menu, and the copied number offered above the keyboard. */
async function paste(id, text, how) {
    await app((id) => { const b = document.getElementById(id); b.value = ''; b.dispatchEvent(new Event('input', { bubbles: true })); b.focus(); }, id);
    if (how === 'menu') await app((id, text) => { const d = new DataTransfer(); d.setData('text/plain', text); const b = document.getElementById(id); return b.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, id, text);
    else await cdp.send('Input.insertText', { text });
    await wait(150);
    return app((id) => document.getElementById(id).value, id);
}
await freshCompany();
await step('P1 customer number', async () => {
    await app(() => { window.boreBillApp.openCustomerPopupModal({ fromBill: true }); }); await wait(700);
    for (const how of ['menu', 'keyboard']) {
        const v = await paste('crmCustPhone', '+91 98765 43210', how);
        check(`P1 ${how}: +91 is taken off, all 10 digits stay`, v === '9876543210', v);
        const v2 = await paste('crmCustPhone', '+971 50 123 4567', how);
        const cc = await app(() => document.getElementById('crmCustCountryCode').value);
        check(`P1b ${how}: a UAE number changes the country beside the box`, v2 === '501234567' && cc === '+971', { v2, cc });
        const v3 = await paste('crmCustPhone', '+91 98765 43210', how);
        const cc3 = await app(() => document.getElementById('crmCustCountryCode').value);
        check(`P1c ${how}: and back to India`, v3 === '9876543210' && cc3 === '+91', { v3, cc3 });
    }
    await p.screenshot({ path: `${OUT}/customer.png` });
});
await step('P2 every other phone box', async () => {
    await app(() => { // boxes as they are in the app: size 14, 16 and 17
        const w = document.createElement('div'); w.id = 'ppTest';
        w.innerHTML = [10, 14, 16, 17].map((n) => `<input type="tel" id="pp${n}" maxlength="${n}">`).join('') + '<input type="text" id="ppText">';
        document.body.prepend(w);
    });
    for (const n of [10, 14, 16, 17]) for (const how of ['menu', 'keyboard']) {
        const v = await paste(`pp${n}`, '+91 98765 43210', how);
        check(`P2 box of ${n}, ${how}`, v === '9876543210', v);
    }
    const t = await paste('ppText', '+91 98765 43210', 'keyboard');
    check('P2b a name or note box keeps the text as copied', t === '+91 98765 43210', t);
    const half = await paste('pp14', '98765', 'keyboard');
    check('P2c a part of a number is pasted as it is', half === '98765', half);
    await app(() => document.getElementById('ppTest').remove());
});
await step('P3 company phone boxes', async () => {
    await app(() => { window.boreBillApp.switchTab('tab-brand', false, false); window.boreBillApp.switchSettingsView('set-view-company'); }); await wait(700);
    await app(() => document.querySelector('.cp-row[data-row="contact"]').click()); await wait(500);
    check('P3 mobile', await paste('cpPhone1', '+91 98765 43210', 'menu') === '9876543210');
    const land = await paste('cpPhone2', '+91 4286 220011', 'menu');
    check('P3b landline gets its 0, no warning', land === '04286220011' && await app(() => document.querySelector('.cp-warn').hidden), land);
    await app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));
});
await step('P4 every form has the country code in front (owner, 25 Dec 2026)', async () => {
    const code = (id) => app((id) => document.getElementById(id)?.closest('.country-phone-input-group')?.querySelector('select')?.value || 'no code box', id);
    const click = (re) => app((src) => [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('button')].find((b) => new RegExp(src).test(b.innerText.trim()))?.click(), re.source);
    const both = async (name, id) => {
        const first = await code(id);
        const uae = [await paste(id, '+971 50 123 4567', 'menu'), await code(id)];
        const india = [await paste(id, '+91 98765 43210', 'keyboard'), await code(id)];
        check(`P4 ${name}: India first; +971 changes the country, +91 changes it back`, first === '+91' && uae.join() === '501234567,+971' && india.join() === '9876543210,+91', { first, uae, india });
        const fit = await app((id) => { const g = document.getElementById(id).closest('.country-phone-input-group'); const r = g.getBoundingClientRect(); const i = document.getElementById(id); return { out: r.right > innerWidth, wide: i.clientWidth, cut: i.scrollWidth > i.clientWidth + 1, h: Math.round(r.height) }; }, id);
        check(`P4 ${name}: the whole number is seen, big enough to tap`, !fit.out && !fit.cut && fit.wide >= 130 && fit.h >= 44, fit);
    };
    await p.setViewport({ width: 360, height: 780, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await app(() => window.boreBillApp.openDealers()); await wait(300); await click(/^Add dealer$/); await wait(300);
    await both('dealer', 'dlPhone');
    await app(() => { const n = document.getElementById('dlName'); n.value = 'Gulf Tools'; n.dispatchEvent(new Event('input', { bubbles: true })); });
    await paste('dlPhone', '00971 50 123 4567', 'menu'); await click(/^Save$/); await wait(400);
    const d = await app(() => window.boreBillApp.loadFromStorage('borebill_dealers', []).map((x) => x.phone));
    check('P4b saved with its country', d.join() === '+971501234567', d);
    await app(() => [...document.querySelectorAll('.lg-drow')].find((x) => /Gulf Tools/.test(x.innerText)).click()); await wait(300);
    const link = await app(() => document.querySelector('.tt-sheet a[href^="tel:"]')?.getAttribute('href'));
    check('P4c Call goes to that number', link === 'tel:+971501234567', link);
    await click(/^Edit details$/); await wait(300);
    check('P4d opened again: +971 and 501234567', await code('dlPhone') === '+971' && await app(() => document.getElementById('dlPhone').value) === '501234567');
    await app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));
    await app(() => window.boreBillApp.openQuickBill()); await wait(400); await both('first bill', 'fbPhone');
    await app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));
    await app(() => window.boreBillApp.openAgentsList?.()); await wait(300);
    check('P4e the usual country is still India after a number from another country', await app(() => window.boreBillApp.defaultCountryCode) === '+91');
});
await finish();
