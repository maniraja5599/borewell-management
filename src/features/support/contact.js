// Our number, and the rows of Support and the Help guide (owner, 24 Dec 2026: "direct mobile number, instant call").
import { PLANS, supportWhatsAppDisplay } from '../../config/plans.js';
import { el } from '../../ui/sheet.js';
import { icon } from '../../ui/icon.js';
import { svg3d } from '../../ui/icons3d.js';

export const CALL = `tel:+${PLANS.supportWhatsApp}`;
export const pic = (name, px) => { const s = el('span', { class: 'su-pic', 'aria-hidden': 'true' }); s.innerHTML = svg3d(name, px); return s; };
/** What is inside a row: 3D picture, title, small line, something on the right, an arrow. */
export const rowIn = (ic, title, sub, right) => [pic(ic, 32), el('span', { class: 'su-tx' }, [el('strong', { text: title }), el('small', { text: sub })]), right, icon('chevron-right')];
/** One tap opens the phone's call screen with our number. */
export const callRow = (title = 'Call us') => el('a', { class: 'su-row su-call', href: CALL }, rowIn('phone-user', title, supportWhatsAppDisplay()));
/** At the end of every step of the Pay page (owner, 29 Dec 2026): call us, or a ticket that already says which payment (line). */
export const payHelp = (app, line = '') => el('div', { class: 'su-box py-call' }, [callRow('Difficult to pay? Call us'),
    app?.writeTicket ? el('button', { type: 'button', class: 'su-row', onclick: () => app.writeTicket({ kind: 'problem', text: `I need help with my payment${line ? `: ${line}` : ''}. ` }) }, rowIn('headphones', 'Write to us', 'Your answer comes here in the app')) : null].filter(Boolean));
