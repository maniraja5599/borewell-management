# Rig work log (hammer, bits, compressor) — requirements

Status: collecting requirements from the owner (started 2026-11-22). Not built yet.
Billing is done by the driver at the bore; the owner gets the report. None of this
is printed on the customer's bill.

"Bore point" = one bore / one service (one bill).

## Hammer
- Brand.
- Size in inches (6.5", 9", ...). Default 6.5".

## Compressor reading (every bore point)
- Start reading and closing reading.
- Used = closing - start; report shows the average against the feet drilled.
  (Open: is it an hour meter? average = reading per foot, or feet per unit?)

## Driller
- The operator's name (staff) on every bore point and in the report.

## Bits
- Brand.
- Unique bit ID: letters + numbers mixed (e.g. "KB-1023").
- Size for every bore point.
- One bore point can use 2+ bits: record the depth (ft) where a bit was taken out,
  then pick the next bit from the bit list (and its size).
  Example, 800 ft bore: bit KB-1023 0-450 ft, changed at 450 ft, bit KB-1031 450-800 ft.
- Bit life by diameter wear: new 165 mm, used down to ~158 mm, sometimes 155 mm
  (varies). More details to come from the owner.

## Answers (2026-11-22)
- Compressor average = feet drilled ÷ reading used (feet per reading unit).
- Bit diameter is measured before EVERY bore: a used bit loses its carbide edge and is
  sharpened, and each sharpening costs 0.5-1 mm. So each bore point records the bit's
  measured diameter (mm) before use; the bit's history shows the wear bore by bore.
- Drillers are a name list per rig unit (1 or more drillers per rig), not app users:
  a driller does not need the app or a sign-in. Managers enter on their behalf.
- Who enters: mostly the people at the site with the rig unit (manager / operator);
  otherwise the owner.

- One driller per bore point almost always; the next bore can be another driller.
  Two drillers on one bore is rare: allow an optional second driller, not the default.
- Bit diameter is entered in 0.5 mm steps (+ / - buttons), e.g. 165, 164.5, 164.
  Prefill = the bit's last measured value.

## Answers (2026-11-22, part 2)
- Hammers have serial numbers but nobody uses them. A hammer is told apart by
  brand + size + the date it was first used (e.g. "6.5″ Mission · from 12 Nov 2026").
- Hammer life: warning when it has drilled ~10,000 ft (depends on area, so the owner can change it).
- Bit life: normal use down to 158 mm; below 158 mm show a warning (owner can change it).
- Hammer change inside one bore is rare (hammer cracked): keep it out of the normal
  flow, behind a small "hammer changed" option.
- Bore stages (Tamil Nadu; varies by state). A bore point can have up to 3 sections:
  1. 12″ bore, optional: only in very loose formation, for 10″ casing pipe. A hammer may or may not be used.
  2. 9″ OB (over-size) bit + OB hammer: for 7″ casing pipe. Normally always done.
  3. 6.5″ bore inside the 7″ casing, down to the final depth.
  10″ casing only when needed; 7″ casing can be pulled out if the bore has no water.
  People call the main size "6.5 inch" (bit size = bore size).
  So bits and hammers come in sizes 12″, 9″ OB and 6.5″, and each section has its own bit + hammer.
- Casing pipe stock (10″ and 7″) will also be maintained: to discuss later.
  (Note: pipe stock code already exists behind FEATURES.pipeStock = false.)

## Answers (2026-11-22, part 3)
- No bit sharpening record.
- Compressor reading has decimals. Start reading fills automatically (= the rig's last
  closing reading); the person types only the closing reading.
- Driller: name only, but each driller gets an automatic unique ID (two drillers can have
  the same name), e.g. "Kumar · DR-003".
- No batta / salary tracking here. Drillers are paid daily, so ATTENDANCE is needed:
  owner will explain later.
- Work details are entered on the bill screen while making the bill (that is when the
  full record is known). Only the bill goes to the customer; the work log never does.
- Compulsory or optional is an owner setting ("Work details required before saving a bill").
- Re-bore bills also get work details.

## Answers (2026-11-22, part 4)
- Bits / hammers do move between rigs in real life, but NOT for now: each rig keeps its
  own bit + hammer stock.
- Bit / hammer stock per rig: a purchase is entered when it arrives at the rig, with its
  price. So bit cost per foot is possible.
- Diesel: no (cannot be measured).
- Water yield: optional field ("how many inches of water" / yield), like a remark.
- Report: owner, manager AND driller can view the report.
- Customer bill never shows the work log.

## Answers (2026-11-22, part 5)
- A worn-out bit / cracked hammer is marked "Finished". Finished items are kept in their
  own list (life used, feet drilled, cost). Selling one as scrap moves it to "Sold", with
  the amount it sold for.
- Purchases: owner AND manager can add.
- Report with money: owner, manager and driller can all see it by default. The owner can
  switch off "Drillers can see money" (a permission setting).
- 9″ OB section feet = the bill's 7″ casing feet, filled automatically (hammer the same).
- NO 12″ section at all: the work log has only the 9″ OB section and the 6.5″ section.

## Plan

### Phase 1: Owner or staff on first open (before anything else)
- After Google sign-in, with no invite and no company yet: "Who are you?"
  - Owner: business name popup, then the "Make your first bill" checklist (v2.4.0, built, not pushed).
  - Staff: waiting screen (name, Gmail, mobile, "Send to my owner on WhatsApp"), checks
    for an invite and shows Accept / Reject as soon as it arrives.
- SQL 0013: drillrig_my_company creates a company only when the person chose "Owner"
  (today it creates one for everybody, so early staff become owners of empty companies).
- Team & Rigs: a "How to add your staff" 3-step card + clear Invited / Joined / Declined.
- Release v2.4.0 + Phase 1 together.

### Phase 2: Rig setup (per rig)
- Drillers: name list per rig, automatic ID (DR-001…). No app or sign-in needed.
- Bit + hammer stock per rig:
  - Purchase (owner or manager): type (bit / hammer), size (6.5″ or 9″ OB), brand,
    bit ID (letters + numbers), new diameter in mm (bits), price, date.
  - Hammer is named by brand + size + first-use date.
  - Status: In use → Finished → Sold (scrap amount).
- Settings (owner): hammer warning feet (10,000), bit warning mm (158),
  "Work details required before saving a bill", "Drillers can see money".
- Sync: new record kinds like the existing 'stock' kind (0005 pattern): SQL 0014.

### Phase 3: Work details card on the bill screen
- Driller (one; optional second for the rare case).
- Compressor: start reading filled from the rig's last closing reading (editable),
  closing reading typed (decimals).
- 9″ OB section: feet = 7″ casing feet (automatic), bit + hammer picked from the rig's stock.
- 6.5″ section: bit picked + its diameter measured before the bore (0.5 mm steps, prefilled
  with its last value); "Bit changed at ___ ft" → pick the next bit + its mm; hammer
  (a rare "hammer changed" option).
- Water yield (optional).
- Warnings on the card: bit below 158 mm, hammer past 10,000 ft.
- Saved with the bill (offline too), works for re-bore. Never on the customer's bill,
  PDF, image or WhatsApp text.

### Phase 4: Work report (Dashboard)
- Per rig and per driller, for any date range: bores, feet, compressor feet per reading.
- Each bit / hammer: feet drilled, mm wear bore by bore, cost per foot, warnings.
- Finished and Sold lists (scrap amount).
- Server change needed: drillers today see only the bills they made; the work report
  needs the rig's work records (and money only when allowed).

Built 2026-11-22 (not released yet): "Rig work" section on dashboard.html, maths in
src/features/report/workReport.js (tests/workReport.test.js).
- Tiles: compressor hours, feet per hour (only bores with both readings), bills with work
  details (x of y, water found), bits & hammers in use (how many to check).
- By operator and by rig (rig card only with "All rigs" and 2+ rigs). A bore with a second
  operator counts for both. Re-bore feet = new depth − old depth.
- Each bit / hammer: feet in the period and in its life, new → now mm, life bar to the warning
  limit, mm bore by bore, cost per foot ("so far" while in use; less scrap once sold).
- Finished & sold list, scrap total. WhatsApp report gets a "Rig work" block.
- No server change was needed: the driver role is retired (0014) and managers already get all
  bills, bits/hammers and workers of their rigs. Open: office staff with only "reports" get bills
  but not tools/workers, so they see "Operator (removed)" names and no bit list. Also open:
  "Drillers can see money" no longer applies (operators never sign in); money shows to whoever
  may open the report.

### Phase 5: Expenses, diesel, cash in hand (built 2026-11-22, not released)
- Settings → Rig work → "Expenses & cash" (src/features/cash/cashUI.js, cashMath.js).
- One synced record kind 'cash' (SQL 0016): expense (category, paid by cash / UPI / bank),
  diesel (litres × rate, bunk name with suggestions, or "from a vehicle"), cash received
  (from owner / office / someone), hand-over (to owner / office).
- Cash in hand per signed-in person = cash received + customer payments they took in Cash
  (bill payment.by, recorded on new payments from v2.8.0) − cash expenses/diesel − hand-overs
  ticked "Received ✓" by the owner / office. Pending hand-overs still count as cash.
- Places: each rig, plus "Office" (no rig) for owner / office staff.
- Owner: expense categories (defaults Spares, Food, Bike, Service, Other; saved in brand),
  everyone's cash, delete. Office staff with "expenses": all entries, tick Received.
  Manager: their rigs, only their own entries, never Received (server-enforced).
- Spent per period (this month / last month / all) by category, diesel litres + average rate.
- Not yet: UPI / bank "accounts" list (Owner – SBI, Office – GPay); expenses in the dashboard
  report (comes with Profit & Loss, phase 9).

### Phase 6: Attendance & wages (built 2026-11-22, not released)
Owner's answers: manager marks daily (office staff can too; office staff themselves only by the
owner / office); advances and wages come out of the payer's cash in hand; pay cycle daily by
default, also weekly / monthly / any time; no holidays normally, "Holiday for all" when needed;
only ACTIVE workers are marked.
- Settings → Rig work → "Attendance & wages" (src/features/workers/attendanceUI.js, attendanceMath.js).
- Record kind 'attendance' (SQL 0017): one per worker per day, id att_<worker>_<date>.
  Present = full wage, Half = half, Absent / Holiday = none. Wage = the worker's wage on that day.
- Advances and wage payments = cash entries (types advance / wage with workerId).
- Balance = earned − advances − paid (we owe them / they owe us). Inactive workers with money
  still open stay on the Wages list. "Mark as left" is now "Make inactive / Make active".

### Phase 7: Casing pipe stock (built 2026-11-22, not released)
- Settings → Rig work → "Casing pipes" (src/features/stock/stockUI.js, stockMath.js); the old
  Bills-tab card stays gone. Record kind 'stock' (server since 0005; no new SQL).
- Opening stock / Purchase by PIPE COUNT (pipe = 20 ft, owner can change), cost per pipe (7″, 10″,
  defaults in settings), total worked out; Adjustment in feet (minus = cut / damaged).
- Stock per rig in feet + pipes; low-stock alert 7″ < 100 ft, 10″ < 25 ft (editable); toast after
  a final bill is saved; "Used on bills" list.
- 7″ casing on the bill: "With pipe" / "Drilling only" (casingMode.js). Drilling only = company
  rate (₹200) and name ("Re-cutting charge"), saved on the bill (snapshot.pvc7Mode 'drill'),
  no stock used. A saved bill's pop-up offers "Pipe pulled out — drilling only" (and back):
  opens the bill with the new rate, the user saves, the feet return to stock by themselves.
- Backup file (2.4) now also carries workers, bits & hammers, cash and attendance.

### Later (owner to explain)
- Driller attendance (daily pay).
- Casing pipe stock (10″, 7″): code exists behind FEATURES.pipeStock = false.

## Bigger scope (owner, 2026-11-22): the full rig business, not only billing
Goal: the owner sees what is left, total spend, and NET PROFIT / LOSS (per rig and overall).
Mobile-first (most use is on phones), but the desktop view must also be clear and detailed.

- Attendance of drillers (daily pay): details to come.
- Casing pipe stock (10″, 7″).
- Diesel purchases: how much diesel is bought (litres, amount), per rig.
  (Diesel used per bore is NOT tracked.)
- Manager's expenses per rig: food, bike petrol, spares, and others.
- Vehicles: insurance and tax tracking with reminders before they expire.
- Service reminders by running hours (from the compressor reading entered at every bore):
  the compressor unit has two parts with different service intervals, e.g. an Atlas
  compressor with a Cummins engine: engine service every 500 h, Atlas compressor (air-end)
  service every 1000 h. Intervals differ by make, so they must be settable.

### Phase order (proposal)
1. Owner / staff first screen (+ v2.4.0)
2. Rig setup: drillers, bit + hammer stock
3. Work details on the bill
4. Work report
5. Expenses (manager) + diesel purchases
6. Attendance
7. Casing pipe stock (turn on + finish the existing code)
8. Vehicles: insurance / tax / service reminders (hours from the compressor reading)
9. Profit & Loss report (per rig, overall)

## Answers (2026-11-22, part 6): service, vehicles, cash, P&L, attendance, casing

### Compressor service (hour meter)
- The compressor reading at every bore = the HOUR METER. Engine and compressor share ONE meter.
- Defaults: engine service every 500 h, compressor (air-end) every 1000 h. Both editable per
  compressor (some engines are 1000 h).
- Reminder 50 h before it is due.
- Next due = the hour it was ACTUALLY serviced + interval (serviced at 526 h -> next at 1026 h).
- No oil / filter items for now.

### Vehicles (one "unit" per rig)
- Defaults: Rig lorry, Support vehicle (carries the compressor), Bike. Owner can add / remove.
- Support vehicle: service by km.
- Rig lorry: has km AND an hour meter; note both, service mostly by hours (default every 1000 h).
- Documents: user-created, date based (tax, insurance, ...). Sensible defaults, removable.
  Reminder 15 days before the date.

### Expenses + manager cash
- Categories: owner can create / edit / remove. Defaults: Diesel, Spares, Food, Bike, Service
  (money spent on rig / vehicle service).
- The manager's cash in hand must always be visible, updating with every entry:
  - Cash in: cash given by owner / office; customer payment collected by the manager
    (pick the bill number -> it is also recorded as a payment on that bill).
  - Cash out: expenses; cash handed to the owner or to an office staff member.
- Office staff: name + unique ID. The office also has expenses (staff salary, tea, ...) and purchases.

### Diesel purchases
- Litres + rate per litre -> total worked out.
- Bunk name as a remark with suggestions from history (type 1-2 letters to pick an old one;
  type a new name otherwise). Sometimes diesel comes from a vehicle, not a bunk.

### Profit & Loss
- Show both billed and collected. Customers almost always get a discount (₹500-2000) at
  payment: record discount separately; anything not paid stays pending.
- Bit / hammer purchases: full expense in the month bought (not spread per foot).
- P&L visible to the owner only by default; manager / partner when the owner allows.

### Attendance (workers: drillers, helpers, labour)
- Fixed daily wage per worker. Present / absent / half day. Advances (from the manager or the office).
- Running balance per worker after every attendance / advance / payment:
  how many days worked, and whether we owe them or they owe us.

### Casing pipe stock
- Bought by PIPE COUNT (1 pipe = 20 ft), stored and shown in feet per rig.
- Low-stock alerts, editable: 7″ below 100 ft, 10″ below 25 ft.
- Purchase cost per pipe, different for 7″ and 10″, editable.

## Answers (2026-11-22, part 7): people, roles, cash hand-over, casing billing
- Workers (operators, helpers, drivers, labour) are records only, for admin + payroll:
  company, current work, days worked, balance. They never log in or enter anything.
- The word is OPERATOR (not "driller"): the operator drills, and the work log / owner report
  must show which operator drilled. (Rename "Driller" -> "Operator" everywhere in this plan.)
- App roles: a driver who has to bill / manage is made a MANAGER (signs in with Google,
  owner invites him). The separate "Driver" app role goes away (existing ones -> Manager).
- A staff member who leaves: owner removes him -> no access. Joining another company =
  that owner invites him (already how invites work).
- Cash hand-over: the receiver (owner / office) ticks "Received ✓"; only then the
  manager's balance goes down. Both see it.
- 7″ casing billing: with pipe ₹400/ft; drilling only (no pipe) ₹200/ft
  (name + rate editable, e.g. "Re-cutting charge"). Pipe pulled out later (dry bore):
  change the bill to the ₹200 rate and the feet go back to stock. Pipe broken / left in:
  keep ₹400. So the choice per bill must be easy to change.
- System page (domain, hosting, services...): private, super admin only, stored in Supabase.
- Still open: UPI / bank "accounts" list (Owner – SBI, Office – GPay) proposal: not answered yet.

- Decided: System page in Supabase (admin only). UPI/bank "accounts" list: OK.

## Answers (2026-11-22, part 8)
- OB bits: not tracked for now (they do not measure OB bits). Bits = 6.5″ only.
- Hammers: 6.5″ or 9″ OB. The OB section sometimes uses a new hammer, sometimes an already-used
  6.5″ hammer, so in the work log the OB section must list ALL hammers of the rig.
- Hammer warning limits editable by the owner: defaults 6.5″ = 10,000 ft, 9″ OB = 15,000 ft
  (saved in brand: bitWarnMm, hammerWarnFt). Bit warning below 158 mm.

## Owner's change list while testing (from 2026-11-22, after v2.10.0)
Status: 1-6 RELEASED in v2.11.0 (d015030, 22 Nov 2026). Owner checks on drillrig.in; more changes to come.
1. New bill drilling depth must never go past the rate card's last slab (e.g. slabs up to
   2000 ft -> no 2001 ft). Tell the user to extend the slabs in Rates instead.
   Today (v2.10.0): placeholder "up to X ft"; the price already stops at the last slab, but the
   box keeps the typed number until the user leaves it, then it is set to X with a toast
   ("Add a slab in Rates to bill deeper"). Editing a saved bill allows up to 2500 ft.
   Plan: stop it while typing, a clear message under the depth box with a "Go to Rates" button,
   and the same limit when a saved bill is edited.
2. Tap the fixed FINAL BILL bar at the top -> bill preview; show (animation) that it can be tapped.
   Built: previewTag.js (eye + 3 pulses once per bill; not ready -> says what is missing).
3. Staff mobile number validation. Built: core/phone.js indianMobile (10 digits, 6-9 start) in the
   staff waiting screen and the worker form (they accepted junk before).
4. BUG: workers added did not show in Work details > Operator. Fixed (the page reads them fresh).
5. Work details confusing on New Bill -> own page. Built: one summary row on the bill, the form on
   its own page (workCard.js).
6. Make "first bill" easy for new users. Built: coach on the bill form (customer -> village / site
   -> depth -> Preview -> Save), pulse + numbered tip.
Local test: npx vite preview --host 0.0.0.0 --port 4173, phone opens http://<PC IP>:4173/?test=1
(?test=1 skips Google sign-in only on localhost / home-network addresses).
