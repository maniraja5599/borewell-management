// Subscription display settings. The prices themselves are on the server only (drillrig.plan_settings, SQL 0067; not switched
// on yet = nothing is shown): the app reads them with planPrices() in features/team/rewardsStore.js.
export const PLANS = {
    trialDays: 30,
    // Renewals are activated by hand for now (see docs/MULTI_RIG_ROLES_DESIGN.md → Subscription).
    supportWhatsApp: '918300030123',
    // Owners pay this UPI ID (Canara Bank, whose mail tells the server; owner, 26 Dec 2026, SQL 0070).
    upiId: 'manirajacanara@ybl',
    upiName: 'DrillRig',
    // How long, and what paying ahead saves (percent). 6 months: worked out with it, the server has the same (drillrig.step_price).
    // A year has its own prices there; its 30 is only said while there is no price to work it out from.
    periods: [{ months: 1, offPct: 0 }, { months: 6, offPct: 10 }, { months: 12, offPct: 30 }]
};

/**
 * Free Early Access: every feature is free for everyone until `freeUntil` (end of that day, IST).
 * After it, billing on one phone stays free; Cloud sync, staff and more rigs become paid per rig.
 * People who join before the end pay `foundingDiscountPct` less in the first year of the business, one year for all its rigs, then the full price (owner, 28 Dec 2026, SQL 0078).
 * The server gives every rig a trial that lasts at least until the same date (0003).
 */
export const EARLY_ACCESS = {
    freeUntil: '2027-03-31',
    foundingDiscountPct: 50
};

/** Only what the front page and public/terms.html show until the server has answered (or without internet): the first rig, the second … (the last one =
 *  every rig after it). The prices are in ONE place: the server (plan_settings; super admin, Payments, Prices). features/pay/listPrices.js asks for them. */
export const LIST_PRICES = { year: [2999, 1499, 999, 799], month: [359, 179, 119, 99] };

const earlyAccessEnd = () => Date.parse(`${EARLY_ACCESS.freeUntil}T23:59:59+05:30`);

/** Is Free Early Access still on? */
export function isEarlyAccess(now = Date.now()) {
    return now <= earlyAccessEnd();
}

/** Whole days of Free Early Access left, counting today (0 once it has ended). */
export function earlyAccessDaysLeft(now = Date.now()) {
    if (now > earlyAccessEnd()) return 0;
    // calendar days in India time: on 31 March it is 1 (today), on 30 March 2
    const istDay = (t) => Math.floor((t + 5.5 * 3600e3) / 864e5);
    return istDay(earlyAccessEnd()) - istDay(now) + 1;
}

/** "31 March 2027" */
export function earlyAccessEndLabel() {
    return new Date(earlyAccessEnd()).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
}

/** Short line for the setup wizard and Settings. */
export function earlyAccessLine() {
    return `Free Early Access — every feature is free until ${earlyAccessEndLabel()}.`;
}

/** What happens after Early Access, in one sentence. */
export function earlyAccessAfterLine() {
    return `After that, billing on your phone stays free. Cloud sync, staff and extra rigs will be a small fee per rig. Join now and the first year is ${EARLY_ACCESS.foundingDiscountPct === 50 ? 'half price' : `${EARLY_ACCESS.foundingDiscountPct}% off`}.`;
}

/** WhatsApp link the owner taps to renew a rig. */
export function renewLink({ companyName, rigName, rigId }) {
    const text = `Hi, I want to renew DrillRig for my rig.\nCompany: ${companyName || '-'}\nRig: ${rigName || '-'}\nRig ID: ${String(rigId || '').slice(0, 8)}`;
    return `https://wa.me/${PLANS.supportWhatsApp}?text=${encodeURIComponent(text)}`;
}

/** "83000 30123": the DrillRig WhatsApp number as printed on bills. */
export function supportWhatsAppDisplay() {
    const d = PLANS.supportWhatsApp.replace(/^91/, '');
    return `${d.slice(0, 5)} ${d.slice(5)}`;
}

/** WhatsApp link on the "Made with DrillRig" line at the bottom of every bill. */
/** WhatsApp link a user taps on a "Coming soon" tile: tells the team which feature they want. */
export function comingSoonVoteLink(featureTitle) {
    const text = `Hi DrillRig team, I want ${featureTitle} in DrillRig. Please tell me when it is ready.`;
    return `https://wa.me/${PLANS.supportWhatsApp}?text=${encodeURIComponent(text)}`;
}

export function billFooterEnquiryLink() {
    const text = 'Hi DrillRig team, I saw DrillRig on a borewell bill. I want to use it for my rig.';
    return `https://wa.me/${PLANS.supportWhatsApp}?text=${encodeURIComponent(text)}`;
}
