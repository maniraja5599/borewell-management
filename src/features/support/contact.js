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
export const callRow = () => el('a', { class: 'su-row su-call', href: CALL }, rowIn('phone-user', 'Call us', supportWhatsAppDisplay()));
