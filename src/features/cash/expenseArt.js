// Everything a borewell business spends on, with its picture (owner, 24 Dec 2026: "rig, support, compressor and the
// others: think of all of it and get it ready"). Pure: no DOM, no storage (tests/expenseNames.test.js).
//   key    saved on the entry (category); the old keys spares, food, bike, service, other stay the same
//   ic     picture name for svg3d (ui/icons3d.js, ui/expensePics.js)
//   words  other ways people type it, English and Tamil / Hindi words in English letters
const c = (key, label, ic, words = '') => ({ key, label, ic, words: words ? words.split(',').map((w) => w.trim()) : [] });

export const GROUPS = [
    { key: 'food', label: 'Food', names: [
        c('food', 'Food', 'utensils', 'meals, meal, lunch, dinner, breakfast, tiffin, hotel, saapadu, sapadu, sappadu, saapaadu, khana, mess, biryani, briyani, parotta'),
        c('tea', 'Tea', 'x-tea', 'coffee, chai, chaya, tea coffee, tea snacks'),
        c('water', 'Water', 'x-water', 'water can, drinking water, thanni, tanni, mineral water, can water, water bottle'),
        c('snacks', 'Snacks', 'x-snack', 'bajji, vada, vadai, bonda, samosa, biscuit, bun'),
        c('cool_drinks', 'Cool drinks', 'x-juice', 'juice, soda, cooldrinks, cool drink, coconut, ilaneer, buttermilk, mor'),
        c('chicken', 'Chicken', 'x-chicken', 'mutton, fish, meat, egg, eggs, kari, meen'),
        c('vegetables', 'Vegetables', 'x-veg', 'vegetable, veg, kaikari, kai, fruit, fruits'),
        c('groceries', 'Groceries', 'x-grocery', 'grocery, rice, provisions, maligai, masala, cooking oil, arisi, dal'),
        c('milk', 'Milk', 'x-milk', 'curd, paal, thayir'),
        c('gas', 'Gas cylinder', 'x-gas', 'cylinder, gas, lpg, stove, gas refill')
    ] },
    { key: 'rig', label: 'Rig', names: [
        c('spares', 'Spares', 'cog', 'spare, spare parts, spare part, parts'),
        c('service', 'Service', 'wrench', 'repair, mechanic, servicing, repairs, rig service, rig repair'),
        c('hydraulic_oil', 'Hydraulic oil', 'x-oil', 'hydraulic, hyd oil, oil, 68 oil'),
        c('engine_oil', 'Engine oil', 'x-oil', 'oil change, gear oil, brake oil'),
        c('grease', 'Grease', 'x-grease', 'greasing, grease gun'),
        c('hose', 'Hose', 'x-hose', 'hose pipe, hydraulic hose, hose clamp, hose clip'),
        c('welding', 'Welding', 'x-weld', 'weld, gas cutting, cutting, lathe, lathe work, turning, welding rod'),
        c('drill_rod', 'Drill rod', 'x-rod', 'rod, rods, drill pipe, rod thread, threading'),
        c('bit_sharpening', 'Bit sharpening', 'drill', 'sharpening, sharpen, bit grinding, grinding, bit'),
        c('hammer_parts', 'Hammer parts', 'hammer', 'hammer, piston, hammer spare, hammer spares, foot valve'),
        c('foam', 'Foam', 'x-foam', 'drilling foam, foam oil, soap oil, soap, polymer'),
        c('seal_kit', 'Seal kit', 'x-seal', 'seal, seals, oring, o ring, packing, gasket'),
        c('bearing', 'Bearing', 'x-bearing', 'bearings, bush'),
        c('belt', 'Belt', 'x-belt', 'fan belt, v belt, belts'),
        c('filter', 'Filter', 'x-filter', 'diesel filter, oil filter, air filter, filters'),
        c('bolts', 'Bolts, nuts', 'x-bolt', 'bolt, nut, nuts, screw, clamp, bolt nut'),
        c('rope', 'Rope', 'x-rope', 'wire rope, sling, chain, kayiru, winch rope'),
        c('pump', 'Pump', 'x-pump', 'hydraulic pump, water pump, motor, pump repair'),
        c('electrical', 'Electrical', 'zap', 'wire, wiring, light, lights, switch, fuse, alternator, self motor, starter, dynamo, electrician'),
        c('generator', 'Generator', 'x-generator', 'genset, dg, generator service, generator repair, generator rent'),
        c('battery', 'Battery', 'x-battery', 'batteries, battery charge'),
        c('tools', 'Tools', 'x-toolbox', 'tool, spanner, jack, wrench'),
        c('paint', 'Paint', 'palette', 'painting, painter, sticker'),
        c('cleaning', 'Cleaning', 'x-rag', 'cotton waste, waste cloth, broom, phenyl')
    ] },
    { key: 'compressor', label: 'Compressor', names: [
        c('compressor', 'Compressor', 'compressor', 'compressor repair, compressor service, air end, airend'),
        c('compressor_oil', 'Compressor oil', 'x-oil', 'air end oil, screw oil'),
        c('separator', 'Separator', 'x-filter', 'oil separator, separator element'),
        c('air_hose', 'Air hose', 'x-hose', 'air pipe, compressor hose'),
        c('coolant', 'Coolant', 'x-radiator', 'radiator, radiator water'),
        c('valve', 'Valve', 'x-valve', 'ball valve, safety valve, gate valve')
    ] },
    { key: 'vehicle', label: 'Support vehicle and travel', names: [
        c('puncture', 'Puncture', 'x-tyre', 'punchar, panchar, puncher, panjar, tube, patch, air filling'),
        c('tyre', 'Tyre', 'x-tyre', 'tire, tyres, retreading, rethread, wheel'),
        c('transport', 'Transport', 'truck', 'lorry, lorry rent, load, loading, unloading, freight, shifting, tempo, vehicle rent'),
        c('bike', 'Bike', 'bike', 'bike petrol, two wheeler, bike service, scooter'),
        c('petrol', 'Petrol', 'x-petrol', 'petrol can, car petrol'),
        c('toll', 'Toll', 'x-toll', 'fastag, toll gate, tollgate, tolls'),
        c('parking', 'Parking', 'x-parking', 'parking fee'),
        c('permit', 'Permit', 'file-text', 'rto, border, road tax, tax, state permit, insurance, fc'),
        c('fine', 'Fine', 'x-fine', 'police, traffic, challan, penalty, traffic fine'),
        c('crane', 'Crane, JCB', 'x-crane', 'crane, jcb, towing, tow, hydra, tractor, poclain'),
        c('vehicle_service', 'Vehicle service', 'support', 'lorry service, car service, lorry repair, vehicle repair'),
        c('water_wash', 'Water wash', 'x-wash', 'wash, washing, lorry wash'),
        c('bus_fare', 'Bus, taxi', 'x-bus', 'bus, bus fare, train, taxi, cab, auto, travel, ticket, fare')
    ] },
    { key: 'site', label: 'Bore site', names: [
        c('pvc', 'PVC fittings', 'x-elbow', 'pvc pipe, end cap, coupling, reducer, solvent, elbow, bend, pvc gum'),
        c('cement', 'Cement, sand', 'x-cement', 'cement, sand, gravel, jalli, m sand'),
        c('water_tanker', 'Water tanker', 'x-tanker', 'tanker, tanker water, water load, water lorry, thanni lorry, water tank'),
        c('water_point', 'Water point', 'x-waterpoint', 'diviner, geologist, water finder, water diviner, survey, point marking')
    ] },
    { key: 'office', label: 'Staff and office', names: [
        c('bata', 'Bata', 'coins', 'batta, allowance, overtime, tips, night bata'),
        c('room', 'Room, lodge', 'x-room', 'room, lodge, stay, room rent, hotel room'),
        c('medicine', 'Medicine', 'x-med', 'tablet, tablets, first aid, medical, marunthu'),
        c('hospital', 'Hospital', 'x-hospital', 'doctor, clinic, injury'),
        c('uniform', 'Uniform, safety', 'x-shirt', 'uniform, dress, shoe, shoes, gloves, helmet, raincoat, safety'),
        c('recharge', 'Recharge', 'x-phone', 'mobile, phone, internet, wifi, sim, mobile recharge, phone bill, data'),
        c('rent', 'Office rent', 'x-rent', 'rent, yard rent, shed rent, godown, shed'),
        c('current_bill', 'Current bill', 'x-bulb', 'current, eb, eb bill, electricity, electricity bill, power bill'),
        c('stationery', 'Print, paper', 'x-paper', 'stationery, bill book, xerox, print, printing, pen, paper, visiting card'),
        c('advertising', 'Advertising', 'x-mike', 'banner, board, notice, pamphlet, ads, advertisement, flex'),
        c('courier', 'Courier', 'x-parcel', 'parcel, post, lorry office'),
        c('pooja', 'Pooja', 'x-lamp', 'puja, ayudha pooja, flowers, flower, poo, camphor, lemon'),
        c('donation', 'Donation', 'x-temple', 'temple, kovil, church, mosque, festival, nankodai'),
        c('gift', 'Gift', 'gift', 'gifts, sweets, sweet'),
        c('bank_charge', 'Bank charge', 'landmark', 'bank, bank charges, interest'),
        c('other', 'Other', 'x-more', 'misc, miscellaneous, others, etc')
    ] }
];
export const NAMES = GROUPS.flatMap((g) => g.names.map((n) => ({ ...n, group: g.key })));
const BY_KEY = new Map(NAMES.map((n) => [n.key, n]));

/** Entries other screens make by themselves (purchases, papers, EMI, rig hire): a picture, but never offered here. */
const AUTO = new Map(Object.entries({ casing_pipes: 'cylinder', bit_buy: 'drill', hammer_buy: 'hammer', bits_hammers: 'drill', other_items: 'stock', diesel_bunk: 'fuel', diesel: 'fuel', rig_hire: 'rig', loan_emi: 'landmark', vehicle_papers: 'file-text', wages: 'hand-coins' }));
export const isAuto = (key) => AUTO.has(key);

/** Shown first until this person has entries of their own; agents have no rig. */
export const STARTERS = ['food', 'tea', 'water', 'puncture', 'transport', 'spares', 'service', 'petrol', 'toll', 'welding', 'hydraulic_oil', 'bata', 'room', 'recharge'];
export const AGENT_STARTERS = ['food', 'tea', 'petrol', 'bus_fare', 'transport', 'recharge', 'water_point', 'toll', 'room', 'advertising'];

/** Which money group (Money, reports): rig, compressor and vehicle upkeep counts as Service and spares. */
const UPKEEP = new Set([...GROUPS.filter((g) => g.key === 'rig' || g.key === 'compressor').flatMap((g) => g.names.map((n) => n.key)), 'puncture', 'tyre', 'vehicle_service', 'water_wash']);
export const isUpkeep = (key) => UPKEEP.has(key);

/** The known name this text is one wrong letter away from ("weldng" → Welding). */
export const typoOf = (text) => { const t = norm(text); return EXACT.has(t) ? null : PHRASES.find(({ w }) => near(t, w))?.n || null; };

/** The same name whatever the capitals, dots and spaces: "Bolt & Nut " = "bolt nut". */
export const norm = (s) => String(s ?? '').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();

const PHRASES = NAMES.flatMap((n) => [norm(n.label), ...n.words.map(norm)].map((w) => ({ w, n })));
const EXACT = new Map(PHRASES.slice().reverse().map(({ w, n }) => [w, n])); // the first in the list wins

/** One letter wrong, missing or too much ("welting", "pucture"). Only words of 5 letters or more. */
function near(a, b) {
    if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1 || a[0] !== b[0]) return false;
    let i = 0;
    while (i < a.length && a[i] === b[i]) i += 1;
    let j = 0;
    while (j < Math.min(a.length, b.length) - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j += 1;
    return Math.max(a.length, b.length) - i - j <= 1;
}

/** The known name that is exactly this ("Meals" → Food), or null. */
export const sameName = (text) => EXACT.get(norm(text)) || null;

/** The known name that fits a typed one best: "bike petrol" → Bike, "Diesel filter new" → Filter. Null = no idea. */
export function guess(text) {
    const t = norm(text);
    if (!t) return null;
    if (EXACT.has(t)) return EXACT.get(t);
    const inside = PHRASES.filter(({ w }) => ` ${t} `.includes(` ${w} `)).sort((a, b) => b.w.length - a.w.length)[0];
    if (inside) return inside.n;
    const words = t.split(' ');
    return PHRASES.find(({ w }) => words.some((x) => near(x, w)))?.n || null;
}

/**
 * The picture of a saved entry or a name: chosen for it, else the known one of its key, else what the super admin
 * chose for this name (learned: { "generator": "x-battery" }), else the best guess. '' = none: the first letter shows.
 */
export function artOf({ key = '', label = '', ic = '' } = {}, learned = {}) {
    return ic || (key === 'other' && norm(label) === 'other' ? 'x-more' : '') || AUTO.get(key) || (key !== 'other' && BY_KEY.get(key)?.ic) || learned?.[norm(label)] || guess(label)?.ic || '';
}

/** Every picture a person can choose for their own name, the first name of each picture as its words. */
export const PICTURES = [...new Map(NAMES.filter((n) => n.key !== 'other').map((n) => [n.ic, { ic: n.ic, label: n.label, group: n.group }])).values()];

// ---- Is it a person? ("Helper Kumar": then it belongs to Staff, or the salary at the month end is wrong)
const STAFF_WORDS = /\b(driver|helper|operator|labou?r|labou?rers?|manager|supervisor|staff|salary|salaries|wages?|advance|sambalam|sampalam|coolie|kooli|cook|watchman)\b/;
/** workers: [{ id, name }] → { worker } (one of the staff) | { word } (a staff word) | null. */
export function personIn(text, workers = []) {
    const t = norm(text);
    if (!t || sameName(text)) return null;
    const w = workers.filter((x) => { const n = norm(x?.name); return n.length > 2 && ` ${t} `.includes(` ${n} `); }).sort((a, b) => b.name.length - a.name.length)[0];
    if (w) return { worker: w };
    const m = t.match(STAFF_WORDS);
    return m ? { word: m[1] } : null;
}
