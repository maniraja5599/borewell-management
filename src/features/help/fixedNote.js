// "The problem you had is fixed" (owner, 26 Dec 2026; server: drillrig_my_fixed, SQL 0069): a person whose app could not save,
// or who had the same error 5 times, sees this once, when the version with the fix is on their phone. It waits for its turn.
import { getSupabase } from '../../cloud/auth.js';
import { APP_VERSION } from '../../config/version.js';
import { btn, el, openSheet } from '../../ui/sheet.js';
import { slot3d } from '../../ui/icons3d.js';
import { openSupport } from '../support/support.js';
import { popupBusy } from '../reminders/openReminders.js';

const KEY = 'drillrig_fixed_note'; // the server says it once: kept here until it was really seen
const read = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
const keep = (on) => { try { if (on) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch { /* ignore */ } };

function show() {
    keep(false);
    const sh = openSheet({ title: 'The problem you had is fixed', ic: 'wrench' });
    sh.body.replaceChildren(el('div', { class: 'fx-note' }, [slot3d('fx-pic', 'wrench', 56), el('p', { text: 'DrillRig did not work well on your phone. We found the reason, and it is corrected in this version.' })]),
        btn('OK', { kind: 'pri', cls: 'fx-ok', onclick: () => sh.close() }),
        btn('Tell us if it comes again', { cls: 'fx-tell', onclick: () => { sh.close(); openSupport(); } }));
}

let asked = false;
if (typeof window !== 'undefined') window.__fixedNote = () => checkFixedNote(); // e2e/fixednote.e2e.mjs
/** After the first sync of an opening. */
export async function checkFixedNote() {
    if (asked) return; asked = true;
    try {
        if (!read()) { const { data, error } = await (await getSupabase()).rpc('drillrig_my_fixed', { p_version: APP_VERSION }); if (error || data !== true) return; keep(true); }
    } catch { return; } // no signal: the next opening asks
    let tries = 0;
    const tick = () => { if (popupBusy() || window.__drillrigRemindersPending || window.__drillrigFinishPending) { if ((tries += 1) < 60) setTimeout(tick, 3000); return; } show(); };
    tick();
}
