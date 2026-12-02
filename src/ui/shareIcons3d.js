// Share / action tiles: small 3D-style icons (owner, 2 Dec 2026: "icon size small, 3D icon use panikalam").
// Same style as the bottom bar (navIcons3d.js) and messages (toastIcons3d.js): gradient body, darker
// "side", soft floor shadow. Static SVG, no user data. Each icon gets its own gradient ids.

let seq = 0;

const ICONS = {
    whatsapp: (id) => `<defs><radialGradient id="${id}g" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#86efac"/><stop offset=".55" stop-color="#22c55e"/><stop offset="1" stop-color="#15803d"/></radialGradient></defs>
<ellipse cx="32" cy="60" rx="20" ry="2.6" fill="#0f1a14" opacity=".16"/>
<path d="M32 9a22 22 0 0 0-19 33l-4 13 13-4A22 22 0 1 0 32 9z" fill="#14532d" transform="translate(1.5 1.5)"/>
<path d="M32 9a22 22 0 0 0-19 33l-4 13 13-4A22 22 0 1 0 32 9z" fill="url(#${id}g)"/>
<path d="M24 22c1-1 2.6-1 3.2.4l1.8 4c.4.9 0 1.7-.6 2.3l-1.4 1.3c1.6 3.2 4 5.6 7.2 7.2l1.3-1.4c.6-.6 1.4-1 2.3-.6l4 1.8c1.4.6 1.4 2.2.4 3.2l-1.6 1.6c-1.6 1.6-4.2 1.8-6.6.8-6-2.6-10.8-7.4-13.4-13.4-1-2.4-.8-5 .8-6.6z" fill="#fff"/>
<ellipse cx="24" cy="17" rx="7" ry="3" fill="#fff" opacity=".35"/>`,
    share: (id) => `<defs><radialGradient id="${id}g" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#93c5fd"/><stop offset=".55" stop-color="#3b82f6"/><stop offset="1" stop-color="#1d4ed8"/></radialGradient></defs>
<ellipse cx="32" cy="60" rx="20" ry="2.6" fill="#0f1a14" opacity=".16"/>
<circle cx="33.5" cy="33.5" r="23" fill="#1e3a8a"/><circle cx="32" cy="32" r="23" fill="url(#${id}g)"/>
<g stroke="#fff" stroke-width="3.2" stroke-linecap="round"><path d="M27 30l11-6M27 34l11 6"/></g>
<g fill="#fff"><circle cx="40" cy="22" r="5"/><circle cx="24" cy="32" r="5"/><circle cx="40" cy="42" r="5"/></g>
<ellipse cx="24" cy="18" rx="7" ry="3" fill="#fff" opacity=".35"/>`,
    image: (id) => `<defs><linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfdbfe"/><stop offset="1" stop-color="#60a5fa"/></linearGradient><linearGradient id="${id}h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4ade80"/><stop offset="1" stop-color="#15803d"/></linearGradient></defs>
<ellipse cx="32" cy="60" rx="22" ry="2.6" fill="#0f1a14" opacity=".16"/>
<rect x="9" y="12" width="46" height="40" rx="7" fill="#64748b" transform="translate(1.5 1.5)"/>
<rect x="9" y="12" width="46" height="40" rx="7" fill="#fff"/>
<rect x="13" y="16" width="38" height="32" rx="4" fill="url(#${id}s)"/>
<path d="M13 44l11-12 8 8 6-6 13 14v0a4 4 0 0 1-4 0H17a4 4 0 0 1-4-4z" fill="url(#${id}h)"/>
<circle cx="41" cy="24" r="4.5" fill="#fde047"/>`,
    pdf: (id) => `<defs><linearGradient id="${id}p" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e2e8f0"/></linearGradient><linearGradient id="${id}r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f87171"/><stop offset="1" stop-color="#b91c1c"/></linearGradient></defs>
<ellipse cx="32" cy="60" rx="20" ry="2.6" fill="#0f1a14" opacity=".16"/>
<path d="M16 6h22l12 12v36a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4V10a4 4 0 0 1 4-4z" fill="#94a3b8" transform="translate(1.5 1.5)"/>
<path d="M16 6h22l12 12v36a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4V10a4 4 0 0 1 4-4z" fill="url(#${id}p)"/>
<path d="M38 6v9a3 3 0 0 0 3 3h9z" fill="#cbd5e1"/>
<rect x="8" y="32" width="34" height="16" rx="4" fill="#7f1d1d"/><rect x="8" y="30" width="34" height="16" rx="4" fill="url(#${id}r)"/>
<text x="25" y="42.5" text-anchor="middle" font-family="Inter, sans-serif" font-size="11" font-weight="800" fill="#fff">PDF</text>`,
    sms: (id) => `<defs><radialGradient id="${id}g" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#c4b5fd"/><stop offset=".55" stop-color="#8b5cf6"/><stop offset="1" stop-color="#6d28d9"/></radialGradient></defs>
<ellipse cx="32" cy="60" rx="20" ry="2.6" fill="#0f1a14" opacity=".16"/>
<path d="M12 12h40a6 6 0 0 1 6 6v22a6 6 0 0 1-6 6H28l-11 9v-9h-5a6 6 0 0 1-6-6V18a6 6 0 0 1 6-6z" fill="#4c1d95" transform="translate(1.5 1.5)"/>
<path d="M12 12h40a6 6 0 0 1 6 6v22a6 6 0 0 1-6 6H28l-11 9v-9h-5a6 6 0 0 1-6-6V18a6 6 0 0 1 6-6z" fill="url(#${id}g)"/>
<g fill="#fff"><circle cx="22" cy="29" r="3.4"/><circle cx="32" cy="29" r="3.4"/><circle cx="42" cy="29" r="3.4"/></g>
<ellipse cx="22" cy="17" rx="8" ry="2.6" fill="#fff" opacity=".35"/>`,
    copy: (id) => `<defs><linearGradient id="${id}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e2e8f0"/></linearGradient><linearGradient id="${id}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fde68a"/><stop offset="1" stop-color="#f59e0b"/></linearGradient></defs>
<ellipse cx="32" cy="60" rx="20" ry="2.6" fill="#0f1a14" opacity=".16"/>
<rect x="10" y="8" width="30" height="36" rx="5" fill="#b45309"/><rect x="10" y="6" width="30" height="36" rx="5" fill="url(#${id}b)"/>
<rect x="22" y="18" width="30" height="38" rx="5" fill="#94a3b8" transform="translate(1.5 1.5)"/>
<rect x="22" y="18" width="30" height="38" rx="5" fill="url(#${id}a)"/>
<g fill="#cbd5e1"><rect x="28" y="27" width="18" height="3" rx="1.5"/><rect x="28" y="34" width="14" height="3" rx="1.5"/><rect x="28" y="41" width="16" height="3" rx="1.5"/></g>`,
    payment: (id) => `<defs><radialGradient id="${id}c" cx=".38" cy=".32" r=".8"><stop offset="0" stop-color="#fef3c7"/><stop offset=".45" stop-color="#fbbf24"/><stop offset="1" stop-color="#b45309"/></radialGradient></defs>
<ellipse cx="32" cy="60" rx="20" ry="2.6" fill="#0f1a14" opacity=".16"/>
<circle cx="33.5" cy="33.5" r="22" fill="#92400e"/><circle cx="32" cy="32" r="22" fill="url(#${id}c)"/>
<circle cx="32" cy="32" r="16" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="2"/>
<text x="32" y="41" text-anchor="middle" font-family="Inter, sans-serif" font-size="26" font-weight="800" fill="#92400e">₹</text>`,
    edit: (id) => `<defs><linearGradient id="${id}b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fdba74"/><stop offset="1" stop-color="#ea580c"/></linearGradient></defs>
<ellipse cx="32" cy="60" rx="20" ry="2.6" fill="#0f1a14" opacity=".16"/>
<path d="M14 44l26-26 8 8-26 26H14z" fill="#9a3412" transform="translate(1.5 1.5)"/>
<path d="M14 44l26-26 8 8-26 26H14z" fill="url(#${id}b)"/>
<path d="M40 18l4-4a3 3 0 0 1 4 0l4 4a3 3 0 0 1 0 4l-4 4z" fill="#f472b6"/>
<path d="M14 44v8h8z" fill="#fde7d1"/><path d="M14 49v3h3z" fill="#334155"/>`
};

export function shareIcon3dSvg(name) {
    const draw = ICONS[name];
    if (!draw) return '';
    const id = `s3d${++seq}`;
    return `<svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true" class="s3d">${draw(id)}</svg>`;
}

/** Put a 3D icon at the start of a button, in place of its line icon (<i data-lucide> or <svg>). */
export function setButtonIcon3d(btn, name) {
    if (!btn) return;
    const svg = shareIcon3dSvg(name);
    if (!svg) return;
    btn.querySelectorAll(':scope > i[data-lucide], :scope > svg:not(.s3d), :scope > .sbv-rupee, :scope > .s3d-wrap').forEach((n) => n.remove());
    const wrap = document.createElement('span');
    wrap.className = 's3d-wrap';
    wrap.innerHTML = svg;
    btn.prepend(wrap);
}
