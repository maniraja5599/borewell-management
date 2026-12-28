// Terms, Privacy and Delete account open as a popup inside the app (owner, 23 Dec 2026). As plain links
// they left the app: coming back started it again on Home, not where the person was.
// One listener for every such link, so a new link needs nothing extra. The pages stay normal pages for Google
// and for a browser; sw.js keeps Terms and Privacy on the phone, so they open without internet too.
import { el, openSheet } from './sheet.js';

const PAGES = { 'terms.html': ['Terms of Use', 'file-text'], 'privacy.html': ['Privacy Policy', 'file-text'], 'delete-account.html': ['Delete your account', 'file-text'] };

/** { file, hash } when the link is one of our own reading pages, else null. */
export function legalLink(href, here = location.href) {
    try {
        const u = new URL(href, here);
        const file = u.pathname.split('/').pop();
        return u.origin === new URL(here).origin && PAGES[file] ? { file, hash: u.hash.slice(1) } : null;
    } catch { return null; }
}

export async function openLegal(file, hash = '') {
    const [title, ic] = PAGES[file];
    const sheet = openSheet({ title, sub: 'DrillRig', ic });
    const box = el('div', { class: 'tt-card legal-page' }, [el('p', { text: 'Opening…' })]);
    sheet.body.append(box);
    try {
        const res = await fetch(`./${file}`);
        if (!res.ok) throw new Error(String(res.status));
        const main = new DOMParser().parseFromString(await res.text(), 'text/html').querySelector('main');
        if (!main) throw new Error('empty');
        main.querySelectorAll('script, style, h1, a[href*="index.html"]').forEach((n) => n.remove());
        main.querySelectorAll('a[href^="http"]').forEach((a) => { a.target = '_blank'; a.rel = 'noopener'; });
        box.replaceChildren(...main.childNodes);
        // A script inside fetched text never runs: start the one that puts today's prices in the table.
        if (file === 'terms.html') box.append(el('script', { src: './terms-prices.js' }));
        if (hash) document.getElementById(hash)?.scrollIntoView({ block: 'start' });
    } catch {
        box.replaceChildren(el('p', { text: 'This page needs internet. Please try again when the phone is online.' }));
    }
    return sheet;
}

export function initLegalLinks() {
    document.addEventListener('click', (e) => {
        if (e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey) return;
        const hit = legalLink(e.target.closest?.('a[href]')?.getAttribute('href') || '#');
        if (!hit) return;
        e.preventDefault();
        openLegal(hit.file, hit.hash);
    });
}
