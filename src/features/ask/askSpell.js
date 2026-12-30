// Chittu reads a wrongly spelled word (owner, 30 Dec 2026: "English mistake ah type paninalum kandu pidikanum").
// askMath.js hears a word by its sound and forgives one letter. This is the second look, only for a sentence with a word nobody knew:
// the word is held against every word Chittu knows, a likely slip (a vowel, a doubled letter, the key beside it, two letters that
// changed places) costs little, another word costs much. The sentence is read again with the nearest ones. Two readings that are
// equally near and mean different things: it asks. A name is never made into a word. What it changed is shown with the answer.
import { langOf, near, sound, tokens, understand, understandAll } from './askMath.js';
import { SMALL, TANGLISH, WORDS } from './askWords.js';

/** The short way people write on a phone, and slips that make another real word. */
const SHORT = Object.fromEntries(`wat:what wht:what wats:what hw:how hws:how mny:many meny:many nd:and tdy:today tday:today todat:today tmrw:tomorrow tmr:tomorrow tmrow:tomorrow tomo:tomorrow tomoro:tomorrow tmw:tomorrow
    yday:yesterday ystday:yesterday yest:yesterday amt:amount amnt:amount bal:balance blnc:balance pymt:payment pmt:payment pymnt:payment custmr:customer cust:customer wk:week mth:month mnth:month mon:month yr:year
    lst:last lyf:life dew:due dews:dues pey:pay prise:price prize:price prizes:price whare:where wher:where wen:when hav:have rcvd:received recd:received qtn:quotation quot:quotation comm:commission inc:income
    exp:expenses expn:expenses exps:expenses sal:salary dsl:diesel dzl:diesel desel:diesel feets:feet foots:feet fts:feet bors:bores boars:bores boors:bores buk:booking bkng:booking pips:pipes pips:pipes hamar:hammer enuf:enough enogh:enough
    bst:best bet:best bets:best yesturday:yesterday tody:today y:why cn:can evlu:evlo evo:evlo elo:evlo evol:evlo eclo:evlo evko:evlo evkov:evlo epi:epdi edi:epdi epdy:epdi epide:epdi eppafi:epdi baake:baaki baaik:baaki baki:baaki bki:baaki bakai:baaki cah:cash cas:cash csh:cash bak:bank bnk:bank banc:bank ppe:pipe pie:pipe pip:pipe werk:work wrok:work wok:work woek:work bure:bore boe:bore boore:bore bere:bore bre:bore boer:bore moey:money monay:money mony:money moeny:money moch:much vaakkam:vanakkam vanakam:vanakkam vankam:vanakkam vnkm:vanakkam renu:rendu rndu:rendu thnn:thanni tanni:thanni thani:thanni recied:received receied:received recived:received recevied:received azhm:aazham azhmn:aazhamana aahzama:aazhama azhama:aazhama mtahi:maathi baci:baki bali:baki balnc:balance blnc:balance mch:much blil:bill bil:bill bils:bills billl:bill rata:rate rte:rate rae:rate cout:count cnt:count u:you ur:your r:are evl:evlo evlow:evlo iruk:iruku irku:iruku epd:epdi panm:panam mudiyim:mudiyum`.split(/\s+/).filter(Boolean).map((x) => x.split(':')));
/** Given names and surnames people type that this phone may not know: left as they are. */
const NAMES = new Set(`murugan muruga selvam selvi selvan selva ravi raja rajan raju rajesh ramesh suresh mahesh ganesh dinesh kumar kumaran senthil karthik karthi mani mani maniraja muthu muthusamy samy sami swamy palani palanisamy velu vel velan
    kannan kanna krishnan krishna gopal govindan perumal arumugam subramani siva sivan sivakumar shiva saravanan sakthi shakthi sathish satish vijay vijayan ajith anand ananth arun arul anbu babu balu bala balan chandran chandra deepa devi divya durai
    ezhil gokul hari harish ilango jaya jeeva john joseph kala kalai kamal kannadasan kavitha lakshmi latha logu loganathan madhan mohan mohamed mohammed moorthy murthy nagaraj natarajan naveen pandi pandian prabhu prabu prakash pradeep praveen
    priya radha raghu rahul ram rama raman rani rathinam robert sekar shekar selvaraj shankar sankar somu sundar surya tamil thangam thangavel tamilselvan usha vasu vadivel venkat venkatesh vimal vinoth yuvaraj abdul ali ibrahim kader khan rahim
    salim syed yusuf basha gowda reddy rao patel singh sharma verma nair menon pillai gounder chettiar naidu thevar kaliyappan karuppan chinnasamy periyasamy ramasamy rangasamy sowtham gowtham sudha punitha chitra thiru nanda nandha vani ammu nithya sangeetha pavithra bharathi oviya kathir dass prem dilip sampath udaya manoj kiran amutha anitha geetha gita indira jothi kanchana malar mala meena mythili nirmala padma parvathi pushpa renuka revathi rekha sarala saroja selvamani shanthi santhi sumathi sudhakar sujatha thenmozhi tamilarasan uma valli vasanthi vennila viji yamuna yogesh kathiravan barath bharath bhaskar gopi guru hema hemalatha iniyan jagan kirubakaran mariappan mathi nallasamy pechi rathna sathya sandhya soundar thamarai velmurugan veeramani veera guna ponnusamy sellappan ayyappan marimuthu`.split(/\s+/).map(sound));

/** Real English words that are about something else: "love" is not a wrong "leave". */
const REAL = new Set(`soon free amt enna panra padam love live life like look looks looked news duty alarm set sit sat time times next back make makes game match won win wins loss lose lost play player song music movie film joke story weather rain sun hot cold cool water-- food-- school college exam class study book-- books read write
    writer house home room door window table chair light fan phone-- mobile-- laptop computer internet network signal password login logout account-- email mail gmail whatsapp facebook instagram youtube google video photo picture camera color colour red blue green white black yellow orange pink brown
    big small little long short high low heavy fast slow early late good better bad worse nice great fine super happy sad angry tired hungry sick ill health doctor hospital medicine fever pain head hand hands leg eye heart blood body man men woman women boy girl child children baby kid kids family
    father mother brother sister son daughter wife husband uncle aunt friend friends people person-- god temple church marriage wedding birthday party festival holiday travel trip bus train car van lorry-- truck-- flight ticket hotel shop-- market road street city town country india world land house-- farm farmer
    crop tree plant flower animal dog cat cow goat bird fish fly flying run running walk walking talk talking speak speaking listen hear heard watch watching sleep sleeping wake eat eating drink drinking cook cooking wash clean dirty open close closed start started stop stopped begin end finish finished wait
    waiting come-- keep kept hold bring brought carry carrying carries send sent buy bought sell sold sale sales offer discount free cheap costly gold silver copper iron steel stone sand cement-- soil rock dollar share shares bank-- loan-- interest tax-- vote election police court law case news paper
    letter word words language english tamil hindi telugu kannada malayalam question answer answers right wrong true false sure maybe why-- because when-- while where-- again always never often ever once twice before after during until since against without within across along around behind beside
    between-- both either neither other others another same different new-- old-- young first-- last-- second minute hour hours week-- set setting settings change-- changed fix fixed problem issue error help-- helped please-- thank-- sorry welcome morning-- evening-- night afternoon today-- jumped dragging drag
    chase chasing reported report-- hiring hire hired fire fired join joined leave-- left-- visit visited meet meeting call-- called calling message messages reply ring alert remind reminder note notes write-- type typed size-- shape round square test tested testing try trying tried think thinking thought believe
    feel feeling hope wish want-- wanted ask asked asking say says said told tell-- tells know-- knows known learn learned teach taught use-- used using uses useful move moved moving turn turned put-- pull push cut cuts break broke broken build building built draw drawn dance dancing sing singing laugh smile cry
    fight war peace king queen lucky luck chance risk safe safety danger power energy electric electricity current-- machine engine motor pump-- air fuel-- gas smoke dust noise sound voice volume level reach reached cross crossed miss missed missing drop dropped fall fell grow grew grown rise rose raise raised
    weight weigh flat wide narrow deep-- thick thin hard soft strong weak full-- empty half quarter double single-- pair piece part parts side-- top-- bottom middle center corner edge line-- point place-- places-- area space gap hole holes ground bank own owner-- boss-- staff-- member members team--
    drag site-- sites duty shift office-- desk file-- files folder page pages app apps button screen version update updated install installed delete deleted save saved copy paste print share-- link code number-- numbers sum plus minus times percent-- rate-- plan plans planning idea ideas reason reasons fact truth
    matter care careful cricket football score mach whether weather climate forecast temperature petrol station map maps distance route traffic`.split(/\s+/).filter((x) => x && !x.endsWith('--')));

/** Right words that sit close to one Chittu knows: never touched. */
const KEEP = new Set(`site sites drill drilled nammalukku namalukku nikkuthu nikkudhu nikuthu kaalaila kalaila adhu idhu edhu athu ithu ethu ella ellam elam yellam into correct kadhai kaami kami went ketta ketten stuck sari seri vera naalu mark marks marked joli kamma ms mess
    materials material currently purchase into unto innum inum inga inge anga ange veedu veetu oor ooru pakkam paakkam kitta kita pona ponga vaanga vanga poga varuma vara varra thaan than dhaan nalla nanna konjam mattum matum total totally board boards mud muddy sold solo cost costs coast`.split(/\s+/));
const latin = (w) => /^[a-z]+$/.test(w);
/** The words of the app's own subjects (askApp.js) that are in no list of askWords.js. */
const APPS = 'cancelled plan validity referral refer coupon vehicle vehicles compressor meter service value approval approvals backup version recycle deleted restore link request requests rates casing rebore transport welding discount bought purchased month best shortest customers staff driver operator helper manager team number address logo profile ticket tickets support contact hours expenses booking bookings report reports calendar settings page open'.split(' ');
let WORDLIST = null; // word → 1 = it carries a meaning, 0 = a small word
function words() {
    if (WORDLIST) return WORDLIST;
    WORDLIST = new Map();
    for (const w of `${SMALL} ${TANGLISH}`.toLowerCase().split(/\s+/)) if (latin(w) && w.length > 1) WORDLIST.set(w, 0);
    for (const list of Object.values(WORDS)) for (const w of list.toLowerCase().split(/[,\s]+/)) { const x = w.replace('*', ''); if (latin(x) && x.length > 1 && !(SHORT[x] && x !== SHORT[x])) WORDLIST.set(x, 1); }
    for (const w of APPS) WORDLIST.set(w, 1);
    return WORDLIST;
}

let IDEAS = null;
/** Two words that mean the same thing to Chittu ("booking", "bokings"). */
function alike(a, b) {
    if (!IDEAS) { IDEAS = new Map(); for (const [idea, list] of Object.entries(WORDS)) for (const w of list.toLowerCase().split(/[,\s]+/)) { const x = w.replace('*', ''); if (latin(x) && x.length > 2) IDEAS.set(x, [...(IDEAS.get(x) || []), idea]); } }
    return sound(a) === sound(b) || (IDEAS.get(a) || []).some((i) => (IDEAS.get(b) || []).includes(i));
}

const VOWEL = /[aeiou]/;
const ALIKE = new Set('ck ks cs sz gj iy vw bp dt kq fv mn ey'.split(' ').flatMap((p) => [p, p[1] + p[0]]));
const NEXT = { q: 'wa', w: 'qes', e: 'wrd', r: 'etf', t: 'ryg', y: 'tuh', u: 'yij', i: 'uok', o: 'ipl', p: 'ol', a: 'sqz', s: 'adwzx', d: 'sfexc', f: 'dgrcv', g: 'fhtvb', h: 'gjybn', j: 'hkunm', k: 'jlim', l: 'kop', z: 'xas', x: 'zcsd', c: 'xvdf', v: 'cbfg', b: 'vngh', n: 'bmhj', m: 'nkj' };
const swap = (a, b) => (VOWEL.test(a) && VOWEL.test(b) ? 0.45 : ALIKE.has(a + b) ? 0.4 : NEXT[a]?.includes(b) ? 0.75 : 1.2);
const extra = (s, i) => (s[i] === s[i - 1] || s[i] === s[i + 1] ? 0.2 : VOWEL.test(s[i]) ? 0.45 : s[i] === 'h' ? 0.4 : 0.85);
/** How far two spellings are from each other. 0 = the same; over `most` it stops counting. */
export function apart(a, b, most = 3) {
    const w = b.length + 1; let up2 = null; let up = Float64Array.from({ length: w }, (_, j) => j); for (let j = 1; j < w; j++) up[j] = up[j - 1] + extra(b, j - 1);
    for (let i = 1; i <= a.length; i++) {
        const row = new Float64Array(w); row[0] = up[0] + extra(a, i - 1); let low = row[0];
        for (let j = 1; j < w; j++) {
            row[j] = Math.min(up[j - 1] + (a[i - 1] === b[j - 1] ? 0 : swap(a[i - 1], b[j - 1])), up[j] + extra(a, i - 1), row[j - 1] + extra(b, j - 1));
            if (up2 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], up2[j - 2] + 0.5);
            if (row[j] < low) low = row[j];
        }
        if (low > most) return most + 1;
        up2 = up; up = row;
    }
    return up[w - 1] + (a[0] === b[0] ? 0 : 0.5);
}
const allowed = (n) => (n < 3 ? 0 : n === 3 ? 0.5 : n === 4 ? 0.95 : n < 7 ? 1.25 : n < 9 ? 1.7 : 2.1);
const SEEN = new Map();
/** The nearest words Chittu knows: [{ w, cost }], at most three. */
export function nearest(raw) {
    const t = raw.toLowerCase().replace(/(sh[aeiou]n|ssion|sion|cion|tian|tiom|toin)$/, 'tion');
    if (SHORT[t]) return [{ w: SHORT[t], cost: 0.15 }];
    if (SEEN.has(t)) return SEEN.get(t);
    const most = allowed(t.length); const out = []; const said = new Set();
    if (most && latin(t)) for (const [w, meaning] of words()) {
        if (Math.abs(w.length - t.length) > 3 || (w.length < 3 && t.length > 3)) continue;
        const cost = apart(t, w, most) + (meaning ? 0 : 0.1);
        if (cost <= most) out.push({ w, cost, s: sound(w) });
    }
    out.sort((a, b) => a.cost - b.cost);
    const tail = t.match(/^([a-z]{4,}?)(u?kku|u?ku|kitta|oda|la)$/); // "agentuku": the word, and the ending Tamil hangs on it
    if (tail && !(out[0]?.cost < 0.5)) for (const x of nearest(tail[1])) if (!x.w.endsWith(tail[2])) out.push({ w: x.w + tail[2], cost: x.cost + 0.1, s: sound(x.w + tail[2]) });
    out.sort((a, b) => a.cost - b.cost);
    const best = out.filter((x) => (said.has(x.s) ? false : said.add(x.s))).slice(0, 3).map(({ w, cost }) => ({ w, cost }));
    if (SEEN.size > 400) SEEN.clear();
    SEEN.set(t, best);
    return best;
}

/** The words of a sentence that may be a slip, with what they may be: [{ raw, like }]. A name this phone knows is never one. */
function slips(text, list, know) {
    const all = words(); const heard = known();
    const names = new Set([...(know.people || []), ...(know.places || []), ...(know.kinds || []), ...(know.rigs || [])].flatMap((x) => String(x.name || '').split(/[^\p{L}\p{M}]+/u)).filter((x) => x.length > 2).map(sound));
    const hit = new Set(list.flatMap((u) => [...(u.people || []), ...(u.places || []), ...(u.also || [])]).flatMap((x) => String(x.name || '').split(/[^\p{L}\p{M}]+/u)).filter((x) => x.length > 2).map(sound));
    const rest = new Set(list.flatMap((u) => String(u.rest || '').toLowerCase().split(' ')).filter(Boolean)); const sure = list.every((u) => u.sure);
    const out = []; const done = new Set();
    for (const { raw } of tokens(text)) {
        const t = raw.toLowerCase(); const s = sound(t);
        if (done.has(t) || !latin(t) || (all.has(t) && !SHORT[t]) || REAL.has(t) || KEEP.has(t)) continue;
        if (!SHORT[t] && (heard.has(s) || names.has(s) || NAMES.has(s))) continue;
        if ([...hit].some((n) => n === s || (n.length > 3 && s.startsWith(n.slice(0, 4))))) continue; // it was read as that name
        if (s.length > 4 && [...names].some((n) => n.length > 4 && n[0] === s[0] && near(n, s))) continue; // a name with one letter wrong
        if (sure && !rest.has(t)) continue; // it was used, and the sentence is clear
        done.add(t);
        const like = nearest(t); if (like.length) out.push({ raw: t, like, rest: rest.has(t) });
    }
    return out.slice(0, 5);
}
let APP_SOUND = null;
const appSound = () => (APP_SOUND ||= new Map(APPS.map((w) => [sound(w), w])));
let HEARD = null;
const known = () => (HEARD ||= new Set([...words().keys()].map(sound)));

const MONTHS = /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/;
/** Days, weeks and months, and the words before them. A day read wrong gives a wrong number, so these are looked at first. */
const DAYS = `today yesterday tomorrow monday tuesday wednesday thursday friday saturday sunday january february march april june july august september october november december innaiku nethu naalaiku munthanethu kizhamai`.split(' ');
const SPANS = 'week weeks month months year days vaaram maasam varusham naal'.split(' ');
const TURN = 'last this next since pona intha adutha kadaisi'.split(' ');
const REALLY = { weak: 'week', weaks: 'weeks', wick: 'week', moth: 'month', moths: 'months', mouth: 'month', mouths: 'months', moon: '', lost: 'last', least: 'last', list: '', late: 'last', test: '', lase: 'last', pasted: 'past', yesterdays: '', next: '', text: 'next', nest: 'next', thus: 'this', werk: '', thes: 'this', yar: 'year', yaer: 'year', these: 'this', his: 'this', day: '', bay: '', war: '', near: 'year', ear: 'year', yaar: 'year', year: 'year', pana: 'pona', pone: 'pona', panna: '', indian: '', ink: 'innaiku' };
const TIGHT = { mnt: 'month', mnts: 'months', mth: 'month', mnh: 'month', mn: 'month', mtnh: 'month', mnht: 'month', monh: 'month', mothn: 'month', wk: 'week', wks: 'weeks', wek: 'week', yr: 'year', yrs: 'years', tdy: 'today', tdai: 'today', tody: 'today', nth: 'nethu', nthu: 'nethu', inki: 'innaiku', iniki: 'innaiku', ineki: 'innaiku', iniku: 'innaiku', innaki: 'innaiku', inaki: 'innaiku', ink: 'innaiku', nalaku: 'naalaiku', nlk: 'naalaiku', msm: 'maasam', pn: 'pona', pna: 'pona', lst: 'last', lt: 'last', ls: 'last', thz: 'this', ths: 'this', tis: 'this', tmrrw: 'tomorrow', ystrdy: 'yesterday', ystrday: 'yesterday' };
const SPAN_S = new Set([...SPANS, 'masam', 'varam', 'varudam', 'maadham', 'mnth', 'mnths', 'mth', 'maasathula', 'vaarathula'].map(sound));
/** The ways people write these are too many for a list. */
const LIKE = [[/^in+[aei]*[kc]+[aeiu]{0,3}$/, 'innaiku'], [/^(imiki|inanki|ibniki|innski|innkai|iannki|inikki|innaik|innakki)$/, 'innaiku'], [/^(y[fst]a?y|y[a-z]?day|yady|ydya|yd[as]y|ythay|yfay|ysay)$/, 'yesterday'], [/^n[aei]{1,2}t+h+u?$/, 'nethu'], [/^y+[aeis]*t?[dt]+[aeiy]+$/, 'yesterday'], [/^m[ou]nt?h?ane+th?u$/, 'munthanethu'], [/^to+d+[aeiy]{1,3}$/, 'today'], [/^t+o?m+[aeo]*r+[aeor]*w*$/, 'tomorrow'], [/^(tm[a-z]w|t[a-z]rw|tmr[a-z]|trmw|tmwr|mtrw|tmrww)$/, 'tomorrow']];
const best = (w, list, most) => { let b = null; for (const x of list) if (Math.abs(x.length - w.length) < 4) { const c = apart(w, x, most); if (c <= most && (!b || c < b.c)) b = { w: x, c }; } return b; };
/** "lest weak", "tday", "pone masm" → "last week", "today", "pona maasam". A word that is right stays, also a name. */
function clearDays(text, stay, change) {
    const l = text.toLowerCase().split(/([^a-z]+)/); const at = l.map((w, i) => i).filter((i) => /^[a-z]+$/.test(l[i]) && !(/\d$/.test(l[i - 1] || '') && l[i].length < 2)); const all = words();
    const isSpan = (w) => SPANS.includes(w) || (w.length > 3 && w !== 'yaar' && SPAN_S.has(sound(w)));
    const right = (w) => isSpan(w) || DAYS.includes(w) || TURN.includes(w);
    const span = (w) => (SPANS.includes(w) ? w : TIGHT[w] && SPANS.includes(TIGHT[w]) ? TIGHT[w] : '');
    const put = (i, w) => { if (w && w !== l[i]) { change.set(l[i], w); l[i] = w; } };
    at.forEach((i, k) => { // 1. "last" and "week" hold each other up
        const j = at[k + 1]; if (j === undefined) return; const a = l[i]; const b = l[j]; const num = /\d/.test(l[i + 1] || '');
        const turnA = TURN.includes(a) ? a : ''; const guessA = () => (TIGHT[a] && TURN.includes(TIGHT[a]) ? TIGHT[a] : REALLY[a] !== undefined ? (TURN.includes(REALLY[a]) ? REALLY[a] : '') : all.has(a) || stay(a) ? '' : best(a, TURN, a.length < 4 ? 0.95 : 1.1)?.w || '');
        const guessB = () => (span(b) || (REALLY[b] !== undefined ? REALLY[b] && SPANS.includes(REALLY[b]) ? REALLY[b] : '' : all.has(b) || stay(b) ? '' : best(b, SPANS, b.length < 4 ? 0.95 : b.length < 6 ? 1.3 : 1.7)?.w || ''));
        const spanB = isSpan(b) ? b : '';
        if ((/^ya+e?r$/.test(b) || apart(b, 'year', 1.3) <= 1.3) && a.length > 6 && apart(a, 'financial', 1.7) <= 1.7) { put(i, 'financial'); put(j, 'year'); return; }
        if (/^s[aeiy]*n?[cs]+[aeiy]*$/.test(a) && a !== 'since' && MONTHS.test(b)) { put(i, 'since'); return; }
        if (turnA && !spanB) put(j, guessB()); else if (spanB && !turnA && !right(a)) put(i, guessA()); else if (!turnA && !spanB) { const x = guessA(); const y = guessB(); if (x && y && !(all.has(a) && all.has(b))) { put(i, x); put(j, y); } }
        if (num && TIGHT[l[j]]) put(j, span(l[j]));
    });
    at.forEach((i) => { // 2. a day by itself
        const w = l[i]; if (w.length < 2 || right(w) || KEEP.has(w)) return;
        const like = LIKE.find(([re]) => re.test(w)); if (like && !stay(w, true) && !REAL.has(w) && !(all.has(w) && all.get(w))) { put(i, like[1]); return; }
        if (stay(w)) return;
        if (DAYS.includes(TIGHT[w])) { put(i, TIGHT[w]); return; }
        if (w.length < 4 || all.has(w) || REAL.has(w)) return;
        const b = best(w, DAYS, w.length < 5 ? 0.95 : w.length < 7 ? 1.2 : 1.6); if (b && !(nearest(w)[0]?.cost < b.c - 0.05 && !DAYS.includes(nearest(w)[0].w))) put(i, b.w);
    });
    at.forEach((i) => { if (!right(l[i]) && SPANS.includes(TIGHT[l[i]]) && !stay(l[i])) put(i, TIGHT[l[i]]); });
    return l.join('');
}
/** "dues abv 50000", "more then 90 days": the small words that hold a number. */
const clearLimit = (t) => t.replace(/\b(how|so) (mny|mony|may|mani)\b/g, '$1 many').replace(/\b(coat|cast|cos|cot|csot)(?= (?:per|for|of|a) )/g, 'cost').replace(/\b(stuck|stok|stck|stak|stick)(?= (?:status|list|report|iruk\w*|evlo|ethana|sollu|how|enna))/g, 'stock').replace(/\bb[aeiou]l+[aeiou]*t (?=d(?:ie|ee|i|e)?[sz][ae]*l\b)/g, 'bullet ').replace(/\b(expir\w*|exprng|expring|varudhu|mudiyum) (sun|son|sn|soo|sooon|soom)\b/g, '$1 soon').replace(/\bdiesel (enna|enne|en) v[ei]l+a?[ei]+\b/g, 'diesel enna vilai').replace(/\bl[ieas]+s+(?= (?:on|than|this|last|today|yesterday|in)\b)/g, (w) => (w === 'last' ? w : 'less'))
    .replace(/\b(before|after|since|compare\w*|vs|against)( the)? we[ae]?[ka]k?\b/g, '$1$2 week').replace(/\bweak (before|after|ago)\b/g, 'week $1')
    .replace(/\b([a-z]{3,8})\s+(t[a-z]{1,4})\b(?=\s*(?:rs|₹)?\s*\d)/g, (all, a, b) => { if (apart(b, 'than', 1.3) > 1.3 && b !== 'then') return all; const m = best(a, ['more', 'less', 'deeper', 'longer', 'above', 'greater', 'lower'], a.length < 5 ? 1 : 1.5); return m ? `${m.w} than` : all; })
    .replace(/\b(b[a-z]{3,6}|a[a-z]{3,5})\b(?=\s*(?:rs|₹)?\s*\d{2})/g, (w) => best(w, ['below', 'above'], 1.1)?.w || w)
    .replace(/(\d\s*(?:adi|feet|ft|naal|days|rs)?\s*(?:u?ku)\s+)m[aeiu]+l+[aeiu]*\b/g, '$1mela').replace(/\bm[ouw]+t+h+[ae]m\b/g, 'motham').replace(/\bp[ou]r?t+[aeou]?r?[aeou]*k+[ou]m\b/g, 'potrukom')
    .replace(/\by(?:ea|a|aa|e|aaa)?r(?= (?:da |a[dt]h?[ij]+[gk]|namm?a|namm?[ao]?ku|panam|vand?t?h|than|tha?ranum|leav|leev|[a-z]*(?:nga|num)\b))/g, 'yaar').replace(/(\benaku )y(?:ea|a|e)?r\b/g, '$1yaar').replace(/\bt[aei]l+ (now|today|date)\b/g, 'till $1').replace(/\bcu?o?s?t\b(?= (of|for|per) )/g, 'cost').replace(/\bcust\b(?= (for )?\d)/g, 'cost').replace(/\bdes\b(?!\s*\d)/g, 'dues').replace(/\b(abv|abov|abve|abouv|obove|aboue)\b(?=\s*(rs|₹)?\s*\d)/g, 'above').replace(/\b(blw|belw|bellow|beloww|belo)\b(?=\s*(rs|₹)?\s*\d)/g, 'below').replace(/\b(m[aeiou]*[rt]{1,2}[aeiou]?|les+|lss)\s+th?[aeiou]?nn?\b(?=\s*(rs|₹)?\s*\d)/g, (_, w) => `${w[0] === 'm' ? 'more' : 'less'} than`)
    .replace(/(\d\s*(?:(?:adi|feet|ft|naal|days|rs|lakhs?|k)\s*)?(?:u?ku\s+)?)(mel|mella|mle|meela|ml|mla|mael|melaa)\b/g, '$1mela').replace(/(\d\s*(?:(?:adi|feet|ft|naal|days|rs|lakhs?|k)\s*)?(?:u?ku\s+)?)(keel|kela|kila|keelaa|kl|kle|keezh|kil)\b/g, '$1keela').replace(/(\d\s*)(nalukku|nalluku|naluku|naluk|nalku|naalku)\b/g, '$1naalukku');

/** Only the days put right ("tday", "pona masm"): for the staff page, which has its own words. */
export function readDays(text) {
    const t = String(text || ''); if (!/^[\x20-\x7e]+$/.test(t) || !['en', 'tl'].includes(langOf(t))) return t;
    const change = new Map(); const out = clearDays(t.toLowerCase(), (w) => NAMES.has(w), change);
    return change.size ? out : t;
}
/** A word without its vowels: "brs" is bores, "dsl" is diesel. Only when one word stands out. */
let BONES = null;
const bones = (w) => w[0] + w.slice(1).replace(/[aeiou]/g, '').replace(/(.)\1+/g, '$1');
function fromBones(w) {
    if (!BONES) { BONES = new Map(); for (const [x, meaning] of words()) if (x.length > 3 && !/\*/.test(x)) { const b = bones(x); if (b.length > 1) BONES.set(b, [...(BONES.get(b) || []), { x, meaning }]); } }
    const l = (BONES.get(bones(w)) || []).filter((o) => o.x.length - w.length < 5); const s = new Set(l.map((o) => sound(o.x)));
    return l.length && (s.size === 1 || l.filter((o) => o.meaning).length === 1) ? (l.find((o) => o.meaning) || l[0]).x : '';
}
/** What is plainly a slip is put right before anything is read: days, limits, the names this phone knows, "brs", "baank". */
function tidy(text, know) {
    const change = new Map(); const all = words();
    const list = [...(know.people || []), ...(know.places || []), ...(know.kinds || []), ...(know.rigs || [])].flatMap((x) => String(x.name || '').toLowerCase().split(/[^a-z]+/)).filter((x) => x.length > 2);
    const mine = new Set(list); const mineSound = new Set(list.map(sound)); const stay = (w, exact) => mine.has(w) || NAMES.has(w) || (!exact && (NAMES.has(sound(w)) || (w.length > 4 && mineSound.has(sound(w)))));
    let t = clearDays(clearLimit(text.toLowerCase()), stay, change);
    const long = [...new Set(list.filter((x) => x.length > 5))];
    t = t.replace(/[a-z]+/g, (w) => {
        if (w.length < 2 || all.has(w) || KEEP.has(w) || REAL.has(w) || stay(w) || [...change.values()].includes(w)) return w;
        if (SHORT[w]) { if (w.length < 3) return w; change.set(w, SHORT[w]); return SHORT[w]; }
        if (w.length > 5 && long.length < 3000) { const b = best(w, long.filter((x) => x[0] === w[0]), 0.95); if (b && !(nearest(w)[0]?.cost < b.c + 0.3)) { change.set(w, b.w); return b.w; } }
        const [n1, n2] = nearest(w); if (n1 && w.length > 3 && n1.cost <= (w.length > 7 ? 1 : w.length > 5 ? 0.8 : 0.5) && (!n2 || n2.cost - n1.cost >= 0.35 || alike(n1.w, n2.w))) { change.set(w, n1.w); return n1.w; }
        if (!/[aeiou]/.test(w)) { const b = fromBones(w); if (b) { change.set(w, b); return b; } }
        return w;
    });
    return { text: t, change };
}

const swapIn = (text, change) => text.toLowerCase().replace(/[a-z]+/g, (w) => change.get(w) || w);
/** understandAll(), with a second look at words that are spelled wrong. What it changed: fixed = [{ from, to }]. */
export function understandAny(given, know = {}) {
    const lang = langOf(given, know.used); const plain = /^[\x20-\x7e₹]+$/.test(String(given || '')); if (!['en', 'tl'].includes(lang) && (!plain || lang === know.used)) return readAny(given, know);
    const { text, change } = tidy(String(given || ''), know);
    if (!['en', 'tl'].includes(lang) && !['en', 'tl'].includes(langOf(text, know.used))) return readAny(given, know); // it is another language, not a slip
    if (!change.size) return readAny(text === String(given || '').toLowerCase() ? given : text, know);
    const all = words(); const own = readAny(text, know); const fixed = [...change].filter(([a, b]) => a !== b && (all.get(b) || !all.has(b))).map(([from, to]) => ({ from, to }));
    return own.map((u) => ({ ...u, fixed: [...fixed, ...(u.fixed || [])] }));
}
function readAny(text, know = {}) {
    // know.subject = a subject of the app itself (askApp.js): exact words, so it goes first.
    const about = (t) => know.subject?.(t) || ''; const as = (id, t) => ({ ...understand(t, know), id, topic: '', sure: true, again: false, rest: '', maybe: [id] });
    const own = about(text); if (own) return [as(own, text)];
    // "backupp", "vehical nomber": a word of the app that only sounds right.
    const heard = String(text || '').toLowerCase().replace(/[a-z]{4,}/g, (w) => (words().has(w) || REAL.has(w) ? w : appSound().get(sound(w)) || w));
    const near1 = heard !== String(text || '').toLowerCase() ? about(heard) : ''; if (near1) return [as(near1, heard)];
    const first = understandAll(text, know);
    if (first.some((u) => u.taught || u.lang === 'other') || !['en', 'tl'].includes(langOf(text, know.used))) return first;
    if (first.every((u) => u.sure && !u.rest)) return first;
    const list = slips(String(text || ''), first, know);
    if (!list.length) return first;
    // Every way to read it, the nearest first. A word left as it was counts as much as a far one.
    let ways = [{ change: new Map(), cost: 0 }];
    for (const x of list) ways = ways.flatMap((w) => [...x.like.map((l) => ({ change: new Map(w.change).set(x.raw, l.w), cost: w.cost + l.cost })), { change: w.change, cost: w.cost + 0.9 }]).sort((a, b) => a.cost - b.cost).slice(0, 14);
    const open = (us) => us.reduce((n, u) => n + String(u.rest || '').split(' ').filter(Boolean).length, 0);
    const now = first.every((u) => u.sure) ? 0.9 * list.length + 0.02 : Infinity;
    const got = [];
    for (const w of ways) {
        if (!w.change.size) continue;
        const said = swapIn(text, w.change); const mine = about(said); const us = mine ? [as(mine, said)] : understandAll(said, know); if (!us.every((u) => u.sure && u.id)) continue;
        got.push({ us, ...w, all: w.cost + Math.max(0, open(us) - (list.length - w.change.size)) * 0.6, id: us.map((u) => u.id).join() });
    }
    got.sort((a, b) => a.all - b.all);
    const best = got[0]; if (!best || best.all >= now) return first;
    const other = got.find((x) => x.id !== best.id);
    if (other && other.all - best.all < 0.12 && now === Infinity) return [{ ...first[0], sure: false, maybe: [...new Set([...best.us, ...other.us].map((u) => u.id))].slice(0, 3) }];
    const all = words(); if ([...best.change].filter(([, to]) => all.get(to)).length > 3) return first; // more is guessed than read
    const fixed = [...best.change].filter(([, to]) => all.get(to)).map(([from, to]) => ({ from, to }));
    return best.us.map((u) => ({ ...u, fixed }));
}
