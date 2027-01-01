// App lock in the iPhone app (1 Jan 2027): Face ID, Touch ID or the iPhone's passcode opens DrillRig. The lock itself is made by the
// app, not by the page (AppLock in DrillRigPlugin.swift), so nothing of the page shows before. Off until switched on.
import { btn, el, openSheet } from '../../ui/sheet.js';
import { inIosApp, lockState, lockSet } from '../../platform/iosApp.js';
import { slot3d } from '../../ui/icons3d.js';

let now = null; // { on, kind }
export const lockLine = () => (now ? `${now.on ? 'On' : 'Off'} · ${now.kind}` : 'Face ID or passcode');

export async function initAppLock(app) {
    if (!inIosApp()) return;
    app.openAppLock = () => openAppLock(app);
    try { now = await lockState(); app.renderMenuTiles?.(); } catch { /* an older app */ }
}

function openAppLock(app) {
    const sheet = openSheet({ title: 'App lock', sub: 'Only you can open DrillRig', ic: 'shield' });
    const draw = () => {
        const on = now?.on === true; const kind = now?.kind || 'Face ID';
        const b = btn(on ? 'Turn off' : `Turn on ${kind}`, { kind: on ? '' : 'pri', cls: 'tt-wide', onclick: async () => {
            b.disabled = true; sheet.say('');
            try { now = await lockSet(!on); } catch (e) { sheet.say(e?.message || 'Please try again.'); }
            draw(); app.renderMenuTiles?.();
        } });
        sheet.body.replaceChildren(el('div', { class: 'da-sure' }, [slot3d('da-ic', 'shield', 56), el('strong', { text: on ? `${kind} is on` : `${kind} is off` }),
            el('p', { class: 'da-p', text: on ? `DrillRig asks for ${kind} when you open it, and after 1 minute away.` : `Your bills and amounts stay hidden until ${kind} says it is you. Your iPhone's passcode works too.` })]), b);
    };
    draw();
}
