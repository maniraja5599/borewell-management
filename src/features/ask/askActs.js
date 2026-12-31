// What Chittu does while it looks (owner, 30 Dec 2026: "A + B ok, an act for every question"): beside Chittu stands the real thing
// (papers, the tank, pipes, a calendar …) and below it the three things it is doing. Pure (tests/askActs.test.js); drawn by askProps.js.
// The words say only what is really read. A number beside Chittu is always the one of the answer, never a made-up one.

const END = 'Putting the answer together';
/** id: [act, the subject in two or three words, step, step, last step] */
export const ACTS = {
    due: ['bills', 'Not paid', 'Reading your bills', 'Finding the ones not paid', 'Adding the balance'],
    lastbill: ['bills', 'Last bill', 'Reading your bills', 'Finding the newest one'],
    quotes: ['bills', 'Quotations', 'Reading your quotations', 'Finding the open ones'],
    gst: ['bills', 'GST', 'Reading your bills', 'Adding the GST'],
    billcount: ['bills', 'Bills', 'Reading your bills', 'Counting them'],
    discount: ['bills', 'Discount', 'Reading your bills', 'Adding the discounts'],
    topbore: ['bills', 'Biggest bill', 'Reading your bills', 'Finding the biggest one'],
    billno: ['search', 'Bill number', 'Reading your bills', 'Looking for this number'],
    person: ['search', 'A name', 'Looking in the names', 'Reading what belongs to this name'],

    work: ['rig', 'Bores and feet', 'Reading your bills', 'Counting bores and feet'],
    smallbore: ['rig', 'Shortest bore', 'Reading your bores', 'Finding the shortest one'],
    rebore: ['rig', 'Re-bore', 'Reading your bills', 'Finding the re-bores'],
    hours: ['rig', 'Hours of drilling', 'Reading your work details', 'Adding the hours'],
    water: ['rig', 'Water', 'Reading your bores', 'Looking at the water in each'],
    depth: ['map', 'Depth', 'Reading your bores', 'Putting them by place'],
    places: ['map', 'Places', 'Reading your bores', 'Putting them by place'],
    custin: ['map', 'Customers there', 'Reading your customers', 'Finding the ones from there'],

    profit: ['bars', 'Profit', 'Adding your bills', 'Taking off what the bores used'],
    summary: ['bars', 'The whole picture', 'Reading bills, money and expenses', 'Adding them up'],
    compare: ['bars', 'Side by side', 'Taking the same number of days', 'Putting both side by side', 'Finding the difference'],
    why: ['bars', 'The reason', 'Putting both side by side', 'Looking for the biggest change', 'Checking the reason'],
    bestmonth: ['bars', 'Best month', 'Adding each month', 'Putting them side by side'],
    spendmonths: ['bars', 'Month by month', 'Reading your expenses', 'Adding each month'],
    rigs: ['bars', 'Your rigs', 'Reading the work of each rig', 'Putting them side by side'],

    got: ['coins', 'Money that came', 'Reading the payments', 'Adding them up'],
    spent: ['coins', 'Spent', 'Reading your expenses', 'Adding them up'],
    cash: ['coins', 'Cash in hand', 'Reading what came and what went', 'Counting what is left'],
    topay: ['coins', 'To pay', 'Reading what you have to pay', 'Adding it up'],
    salary: ['coins', 'Salary', 'Reading the days and the advance', 'Adding the salary'],
    agents: ['coins', 'Agent commission', 'Reading the agent bills', 'Adding the commission'],
    shops: ['coins', 'Shop dues', 'Reading your shops', 'Adding what is not paid'],
    bank: ['coins', 'Bank', 'Looking at your money', 'Checking what is written here'],

    price: ['calc', 'Price', 'Reading your rates', 'Adding it foot by foot'],
    rates: ['calc', 'Rates', 'Opening your rates', 'Reading each one'],
    average: ['calc', 'Average', 'Adding bills and feet', 'Working out one foot and one bore'],
    value: ['calc', 'Value', 'Reading your rigs and vehicles', 'Adding the value'],

    diesel: ['tank', 'Diesel', 'Reading what was filled', 'Taking off what was used', 'Measuring what is left'],
    dieselused: ['tank', 'Diesel used', 'Reading your diesel entries', 'Adding the litres'],
    dieselrate: ['tank', 'Diesel rate', 'Reading your diesel entries', 'Finding the rate'],
    enough: ['tank', 'Is it enough?', 'Measuring diesel and pipes', 'Looking at your bookings', 'Checking if it is enough'],
    pipes: ['pipes', 'Casing pipes', 'Reading what you bought', 'Taking off what went into bores', 'Counting each size'],
    pipesused: ['pipes', 'Pipes used', 'Reading your bills', 'Counting the pipes in them'],
    stock: ['shelf', 'Stock', 'Looking at the shelf', 'Counting each thing'],
    bought: ['shelf', 'Bought', 'Reading what you bought', 'Adding it up'],
    vehicles: ['shelf', 'Vehicles', 'Looking at your vehicles', 'Reading each one'],
    hire: ['shelf', 'Hired rigs', 'Looking at the rigs you hire', 'Reading each one'],
    bits: ['bit', 'Bits', 'Looking at your bits', 'Measuring the size'],
    toolinfo: ['bit', 'Bits and hammers', 'Looking at your bits and hammers', 'Counting them'],
    hammers: ['hammer', 'Hammers', 'Looking at your hammers', 'Adding the feet of each'],
    meter: ['gauge', 'Compressor', 'Reading the hour meter', 'Counting the hours to the service'],

    staff: ['people', 'Attendance', 'Opening the attendance', 'Counting who came'],
    people: ['people', 'Staff', 'Opening your staff list', 'Counting them'],
    team: ['people', 'App users', 'Looking at who uses the app', 'Reading what each one can do'],
    operators: ['people', 'Operators', 'Reading the work of each operator', 'Putting the best on top'],
    customers: ['people', 'Customers', 'Reading your customers', 'Counting them'],
    topcust: ['people', 'Best customer', 'Reading your customers', 'Putting the best on top'],

    booking: ['calendar', 'Bookings', 'Opening your calendar', 'Finding the next bores'],
    cancelled: ['calendar', 'Cancelled', 'Opening your calendar', 'Finding the cancelled ones'],
    booklink: ['calendar', 'Booking requests', 'Opening your calendar', 'Looking for requests'],
    papers: ['calendar', 'Papers', 'Reading your papers', 'Finding the next date'],
    emi: ['calendar', 'EMI', 'Reading your loans', 'Finding the next date'],
    todo: ['calendar', 'Today', 'Looking at bores, money and stock', 'Picking what needs you'],
    panchang: ['calendar', 'Nalla Neram', 'Opening this day', 'Working out the good time'],
    plan: ['calendar', 'My plan', 'Opening your plan', 'Counting the days'],

    howto: ['book', 'Help', 'Opening the guide', 'Finding the right page'],
    open: ['book', 'A page', 'Looking at the menu', 'Finding this page'],
    about: ['book', 'DrillRig', 'Opening the guide', 'Finding the right page'],
    version: ['book', 'Version', 'Opening the app page', 'Reading the version'],
    refer: ['book', 'Referral', 'Opening the referral page', 'Reading your code'],
    support: ['book', 'Support', 'Opening the support page', 'Finding the number'],
    company: ['book', 'My business', 'Opening your company page', 'Reading the details'],
    approvals: ['book', 'Waiting for OK', 'Looking at what was sent to you', 'Counting what waits'],
    backup: ['book', 'Backup', 'Looking at your data', 'Checking the last copy'],
    bin: ['book', 'Recycle bin', 'Opening the recycle bin', 'Reading what is in it'],

    // a staff person's own page (mywork/myAskPage.js)
    mybalance: ['coins', 'Balance', 'Reading your days and your money', 'Working out the balance'],
    mysalary: ['coins', 'Salary', 'Reading your days', 'Adding the salary'],
    mygiven: ['coins', 'Advance', 'Reading what you were given', 'Adding it up'],
    mylastmoney: ['coins', 'Last money', 'Reading what you were given', 'Finding the last one'],
    myrate: ['calc', 'Salary for a day', 'Opening your details', 'Reading the salary'],
    mydays: ['calendar', 'Days worked', 'Opening your attendance', 'Counting the days'],
    myleave: ['calendar', 'Leave', 'Opening your attendance', 'Counting the leave'],
    myholiday: ['calendar', 'Holiday', 'Opening your attendance', 'Counting the holidays'],
    myunmarked: ['calendar', 'Not marked', 'Opening your attendance', 'Finding the empty days'],
    myday: ['calendar', 'That day', 'Opening your attendance', 'Reading that day'],
    mycompare: ['calendar', 'Two months', 'Opening your attendance', 'Putting both side by side'],
    mylost: ['calendar', 'Looking', 'Reading your question again', 'Looking at your days and money', 'Putting together what fits']
};
/** Not understood: it looks in everything. */
const LOST = ['search', 'Looking', 'Reading your question again', 'Looking in names, bills and the guide', 'Putting together what fits'];
/** A greeting needs no looking. */
const TALK = new Set(['hello', 'thanks', 'whoru']);

/** The subject in two or three words, '' when there is none. */
export const subjectOf = (id) => ACTS[id]?.[1] || '';

const num = (t) => Number(String(t).replace(/,/g, ''));
/** What stands on the small plate beside Chittu: the first number of the headline in this act's own unit (a line below may mean something else). → { n, pre, post, dec } | null */
const PLATE = {
    tank: [/(\d[\d,]*(?:\.\d+)?)\s?L\b/, '', ' L'], pipes: [/(\d[\d,]*) (?:pipes?|பைப்)/, '', ' pipes'], rig: [/(\d[\d,]*) (?:ft|adi|அடி)(?![\w\u0B80-\u0BFF])/, '', ' ft'], bit: [/(\d{2,3}(?:\.\d+)?) ?mm/, '', ' mm'], hammer: [/(\d[\d,]*) (?:ft|adi|அடி)(?![\w\u0B80-\u0BFF])/, '', ' ft'],
    coins: [/₹\s?(\d[\d,]*)/, '₹', ''], calc: [/₹\s?(\d[\d,]*(?:\.\d+)?)/, '₹', '']
};
export function plateOf(kind, a) {
    const p = PLATE[kind]; if (!p || !a) return null;
    const m = String(a.head || '').match(p[0]);
    return m && num(m[1]) > 0 ? { n: num(m[1]), pre: p[1], post: p[2], dec: (m[1].split('.')[1] || '').length } : null;
}
/** Two to five things side by side: given by the answer itself (a.bars), else its own lines when they are the same kind of number. → [[name, value]] */
export function barsOf(a) {
    if (a?.bars?.length > 1) return a.bars.map(([t, v]) => [t, Math.max(0, v)]);
    const kind = (e) => (/₹/.test(e) ? '₹' : /\bft\b|adi|அடி/.test(e) ? 'ft' : '');
    const l = (a?.rows || []).filter((r) => r.e && r.t && /\d/.test(r.e) && !/^\s*[−-]/.test(r.e)); const k = l[0] && kind(l[0].e); if (!k) return [];
    const same = l.filter((r) => kind(r.e) === k).slice(0, 4).map((r) => [String(r.t), num((r.e.match(/\d[\d,]*/) || ['0'])[0])]);
    return same.length > 1 && same.some((x) => x[1] > 0) ? same : [];
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** The day the calendar stops on: the first date said in the answer, else today. → 'YYYY-MM-DD' */
export function dayOf(a, today) {
    for (const t of [a?.head, a?.s || a?.sub, ...(a?.rows || []).flatMap((r) => [r.t, r.s, r.e])]) {
        const m = t && String(t).match(/\b(\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*(?: (20\d\d))?/); if (!m) continue;
        const mo = MONTHS.indexOf(m[2]); const [y, tm] = today.split('-').map(Number); const year = Number(m[3]) || (mo + 1 < tm - 6 ? y + 1 : mo + 1 > tm + 6 ? y - 1 : y);
        if (Number(m[1]) >= 1 && Number(m[1]) <= new Date(year, mo + 1, 0).getDate()) return `${year}-${String(mo + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    }
    return today;
}

/**
 * The act of one question. ctx = { today, names: names it knows, bills: how many it read, art }.
 * → { kind: '' = none, label, steps, plate, bars, names, hit, day, arts, water, bills }
 */
export function actOf(id, a = {}, ctx = {}) {
    if (TALK.has(id) || a.failed || a.shut) return { kind: '', label: '', steps: [] };
    const [kind0, label, ...steps] = ACTS[id] || LOST; if (steps.length < 3) steps.push(END);
    const bars = kind0 === 'bars' ? barsOf(a) : []; const kind = kind0 === 'bars' && !bars.length ? 'coins' : kind0;
    const rows = a.rows || [];
    return {
        kind, label, steps, bars, water: id === 'water' && rows.length > 0, level: Number.isFinite(a.level) ? Math.min(100, Math.max(4, a.level)) : 52, bills: ctx.bills || 0, art: ctx.art || 'sparkles',
        plate: plateOf(kind, a), day: kind === 'calendar' ? dayOf(a, ctx.today) : '',
        hit: ctx.hit || '', names: ctx.names || [],
        lines: rows.map((r) => String(r.t || '')).filter(Boolean).slice(0, 6), ticks: rows.map((r) => r.tick !== false), // no tick on somebody who did not come
        arts: [...new Set(rows.map((r) => r.art).filter(Boolean))].slice(0, 6)
    };
}

/**
 * The headline, written word by word: [{ t: the word }, { t, n, pre, post, dec: the amount that runs up }].
 * Only one amount runs, the first ₹ or feet / litres: a date or a bill number never counts up.
 */
export function wordsOf(text) {
    let ran = false;
    return String(text || '').split(/\s+/).filter(Boolean).map((t, i, l) => {
        const m = !ran && t.match(/^(₹?)(\d[\d,]*)(\.\d+)?([.,!?]?)$/); const unit = /^(ft|L|adi|litres?|pipes?|அடி)/.test(l[i + 1] || '');
        if (!m || (!m[1] && !unit) || num(m[2]) < 10) return { t };
        ran = true; return { t, n: num(m[2] + (m[3] || '')), pre: m[1], post: m[4], dec: m[3] ? m[3].length - 1 : 0 };
    });
}
