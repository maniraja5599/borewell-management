// "DrillRig" is always our logo, never plain text (owner, 21 Dec 2026): wherever the word shows in the
// app (What's new, sign-in, Made with DrillRig on the bill, popups, toasts, help), it becomes the logo
// picture in the logo's own colours — navy "Drill", green "Rig", the red dot. On dark screens the light
// logo (white "Drill", mint "Rig"). The word stays inside for screen readers and copy (sr-only).
// Typing boxes, the tab title and WhatsApp / SMS texts stay plain words.

// not in a file name: "DrillRig-All-bills.pdf" stays plain words
const WORD_RE = /DrillRig(?![-_\w])\.?/g;
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION', 'TITLE', 'NOSCRIPT', 'CODE', 'PRE', 'svg']);

/** Pieces of a text: plain strings and { logo: true } where the word was (pure, tested). */
export function splitWord(text) {
    const out = [];
    let last = 0;
    String(text).replace(WORD_RE, (m, at) => {
        if (at > last) out.push(text.slice(last, at));
        out.push({ logo: true, text: m });
        last = at + m.length;
        return m;
    });
    if (last < text.length) out.push(text.slice(last));
    return out;
}

/** A light colour (white-ish). Light text means a dark background: use the light logo. (pure) */
export function isLightColour(rgb) {
    const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(rgb || '');
    if (!m) return false;
    const [r, g, b] = m.slice(1, 4).map(Number);
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.62;
}

/** A background one cannot see through (more than 60 %). (pure) */
export function isSolid(rgb) {
    const m = /^rgba?\(([^)]+)\)$/.exec(rgb || '');
    const n = m ? m[1].split(/[\s,/]+/).map(Number) : [];
    return n.length >= 3 && (n[3] ?? 1) > 0.6;
}

/** Is this place dark? The nearest plain background decides; over a picture or a gradient, the text colour does. */
function onDark(e) {
    for (let p = e; p; p = p.parentElement) {
        const { backgroundImage, backgroundColor } = getComputedStyle(p);
        if (backgroundImage !== 'none') break;
        if (isSolid(backgroundColor)) return !isLightColour(backgroundColor);
    }
    return isLightColour(getComputedStyle(e).color);
}

function skip(node) {
    for (let p = node.parentElement; p; p = p.parentElement) {
        if (SKIP.has(p.tagName) || p.isContentEditable || p.classList.contains('dr-logo') || p.hasAttribute('data-no-logo')) return true;
    }
    return false;
}

function logoEl(word, light) {
    const span = document.createElement('span');
    span.className = `dr-logo${light ? ' is-light' : ''}`;
    const img = document.createElement('img');
    img.src = light ? 'drillrig_mark_light.webp' : 'drillrig_mark.webp';
    img.alt = '';
    img.setAttribute('aria-hidden', 'true');
    img.width = 432; img.height = 107;
    img.decoding = 'async';
    const sr = document.createElement('span');
    sr.className = 'sr-only';
    sr.textContent = word;
    span.append(img, sr);
    return span;
}

function swapText(t) {
    if (!t.nodeValue || !t.nodeValue.includes('DrillRig') || skip(t)) return;
    const parent = t.parentElement;
    if (!parent) return;
    const pieces = splitWord(t.nodeValue);
    if (!pieces.some((p) => p.logo)) return; // leaving the text alone also keeps the observer quiet
    const light = onDark(parent);
    const frag = document.createDocumentFragment();
    for (const piece of pieces) frag.append(typeof piece === 'string' ? document.createTextNode(piece) : logoEl(piece.text, light));
    t.replaceWith(frag);
}

function scan(root) {
    if (!root) return;
    if (root.nodeType === 3) { swapText(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 11) return;
    if (root.nodeType === 1 && (SKIP.has(root.tagName) || root.classList?.contains('dr-logo'))) return;
    if (!(root.textContent || '').includes('DrillRig')) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const found = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.nodeValue.includes('DrillRig')) found.push(n);
    found.forEach(swapText);
}

/** A paper that becomes a picture or a PDF at once: the logo is in it now, the observer below would come too late (29 Dec 2026). */
export const putLogo = (root) => scan(root);

export function initBrandLogo() {
    if (typeof document === 'undefined' || document.body?.dataset.brandLogo) return;
    document.body.dataset.brandLogo = '1';
    scan(document.body);
    // Swapped in the observer itself (before the screen paints), so the plain word never flashes.
    new MutationObserver((list) => {
        for (const m of list) {
            if (m.type === 'characterData') { if (m.target.isConnected) scan(m.target); } else m.addedNodes.forEach((n) => { if (n.isConnected) scan(n); });
        }
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
}
