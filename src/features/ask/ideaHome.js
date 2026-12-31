// The idea of the day on Home: only the line. What it says is worked out once a day in ideaPage.js, fetched after Home is on the screen,
// so Home itself stays light on an old phone.
import { isOwnerOrLocal, onAccessChange } from '../../cloud/access.js';
import { el } from '../../ui/sheet.js';
import { svg3d } from '../../ui/icons3d.js';
import { readAsk } from './askStore.js';

const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
let asked = ''; // the day it was worked out in this app start
onAccessChange(() => { asked = ''; });

/** The line, or null. again() = draw Home once more, when the idea is ready. */
export function ideaLine(app, again) {
    if (!isOwnerOrLocal()) return null;
    const today = ymd(); const mem = readAsk().idea;
    if (mem.day !== today) {
        if (asked !== today) { asked = today; setTimeout(() => import('./ideaPage.js').then((m) => { if (m.todayIdea(app)) again(); }).catch(() => { asked = ''; }), 300); }
        return null;
    }
    const x = mem.done ? null : mem.now; if (!x) return null;
    const pic = el('span', { class: 'hm-idea-pic', 'aria-hidden': 'true' }); pic.innerHTML = svg3d('sparkles', 24);
    return el('button', { type: 'button', class: `hm-idea${x.good ? ' is-good' : ''}`, id: 'homeIdea', 'aria-label': `Idea of the day: ${x.line}`, onclick: () => import('./ideaPage.js').then((m) => m.openIdea(app, x)).catch(() => app.showToast?.('No internet. Try again when the phone has signal.')) }, [pic, el('span', { text: x.line }), el('span', { class: 'hm-li-go', 'aria-hidden': 'true', text: '›' })]);
}
