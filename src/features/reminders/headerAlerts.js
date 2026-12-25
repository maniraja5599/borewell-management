// Reminders in the header:
//  • 🔔 its own button in the top bar, next to ⊞ Dashboard (owner B1, 16 Dec 2026): the number of
//    reminders, red when one is expired / overdue, else amber; it shakes when one is new. Tap → the
//    Notifications page (notifPage.js). The line on Bills ("🔔 2 reminders · 1 new ›", owner 2-C)
//    opens the same page; it is red / amber only while something is new. Opening the page = seen.
//  • 📄 papers slide in the top display: insurance, FC, permit and road tax expired or due within
//    30 days. Stays every day until renewed ("Tomorrow" in its sheet hides it for today).
// The cards themselves (and their logic) stay in their own files; this only reads them.
import { todayYmd } from '../workers/workersMath.js';
import { paperSlideItems, paperListForSlide, openPaperQuick, openPapers } from '../units/papersUI.js';
import { vehicleTitle } from '../units/unitMath.js';
import { svg3d } from '../../ui/icons3d.js';
import { ORDER, shownIds } from './remindersBox.js';
import { onAccessChange, isViewer } from '../../cloud/access.js';
import { needsMyOk } from '../approvals/approvalStore.js';
import { staffWaiting } from '../workers/staffAppStore.js';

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

/** The reminder cards on show now, most urgent first, with their 'new since the 🔔 page' mark (openReminders.js). */
export function reminderCards() {
    const cards = shownCards();
    const fresh = unseenSigs(alertSigs(cards), readSeen());
    return cards.map((c) => ({ ...c, sig: alertSigs([c])[0], fresh: fresh.includes(alertSigs([c])[0]) }));
}

function shownCards() {
    if (isViewer()) return []; // view only: papers, service and money to do are not theirs
    return ORDER.map((id) => document.getElementById(id))
        .filter((c) => c && !c.hidden && c.id !== 'unitSetupCard' && c.id !== 'upiFixCard') // set-up and the UPI QR are to-dos, not reminders
        .map((c) => {
            const text = (c.textContent || '').replace(/\s+/g, ' ');
            const lines = [...c.querySelectorAll('strong, small')].map((x) => x.textContent || '');
            return { el: c, id: c.id, key: cardKey(lines.length ? lines : [text]), urgent: URGENT_RE.test(text) };
        });
}

export function initHeaderAlerts(app) {
    if (typeof document === 'undefined') return;
    const dash = document.getElementById('headerDashboardBtn');
    const slide = document.getElementById('marqueeSlide5');

    // ── 🔔 its own button in the top bar, next to ⊞ Dashboard (owner B1, 16 Dec 2026) ──
    // Number = reminders now; red when one is expired / overdue, else amber; shakes when one is new.
    // Tap → Notifications page. ⊞ stays Dashboard always.
    let bellBtn = null; let count = null; let shown = 0;
    if (dash) {
        count = document.createElement('b'); count.className = 'hb-count';
        bellBtn = document.createElement('button');
        bellBtn.type = 'button'; bellBtn.id = 'headerBellBtn'; bellBtn.className = 'header-dashboard-btn header-bell-btn';
        bellBtn.innerHTML = '<b class="hb-ic" aria-hidden="true">🔔</b>';
        bellBtn.append(count);
        dash.insertAdjacentElement('beforebegin', bellBtn);
        bellBtn.addEventListener('click', () => app.openNotifications?.());
    }
    // The line on Bills (owner 2-C): "🔔 2 reminders · 1 new ›" where the Reminders box was.
    const box = document.getElementById('remindersBox');
    const line = box ? document.createElement('button') : null;
    if (line) {
        line.type = 'button'; line.className = 'rm-line'; line.id = 'remindersLine';
        line.addEventListener('click', () => app.openNotifications?.());
        box.prepend(line);
    }
    // Questions from staff ("Needs your OK") and what staff sent from "My work" count too, and are red: someone is waiting.
    const askSigs = () => [...needsMyOk().map((r) => `ask|${r.id}|r`), ...staffWaiting().map((s) => `${s}|r`)];
    const paintBell = () => {
        const cards = shownCards();
        const asks = askSigs();
        const all = [...asks, ...shownIds()];
        const rem = all.length - asks.length;
        const words = [asks.length ? `${asks.length} need${asks.length === 1 ? 's' : ''} your OK` : '', rem ? `${rem} reminder${rem === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ');
        const sigs = [...asks, ...alertSigs(cards)];
        const fresh = unseenSigs(sigs, readSeen());
        const red = asks.length > 0 || cards.some((c) => c.urgent);
        const tone = !all.length ? '' : red ? 'red' : 'amber';
        if (bellBtn) {
            bellBtn.dataset.tone = tone;
            bellBtn.classList.toggle('has-n', all.length > 0);
            count.textContent = String(all.length);
            const label = all.length ? `Notifications: ${words}${fresh.length ? `, ${fresh.length} new` : ''}` : 'Notifications';
            bellBtn.setAttribute('aria-label', label); bellBtn.title = label;
            if (fresh.length > shown) { bellBtn.classList.remove('ha-shake'); void bellBtn.offsetWidth; bellBtn.classList.add('ha-shake'); }
        }
        shown = fresh.length;
        if (line) {
            box.hidden = !all.length;
            line.dataset.tone = fresh.length ? tone : '';
            line.replaceChildren(
                Object.assign(document.createElement('span'), { className: 'rm-line-ic', innerHTML: svg3d('bell', 22) }),
                Object.assign(document.createElement('span'), { className: 'rm-line-tx', textContent: `${words}${fresh.length ? ` · ${fresh.length} new` : ''}` }),
                Object.assign(document.createElement('span'), { className: 'rm-line-go', textContent: '›' })
            );
        }
    };
    // Seen = the Notifications page was opened (new ones have a red dot there: notifPage.js).
    const markSeen = () => {
        const cards = shownCards();
        const sigs = [...askSigs(), ...alertSigs(cards)];
        const fresh = unseenSigs(sigs, readSeen());
        if (!fresh.length) return;
        writeSeen(sigs);
        paintBell();
    };
    app.markRemindersSeen = markSeen;
    window.addEventListener('drillrig:reminders-changed', paintBell);
    window.addEventListener('drillrig:asks-changed', paintBell);
    window.addEventListener('drillrig:staff-app-changed', paintBell);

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
