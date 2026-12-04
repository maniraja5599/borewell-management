// The in-app Help guide (owner, 4 Dec 2026: "ellame solra mari, romba simple ah icon oda, search venum").
// One topic = one job a rig owner wants to do. Short title, one line, then a few numbered steps in
// plain words. `go` = what "Show me" opens. `words` = extra search words (Tanglish too).
// Keep the steps true to the screens: when a screen changes, change its topic here.

export const HELP_GROUPS = [
    { id: 'bill', title: 'Bills', icon: 'file-text' },
    { id: 'money', title: 'Money', icon: 'indian-rupee' },
    { id: 'people', title: 'Customers & agents', icon: 'users' },
    { id: 'setup', title: 'Your business', icon: 'building-2' },
    { id: 'phone', title: 'Phone & backup', icon: 'smartphone' }
];

export const HELP_TOPICS = [
    {
        id: 'new-bill', group: 'bill', icon: 'file-plus-2', title: 'Make a bill',
        short: 'Customer, depth, pipes, then Save. About 2 minutes.',
        steps: [
            'Tap the green New Bill button at the bottom.',
            'Pick the customer, or tap Add Customer for a new one.',
            'Type the village / site of this bore.',
            'Enter the drilling depth in feet. The total is worked out from your rates.',
            'Add the 7" or 10" casing feet if you put pipes.',
            'Tap Preview to check, then Save.'
        ],
        go: 'bill', words: 'new bill invoice bore drilling depth feet podu create make'
    },
    {
        id: 'sample', group: 'bill', icon: 'receipt-text', title: 'See a sample bill',
        short: 'See what your customer gets, before your first bill.',
        steps: [
            'Open New Bill.',
            'In "Make your first bill", tap See a sample bill.',
            'It uses your own name and rates. Nothing is saved or sent.'
        ],
        go: 'sample', words: 'demo example try test model'
    },
    {
        id: 'whatsapp', group: 'bill', icon: 'message-circle', title: 'Send a bill on WhatsApp',
        short: 'The customer gets a PDF bill on WhatsApp.',
        steps: [
            'Save the bill.',
            'Tap WhatsApp. WhatsApp opens with the customer\'s number.',
            'Send it. You can also download the PDF and share it any way.'
        ],
        go: 'history', words: 'share pdf send anuppu message'
    },
    {
        id: 'quotation', group: 'bill', icon: 'clipboard-list', title: 'Give a quotation (estimate)',
        short: 'A price before the work. Numbered separately (Q).',
        steps: [
            'Open New Bill.',
            'At the top, tap Quotation instead of Final Bill.',
            'Fill it like a bill and Save. It is numbered like SM-Q101.',
            'After the work, make the Final Bill.'
        ],
        go: 'bill', words: 'estimate quote rate quotation'
    },
    {
        id: 'rebore', group: 'bill', icon: 'rotate-ccw', title: 'Re-bore (old bore)',
        short: 'Old bore deepened: old depth is charged at the flushing rate.',
        steps: [
            'Open New Bill and tap Re-Bore at the top.',
            'Enter the old bore depth and the new total depth.',
            'The old part is charged at the old bore flushing rate, the new part at your slab rates.'
        ],
        go: 'bill', words: 'rebore re-bore old bore flushing deepen'
    },
    {
        id: 'edit-bill', group: 'bill', icon: 'pencil', title: 'Find or change a saved bill',
        short: 'All bills are in the Bills tab.',
        steps: [
            'Tap Bills at the bottom.',
            'Search by name, mobile, village or bill number.',
            'Tap a bill to see it, send it again or change it.'
        ],
        go: 'history', words: 'old bill search edit change find history list'
    },
    {
        id: 'payment', group: 'money', icon: 'hand-coins', title: 'Record a payment',
        short: 'Money received after the bill. Balance updates by itself.',
        steps: [
            'Tap Bills and tap the bill.',
            'Tap Add Payment.',
            'Type the amount and choose Cash, UPI, Bank or Cheque.',
            'Save. The balance due goes down.'
        ],
        go: 'history', words: 'payment paid received kaasu panam collect money balance'
    },
    {
        id: 'due', group: 'money', icon: 'wallet', title: 'Who still owes money',
        short: 'See every unpaid bill and customer balance.',
        steps: [
            'Tap Bills and choose Due.',
            'Or tap Customers: each customer shows what they still owe.',
            'Tap a customer to send a reminder on WhatsApp.'
        ],
        go: 'history', words: 'due balance pending baaki outstanding unpaid kadan'
    },
    {
        id: 'advance', group: 'money', icon: 'badge-indian-rupee', title: 'Advance and discount',
        short: 'Money taken before the work, or a price cut.',
        steps: [
            'On New Bill, open the payment part.',
            'Type the advance received. It comes off the balance.',
            'Type a discount if you give one. Later, tap + Give discount while adding a payment.'
        ],
        go: 'bill', words: 'advance discount concession kuraippu'
    },
    {
        id: 'customers', group: 'people', icon: 'users', title: 'Customers',
        short: 'Every customer with their bores and balance.',
        steps: [
            'Tap Customers at the bottom.',
            'Search by name, mobile or village.',
            'Tap a customer to see all their bores, payments and balance.'
        ],
        go: 'customers', words: 'customer client party name mobile village'
    },
    {
        id: 'agents', group: 'people', icon: 'handshake', title: 'Agents / brokers',
        short: 'His commission, advance and money: one clear balance.',
        steps: [
            'Tap Customers, then Agents at the top. Add the agent, his mobile and his commission.',
            'On New Bill, pick the agent for that bore.',
            'Open his account: one number shows who has to give whom.',
            'Money to him? Tap You gave ₹. Commission is paid first; extra becomes advance.',
            'Money from him? Tap You got ₹ and pick the bill. Search by name, place, bill no. or mobile.'
        ],
        go: 'agents', words: 'agent broker commission middleman advance gave got kuduthen vaanginen'
    },
    {
        id: 'rates', group: 'setup', icon: 'calculator', title: 'Change your rates',
        short: 'Per-foot slab rates, casing pipe rates and bata.',
        steps: [
            'Tap Rates at the bottom.',
            'Change the per-foot rate for each depth slab.',
            'Set your 7" and 10" casing pipe rates and bore bata.',
            'New bills use the new rates. Saved bills stay as they were.'
        ],
        go: 'rates', words: 'rate price slab per foot vilai cost casing bata'
    },
    {
        id: 'company', group: 'setup', icon: 'building-2', title: 'Business name, logo, UPI',
        short: 'What is printed on top of every bill.',
        steps: [
            'Tap Menu, then Company profile.',
            'Type your business name, mobile and address.',
            'Add your logo and UPI ID (customers can pay by scanning).',
            'Set your bill number prefix and the next bill number.'
        ],
        go: 'company', words: 'company name logo upi gst phone address prefix bill number'
    },
    {
        id: 'team', group: 'setup', icon: 'users-round', title: 'Staff and more rigs',
        short: 'Let your manager or office staff use DrillRig too.',
        steps: [
            'Tap Menu, then Team & rigs.',
            'Tap Invite by mobile and send the link on WhatsApp.',
            'Choose what they can do: manager, office or driver.',
            'Have more than one rig? Add it here. Each rig gets its own bill numbers.'
        ],
        go: 'team', words: 'staff team manager office driver rig invite worker'
    },
    {
        id: 'theme', group: 'setup', icon: 'palette', title: 'Bill colours',
        short: 'Choose the colour of the app, bill and PDF.',
        steps: ['Tap Menu, then Colour theme.', 'Pick a colour. Your bills use it.'],
        go: 'theme', words: 'colour color theme design'
    },
    {
        id: 'offers', group: 'setup', icon: 'gift', title: 'Offers and free days',
        short: 'Share your link: get free days when friends join.',
        steps: [
            'Tap Menu, then Team & rigs.',
            'Open Offers & referrals.',
            'Share your link with other rig owners. You get free days when they start billing.'
        ],
        go: 'team', words: 'offer coupon referral free days share friend'
    },
    {
        id: 'backup', group: 'phone', icon: 'cloud', title: 'Backup and new phone',
        short: 'Signed in with Google = your bills are backed up.',
        steps: [
            'Sign in with Google (Menu, at the top). Bills are copied to the cloud by themselves.',
            'New phone? Install DrillRig and sign in with the same Google account. Everything comes back.',
            'Want a file too? Menu → Backup → download.'
        ],
        go: 'backup', words: 'backup restore cloud sync google new phone lost data safe'
    },
    {
        id: 'install', group: 'phone', icon: 'download', title: 'Install the app',
        short: 'Open DrillRig like any app, from your home screen.',
        steps: [
            'Android: search "DrillRig" on the Play Store and install it.',
            'Or in Chrome: open drillrig.in, tap ⋮ and then Add to Home screen.',
            'iPhone: open drillrig.in in Safari, tap Share, then Add to Home Screen.'
        ],
        go: null, words: 'install play store app download home screen icon'
    },
    {
        id: 'offline', group: 'phone', icon: 'wifi-off', title: 'No signal at the site',
        short: 'Bills save on the phone and go up when signal comes.',
        steps: [
            'Make and save bills as usual, even with no signal.',
            'When the phone gets signal again, DrillRig backs them up by itself.'
        ],
        go: null, words: 'offline no signal internet network tower'
    },
    {
        id: 'support', group: 'phone', icon: 'headphones', title: 'Talk to us',
        short: 'Stuck? Message us on WhatsApp.',
        steps: ['Tap Menu, then Help & support.', 'Tap WhatsApp or Call. We reply in Tamil or English.'],
        go: 'support', words: 'help support call whatsapp problem contact'
    }
];

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9"\s]/g, ' ').replace(/\s+/g, ' ').trim();

/** Topics matching the search, best first (pure: used by the guide and the tests). */
export function searchTopics(query, topics = HELP_TOPICS) {
    const q = norm(query);
    if (!q) return topics;
    const words = q.split(' ');
    return topics
        .map((t) => {
            const title = norm(t.title);
            const rest = norm(`${t.short} ${t.steps.join(' ')} ${t.words}`);
            let score = 0;
            for (const w of words) {
                if (title.includes(w)) score += 3;
                else if (rest.includes(w)) score += 1;
                else return null; // every word must be somewhere
            }
            return { t, score };
        })
        .filter(Boolean)
        .sort((a, b) => b.score - a.score)
        .map((x) => x.t);
}
