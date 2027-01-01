// Which Help topics fit what a person writes (owner, 24 Dec 2026): "pdf varala", "rate change panna mudiyala",
// "How do I add my manager?". Used by Support > Write to us, the super admin's Ready answers and the Help guide's
// search. No AI and no server: words of the topics, words that mean the same, and small words left out. Pure (tests/helpMatch.test.js).
import { HELP_TOPICS, searchTopics } from './helpTopics.js';

/** Words that say nothing about the topic: English, Tanglish, Tamil. */
const SMALL = new Set(`a an the is are was were be been am i im my me mine we our us you your u it its this that these those there here he she they them their his her
and or but if so then than as at on in of to for from by with without into about after before again also only just all any some every each more most very too much many up down out off over under
do does did done doing how what when where which who why can could cant cannot will would wont should shall may might must have has had not no dont doesnt didnt isnt wasnt never none nothing
want wants need needs needed like please pls plz sir anna bro hi hello dear thanks thank ok okay yes get gets got getting give gives gave come comes coming came go goes going gone went put make makes making made
show shows showing shown see seen look looks find found able unable work works working worked use using used try tried problem problems issue issues error help idea question wrong correct right properly proper good bad new old one two
left right half app application drillrig page screen option button way thing things time now today tomorrow yesterday day daily first last next same other open close click tap press keep know tell say said type typed enter
venum venam vendum venda varala varla varalai varalay varuthu varum varudhu vara vanthu vandhu vandhuchu vanga irukku iruku irukka iruka irukkum irundha iruntha irukanum illa illai ila ilaya illaya illama ellam ella ellame enna ena ennoda enoda ennaku enaku enakku ungaloda unga ungaluku enga engaloda engaluku namma nama
epdi eppadi epadi yepdi epo eppo epavum epovum enga engu yaru yaaru yean yen ean edhu ethu ethuku athu adhu athula adhula ithu idhu ithula idhula intha indha antha andha oru onnu rendu kum ku la le lam than dhan dhaan thaan nu num um a ah aa oda odu kitta kita apo appo apram appuram ipo ippo innum inum konjam romba mattum
panna pannu pannanum pananum panlam pannalam panren pannren pandrathu panrathu panradhu panurathu panni pani paninen panninen pannum panunga pannunga pannirken panala pannala panamudiyala aagala agala aguthu aagudhu agum agathu mudiyala mudiyalai mudiyathu mudiyuma mudila mudiyum theriyala theriyalai theriyuma teriyala teriyuma theriyathu
poten potu pota podanu pogala pogalai poguthu pogum poga poganum pochu poiduchu poiruchu kanom kaanom kanum kaanum kaanala kanala kaatu kaattu kaatala kattala katta kaatta mari maari mathiri maadhiri pola nalla sari thappa thappu seri correcta sollunga solunga sollu kudu kudunga kudukka kuduka kodunga vechu vaikka vekka vekkanum edukka eduka eduthu edukanum aprm bt pana unga
app appla appa sir ji customerku எப்படி எப்படினு எங்க என்ன`.split(/\s+/));

/** Words that mean the same: the first one stands for all. */
const SAME = `bill bills invoice invoices billing receipt பில் பில்லு rasidhu
pdf pdfs print printing printer பிடிஎப்
whatsapp watsapp whatsap watsap whatapp wattsapp whatsup watsup wa whastapp whatshap வாட்ஸ்அப் வாட்ஸப்
send sending sent share sharing anuppu anupa anuppa anupanum anupurathu anupala anuppala anupu அனுப்ப
edit change changed changing modify correction maathu mathu maatha matha maathanum mathanum maara marala maaththa maatha maatrum thirutha மாற்ற மாத்த
delete deleted remove removed removing erase azhika alika alikka azhikka neekka neeka நீக்க அழிக்க
add adding added create created creating serka serkka sekka sekanum serkanum சேர்க்க
rate rates price prices vilai velai-rate ratu ரேட் விலை
payment payments paid pay paying received kaasu kasu panam cash amount-got money rupees பணம் காசு
balance balances due dues pending baaki baki paaki outstanding unpaid kadan பாக்கி கடன்
advance advances munpanam முன்பணம்
discount discounts concession kuraippu kuraika kuraikka less தள்ளுபடி
customer customers client clients party parties கஸ்டமர்
agent agents broker brokers middleman ஏஜென்ட்
commission commision comission commison கமிஷன்
diesel desel disel dizel deisel fuel டீசல்
stock stocks ஸ்டாக்
pipe pipes paip பைப்
casing casings kesing கேசிங்
staff staffs worker workers labour labours labor labourer coolie velaikaran aal aalu ஆட்கள்
salary salaries wage wages sambalam samalam payroll சம்பளம்
attendance attendence present absent varugai வருகை
manager managers மேனேஜர்
rig rigs lorry ரிக்
vehicle vehicles vandi vandy வண்டி
gst gstin gsttax tax taxes vari cgst sgst igst வரி
report reports statement statements kanakku kanaku ரிப்போர்ட் கணக்கு
notification notifications notify alert alerts bell நோட்டிபிகேஷன்
reminder reminders remind நினைவூட்டல்
number no.number numbers mobile mobiles நம்பர் மொபைல்
phone phones handset போன்
name names peyar per-name பெயர்
company business firm கம்பெனி
address addresses mugavari முகவரி
bit bits பிட்
hammer hammers hamer ஹேமர்
service servicing servis சர்வீஸ்
sharpen sharpening sharp grinding
purchase purchases buy buying bought vanganum vaanga vangura vangina kolmudhal வாங்க
dealer dealers shop shops supplier suppliers distributor distributors kadai கடை
expense expenses selavu spend spent spending kharcha செலவு
profit profits loss labam laabam nastam nashtam லாபம் நஷ்டம்
quotation quotations quote quotes estimate estimates estimation கொட்டேஷன்
rebore reboring rebores ரீபோர்
backup backups restore recover safe பேக்கப்
lost lose losing missing tholanju tholaindhu
signal internet network tower offline net சிக்னல்
install installing download downloading இன்ஸ்டால்
referral refer referral coupon coupons offer offers
approval approve approvals permission allow permit அனுமதி
colour color colours colors theme design நிறம்
sample demo model
qr upi gpay phonepe paytm googlepay scan scanner
invite inviting invited
login signin signing logout
home dashboard
slab slabs
quick shortcut
search history
insurance permit-paper papers paper fc emi loan
operator operators driver drivers helper helpers
history searching
depth feet foot ft adi ஆழம் அடி
bata batta
make making made poda podu podanum podurathu podrathu potta podala podunga போட போடுறது போடறது`.split('\n').map((l) => l.trim().split(/\s+/));

/** What people write when they need this topic (Tanglish and English). A new topic gets its line here too. */
export const ASKS = {
    'new-bill': 'new bill|make bill|bill add|first bill|bata add|rod length|1 rod|add rod|rods in depth|drill rod feet|20 feet rod',
    'many-bores': 'two bores in one bill|rendu bore ore bill|second bore same customer|4.75 bore|small rig bore',
    sample: 'sample bill|demo bill paakanum',
    whatsapp: 'pdf|pdf send|bill whatsapp|bill send|send pdf whatsapp|customer bill whatsapp|customer bill send',
    work: 'work details|start locked|hour meter|compressor hours|skip work details',
    'work-report': 'work report|bore report|month work report',
    'buy-bits': 'bit purchase|add bit|add hammer|new bit|new hammer|hammer purchase|ob hammer purchase|buy bit|buy hammer|buy ob hammer|dealer bit',
    'tool-care': 'bit sharpen|hammer service|bit size|bit damage|bit refund|bit life|hammer life|hammer scrap|ob hammer feet|ob hammer life|casing feet hammer',
    'diesel-tank': 'diesel stock|diesel tank|diesel balance|diesel litre|diesel add|diesel fill|diesel poda|diesel adjust',
    'staff-wages': 'salary|attendance|staff salary|staff attendance|staff advance|operator advance|operator salary|salary balance|staff add|operator add|staff number|staff name',
    expenses: 'expense add|cash in hand|expense entry|petty cash|food expense|staff cash',
    'pipe-stock': 'pipe stock|casing stock|stock count|opening stock|stock move rig|stock transfer|pipe balance stock|stock adjust|pipe adjust',
    quotation: 'quotation|estimate|price on the phone|tell the price on call|how much for 500 feet',
    'booking-link': 'booking link|customer book online|online booking|booking qr|qr on lorry|request from customer|block a number|customer enquiry',
    bookings: 'booking|bore booking|calendar|book a day|next bore|tamil date|rahu kalam|nalla neram|panchangam|keel nokku|mel nokku|which day which rig',
    rebore: 'rebore|flushing|old bore deepen',
    'gst-bill': 'gst bill|apply gst|put gst|tax invoice|gst number|gst filing|gst add',
    reports: 'report download|excel report|auditor report|month report|report pdf|all bills excel',
    dealers: 'dealer balance|bunk balance|diesel bunk|shop balance|dealer add',
    papers: 'insurance|insurance date|fc date|permit date|road tax|vehicle papers|vehicle service|oil service|service reminder|compressor service',
    emi: 'emi|loan|emi reminder|rig loan|bank loan',
    'delete-account': 'delete my account|delete account|remove my account|close my account|account delete|stop using drillrig',
    'recycle-bin': 'recycle bin|deleted bill back|deleted by mistake|restore bill|bring back bill|bill missing',
    'whatsapp-bill': 'whatsapp message change|whatsapp bill lines|whatsapp format',
    'edit-bill': 'bill edit|bill change|bill correction|saved bill|saved bill change|bill search|old bill|bill delete',
    payment: 'payment add|payment entry|customer payment|payment edit|payment delete|balance received|payment type|record payment',
    'staff-app': 'staff app|staff see salary|staff own page|labour app|my work|family salary|staff link|came today',
    aadhaar: 'aadhaar|aadhar|adhar|staff aadhaar|aadhaar number|police hospital|police page|for police',
    ask: 'ask drillrig|chittu|bird|speak to chittu|voice|microphone|talk instead of typing|ask a question to the app|ai assistant',
    find: 'find bill|search bill|find customer|search customer|search button|bill thedu',
    'quick-menu': 'quick menu|shortcut|most used',
    home: 'home numbers|dashboard|total sales|cash with manager',
    profit: 'profit loss|month profit|bore profit|net profit|labam nastam|price check|how much did i earn',
    due: 'customer balance|balance customer|balance list|due list|due customer',
    advance: 'discount|advance bill|discount bill|discount add|advance payment|advance add|give discount',
    customers: 'customer add|customer name change|customer list|customer edit|customer number change',
    agents: 'agent add|agent commission|commission|agent balance|commission change',
    rates: 'rate change|rate edit|rate card|per feet rate|7 inch rate|casing rate|rate set',
    'new-rate': 'new rate card|slab rate|slab add|slab change|rate 100 feet',
    grace: 'grace feet|buffer feet|hammer length|hammer feet in bill|add hammer feet to every bill|hammer amount|5 feet hammer|hammer 5 feet bill',
    casing: 'casing name|casing pipe name|casing add|casing rename',
    'other-items': 'ms pipe|cap|welding|other items|extra item add|motor fitting',
    company: 'company name change|logo|logo change|company address|bill number change|bill prefix|company edit|footer note',
    'my-number': 'my number change|my mobile change|phone number change|login number|new sim|number change',
    team: 'manager add|staff invite|invite|staff login|team add|partner add|add person|office staff add|driver add team',
    hire: 'hire rig|rent rig|rig vadagai|other rig|hired rig|agent hire rig',
    rigs: 'rig add|rig name change|second rig|rig delete|rig hide|rig colour|vehicle add|vehicle number',
    upiqr: 'upi qr|qr code|upi id|qr bill|qr',
    billlook: 'bill design|bill look|bill template|bill format|bill colour|invoice design|bill style|bill book|letterhead',
    theme: 'app colour|colour change|theme|font size|letter size|bigger letters|letters small|text bigger|big letters|font change|sunlight|cannot read outside|vibration|look of the app',
    offers: 'coupon|referral|free days|my balance|refer money|plan validity|friend refer|plan price',
    backup: 'backup|new phone|phone lost|phone change|bills missing|data missing|data lost|restore bills|bills lost|google login|all bills missing|second phone',
    install: 'install app|play store|home screen icon|download app|app install',
    reminders: 'notification|reminder|notification missing|reminder time|notification off|insurance reminder|service reminder|popup off',
    askowner: 'owner permission|approval|staff delete bill|allow staff|staff discount',
    offline: 'signal|offline bill|no internet|without internet',
    support: 'ticket|call support|contact|instagram|complaint'
};

const same = new Map(SAME.flatMap((l) => l.map((w) => [w, l[0]])));
// A Tamil sign belongs to its letter (\p{M}); 4.75 and 7" stay one word.
const cut = (s) => String(s || '').normalize('NFC').toLowerCase().replace(/[’']/g, '').replace(/re[\s-]bore/g, 'rebore').replace(/whats[\s-]app/g, 'whatsapp').replace(/(\d)\s*(?:"|inch(?:es)?\b)/g, '$1inch ').match(/\d+(?:\.\d+)?(?:inch)?|[\p{L}\p{M}]+/gu) || [];
const ENDS = ['ukku', 'kku', 'kum', 'ku', 'oda', 'la', 'le', 'ah', 'a', 'ai', 'um', 's'];
/** One word as the topics know it. Tanglish endings go ("customerku", "billa", "rate-ah"). */
function stem(w) {
    if (same.has(w)) return same.get(w);
    if (SMALL.has(w) || known.has(w)) return w;
    for (const e of ENDS) {
        const short = w.endsWith(e) ? w.slice(0, -e.length) : '';
        if (short.length >= 3 && (same.has(short) || known.has(short))) return same.get(short) || short;
    }
    return w;
}
let known = new Set(); // every word of the topics; filled with the index below
/** The words of a sentence that say something, each once. */
const words = (s) => [...new Set(cut(s).filter((w) => !SMALL.has(w) || same.has(w)).map(stem))].filter((w) => !SMALL.has(w));

/** Small words that count when they stand beside their word: "new phone", "make a bill". */
const WITH = new Set(['new', 'my', 'first', 'make', 'look']);
const FIELD = { title: 3, words: 2, short: 1 };
let index = null;
function build() {
    const raw = HELP_TOPICS.map((t) => ({ t, asks: (ASKS[t.id] || '').split('|').filter(Boolean) }));
    known = new Set(raw.flatMap(({ t, asks }) => cut(`${t.title} ${t.short} ${t.words} ${asks.join(' ')}`)));
    const rows = raw.map(({ t, asks }) => {
        const w = new Map();
        for (const [f, n] of Object.entries(FIELD)) for (const x of words(t[f])) w.set(x, Math.max(w.get(x) || 0, n));
        const a = asks.map((q) => [...new Set(cut(q).map(stem))].filter((x) => !SMALL.has(x) || WITH.has(x))).filter((q) => q.join() !== 'bill');
        for (const x of a.flat()) w.set(x, Math.max(w.get(x) || 0, 2));
        return { t, w, a };
    });
    const df = new Map();
    for (const r of rows) for (const x of r.w.keys()) df.set(x, (df.get(x) || 0) + 1);
    index = { rows, rare: (x) => Math.log((rows.length + 1) / (df.get(x) || 1)) };
}

function scored(text) {
    if (!index) build();
    const line = cut(text).map(stem); // with the small words
    const near = (a, b) => line.some((x, i) => x === a && line.some((y, j) => y === b && Math.abs(i - j) <= 2));
    const fits = (q) => q.every((x, i) => (WITH.has(x) ? near(x, q[i + 1] || q[i - 1]) : line.includes(x)));
    const say = words(text);
    const out = [];
    for (const { t, w, a } of index.rows) {
        let score = 0;
        for (const x of say) {
            const hit = w.get(x) || 0;
            if (hit) score += hit * index.rare(x);
            else if (x.length >= 4) { // half a word, while typing: "paym"
                for (const [y, n] of w) if (y.startsWith(x)) { score += 0.6 * n * index.rare(y); break; }
            }
        }
        // What people ask, word for word: every word of the ask is in the sentence. More words fit better.
        let ask = 0, said = [];
        for (const q of a) {
            const n = q.length && fits(q) ? 4 + 4 * q.length + q.reduce((sum, x) => sum + (SMALL.has(x) ? 0 : index.rare(x)), 0) : 0;
            if (n > ask) { ask = n; said = q; }
        }
        if (score || ask) out.push({ t, score: score + ask, ask, said });
    }
    return out.sort((x, y) => y.score - x.score || y.ask - x.ask);
}

/** The topics that may help, best first, at most `max`. Nothing when no topic really fits. */
export function matchTopics(text, max = 2) {
    const all = scored(text).filter((x) => x.ask > 0);
    const top = all[0];
    // "bill number change" is about the bill number, not also about "number change".
    return all.filter((x) => x === top || (x.score >= top.score * 0.6 && !x.said.every((w) => top.said.includes(w)))).slice(0, max).map((x) => x.t);
}

/** For the Help guide's search: what fits the sentence, then every topic with all the words, or else some of them. */
export function findTopics(text) {
    if (!cut(text).length) return HELP_TOPICS;
    const strict = /[a-z0-9]/i.test(text) ? searchTopics(text) : [];
    const loose = strict.length ? [] : scored(text).filter((x, i, all) => x.score >= 4 && x.score >= all[0].score * 0.5).slice(0, 5).map((x) => x.t);
    return [...new Set([...matchTopics(text), ...strict, ...loose])];
}

export const topicOf = (id) => HELP_TOPICS.find((t) => t.id === id) || null;
/** The 3D picture of a topic: the same one the thing has on Menu and Stock. */
const ART = { 'file-plus-2': 'receipt', 'receipt-text': 'receipt', 'rotate-ccw': 'drill', pencil: 'receipt', house: 'bar-chart-3', 'badge-indian-rupee': 'indian-rupee', target: 'ruler', 'users-round': 'users', cloud: 'database-backup', 'wifi-off': 'phone-user', smartphone: 'phone-user' };
export const artOf = (t) => ART[t.icon] || t.icon;
export const stepsText = (t) => `${t.steps.length} ${t.steps.length === 1 ? 'step' : 'steps'}`;

/** A topic as an answer to a person, never longer than `max` letters: whole steps only. */
export function answerText(t, max = 1000) {
    const top = 'Thank you for telling us. Please try this:', end = 'If it is still not OK, write here again.';
    const size = (s) => [...s].length;
    const lines = [];
    for (const [i, s] of t.steps.entries()) {
        const next = `${i + 1}. ${s}`;
        if (size([top, ...lines, next, 'More in Menu, Help guide.', end].join('\n')) > max) { lines.push('More in Menu, Help guide.'); break; }
        lines.push(next);
    }
    return [top, ...lines, end].join('\n');
}
