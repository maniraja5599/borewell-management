// The attendance reminder's row (Staff page), its popup (on / off and the hour) and its card for the 🔔 page.
// Logic and the reason: attendRemind.js. The hour is changed only here; Phone alerts opens the same popup.
import { STORAGE_KEYS } from '../../data/storage.js';
import { can, isViewer, onAccessChange } from '../../cloud/access.js';
import { el, btn, openSheet } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { lineBox, lineBtn, lineRow, lineSwitch } from '../../ui/lineRow.js';
import { allowed, hourText, phoneAlertsOn, supported, turnOn } from '../reminders/phoneReminders.js';
import { openAttendance, readAttendance } from './attendanceUI.js';
import { daySummary, isActive } from './attendanceMath.js';
import { readWorkers } from './workersUI.js';
import { todayYmd } from './workersMath.js';
import { ATTEND_HOURS, attendDue, attendRow, readReminder, saveReminder } from './attendRemind.js';

const mayMark = () => can('workers') && !isViewer();

/** "Attendance reminder · Every day at 7 PM [Change]" */
export function attendRemindRow(app) {
    const s = readReminder();
    return lineRow({
        art: 'calendar-check', title: 'Attendance reminder', sub: s.on ? `Every day at ${hourText(s.hour)}` : 'Off. Choose your time', cls: 'at-remind',
        end: lineBtn(s.on ? 'Change' : 'Set time', () => openAttendRemind(app))
    });
}

export function openAttendRemind(app) {
    if (!mayMark()) return null;
    const sheet = openSheet({ title: 'Attendance reminder', ic: 'calendar-check' });
    const set = (x) => { if (!saveReminder({ ...readReminder(), ...x })) sheet.say('Could not save on this phone.'); render(); };
    function render() {
        const s = readReminder();
        const own = !ATTEND_HOURS.includes(s.hour);
        const pickHour = el('select', { id: 'atHour', class: s.on && own ? 'is-on' : '' }, [
            ...(s.on && own ? [] : [el('option', { value: '', text: 'Choose' })]), ...Array.from({ length: 24 }, (_, h) => el('option', { value: String(h), text: hourText(h) }))
        ]);
        pickHour.value = s.on && own ? String(s.hour) : '';
        pickHour.addEventListener('change', () => { if (pickHour.value !== '') set({ on: true, hour: Number(pickHour.value) }); });
        sheet.setSub(s.on ? `Every day at ${hourText(s.hour)}` : 'Off on this phone');
        const phone = !s.on || !allowed() ? null // phone messages: the owner and managers
            : phoneAlertsOn() ? el('p', { class: 'tt-note' }, [icon('bell'), el('span', { text: `A phone message comes at ${hourText(s.hour)}, also when DrillRig is closed.` })])
                : supported() ? btn('Send it to my phone too', { ic: 'bell', cls: 'tt-wide at-phone', onclick: async () => { try { await turnOn(app); window.dispatchEvent(new CustomEvent('drillrig:phone-reminders')); render(); sheet.say('Turned on. The message comes also when DrillRig is closed.', true); } catch (e) { sheet.say(e.message); } } })
                    : el('p', { class: 'tt-note' }, [icon('info'), el('span', { text: 'It shows when you open DrillRig. For a phone message on iPhone, add DrillRig to the home screen.' })]);
        sheet.body.replaceChildren(...[
            lineBox([lineRow({ art: 'calendar-check', title: 'Remind me every day', sub: 'Only when somebody is not marked', end: lineSwitch(s.on, 'Remind me every day', (on) => { set({ on }); }) })]),
            el('div', { class: 'tt-card' }, [
                el('div', { class: 'pr-lbl', text: 'Time' }),
                el('div', { class: 'pr-chips' }, ATTEND_HOURS.map((h) => el('button', { type: 'button', class: `pr-chip${s.on && h === s.hour ? ' is-on' : ''}`, 'aria-pressed': String(s.on && h === s.hour), onclick: () => set({ on: true, hour: h }) }, [hourText(h)]))),
                el('label', { class: 'pr-other' }, [el('span', { text: 'Other time' }), pickHour])
            ]),
            phone
        ].filter(Boolean));
        paintIcons();
    }
    render();
    return sheet;
}

/** The card for the 🔔 page; made before initRemindersBox, which collects the cards. */
export function initAttendRemind(app) {
    if (typeof document === 'undefined' || !app) return;
    app.attendRemindRow = () => (mayMark() && readWorkers().some(isActive) ? attendRemindRow(app) : null); // also in Phone alerts
    const card = el('button', { type: 'button', class: 'sh-billcard is-work', id: 'attendCard', hidden: true, onclick: () => openAttendance(app) });
    (document.getElementById('stockLowCard') || document.getElementById('unitSetupCard'))?.insertAdjacentElement('afterend', card);
    let was = '';
    function paint() {
        const s = readReminder();
        const people = s.on && mayMark() ? readWorkers().filter(isActive) : [];
        const now = new Date();
        const unmarked = people.length ? daySummary(people, readAttendance(), todayYmd(now)).unmarked : 0;
        const show = attendDue(s, { active: people.length, unmarked, hour: now.getHours() });
        const row = show ? attendRow({ active: people.length, unmarked, day: now.toLocaleDateString('en-IN', { weekday: 'long' }) }) : null;
        const sig = row ? row.sub : '';
        if (sig === was) return;
        was = sig;
        card.ntRow = row || undefined;
        card.replaceChildren(...(row ? [el('strong', { text: row.title }), el('small', { text: row.sub })] : []));
        card.hidden = !row;
    }
    const safe = () => { try { paint(); } catch (e) { console.warn('[attendance reminder]', e); } };
    for (const ev of ['drillrig:attend-reminder', 'drillrig:attendance-changed', 'drillrig:workers-changed']) window.addEventListener(ev, safe);
    window.addEventListener('drillrig:saved', (e) => { if ([STORAGE_KEYS.workers, STORAGE_KEYS.attendance].includes(e.detail?.key)) safe(); });
    document.addEventListener('visibilitychange', safe);
    setInterval(safe, 60e3); // the hour comes while the app is open
    onAccessChange(safe);
    safe();
}
