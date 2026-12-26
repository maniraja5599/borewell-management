// "The problem you had is fixed" (features/help/fixedNote.js, SQL 0069): once, behind the other popups, and gone after OK.
import { startHarness, wait } from './harness.mjs';
const { p, OUT, check, app, step, freshCompany, finish, popupProblems } = await startHarness('fixednote');
await freshCompany();
const note = () => app(() => [...document.querySelectorAll('.tt-sheet')].map((s) => s.innerText.replace(/\s+/g, ' ')).find((t) => /The problem you had is fixed/.test(t)) || '');
await step('F1 the note waits for an open popup, shows once, and fits every phone', async () => {
    await app(() => { localStorage.setItem('drillrig_fixed_note', '1'); const a = JSON.parse(localStorage.getItem('drillrig_access_v1') || 'null'); window.__a = a; });
    await app(() => window.boreBillApp.openHelp()); await wait(400);
    await app(() => window.__fixedNote()); await wait(400);
    check('F1 behind an open popup it waits', !(await note()));
    await app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('.is-close').click()); await wait(3600);
    check('F2 then it shows', /We found the reason, and it is corrected in this version\. OK Tell us if it comes again/.test(await note()), await note());
    for (const w of [360, 411, 430]) { await p.setViewport({ width: w, height: 800, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }); await wait(200); const x = await popupProblems(`fixed ${w}`); check(`F3 fits ${w}`, !x.length, x); }
    await p.screenshot({ path: `${OUT}/fixed.png` });
    await app(() => [...document.querySelectorAll('.tt-sheet .fx-tell')].pop().click()); await wait(500);
    check('F4 "Tell us" opens Help and support, and the note is gone for good', !(await note()) && await app(() => !localStorage.getItem('drillrig_fixed_note') && document.querySelectorAll('.tt-sheet').length === 1));
});
await finish();
