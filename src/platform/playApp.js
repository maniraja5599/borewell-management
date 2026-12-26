// The app from the Play Store. A plan may not be sold inside it without Google's own billing: there the Pay page and the prices
// stay away (owner, 26 Dec 2026). The web app and the home screen app are not changed.
const KEY = 'drillrig_opened_from_play'; // written by cloud/seen.js for the whole launch
export function inPlayApp() {
    try { return sessionStorage.getItem(KEY) === '1' || String(document.referrer).startsWith('android-app://in.drillrig.app'); } catch { return false; }
}
