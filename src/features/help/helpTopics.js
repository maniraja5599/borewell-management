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
            'Pick the customer, or type a name and tap Add as new customer. Type the site location.',
            'Enter the depth in feet: tap the number for a keypad, or use − / +. The drilling amount is worked out from your slab rates. Tap the Rate box to change the rate for this bill, or the small calculator beside it to see your rate card.',
            'Put the 7" and 10" casing feet if you used pipes. Tap an Other items chip (MS pipe, cap …) if you used any.',
            'The Bill so far bar above the menu shows the total. Tap Preview & Save.'
        ],
        example: '450 ft on the standard ₹90 rate: 300 ft × ₹90 + 100 ft × ₹100 + 50 ft × ₹120 = ₹43,000. Add bata ₹2,000 → total ₹45,000.',
        ui: ['New Bill', 'as new customer', 'Service Site Location', 'Bill total now', 'Bill so far', 'Preview & Save'],
        go: 'bill', words: 'new bill invoice bore drilling depth feet podu create make'
    },
    {
        id: 'many-bores', group: 'bill', icon: 'file-plus-2', title: 'Several bores in one bill, and 4.75" bores',
        short: 'One party, two or more bores: one bill, one total.',
        steps: [
            'Type the depth of the first bore, then tap Add another bore under it.',
            'The new bore copies the size, rate and bata. Type only its depth, and its casing feet if any.',
            'Tap a closed bore to open and change it. The red bin takes it off the bill.',
            'Small bores: tap 4.75" at Bore size. Its own rates, bata, 5" and 7" casing fill in, and + starts the depth at 200 ft. Another size brings your usual rates back.',
            'Tap the small calculator beside Rate to see the rate for each 100 ft with an example, and to change it.'
        ],
        example: 'Three 4.75" bores of 200, 300 and 500 ft: ₹26,000 + ₹40,000 + ₹77,000, bata 3 × ₹1,000 = ₹1,46,000 on one bill.',
        ui: ['Add another bore', 'Change these rates'],
        go: 'bill', words: 'many bores two bore 2 bore second same party well 4.75 small rig 5 inch casing rendu bore kinaru'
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
        id: 'work', group: 'bill', icon: 'clipboard-list', title: 'Work details: hour meter, team, bit',
        short: 'For you and your managers. 3 short steps. Never on the customer\'s bill.',
        steps: [
            'Save a Final Bill. Tap Add work details under the share buttons (or Fill in Work log).',
            'Step 1 Hour meter now? Type the compressor close reading on the keypad. Start is the last close of this rig (only the owner changes it). You see hours and ft/hr, and compressor service warnings right there: Details › opens the Compressor page.',
            'Step 2 Who worked today? Everyone on the rig is ticked. Tap a name to untick. Ticked people get Present for that day. + Add adds staff.',
            'Step 3 Bit and hammer: the last ones are already picked. Check the bit size with − / +. Change opens the list, biggest size first; the bin takes one out, Add new bit adds one. Changed in the middle? + Bit changed in this bore and type the depth: each one gets its own feet. Then Save work details.',
            'After saving: Needs attention shows compressor service, a bit at your size or a hammer past its feet. New Bill starts the next bill.',
            'Menu → Team → Rules → Work details before next bill (On at first): a new bill waits until the last bore has work details. Choose Who can skip; Skip this time says what goes wrong first.'
        ],
        example: '600 ft new bore, hour meter 1,248.5 → 1,254.5 = 6 hrs, so 100 ft/hr. Air filter every 250 hrs, last at 1,000 → ⚠️ Air filter 4.5 hrs over → Details › → Mark serviced. Diesel: 6 hrs × 62 L = about 372 L.',
        ui: ['Add work details', 'Hour meter now?', 'Who worked today?', 'Bit and hammer', '+ Bit changed in this bore', '+ Hammer changed in this bore', 'Add new bit', 'Save work details', 'Needs attention', 'Mark serviced', 'Work details before next bill', 'Who can skip', 'Skip this time', 'Work log'],
        go: 'history', words: 'work details hour meter rpm compressor hours operator helper team present attendance bit hammer ft per hour speed work log start locked compressor service air filter oil separator diesel per hour skip before next bill gate'
    },
    {
        id: 'work-report', group: 'bill', icon: 'file-text', title: 'Work report (like a bill)',
        short: 'Only for you, the owner. One bore or one month of a rig, ready to save as PDF or share.',
        steps: [
            'One bore: after saving work details tap Work report, or in Work log tap Report next to a bore.',
            'It shows the bill no, customer, depth, 7″ and 10″ pipes, the bill amount with Paid and Balance to collect, then the job: hour meter, diesel, bit, hammer and team.',
            'Month: Work log → Month report. Use ‹ › to change the month. With more rigs, pick the rig.',
            'Every bore is one row: date, bill no, customer, depth, pipes, bill amount, balance, hours, ft/hr and operator, with totals. Below: Pipes used, Operators, Compressor & diesel, Bits & hammers.',
            'PDF saves it, Print prints it, WhatsApp sends a short text, Picture shares it as a photo. Tap the report to zoom.'
        ],
        example: 'December, Rig 1: 18 bores, 7,600 ft, billed ₹12,45,000, to collect ₹2,65,000, 142 hrs at 55 ft/hr, diesel about 8,800 L.',
        ui: ['Work report', 'Report', 'Month report', 'PDF', 'Print', 'WhatsApp', 'Picture', 'Balance to collect', 'Pipes used', 'Bits & hammers'],
        go: 'history', words: 'work report month report bore report pdf print picture share whatsapp bill amount balance pipes depth operator hours diesel owner'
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
            'Menu → Rigs & vehicles → a rig → a vehicle → Diesel tank: type the tank size (rig lorry starts at 400 L) and when to warn (10%, 20%, 30% or litres).',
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
            'Tap Menu, then Staff. Tap Add staff: only the name is a must. Mobile, pay per day or per month, address, reference, Aadhaar, licence and more are optional.',
            'Tap Mark today: present, half day or absent for each person. All present marks everyone at once.',
            'Tap a name to open their page: Give advance, Pay wages, today\'s attendance and this month.',
            'Wrong advance or wages? The owner taps that line in Account, then Delete.',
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
            'Tap Menu, then Stock. Casing pipes show how many pipes are left (feet under it). 5" pipes have their own row when you drill 4.75" bores.',
            'First time: Count pipes on the rig (or tap No pipes on the rig now). Tap the number and type it; − and + change it by one. Then Add purchase adds what you buy (cost per pipe needed). Count again saves the difference.',
            'Final bills take pipes out by themselves. Quotations and Drilling only do not.',
            'Other items: Add purchase › Other items (or Other items › Add stock), pick the item (End cap, MS pipe …), type how many and the cost. Final bills with that item take it out. Collar and welding are work: never counted.',
            'Pipe report: bought, used in bills, per bore and left now, for this month or the last 3 months. Diesel: litres and ₹ of all rigs, one rig or each vehicle.',
            'Two or more rigs: Move to another rig takes pipes and items off one rig and adds them to the other. Their value moves in Expenses too; no cash moves (owner and office staff).'
        ],
        example: '40 pipes on the rig + 5 bought = 45. A bill with 120 ft of 7" pipe (20 ft each) takes 6 → 39 left.',
        ui: ['Stock', 'Casing pipes', 'Other items', 'Add stock', 'Pipe report', 'Add purchase', 'Count pipes on the rig', 'Count again', 'No pipes on the rig now', 'Move to another rig', 'Value that goes with it'],
        go: null, words: 'stock pipe pipes 5 inch 5" 4.75 casing opening count purchase end cap ms pipe other items report monthly per bore left diesel tank fills move transfer shift rig to rig value all rigs'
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
            'Type ① Old bore (the depth already drilled) and ② Go down to (the final depth).',
            'The old part is charged at the old bore flushing rate, the new part at your slab rates.',
            'Feet drilled on Home, reports and Work log count only the new feet: 200 to 500 ft counts 300 ft.'
        ],
        example: 'Old bore 200 ft, flushing ₹40/ft: 200 × ₹40 = ₹8,000. The new feet after 200 ft go at your slab rates.',
        ui: ['Re-Bore', '① Old bore', 'Go down to', 'Flushing'],
        go: 'bill', words: 'rebore re-bore old bore flushing deepen'
    },
    {
        id: 'gst-bill', group: 'bill', icon: 'percent', title: 'GST bill and GST filing',
        short: 'Tax invoice with CGST + SGST (or IGST), and a file for your auditor.',
        steps: [
            'In New Bill, under Before you save, turn on GST 18%. The first time it asks for your GSTIN: type it and tap Save & turn GST on.',
            'Type the customer\'s GSTIN if they have one: it is checked as you type.',
            'Place of supply is the bore site\'s state. Your own state → CGST + SGST. Bore in another state → tap Place of supply and pick it → IGST.',
            'The bill prints as TAX INVOICE with SAC 995434, the place of supply and Authorised signatory.',
            'For filing: Bills › GST shows each month\'s GST bills and totals. Tap Download for GST filing, pick Month, Quarter or From – To, then Excel for your auditor or PDF list.'
        ],
        example: 'Bill ₹67,000 in Tamil Nadu: CGST 9% ₹6,030 + SGST 9% ₹6,030 = ₹79,060. Same bore in Karnataka: IGST 18% ₹12,060, same ₹79,060.',
        ui: ['Save & turn GST on', 'Place of supply', 'TAX INVOICE', 'Download for GST filing', 'Excel for your auditor'],
        go: 'history', words: 'gst tax invoice cgst sgst igst gstin filing gstr auditor excel pdf month quarter vari'
    },
    {
        id: 'reports', group: 'money', icon: 'file-text', title: 'Reports: Excel or PDF',
        short: 'Bills, payments, expenses, dealers, staff and work, for any dates.',
        steps: [
            'Open Menu, tap Reports. Tap the one you want: GST bills only, All bills, Payments received, To collect, Expenses, Dealers, Rigs I hire, Staff or Work log.',
            'Choose the dates: This month, Last month, 3 months, This year (Apr to Mar) or Choose dates. With more than one rig, choose the rig too.',
            'The total shows at once. Pick Excel or PDF, then Download, or Send on WhatsApp.',
            'Rigs I hire: choose one rig, then who it is for. The rig: only its work and money, never the party\'s price. Me only: your price and profit too, so it can only be downloaded.'
        ],
        example: 'For one shop: Reports › Dealers, choose Sri Balaji Pipes and This year. The file has every bill and payment, and what is still to pay.',
        ui: ['Payments received', 'To collect', 'This year (Apr to Mar)', 'Choose dates', 'Send on WhatsApp', 'Who is it for?', 'Me only'],
        go: 'reports', words: 'report download excel pdf auditor accounts date wise dealer wise statement list tax kanakku hired rig account'
    },
    {
        id: 'dealers', group: 'money', icon: 'store', title: 'Dealers: what you buy and what you owe',
        short: 'Pipe shops, bit shops, diesel bunks: every bill, payment and balance.',
        steps: [
            'Open Menu › Dealers (or Stock › Dealers) and tap Add dealer. Only the name is a must. Tap what you buy from them: Pipes, Bits, hammers, Spares, repair, Diesel, Other items.',
            'The dealer you used last is on top. Tap a kind to see only those shops.',
            'Diesel on credit: in the diesel entry choose Pay later. The bunk shows it under To pay. It counts as spent on the day you pay the bunk.',
            'Not buying from a shop now? Open it and tap Hide. Hidden dealers at the end of the list brings it back.'
        ],
        example: '100 L at ₹95 on credit from the bunk: To pay ₹9,500. At the end of the month tap Pay dealer ₹9,500 → All paid.',
        ui: ['Add dealer', 'Pay later', 'Pay dealer', 'Hidden dealers', 'Spares, repair'],
        go: null, words: 'dealer shop distributor bunk petrol diesel credit kadan due balance pipe bit supplier hide category'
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
            'The date is today or an earlier day. A cheque for a later day? Add it on the day the money comes.',
            'Add a remark if you want (cheque no., who paid), then Add Payment. A green Payment saved screen shows the amount, every payment so far and the balance still to collect. Tap Done, or Add another payment.'
        ],
        example: 'Bill ₹1,48,500, advance ₹20,000 → due ₹1,28,500. Tap ₹50K, pick UPI, remark "2nd payment" → due ₹78,500.',
        ui: ['Add Payment', 'Full Due', '+ Other', 'Cash in hand', 'To account', 'Payment saved', 'Add another payment'],
        go: 'history', words: 'payment paid received kaasu panam collect money balance mode upi gpay remark note'
    },
    {
        id: 'quick-menu', group: 'money', icon: 'list-checks', title: 'Quick menu',
        short: 'The pages you use most, one tap away.',
        steps: [
            'On Home the bar is always under the top bar. On other pages tap the box button next to 🔔 and it slides down.',
            'Tap Edit to choose the pages: turn one on or off, or move it with the arrows.',
            'Most used first: the app puts the pages you open most in front. If you move a page yourself, this turns off and your order stays.',
            'It is only for you, only on this phone. A message from DrillRig can show above it: tap ✕ to close it.'
        ],
        example: 'You open Expenses 20 times and Stock 5 times this month: Expenses comes first in the bar.',
        ui: ['Quick menu', 'Most used first', 'In the bar', 'Add more'],
        go: 'home', words: 'quick menu shortcut bar icon edit most used message wish box button'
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
            'On New Bill, go down to Before you save.',
            'Tap Advance received, type the amount and pick Cash, UPI or Bank. It comes off the balance. Only cash counts in your cash in hand.',
            'Tap Discount if you give one. ✕ clears it. Later, tap + Give discount while adding a payment.'
        ],
        example: 'Total ₹45,000, discount ₹1,000, advance ₹10,000 → Balance ₹34,000.',
        ui: ['Before you save', 'Advance received', 'Discount', 'Balance after advance', '+ Give discount'],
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
            'Two or more rigs: each card shows the rigs that use it. Tap Choose rigs to change it. On New Bill, the rig brings its own card.',
            'New bills use the new rates. Saved bills keep their own prices.'
        ],
        example: 'Change 7" pipe from ₹400 to ₹420: the next bill uses ₹420. Yesterday\'s saved bill still shows ₹400.',
        ui: ['Rates', 'Slab rates', 'Casing pipes', 'Other items', 'Choose rigs'],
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
            'Tap Rates, then Casing pipes. (On New Bill, tap the ₹ rate on a casing card to change it for that bill only.)',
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
        id: 'company', group: 'setup', icon: 'building-2', title: 'Business name and logo',
        short: 'What is printed on top of every bill.',
        steps: [
            'Tap Menu, then Company profile.',
            'Tap the picture on top to add or change your logo.',
            'Tap a row to change it: Name and slogan, Phone and address, Bill numbers, GST number, UPI QR, Note under the bill. Then Save.',
            'Tap See my bill to see how it looks for the customer.'
        ],
        example: 'Letters SM and next bill 101: your next bill is SM-101, then SM-102.',
        ui: ['Company profile', 'Name and slogan', 'Phone and address', 'Bill numbers', 'GST number', 'Note under the bill', 'See my bill'],
        go: 'company', words: 'company name logo gst phone address prefix bill number website slogan note footer thank you'
    },
    {
        id: 'my-number', group: 'setup', icon: 'smartphone', title: 'Change my mobile number',
        short: 'Your own number. You still sign in with the same Gmail.',
        steps: [
            'Tap Menu. Your number is on the card on top, under your Gmail.',
            'Tap Change, type the new number, then Save number.',
            'The number printed on your bills is separate: Menu, Company profile, Phone and address.'
        ],
        example: 'New SIM: Menu, Change, type 98427 12345, Save number. Your bills and your team stay as they are.',
        ui: ['Change', 'My mobile number', 'Save number', 'Phone and address'],
        go: 'menu', words: 'change my number mobile phone login sign in gmail new sim'
    },
    {
        id: 'team', group: 'setup', icon: 'users-round', title: 'Your team: who uses the app',
        short: 'Let your manager or office staff use DrillRig too.',
        steps: [
            'Tap Menu, then Team.',
            'Tap App users, then Add person. Type their mobile number and send the link on WhatsApp.',
            'Choose what they do: manager (one rig), office staff, view only or owner.',
            'View only is for a partner or auditor: tick what they can see. They can download, but cannot add, change or delete.',
            'Tap Rules to choose what managers and office staff can do.'
        ],
        example: 'Your office staff Murugan joins as "office": he can make bills but cannot delete them.',
        ui: ['Team', 'App users', 'Add person', 'View only', 'Rules'],
        go: 'team', words: 'staff team manager office driver rig invite worker view only partner auditor accountant see permission'
    },
    {
        id: 'hire', group: 'people', icon: 'rig', title: 'I hire a rig: rig cost, balance and my profit',
        short: 'For agents who take a bore, call a rig and bill the party.',
        steps: [
            'Menu, Company profile, What do you do? Tap I am an agent, or Both if you also have your own rig.',
            'Menu, Rigs I hire, Add a rig: name, mobile and your rate to that rig. Same per ft or Slab rates, bata and casing.',
            'New Bill: bill the party as usual. In Rig cost choose the rig, and whose pipe it was. The app shows what to pay the rig and your profit. The party never sees this.',
            'My pipe comes out of your Stock. Rig\'s pipe is added to what you pay the rig.',
            'Party gave the money to the rig? Record the payment and tap The rig. You then have less to pay the rig.',
            'Menu, Rigs I hire, tap the rig: every bore and payment. I paid notes your payment. Send account sends the list on WhatsApp, Excel / PDF makes a file. The party\'s price is not in them.'
        ],
        example: 'Party pays ₹67,000 for 500 ft. The rig takes ₹80 per ft and ₹2,000 bata = ₹42,000. Two of your pipes cost ₹10,000. Your profit is ₹15,000.',
        ui: ['What do you do?', 'I am an agent', 'Rigs I hire', 'Add a rig', 'Same per ft', 'Slab rates', 'Rig cost', 'My pipe', "Rig's pipe", 'Who got the money?', 'The rig', 'I paid', 'Send account', 'Excel / PDF'],
        go: null, words: 'agent broker hire rig rent owner commission profit balance pay party vadagai'
    },
    {
        id: 'rigs', group: 'setup', icon: 'rig', title: 'Rigs and vehicles',
        short: 'Add a rig, change its name, hide it. Add, edit, move or remove a vehicle.',
        steps: [
            'Tap Menu, then Rigs & vehicles. Tap a rig to see its vehicles.',
            'Tap ✏️ on a rig to change its name, lorry colour or bill prefix. Its support lorry gets the same colour.',
            'Tap Add rig for a new rig: it gets its own bill numbers and its own plan, an extra charge later, free now. Its vehicles are added inside it: tap the rig, then Add vehicle / machine. Vehicles need no plan.',
            'Not using a rig? Tap ✏️, then Hide this rig. Its bills stay. Hidden rigs → Show again brings it back.',
            'On a vehicle, ✏️ changes it. Which rig is it with? moves it to another rig. Remove this vehicle takes it out. A compressor has six colours to choose from.'
        ],
        example: 'Rig 2 is sold: open Rigs & vehicles, ✏️ on Rig 2, Hide this rig. Its old bills are still in Bills, and no new bill goes on it.',
        ui: ['Rigs & vehicles', 'Add rig', 'Add vehicle / machine', 'Lorry colour', 'Compressor colour', 'Hide this rig', 'Hidden rigs', 'Show again', 'Which rig is it with?', 'Remove this vehicle'],
        go: 'vehicles', words: 'rig lorry vehicle add rename name change hide remove delete move second rig 2 plan charge colour color picture'
    },
    {
        id: 'upiqr', group: 'setup', icon: 'qr-code', title: 'UPI QR on your bill',
        short: 'Type your UPI ID once. Every bill gets a QR.',
        steps: [
            'Tap Menu, then Company profile, then UPI QR.',
            'Type your UPI ID (like 9876543210@ybl). The QR comes at once.',
            'Scan it with another phone: your name must show. Then Save.',
            'The customer scans the bill and pays you. Then enter the payment on the bill.'
        ],
        example: 'Only a mobile number does not work in a QR. In GPay tap your photo at the top: the UPI ID is under your name.',
        ui: ['Company profile', 'UPI QR', 'Your UPI ID'],
        go: 'upi', words: 'upi qr code gpay phonepe paytm scan pay payment id'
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
        id: 'offers', group: 'setup', icon: 'gift', title: 'Refer and earn, My plan',
        short: 'Free days when a friend joins. My plan shows till which day you can use DrillRig.',
        steps: [
            'Tap Menu, then Refer and earn. Share your link with another rig owner.',
            'When they have made 6 bills and used DrillRig for 10 days, you both get free days. You see how far each friend is.',
            'Menu, then My plan: the date for each rig, and how you got the days. A coupon code goes here too.'
        ],
        example: 'You have 1 rig. A friend joins on 1 January and makes 6 bills by 8 January: on 11 January you get 30 days, they get 15 days.',
        ui: ['Refer and earn', 'My plan'],
        go: 'refer', words: 'offer coupon referral free days share friend plan validity till date subscription'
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
            'Once a day, when you open the app, "Today\'s reminders" shows what is due: the red ones are late.',
            'Tap a row to do it now, or Open all to see everything in 🔔 Notifications.',
            'Later closes it for today. It shows again the same day only when a new reminder comes.',
            'It waits while sign-in or another popup is open, so only one shows at a time. 🔔 at the top always has the full list.',
            '🔔 Notifications has three parts. Needs your OK: questions from staff. To do: papers, service, EMI, stock. Today: new bills and payments (owner only). Tap a row to open it. Later is inside.',
            'Menu › Phone alerts sends messages to this phone, even when DrillRig is closed. Owner: New bill, Payment taken, Needs your OK and Person joined come at once. Reminders come once a day at the time you pick. A message has buttons under it: Open bill, New date, or Tomorrow to close it.'
        ],
        example: 'Morning, you open DrillRig: Today\'s reminders shows "Insurance, Rig 1" and "2 days late". Tap it, then Renewed. Open the app again at noon: no popup.',
        ui: ["Today's reminders", 'Open all', 'Later', 'Notifications', 'To do', 'Phone alerts', 'New bill', 'Payment taken', 'Needs your OK', 'Person joined'],
        go: null, words: 'reminder reminders notification notifications bell alert alerts due popup open papers insurance service emi instant message phone'
    },
    {
        id: 'askowner', group: 'setup', icon: 'key', title: "Ask the owner, and the owner's OK",
        short: 'Staff ask; the owner taps Allow on the phone.',
        steps: [
            'Staff: to skip work details, change or remove a payment, or delete a bill, tap it as usual. Ask the owner opens; tap Ask now.',
            'Owner: the message comes at once. Tap Allow or Don\'t allow on it, or open 🔔 and answer under Needs your OK.',
            'After Allow, the change is done by itself. Only exactly what was asked is allowed.',
            'Owner: Menu → Team → Rules has a switch for each. Give a discount and Change a saved bill\'s total are off at first; turn them on and staff must ask before saving.'
        ],
        example: 'Kumar typed ₹5,000 but the customer paid ₹50,000. He taps ✏️, types 50000 and Save. You get "Kumar needs your OK"; tap Allow and the bill is right.',
        ui: ['Ask the owner', 'Ask now', 'Needs your OK', 'Allow', "Don't allow", 'Give a discount'],
        go: 'team', words: 'approval approve permission ask owner allow ok refuse manager staff skip delete discount payment change remove'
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
        short: 'A problem, an idea or a question: write to us in the app.',
        steps: [
            'Tap Menu, then Support, then "Write to us".',
            'Pick Problem, Idea or Question. Write in your own words, in Tamil or English, and tap Send.',
            'Our answer comes in "My tickets". Is it OK now? Tap "Yes, thank you" or "Not yet".',
            'Or tap WhatsApp, Call or Instagram (@maniraja__). To send a picture of the screen, use WhatsApp.'
        ],
        example: 'You write "The casing amount is not on the PDF". We look, fix it and answer in My tickets. If it is still wrong, tap Not yet.',
        ui: ['<strong>Support</strong>', '@maniraja__', 'Write to us', 'My tickets', 'Yes, thank you', 'Not yet'],
        go: 'support', words: 'help support call whatsapp instagram problem contact complaint feedback idea question ticket write answer'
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
