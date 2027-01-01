// The in-app Help guide (owner, 4 Dec 2026: "ellame solra mari, romba simple ah icon oda, search venum").
// One topic = one job a rig owner wants to do. Short title, one line, then a few numbered steps in
// plain words, at most 6 (owner, 24 Dec 2026: short). `more` = "Good to know", closed until tapped.
// `go` = what "Show me" opens ('page:Stock' = that page of Menu, only when this person has it). `words` = extra search words (Tanglish too).
// Keep the steps true to the screens: when a screen changes, change its topic here.
// `example` = one worked example with real numbers (owner, 8 Dec 2026: always explain with an example).
// `ui` = words that must be on the screens (index.html or src). tests/helpGuide.test.js fails when one
// is gone, so a renamed button can never leave the guide out of date.

import { inIosApp } from '../../platform/iosApp.js';
export const HELP_GROUPS = [
    { id: 'bill', title: 'Bills', icon: 'receipt' },
    { id: 'money', title: 'Money', icon: 'indian-rupee' },
    { id: 'stock', title: 'Stock, bits & diesel', icon: 'stock' },
    { id: 'people', title: 'Customers & agents', icon: 'users' },
    { id: 'setup', title: 'Your business', icon: 'building-2' },
    { id: 'phone', title: 'Phone & backup', icon: 'phone-user' }
];
/** On top of the Help guide: [topic, short name]. */
export const MOST_ASKED = [['new-bill', 'Make a bill'], ['whatsapp', 'Send a bill on WhatsApp'], ['payment', 'Record a payment'], ['rates', 'Change my rates']];

export const HELP_TOPICS = [
    {
        id: 'new-bill', group: 'bill', icon: 'file-plus-2', title: 'Make a bill',
        short: 'Customer, depth, pipes, then Preview & Save. About 2 minutes.',
        steps: [
            'Tap the green New Bill button at the bottom.',
            'Pick the customer, or type a name and tap Add as new customer. Type the site location.',
            'Tap the depth and type the feet. The amount comes by itself.',
            'Type the casing feet, and tap an Other items chip if you used any.',
            'Check the total in Bill so far. Tap Preview & Save.'
        ],
        more: [
            '− and + move the depth 50 ft. "+1 rod" beside Depth adds one drill rod, 20 ft.',
            'Rods of another length? Tap the depth, then Rod length: 5 to 30 ft. The box also says how many rods the depth is.',
            'The amount comes from your slab rates.',
            'Tap the Rate box to change the rate for this bill only. The small calculator beside it shows your rate card.'
        ],
        example: '450 ft on the standard ₹90 rate: 300 ft × ₹90 + 100 ft × ₹100 + 50 ft × ₹120 = ₹43,000. Add bata ₹2,000 → total ₹45,000.',
        ui: ['New Bill', '+1 rod', 'Rod length', 'as new customer', 'Service Site Location', 'Bill total now', 'Bill so far', 'Preview & Save'],
        go: 'bill', words: 'new bill invoice bore drilling depth feet podu create make rod rods length'
    },
    {
        id: 'many-bores', group: 'bill', icon: 'file-plus-2', title: 'Several bores in one bill, 4.75" bores',
        short: 'One party, two or more bores: one bill, one total.',
        steps: [
            'Type the depth of the first bore, then tap Add another bore under it.',
            'Type the depth of the new bore, and its casing feet if any.',
            'Small bore? Tap 4.75" at Bore size.',
            'Tap Preview & Save: one bill, one total.'
        ],
        more: [
            'The new bore copies the size, rate and bata of the first one.',
            'Tap a closed bore to open and change it. The red bin takes it off the bill.',
            '4.75" brings its own rates, bata, 5" and 7" casing, and + starts the depth at 200 ft. Another size brings your usual rates back.',
            'Tap the small calculator beside Rate to see or change the rate for each 100 ft.'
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
        example: 'With no business name set yet, the sample shows DrillRig Borewells on top, so you can see the layout first.',
        ui: ['Make your first bill', 'See a sample bill'],
        go: 'sample', words: 'demo example try test model'
    },
    {
        id: 'whatsapp', group: 'bill', icon: 'whatsapp', title: 'Send a bill on WhatsApp',
        short: 'As a message, as a PDF or as a picture.',
        steps: [
            'Save the bill. The buttons are under it, and in Bills when you open a bill.',
            'Message: tap WhatsApp. The customer\'s chat opens with the bill written in it. Tap send there.',
            'PDF: tap PDF, then Send on WhatsApp. Your phone shows its Share list: tap WhatsApp and pick the customer.',
            'Picture: tap Share, then WhatsApp and the customer.',
            'On a computer PDF is saved in Downloads. In WhatsApp tap the clip, Document, and pick it.'
        ],
        example: 'Bill SM-101 for Ravi Kumar: tap PDF, Send on WhatsApp, WhatsApp, Ravi Kumar. He gets the bill as a PDF.',
        ui: ['WhatsApp', 'PDF', 'Send on WhatsApp', 'Share', 'Save on this phone'],
        go: 'history', words: 'share pdf invoice send anuppu message picture image document file download'
    },
    {
        id: 'work', group: 'bill', icon: 'clipboard-list', title: 'Work details: hour meter, team, bit',
        short: 'For you and your managers. About 10 seconds a bore. Never on the customer\'s bill.',
        steps: [
            'Save a Final Bill, then tap Add work details (or tap the bill in Work log).',
            'Hour meter now: type only the last 2 digits. After 1,288, type 94 for 1,294.',
            'Look at the rest: the operator, the bit and the hammer are there already.',
            'Something else today? Tap Change next to it and choose.',
            'Tap Save. You see feet per hour and the diesel of this bore.'
        ],
        more: [
            'Bores that wait: Work log → Fill them now, one by one. The oldest comes first; Save opens the next one.',
            'Only the last reading known? Open the last bore: the hours are shared between the bores by their feet. Tap Save all 3 bores. I know each reading fills them one by one.',
            'Two or more bits? After saving, Next bore says which one to take: the one with the least feet left that is still enough. Tap it to see all, and choose.',
            'The reading before the bore is the last one of this rig; only the owner changes it. Feet per hour: green from 80, orange 60 to 79, red under 60. Details › opens the Compressor page.',
            'The operator changes after every bore: the other one is chosen, and the page says who drilled the last bore. Somebody else, or both? Tap Change.',
            'The feet and feet per hour count for the operator you choose, a bore of two is shared, half each. Everybody\'s attendance is separate: Menu → Staff → Mark today.',
            'Work log → Operators: feet, bores and average feet per hour of each operator, for a month or all.',
            'Bit size: a bit you used before starts 0.5 mm smaller than at its last bore. Check it with − / +. A bigger size than last time is asked about, with the bill where you gave it.',
            'Change opens the bit list, biggest size first; Add new bit adds one.',
            'Hour meter: a number past the next bore, more than 24 hrs for one bore, or too fast for a rig is said in yellow. You can still save.',
            'A bore with casing pipe shows the OB hammer too. The casing feet come from the bill: nothing to type.',
            'Bit changed in the middle? Tap + Bit changed in this bore and type the depth: each one gets its own feet.',
            'Work details saved, with the hour meter: the owner sees "You may have earned about ₹…" for that bore. Nobody else sees it.',
            'After saving, Needs attention shows compressor service, a bit at your size or a hammer past its feet.',
            'Menu → Team → Rules → Work details before next bill: the last bore\'s details open before a new bill. Choose Who can skip there. If you never used it, DrillRig asks you once; Not for me turns it off.'
        ],
        example: '600 ft new bore, hour meter 1,248.5 → 1,254.5 = 6 hrs, so 100 ft/hr. Air filter every 250 hrs, last at 1,000 → ⚠️ Air filter 4.5 hrs over → Details › → Mark serviced. Diesel: 6 hrs × 62 L = about 372 L.',
        ui: ['Add work details', 'Hour meter now', 'Both', 'Two of them drilled this bore', 'Add operator', 'None of them', 'Operators', '+ Bit changed in this bore', '+ Hammer changed in this bore', 'Save without the hour meter', 'Fill them now, one by one', 'I know each reading', 'More about this bore', 'Needs attention', 'Mark serviced', 'Work details before next bill', 'Who can skip', 'Skip this time', 'Not for me', 'Work log'],
        go: 'history', words: 'work details add new bit hour meter rpm compressor hours operator two operators both average feet who drilled helper team bit hammer ft per hour speed work log which bit next bore best share hours several bores one reading last 2 digits start locked compressor service air filter oil separator diesel per hour skip before next bill gate'
    },
    {
        id: 'work-report', group: 'bill', icon: 'file-text', title: 'Work report (like a bill)',
        short: 'Only for you, the owner. One bore or one month of a rig, ready to save as PDF or share.',
        steps: [
            'One bore: Menu → Work log, tap the bore, then Work report.',
            'One month: Work log → Month report. ‹ › changes the month.',
            'Tap PDF, Print, WhatsApp or Picture.'
        ],
        more: [
            'One bore shows the bill, customer, depth, pipes, Paid and Balance to collect, then hour meter, diesel, bit, hammer and team.',
            'A month has one row for every bore, with totals. Below: Pipes used, Operators, Compressor & diesel, Bits, Hammers.',
            'More than one rig? Pick the rig on the month page. Tap the report to zoom.'
        ],
        example: 'December, Rig 1: 18 bores, 7,600 ft, billed ₹12,45,000, to collect ₹2,65,000, 142 hrs at 55 ft/hr, diesel about 8,800 L.',
        ui: ['Work report', 'Report', 'Month report', 'PDF', 'Print', 'WhatsApp', 'Picture', 'Balance to collect', 'Pipes used', 'Hammers'],
        go: 'history', words: 'work report month report bore report pdf print picture share whatsapp bill amount balance pipes depth operator hours diesel owner'
    },
    {
        id: 'buy-bits', group: 'stock', icon: 'shopping-cart', title: 'Buy bits and hammers',
        short: 'Who you bought from, what, the price. Pay now or later.',
        steps: [
            'Tap Menu, Stock, then Add purchase. Tap the picture: Bit, Hammer or OB hammer.',
            'The last shop is already chosen. Another one? Tap it, or + New.',
            'Tap the brand and type the price. A bit also has its size.',
            'Tap Paid in full, Part paid or Pay later. Save says what it saves.'
        ],
        more: [
            'The same as last time? Tap it under Buy the same again: count, price and shop are filled in, you only check and save.',
            'The last price fills in by itself. One more bit is for more bits in one bill. ✕ takes a wrong one out.',
            'OB hammer = the one that drills the casing pipe feet. Hammer = the one that drills the rest of the bore.',
            'Bits and hammers are kept apart. A hammer from the same shop? Tap Add in the popup after saving: shop, bill number and date are filled in.',
            'Paid now goes to Expenses. Menu → Dealers shows what you owe each shop.'
        ],
        example: '2 Mission bits at ₹9,200 from Balaji Traders = ₹18,400. Paid now ₹8,400 → ₹10,000 to pay later.',
        ui: ['Add purchase', 'What did you buy?', 'Buy the same again', 'Paid in full', 'Part paid', 'Pay later'],
        go: 'page:Stock', words: 'bit hammer ob hammer casing hammer purchase buy distributor dealer shop supplier credit due pay later price cheaper brand'
    },
    {
        id: 'tool-care', group: 'stock', icon: 'wrench', title: 'Bit life and hammer service',
        short: 'Each bit\'s size from start to end, dealer returns, hammer feet and service.',
        steps: [
            'Menu → Stock → Bits, Hammers or OB hammers.',
            'Tap a bit: Start to end shows how its size went down.',
            'Bit finished? End it: Send to dealer, Kept in godown, Life over or Sold as scrap.',
            'Tap a hammer, then Serviced: date, what was done, cost.'
        ],
        more: [
            'Bit warning size: 160, 158, 155 or Other. At that size Work details shows a light warning. The bit stays in use till you end it.',
            'Send to dealer waits as Pending. Dealer answer: Repaired and given back, Refund money (goes to income) or Not accepted.',
            'Feet come from your bills by themselves. The OB hammer gets the casing pipe feet, the hammer and the bit get the rest: 500 ft bore with 100 ft casing = OB hammer 100 ft, hammer 400 ft. Feet from each bill shows it bill by bill.',
            'A hammer warns after 10,000 ft, an OB hammer after 15,000 ft. Change it in Hammer feet & service. The service cost goes to Expenses.',
            'Want a reminder? Set Service a hammer every (ft).',
            'Bought used, or it drilled before DrillRig? Tap it, then Adjust beside its feet, and type all the feet it has run.'
        ],
        example: 'New bit 165 mm. Point 1: 164.5 mm, point 2: 163.5 mm (−1). Crack at 161 mm → Send to dealer → Pending. Dealer gives ₹3,000 back → Refund money → +₹3,000 in Money.',
        ui: ['Bit warning size', 'Send to dealer', 'Refund money', 'Kept in godown', 'Serviced', 'Service a hammer every (ft)', 'Service due', 'Hammer feet & service', 'Feet from each bill', 'Adjust'],
        go: 'page:Stock', words: 'ob hammer casing feet overburden adjust feet old used second hand hammer service piston chuck o-ring foot valve repair bit sharpen sharpening size mm warning 160 158 155 dealer replacement refund crack damage bottom cut godown office scrap life over maintenance reminder due'
    },
    {
        id: 'diesel-tank', group: 'stock', icon: 'fuel', title: 'Diesel left in each vehicle',
        short: 'Pick the vehicle when you buy diesel. See about how much is left.',
        steps: [
            'Menu → Rigs & vehicles → a rig → a vehicle → Diesel tank: type the tank size.',
            'Bought diesel? Expenses → Add expense → type the amount → Diesel → tap the vehicle, type the litres.',
            'After Save the line on top says how many litres are in the tank now.',
            'Stock → Diesel shows about how much is left in each tank.',
            'Not right? Tap the tank, then Adjust: type what is really in it and tap why.'
        ],
        more: [
            'A rig lorry starts at 400 L. Choose when to warn: 10%, 20%, 30% or litres.',
            'Support lorry: choose if its diesel is used by the lorry or the compressor.',
            'Discount per litre: only "You pay" goes to Expenses.',
            'More litres than the tank takes shows a red box: Make it the right litres, Change tank size, or tick Litres are right.',
            'Below the warn level a card shows in 🔔 Notifications, and on the phone if Phone alerts are on. It goes away after the next fill.'
        ],
        example: 'Support lorry tank 3,000 L. 2,000 L at ₹94.50 with ₹1.50 off → You pay ₹1,86,000 (₹93.00 per litre). Compressor uses about 35 L per hour.',
        ui: ['Into which vehicle?', 'More', 'Discount', 'You pay', 'Litres are right, save anyway', 'Adjust', 'Tank settings', 'Diesel tank'],
        go: 'page:Stock', words: 'adjust adjustment wrong leak correct diesel fuel tank litre litres bunk discount vehicle lorry compressor low alert hour meter per hour per bore'
    },
    {
        id: 'profit', group: 'money', icon: 'trending-up', title: 'Profit & Loss: what every bore earned',
        short: 'About how much you earn, and where it goes. Only the owner sees it.',
        steps: [
            'Menu → Profit & Loss. Month shows the profit and how it adds up.',
            'Bores: every bore with its own profit. Tap one to see diesel, pipes, bit, staff and food.',
            'A cost is not right? Tap its pencil, type yours, Save. DrillRig remembers it.',
            'Price check: type depth, casing and your price a foot, before you say yes to a customer.',
            'What DrillRig has learned: answer its question when one is waiting.'
        ],
        more: [
            'You set nothing. It learns from your own diesel, attendance, food, bit and pipe entries, and new ones count more.',
            'Diesel, pipes and bits count when a bore uses them, not on the day you pay. What you paid is under Money that moved.',
            'EMI, papers, service and office belong to the month, not to one bore.',
            'Compressor hours in Work details make it closer, and show what every hour gave. After you save them, the profit of that bore is on the same page.',
            'It says "about": a guide for you, not an account. The bill never changes.'
        ],
        example: 'Bill ₹85,900 − diesel ₹43,100 − pipes ₹11,200 − bit and hammer ₹5,200 − agent ₹2,500 − staff ₹2,000 − food ₹800 = about ₹21,000. In 6.4 hours: about ₹3,300 an hour.',
        ui: ['Profit & Loss', 'Price check', 'What DrillRig has learned', 'How it adds up', 'Do not go below', 'Money that moved', 'Looks right'],
        go: 'page:Profit & Loss', words: 'profit loss p&l pnl net labam laabam nastam nashtam earn earned margin cost of a bore per hour rpm compressor price quote rate to ask minimum money rig wise'
    },
    {
        id: 'staff-wages', group: 'money', icon: 'hard-hat', title: 'Staff: attendance and wages',
        short: 'Each person with their advance left or wages to pay, like a passbook.',
        steps: [
            'Tap Menu, then Staff. Tap Add staff: only the name is a must.',
            'Tap Mark today: present, half day or absent.',
            'Tap a name, then Give advance or Pay wages.',
            'Account shows every day and every rupee, with the balance.'
        ],
        more: [
            'Pay per day or per month, mobile, address, Aadhaar and licence are optional.',
            'All present marks everyone at once.',
            'Attendance reminder: choose the time. It comes every day at that time, only when somebody is not marked. With Phone alerts on it also comes as a phone message.',
            'Wrong advance or wages? The owner taps that line in Account, then Delete.',
            'Share as picture sends the account on WhatsApp.'
        ],
        example: 'Kumar ₹900 a day takes ₹5,000 advance. Kumar works 3 days = ₹2,700, so Advance left ₹2,300. Monthly ₹15,000: 2 days absent in a 30-day month = ₹14,000.',
        ui: ['Staff', 'Add staff', 'Mark today', 'All present', 'Attendance reminder', 'Give advance', 'Pay wages', 'Account', 'Advance left', 'Share as picture', 'Per month'],
        go: 'page:Staff', words: 'staff worker workers attendance remind reminder time present absent half day wages salary monthly advance coolie labour operator driver helper payroll aadhaar licence address reference passbook account'
    },
    {
        id: 'expenses', group: 'money', icon: 'wallet', title: 'Expenses of the day',
        short: 'Diesel, staff advance, food, service: tap the picture, type the amount, Save. ‹ › for other days.',
        steps: [
            'Tap Expenses at the bottom, then Add expense.',
            'Cash or UPI, the date and the rig are on top. Change one only if it is wrong. Then type the amount, for example 120.',
            'Tap the picture: Tea. It is saved. Type the next one at once.',
            'Day book: see Cash in hand tonight and count your cash.'
        ],
        more: [
            'Not there? Tap More: all names with pictures. Or type your own name, a picture comes by itself.',
            'The names you use most come first by themselves. Same amount as before? One tap on top.',
            'Note: its box opens when you type the amount. Write one only if you want, before you tap the picture. More than one rig? Tap the rig on top of Expenses to see one or all.',
            'Diesel: the amount you typed stays. Type the litres and the price of one litre changes by itself, or type the price and the litres change. Discount, pay later and From a vehicle are under More.',
            'Staff: the amount, Cash or UPI, date and note go along, also when you tap another person or Wages.',
            '‹ › or a tap on the date opens another day.',
            'Month and Year on top: what was spent in December or in 2026, beside the time before, where it went, and every day or month. Tap one to open it.',
            'More than one rig? On Month and Year you can also choose All rigs. Tap a picture there (Tea) to see all its lines.',
            'Staff advance and Wages also go into that person\'s account on the Staff page.',
            'Owner: Everyone / Me / a manager\'s name shows whose lines. A manager\'s lines say "by" and their name.',
            'The same expense of ₹500 or more is there already for that day? The app says so. Tap Save again only if it was paid twice.',
            'Day book: Cash at start + Got − Spent = Cash in hand tonight.',
            'The cash you counted is not the same? Owner: Day book, tap the name, then Adjust cash. It is one line, never an expense.',
            'Manager: Cash with you is on top. Tap Give cash back to owner; the owner ticks Received ✓.'
        ],
        example: 'Morning ₹12,000 + bill cash ₹25,000 − diesel ₹19,000 − advance to Kumar ₹2,000 − service ₹1,000 = Cash in hand tonight ₹15,000.',
        ui: ['Expenses', 'Add expense', 'Month', 'Year', 'All rigs', 'Where it went', 'Spent today', 'Same as before, one tap', 'Spares', 'Everyone', 'Day book', 'Cash in hand tonight', 'Adjust cash', 'Cash with you', 'Give cash back to owner', 'Received ✓', 'Cash in hand now'],
        go: 'page:Expenses', words: 'adjust adjustment short extra correct expense expenses daily monthly yearly month year wise day book cash in hand spent kharcha food tea water puncture toll icon picture category own name repair service transport diesel wages advance spares petty cash hand over give cash back keypad'
    },
    {
        id: 'pipe-stock', group: 'stock', icon: 'cylinder', title: 'Pipe stock and other items',
        short: 'Pipes on the rig, end caps and MS pipe, and what was used each month.',
        steps: [
            'Tap Menu, then Stock.',
            'First time: tap Count pipes on the rig and type how many.',
            'Bought pipes? Tap Add purchase, then Casing pipes: how many, price, paid or not.',
            'Final bills take the pipes out by themselves.'
        ],
        more: [
            'First purchase and never counted? Add purchase asks once: Were pipes on the rig already? Then both are saved together.',
            'Never counted? New Bill asks once under the casing pipes: How many pipes are left? Type it there. Not now hides it for 10 bills.',
            'No pipes yet? Tap No pipes on the rig now.',
            'The app is not right? Tap Adjust: type what is really there and tap why (cut, given, lost, found). Undo is there after Save. Pipes, 5" pipes, End cap and other items all have it.',
            '5" pipes have their own row when you drill 4.75" bores. Quotations and Drilling only do not take pipes out.',
            'Other items (End cap, MS pipe …): Add purchase › Other items. Collar and welding are work: never counted.',
            'Pipe report: bought, used, per bore and left, for this month or the last 3 months.',
            'Two or more rigs: Move to another rig takes pipes and items off one rig and adds them to the other, with their value. No cash moves.'
        ],
        example: '40 pipes on the rig + 5 bought = 45. A bill with 120 ft of 7" pipe (20 ft each) takes 6 → 39 left.',
        ui: ['Stock', 'Casing pipes', 'Other items', 'Add stock', 'Pipe report', 'Add purchase', 'Count pipes on the rig', 'Adjust', 'No pipes on the rig now', 'Move to another rig', 'Value that goes with it'],
        go: 'page:Stock', words: 'adjust adjustment count again wrong damaged lost stock pipe pipes 5 inch 5" 4.75 casing opening count purchase end cap ms pipe other items report monthly per bore left diesel tank fills move transfer shift rig to rig value all rigs'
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
        go: 'bill', words: 'estimate quote rate quotation price phone call how much evlo tell customer calls'
    },
    {
        id: 'rebore', group: 'bill', icon: 'rotate-ccw', title: 'Re-bore (old bore)',
        short: 'Old bore deepened: old depth is charged at the flushing rate.',
        steps: [
            'Open New Bill and tap Re-Bore at the top.',
            '① Old bore: type the depth already drilled.',
            '② Go down to: type the final depth.',
            'Preview & Save.'
        ],
        more: [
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
            'In New Bill, under Before you save, turn on GST 18%. The first time, type your GSTIN and tap Save & turn GST on.',
            'Type the customer\'s GSTIN if they have one.',
            'Bore in another state? Tap Place of supply and pick it.',
            'Preview & Save: it prints as TAX INVOICE.',
            'For filing: Bills › GST, then Download for GST filing.'
        ],
        more: [
            'Your own state gives CGST + SGST. Another state gives IGST.',
            'The customer\'s GSTIN is checked as you type. The bill shows SAC 995434 and Authorised signatory.',
            'For filing pick Month, Quarter or From – To, then Excel for your auditor or PDF list.'
        ],
        example: 'Bill ₹67,000 in Tamil Nadu: CGST 9% ₹6,030 + SGST 9% ₹6,030 = ₹79,060. Same bore in Karnataka: IGST 18% ₹12,060, same ₹79,060.',
        ui: ['Save & turn GST on', 'Place of supply', 'TAX INVOICE', 'Download for GST filing', 'Excel for your auditor'],
        go: 'history', words: 'gst tax invoice cgst sgst igst gstin filing gstr auditor excel pdf month quarter vari'
    },
    {
        id: 'reports', group: 'money', icon: 'file-text', title: 'Reports: Excel or PDF',
        short: 'Everything in one file, or only bills, payments, expenses, dealers, staff, work. For one month, a year or any dates.',
        steps: [
            'Open Menu, tap Reports.',
            'Tap the one you want: Full report has everything in one file. Or All bills, Payments received, To collect, Expenses …',
            'Choose the dates. One month: pick the month.',
            'Pick Excel or PDF, then Download or Send on WhatsApp.'
        ],
        more: [
            'Full report: month by month what was billed, received, spent and left, then the bills, the payments and the expenses.',
            'To see it on the phone: Home, Full report. ‹ › goes from month to month; This year or All shows one line for each month, tap one to open it.',
            'There you can search a bill by name, bill no., place or mobile, and tap Not paid to see who still owes.',
            'Dates: This month, Last month, One month, 3 months, This year (Apr to Mar) or Choose dates. With more than one rig, choose the rig too.',
            'Also there: GST bills only, Dealers, Rigs I hire, Staff and Work log.',
            'Rigs I hire: The rig gets only its work and money, never the party\'s price. Me only has your price and profit too, so it can only be downloaded.'
        ],
        example: 'For one shop: Reports › Dealers, choose Sri Balaji Pipes and This year. The file has every bill and payment, and what is still to pay.',
        ui: ['Full report', 'One month', 'Not paid', 'Payments received', 'To collect', 'This year (Apr to Mar)', 'Choose dates', 'Send on WhatsApp', 'Who is it for?', 'Me only'],
        go: 'reports', words: 'full report month wise monthly year business report search bill report download excel pdf auditor accounts date wise dealer wise statement list tax kanakku hired rig account'
    },
    {
        id: 'dealers', group: 'stock', icon: 'store', title: 'Dealers: what you owe each shop',
        short: 'Pipe shops, bit shops, diesel bunks: every bill, payment and balance.',
        steps: [
            'Open Menu › Dealers and tap Add dealer on top. Only the name is a must.',
            'When you buy, tap Add purchase, pick the dealer and choose Pay later.',
            'Open the dealer to see the balance. Tap Pay dealer when you pay.'
        ],
        more: [
            'Tap what you buy from them: Pipes, Bits, Hammers, Spares, repair, Diesel, Other items. Tap a kind to see only those shops.',
            'Diesel on credit counts as spent on the day you pay the bunk.',
            'Not buying from a shop now? Open it and tap Hide. Hidden dealers at the end of the list brings it back.'
        ],
        example: '100 L at ₹95 on credit from the bunk: To pay ₹9,500. At the end of the month tap Pay dealer ₹9,500 → All paid.',
        ui: ['Add dealer', 'Pay later', 'Pay dealer', 'Hidden dealers', 'Spares, repair'],
        go: 'page:Dealers|Stock', words: 'dealer shop distributor bunk petrol diesel credit kadan due balance pipe bit supplier hide category'
    },
    {
        id: 'papers', group: 'setup', icon: 'file-text', title: 'Papers and service of vehicles',
        short: 'Insurance, FC, permit, road tax and oil service: DrillRig tells you before the day.',
        steps: [
            'Menu → Rigs & vehicles, tap the rig, then Edit on the vehicle.',
            'Papers (valid till): type the last date of each paper you have.',
            'Service reminder: every how many km or hours, and the meter at the last service.',
            'Renewed a paper? Open Papers, tap Renewed: the new date and what you paid.',
            'Service done? Open Service, tap Done: the meter, what was done and the cost.'
        ],
        more: [
            'A paper is told from 15 days before its date: in 🔔 Notifications, and on the phone if Phone alerts are on.',
            'Service shows as Soon in its last 10%: the last 25 hours of 250, the last 1,000 km of 10,000.',
            'Compressor hours come from Work details. For a lorry tap Update readings and type the km.',
            'Your own paper or service: tap Other paper or Another service and type its name.',
            'What you paid goes to Expenses. Nothing of this is printed on a bill.'
        ],
        example: 'Insurance of Rig 1 ends on 20 January: from 5 January the reminder shows. Paid ₹18,000: tap Renewed, the next date is a year later.',
        ui: ['Papers (valid till)', 'Service reminder', 'Renewed', 'Update readings', 'Other paper', 'Another service'],
        go: 'vehicles', words: 'papers insurance fc fitness permit road tax puc pollution national green tax expiry valid renew renewal service oil filter km hours vehicle lorry compressor reminder date'
    },
    {
        id: 'emi', group: 'money', icon: 'landmark', title: 'EMI and value of the rig',
        short: 'A reminder before the EMI day. Only the owner sees it.',
        steps: [
            'Menu → Rigs & vehicles, tap the rig, then Value & loan.',
            'Loan EMI reminder: tap Yes, remind me. Type the amount, the day of the month and the bank.',
            'Choose Remind me: 1 or 3 days before. Save.',
            'When you have paid, tap Paid on the reminder. It goes to Expenses.'
        ],
        more: [
            'Home, To pay shows this month\'s EMI with salary and shops.',
            'Paid by mistake? The bin beside Last EMI paid takes it back.',
            'Loan over? Tap Loan closed (stop reminders).',
            'What you paid for each vehicle is only for you: managers and staff never see it.'
        ],
        example: 'EMI ₹85,000 on the 10th, 3 days before: on the 7th DrillRig tells you. Tap Paid on the 10th, and ₹85,000 is in Expenses.',
        ui: ['Value & loan', 'Loan EMI reminder', 'Yes, remind me', 'Remind me', 'Loan closed (stop reminders)'],
        go: 'vehicles', words: 'emi loan bank finance due monthly reminder rig value price paid thavanai interest'
    },
    {
        id: 'recycle-bin', group: 'bill', icon: 'trash-2', title: 'Bring back a deleted bill',
        short: 'Deleted bills and customers stay 30 days in the Recycle bin.',
        steps: [
            'Deleted just now? Tap Undo at the bottom.',
            'Later: Menu → Recycle bin.',
            'Tap Restore on the bill or the customer. It is back in the list.'
        ],
        more: [
            'The bin is on the phone where it was deleted. Look on that phone.',
            'Each line shows how many days are left. After 30 days it goes away by itself.',
            'Delete forever cannot be brought back.'
        ],
        example: 'SM-104 was deleted by mistake on Monday. On Thursday: Menu, Recycle bin, Restore. SM-104 is in Bills again with its payments.',
        ui: ['Recycle bin', 'Restore', 'Delete forever'],
        go: 'page:Recycle bin', words: 'recycle bin deleted delete restore undo bring back lost bill customer trash mistake'
    },
    {
        id: 'whatsapp-bill', group: 'setup', icon: 'whatsapp', title: 'What the WhatsApp message shows',
        short: 'Choose the lines: slabs, payments, bank details, thank you.',
        steps: [
            'Menu → WhatsApp bill.',
            'Switch each line on or off.',
            'Send the next bill on WhatsApp: the message has only these lines.'
        ],
        more: ['Only the owner sees this page. Reset Default brings the first choice back.', 'The PDF and the picture do not change: Menu, Bill look is for them.'],
        example: 'Your customers do not need your office address: switch Office Address off, and the message is shorter.',
        ui: ['WhatsApp bill', 'Reset Default', 'Office Address'],
        go: 'page:WhatsApp bill', words: 'whatsapp message bill text lines format address slab bank details show hide'
    },
    {
        id: 'edit-bill', group: 'bill', icon: 'pencil', title: 'Find or change a saved bill',
        short: 'All bills are in the Bills tab.',
        steps: [
            'Tap Bills at the bottom.',
            'Search by name, mobile, village or bill number.',
            'Tap a bill to see it, send it again or change it.'
        ],
        more: ['Deleted one by mistake? Menu → Recycle bin keeps it for 30 days.'],
        example: 'Type "ravi" or "SM-101" or the last 4 digits of the mobile number to find the bill.',
        ui: ['Bills'],
        go: 'history', words: 'old bill search edit change find history list delete'
    },
    {
        id: 'payment', group: 'money', icon: 'hand-coins', title: 'Record a payment',
        short: 'Money received after the bill. Balance updates by itself.',
        steps: [
            'Tap Bills, then tap the bill.',
            'Tap + Add payment.',
            'Type the amount, or tap Full for all of the balance.',
            'Pick how it came: Cash, UPI, Bank or Cheque.',
            'Tap Save. The button says the amount, and the balance changes by itself.'
        ],
        more: [
            'A new way to pay? Tap Other, name it, and say Cash in hand or To account. Press and hold it to rename or remove it.',
            'Tap Today for an earlier day. A cheque for a later day? Add it on the day the money comes.',
            'Tap Remark for a cheque number or who paid, Discount to give off what is left.',
            'The same amount on the same day is there already? A yellow line says who added it. Tap Save only if they paid again.',
            'To change or remove a payment, tap the line "payments received" at the bottom.',
            'After saving: Send receipt on WhatsApp, Add another, or Done.'
        ],
        example: 'Bill ₹1,48,500, advance ₹20,000 → due ₹1,28,500. Tap ₹50,000, pick UPI, remark "2nd payment" → due ₹78,500.',
        ui: ['+ Add payment', 'Other', 'Remark', 'Discount', 'Cash in hand', 'To account', 'Payment saved', 'Add another', 'Send receipt on WhatsApp'],
        go: 'history', words: 'payment paid received kaasu panam collect money balance mode upi gpay remark note'
    },
    {
        id: 'staff-app', group: 'people', icon: 'phone-user', title: 'Staff see their own days and salary',
        short: 'Send one link. No Gmail, no password.',
        steps: [
            'Tap Menu, then Staff. Tap a name, then Give the app.',
            'Tap Send the link on WhatsApp, or Copy link. They open it on their own phone.',
            'They see only their own days, salary, what was given and the balance.',
            'They can send their details. You check them in Notifications, then tap Right, save it.'
        ],
        more: [
            'A link works once, for 7 days, on one phone. New phone? Send a new link.',
            'A manager or office staff who signs in already needs no link: tap Choose, pick the name. They find My work in their Menu.',
            'On that page they can tap Ask Chittu: "How much is my salary balance?". Chittu tells them only their own days, salary and advance, in the language they ask in.',
            'Turn on "can say I came today" if you want. It counts only after you tap Right.',
            'Show my family on their page gives a second link: 2 phones at most, only to look. You see how many, and Stop closes them.',
            'Take the app back closes it on every phone at once. Attendance and money stay.'
        ],
        example: 'Ramu, ₹800 a day, 22 days = ₹17,600. You gave ₹6,000. The page of Ramu shows Balance ₹11,600, the same as yours.',
        ui: ['Give the app', 'Send the link on WhatsApp', 'Copy link', 'My work', 'Show my family', 'Take the app back', 'Right, save it'],
        go: 'page:Staff', words: 'staff labour worker app link login family salary attendance my work own page i came today sambalam manager balance ask chittu'
    },
    {
        id: 'aadhaar', group: 'people', icon: 'key', title: 'Aadhaar of staff, kept locked',
        short: 'Only you can open it. Ready if police or a hospital asks.',
        steps: [
            'Tap Menu, then Staff. Tap a name, then the pencil. Type the Aadhaar number and save.',
            'After that every phone shows only the last 4 digits.',
            'To see it: the name, then the Aadhaar line, then Show.',
            'For police or hospital: one page with name, photo, address, family number and Aadhaar.'
        ],
        more: [
            'The number is locked in the cloud. It is not on any phone, not in a backup, a report or a message.',
            'You can allow one more person. Each time someone opens a number, you see who and when.',
            'It needs internet: to save a number, and to show it.'
        ],
        example: 'A helper from another state is hurt at the site. Tap the name, then For police or hospital: Aadhaar, home address and the family number to call are on one page.',
        ui: ['Aadhaar number', 'For police or hospital', 'Who can open it', 'One person you allow', 'Opened by'],
        go: 'page:Staff', words: 'aadhaar aadhar adhar id proof card police hospital accident death address family emergency lock safe'
    },
    {
        id: 'ask', group: 'phone', icon: 'sparkles', title: 'Ask DrillRig: Chittu answers and does',
        short: 'Ask in your language, or tell it what to write or change.',
        steps: [
            'Tap Chittu, the bird at the top right.',
            'Tap a question, or type your own and tap the arrow. Or tap the microphone and speak.',
            'Tap a line of the answer to open that bill, person or page.',
            'Or give it work: "800 lunch for Rig 1". It writes it and shows Undo.',
            'Not sure what you mean? Chittu asks. Tap the right one: it is remembered.',
            'A wrong answer: tap Not right? and tell us.'
        ],
        more: [
            'Six languages: English, Tamil, Hindi, Kannada, Telugu and Malayalam. Type in your own letters or in English letters ("kitna diesel bacha hai"). The answer comes in the same language.',
            'Speaking: the first time, choose your language and download its file once (35 to 42 MB, Wi-Fi is best). Then tap the microphone and speak. It stops by itself, and the words stand in the box: read them, then tap the arrow. The small microphone says it again.',
            'Your voice never leaves the phone, and it works without internet. Tap the face to change the language or remove the file. On an old phone, and in Lite browsers, there is no microphone.',
            'Ask again in short: "rig 2?" or "last month?" after an answer.',
            'It thinks too: "why is the profit less", "this month against last month", "expense for a foot", "is the diesel enough", "what should I do today". Two questions in one line are fine.',
            'It knows the app too: "my plan", "my vehicle numbers", "rate card", "bill number 25", "recycle bin", "open stock", "how to add a bit".',
            'Wrong spelling is fine: "sallary", "disel", "vehical nomber". It shows how it read the word.',
            'If something was not entered, or a word could not be used, Chittu says so under the answer.',
            'Sometimes Chittu comes to Home and tells you one thing. Tap it to see all, or the cross to send it back. To stop it: tap the face, then switch off Come to the Home page.',
            'Work it does at once, with Undo: expenses ("800 lunch, 200 tea for Rig 1"), diesel ("50 litre diesel Rig 1 4750"), staff advance, attendance ("mark all present"), reminder time, bill colour, rig name and colour.',
            'A rate is asked first: "Make 6.5 inch rate 95" shows now and new, then Yes or No. Saved bills keep their amount.',
            'Pipes bought, a booking, new staff or a payment: it opens the page with what you said filled in. You check and save.',
            'It never changes the amount of a saved bill, never deletes, never pays, never sends a message. Each person can change only what they may change in the app.',
            'Idea of the day: one line on Home for the owner, from your own numbers, after the first 5 bills. Tap it to see why. After I will do it, Chittu tells you in 7 days if it came down.',
            'It works without signal. A rig name or colour needs signal.',
            'Your questions and numbers stay on this phone. Tap the face to see or clear them.',
            'Only a new word you teach goes to DrillRig, never a name or a number. When three businesses teach the same, every Chittu learns it.',
            'Not right? hides names and numbers before it is sent.',
            'Tap the face next to the title to change the colour.',
            'Each person gets answers only about what they may see.'
        ],
        example: 'Ask "Rig 2 evlo adi?": Chittu says the bores and feet of Rig 2 this month, with the bills below. Then type "last month?".',
        ui: ['Ask DrillRig', 'Undo', 'I will do it', 'Not useful', 'Not right?', 'What I have learned', 'Clear these questions', 'Come to the Home page'],
        go: 'home', words: 'ask drillrig chittu bird ai question answer talk kelu kelvi pesu assistant colour language hindi kannada telugu malayalam tamil bhasha mozhi do write change undo idea tip save money'
    },
    {
        id: 'find', group: 'phone', icon: 'list-checks', title: 'Find anything',
        short: 'A bill, a customer, staff, a dealer, a bit … in one box.',
        steps: [
            'Tap Chittu at the top right, then the search button in Ask DrillRig.',
            'Type a name, a bill number, a mobile number, a village or an amount. The exact one comes first.',
            'Tap Bills, Customers, Staff … to see only those.',
            'Tap a line to open it.'
        ],
        more: ['What you opened last is there the next time, before you type.', 'It works without signal.', 'On a computer, press F.'],
        example: 'Type 168: bill #SM-168 is on top, then #SM-1680. Type ravi: the bills, the customer and the driver Ravi, each in its own part.',
        ui: ['Opened last', 'Rigs & vehicles', 'Name, number, place or amount'],
        go: 'home', words: 'find search look bill number customer name mobile village amount thedu where'
    },
    {
        id: 'quick-menu', group: 'phone', icon: 'list-checks', title: 'Quick menu',
        short: 'The pages you use most, one tap away.',
        steps: [
            'On Home, the bar is under the top bar.',
            'Tap Edit: turn a page on or off, or move it with the arrows.'
        ],
        more: [
            'There are more pages on the right: swipe the bar to the left. It moves a little by itself when Home opens, until you have swiped it a few times.',
            'Most used first: the app puts the pages you open most in front. If you move a page yourself, this turns off and your order stays.',
            'It is only for you, only on this phone. A message from DrillRig can show above it: tap ✕ to close it.'
        ],
        example: 'You open Expenses 20 times and Stock 5 times this month: Expenses comes first in the bar.',
        ui: ['Quick menu', 'Most used first', 'In the bar', 'Add more'],
        go: 'home', words: 'quick menu shortcut bar icon edit most used message wish'
    },
    {
        id: 'home', group: 'money', icon: 'house', title: 'Home: your money and your day',
        short: 'Who has the cash, next bores, today, to collect, to pay, the month and stock.',
        steps: [
            'Tap Home at the bottom.',
            'Cash in hand now: the total, then each person who has cash. Tap a name for the lines.',
            'Next bores: today and tomorrow. Today: feet, money got, money spent.',
            'To collect: money still due on all bills. To pay: salary, EMI and shops. Tap one to see the names.',
            '◀ ▶ changes the month: Billed, Got, Spent, Balance.',
            'Stock and tools: diesel, pipes, bit, hammer. Tap one to open it.'
        ],
        more: [
            'A manager sees only their own cash, with Give to owner.',
            'When someone gives you cash, tap Received. Then it is counted with you.',
            'Balance = Got − Spent, with last month next to it.',
            'The bar on top shows the most important reminder. +more opens 🔔 Notifications.',
            'Who owes is listed oldest first, with Call.'
        ],
        example: 'December: Got ₹6,20,000 − Spent ₹4,10,000 = Balance ₹2,10,000 · Last month ₹1,80,000 ▲ ₹30K. Hammer: 3,800 ft left.',
        ui: ['Home', 'Cash in hand now', 'Next bores', 'Give to owner', 'Received', 'To collect', 'To pay', 'Billed', 'Got', 'Spent', 'Balance', 'Last month', 'Stock and tools'],
        go: 'home', words: 'home dashboard cash manager salary emi shops pending due to collect month analytics report summary diesel per ft spent expenses'
    },
    {
        id: 'due', group: 'money', icon: 'wallet', title: 'Who still owes money',
        short: 'See every unpaid bill and customer balance.',
        steps: [
            'Tap Home → To collect: everyone who owes, oldest first, with Call.',
            'Or tap Bills and choose Pending Due, or Menu → Customers.',
            'Tap a customer to send a reminder on WhatsApp.'
        ],
        example: 'Ravi has two bores, ₹15,000 and ₹5,000 still due: the row shows ₹20,000 due.',
        ui: ['Pending Due', 'Customers'],
        go: 'history', words: 'due balance pending baaki outstanding unpaid kadan'
    },
    {
        id: 'bookings', group: 'bill', icon: 'booking', title: 'Bookings and calendar',
        short: 'Write the bores you promised: who, where, which day, which rig, advance.',
        steps: [
            'Menu › Bookings › + New booking.',
            'Choose Direct or Through agent, then the customer. Only the name is a must.',
            'Tap the day and the rig, and type the advance.',
            'After drilling, open the booking and tap Make the bill. Name, village, rig, size and advance are filled.',
            'Type the feet and save.'
        ],
        more: [
            'Home shows the bores of today and tomorrow. A day that is over stays on top until the bill is made.',
            'Home also says which bit to take. Tap Start when the drilling begins: the time and the bit are kept for Work details.',
            'Started by mistake? Open the booking and tap Not started yet. Without Start everything works as before.',
            'Each advance keeps its own day. Tap + Advance when more money comes.',
            'Calendar: tap a day twice to book on it. By rig shows which rig is free.',
            'Calendar: tap a day and its good times come under the month: Nalla Neram, Gowri Nalla Neram, Rahu Kalam, Yamagandam, Keel Nokku (arrow down) and Mel Nokku (arrow up).',
            'See the full day opens it like a page of the daily calendar: tithi, star, Chandrashtamam, Soolam, sunrise. The arrows go to the next day.',
            'Tap What to show in the calendar to show or hide each one, on this phone only.',
            'Cancel booking asks what happened to the advance: given back, or kept for their next bore.',
            'Send the day on WhatsApp sends the customer the day, the place and the advance.',
            'With Phone alerts on, the bores of the day come as a phone message at 6 AM. Change the time, or add a message the evening before, in Menu › Phone alerts.'
        ],
        example: 'Gopal, Tiruppur, Thursday, Rig 2, advance ₹10,000. On Thursday: Make the bill, 520 ft, Save.',
        ui: ['Bookings', '+ New booking', 'Direct', 'Through agent', 'Make the bill', '+ Advance', 'Start', 'Not started yet', 'Calendar', 'By rig', 'What to show', 'See the full day', 'Cancel booking', 'Send the day on WhatsApp'],
        go: 'page:Bookings', words: 'booking book start started drilling begins which bit calendar date day schedule promise munpathivu next bore tamil rahu ashtami navami nalla neram gowri panchangam star nakshatra tithi keel nokku mel nokku amavasai pournami festival'
    },
    {
        id: 'booking-link', group: 'bill', icon: 'booking', title: 'Your booking link',
        short: 'Customers send you their name, number and place. You call them.',
        steps: [
            'Menu › Bookings › Your booking link.',
            'Tap Make my link. Only the owner can make it, once.',
            'Tap Send on WhatsApp, or Save the QR for the lorry and print it.',
            'When a customer asks, you get a phone message. Bookings shows it on top under Requests.',
            'Call them. Then tap Accept, choose the day and the rig, and save. Or tap No.'
        ],
        more: [
            'The customer needs no app and no sign-in, and sees no price.',
            'Customers never see your bills, your calendar or another customer.',
            'All rigs full? Switch off Take requests. The page then asks customers to call you.',
            'Print the QR on every bill puts it at the bottom of your bills. It is off until you switch it on.',
            'Somebody sends junk? Tap No, then No, and block this number.',
            'The phone message comes when Needs your OK is on in Menu › Phone alerts.',
            'The link never changes, also when you change the company name.'
        ],
        example: 'Kumar scans the QR on your lorry in Perundurai and sends: new bore, this month. You call, and tap Accept.',
        ui: ['Bookings', 'Your booking link', 'Make my link', 'Send on WhatsApp', 'Save the QR for the lorry', 'Print the QR on every bill', 'Take requests', 'Accept'],
        go: 'page:Bookings', words: 'booking link qr code customer online request enquiry lead website lorry scan share block spam'
    },
    {
        id: 'advance', group: 'money', icon: 'badge-indian-rupee', title: 'Advance and discount',
        short: 'Money taken before the work, or a price cut.',
        steps: [
            'On New Bill, go down to Before you save.',
            'Tap Advance received, type the amount and pick Cash, UPI or Bank.',
            'Giving a discount? Tap Discount and type it.'
        ],
        more: [
            'The advance comes off the balance. Only cash counts in your cash in hand.',
            'Money taken when the bore was booked? Write it in Bookings; the bill takes it with its own day.',
            '✕ clears the discount. Later, tap Discount in Record payment.'
        ],
        example: 'Total ₹45,000, discount ₹1,000, advance ₹10,000 → Balance ₹34,000.',
        ui: ['Before you save', 'Advance received', 'Discount', 'Balance after advance'],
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
        example: 'Search "Kumar" to see every Kumar; tap Ravi Kumar to see 2 bores and what is still owed.',
        ui: ['Customers'],
        go: 'customers', words: 'customer client party name mobile village'
    },
    {
        id: 'agents', group: 'people', icon: 'handshake', title: 'Agents / brokers',
        short: 'Their commission, advance and money: one clear balance.',
        steps: [
            'Tap Menu → Customers, then Agents. Add the name, mobile and commission.',
            'On New Bill, pick the agent for that bore.',
            'Open the agent\'s account: one number shows who has to give whom.',
            'Tap You gave ₹ or You got ₹ to note money.'
        ],
        more: [
            'Commission is ₹ per ft, and Extra ₹ per bore if you give one. On the bill you can choose None.',
            'No customer yet? The bill goes in the agent\'s name; add the customer later.',
            'The agent pays you the full bill; you give the commission separately (You gave ₹). Commission is paid first; extra becomes advance.',
            'You got ₹: pick the bill. Search by name, place, bill no. or mobile.'
        ],
        example: '400 ft at ₹5/ft + ₹1,000 extra = ₹3,000 commission. You give the agent ₹5,000 → ₹3,000 pays the commission, ₹2,000 is kept as an advance.',
        ui: ['Agents', 'Full bill', 'You gave', 'You got', 'Extra ₹ per bore'],
        go: 'agents', words: 'agent broker commission middleman advance gave got kuduthen vaanginen'
    },
    {
        id: 'rates', group: 'setup', icon: 'calculator', title: 'Your rates',
        short: 'Rates has three parts: Slab rates, Casing pipes, Other items.',
        steps: [
            'Tap Menu, then Rates & slabs.',
            'Tap Slab rates, Casing pipes or Other items.',
            'Change the rate and tap Save.'
        ],
        more: [
            'Slab rates: rate per foot by depth, bata, flushing, GST.',
            'Two or more rigs: each card shows the rigs that use it. Tap Choose rigs to change it.',
            'New bills use the new rates. Saved bills keep their own prices.'
        ],
        example: 'Change 7" pipe from ₹400 to ₹420: the next bill uses ₹420. Yesterday\'s saved bill still shows ₹400.',
        ui: ['Rates & slabs', 'Slab rates', 'Casing pipes', 'Other items', 'Choose rigs'],
        go: 'rates', words: 'rate price slab per foot vilai cost casing bata'
    },
    {
        id: 'new-rate', group: 'setup', icon: 'trending-up', title: 'Make a new rate card',
        short: 'Base rate till which depth, the rate, then how much more each 100 ft.',
        steps: [
            'Tap Menu, Rates & slabs, then Slab rates, then New rate.',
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
        short: 'Extra feet for the hammer / bit length. They can go on every bill by themselves.',
        steps: [
            'The hammer and bit go a few feet past the depth. Grace feet stay in the same slab, not in the costlier one.',
            'To have them on every bill: New Bill, the small icon beside Rate, then switch on "Add hammer feet to every bill".',
            'Now you type 500 ft and the bill counts 505 ft, at the rate of the last slab.',
            'Other hammer feet: tap the small pencil on the hammer line, for this bill only or for every new bill.',
            'For one bill without it, tap "Not this bill" under Depth.'
        ],
        more: [
            'The switch is off until you turn it on, and it starts with 5 ft. Bills you saved before stay as they are.',
            'Switched on, grace feet are not used as well, so the hammer length never counts twice: 303 ft is 300 ft, then 3 + 5 ft at the next rate.',
            'Two rate cards: switch it on in each card.',
            'Bit life, diesel and profit still count the feet you really drilled.'
        ],
        example: 'Hammer 5 ft, a 500 ft bore, last slab ₹120: 5 × ₹120 = ₹600 more, and the bill says 505 ft. Switched off, a 305 ft bore is billed fully at the 1–300 ft rate.',
        ui: ['Grace feet (hammer length)', 'Add hammer feet to every bill', 'Not this bill'],
        go: 'rates-slabs', words: 'grace buffer extra feet allowance hammer bit length amount add every bill change pencil'
    },
    {
        id: 'casing', group: 'setup', icon: 'cylinder', title: 'Casing pipe names and rates',
        short: 'Rename your pipes and set their rate per foot.',
        steps: [
            'Tap Menu, Rates & slabs, then Casing pipes.',
            'Change the pipe name, e.g. 7" PVC 6 kg.',
            'Type the rate per foot and tap Save.'
        ],
        more: [
            'The name shows on the bill, PDF and WhatsApp.',
            'For one bill only: on New Bill, tap the ₹ rate on a casing card.'
        ],
        example: '7" PVC 6 kg at ₹420/ft: 20 ft of pipe on a bill = 20 × ₹420 = ₹8,400.',
        ui: ['Casing pipes', 'Pipe name (shows on bill)'],
        go: 'rates-casing', words: 'casing pipe pvc ms name rate 7 10 inch rename'
    },
    {
        id: 'other-items', group: 'setup', icon: 'package', title: 'Other items (MS pipe, cap …)',
        short: 'Items you add to bills often, ready as one-tap chips.',
        steps: [
            'Tap Menu, Rates & slabs, then Other items.',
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
            'Tap a row to change it, then Save.',
            'Tap See my bill to see how it looks.'
        ],
        more: [
            'The rows: Name and slogan, Phone and address, Bill numbers, GST number, UPI QR, Note under the bill.'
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
            'Tap App users, then Add person.',
            'Type their mobile number and send the link on WhatsApp.',
            'Choose what they do: manager, office staff, view only or owner.',
            'They tap the link, sign in with Google and tap Accept. Link lost? Tap Send link again under their name.'
        ],
        more: [
            'A manager works with one rig. Tap Rules to choose what managers and office staff can do.',
            'Under each name you see the day they joined.',
            'View only is for a partner or auditor: tick what they can see. They can download, but cannot add, change or delete.'
        ],
        example: 'Your office staff Murugan joins as "office": makes bills but cannot delete them.',
        ui: ['Team', 'App users', 'Add person', 'Send link again', 'View only', 'Rules'],
        go: 'team', words: 'staff team manager office driver rig invite worker view only partner auditor accountant see permission'
    },
    {
        id: 'hire', group: 'people', icon: 'rig', title: 'I hire a rig: rig cost and my profit',
        short: 'For agents who take a bore, call a rig and bill the party.',
        steps: [
            'Menu, Company profile, What do you do? Tap I am an agent, or Both.',
            'Menu, Rigs I hire, Add a rig: name, mobile and your rate.',
            'New Bill: bill the party as usual. In Rig cost, choose the rig.',
            'Paid the rig? Rigs I hire, tap the rig, then I paid.'
        ],
        more: [
            'The rate to the rig is Same per ft or Slab rates, with bata and casing.',
            'Rig cost shows what to pay the rig and your profit. The party never sees this.',
            'My pipe comes out of your Stock. Rig\'s pipe is added to what you pay the rig.',
            'Party gave the money to the rig? Record the payment and tap The rig. You then have less to pay the rig.',
            'Send account sends the list on WhatsApp, Excel / PDF makes a file. The party\'s price is not in them.'
        ],
        example: 'Party pays ₹67,000 for 500 ft. The rig takes ₹80 per ft and ₹2,000 bata = ₹42,000. Two of your pipes cost ₹10,000. Your profit is ₹15,000.',
        ui: ['What do you do?', 'I am an agent', 'Rigs I hire', 'Add a rig', 'Same per ft', 'Slab rates', 'Rig cost', 'My pipe', "Rig's pipe", 'Who got the money?', 'The rig', 'I paid', 'Send account', 'Excel / PDF'],
        go: 'page:Rigs I hire', words: 'agent broker hire rig rent owner commission profit balance pay party vadagai'
    },
    {
        id: 'rigs', group: 'setup', icon: 'rig', title: 'Rigs and vehicles',
        short: 'Add a rig, change its name, hide it. Add, edit, move or remove a vehicle.',
        steps: [
            'Tap Menu, then Rigs & vehicles.',
            'Tap Edit on a rig to change its name, lorry colour or bill prefix, or to hide it.',
            'Tap Add rig for a new rig.',
            'Tap a rig, then Add vehicle / machine.'
        ],
        more: [
            'A new rig gets its own bill numbers. All rigs have the same last date: a new one pays only for its days till then. Add rig shows the amount first. Now it is free. Vehicles need no plan.',
            'Not using a rig? Tap Edit on it, then Hide this rig. Its bills stay. Its paid time waits: Show again, or add a new lorry in its place, with nothing to pay till that date. A paid place moves to another lorry once in 30 days.',
            'Your other rigs get no more days when a rig is hidden, and no money comes back. Hiding or showing a rig never adds days.',
            'On a vehicle, ✏️ changes it. Which rig is it with? moves it. Remove this vehicle takes it out.',
            'A support lorry gets the colour of its rig. A compressor has six colours.'
        ],
        example: 'Rig 2 is sold: open Rigs & vehicles, Edit on Rig 2, Hide this rig. Its old bills are still in Bills, and no new bill goes on it.',
        ui: ['Rigs & vehicles', 'Add rig', 'Add vehicle / machine', 'Lorry colour', 'Compressor colour', 'Hide this rig', 'Show again', 'Which rig is it with?', 'Remove this vehicle'],
        go: 'vehicles', words: 'rig lorry vehicle add rename name change hide remove delete move second rig 2 plan charge colour color picture'
    },
    {
        id: 'upiqr', group: 'setup', icon: 'qr-code', title: 'UPI QR on your bill',
        short: 'Give a picture of your own QR once. Every bill gets a QR.',
        steps: [
            'Tap Menu, then Company profile, then UPI QR.',
            'Open your QR in GPay, PhonePe or Paytm and take a screenshot.',
            'Tap Choose my QR picture and pick it. Your name and UPI ID show.',
            'Is it yours? Tap Yes, put it on my bills.'
        ],
        more: [
            'You can also type the UPI ID (like 9876543210@ybl), or take a photo of your QR board.',
            'The picture stays on your phone. DrillRig only reads the UPI ID in it.',
            'The customer scans the bill and pays you. Then enter the payment on the bill.'
        ],
        example: 'Only a mobile number does not work in a QR. In GPay tap your photo at the top, take a screenshot of the QR, and choose it here.',
        ui: ['Company profile', 'UPI QR', 'Your UPI ID', 'Choose my QR picture', 'Yes, put it on my bills'],
        go: 'upi', words: 'upi qr code gpay phonepe paytm scan pay payment id picture photo screenshot'
    },
    {
        id: 'billlook', group: 'setup', icon: 'bill-look', title: 'Bill design and colour',
        short: '8 designs and 8 colours for your bill. No amount changes.',
        steps: [
            'Tap Menu, then Bill look.',
            'Tap a design: Clean, Colour head, Bill book, Soft, Full lines, Letterhead, Modern or Less ink.',
            'Tap a colour. Your own bill above changes at once.',
            'Tap Save.'
        ],
        more: [
            'Bill book: like the page of a printed book. Full lines: every part in a box, as in a GST invoice.',
            'Letterhead: logo and name in the middle. Less ink: thin lines and no colour boxes, good for a small printer.',
            'The PDF, the picture and your old bills all come in the new look. The amounts stay the same.',
            'Only the owner can change it. Tap Clean and Green to go back to the first look.'
        ],
        example: 'Your letterhead is red: tap Bill book, tap Red, Save. The next bill looks like your printed bill book.',
        ui: ['Bill look', 'Clean', 'Colour head', 'Bill book', 'Soft', 'Full lines', 'Letterhead', 'Modern', 'Less ink', 'Tap a design and a colour'],
        go: 'page:Bill look', words: 'bill book gst format print printer letterpad bill design template look style format colour color letterhead pdf invoice change'
    },
    {
        id: 'theme', group: 'setup', icon: 'palette', title: 'Colour, bigger letters, Sunlight',
        short: 'Choose how the app looks: 16 colours or your own, letter size, kind of letters.',
        steps: [
            'Tap Menu, then Look of the app.',
            'Colour: tap one, or My own for the colour wheel. All phones of your business get it.',
            'Letter size: Small, Normal, Large or Extra large. Only this phone.',
            'Letters: tap the kind you can read best.',
            'Working outside? Switch on Sunlight: darker letters and lines.'
        ],
        more: [
            'Less movement: pages and Chittu move less. Buzz on tap: a short buzz when a button is tapped.',
            'Money you received, profit and Paid stay green in every colour.',
            'Your bills use the colour of the app too, until you pick a bill colour in Menu, Bill look.',
            'Back to normal puts everything back.'
        ],
        example: 'Pick Ocean and Large: the app turns blue and the letters are bigger. Your staff see blue too, with their own letter size.',
        ui: ['Look of the app', 'My own', 'Letter size', 'Letters', 'Sunlight', 'Less movement', 'Buzz on tap', 'Back to normal', 'Extra large'],
        go: 'theme', words: 'colour color theme app look font size letter letters text big bigger small sunlight sun veyil read see dark vibrate buzz movement animation poppins'
    },
    {
        id: 'offers', group: 'setup', icon: 'gift', title: 'Refer and earn, My plan',
        short: '₹300 off your DrillRig plan when a friend joins. My plan shows till which day you can use DrillRig.',
        steps: [
            'Tap Menu, then Refer and earn. Share your link with another rig owner.',
            'They get ₹150 when they have made 6 bills and used DrillRig for 10 days.',
            'You get ₹300 when they have also paid for their plan.',
            'The money waits in My balance. When you buy your plan it is used by itself.'
        ],
        more: [
            'Bring as many friends as you like, there is no limit. Every friend gives the same, for 1 rig or 10 rigs.',
            'Payment pending: everything else is done. Your ₹300 comes when they have paid ₹300 or more in all. DrillRig is free till 31 March 2027, so it can come only after that.',
            'You cannot withdraw this money. You can use it to buy your DrillRig plan. It has no end date.',
            'Menu, then My plan shows one last date for all rigs, what each rig costs and all of them together. My payments there has every payment with its receipt. A coupon code goes there too.',
            'When you have paid for your plan, the bottom of your bills says only Made with DrillRig. Our phone number is not there any more.'
        ],
        example: 'A friend joins on 1 January and makes 6 bills by 8 January: on 11 January they get ₹150. They pay for their plan on 2 April: you get ₹300.',
        ui: ['Refer and earn', 'My plan', 'My payments'],
        go: 'refer', words: 'offer coupon referral money rupees balance wallet share friend plan validity till date subscription rig fee cash withdraw bank'
    },
    {
        id: 'backup', group: 'phone', icon: 'cloud', title: 'Backup and new phone',
        short: 'Signed in with Google = your bills are backed up.',
        steps: [
            'Sign in with Google (Menu, at the top). Bills are copied to the cloud by themselves.',
            'New phone? Install DrillRig and sign in with the same Google account. Everything comes back.',
            'Forgot which mail? On the sign-in page tap Find which mail I used and type your mobile number.',
            'Want a file too? Menu → Backup → Export Backup.'
        ],
        more: ['Only the first and last letters of the mail are shown, so nobody else can read it.', 'You cannot open that mail any more? Call us, we check and help you.'],
        example: 'Phone lost: on the new phone sign in with the same Google account, and all bills, customers and rates come back.',
        ui: ['Sign in with Google', 'Export Backup'],
        go: 'backup', words: 'backup restore cloud sync google new phone lost data safe forgot mail gmail email id account changed'
    },
    {
        id: 'delete-account', group: 'phone', icon: 'trash-2', title: 'Delete my account',
        short: 'You have 30 days to change your mind.',
        steps: [
            'Open Menu and go to the last line: Delete my account.',
            'Read what will be deleted. Tap Download a copy first if you want to keep your bills as a file.',
            'Tap Delete my account, then Yes, delete it. All your phones are signed out.',
            'Changed your mind? Sign in within 30 days and tap Keep my account.'
        ],
        more: ['After 30 days everything is deleted and nobody can bring it back.', 'You are staff? Only your own sign-in goes. The bills you made stay with the owner.'],
        example: 'Asked on 1 January: sign in until 30 January and everything is there as before. On 31 January it is deleted.',
        ui: ['Delete my account', 'Download a copy first', 'Keep my account'],
        go: 'menu', words: 'delete account remove close leave stop data erase privacy sign out 30 days keep'
    },
    {
        id: 'install', group: 'phone', icon: 'download', title: 'Install the app',
        short: 'Open DrillRig like any app, from your home screen.',
        steps: [
            'Android: open drillrig.in in Chrome and tap Install.',
            'No Install button? Tap ⋮ at the top, then Install app or Add to Home screen.',
            'iPhone: open drillrig.in in Safari, tap Share, then Add to Home Screen, then Add.',
            'iPhone: open the new icon and sign in there once with the same Google mail.'
        ],
        more: ['Newer iPhones keep Share in the menu on the left of the address, and Add to Home Screen under View More.'],
        example: 'After installing, the DrillRig icon sits on your home screen like WhatsApp. Tap it to open.',
        ui: [],
        go: null, words: 'install play store app download home screen icon android iphone safari share'
    },
    {
        id: 'reminders', group: 'phone', icon: 'bell', title: 'Reminders and Notifications',
        short: 'Papers, service, EMI, low stock: shown when you open the app, and in 🔔.',
        steps: [
            'Once a day, Today\'s reminders shows what is due. Red ones are late.',
            'Tap a row to do it now, or Later to close it for today.',
            '🔔 at the top always has the full list.',
            'Menu › Phone alerts sends messages to this phone, even when DrillRig is closed.'
        ],
        more: [
            '🔔 Notifications has three parts. Needs your OK: questions from staff. To do: papers, service, EMI, stock. Today: new bills and payments (owner only).',
            'One popup a day at most. What comes later, and what is new in DrillRig, is on the bell.',
            'Phone alerts, owner: New bill, Payment taken, Money spent, Needs your OK and Person joined come at once. Reminders come once a day at the time you pick.',
            'Money spent: choose from which amount you want the message. Smaller ones are only in Expenses.',
            'A phone message can have buttons under it: Open bill, New date, or Tomorrow to close it.'
        ],
        example: 'Morning, you open DrillRig: Today\'s reminders shows "Insurance, Rig 1" and "2 days late". Tap it, then Renewed. Open the app again at noon: no popup.',
        ui: ["Today's reminders", 'Open all', 'Later', 'Notifications', 'To do', 'Phone alerts', 'New bill', 'Payment taken', 'Money spent', 'Tell me from', 'Needs your OK', 'Person joined'],
        go: 'notif', words: 'expense spent diesel advance above amount limit reminder reminders notification notifications bell alert alerts due popup open papers insurance service emi instant message phone'
    },
    {
        id: 'askowner', group: 'setup', icon: 'key', title: "Ask the owner, and the owner's OK",
        short: 'Staff ask; the owner taps Allow on the phone.',
        steps: [
            'Staff: do it as usual. Ask the owner opens; tap Ask now.',
            'Owner: the message comes at once. Tap Allow or Don\'t allow.',
            'After Allow, the change is done by itself.'
        ],
        more: [
            'It asks for: skipping work details, changing or removing a payment, deleting a bill. Only exactly what was asked is allowed.',
            'The owner can also answer in 🔔 under Needs your OK.',
            'Menu → Team → Rules has a switch for each. Give a discount and Change a saved bill\'s total are off at first.'
        ],
        example: 'Kumar typed ₹5,000 but the customer paid ₹50,000. Kumar taps ✏️, types 50000 and Save. You get "Kumar needs your OK"; tap Allow and the bill is right.',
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
            'Tap Menu, then Support.',
            'In a hurry? Tap Call. We speak Tamil and English.',
            'Or tap "Write to us", write in your own words and tap Send.',
            'Our answer comes in "My tickets".'
        ],
        more: [
            'While you type, "This may help you now" shows steps that fit. It helped? Tap "Yes, thank you" and nothing is sent.',
            'Our answer also comes as a popup when you open DrillRig. Tap "Open and reply" to write back.',
            'After our answer, tap "Yes, thank you" or "Not yet". Not needed any more? Open it and tap "Close this ticket".',
            'With Phone alerts on, a tap on a message opens its own page: that bill, that ticket, Bookings, Expenses.',
            'To send a picture of the screen, use WhatsApp. Instagram: @maniraja__.'
        ],
        example: 'You write "The casing amount is not on the PDF". We look, fix it and answer in My tickets. If it is still wrong, tap Not yet.',
        ui: ['Support', '@maniraja__', 'Write to us', 'This may help you now', 'My tickets', 'Yes, thank you', 'Not yet', 'Close this ticket', 'Open and reply'],
        go: 'support', words: 'close ticket help support call whatsapp instagram problem contact complaint feedback idea question ticket write answer'
    }
];
// The iPhone app from the App Store: no prices, no Play Store, nothing to install.
if (inIosApp()) for (const id of ['offers', 'install']) HELP_TOPICS.splice(HELP_TOPICS.findIndex((t) => t.id === id), 1);

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9"\s]/g, ' ').replace(/\s+/g, ' ').trim();

/** Topics matching the search, best first (pure: used by the guide and the tests). */
export function searchTopics(query, topics = HELP_TOPICS) {
    const q = norm(query);
    if (!q) return topics;
    const words = q.split(' ');
    return topics
        .map((t) => {
            const title = norm(t.title);
            const rest = norm(`${t.short} ${t.steps.join(' ')} ${(t.more || []).join(' ')} ${t.example || ''} ${t.words}`);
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
