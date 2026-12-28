// The prices for somebody who is not signed in (the front page). The one place they are written is the server: super admin, Payments, Prices
// (SQL 0077). public/terms-prices.js does the same for the Terms page.
import { CLOUD } from '../../config/cloud.js';

const good = (l) => Array.isArray(l) && l.length > 0 && l.every((n) => Number.isInteger(n) && n > 0);
/** { month: [...], year: [...] } or null when the answer is not a price list (pure). */
export const asPrices = (r) => (good(r?.month) && good(r.year) && r.month.length === r.year.length ? { month: r.month, year: r.year } : null);

/** The prices of today, or null: no internet, or the server did not answer. */
export async function askPrices() {
    try {
        const res = await fetch(`${CLOUD.supabaseUrl}/rest/v1/rpc/drillrig_list_prices`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: CLOUD.supabasePublishableKey }, body: '{}' });
        return res.ok ? asPrices(await res.json()) : null;
    } catch { return null; }
}
