// Ask DrillRig: the words people use for one thing, in English, Tanglish and Tamil (owner, 29 Dec 2026).
// One list for all three: askMath.js turns every word into how it sounds ("டீசல்", "diesel", "deesal" are the same),
// so a spelling does not matter. A * at the end = any ending ("sambala*": sambalam, sambalathai).
// Two words together win over one ("last bill" is not "last" and "bill").
export const WORDS = {
    // people and money
    polite: 'i want to know, i want to see, i need to know, want to know, can you tell me, can you show me, could you tell me, please tell me, let me know, i need, tell me',
    who: 'who, yaar, yaaru, yar, yaarellam, யார், யாரு, யாரெல்லாம்',
    whom: 'whom, yaaruku, yaarukku, யாருக்கு',
    me: 'i, we, naan, naanga, naama, namma, nama, naamma, நான், நாங்க, நாங்கள், நாம, நம்ம',
    due: 'owing, havent settled, not settled, per bill kattama, bill kattama, kattama, panam kattala, innum kattala, innum varala, not received, still due, koodite pogudhu, பணம் கட்டல, இன்னும் கட்டல, இன்னும் வரல, pendingbal, varanum balance, kitta balance, ledger balance, due, dues, pending, unpaid, owe, owes, owed, outstanding, collect, to collect, not paid, balance due, baaki, baakki, bakki, baki, kadan, nilvai, nilavai, thara vendiya, vara vendiya, பாக்கி, கடன், நிலுவை, வர வேண்டிய, தர வேண்டிய',
    mustpay: 'kattanum, tharavendiyathu, tharavendiyadhu, thara vendiyathu, thara vendiyadhu, kudukka vendiyathu, kudukkanum vendiyathu, kodukka vendiyathu, thara vendiya, கட்டணும், தர வேண்டியது, கொடுக்க வேண்டியது, குடுக்க வேண்டியது, has to pay, have to pay, should pay, must pay, need to pay, will pay, tharanum, tharanu, thara vendum, tharavendum, kudukanum, kodukanum, kudukkanum, kodukkanum, kudukka vendum, tharala, kudukala, kodukala, didnt pay, not pay, தரணும், தர வேண்டும், கொடுக்கணும், குடுக்கணும், கொடுக்க வேண்டும், தரல, தரலை, கொடுக்கல',
    tocome: 'vara vendiyathu, vara vendiyadhu, வர வேண்டியது, to come, varanum, vara vendum, varavendum, வரணும், வர வேண்டும்',
    ipay: 'veliya thara, veliya tharanum, veliya kudukanum, veliya kattanum, naama kudukanum, naanga kudukanum, namma kudukanum, naama kattanum, naama tharanum, pay pana vendiyathu, pay panna vendiyathu, we have to pay, we owe, நாம கொடுக்க வேண்டியது, நாம குடுக்கணும், நாம கொடுக்கணும், நாம கட்டணும், வெளிய தர வேண்டிய, வெளிய குடுக்கணும், to pay, i pay, we pay, pay whom, payable',
    money: 'money, panatha, பணத்தை, பணத்த, amount, panam, rupees, rupee, ரூபாய், பணம், thogai, தொகை',
    got: 'கலெக்ஷன், கலெக்சன், கலெக்ஸன், colection, came to us, got, collect aachu, collect panna, collect pannom, collect aagirukku, came in, payments, payment received, received, receive, credited, collected, collection, income, earned, came in, vandhadhu, vandhathu, vanthathu, vandhuchu, vanthuchu, vandhurukku, vanthiruku, varavu, earn, vasool, vasul, sambarichadhu, kidaichadhu, வசூல், வரவு, வந்தது, வந்துச்சு, வந்திருக்கு',
    spent: 'exp, exps, office rent and repair, செலவை, செலவுகள், spent, spend, spending, expense, expenses, selavu, selavaachu, selavachu, chelavu, kharcha, செலவு, செலவாச்சு, செலவானது',
    profit: 'ராபிட், டிராபிக், ப்ராஃபிட், ப்ரோஃபிட், ப்ராபிட், mincham, minjinathu, மிஞ்சினது, மிஞ்சினது எவ்ளோ, varumanam, வருமானம், profit, profits, loss, laabam, labam, nashtam, nastam, margin, லாபம், இலாபம், நஷ்டம்',
    cash: 'கேஷ் இன் ஹேண்ட், கேஷ் இன் ஹாண்ட், petty cash, petti, gallaa, galla, kalla, கல்லா, பெட்டி, பெட்டில, cash, kaasu, kasu, rokkam, காசு, ரொக்கம், கேஷ்',
    inhand: 'cashin hand, cash inhand, steel box, ready cash, ready kase, cashinhand, petti la, galla la, kai la, கல்லால, பெட்டில எவ்வளவு, in hand, on hand, hand cash, cash in hand, kaiyil, kaila, kaiyila, கையில, கையில், கைல',
    gst: 'g s t, ஜி எஸ் டி, ஜிஎஸ்டி பில்லு, gst, tax bill, ஜிஎஸ்டி',
    // work
    bore: 'bore, bores, borewell, borewells, boring, drilled, drilling, borewel, போர், போரு, போர்வெல், போர்கள்',
    feet: 'feet, foot, ft, adi, footage, அடி',
    depth: 'evlo adila, ethana adila, evlo adila thanni, எவ்வளவு அடில, எத்தனை அடில, vazhakkama, வழக்கமா, sadharanama, sadharana ah, சாதாரணமா, பொதுவா, usual depth, usual drilling depth, depth, deep, average depth, aazham, aalam, azham, ஆழம்',
    best: 'neraya, neraiya, jasthiya, அதிக, thirumba thirumba, திரும்ப திரும்ப, best, top, most, highest, biggest, largest, maximum, max, fastest, more, periya, perusu, rombha adhigam, பெரிய, adhigam, athigam, adhigama, athigama, jaasthi, jasthi, niraya, அதிகம், அதிகமா, நிறைய, ஜாஸ்தி',
    rig: 'lorry, lorries, லாரி, crew, vandikum, வண்டிக்கும், வண்டிக்கு, rig, rigs, vandi, ரிக், ரிக்கு, வண்டி',
    speed: 'vegama, வேகமா, speed, fast, per hour, ft per hour, vegam, வேகம்',
    deepest: 'romba aazhama, romba azhama, romba aalama, romba aazham, aazhama adicha, adhiga adi pona, adhiga adi, அதிக அடி போன, அதிக அடி, ரொம்ப ஆழமா, ரொம்ப ஆழம், deepest, longest bore, aazhamana, azhamana, ஆழமான',
    least: 'least, lowest, less, lesser, smallest, minimum, worst, slowest, down, kammi, kammiya, kammiyaa, koranja, korachal, kuraivu, கம்மி, கம்மியா, குறைவு, குறைஞ்ச, குறைஞ்சது',
    village: 'side la entha oor, edhula, ethula, entha area, entha side, location, locations, ஏரியா, ஏரியால, எந்த ஏரியால, எந்த ஊரு, ஏரியாவுல, village, villages, area, areas, place, places, oor, ooru, oorla, oorula, entha oor, ஊர், ஊரு, ஊர்ல, ஊருல',
    water: 'oothu, ஊத்து, point, success rate, water success, water, thanni, thanneer, thannir, tanni, தண்ணி, தண்ணீர்',
    dry: 'dry bores, டிரை, டிரை போர், ட்ரை போர், dry, dry bore, fail, failed, failure, fail bore, no water, thanni varala, thanni illa, வறண்ட, ட்ரை, ஃபெயில், பெயில், தண்ணி வரல, தண்ணி இல்ல',
    // how it is asked
    why: 'yean, yeno, jump, why, reason, yen, yaen, karanam, kaaranam, ஏன், காரணம்',
    cmp: 'vs, versus, side by side, ஒப்பிடும்போது, கம்பேர், கம்பேர் பண்ணு, மாசத்தோட, compare, compared, comparison, against, vs, versus, better, better than, more than, less than, higher than, lower than, difference, diff, vida, vidaa, vithiyasam, vithyasam, oppidu, oppittu, விட, விடவா, வித்தியாசம், ஒப்பிட்டு, ஒப்பிடு',
    avg: 'on average, average, avg, avrg, per bill, mean, sarasari, sarasariya, சராசரி, சராசரியா, ஆவரேஜ்',
    perbore: 'per bore, each bore, for one bore, for a bore, of a bore, oru bore ku, oru boreku, oru borekku, ஒரு போருக்கு, போருக்கு',
    perfoot: 'per foot, per feet, per ft, each foot, for a foot, for one foot, of a foot, oru adi ku, oru adiku, oru adikku, ஒரு அடிக்கு',
    when: 'when, eppo, yeppo, eppa, eppothu, eppodhu, which day, entha naal, எப்போ, எப்ப, எப்போது, எந்த நாள்',
    paid: 'paid, pay, pays, paying, kuduthar, kudutharu, kudutharaa, kuduthara, koduthar, kodutharu, kuduthan, kuduthanga, kuduthaanga, kuduthutara, kuduthutar, kuduthutanga, kuduthachu, kuduthacha, kuduthom, koduthom, kattinar, kattitaru, kattitara, kattinanga, katnaru, pannaru payment, கொடுத்தார், கொடுத்தாரு, குடுத்தார், குடுத்தாரு, குடுத்தாங்க, கொடுத்தாங்க, குடுத்தோம், கொடுத்தோம், குடுத்தாச்சா, கட்டினார், கட்டினாரு, கட்டிட்டாரா, கட்டிட்டார், கட்டினாங்க, அனுப்பினோம்',
    phone: 'phone, phone number, mobile, mobile number, contact, contact number, call, whatsapp number, cell number, fone, nambar, number, ஃபோன், போன் நம்பர், நம்பர், மொபைல்',
    enough: 'enuf, kaanuma, kaanum, podalaama, innum rendu bore podalama, காணுமா, போடலாமா, enough, sufficient, podhuma, pothuma, podhum, pothum, pathuma, paththuma, thaanguma, thangum, innum evlo bore, bore ku varuma, how many more, how many bores can, போதுமா, போதும், பத்துமா, தாங்குமா',
    todo: 'needs me, need me, needs my attention, needs attention, tdy imp, main ah, pending velai, enna work, mudikanum, imp task, imp tasks, task, tasks, reminder, reminders, follow up, follow ups, செய்ய வேண்டிய, ரிமைண்டர், ரிமைண்டர்ஸ், என்ன வேலை, velai ellam, what should i do, what should we do, what to do, what do i do, anything important, important, urgent, any problem, problems, enna panna, enna pannanum, enna seiyanum, enna seyyanum, mukkiyam, mukkiyama, avasaram, என்ன பண்ணணும், என்ன செய்யணும், முக்கியம், முக்கியமா, அவசரம்',
    he: 'he, him, his, her, she, avar, avaru, avaruku, avaroda, avar kitta, avan, avanga, avangaluku, அவர், அவரு, அவருக்கு, அவரோட, அவங்க, அவங்களுக்கு',
    upi: 'upi, gpay, g pay, google pay, phonepe, phone pe, paytm, online, யுபிஐ, யுபிஐல, ஜிபே, கூகுள் பே, போன்பே',
    bank: 'account balance, acct balance, current account, current acct, bank balance, அக்கவுண்ட் பேலன்ஸ், அக்கவுண்ட், பேங்குல, பேங்க்ல, பேங்க் பேலன்ஸ், bank, bank transfer, neft, imps, rtgs, cheque, account transfer, பேங்க், வங்கி',
    x_food: 'food, saapadu, sapadu, saappaadu, sappadu, meals, meal, tea, bata, mess, சாப்பாடு, சாப்பாட்டு, பேட்டா',
    x_service: 'service, servicing, repair, repairs, spare, spares, spare parts, parts, welding, mechanic, maintenance, சர்வீஸ், ரிப்பேர், ஸ்பேர், ஸ்பேர் பார்ட்ஸ், வெல்டிங்',
    x_tyre: 'tyre, tyres, tire, tires, tyer, puncture, டயர், பஞ்சர்',
    x_rent: 'rent, vadakai, vaadagai, vadagai, வாடகை',
    x_bike: 'bike, petrol, பைக், பெட்ரோல்',
    x_toll: 'toll, tolls, டோல்',
    summary: 'summary, report, status, overall, how was, how is, epdi iruku, epdi irukku, eppadi irukku, epdi pochu, nalla poguthu, nalla poguthah, business, nilavaram, எப்படி இருக்கு, எப்படி போச்சு, நிலவரம், ரிப்போர்ட்',
    total: 'டோட்டல், total, totals, motham, mothama, மொத்தம், மொத்தமா',
    booking: 'boking, bookin, bokings, booking, bookings, booked, next bore, next bores, adutha bore, upcoming, schedule, புக்கிங், அடுத்த போர்',
    // stock
    diesel: 'fuel spending, diesel, diesl, disel, desel, desal, fuel, litre, litres, liter, liters, ltr, ltrs, tank, deesal, டீசல், லிட்டர், டேங்க்',
    left: 'கைல இருக்கு, irukkutha, இருக்குது, left, remaining, remain, available, balnce, balance, bal, பேலன்ஸ், drum la, drum, டிரம்ல, meedhi, meethi, midhi, micham, iruku, irukku, irukkum, மீதி, மிச்சம், இருக்கு, இருக்கும்',
    used: 'கன்செப்ஷன், கன்சம்ப்ஷன், கன்சம்ஷன், irakinom, irakkinom, irakki, irakkirukkom, erakkinom, irakkiyirukkom, selavaagiyirukku, selavagirukku, இறக்கினோம், இறக்கி, இறக்கிருக்கோம், செலவாகியிருக்கு, used, usage, pochu, poche, போச்சு, selavachu pipe, use, consumed, consumption, filled, burnt, pottadhu, pottathu, potom, pottom, aachu, aayiduchu, poduchu, pudichathu, ஆச்சு, ஆனது, போட்டது, போட்டோம்',
    stock: 'porul, பொருள், பொருள்லாம், குடோன்ல, saaman, saamaan, saman, samaan, சாமான், சாமான்கள், குடோன், குடோன்ல, godown la, stock, stocks, godown, material, இருப்பு, ஸ்டாக்',
    pipe: 'பேப், casing pipe, pipestock, கேசிங் பைப், pipe, pipes, casing, casings, pvc, kuzhai, kulai, பைப், பைப்பு, குழாய், கேசிங்',
    bit: 'bit, bits, button bit, பிட், பிட்டு',
    hammer: 'dth, dth hammer, hammr, hammer, hammers, suthi, suthiyal, ஹேமர், ஹாமர், சுத்தி',
    // people who work
    staff: 'staff, staffs, ஸ்டாப், ஸ்டாஃபு, velaikaran, velaikaranga, worker, workers, labour, labours, helper, helpers, team, aalu, aalunga, aatkal, aatkaal, velaiyaal, ஆளுங்க, ஆட்கள், வேலையாட்கள், ஸ்டாஃப்',
    operator: 'opratr, oprator, opertor, ஆபரேட்டர்ல, ஆபரேட்டர்ஸ், operator, operators, driller, drillers, ஆபரேட்டர், டிரில்லர்',
    camein: 'who came in, who all came, came to work, vandhirukanga, vandhirukkanga, vandhurukanga, yarachum leave, வந்துருக்காங்க, வந்திருக்காங்க, who came, came, come, present, absent, absents, days worked, worked, velaiku vandhan,  attendance, leave, leavu, vandhanga, vanthanga, vandhaanga, vandhaan, varala, varalai, varla, வந்தாங்க, வந்தார்கள், வரல, வரலை, லீவு, அட்டெண்டன்ஸ்',
    salary: 'சேலரி, சாலரி, pay ahead, payroll, சம்பள பாக்கி, salary, salaries, wage, wages, sambalam, sambala*, kooli, samblam, சம்பளம், கூலி, சம்பளத்த',
    advance: 'advance, advances, அட்வான்ஸ்',
    // others
    price: 'quote them, selavu evlo varum, evlo bill varum, evlo varum, தோராயமா எவ்வளவு, செலவு எவ்வளவு ஆகும், price, rate, rates, charge, charged, cost, costs, vilai, vila, evlo aagum, evlo agum, yevlo aagum, how much for, estimate for, விலை, ரேட், ரேட்டு, எவ்வளவு ஆகும், எவ்ளோ ஆகும், ஆகும்',
    quotation: 'coat list, coat, kottation, quatation, qutation, கோட்டேஷன், கொட்டேசன், quotation, quotations, quote, quotes, estimate, estimates, கொட்டேஷன், எஸ்டிமேட்',
    lastbill: 'கடைசியா எழுதின பில், very last slip, last slip, kadaisiya app la potta bill, lastbill, latest invoice, last invoice, kadaisiya potta bill, kadaisiya pota bill, kadaisiya podda bill, kadaisi ah potta bill, last ah pota bill, last ah potta bill, last ah pota invoice, last ah potta invoice, last ah save panna bill, kadaisiya potta bore bill, கடைசியா போட்ட பில், கடைசியா போட்ட பில்லு, லேட்டஸ்ட் பில், கடைசியா முடிச்சு போட்ட பில், last bill, latest bill, last bore, kadaisi bill, kadaisi bore, recent bill, கடைசி பில், கடைசி போர்',
    bill: 'slip, slips, bill, bills, billed, billing, invoice, invoices, பில், பில்லு, பில்கள்',
    customer: 'vaadikkaiyalar, vadikkaiyalar, வாடிக்கையாளர், கஸ்டமருங்க, farmer, farmers, vivasayi, custmr, custmrs, client, clients, repeat customer, கஸ்டமர்ஸ், பார்ட்டிங்க, customer, customers, party, parties, கஸ்டமர், பார்ட்டி',
    papers: 'paper, papers, insurance, fc, fitness, permit, licence, license, pollution, renewal, renew, expiry, expire, expires, road tax, இன்சூரன்ஸ், பெர்மிட், எஃப்சி',
    emi: 'e m i, இ எம் ஐ, loan emi, இ எம் ஐ, emi, emis, loan, loans, finance, thavanai, தவணை, இஎம்ஐ, லோன்',
    agent: 'settle commission, agent, agents, broker, brokers, commission, ஏஜென்ட், ஏஜெண்ட், கமிஷன், புரோக்கர்',
    shop: 'கடைங்களுக்கும், டீலருக்கும், store, stores, kadayila, kadaila, கடையில, கடைல, டீலர்களுக்கு, டீலர்ஸ், shop, shops, kadainga, கடைங்க, கடைகள், dealer, dealers, kadai, kadaiku, kadaikku, bunk, supplier, கடை, கடைக்கு, டீலர், பங்க்',
    nalla: 'nalla neram, rahu kalam, raahu kaalam, good time, good day, auspicious, rahu, raagu, ragu, rahukalam, raagu kaalam, yamagandam, panchangam, keel nokku, mel nokku, muhurtham, நல்ல நேரம், ராகு, ராகு காலம், எமகண்டம், பஞ்சாங்கம், கீழ் நோக்கு',
    howto: 'entry, enter, என்ட்ரி, எங்கே போய், enga poda, steps, step by step, guide me, epadi, epdinu, எப்படின்னு, how to, how do, how can, where is, where do, where can, epdi, eppadi, yepdi, எப்படி',
    act: 'record, backup, eduka, share pdf, steps, step by step, add, change, delete, remove, edit, send, share, create, make, print, download, install, login, sign, setup, podrathu, podurathu, podanum, panrathu, panradhu, panna, pannanum, maathurathu, maathanum, anupurathu, anupanum, azhikanum, edukurathu, போடுறது, பண்றது, பண்ணணும், மாத்துறது, அனுப்புறது, போடணும், சேர்க்க',
    hello: 'chittu, சிட்டு, hello chittu, good after noon, gud morning, gm, குட் மார்னிங், ஹாய், hello, hi, hey, vanakkam, vanakam, good morning, good evening, good afternoon, good night, வணக்கம், ஹலோ',
    thanks: 'help ah irunchu, help ah irunthuchu, helped, tx, tnx, thx, thnx, thanku, thankyou, nandringa, நன்றிப்பா, நன்றிங்க, தேங்க்ஸ், ரொம்ப தேங்க்ஸ், great, good job, useful, thanks, thank you, nandri, super, romba nandri, sema, நன்றி, சூப்பர்',
    whoru: 'who r u, who r you, what u can do, what can u do, what you can do, yaaru nee, yaar nee, neenga yaar, neenga yaaru, nee yaaru, நீங்க யாரு, நீங்க யார், நீ யாரு, யாரு நீ, unga peru, உங்க பேரு, who are you, your name, what can you do, nee yaar, nee yaaru, un peru, un per, unaku enna theriyum, நீ யார், உன் பெயர், உன் பேரு',
    howmuch: 'how much, how many, evlo, evalo, evvalavu, evalavu, yevlo, ethana, ethanai, eththanai, எவ்வளவு, எவ்ளோ, எத்தனை, எத்தன',
    // days
    p_before2: 'day before yesterday, munthanethu, mundhanethu, munthaneththu, munthanathu, mundhanaal, முந்தாநேத்து, முந்தாநாள், முந்தா நேத்து',
    p_all: 'till now, until now, so far, all time, till date, from the beginning, from start, ithuvaraikum, idhuvaraikum, ithuvarai, innaiku varaikum, innaiku varai, இதுவரைக்கும், இதுவரை, இன்னைக்கு வரைக்கும்',
    p_fy: 'financial year, finance year, fin year, fy, nithiyandu, nidhi aandu, நிதியாண்டு, நிதி ஆண்டு, நிதியாண்டுல, நிதியாண்டில்',
    p_ago: 'ago, back, earlier, munnadi, munnaadi, munadi, munna, முன்னாடி, முன்பு',
    p_since: 'since, from, between, starting, starting from, irundhu, irunthu, irundhe, la irundhu, lerndhu, lernthu, larundhu, irund, இருந்து, லேர்ந்து, லருந்து',
    p_to: 'to, till, until, upto, up to, varai, varaikum, varaikkum, naduvula, வரை, வரைக்கும், டூ',
    wd0: 'sunday, sun, nyayiru, nyaayiru, njayiru, ஞாயிறு, ஞாயித்துக்கிழமை, ஞாயிற்றுக்கிழமை', wd1: 'monday, mon, mondays, thingal, thingal kizhamai, thingakizhamai, திங்கள், திங்கட்கிழமை, திங்கக்கிழமை', wd2: 'tuesday, tue, tues, sevvai, sevvai kizhamai, செவ்வாய், செவ்வாய்க்கிழமை', wd3: 'wednesday, wed, budhan, pudhan, புதன், புதன்கிழமை', wd4: 'thursday, thu, thurs, viyazhan, vyazhan, viyala kizhamai, வியாழன், வியாழக்கிழமை', wd5: 'friday, fri, velli kizhamai, vellikizhamai, வெள்ளி, வெள்ளிக்கிழமை', wd6: 'saturday, sat, sani kizhamai, sanikizhamai, சனி, சனிக்கிழமை',
    p_today: 'today, todays, innaiku, innaikku, inniku, innikku, indru, inaiku, இன்று, இன்னைக்கு, இன்னிக்கு, இன்றைக்கு',
    p_yest: 'yesterday, netru, nethu, nethiku, neththu, நேற்று, நேத்து, நேத்திக்கு',
    p_after: 'day after tomorrow, naalai marunaal, naalanaiku, நாளை மறுநாள், நாளன்னைக்கு',
    p_tom: 'tomorrow, tomorow, naalai, naalaiku, naalaikku, nalaiku, nalaikku, naliku, நாளை, நாளைக்கு',
    p_week: 'vaarath*, வாரத்*, week, weeks, vaaram, varam, வாரம், வாரத்துல',
    p_month: 'மந்த், masat*, மாசத்*, month, months, mnth, mnths, mth, mths, maasathuku, monthly, maasam, masam, maadham, matham, maasathula, மாசம், மாதம், மாசத்துல',
    p_year: 'year, yearly, varusham, varudam, varusam, வருஷம், வருடம்',
    p_days: 'days, naal, நாள்',
    p_last: 'last, previous, past, recent, kadaisi, kadaisiya, கடைசி, கடைசியா, pona, kadantha, kadandha, poana, போன, கடந்த, சென்ற',
    p_this: 'this, intha, indha, இந்த',
    p_next: 'next, adutha, அடுத்த',
    m01: 'january, jan, ஜனவரி', m02: 'february, feb, பிப்ரவரி', m03: 'march, மார்ச்', m04: 'april, apr, ஏப்ரல்', m05: 'may month, in may, மே மாசம், மே மாதம்', m06: 'june, ஜூன்',
    m07: 'july, ஜூலை', m08: 'august, aug, ஆகஸ்ட்', m09: 'september, sep, sept, செப்டம்பர்', m10: 'october, oct, அக்டோபர்', m11: 'november, nov, நவம்பர்', m12: 'december, dec, டிசம்பர்',
    n1: 'first, mudhal, muthal, onnavathu, முதல்', n2: 'rendavadhu, rendaavathu, rendvathu, rednavathu, redavathu, second, rendavathu, irandavathu, ரெண்டாவது, இரண்டாவது', n3: 'third, moonavathu, மூணாவது, மூன்றாவது'
};

/** Words that carry nothing by themselves: they never look like a name. */
export const SMALL = `net quickly manager ovvoru each every ஒவ்வொரு மேனேஜர் pannu pannunga podu irukavanga together free nimisham irukkiyaa என்னென்ன aprm confirm added anyone everything including pogum podum padum pokum pogudhu போகும் போடும் படும் போடுற போடணும்னு office boss side morning evening kindly actually urgent urgently paathu pathu paakka mudiyuma moththam serthu serthuka file asked confirm complete completed goes going right working check pull up kekuren kekkuren kekalam kekkalam kanakku kanaku details detaila help venum summa doubt line status சார் அண்ணா கொஞ்சம் பாத்து சேர்த்து சொல்ல முடியுமா கணக்கு அவசரமா பக்கம் பக்கத்துல சைடு சைட்ல ஆபீஸ் ஆபீஸ்ல கேக்குறேன் கேக்குறாங்க இருந்து வணக்கம்னு a an the is are was were be been am do does did my our us your you it its he she they them his her that these those there here and or but if so then than as at on in of to for from by with about
please pls plz sir anna bro tell should condition show give me say see want need know what whats which will would can could has have had any all every each just only also now ok okay yes no not
enna ena yenna edhu ethu enga engae enge yenga ah aa la le il ku kku oda ota sollu sollunga solu kaatu kattu kaattu paaru paar parkanum venum vendum irundhu irunthu vara varaikum ellam ellaam mattum innum ippo ipo romba konjam ange inge antha andha nu dhaan than thaan um da pa ya kitta kita size mm inch my mela keela rendu onnu show list name done entha endha find search open today's we've varudha varuthu varuvangala expiring took gave found count date dates mudiyara mudiyum mudiyuthu mudiyudhu category wise percentage percent current kind kinds type via confirmed converted success used pottanga pannara pannaru pannanga vachirukavanga vachirukanga vachirukaru serndhuchu serndhathu irukar irukaru irukaanga katturadhuku kattanuma pazhasu above over than below under only details detail please their total whole full till single single overall between not still yet did done make made making put my mine i'm am going gone got go run ran much many lot really sir madam appa pa di dei hey list lists top five ten first new pudhusa pudhusu lam ellame laam apdiye apdi ippadi naduvula sidela side pakkam aaguthu aagudhu aagum aagi aana aanadhu iruka irukka irukkaa irukanga irukkaanga iruku irukka irukaa vandhurukka edutha eduthaanga eduthaaru eduthan nadandhadhu paathen pathen parthen poguthah pogudhu pogudha poguthu ivlo ivalo avlo avalo oda odichu odiruku odunuchu odudhu kidaikudhu nalla kudu kudunga kaminga kaaminga mattuma solli solren theriyuma teriyuma therinjikanum theriyanum
வகை வாரியா பழசு வேண்டிய வேண்டியது வேண்டியதும் கட்டிருக்கோம் போட்டிருக்கோம் போட்டதுல அளவு அளவுக்கு முடியுது முடியும் செல்லுபடியாகுதா வேலைக்கு பேமெண்ட் முதல்ல என்ன எந்த எது எங்க எங்கே காமி காமிங்க லிஸ்ட் வேற புதுசா ஒண்ணா மொத்த எல்லாமே இல்ல இல்லையா இருக்கா உள்ள உள்ளவங்க நிக்குது ஏறி ஆகுது ஆகும் ஓடுச்சு ஓடுற போகுது பண்ண பண்ணி வச்சிருக்கிறவங்க வச்சிருக்காங்க வந்திருக்காரா வந்திருக்கா எடுத்தாரு எடுத்தார் எடுத்தாங்க ஒரு சொல்லு சொல்லுங்க காட்டு பாரு வேணும் வேண்டும் எல்லாம் மட்டும் இன்னும் இப்போ இப்ப ரொம்ப கொஞ்சம் அந்த தான் ஒரு`;

/** Only Tanglish uses these letters-in-a-row: they tell Tanglish from English. */
export const TANGLISH = `enna ena yaar yaaru yaaruku yaarukku evlo evalo evvalavu evalavu yevlo ethana ethanai innaiku innaikku inniku netru nethu naalai naalaiku nalaiku intha indha pona kadantha maasam masam vaaram iruku irukku tharanum kudukanum kodukanum varanum panam kaasu kasu selavu
laabam labam baaki bakki kadan sambalam kooli meedhi meethi epdi eppadi enga vandhanga vanthanga vandhuchu vanthuchu vandhathu varavu aachu sollu sollunga kaatu vilai aagum adi nalla neram vanakkam nandri naan namma nama adutha kadaisi aalunga adhigam athigam jaasthi panna podanum pannanum
kaila kaiyil pottathu varala nee un`;
