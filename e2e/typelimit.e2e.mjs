// How much a box takes (owner 29 Dec 2026): real typing with a computer keyboard.
//   npm run build && npx vite preview --port 4173, then node e2e/typelimit.e2e.mjs
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish } = await startHarness('typelimit');
const only = (id) => app((id) => { // the box alone, as the page has it: no form has to be opened for it
    const b = document.getElementById(id); const host = document.createElement('div');
    host.id = 'tlHost'; host.style.cssText = 'position:fixed;inset:0;z-index:999999;background:#fff;padding:40px';
    document.getElementById('tlHost')?.remove();
    const c = b.cloneNode(); c.id = 'tlBox'; c.value = ''; c.removeAttribute('inputmode'); c.type = b.type; host.append(c); document.body.append(host); c.focus();
}, id);
const val = () => app(() => document.getElementById('tlBox').value);
const toast = () => app(() => [...document.querySelectorAll('.toast, [class*="toast"]')].map((t) => t.innerText || '').join(' '));

await step('1 text and digits', async () => {
    await freshCompany();
    await only('custLocation'); await p.keyboard.type('a'.repeat(83)); await wait(200);
    check('1a the site takes 80 letters and says so', (await val()).length === 80 && /takes up to 80 letters/.test(await toast()), { n: (await val()).length, t: await toast() });
    await p.screenshot({ path: `${OUT}/toast.png` });
    await only('quickPvc7Rate'); await p.keyboard.type('123456789'); for (let i = 0; i < 30 && !/5 digits/.test(await toast()); i++) await wait(200); // the message before it goes first
    check('1b a rate takes 5 digits', (await val()) === '12345' && /takes up to 5 digits/.test(await toast()), { v: await val(), t: await toast() });
    await p.keyboard.press('Backspace'); check('1c and gets shorter again', (await val()) === '1234', await val());
    await app(() => { const b = document.getElementById('tlBox'); b.blur(); b.value = '87654321'; b.focus(); });
    await p.keyboard.press('End'); await p.keyboard.type('9'); const a = await val(); await p.keyboard.press('Backspace');
    check('1d an old number that is longer stays, and can only get shorter', a === '87654321' && (await val()) === '8765432', { a, b: await val() });
    await only('ratesItemNewRate'); await p.keyboard.type('94.50'); check('1e parts of a rupee', (await val()) === '94.50', await val());
    await app(() => document.getElementById('tlHost').remove());
});
await step('2 every box has an end', async () => {
    const bad = await app(() => [...document.querySelectorAll('input, textarea')].filter((b) => !b.readOnly && !['hidden', 'checkbox', 'radio', 'file', 'date', 'month', 'time', 'range', 'color', 'tel'].includes(b.type)
        && !(b.maxLength > 0) && !(Number(b.dataset.digits) > 0) && b.type !== 'number' && !/^(numeric|decimal)$/.test(b.inputMode) && !b.closest('.np-pad')).map((b) => b.id || b.className));
    check('2a no text box of the first page is without a limit', !bad.length, bad);
});
await finish();
