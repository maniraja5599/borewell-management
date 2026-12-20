// The in-app Help guide (owner, 4 Dec 2026: "ellame solra mari, romba simple ah icon oda, search venum").
// One topic = one job a rig owner wants to do. Short title, one line, then a few numbered steps in
// plain words. `go` = what "Show me" opens. `words` = extra search words (Tanglish too).
// Keep the steps true to the screens: when a screen changes, change its topic here.
// `example` = one worked example with real numbers (owner, 8 Dec 2026: always explain with an example).
// `ui` = words that must be on the screens (index.html or src). tests/helpGuide.test.js fails when one
// is gone, so a renamed button can never leave the guide out of date.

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
        short: 'Customer, depth, pipes, then Preview & Save. About 2 minutes.',
        steps: [
            'Tap the green New Bill button at the bottom.',
            'Pick the customer, or tap Add Customer for a new one. Type the site location.',
            'Enter the total depth in feet. The drilling amount is worked out from your slab rates.',
            'Put the 7" and 10" casing feet if you used pipes. Tap an Other items chip (MS pipe, cap …) if you used any.',
            'The Bill so far bar above the menu shows the total. Tap Preview & Save.'
        ],
        example: '450 ft on the standard ₹90 rate: 300 ft × ₹90 + 100 ft × ₹100 + 50 ft × ₹120 = ₹43,000. Add bata ₹2,000 → total ₹45,000.',
        ui: ['New Bill', 'Add Customer', 'Service Site Location', 'Bill so far', 'Preview & Save'],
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
        example: 'With no business name set yet, the sample shows ANJANEYA BOREWELLS on top, so you can see the layout first.',
        ui: ['Make your first bill', 'See a sample bill'],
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
        example: 'Bill SM-101 for Ravi Kumar: tap WhatsApp, his chat opens with the bill message ready. Tap send.',
        ui: ['WhatsApp'],
        go: 'history', words: 'share pdf send anuppu message'
    },
    {
        id: 'work', group: 'bill', icon: 'clipboard-list', title: 'Work details: hours, operator, bit',
        short: 'For you and your managers. Never on the customer\'s bill.',
        steps: [
            'Save a Final Bill. Tap Add work details under the share buttons.',
            'Type the compressor hour meter close reading. Start is the last close of this rig. Only the owner can change Start. You see the hours and ft/hr (re-bore: only the new drilling below the old bore counts).',
            'Tick the operator (only workers added as Operator in Staff; + Add operator adds one), bit and hammer (from Stock). Check the bit size in mm with − / +. Bit changed? Tap + Bit changed in this bore.',
            'A new bit not in Stock yet? Tap + New bit (or + New hammer): the purchase opens. After Save bill it is ticked here.',
            'Tap Save work details at the bottom. Menu → Work log lists every Final bill (operator, hours, ft/hr, bit); missing ones show in 🔔 Notifications, where Fill opens Work log.',
            'The close reading also moves the compressor hour meter in Menu → Vehicles, and its service countdown with it. No compressor there yet? One is added, with compressor service every 500 hrs and engine service every 250 hrs. Update readings does not ask these hours.'
        ],
        example: '600 ft new bore, hour meter 1,248.5 → 1,254.5 = 6 hrs, so 100 ft/hr. A re-bore from 300 to 300 ft: hours only, 0 ft/hr. Last compressor service at 1,000 hrs, close 1,460 → after Save: ⚠️ Compressor 1,460 hrs · Compressor service in 40 hrs.',
        ui: ['Add work details', 'Save work details', '+ Bit changed in this bore', 'New bit', 'New hammer', 'Compressor hour meter', 'Add operator', 'Work log'],
        go: 'history', words: 'work details hour meter rpm compressor hours operator bit hammer ft per hour speed work log start locked compressor service engine service due'
    },
    {
        id: 'buy-bits', group: 'money', icon: 'shopping-cart', title: 'Buy bits and hammers (purchase bill)',
        short: 'Who you bought from, what, the price. Pay now or later.',
        steps: [
            'Menu → Stock → Bits (or Hammers) → Add purchase.',
            'Tap who you bought from (or New distributor).',
            'Tap + Bit: a small box opens. Pick the brand, type the Bit ID. The last price fills in. Tap Add to bill (or Add & next bit for more bits).',
            'Tap + Hammer for a hammer. Remove a wrong one with ✕.',
            'Choose Paid now (goes to Expenses) or Pay later, then tap Save bill.',
            'Distributors tab: what you owe each one, Pay, Call, and who sells cheaper.'
        ],
        example: '2 Mission bits at ₹9,200 + one 9″ Atlas hammer at ₹41,000 from Balaji Traders, Pay later = ₹59,400 owed to Balaji. Pay ₹9,400 → ₹50,000 left.',
        ui: ['Add purchase', 'Add to bill', 'Add & next bit', 'Pay later', 'Save bill', 'Distributors', 'Best value'],
        go: null, words: 'bit hammer purchase buy distributor dealer shop supplier credit due pay later price cheaper brand'
    },
    {
        id: 'tool-care', group: 'money', icon: 'wrench', title: 'Bit life and hammer service',
        short: 'Each bit\'s size from start to end, dealer returns, hammer feet and service.',
        steps: [
            'Menu → Stock → Bits (or Hammers). Tap a bit: Start to end shows its size at each point and the change, e.g. 164.5 → 163.5 mm (−1).',
            'Bit warning size: tap Bit warning size → 160, 158, 155 or Other. At that size Work details shows a light warning. The bit stays in use till you end it.',
            'Ending a bit: Send to dealer (Crack, Button crack, Damage, Bottom cut, Other) waits as Pending. Dealer answer: Repaired and given back, Refund money (goes to income) or Not accepted. Also Kept in godown, Life over, Sold as scrap.',
            'A hammer warns after 10,000 ft (change it in Hammer feet & service). End it with Kept in godown, Handed over to office, Life over or Sold as scrap. Then it is not in the Work details list.',
            'Tap a hammer → Serviced: date, what was done (Piston, Chuck, O-rings, Foot valve or a note) and the cost (to Expenses · Service). Want a reminder? Service a hammer every (ft).'
        ],
        example: 'New bit 165 mm. Point 1: 164.5 mm, point 2: 163.5 mm (−1). Crack at 161 mm → Send to dealer → Pending. Dealer gives ₹3,000 back → Refund money → +₹3,000 in Money.',
        ui: ['Bit warning size', 'Send to dealer', 'Refund money', 'Kept in godown', 'Serviced', 'Hammer serviced', 'Service a hammer every (ft)', 'Service due', 'Hammer feet & service'],
        go: null, words: 'hammer service piston chuck o-ring foot valve repair bit sharpen sharpening size mm warning 160 158 155 dealer replacement refund crack damage bottom cut godown office scrap life over maintenance reminder due'
    },
    {
        id: 'diesel-tank', group: 'money', icon: 'fuel', title: 'Diesel for each vehicle (tank left, low alert)',
        short: 'Pick the vehicle when you buy diesel. See about how much is left.',
        steps: [
            'Menu → Vehicles → a vehicle → Diesel tank: type the tank size (rig lorry starts at 400 L) and when to warn (10%, 20%, 30% or litres).',
            'Support lorry: choose if its diesel is used by the lorry or the compressor.',
            'Menu → Stock → Add purchase → Diesel: tap the vehicle, type litres, rate and the discount per litre if any. Only "You pay" goes to Expenses.',
            'More litres than the tank can take shows a red box: Make it the right litres, Change tank size, or tick Litres are right.',
            'Stock → Diesel shows about how much is left in each tank (compressor: per hour from the hour meter in work details). Not right? Tap the tank → Tank now and type what is in it.',
            'When a tank goes below the warn level, a card shows in 🔔 Notifications (and on the phone if Phone alerts are on). It goes away after the next fill.'
        ],
        example: 'Support lorry tank 3,000 L. 2,000 L at ₹94.50 with ₹1.50 off → You pay ₹1,86,000 (₹93.00 per litre). Compressor uses about 35 L per hour.',
        ui: ['Into which vehicle?', 'Discount', 'You pay', 'Litres are right, save anyway', 'Tank now', 'Tank settings', 'Diesel tank'],
        go: null, words: 'diesel fuel tank litre litres bunk discount vehicle lorry compressor low alert hour meter per hour per bore'
    },
    {
        id: 'staff-wages', group: 'money', icon: 'hard-hat', title: 'Staff: add, attendance, advance and wages',
        short: 'Each person with their advance left or wages to pay, like a passbook.',
        steps: [
            'Tap Menu, then Staff. Tap Add staff: name and mobile are a must. Pay per day or per month, address, reference, Aadhaar, licence and more are optional.',
            'Tap Mark today: present, half day or absent for each person. All present marks everyone at once.',
            'Tap a name to open their page: Give advance, Pay wages, today\'s attendance and this month.',
            'Account shows every day and every rupee with the balance after each line. Share as picture sends it on WhatsApp.'
        ],
        example: 'Kumar ₹900 a day takes ₹5,000 advance. He works 3 days = ₹2,700, so Advance left ₹2,300. Monthly ₹15,000: 2 days absent in a 30-day month = ₹14,000.',
        ui: ['Staff', 'Add staff', 'Mark today', 'All present', 'Give advance', 'Pay wages', 'Account', 'Advance left', 'Share as picture', 'Per month'],
        go: null, words: 'staff worker workers attendance present absent half day wages salary monthly advance coolie labour operator driver helper payroll aadhaar licence address reference passbook account'
    },
    {
        id: 'expenses', group: 'money', icon: 'wallet', title: 'Expenses: one page per day',
        short: 'Diesel, staff advance, food, service: tap the picture, type the amount, Save. ‹ › for other days.',
        steps: [
            'Tap Menu, then Expenses. It opens on today: Spent today (Diesel, Staff, Other). ‹ › or tap the date for another day.',
            'Tap a picture: Diesel, Staff advance, Wages, Food, Service, Transport, Spares or Other. Type the amount, tap Save.',
            'Staff advance and Wages: tap who, then the amount. It also goes into that person\'s account on the Staff page.',
            'Owner: Everyone / Me / a manager\'s name shows whose lines. A manager\'s lines say "by" and their name.',
            'Day book: Cash at start + Got − Spent = Cash in hand tonight. Count the cash and check it matches.',
            'Manager: the top shows Company cash with you. Tap Give cash back to owner; the owner ticks Received ✓. Home shows Cash in hand for everyone.'
        ],
        example: 'Morning ₹12,000 + bill cash ₹25,000 − diesel ₹19,000 − advance to Kumar ₹2,000 − service ₹1,000 = Cash in hand tonight ₹15,000.',
        ui: ['Expenses', 'Spent today', 'Staff advance', 'Spares', 'Everyone', 'Day book', 'Cash in hand tonight', 'Company cash with you', 'Give cash back to owner', 'Received ✓', 'Cash in hand · now'],
        go: null, words: 'expense expenses daily day book cash in hand spent kharcha food repair service transport diesel wages advance spares petty cash hand over give cash back keypad'
    },
    {
        id: 'pipe-stock', group: 'money', icon: 'cylinder', title: 'Stock: pipes, other items, pipe report',
        short: 'Pipes on the rig, end caps and MS pipe, and what was used each month.',
        steps: [
            'Tap Menu, then Stock. Casing pipes show how many pipes are left (feet under it).',
            'First time: Count pipes on the rig (or tap No pipes on the rig now). Tap the number and type it; − and + change it by one. Then Add purchase adds what you buy (cost per pipe needed). Count again saves the difference.',
            'Final bills take pipes out by themselves. Quotations and Drilling only do not.',
            'Other items: Add purchase › Other items (or Other items › Add stock), pick the item (End cap, MS pipe …), type how many and the cost. Final bills with that item take it out. Collar and welding are work: never counted.',
            'Pipe report: bought, used in bills, per bore and left now, for this month or the last 3 months.',
            'Diesel: tap it to see each tank, this month\'s litres and ₹, and every fill.'
        ],
        example: '40 pipes on the rig + 5 bought = 45. A bill with 120 ft of 7" pipe (20 ft each) takes 6 → 39 left.',
        ui: ['Stock', 'Casing pipes', 'Other items', 'Add stock', 'Pipe report', 'Add purchase', 'Count pipes on the rig', 'Count again', 'No pipes on the rig now'],
        go: null, words: 'stock pipe pipes casing opening count purchase end cap ms pipe other items report monthly per bore left diesel tank fills'
    },
    {
        id: 'quotation', group: 'bill', icon: 'clipboard-list', title: 'Give a quotation (estimate)',
        short: 'A price before the work. Numbered separately (Q).',
        steps: [
            'Open New Bill.',
            'At the top, tap Quotation instead of Final Bill.',
            'Fill it like a bill and save it. It stays in Bill Book › Quotations to see and share.',
            'After the work, tap New Bill (it opens as a Final Bill) and make the bill.'
        ],
        example: 'Bills are SM-101, SM-102 …; quotations are SM-Q101, SM-Q102 …, so the two never mix.',
        ui: ['Quotation', 'Final Bill'],
        go: 'bill', words: 'estimate quote rate quotation'
    },
    {
        id: 'rebore', group: 'bill', icon: 'rotate-ccw', title: 'Re-bore (old bore)',
        short: 'Old bore deepened: old depth is charged at the flushing rate.',
        steps: [
            'Open New Bill and tap Re-Bore at the top.',
            'Enter the old bore depth (Old Bore Flushing) and the new total depth.',
            'The old part is charged at the old bore flushing rate, the new part at your slab rates.'
        ],
        example: 'Old bore 200 ft, flushing ₹40/ft: 200 × ₹40 = ₹8,000. The new feet after 200 ft go at your slab rates.',
        ui: ['Re-Bore', 'Old Bore Flushing'],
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
        example: 'Type "ravi" or "SM-101" or the last 4 digits of the mobile number to find the bill.',
        ui: ['Bills'],
        go: 'history', words: 'old bill search edit change find history list'
    },
    {
        id: 'payment', group: 'money', icon: 'hand-coins', title: 'Record a payment',
        short: 'Money received after the bill. Balance updates by itself.',
        steps: [
            'Tap Bills and tap the bill.',
            'Tap Add Payment.',
            'Type the amount, or tap Full Due, ₹25K, ₹50K or ₹1L.',
            'Pick how it came: Cash, UPI, Bank, Cheque. A new way? Tap + Other, name it, and say Cash in hand or To account. Press and hold a mode to rename or remove it.',
            'Add a remark if you want (cheque no., who paid), then Add Payment. A green Payment saved screen shows the amount, every payment so far and the balance still to collect. Tap Done, or Add another payment.'
        ],
        example: 'Bill ₹1,48,500, advance ₹20,000 → due ₹1,28,500. Tap ₹50K, pick UPI, remark "2nd payment" → due ₹78,500.',
        ui: ['Add Payment', 'Full Due', '+ Other', 'Cash in hand', 'To account', 'Payment saved', 'Add another payment'],
        go: 'history', words: 'payment paid received kaasu panam collect money balance mode upi gpay remark note'
    },
    {
        id: 'home', group: 'money', icon: 'house', title: 'Home: your business at a glance',
        short: 'Money to collect, this month, balance, diesel, pipes, bits and hammer.',
        steps: [
            'Tap Home at the bottom. After your first bill the app opens here.',
            'The bar on top shows the most important reminder. +more opens 🔔 Notifications.',
            'To collect: money still due on all bills. Tap it to see who owes, oldest first, with Call.',
            '◀ ▶ changes the month: Billed, Got, Spent. Balance = Got − Spent, with last month next to it.',
            'Stock & tools: diesel tank, pipes left, smallest bit size, hammer feet left. Tap a row to open it.',
            'Tap + New Bill to make a bill. Customers is in the Menu.'
        ],
        example: 'December: Got ₹6,20,000 − Spent ₹4,10,000 = Balance ₹2,10,000 · Last month ₹1,80,000 ▲ ₹30K. Hammer: 3,800 ft left.',
        ui: ['Home', 'To collect', 'Billed', 'Got', 'Spent', 'Balance', 'Last month', 'Stock & tools'],
        go: 'home', words: 'home dashboard profit loss labam nastam pending due to collect month analytics report summary diesel per ft spent expenses'
    },
    {
        id: 'due', group: 'money', icon: 'wallet', title: 'Who still owes money',
        short: 'See every unpaid bill and customer balance.',
        steps: [
            'Tap Home → To collect: everyone who owes, oldest first, with Call.',
            'Or tap Bills and choose Pending Due, or Menu → Customers.',
            'Tap a customer to send a reminder on WhatsApp.'
        ],
        example: 'Ravi has two bores, ₹15,000 and ₹5,000 still due: his row shows ₹20,000 due.',
        ui: ['Pending Due', 'Customers'],
        go: 'history', words: 'due balance pending baaki outstanding unpaid kadan'
    },
    {
        id: 'advance', group: 'money', icon: 'badge-indian-rupee', title: 'Advance and discount',
        short: 'Money taken before the work, or a price cut.',
        steps: [
            'On New Bill, open Discount & Advance.',
            'Type the advance received. It comes off the balance.',
            'Type a discount if you give one. Later, tap + Give discount while adding a payment.'
        ],
        example: 'Total ₹45,000, discount ₹1,000, advance ₹10,000 → due ₹34,000.',
        ui: ['Discount & Advance', '+ Give discount'],
        go: 'bill', words: 'advance discount concession kuraippu'
    },
    {
        id: 'customers', group: 'people', icon: 'users', title: 'Customers',
        short: 'Every customer with their bores and balance.',
        steps: [
            'Tap Menu → Customers.',
            'Search by name, mobile or village.',
            'Tap a customer to see all their bores, payments and balance.'
        ],
        example: 'Search "Kumar" to see every Kumar; tap Ravi Kumar to see his 2 bores and what he still owes.',
        ui: ['Customers'],
        go: 'customers', words: 'customer client party name mobile village'
    },
    {
        id: 'agents', group: 'people', icon: 'handshake', title: 'Agents / brokers',
        short: 'His commission, advance and money: one clear balance.',
        steps: [
            'Tap Menu → Customers, then Agents at the top. Add the agent, his mobile and his commission: ₹ per ft, and an Extra ₹ per bore if you give one.',
            'On New Bill, pick the agent for that bore. No customer yet? The bill goes in his name; add the customer later.',
            'The agent pays you the full bill; you give his commission separately (You gave ₹). Type the depth and pipes, then the Agent commission card shows: None, or Per ft (his last rates come back, other items too).',
            'Open his account: one number shows who has to give whom.',
            'Money to him? Tap You gave ₹. Commission is paid first; extra becomes advance.',
            'Money from him? Tap You got ₹ and pick the bill. Search by name, place, bill no. or mobile.'
        ],
        example: '400 ft at ₹5/ft + ₹1,000 extra = ₹3,000 commission. You give him ₹5,000 → ₹3,000 pays the commission, ₹2,000 is kept as his advance.',
        ui: ['Agents', 'Full bill', 'You gave', 'You got', 'Extra ₹ per bore'],
        go: 'agents', words: 'agent broker commission middleman advance gave got kuduthen vaanginen'
    },
    {
        id: 'rates', group: 'setup', icon: 'calculator', title: 'Your rates',
        short: 'Rates has three parts: Slab rates, Casing pipes, Other items.',
        steps: [
            'Tap Rates at the bottom.',
            'Slab rates: your drilling rate cards (rate per foot by depth, bata, flushing, GST).',
            'Casing pipes: the names and rates of your two pipes.',
            'Other items: things you add to bills often, with your usual rate.',
            'New bills use the new rates. Saved bills keep their own prices.'
        ],
        example: 'Change 7" pipe from ₹400 to ₹420: the next bill uses ₹420. Yesterday\'s saved bill still shows ₹400.',
        ui: ['Rates', 'Slab rates', 'Casing pipes', 'Other items'],
        go: 'rates', words: 'rate price slab per foot vilai cost casing bata'
    },
    {
        id: 'new-rate', group: 'setup', icon: 'trending-up', title: 'Make a new rate card (slab ladder)',
        short: 'Base rate till which depth, the rate, then how much more each 100 ft.',
        steps: [
            'Tap Rates, then Slab rates, then New rate.',
            'Give it a name, e.g. Hard rock.',
            'Base rate till which depth? Pick 1–100, 1–200, 1–300, 1–400 or 1–500 ft.',
            'Type the rate per foot for that first slab.',
            'Step rate ladder: Standard, Same step every 100 ft, or My own step rates. The table shows every slab.',
            'Then bata, old bore flushing, grace feet and GST. Check and Save.'
        ],
        example: 'Base till 300 ft at ₹90, Standard ladder: 301–400 ft ₹100, 401–500 ft ₹120, 501–600 ft ₹150 … A 450 ft bore = ₹43,000.',
        ui: ['New rate', 'Base rate till which depth', 'Step rate ladder', 'Same step every 100 ft', 'My own step rates'],
        go: 'rates-slabs', words: 'new rate card slab ladder step base depth hard rock range 100 200 300 400 500'
    },
    {
        id: 'grace', group: 'setup', icon: 'target', title: 'Grace feet (hammer length)',
        short: 'Extra feet for the hammer / bit length, not moved into the costlier slab.',
        steps: [
            'The hammer and bit go a few feet past the depth you bill. Grace covers those feet.',
            'Grace is asked when you make a new rate (Slab rates, New rate).',
            'To change it later, open the rate card and tap Edit.'
        ],
        example: 'Hammer length 5 ft → grace 5 ft. Base till 300 ft: a 305 ft bore is billed fully at the 1–300 ft rate. At 306 ft, the extra 6 ft go to the 301–400 ft rate.',
        ui: ['Grace feet (hammer length)', 'For the hammer / bit length'],
        go: 'rates-slabs', words: 'grace buffer extra feet allowance hammer bit length'
    },
    {
        id: 'casing', group: 'setup', icon: 'cylinder', title: 'Casing pipe names and rates',
        short: 'Rename your pipes and set their rate per foot.',
        steps: [
            'Tap Rates, then Casing pipes. (On New Bill, the small button on the casing card opens the same page.)',
            'Change the pipe name, e.g. 7" PVC 6 kg. It shows on the bill, PDF and WhatsApp.',
            'Type the rate per foot for each pipe and tap Save.'
        ],
        example: '7" PVC 6 kg at ₹420/ft: 20 ft of pipe on a bill = 20 × ₹420 = ₹8,400.',
        ui: ['Casing pipes', 'Pipe name (shows on bill)'],
        go: 'rates-casing', words: 'casing pipe pvc ms name rate 7 10 inch rename'
    },
    {
        id: 'other-items', group: 'setup', icon: 'package', title: 'Other items (MS pipe, cap …)',
        short: 'Items you add to bills often, ready as one-tap chips.',
        steps: [
            'Tap Rates, then Other items.',
            'Add an item: name, rate and unit (/ft, /nos or /set). Tap Add item.',
            'On New Bill, tap the item chip to put it on the bill. Tap again for one more.',
            'Change a rate here any time. The trash icon takes it off the list; old bills do not change.'
        ],
        example: 'MS pipe ₹350/ft: tap the chip, then set 10 ft → 10 × ₹350 = ₹3,500 on the bill.',
        ui: ['Other items', 'Add item'],
        go: 'rates-items', words: 'other items extra ms pipe cap collar motor fitting welding chips add'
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
        example: 'Prefix SM and next number 101: your next bill is SM-101, then SM-102.',
        ui: ['Company profile'],
        go: 'company', words: 'company name logo upi gst phone address prefix bill number'
    },
    {
        id: 'team', group: 'setup', icon: 'users-round', title: 'Staff and more rigs',
        short: 'Let your manager or office staff use DrillRig too.',
        steps: [
            'Tap Menu, then Team & rigs.',
            'Tap Add person, type their mobile number and send the link on WhatsApp.',
            'Choose what they do: manager (one rig), office staff or owner.',
            'Have more than one rig? Tap Add rig. Each rig gets its own bill numbers.'
        ],
        example: 'Your office staff Murugan joins as "office": he can make bills but cannot delete them.',
        ui: ['Team & rigs', 'Add person', 'Add rig'],
        go: 'team', words: 'staff team manager office driver rig invite worker'
    },
    {
        id: 'theme', group: 'setup', icon: 'palette', title: 'Bill colours',
        short: 'Choose the colour of the app, bill and PDF.',
        steps: ['Tap Menu, then Colour theme.', 'Pick a colour. Your bills use it.'],
        example: 'Pick blue: the app, the bill and the PDF all turn blue.',
        ui: ['Colour theme'],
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
        example: 'A friend joins with your link and starts billing: you get free days added.',
        ui: ['Offers & referrals'],
        go: 'team', words: 'offer coupon referral free days share friend'
    },
    {
        id: 'backup', group: 'phone', icon: 'cloud', title: 'Backup and new phone',
        short: 'Signed in with Google = your bills are backed up.',
        steps: [
            'Sign in with Google (Menu, at the top). Bills are copied to the cloud by themselves.',
            'New phone? Install DrillRig and sign in with the same Google account. Everything comes back.',
            'Want a file too? Menu → Backup & restore → Export Backup.'
        ],
        example: 'Phone lost: on the new phone sign in with the same Google account, and all bills, customers and rates come back.',
        ui: ['Sign in with Google', 'Backup &amp; restore', 'Export Backup'],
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
        example: 'After installing, the DrillRig icon sits on your home screen like WhatsApp. Tap it to open.',
        ui: [],
        go: null, words: 'install play store app download home screen icon'
    },
    {
        id: 'reminders', group: 'phone', icon: 'bell', title: 'Reminders and Notifications',
        short: 'Papers, service, EMI, low stock: shown when you open the app, and in 🔔.',
        steps: [
            'Once a day, when you open the app, "Today\'s reminders" shows what is due: urgent ones in red, the rest in orange.',
            'Tap a row (e.g. Open papers) to do it now, or Open all to see every reminder in 🔔 Notifications.',
            'Later closes it for today. It shows again the same day only when a new reminder comes.',
            'It waits while sign-in or another popup is open, so only one shows at a time. 🔔 at the top always has the full list.'
        ],
        example: 'Morning, you open DrillRig: Today\'s reminders shows "1 paper needs attention · Insurance expired 2 days ago". Tap Open papers, renew it. Open the app again at noon: no popup.',
        ui: ["Today's reminders", 'Open all', 'Later', 'Notifications'],
        go: null, words: 'reminder reminders notification notifications bell alert due popup open papers insurance service emi'
    },
    {
        id: 'offline', group: 'phone', icon: 'wifi-off', title: 'No signal at the site',
        short: 'Bills save on the phone and go up when signal comes.',
        steps: [
            'Make and save bills as usual, even with no signal.',
            'When the phone gets signal again, DrillRig backs them up by itself.'
        ],
        example: 'Bill saved at the site with no signal at 2 pm; back in town at 6 pm it goes to the cloud by itself.',
        ui: [],
        go: null, words: 'offline no signal internet network tower'
    },
    {
        id: 'support', group: 'phone', icon: 'headphones', title: 'Talk to us',
        short: 'Stuck? Message us on WhatsApp.',
        steps: ['Tap Menu, then Support.', 'Tap WhatsApp, Call or Instagram (@maniraja__). We reply in Tamil or English.'],
        example: 'Send a screenshot of the screen where you are stuck on WhatsApp; we reply with the next step.',
        ui: ['<strong>Support</strong>', '@maniraja__'],
        go: 'support', words: 'help support call whatsapp instagram problem contact complaint'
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
            const rest = norm(`${t.short} ${t.steps.join(' ')} ${t.example || ''} ${t.words}`);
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
