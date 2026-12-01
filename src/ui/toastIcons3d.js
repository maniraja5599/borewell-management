// Messages (showToast): 3D icon picked from what happened — bill, customer, payment, warning,
// delete, or a plain green tick. Same drawing style as the bottom bar (navIcons3d.js).
// Owner picked style "B · Dark pill" on the notification banner canvas, 1 Dec 2026.
// Static SVG, no user data. Each icon gets its own gradient ids.

const GRAD = {
    G: ['#86efac', '#22c55e', '#15803d'],
    A: ['#fde68a', '#f59e0b', '#b45309'],
    R: ['#fca5a5', '#ef4444', '#b91c1c'],
    B: ['#93c5fd', '#3b82f6', '#1d4ed8'],
    Y: ['#fef9c3', '#facc15', '#a16207']
};
const radial = (id, k) => `<radialGradient id="${id}${k}" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="${GRAD[k][0]}"/><stop offset=".55" stop-color="${GRAD[k][1]}"/><stop offset="1" stop-color="${GRAD[k][2]}"/></radialGradient>`;
const shadow = (rx) => `<ellipse cx="32" cy="60" rx="${rx}" ry="2.6" fill="#000" opacity=".22"/>`;

const ICONS = {
    ok: (id) => `<defs>${radial(id, 'G')}</defs>${shadow(18)}
<circle cx="32" cy="33.5" r="22" fill="#14532d"/><circle cx="32" cy="31" r="22" fill="url(#${id}G)"/>
<path d="M22 31.5l7 7 13-14" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
<ellipse cx="24" cy="19" rx="7" ry="3.4" fill="#fff" opacity=".4"/>`,
    bill: (id) => `<defs>${radial(id, 'G')}<linearGradient id="${id}P" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#dbe4ee"/></linearGradient></defs>${shadow(20)}
<path d="M14 7h22l12 12v36a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4V11a4 4 0 0 1 4-4z" fill="#94a3b8" transform="translate(1.5 1.5)"/>
<path d="M14 6h22l12 12v36a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4V10a4 4 0 0 1 4-4z" fill="url(#${id}P)"/>
<path d="M36 6v9a3 3 0 0 0 3 3h9z" fill="#cbd5e1"/>
<g fill="#cbd5e1"><rect x="16" y="24" width="20" height="3" rx="1.5"/><rect x="16" y="31" width="16" height="3" rx="1.5"/><rect x="16" y="38" width="12" height="3" rx="1.5"/></g>
<circle cx="45" cy="47" r="12" fill="#14532d"/><circle cx="45" cy="45.5" r="12" fill="url(#${id}G)"/>
<path d="M39.5 45.5l4 4 7-7.5" stroke="#fff" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
<ellipse cx="41" cy="40" rx="4" ry="2" fill="#fff" opacity=".45"/>`,
    person: (id) => `<defs>${radial(id, 'B')}<radialGradient id="${id}F" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#fde7d1"/><stop offset="1" stop-color="#e9a979"/></radialGradient></defs>${shadow(20)}
<path d="M11 55c0-12 9.5-19 21-19s21 7 21 19z" fill="#1e3a8a" transform="translate(1.5 1.8)"/>
<path d="M11 55c0-12 9.5-19 21-19s21 7 21 19z" fill="url(#${id}B)"/>
<circle cx="33.2" cy="23.5" r="12" fill="#b9733f"/><circle cx="32" cy="22" r="12" fill="url(#${id}F)"/>
<ellipse cx="27" cy="16" rx="4.5" ry="2.4" fill="#fff" opacity=".5"/><ellipse cx="23" cy="43" rx="6" ry="2.5" fill="#fff" opacity=".3"/>`,
    cash: (id) => `<defs>${radial(id, 'Y')}</defs>${shadow(18)}
<circle cx="32" cy="34" r="23" fill="#854d0e"/><circle cx="32" cy="31" r="23" fill="url(#${id}Y)"/>
<circle cx="32" cy="31" r="17" fill="none" stroke="#a16207" stroke-width="2" opacity=".45"/>
<path d="M24 19h16M24 25.5h16M28 19c8 0 8 13 0 13h-4l12 13" stroke="#fff" stroke-width="3.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
<ellipse cx="23" cy="18" rx="7" ry="3.4" fill="#fff" opacity=".45"/>`,
    update: (id) => `<defs>${radial(id, 'B')}</defs>${shadow(18)}
<circle cx="32" cy="33.5" r="22" fill="#1e3a8a"/><circle cx="32" cy="31" r="22" fill="url(#${id}B)"/>
<path d="M43 26a12 12 0 1 0 1 9" stroke="#fff" stroke-width="4.4" fill="none" stroke-linecap="round"/>
<path d="M45 17v10H35" stroke="#fff" stroke-width="4.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
<ellipse cx="24" cy="19" rx="7" ry="3.4" fill="#fff" opacity=".4"/>`,
    warn: (id) => `<defs>${radial(id, 'A')}</defs>${shadow(22)}
<path d="M32 10 56 52H8z" fill="#92400e" stroke="#92400e" stroke-width="7" stroke-linejoin="round" transform="translate(0 2.5)"/>
<path d="M32 10 56 52H8z" fill="url(#${id}A)" stroke="url(#${id}A)" stroke-width="7" stroke-linejoin="round"/>
<rect x="29.5" y="23" width="5" height="17" rx="2.5" fill="#fff"/><circle cx="32" cy="46" r="3" fill="#fff"/>
<ellipse cx="27" cy="20" rx="3.5" ry="2" fill="#fff" opacity=".45"/>`,
    del: (id) => `<defs>${radial(id, 'R')}</defs>${shadow(17)}
<path d="M16 21h32l-3 33a4 4 0 0 1-4 4H23a4 4 0 0 1-4-4z" fill="#7f1d1d" transform="translate(1.5 1.5)"/>
<path d="M16 21h32l-3 33a4 4 0 0 1-4 4H23a4 4 0 0 1-4-4z" fill="url(#${id}R)"/>
<g fill="#fff" opacity=".55"><rect x="24.5" y="27" width="3.2" height="24" rx="1.6"/><rect x="30.4" y="27" width="3.2" height="24" rx="1.6"/><rect x="36.3" y="27" width="3.2" height="24" rx="1.6"/></g>
<rect x="25" y="7" width="14" height="7" rx="3" fill="#991b1b"/>
<rect x="12" y="13.5" width="40" height="8" rx="4" fill="#991b1b"/><rect x="12" y="12" width="40" height="8" rx="4" fill="url(#${id}R)"/>
<ellipse cx="20" cy="14.5" rx="5" ry="1.6" fill="#fff" opacity=".5"/>`
};

/**
 * Which icon a message gets. `emoji` is its leading emoji (may be ''), `text` the rest,
 * `kind` the toast kind from toastKind() ('is-warn' | 'is-del' | 'is-ok').
 */
export function toastIconKind(emoji, text, kind) {
    const e = emoji || '';
    const t = String(text || '');
    if (kind === 'is-warn' || /^(🔒|⛔|🚫)/u.test(e)) return 'warn';
    if (kind === 'is-del' || /^(🗑|🧹)/u.test(e)) return 'del';
    if (/^(💰|💵)/u.test(e) || /\b(payment|received|paid)\b/i.test(t)) return 'cash';
    if (/^👤/u.test(e) || /\bcustomer\b|\bpicked for this bill\b/i.test(t)) return 'person';
    if (/^(💾|🧾|🎉|📄|📸)/u.test(e) || /\b(bill|quotation)\b|#[A-Z]{1,4}-?Q?\d/i.test(t)) return 'bill';
    return 'ok';
}

let seq = 0;
export function toastIcon3dSvg(name) {
    const draw = ICONS[name] || ICONS.ok;
    const id = `t3d${++seq}`;
    return `<svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">${draw(id)}</svg>`;
}
