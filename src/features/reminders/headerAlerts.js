// Reminders in the header (owner picked on canvas, 14 Dec 2026):
//  • 🔔 on the Dashboard button: when a reminder in the Reminders box is NEW, the ▦ button turns
//    into a red (expired / overdue) or amber bell with the count. It stays until the box has been
//    seen (bell tapped, or the box on screen for a moment); then ▦ Dashboard comes back. Only a new
//    reminder, or one that turns expired / overdue, brings the bell back.
//  • 📄 papers slide in the top display: insurance, FC, permit and road tax expired or due within
//    30 days. Stays every day until renewed ("Tomorrow" in its sheet hides it for today).
// The cards themselves (and their logic) stay in their own files; this only reads them.
import { todayYmd } from '../workers/workersMath.js';
import { paperSlideItems, paperListForSlide, openPaperQuick, openPapers } from '../units/papersUI.js';
import { vehicleTitle } from '../units/unitMath.js';
import { ORDER } from './remindersBox.js';
import { onAccessChange } from '../../cloud/access.js';

export const SLIDE_PAPERS = ['insurance', 'fc', 'permit', 'road_tax'];
export const SLIDE_DAYS = 30;
const SHORT = { insurance: 'Insurance', fc: 'FC', permit: 'Permit', road_tax: 'Road tax' };
export const TONE_BG = { red: '#dc2626', amber: '#d97706' };
const SEEN_KEY = 'drillrig_alerts_seen';
const LATER_KEY = 'drillrig_paper_slide_later';

/** Papers for the slide: the four kinds, expired or due within 30 days (nearest first, as given). */
export function slidePapers(due) {
    return (due || []).filter((x) => SLIDE_PAPERS.includes(x?.paper?.key) && typeof x.days === 'number' && x.days <= SLIDE_DAYS);
}

/** "·1234" from the vehicle number (last 4 letters / digits), else the vehicle's name. */
export function plateTail(v, title = '') {
    const n = String(v?.number || '').replace(/[^0-9A-Za-z]/g, '');
    return n ? `·${n.slice(-4).toUpperCase()}` : `· ${title || 'Vehicle'}`;
}

const daysBadge = (d) => (d < 0 ? 'EXPIRED' : d === 0 ? 'TODAY' : d === 1 ? '1 DAY' : `${d} DAYS`);

/** Slide text: null (no slide) | { text, badge, tone } — one paper, or "N papers due". */
export function paperSlide(items, titleOf = () => '') {
    if (!items?.length) return null;
    const expired = items.filter((x) => x.days < 0).length;
    const tone = expired ? 'red' : 'amber';
    if (items.length === 1) {
        const x = items[0];
        return { text: `${SHORT[x.paper.key] || x.paper.label} ${plateTail(x.v, titleOf(x.v))}`, badge: daysBadge(x.days), tone };
    }
    const nearest = Math.min(...items.map((x) => x.days));
    return { text: `${items.length} papers due`, badge: expired ? `${expired} EXPIRED` : daysBadge(nearest), tone };
}

/**
 * One key per shown reminder card, from its title and lines with the numbers taken out: a new item
 * (another paper, another service) or one turning red ("12 days left" → "expired") is new, but the
 * days counting down ("3 days left" → "2 days left") is not.
 */
export function cardKey(lines) {
    const t = (lines || []).join('|').replace(/[0-9₹,]+/g, '#').replace(/\s+/g, ' ').trim().toLowerCase();
    let h = 5381;
    for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0;
    return h.toString(36);
}
export function alertSigs(cards) {
    return (cards || []).map((c) => `${c.id}|${c.key}|${c.urgent ? 'r' : 'a'}`);
}
export const unseenSigs = (sigs, seen) => sigs.filter((s) => !(seen || []).includes(s));
export const URGENT_RE = /expired|overdue|\bover\b|\blate\b|past its life|ended|not saved/i;

const readSeen = () => { try { return JSON.parse(localStorage.getItem(SEEN_KEY) || '[]') || []; } catch { return []; } };
const writeSeen = (a) => { try { localStorage.setItem(SEEN_KEY, JSON.stringify(a.slice(0, 40))); } catch { /* ignore */ } };
const laterTill = () => { try { return localStorage.getItem(LATER_KEY) || ''; } catch { return ''; } };

function shownCards() {
    return ORDER.map((id) => document.getElementById(id))
        .filter((c) => c && !c.hidden && c.id !== 'unitSetupCard') // set-up is a to-do, not a reminder
        .map((c) => {
            const text = (c.textContent || '').replace(/\s+/g, ' ');
            const lines = [...c.querySelectorAll('strong, small')].map((x) => x.textContent || '');
            return { el: c, id: c.id, key: cardKey(lines.length ? lines : [text]), urgent: URGENT_RE.test(text) };
        });
}

export function initHeaderAlerts(app) {
    if (typeof document === 'undefined') return;
    const btnEl = document.getElementById('headerDashboardBtn');
    const slide = document.getElementById('marqueeSlide5');

    // ── 🔔 on the Dashboard button ──
    let bell = null; let count = null; let lab = null; let shown = 0;
    if (btnEl) {
        bell = document.createElement('b'); bell.className = 'ha-bell'; bell.textContent = '🔔'; bell.setAttribute('aria-hidden', 'true');
        count = document.createElement('b'); count.className = 'ha-count';
        lab = document.createElement('b'); lab.className = 'ha-label'; lab.textContent = 'Alerts';
        btnEl.append(bell, lab, count);
    }
    const paintBell = () => {
        if (!btnEl) return;
        const cards = shownCards();
        const sigs = alertSigs(cards);
        const fresh = unseenSigs(sigs, readSeen());
        const on = fresh.length > 0;
        const red = cards.some((c) => c.urgent && fresh.includes(alertSigs([c])[0]));
        btnEl.classList.toggle('ha-on', on);
        btnEl.dataset.tone = red ? 'red' : 'amber';
        count.textContent = String(fresh.length);
        btnEl.setAttribute('aria-label', on ? `${fresh.length} new reminder${fresh.length === 1 ? '' : 's'}` : 'Owner Executive Dashboard');
        btnEl.title = on ? 'New reminders — tap to see' : 'Owner Executive Dashboard';
        if (on && fresh.length > shown) {
            btnEl.classList.remove('ha-shake');
            void btnEl.offsetWidth;
            btnEl.classList.add('ha-shake');
        }
        shown = on ? fresh.length : 0;
    };
    let tagTimer = 0;
    const markSeen = () => {
        const cards = shownCards();
        const sigs = alertSigs(cards);
        const fresh = unseenSigs(sigs, readSeen());
        if (!fresh.length) return;
        for (const c of cards) c.el.classList.toggle('rm-new', fresh.includes(alertSigs([c])[0]));
        clearTimeout(tagTimer);
        tagTimer = setTimeout(() => cards.forEach((c) => c.el.classList.remove('rm-new')), 30000);
        writeSeen(sigs);
        paintBell();
    };
    app.markRemindersSeen = markSeen;
    btnEl?.addEventListener('click', (e) => {
        if (!btnEl.classList.contains('ha-on')) return; // normal: open the dashboard
        e.preventDefault();
        app.switchTab?.('tab-history');
        requestAnimationFrame(() => {
            const box = document.getElementById('remindersBox');
            box?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
            markSeen();
        });
    });
    // Seen on Bills too: the box on screen for 1.5 s counts as read.
    const box = document.getElementById('remindersBox');
    if (box && typeof IntersectionObserver === 'function') {
        let t = 0;
        new IntersectionObserver((es) => {
            const vis = es.some((x) => x.isIntersecting && x.intersectionRatio >= 0.5) && document.visibilityState === 'visible';
            clearTimeout(t);
            if (vis && btnEl?.classList.contains('ha-on')) t = setTimeout(markSeen, 1500);
        }, { threshold: [0, 0.5] }).observe(box);
    }
    window.addEventListener('drillrig:reminders-changed', paintBell);

    // ── 📄 papers slide ──
    let items = [];
    const paintSlide = () => {
        if (!slide) return;
        const today = todayYmd();
        items = laterTill() && today < laterTill() ? [] : slidePapers(paperSlideItems(today));
        const list = paperListForSlide();
        const s = paperSlide(items, (v) => vehicleTitle(v, list));
        const show = Boolean(s);
        slide.style.display = show ? '' : 'none';
        if (!show && slide.classList.contains('active')) {
            slide.classList.remove('active');
            document.getElementById('marqueeSlide0')?.classList.add('active');
        }
        if (!show) return;
        document.getElementById('marqueePapersText').textContent = s.text;
        const b = document.getElementById('marqueePapersBadge');
        b.textContent = s.badge;
        b.style.background = TONE_BG[s.tone];
        app.fitHeaderTitles?.();
    };
    app.openPapersSlide = () => {
        if (!items.length) return;
        if (items.length > 1) { openPapers(app); return; }
        openPaperQuick(app, items[0], {
            onTomorrow: () => {
                const d = new Date(`${todayYmd()}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1);
                try { localStorage.setItem(LATER_KEY, d.toISOString().slice(0, 10)); } catch { /* ignore */ }
                paintSlide();
            }
        });
    };
    window.addEventListener('drillrig:vehicles-changed', paintSlide);
    onAccessChange?.(() => { try { paintSlide(); paintBell(); } catch { /* ignore */ } });
    // A new day while the app stays open: re-check when it comes back to the front.
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { paintSlide(); paintBell(); } });
    paintSlide();
    paintBell();
}
