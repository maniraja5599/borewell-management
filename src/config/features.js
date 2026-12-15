// Features that are built but switched off for now. Turning one back on is a one-line change here.
export const FEATURES = {
    // Casing pipe stock (Phase 7, 22 Nov 2026): Settings → Rig work → "Casing pipes", the
    // "With pipe / Drilling only" choice on the bill and the low-stock toast after a bill is saved.
    // (The old Bills-tab card stays gone, as decided on 14 Nov.) Off = none of these.
    pipeStock: true,
    // Work details of a saved Final Bill, owner only (back on 15 Dec 2026, owner pick A): hour meter
    // start / close → hours and ft per hour of new drilling, operator, bit and hammer from Stock,
    // note. Opens after Save, from the saved bill and from Bills → Reminders (work/workEntry.js).
    // Never on the customer's bill; never needed to save a bill. Off = all of it hidden.
    workDetails: true,
    // Rig work tab (attendance & wages, expenses & cash, casing pipe stock, bits & hammers, workers):
    // hidden by the owner on 2 Dec 2026; the bottom bar shows Rates (rate card) in its place and the
    // low pipe-stock message after a save is off. Data is kept. On = the tab comes back (also put
    // the "Rig work" button back in index.html's bottom bar).
    rigWork: false,
    // New look (15 Nov 2026): the approved "merged" design: current app colours with the clean
    // preview layout. Off = the previous look. Only CSS (html.ui-v3) depends on it.
    uiV3: true,
    // Agents / brokers (4 Dec 2026): "Through agent" on New Bill (commission per ft for drilling
    // and each casing size, or fixed; who pays us), Agents next to Customers, agent account
    // (commission, advances, what he owes). Seen only with the "agents" permission. Off = all of
    // it hidden; agent details already saved on bills stay on them.
    agents: true
};
