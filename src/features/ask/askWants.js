// Chittu does it (owner, 31 Dec 2026: "whatever I ask Chittu it must do and give; settings of the app or other changes"). Pure,
// tests/askWants.test.js. From a sentence to what is to be done: "800 lunch for Rig 1", "make 6.5 inch rate 95", "remind me at 7".
//   wantOf(q, know) → { do: 'expense', … } or null = it is a question, askMath.js answers it as before
// A question is never taken for an order: a question word, a limit ("above 5000") or a time longer than a day ends it here, and the
// ten thousand questions of the exam all give null (scripts/ask-exam.mjs asks this file too). askDo.js does what is found here.
import { appLookIn } from './askLook.js';
import { hear, plainText, sound, tokens, understand, within } from './askMath.js';
import { exactName, findNames } from '../cash/expenseNames.js';
import { guess, norm } from '../cash/expenseArt.js';

// ------------------------------------------------------------------ words. en = written like this; ours = by the sound, so one spelling does for every script
const bag = (en, ours = '') => ({ en: new Set(en.split(/\s+/).filter(Boolean)), ours: new Set(ours.split(/\s+/).filter(Boolean).map(sound)) });
const W = {
    add: bag('add write enter note record log save entry', 'podu pottudu potudu poduga podunga podungal podidu ezhudhu ezhuthu eludhu ezhudhunga serthudu serthuko sethuko sethudu serunga kurichuko kurichiko likho likh likhdo likhna jodo jod jodna daalo dalo daal dalna chadhao haku haaku haki bari bareyiri baredu serisu serisi rayi raayi rayandi raayandi vey veyyi veyyandi cherchu cherchandi cherchi ezhuthu ezhuthoo ezhuthuka idu ittu cherkku cherku cherkkoo போடுங்க எழுதுங்க சேர்த்துடு லிखो ಹಾಕಿ ಬರೆಯಿರಿ ಸೇರಿಸಿ రాయండి వేయండి చేర్చండి വെക്കൂ ചേർക്കൂ'),
    change: bag('make set change keep put fix update edit turn switch become to', 'maathu maathidu maathunga maathanum mathidu mathu maatru vai vei veiyunga vaiyunga vechidu aakku aakidu akku pannu pannidu pannunga panidu badlo badal badaldo karo kardo karna rakho rakh badalisu badalisi badlisu madu maadu maadi idi marchu maarchu marchandi cheyyi cheyyandi chey pettu pettandi maattu maattoo maattuka aakkoo aakkuka cheyyu cheyyuka vekku மாத்துங்க பண்ணுங்க'),
    up: bag('increase raise hike more higher up', 'kootu koottu kootunga yethu yethunga ethu badhao badha hechisu hechu jasti penchu penchandi koottoo koottuka கூட்டு ஏத்து'),
    down: bag('reduce lower decrease cut less down', 'kurai kuraichidu kuraikka korai ghatao kam kammi kadime takkisi takkuva tagginchu tagginchandi kurakkoo kurakku kurakkuka குறை'),
    ask: bag('how howmuch what whats which who whom whose why when where show list tell did does was were compare total average avg any left remaining left low needed need stock pending due dues balance summary report many much enough history details detail steps view see check find last latest biggest highest lowest best least most until since till every each per between against vs versus month week year months weeks years days pona', 'evlo evalo evvalavu evalavu yevlo ethana ethanai enna yenna yaar yaaru yaruku yaarukku yen yean eppo yeppo epdi eppadi yepdi enga engey entha endha edhu ethu evan ethula kaatu kaattu kaami sollu sollunga iruka irukka irukku iruku baaki paakki motham kadaisi maasam vaaram varusham kitna kitne kitni kya kaun kisne kisko kab kyu kyun kyon kaise kahan kaunsa kaunsi dikhao batao baki kul mahine hafte eshtu yaaru yaarige yavaga yaavaga yake yaake hege elli enu yenu yaava yava torisu heli helu baki ottu tingalu entha enta evaru evariki eppudu enduku ela ekkada emi emiti yemi ede chupinchu chupandi cheppu cheppandi mottham motham nela ethra etra aaru aarokke eppol eppo enthu enthaa enthukond engane evide ethu eth kaanikku kanikkoo parayu parayoo baaki aake maasam எத்தனை என்ன யார் ஏன் எப்போ எங்க காட்டு சொல்லு கொடுக்கணும் தரணும் வரணும் कितना कितने कितनी क्या कौन किसने कब क्यों कैसे कहां दिखाओ बताओ बाकी ಎಷ್ಟು ಯಾರು ಏನು ಯಾವ ಯಾವಾಗ ಯಾಕೆ ಹೇಗೆ ಎಲ್ಲಿ ತೋರಿಸು ಹೇಳು ಬಾಕಿ ఎంత ఎన్ని ఎవరు ఏమి ఎప్పుడు ఎందుకు ఎలా ఎక్కడ చూపించు చెప్పు എത്ര ആര് എന്ത് എപ്പോൾ എവിടെ എങ്ങനെ ഏത് കാണിക്കൂ പറയൂ ബാക്കി'),
    off: bag('stop off disable cancel dont no', 'niruthu niruthidu venam vendam bandh band karo mat nillisu beda aapu aapandi vaddu nirthu nirthoo venda நிறுத்து வேணாம் வேண்டாம்'),
    remind: bag('remind reminder reminders', 'nyabagapaduthu nyabagam gnabagam nyabaga yaad nenapisu nenapu gurthu gurtu ormippikku orma ormippikkoo ரிமைண்ட் ரிமைண்டர் ஞாபகம் ஞாபகப்படுத்து रिमाइंड रिमाइंडर याद ರಿಮೈಂಡ್ ನೆನಪು ನೆನಪಿಸು రిమైండ్ గుర్తు റിമൈൻഡ് ഓർമ്മ ഓർമ്മിപ്പിക്കൂ'),
    alert: bag('alert notify warn inform', 'alert அலர்ட் अलर्ट ಅಲರ್ಟ್ అలర్ట్ അലർട്ട്'),
    over: bag('above over more exceeding exceeds crosses', 'mela mele thaandina thaandi upar zyada jyada jaasti jasti paina ekkuva mukalil koodiyal kooduthal மேல தாண்டினா ऊपर ज़्यादा ज्यादा ಮೇಲೆ ಜಾಸ್ತಿ పైన ఎక్కువ മുകളിൽ കൂടിയാൽ'),
    gave: bag('gave given paid give pay', 'kuduthen kuduthaen koduthen kuduthom koduthom kuduthutten kudu diya diye de diyaa kotte kotti kottidini koditti ichanu ichaanu icha ichaa koduthu koduththu கொடுத்தேன் குடுத்தேன் கொடுத்தோம் குடுத்தோம் दिया दिये दिए ಕೊಟ್ಟೆ ಕೊಟ್ಟಿದ್ದೀನಿ ఇచ్చాను ఇచ్చా കൊടുത്തു'),
    got: bag('paid gave got received', 'kuduthar kuduthaaru koduthar kudutharu kuduthan kuduthaan vandhuchu vanthuchu vandhadhu mila mile diya kottaru kottru banthu bantu ichadu ichaaru vachindi vachayi thannu kitti கொடுத்தார் குடுத்தார் வந்துச்சு दिया मिला मिले ಕೊಟ್ಟರು ಬಂತು ఇచ్చాడు ఇచ్చారు వచ్చింది തന്നു കിട്ടി'),
    bought: bag('bought purchased buy got came purchase', 'vaanginen vaangunen vaanginom vaangi vandhuchu vanthuchu vangunom vaanguna khareeda kharida liya liye aaya aaye tagonde tagondvi kondkonde banthu konnanu konnam konna vachayi vaangi vaangichu vannu வாங்கினேன் வாங்கினோம் வந்துச்சு खरीदा खरीदे लिया लिए आए ತಗೊಂಡೆ ತಗೊಂಡ್ವಿ ಬಂತು కొన్నాను కొన్నాం వచ్చాయి വാങ്ങി വന്നു'),
    present: bag('present came working', 'vandhan vandhaan vandhar vandhaaru vandhanga vanthan vanthaan vanthar vanthaaru vanthanga aaya aaye aagaya bandru bandiddare bandidare vachadu vachadu vacharu vachaadu vannu வந்தான் வந்தார் வந்தாங்க ப்ரெசென்ட் आया आए आ हाजिर ಬಂದರು ಬಂದಿದ್ದಾರೆ వచ్చాడు వచ్చారు വന്നു'),
    absent: bag('absent leave off', 'varala varalai varla leavu leev chutti chhutti nahi raja rajaa barlilla bandilla raaledu raledu vannilla avadhi லீவு லீவ் வரல ஆப்சென்ட் छुट्टी ರಜೆ ರಜಾ ಬಂದಿಲ್ಲ రాలేదు సెలవు selavu വന്നില്ല അവധി ലീവ്'),
    half: bag('half', 'ara aranaal paathi aadha adha ardha ara sagam pakuthi அரை அரைநாள் आधा ಅರ್ಧ సగం അര'),
    holiday: bag('holiday', 'vidumurai விடுமுறை'),
    all: bag('all everyone everybody', 'ellarum ellaarum ellarukkum ellaaru ellorum sab sabhi sabko ellaru ellarigu andaru andariki ellavarum ellavarkkum எல்லாரும் எல்லாருக்கும் सब सभी सबको ಎಲ್ಲರೂ ಎಲ್ಲರಿಗೂ అందరూ అందరికీ എല്ലാവരും'),
    mark: bag('mark'),
    each: bag('per each for a one pipe rate cost price', 'oru vilai onnu ek ondu okka oru'),
    pm: bag('pm evening night noon afternoon tonight', 'saayangalam sayangalam saayandhram maalai raathiri rathiri iravu madhiyanam mathiyanam shaam sham raat dopahar sanje saayankala raathri ratri madhyahna saayantram saayantranam rathri madhyahnam vaikunneram vaikittu raathri uchakku சாயங்காலம் மாலை ராத்திரி மதியம் शाम रात दोपहर ಸಂಜೆ ರಾತ್ರಿ ಮಧ್ಯಾಹ್ನ సాయంత్రం రాత్రి మధ్యాహ్నం വൈകുന്നേരം വൈകിട്ട് രാത്രി ഉച്ചക്ക്'),
    am: bag('am morning', 'kaalaila kalaila kaalaiyila kaalai kaalaiyil subah savere belagge beligge bellige udayam podduna pothunna ravile raavile காலைல காலையில் காலை सुबह सवेरे ಬೆಳಗ್ಗೆ ಬೆಳಿಗ್ಗೆ ఉదయం పొద్దున రావిలെ രാവിലെ'),
    clock: bag('oclock hour hrs time', 'mani manikku manikki manila baje bajey gante gantege gantala gantalaku gantaku manikk மணி மணிக்கு बजे ಗಂಟೆ ಗಂಟೆಗೆ గంటలకు గంటకు മണി മണിക്ക്'),
    rate: bag('rate rates price charge', 'vilai reittu ரேட் ரேட்டு விலை रेट दाम ದರ ರೇಟ್ రేటు ధర റേറ്റ് നിരക്ക്'),
    look: bag('design look colour color style theme', 'niram kalar rang banna rangu niram கலர் நிறம் டிசைன் रंग कलर डिज़ाइन ಬಣ್ಣ ಕಲರ್ రంగు కలర్ കളർ നിറം'),
    bill: bag('bill bills invoice invoices', 'பில் பில்லு बिल ಬಿಲ್ బిల్లు బిల్ ബില്ല് ബിൽ'),
    pipe: bag('pipe pipes casing', 'பைப் பைப்பு पाइप ಪೈಪ್ పైపు పైపులు పైప్ പൈപ്പ്'),
    bata: bag('transport bata', 'patta பேட்டா டிரான்ஸ்போர்ட் ट्रांसपोर्ट ಸಾಗಣೆ రవాణా ട്രാൻസ്പോർട്ട്'),
    flush: bag('flushing flush', 'ஃப்ளஷிங் फ्लशिंग'),
    grace: bag('grace', 'கிரேஸ்'),
    diesel: bag('diesel fuel', 'deesal டீசல் डीजल डीज़ल ಡೀಸೆಲ್ ಡೀಸಲ್ డీజిల్ ഡീസൽ'),
    advance: bag('advance', 'அட்வான்ஸ் एडवांस ಅಡ್ವಾನ್ಸ್ అడ్వాన్స్ അഡ്വാൻസ്'),
    wage: bag('salary wage wages', 'sambalam sambala kooli tankhwah tankha vetan pagaar sambala jeetam jeetham shambalam சம்பளம் கூலி तनख्वाह वेतन सैलरी ಸಂಬಳ జీతం ശമ്പളം'),
    cash: bag('cash', 'kaasu rokkam கேஷ் காசு कैश नकद ಕ್ಯಾಶ್ నగదు క్యాష్ കാഷ്'),
    staff: bag('staff worker operator helper driver labour cook supervisor manager employee'),
    book: bag('book booking')
};
const LITRE = /^(l|lt|ltr|ltrs|litre|litres|liter|liters|லிட்டர்|लीटर|ಲೀಟರ್|లీటర్లు|లీటర్|ലിറ്റർ)$/i;
const FEET = /^(ft|feet|foot|adi|adiku|adikku|அடி|அடிக்கு|फुट|फीट|ಅಡಿ|అడుగులు|అడుగు|അടി|gaz)$/i;
const INCH = /^(inch|inches|"|''|”|இன்ச்|इंच|ಇಂಚು|ಇಂಚ್|అంగుళాల|అంగుళాలు|ఇంచ్|ഇഞ്ച്)$/i;
const TIMES = /^(am|pm|a\.m|p\.m|oclock|o'clock|mani|manikku|manikki|baje|gante|gantege|gantala|gantalaku|gantaku|manikk|மணி|மணிக்கு|बजे|ಗಂಟೆ|ಗಂಟೆಗೆ|గంటలకు|గంటకు|മണി|മണിക്ക്)$/i;
const MONEY = /^(rs|rupees|rupee|rooba|roobai|rubai|ரூபாய்|ரூபா|रुपये|रुपए|रुपया|ರೂಪಾಯಿ|రూపాయలు|രൂപ|inr)$/i;
const DAYS = /^(st|nd|rd|th|days?|naal|நாள்|दिन|jan\S*|feb\S*|mar|march|apr\S*|may|june?|july?|aug\S*|sep\S*|oct\S*|nov\S*|dec\S*)$/i;
// 15 दिसंबर is a day, not 15 rupees (1 Jan 2027)
const MONTH = /^(जनव|फ़?रव|मार्च|अप्रै|मई$|जून|जुला|अगस्त|सित|अक्ट|अक्तू|नवं|नवम्|दिसं|दिसम्|ஜனவ|பிப்|மார்ச்|ஏப்|மே$|ஜூன்|ஜூலை|ஆகஸ்|செப்|அக்ட|நவம்|டிசம்|జనవ|ఫిబ్ర|మార్చి|ఏప్రి|మే$|జూన్|జులై|జూలై|ఆగస్|సెప్ట|అక్టో|నవం|డిసెం|ಜನವ|ಫೆಬ್ರ|ಮಾರ್ಚ|ಏಪ್ರಿ|ಮೇ$|ಜೂನ್|ಜುಲೈ|ಆಗಸ್|ಸೆಪ್ಟೆ|ಅಕ್ಟೋ|ನವೆಂ|ಡಿಸೆಂ|ജനുവ|ഫെബ്ര|മാർച്|ഏപ്രി|മേയ്|മെയ്|ജൂൺ|ജൂലൈ|ഓഗസ്|സെപ്റ്റ|ഒക്ടോ|നവം|ഡിസം)/;
const PIPES = /^(pipes?|casings?|பைப்|பைப்பு|पाइप|ಪೈಪ್|పైపులు|పైపు|പൈപ്പ്|nos)$/i;

const POLITE = /^\s*(hey|hi|hello|ok|okay|chittu|சிட்டு|please|pls|sir|anna|can you|could you|will you|would you|i want to|i want you to|i need to|kindly)[\s,]+/i;
const strip = (q) => { let t = String(q || '').trim(); for (let i = 0; i < 4 && POLITE.test(t); i++) t = t.replace(POLITE, ''); return t.replace(/\s*(please|pls|chittu|சிட்டு)\s*[.!]*$/i, '').trim(); };

/** Every number of a sentence with what it counts: { n, k: 'money' | 'feet' | 'inch' | 'litre' | 'pipe' | 'time' | 'day' | 'rig' | 'phone' | '', i } */
export function numbersIn(text) {
    const t = plainText(text).replace(/(\d)\s*(["”″]|'')/g, '$1 inch ').replace(/₹\s*(?=\d)/g, ' ₹ ').replace(/(\d)([^\d\s.,:/-])/gu, '$1 $2').replace(/(\p{L})(\d)/gu, '$1 $2');
    const w = t.split(/[\s,;()]+/).filter(Boolean); const out = [];
    w.forEach((x, i) => {
        const m = /^[+]?(\d+(?:\.\d+)?)(?::(\d{2}))?[.!?]*$/.exec(x); if (!m) return;
        const next = (w[i + 1] || '').replace(/[.!?]+$/, ''); const prev = w[i - 1] || ''; const n = Number(m[1]);
        const k = m[2] || TIMES.test(next) ? 'time' : m[1].length >= 10 ? 'phone' : FEET.test(next) ? 'feet' : INCH.test(next) ? 'inch' : LITRE.test(next) ? 'litre' : prev === '₹' || MONEY.test(next) || /^rs\.?$/i.test(prev) ? 'money'
            : /^(rig|ரிக்|रिग|ರಿಗ್|రిగ్|റിഗ്|lorry|no|number)$/i.test(prev) && n < 100 ? 'rig' : PIPES.test(next) ? 'pipe' : DAYS.test(next) || MONTH.test(next) || (MONTH.test(prev) && n < 32) || /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(prev) ? 'day' : '';
        out.push({ n, k, i, min: m[2] ? Number(m[2]) : 0, prev, next });
    });
    return out;
}

/** The words of a sentence, asked by their meaning: has('add'). */
function reader(q) {
    const toks = tokens(q).map((t) => ({ raw: t.raw.toLowerCase(), s: hear(t.raw) }));
    const is = (t, k) => W[k].en.has(t.raw) || (t.s.length > 1 && (W[k].ours.has(t.s) || W[k].ours.has(sound(t.raw)))); // one letter ("ah") means nothing
    return { toks, is, has: (...ks) => toks.some((t) => ks.some((k) => is(t, k))), known: (t) => Object.keys(W).some((k) => is(t, k)) };
}

const COLOURS = { green: 'green pachai hara hasiru aakupacha akupacha pacha பச்சை हरा ಹಸಿರು ఆకుపచ్చ പച്ച', blue: 'blue neelam neela nila நீலம் ப்ளூ नीला ನೀಲಿ నీలం നീല', red: 'red sivappu sigappu laal lal kempu erupu chuvappu சிவப்பு ரெட் लाल ಕೆಂಪು ఎరుపు ചുവപ്പ്', orange: 'orange ஆரஞ்சு नारंगी ಕಿತ್ತಳೆ నారింజ ഓറഞ്ച്', purple: 'purple violet oodha jaamni baingani nerale ooda ஊதா बैंगनी जामुनी ನೇರಳೆ ఊదా വയലറ്റ്', teal: 'teal', navy: 'navy', black: 'black karuppu kala kaala kappu nalupu karupp கருப்பு काला ಕಪ್ಪು నలుపు കറുപ്പ്' };
const colourIn = (r) => Object.entries(COLOURS).find(([, l]) => { const s = new Set(l.split(' ').map(sound)); return r.toks.some((t) => s.has(t.s) || s.has(sound(t.raw))); })?.[0] || '';
const DESIGN = [['clean', /\bclean\b/i], ['band', /\bcolou?r head\b|\bband\b/i], ['book', /\bbill ?book\b/i], ['soft', /\bsoft\b/i], ['grid', /\bfull lines?\b|\bgrid\b/i], ['letter', /\bletter ?head\b/i], ['modern', /\bmodern\b/i], ['ink', /\bless ink\b/i]];

/** What an expense is for, in the words of any of the six languages: the key of expenseArt.js. */
const OTHER = Object.entries({
    food: 'saapadu sappadu saapaadu sapadu lunch dinner breakfast meals tiffin tiffen khana bhojan nashta oota uta tindi bhojanam annam oonu oon choru bhakshanam சாப்பாடு டிபன் டிஃபன் खाना भोजन नाश्ता ऊटा ಊಟ ತಿಂಡಿ భోజనం టిఫిన్ అన్నం ഊണ് ഭക്ഷണം ചോറ്', tea: 'tea teekku chai chaha chaya kaapi coffee டீ காபி टी चाय कॉफी ಟೀ ಚಹಾ ಕಾಫಿ టీ చాయ్ కాఫీ ചായ കാപ്പി', water: 'thanni thanneer paani pani neeru neellu vellam தண்ணி தண்ணீர் पानी ನೀರು నీళ్లు വെള്ളം',
    puncture: 'puncture panchar பஞ்சர் पंचर ಪಂಕ್ಚರ್ పంక్చర్ പഞ്ചർ', tyre: 'tyre டயர் टायर ಟೈರ್ టైర్ ടയർ', petrol: 'petrol பெட்ரோல் पेट्रोल ಪೆಟ್ರೋಲ್ పెట్రోల్ പെട്രോൾ', spares: 'spares spare ஸ்பேர் स्पेयर ಸ್ಪೇರ್ స్పేర్ സ്പെയർ', service: 'service repair சர்வீஸ் ரிப்பேர் सर्विस रिपेयर मरम्मत ಸರ್ವಿಸ್ ರಿಪೇರಿ సర్వీస్ రిపేర్ സർവീസ് റിപ്പയർ', welding: 'welding வெல்டிங் वेल्डिंग ವೆಲ್ಡಿಂಗ್ వెల్డింగ్ വെൽഡിംഗ്', toll: 'toll டோல் टोल ಟೋಲ್ టోల్ ടോൾ', transport: 'lorry லாரி लॉरी'
}).map(([k, l]) => [k, new Set(l.split(' ').map(sound))]);
const FILL = new Set('do dijiye innaiku nethu aaj kal indu ninne innale nenne ivattu ah aa panam kaasu rooba rubai money amount da pa sir aachu ayiduchu hua hui aagide ayyindi aayi இன்னைக்கு நேத்து ஆச்சு आज कल हुआ ಇವತ್ತು ನಿನ್ನೆ ఈరోజు నిన్న ഇന്ന് ഇന്നലെ'.split(' ').map(sound));
const SKIP = /^(for|to|the|a|an|of|on|in|at|by|with|and|my|our|is|was|it|rs|rupees|cash|upi|gpay|phonepe|paytm|today|yesterday|rig|spent|expense|expenses|bought|paid|gave|ku|kku|la|le|ka|ke|ki|ko|se|ge|ki|kosam|inch|வுக்கு|க்கு|ரூபாய்|खर्च|selavu|selavuku|kharcha|kharch|kharchu|chelavu|செலவு)$/i;
/** { key, label } of the expense a sentence names, else null. names = the list of this person (readNames). */
export function expenseIn(r, words, names = []) {
    const text = words.join(' ');
    const own = exactName(names, text) || (names.filter((n) => !n.off && norm(n.label).length > 2 && ` ${norm(text)} `.includes(` ${norm(n.label)} `)).sort((a, b) => b.label.length - a.label.length)[0]);
    if (own) return own;
    const g = guess(text)?.key; const k = g && g !== 'other' ? g : OTHER.find(([, l]) => r.toks.some((t) => l.has(t.s) || l.has(sound(t.raw))))?.[0];
    if (k) return names.find((n) => n.key === k && !n.off) || (names.length ? null : { key: k });
    const near = words.length === 1 && words[0].length > 3 ? findNames(names, words[0])[0] : null;
    return near ? { ...near, near: true } : null;
}

// ------------------------------------------------------------------ one sentence
/** know = { today, rigs, people, places, kinds, names, used } */
export function wantOf(text, know = {}) {
    const q = strip(text); if (!q) return null;
    const base = understand(q, know); // the rig, the names and the day are found there
    if (base.lang === 'other') return null;
    const w = within(base.lang, () => find(q, know, base));
    if (!w) return null;
    const lang = /^[\x20-\x7e]*$/.test(q) && !know.used && ['hi', 'kn', 'te', 'ml'].includes(base.lang) && q.split(/\s+/).length <= 2 ? 'en' : base.lang; // "bata 500", "undo": too short to say which language
    return { lang, ...w };
}
const AFTER_UNDO = /^(undo( (it|that|this))?|take (it|that|this) back|(remove|delete|cancel) (it|that|this)|thirumba edu\S*|(adha|atha|adhai) (edu\S*|eduthudu|venam|vendam)|வேணாம் எடுத்துடு|அதை எடு\S*|wapas (lo|karo|le lo)|वापस (लो|करो|ले लो)|vapas madu|ವಾಪಸ್ ಮಾಡು|venakki tiyyi|వెనక్కి తియ్యి|thirichedukkoo|തിരിച്ചെടുക്കൂ)[.! ]*$/iu;
const IDEA = /\bideas?\b|\bsuggestions?\b|\btips?\b|yosana|yosanai|sujhav|salahe|salaha\b|ஐடியா|யோசனை|आइडिया|सुझाव|ಐಡಿಯಾ|ಸಲಹೆ|ఐడియా|సలహా|ഐഡിയ|(how|where) (can|do|could|to|should) .*(save|earn|cut|reduce).*(money|more|profit|expens|cost)|(how to|can i) (get|make) more (profit|money)/iu;

function find(q, know, base) {
    if (AFTER_UNDO.test(q)) return { do: 'undo' };
    const r = reader(q); if (IDEA.test(q) && !/\d/.test(q) && r.toks.length <= 11 && !/\b(left|low|stock|due|pending)\b/i.test(q)) return { do: 'idea' };
    const never = r.has('ask') ? null : neverIn(q); if (never) return never;
    const nums = numbersIn(q); const rig = base.rig; const day = dayOf(base, know);
    const S = { q, r, nums, know, base, rig, day, money: nums.filter((x) => !x.k || x.k === 'money') };
    if (r.has('alert') || /\b(tell|message|call) me (when|if)\b/i.test(q)) { const a = alertIn(S); if (a) return a; }
    const rem = r.has('remind') ? remindIn(S) : null; if (rem) return rem;
    if (/\b(how|epdi|eppadi|yepdi|kaise|hege|ela|engane)\b|எப்படி|कैसे|ಹೇಗೆ|ఎలా|എങ്ങനെ/i.test(q)) return null; // "how to change the rate": the Help guide shows it
    const appLook = appLookIn(q); if (appLook) return appLook; // letters, colour of the app, Sunlight
    const o = opens(S); if (o) return o;
    const look = lookIn(S) || rigIn(S); if (look) return look;
    const ham = hammerIn(S); if (ham) return ham;
    const rate = rateIn(S); if (rate) return rate;
    if (r.has('ask') && !(/\bper\b|\beach\b/i.test(q) && r.has('bought'))) return null;
    if (/\?\s*$/.test(q) || Object.keys(base.limit || {}).length || (base.period && day === null)) return null;
    if (base.ideas.has('cmp') || base.ideas.has('howmuch') || base.ideas.has('used') && !r.has('add', 'bought') && !nums.length) return null;
    return attendIn(S) || pipesIn(S) || dieselIn(S) || personMoney(S) || expense(S) || null;
}
/** The one day a sentence is about: '' = not said (today), null = longer than a day or still to come. */
const dayOf = (u, know) => (!u.period ? '' : u.period.from === u.period.to && u.period.from <= know.today ? u.period.from : null);

// ------------------------------------------------------------------ what it never does
const NOT_BILL = /(colou?r|design|look|rate|number|prefix|theme|setting|format)/i;
function neverIn(q) {
    if (/\b(how|why|who|which|what|when|show|yaar|epdi|eppadi)\b/i.test(q)) return null;
    if (/\b(delete|remove|erase|clear|wipe)\b.*\b(all|every|everything|whole|entire)\b/i.test(q) || /\b(delete|remove|erase)\b.*\b(business|company|data|customers|expenses)\b/i.test(q)) return { do: 'never', what: 'delete' };
    if (/\b(delete|remove|cancel|erase)\b.*\b(bill|bills|invoice)\b|\bbill\S*\b.*\b(delete|azhi\S*|alichidu|remove) ?(pannu|panidu|pannidu|karo|kar do|maadu|madu|cheyyi|cheyyoo)\b|பில்\S* .*(அழி|டெலிட்)|बिल .*(हटाओ|डिलीट|मिटाओ)|ಬಿಲ್ .*(ಅಳಿಸು|ಡಿಲೀಟ್)|బిల్లు? .*(తీసేయి|డిలీట్)|ബിൽ\S* .*(ഡിലീറ്റ്|മായ്ക്ക)/iu.test(q) && !NOT_BILL.test(q)) return { do: 'never', what: 'delete' };
    if (/\b(change|edit|reduce|increase|make|correct|lower|raise|set)\b.*\b(bill|invoice)\b.*(\bamount\b|\btotal\b|\d{3,})|\b(bill|invoice) (amount|total)\b.*\b(change|reduce|increase|to|maathu|maathidu|kurai|badlo|marchu|maattu)\b/i.test(q) && !NOT_BILL.test(q.replace(/number of/i, ''))) return { do: 'never', what: 'bill' };
    if (/\b(send|forward|share|anuppu|anupu|anuppidu|bhejo|bhej do|kalsu|kaluhisu|pampu|pampinchu|ayakku|ayakkoo)\b.*\b(bill|whatsapp|message|sms|reminder|invoice|quotation)\b|\b(bill|whatsapp|message|sms|invoice|quotation)\b.*\b(send|anuppu|anupu|anuppidu|bhejo|bhej do|kalsu|kaluhisu|pampu|pampinchu|ayakku|ayakkoo)\b|(அனுப்பு|भेजो|भेज दो|ಕಳಿಸು|పంపు|പങ്കുവെക്കൂ|അയക്കൂ)/iu.test(q)) return { do: 'never', what: 'send' };
    if (/^\s*(?:please\s+)?pay\b.*\d{2,}.*\bto\b/i.test(q) && !/salary|advance|wage/i.test(q)) return { do: 'never', what: 'pay' };
    if (/\b(transfer|gpay|phonepe|google pay|send)\b.*\d{2,}.*\b(to|for)\b|\b(send|transfer) (money|cash|payment)\b/i.test(q)) return { do: 'never', what: 'pay' };
    return null;
}

// ------------------------------------------------------------------ messages
function alertIn({ r, nums, base }) {
    const n = nums.find((x) => !x.k || x.k === 'money');
    const spend = base.ideas.has('spent') || /\bspen[dt]s?\b|\bexpens|selav|kharch|chelav|செலவ|खर्च|ಖರ್ಚು|ఖర్చు|ചെലവ്/i.test(r.toks.map((t) => t.raw).join(' '));
    return spend && n ? { do: 'spentfrom', n: Math.round(n.n) } : null;
}
/** The hour: { h } sure, { two: [7, 19] } when morning or evening was not said, { half: true } for 7:30, null = no time. */
export function hourIn(r, nums) {
    const x = nums.find((k) => k.k === 'time') || nums.find((k) => !k.k && k.n >= 1 && k.n <= 23); if (!x || x.n > 24) return null;
    const pm = r.has('pm') || r.toks.some((t) => /^pm$/i.test(t.raw)); const am = r.has('am');
    const h = Math.floor(x.n); const to = (p) => (h > 12 ? h % 24 : p ? (h % 12) + 12 : h % 12);
    const night = /raathiri|rathiri|night|ராத்திரி|रात|raat|ರಾತ್ರಿ|రాత్రి|രാത്രി/i.test(r.toks.map((t) => t.raw).join(' '));
    const at = h > 12 || h === 0 ? { h: h % 24 } : pm && !am ? { h: h === 12 && night ? 0 : to(true) } : am && !pm ? { h: to(false) } : { two: [to(false), to(true)] };
    return x.min ? { ...at, half: x.min } : at;
}
function remindIn({ r, nums, base, q }) {
    const kind = base.ideas.has('camein') || /attendance|அட்டெண்டன்ஸ்|हाजिरी|ಹಾಜರಿ|హాజరు|ഹാജർ|haaziri|hajiri|haajari|haajaru/i.test(q) ? 'attend' : /\bbores?\b|\bbookings?\b|போர்|புக்கிங்|बोर|ಬೋರ್|బోర్|ബോർ/i.test(q) ? 'bore' : 'phone';
    const at = hourIn(r, nums);
    if (r.has('off') && !at) return { do: 'remind', kind, off: true };
    if (at) return { do: 'remind', kind, ...at };
    if (r.has('ask') || !(r.has('change') || /\bremind me\b/i.test(q))) return null; // "reminders today" is a question
    return { do: 'remind', kind, need: 'time' };
}

// ------------------------------------------------------------------ how it looks
function lookIn({ r, q }) {
    if (!r.has('bill')) return null;
    const color = colourIn(r); const look = DESIGN.find(([, re]) => re.test(q))?.[0] || '';
    if (r.has('ask') || !(r.has('look', 'change')) || !(color || (look && r.has('look')))) return null;
    return { do: 'look', color, look: color && look === 'band' && /colou?r head/i.test(q) === false ? '' : look };
}
function rigIn({ r, q, rig }) {
    if (!rig) return null;
    const color = colourIn(r);
    if (color && !r.has('ask', 'bill') && r.has('look', 'change')) return { do: 'rigcolor', rig, color };
    const at = q.toLowerCase().indexOf(rig.name.toLowerCase()); const rest = at < 0 ? '' : q.slice(at + rig.name.length).trim();
    const m = /\b(rename|call|name)\b/i.test(q) && !r.has('ask') ? /^(?:name |'s name )?(?:changed? )?(?:to |as |is |=)?(.+)$/i.exec(rest) : null;
    const to = (m?.[1] || '').replace(/["“”.]/g, '').replace(/\s*(nu |ah |ai )?(maathu|maathidu|vai|vei|change|pannu|pannidu)$/i, '').trim();
    return to && to.length <= 60 && !/^(name|colou?r)$/i.test(to) ? { do: 'rigname', rig, to } : null;
}

// ------------------------------------------------------------------ rates: always asked before they change
/** "Add 5 ft hammer to every bill", "hammer feet on bills off": the switch of the rate card (hammerLine.js). */
function hammerIn({ r, q, nums, rig }) {
    if (!/hammer|grace|ஹேமர்|ஹாமர்|ஹம்மர்|கிரேஸ்|हैमर|हथौड़|ಹ್ಯಾಮರ್|హ్యామర్|హామర్|ഹാമർ|ഹാമ്മർ/i.test(q) || !(r.has('bill') || /பில்|बिल|ಬಿಲ್|బిల్|ബിൽ|ബില്/.test(q)) || /\?\s*$/.test(q)
        || /\b(how|why|where|what|which|when|who|did|does|is|are|much|many|show|evl?av?o|evvalavu|ethana|ethanai|enna|yen|eppo|enga|kitna|kitne|kya|kyu|kyon|eshtu|enu|yake|enta|enti|enduku|ethra|enthu)\b|எவ்வளவு|எவ்ளோ|எத்தனை|என்ன|ஏன்|कितन|क्या|क्यों|ಎಷ್ಟು|ಏನು|ಯಾಕೆ|ఎంత|ఏమి|ఎందుకు|എത്ര|എന്ത്/i.test(q)) return null; // "every" is a question word elsewhere, so not r.has('ask')
    const off = /\b(off|stop|remove|don'?t|do not|venam|vendam|vendaam|eduthidu|niruthu|niruthidu|band|mat|beda|beku illa|vaddu|venda)\b|வேண்டாம்|வேணாம்|எடுத்து|நிறுத்து|बंद|मत|ಬೇಡ|వద్దు|വേണ്ട/i.test(q);
    const on = /\b(add|put|on|include|with|every|each|all|always|serthu|sethu|serthidu|sethudu|podu|pottu|jodo|jod|serisu|cherchu|cherkku)\b|சேர்|போடு|जोड़|ಸೇರಿಸ|చేర్చ|ചേർ/i.test(q);
    if (!off && !on) return null;
    const ft = off ? 0 : (nums.find((x) => x.k === 'feet') || nums.find((x) => !x.k))?.n || 0;
    return { do: 'rate', what: 'hammerOnBill', size: /(^|\D)4[.\s]?75/.test(q) ? '4.75' : /(^|\D)6\.5/.test(q) ? '6.5' : '', rig, value: off ? 0 : 1, ...(ft ? { ft } : {}) };
}
function rateIn({ r, q, nums, base, rig }) {
    const size = /(^|\D)4[.\s]?75/.test(q) ? '4.75' : /(^|\D)6\.5/.test(q) ? '6.5' : '';
    const inch = nums.find((x) => x.k === 'inch');
    const pipe = r.has('pipe') ? (inch?.n === 10 ? 'pvc10Rate' : inch?.n === 5 ? 'pvc5Rate' : 'pvc7Rate') : '';
    const what = pipe || (r.has('bata') && (r.has('rate', 'change', 'up', 'down')) ? 'boreBataRate' : r.has('flush') ? 'oldBoreRate' : r.has('grace') ? 'slabBufferFt' : '');
    if (r.has('diesel', 'bought') || base.people.length || !(r.has('rate') || what || size)) return null;
    if (r.has('ask') || /\?\s*$/.test(q) || base.ideas.has('howmuch') || Object.keys(base.limit || {}).length || (base.period && !base.ideas.has('m03'))) return null; // m03: "marchu" is change in Telugu, not March
    const move = r.has('up') ? 1 : r.has('down') ? -1 : 0;
    if (!r.has('change', 'up', 'down') && !(size || pipe || what)) return null; // "rate 700 feet" asks a price
    if (pipe && !r.has('rate', 'up', 'down') && !inch) return null; // "2 pipes" is a count
    if (pipe && !r.has('rate', 'change', 'up', 'down') && nums.filter((x) => x.k !== 'inch').length > 1) return null; // "20 pipes 7 inch 45000": bought
    const feet = nums.filter((x) => x.k === 'feet').map((x) => x.n); let left = nums.filter((x) => !x.k || x.k === 'money' || x.k === 'pipe').map((x) => x.n);
    const words = /(\d{3,4})\s*(?:ft|feet|adi|அடி)?\s*(?:to|-|till|–)\s*(\d{3,4})/i.exec(plainText(q)); let from = 0;
    if (words) { from = Number(words[1]); left = left.filter((n) => n !== Number(words[1]) && n !== Number(words[2])); } else if (feet.length && (what !== 'slabBufferFt')) from = feet[0];
    const value = what === 'slabBufferFt' ? (feet[0] ?? left[0]) : left[left.length - 1];
    if (!(value > 0)) return !what && !size && !from ? null : r.has('change') ? { do: 'rate', what: what || 'base', size, from, rig, need: 'rate' } : null;
    if (from && !words && !r.has('change', 'up', 'down', 'rate')) return null;
    const by = move && (/\bby\b/i.test(q) || value <= 50 || r.toks.some((t) => /^(more|adhigam|athigam|jaasthi)$/i.test(t.raw))) && !/\bto\b/i.test(q) ? move : 0;
    return { do: 'rate', what: what || (from ? 'slab' : 'base'), size, from, rig, value, by };
}

// ------------------------------------------------------------------ people
function attendIn({ r, base, day, know, nums, q }) {
    const men = base.people.filter((p) => p.kind === 'staff'); const all = r.has('all');
    if (!(men.length === 1 || all) || nums.some((x) => !['rig', 'day'].includes(x.k))) return null;
    const mark = r.has('mark', 'add') || (r.has('change') && !/\bto\b/i.test(q));
    const status = r.has('half') ? 'half' : r.has('holiday') ? 'holiday' : r.has('absent') ? 'absent' : r.has('present') ? 'present' : '';
    if (!status || (!mark && !base.period && !all) || (all && !mark && !base.period)) return null;
    return { do: 'attend', people: all ? [] : men, all, status, day: day || know.today, ask: !mark };
}
function personMoney({ r, base, money, day, rig, q }) {
    if (money.length !== 1 || base.people.length !== 1) return null;
    const p = base.people[0]; const n = Math.round(money[0].n); const way = base.modes[0] || '';
    if (p.kind === 'staff') { const type = r.has('wage') ? 'wage' : r.has('advance') ? 'advance' : ''; return type || r.has('gave', 'add') ? { do: 'staffmoney', person: p, amount: n, type, way, day } : null; }
    if (p.kind === 'customer' && /\bto\b|^\s*(?:please\s+)?pay\b|k[uo]du?th+en\b|(?:கு|கொ)டுத்தேன்/i.test(q)) return /\bpay\b/i.test(q) ? { do: 'never', what: 'pay' } : null; // money that goes out to a customer
    if (p.kind === 'customer') return r.has('got', 'gave') || base.ideas.has('got') || base.ideas.has('paid') ? { do: 'payment', person: p, amount: n, way } : null;
    if (p.kind === 'cash') return r.has('gave') || r.has('cash') ? { do: 'givecash', person: p, amount: n, day } : null;
    return null;
}

// ------------------------------------------------------------------ stock and expenses
function pipesIn({ r, nums, base, rig, day, q }) {
    if (!r.has('pipe')) return null; const said = nums.find((x) => x.k === 'pipe');
    const count = said || nums.find((x) => !x.k && x.n <= 500); if (!count || !(r.has('bought', 'add') || (said && nums.some((x) => x !== said && (!x.k || x.k === 'money') && x.n >= 1000)))) return null;
    const inch = nums.find((x) => x.k === 'inch')?.n; const cost = nums.find((x) => x !== count && (!x.k || x.k === 'money') && x.n >= 100);
    const size = inch === 10 ? 'casing2' : inch === 5 ? 'pvc5' : 'casing1';
    return { do: 'pipes', count: Math.round(count.n), size, sized: Boolean(inch), cost: cost ? Math.round(cost.n) : 0, whole: Boolean(cost) && (cost.n > 12000 || /\btotal\b|motham/i.test(q)), rig, day };
}
function dieselIn({ r, nums, money, rig, day, base }) {
    if (!r.has('diesel')) return null;
    const l = nums.find((x) => x.k === 'litre'); const big = money.map((x) => x.n).sort((a, b) => b - a);
    const rate = big.find((n) => n >= 60 && n <= 150 && (l || big.length > 1)); const amount = big.find((n) => n !== rate && n > 150);
    if (!l && !amount) return null;
    if (!l && !r.has('add', 'bought') && !rig && !day && !base.modes.length && r.toks.length > 4) return null;
    return { do: 'diesel', litres: l?.n || 0, amount: amount ? Math.round(amount) : 0, rate: rate || 0, way: base.modes[0] || '', rig, day };
}
function expense({ r, nums, money, rig, day, base, know, q }) {
    if (nums.some((x) => ['feet', 'inch', 'litre', 'time', 'phone', 'pipe'].includes(x.k)) || r.has('rate', 'bill') || base.people.length || base.places.length) return null;
    const rigWords = new Set(rig ? tokens(rig.name).map((t) => t.raw.toLowerCase()) : []);
    const said = r.toks.filter((t) => !/^\d+$/.test(t.raw) && !rigWords.has(t.raw) && !SKIP.test(t.raw) && !W.add.en.has(t.raw) && !W.add.ours.has(t.s)).map((t) => t.raw);
    const name = expenseIn(r, said, know.names || []);
    if (!money.length) return r.has('add') && name && !name.near && r.toks.length <= 5 && /^\s*(add|write|enter|note|record|put)\b/i.test(q) ? { do: 'expense', name, amount: 0, rig, day, need: 'amount', way: base.modes[0] || '' } : null;
    if (money.length !== 1 || !(money[0].n > 0)) return null;
    if (/^(bits?|hammers?)$/i.test(said.join(' '))) return { do: 'open', page: /^b/i.test(said[0]) ? 'bit' : 'hammer', rig };
    if (!name) return r.has('add') || base.ideas.has('spent') ? { do: 'expense', name: null, amount: Math.round(money[0].n), rig, day, way: base.modes[0] || '', need: 'what', note: said.join(' ') } : null;
    const label = norm(name.label || ''); const rest = said.filter((w) => !label.includes(norm(w)) && !DAYS.test(w) && !OTHER.some(([, l]) => l.has(sound(w))) && !FILL.has(sound(w)) && !W.gave.ours.has(sound(w)) && !W.bought.ours.has(sound(w)) && !W.change.ours.has(sound(w)) && !W.change.en.has(w.toLowerCase()));
    // Many other words: maybe it is not an entry at all. It asks first.
    return { do: 'expense', name, amount: Math.round(money[0].n), rig, day, way: base.modes[0] || '', note: rest.length > 1 || (rest.length === 1 && !guess(rest[0])) ? said.join(' ') : '', ask: Boolean(name.near) || said.length > 5 };
}

// ------------------------------------------------------------------ bigger things: their page is opened, filled in
const FORM = [
    ['gst', /\b(turn|switch|put|make)?\s*(on|off)?\s*gst\b.*(?:\b(podu|venum|venam|start|stop|add|remove|off)\b|\bon(?=\s*(?:pannu|panidu|pannidu|karo|kar do|maadu|cheyyi|cheyyoo?|please)?\s*[.!]*$))|\b(turn|switch) (on|off) (the )?gst\b/i], ['billno', /\b(change|set|start|make|edit)\b.*\b(next )?bill (number|no|prefix)\b|\bnext bill (number|no)\b.*\d/i], ['terms', /\b(change|edit|add|set|update)\b.*\bterms\b/i], ['upi', /\b(change|add|set|update|edit|upload)\b.*\b(upi|qr)\b/i],
    ['hiderig', /\bhide\b.*\brig\b|\brig\b.*\bhide\b/i], ['access', /\b(change|give|remove|allow|stop|set)\b.*\b(access|permission|manager can)\b/i], ['wabill', /\b(change|edit|set)\b.*\bwhatsapp\b/i], ['theme', /\b(change|set|make)\b.*\bapp\b.*\b(colou?r|theme)\b|\bapp (colou?r|theme)\b.*\b(change|maathu|to)\b/i],
    ['bit', /\b(bought|add|new|buy|vaanginen|vaanginom)\b.*\bbits?\b(?! sharp)/i], ['hammer', /\b(bought|add|new|buy|vaanginen|vaanginom)\b.*\bhammers?\b(?! (part|spare|service))/i]
];
function opens({ r, q, nums, base, rig, know }) {
    if (r.has('ask')) return null;
    for (const [page, re] of FORM) if (re.test(q)) return page === 'bit' || page === 'hammer' ? { do: 'open', page, rig } : { do: 'open', page, rig };
    if (/^\s*(add|new|create|join)\b.*\b(staff|worker|operator|helper|driver|cook|labou?r)\b/i.test(q) || /\b(staff|operator|helper|driver)\b.*\b(serthudu|sethuko|add pannu|jodo|serisu|cherchu|cherkku)\b/i.test(q)) {
        const type = /operator/i.test(q) ? 'operator' : /driver/i.test(q) ? 'driver' : /helper|labou?r/i.test(q) ? 'helper' : /cook/i.test(q) ? 'cook' : '';
        return { do: 'open', page: 'staff', rig, type, name: nameFrom(q, base), wage: nums.find((x) => !x.k || x.k === 'money')?.n || 0, month: /month|maasam|mahina|tingal|nela/i.test(q) };
    }
    if (/^\s*(book\b(?!ings?)|(add|new|make|create|put)\b.*\bbooking\b)|\bbooking\b.*\b(podu|poduga|pottudu|add|karo|madu|maadu|cheyyi|cheyyoo|idu)\b|(புக்கிங்|बुकिंग|ಬುಕಿಂಗ್|బుకింగ్|ബുക്കിംഗ്)\s*(போடு|पोड़ु|करो|ಮಾಡು|చెయ్యి|ചെയ്യൂ)/iu.test(q)) {
        const p = base.people.find((x) => x.kind === 'customer'); const d = base.period && base.period.from === base.period.to && base.period.from >= know.today ? base.period.from : base.up?.from || '';
        const at = /\b(?:at|in)\s+([A-Za-z][A-Za-z ]{2,30}?)(?=\s+(?:on|for|today|tomorrow|next|\d|day)|\s*$)/i.exec(q)?.[1] || '';
        return { do: 'open', page: 'booking', rig, person: p || null, name: p?.name || nameFrom(q, base, at), village: base.places[0]?.name || at, day: d, feet: base.feet || nums.find((x) => x.k === 'feet')?.n || 0, phone: nums.find((x) => x.k === 'phone')?.n ? String(nums.find((x) => x.k === 'phone').n) : '' };
    }
    return null;
}
const NOISE = /^(add|new|create|make|put|join|staff|worker|operator|helper|driver|cook|labou?r|book|booking|bore|for|a|an|the|named|name|as|at|in|on|to|with|per|day|month|monthly|daily|salary|wage|wages|rig|today|tomorrow|next|this|from|rs|rupees|feet|ft|inch|podu|pannu|ku|la|serthudu|sethuko|jodo|phone|mobile|number|monday|tuesday|wednesday|thursday|friday|saturday|sunday|jan\S*|feb\S*|mar|march|apr\S*|may|june?|july?|aug\S*|sep\S*|oct\S*|nov\S*|dec\S*)$/i;
const nameFrom = (q, base, not = '') => q.replace(not, ' ').split(/[\s,.]+/).filter((w) => /^\p{L}[\p{L}\p{M}]+$/u.test(w) && !NOISE.test(w) && !(base.rig && base.rig.name.toLowerCase().split(' ').includes(w.toLowerCase()))).slice(0, 3).join(' ');

// ------------------------------------------------------------------ several entries in one sentence: "800 lunch, 200 tea and 500 puncture for Rig 1"
const PARTS = /\s*(?:[,;\n+]|\band\b|\bmatrum\b|மற்றும்|அப்புறம்|\baur\b|और|\bmattu\b|ಮತ್ತು|\bmariyu\b|మరియు|\bpinne\b|പിന്നെ)\s*/iu;
const ENTRY = new Set(['expense', 'diesel', 'staffmoney', 'pipes', 'attend']);
/** Everything a sentence wants done: [] = nothing, it is a question. */
export function wantsOf(text, know = {}) {
    const parts = strip(text).replace(/(\d),(?=\d{2,3}(\D|$))/g, '$1').split(PARTS).map((t) => t.trim()).filter(Boolean);
    if (parts.length > 1 && parts.length <= 8) {
        const all = parts.map((t) => wantOf(t, know));
        if (all.every((w) => w && ENTRY.has(w.do) && !w.need)) { // the rig and the day said once are for all of them
            const rig = all.filter((w) => w.rig); const day = all.filter((w) => w.day);
            return all.map((w) => ({ ...w, rig: w.rig || (rig.length === 1 ? rig[0].rig : null), day: w.day || (day.length === 1 ? day[0].day : '') }));
        }
    }
    const one = wantOf(text, know);
    return one ? [one] : [];
}

/** The answer to what Chittu asked back: "How much was it?" "800". Returns the whole want, or null = it was something else. */
export function fillIn(want, text, know = {}) {
    const q = strip(text); const r = reader(q); const nums = numbersIn(q); const n = nums.filter((x) => !x.k || x.k === 'money' || x.k === 'pipe');
    if (r.toks.length > 5 || r.has('ask')) return null;
    const { need, ...w } = want;
    if (need === 'amount' || need === 'rate') return n.length === 1 && n[0].n > 0 ? { ...w, [need === 'amount' ? 'amount' : 'value']: need === 'amount' ? Math.round(n[0].n) : n[0].n } : null;
    if (need === 'drate') return n.length === 1 && n[0].n >= 40 && n[0].n <= 300 ? { ...w, rate: n[0].n } : null;
    if (need === 'time') { const at = hourIn(r, nums); return at ? { ...w, ...at } : null; }
    if (need === 'what') { const name = nums.length ? null : expenseIn(r, r.toks.map((t) => t.raw).filter((t) => !SKIP.test(t)), know.names || []); return name ? { ...w, name, note: '' } : null; }
    return null;
}
