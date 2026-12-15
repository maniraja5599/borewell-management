// Menu → sync chip, option S1 (owner's pick, 15 Dec 2026): a cloud icon + a short time instead of
// "Synced just now". The colour of the chip says the state; the long words stay in the tooltip.
// Pure helpers (tests/syncChip.test.js); accountUI.js paints the chip.

const pad = (n) => String(n).padStart(2, '0');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/** "now" (under a minute) · "6:42 pm" (today) · "Yest" · "12 Dec" (older). */
export function syncWhen(at, now = Date.now()) {
    if (!at) return '';
    if (now - at < 60e3) return 'now';
    const d = new Date(at);
    const today = new Date(now);
    if (dayKey(d) === dayKey(today)) {
        const h = d.getHours();
        return `${h % 12 || 12}:${pad(d.getMinutes())} ${h < 12 ? 'am' : 'pm'}`;
    }
    const y = new Date(now);
    y.setDate(y.getDate() - 1);
    if (dayKey(d) === dayKey(y)) return 'Yest';
    return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** Icon and short word for each sync state. ok → the time. */
export function syncChipView(kind, at, now = Date.now()) {
    switch (kind) {
        case 'ok': return { ic: 'cloud-check', text: syncWhen(at, now) || 'now' };
        case 'syncing': return { ic: 'refresh-cw', text: 'Syncing' };
        case 'offline': return { ic: 'cloud-off', text: 'Offline' };
        case 'error': return { ic: 'cloud-alert', text: 'Retry' };
        case 'blocked': return { ic: 'cloud-off', text: 'Paused' };
        default: return { ic: 'cloud', text: 'Sync' };
    }
}
