// The plain ways of asking in Hindi, Kannada, Telugu and Malayalam, in their own letters and in English letters: Chittu is
// taught and examined with them (ask-train.mjs more, ask-exam.mjs more). One line = what is asked | own letters ; … | English letters ; … | the
// slots it may take (t = time, r = rig, p = village, a = limit) | the slot it always has.
const read = (t) => t.trim().split('\n').map((l) => l.split('|').map((x) => x.trim())).map(([id, own, eng, may = '', must = '']) => [id, own.split(';').map((x) => x.trim()), eng.split(';').map((x) => x.trim()), may, must]);
export const WHAT_MORE = {
    hi: read(`
work | कितने बोर ; कितने बोर हुए ; कितने फुट ड्रिल किया ; कुल कितने फुट | kitne bore ; kitne bore hue ; kitna foot drill kiya ; kul kitne foot | trp | t
got | कितना पैसा आया ; कलेक्शन कितना हुआ ; वसूली कितनी हुई | kitna paisa aaya ; collection kitna hua ; vasuli kitni hui | trp | t
spent | खर्चा कितना हुआ ; कितना खर्च हुआ ; कुल खर्चा | kharcha kitna hua ; kitna kharch hua ; kul kharcha | tr | t
profit | मुनाफा कितना हुआ ; प्रॉफिट कितना है ; कितना फायदा हुआ | munafa kitna hua ; profit kitna hai ; kitna fayda hua | tr | T
dieselused | कितना डीजल लगा ; डीजल का खर्चा कितना ; कितना डीजल डाला | kitna diesel laga ; diesel ka kharcha kitna ; kitna diesel dala | tr | t
pipesused | कितने पाइप लगे ; कितना पाइप इस्तेमाल हुआ | kitne pipe lage ; kitna pipe istemal hua | trp | t
due | किससे पैसे लेने हैं ; कितना बकाया है ; किसने पैसे नहीं दिए ; कितनी उधारी बाकी है | kisse paise lene hain ; kitna bakaya hai ; kisne paise nahi diye ; kitni udhari baki hai | pa |
topay | मुझे किसको पैसे देने हैं ; मुझे कितना देना है | mujhe kisko paise dene hain ; mujhe kitna dena hai | |
shops | दुकान का कितना देना है ; डीलर को कितना देना है | dukan ka kitna dena hai ; dealer ko kitna dena hai | |
diesel | कितना डीजल बचा है ; टैंक में कितना डीजल है ; डीजल कितना है | kitna diesel bacha hai ; tank me kitna diesel hai ; diesel kitna hai | r |
pipes | कितने पाइप बचे हैं ; पाइप का स्टॉक कितना है ; केसिंग पाइप कितने हैं | kitne pipe bache hain ; pipe ka stock kitna hai ; casing pipe kitne hain | r |
cash | हाथ में कितना कैश है ; कैश कितना है मेरे पास | haath me kitna cash hai ; mere paas kitna cash hai | |
booking | अगला बोर कहाँ है ; आगे की बुकिंग ; कौन सी बुकिंग है | agla bore kahan hai ; aage ki booking ; kaun si booking hai | p |
staff | कौन कौन आया ; हाजिरी ; कौन छुट्टी पर था | kaun kaun aaya ; hajiri ; kaun chutti par tha | t | t
depth | औसत गहराई कितनी है ; कितनी गहराई तक जाता है | ausat gehrai kitni hai ; kitni gehrai tak jata hai | p | p
quotes | कितने कोटेशन बाकी हैं ; कोटेशन की लिस्ट | kitne quotation baki hain ; quotation ki list | |
gst | जीएसटी कितना हुआ ; कुल जीएसटी | gst kitna hua ; kul gst | t | t
water | कितने बोर में पानी आया ; कितने बोर सूखे निकले | kitne bore me pani aaya ; kitne bore sukhe nikle | tr | t
topbore | सबसे बड़ा बिल कौन सा है ; सबसे गहरा बोर | sabse bada bill kaun sa hai ; sabse gehra bore | tr | t
topcust | सबसे अच्छा कस्टमर कौन है ; किस ग्राहक ने सबसे ज्यादा काम दिया | sabse accha customer kaun hai ; kis customer ne sabse zyada kaam diya | t |
operators | कौन सा ऑपरेटर सबसे ज्यादा ड्रिल करता है ; सबसे तेज ऑपरेटर | kaun sa operator sabse zyada drill karta hai ; sabse tez operator | t |
rigs | किस रिग ने सबसे ज्यादा ड्रिल किया ; किस रिग ने सबसे ज्यादा कमाया | kis rig ne sabse zyada drill kiya ; kis rig ne sabse zyada kamaya | t |
places | किस गाँव में सबसे ज्यादा बोर हुए | kis gaon me sabse zyada bore hue | t |
salary | स्टाफ को कितनी सैलरी देनी है ; तनख्वाह कितनी बाकी है | staff ko kitni salary deni hai ; tankhwah kitni baki hai | |
emi | ईएमआई कितनी देनी है ; अगली किस्त कब है | emi kitni deni hai ; agli kist kab hai | |
papers | इंश्योरेंस कब खत्म होगा ; फिटनेस कब तक है ; कौन से पेपर रिन्यू करने हैं | insurance kab khatam hoga ; fc kab tak hai ; kaun se paper renew karne hain | r |
price | 700 फुट का कितना लगेगा ; 700 फुट बोर का रेट | 700 foot ka kitna lagega ; 700 foot bore ka rate | |
compare | इस महीने और पिछले महीने की तुलना ; पिछले महीने से यह महीना कैसा है | is mahine aur pichle mahine ki tulna ; pichle mahine se yeh mahina kaisa hai | r |
why | मुनाफा कम क्यों है ; खर्चा ज्यादा क्यों हुआ | munafa kam kyu hai ; kharcha zyada kyu hua | r |
enough | कल के लिए डीजल काफी है क्या ; पाइप काफी हैं क्या | kal ke liye diesel kafi hai kya ; pipe kafi hain kya | |
bits | बिट का साइज कितना है ; बिट कितनी घिसी है | bit ka size kitna hai ; bit kitni ghisi hai | |
hammers | हैमर कितने फुट चला ; हैमर की लाइफ कितनी बची है | hammer kitne foot chala ; hammer ki life kitni bachi hai | |
stock | स्टॉक में क्या क्या है ; अभी स्टॉक कितना है | stock me kya kya hai ; abhi stock kitna hai | |
dieselrate | डीजल का रेट क्या है ; डीजल का भाव | diesel ka rate kya hai ; diesel ka bhav | |
average | एक फुट का खर्चा कितना आता है ; एक बोर पर कितना मुनाफा | ek foot ka kharcha kitna aata hai ; ek bore par kitna munafa | |
todo | आज क्या करना है ; आज जरूरी काम क्या है | aaj kya karna hai ; aaj zaruri kaam kya hai | |
lastbill | आखिरी बिल ; आखिरी बिल दिखाओ | aakhri bill ; aakhri bill dikhao | |
agents | एजेंट को कितना कमीशन देना है ; एजेंट कमीशन | agent ko kitna commission dena hai ; agent commission | |
customers | कुल कितने ग्राहक हैं ; कितने कस्टमर हैं मेरे | kul kitne grahak hain ; kitne customer hain mere | |
summary | आज का हाल कैसा है ; धंधा कैसा चल रहा है | aaj ka haal kaisa hai ; dhandha kaisa chal raha hai | |
panchang | आज शुभ समय कब है ; आज राहु काल कब है | aaj shubh samay kab hai ; aaj rahu kaal kab hai | |`),
    kn: read(`
work | ಎಷ್ಟು ಬೋರ್ ಆಯ್ತು ; ಎಷ್ಟು ಬೋರ್ ಹಾಕಿದ್ವಿ ; ಎಷ್ಟು ಅಡಿ ಕೊರೆದಿದ್ದೀವಿ ; ಒಟ್ಟು ಎಷ್ಟು ಅಡಿ | eshtu bore aaytu ; eshtu bore haakidvi ; eshtu adi koredidivi ; ottu eshtu adi | trp | t
got | ಎಷ್ಟು ದುಡ್ಡು ಬಂತು ; ಕಲೆಕ್ಷನ್ ಎಷ್ಟು ಆಯ್ತು ; ವಸೂಲಿ ಎಷ್ಟು | eshtu duddu bantu ; collection eshtu aaytu ; vasuli eshtu | trp | t
spent | ಖರ್ಚು ಎಷ್ಟಾಯ್ತು ; ಎಷ್ಟು ಖರ್ಚು ಆಯ್ತು ; ಒಟ್ಟು ಖರ್ಚು | kharchu eshtaytu ; eshtu kharchu aaytu ; ottu kharchu | tr | t
profit | ಲಾಭ ಎಷ್ಟು ; ಪ್ರಾಫಿಟ್ ಎಷ್ಟು ಆಯ್ತು ; ಎಷ್ಟು ಲಾಭ ಬಂತು | labha eshtu ; profit eshtu aaytu ; eshtu labha bantu | tr | T
dieselused | ಎಷ್ಟು ಡೀಸೆಲ್ ಹಾಕಿದ್ವಿ ; ಡೀಸೆಲ್ ಖರ್ಚು ಎಷ್ಟು ; ಎಷ್ಟು ಡೀಸೆಲ್ ಹೋಯ್ತು | eshtu diesel haakidvi ; diesel kharchu eshtu ; eshtu diesel hoytu | tr | t
pipesused | ಎಷ್ಟು ಪೈಪ್ ಹಾಕಿದ್ವಿ ; ಎಷ್ಟು ಪೈಪ್ ಬಳಸಿದ್ವಿ | eshtu pipe haakidvi ; eshtu pipe balasidvi | trp | t
due | ಯಾರು ದುಡ್ಡು ಕೊಡಬೇಕು ; ಬಾಕಿ ಎಷ್ಟು ಬರಬೇಕು ; ಯಾರಿಂದ ದುಡ್ಡು ಬರಬೇಕು ; ಎಷ್ಟು ಬಾಕಿ ಇದೆ | yaaru duddu kodabeku ; baaki eshtu barabeku ; yaarinda duddu barabeku ; eshtu baaki ide | pa |
topay | ನಾನು ಯಾರಿಗೆ ದುಡ್ಡು ಕೊಡಬೇಕು ; ನಾನು ಎಷ್ಟು ಕೊಡಬೇಕು | naanu yaarige duddu kodabeku ; naanu eshtu kodabeku | |
shops | ಅಂಗಡಿಗೆ ಎಷ್ಟು ಕೊಡಬೇಕು ; ಡೀಲರ್ ಗೆ ಎಷ್ಟು ಕೊಡಬೇಕು | angadige eshtu kodabeku ; dealer ge eshtu kodabeku | |
diesel | ಎಷ್ಟು ಡೀಸೆಲ್ ಉಳಿದಿದೆ ; ಟ್ಯಾಂಕ್ ನಲ್ಲಿ ಎಷ್ಟು ಡೀಸೆಲ್ ಇದೆ ; ಡೀಸೆಲ್ ಎಷ್ಟಿದೆ | eshtu diesel ulidide ; tank nalli eshtu diesel ide ; diesel eshtide | r |
pipes | ಎಷ್ಟು ಪೈಪ್ ಉಳಿದಿದೆ ; ಪೈಪ್ ಸ್ಟಾಕ್ ಎಷ್ಟಿದೆ ; ಕೇಸಿಂಗ್ ಪೈಪ್ ಎಷ್ಟಿದೆ | eshtu pipe ulidide ; pipe stock eshtide ; casing pipe eshtide | r |
cash | ಕೈಯಲ್ಲಿ ಎಷ್ಟು ಕ್ಯಾಶ್ ಇದೆ ; ನನ್ನ ಹತ್ರ ಎಷ್ಟು ಕ್ಯಾಶ್ ಇದೆ | kaiyalli eshtu cash ide ; nanna hatra eshtu cash ide | |
booking | ಮುಂದಿನ ಬೋರ್ ಎಲ್ಲಿ ; ಮುಂದಿನ ಬುಕಿಂಗ್ ; ಯಾವ ಬುಕಿಂಗ್ ಇದೆ | mundina bore elli ; mundina booking ; yaava booking ide | p |
staff | ಯಾರು ಯಾರು ಬಂದಿದ್ದಾರೆ ; ಹಾಜರಾತಿ ; ಯಾರು ರಜೆ | yaaru yaaru bandidare ; hajarati ; yaaru raje | t | t
depth | ಸರಾಸರಿ ಆಳ ಎಷ್ಟು ; ಎಷ್ಟು ಆಳ ಹೋಗುತ್ತೆ | sarasari aala eshtu ; eshtu aala hogutte | p | p
quotes | ಎಷ್ಟು ಕೊಟೇಶನ್ ಇದೆ ; ಕೊಟೇಶನ್ ಲಿಸ್ಟ್ | eshtu quotation ide ; quotation list kodi | |
gst | ಜಿಎಸ್‌ಟಿ ಎಷ್ಟು ಆಯ್ತು ; ಒಟ್ಟು ಜಿಎಸ್‌ಟಿ | gst eshtu aaytu ; ottu gst | t | t
water | ಎಷ್ಟು ಬೋರ್ ನಲ್ಲಿ ನೀರು ಬಂತು ; ಎಷ್ಟು ಬೋರ್ ಡ್ರೈ ಆಯ್ತು | eshtu bore nalli neeru bantu ; eshtu bore dry aaytu | tr | t
topbore | ದೊಡ್ಡ ಬಿಲ್ ಯಾವುದು ; ಅತಿ ಆಳವಾದ ಬೋರ್ ಯಾವುದು | dodda bill yaavudu ; ati aalavada bore yaavudu | tr | t
topcust | ಯಾವ ಕಸ್ಟಮರ್ ಜಾಸ್ತಿ ಕೆಲಸ ಕೊಟ್ಟಿದ್ದಾರೆ ; ಬೆಸ್ಟ್ ಕಸ್ಟಮರ್ ಯಾರು | yaava customer jaasti kelasa kottidare ; best customer yaaru | t |
operators | ಯಾವ ಆಪರೇಟರ್ ಜಾಸ್ತಿ ಡ್ರಿಲ್ ಮಾಡಿದ್ದಾರೆ ; ಫಾಸ್ಟ್ ಆಪರೇಟರ್ ಯಾರು | yaava operator jaasti drill madidare ; fast operator yaaru | t |
rigs | ಯಾವ ರಿಗ್ ಜಾಸ್ತಿ ಕೊರೆದಿದೆ ; ಯಾವ ರಿಗ್ ಜಾಸ್ತಿ ದುಡಿದಿದೆ | yaava rig jaasti koredide ; yaava rig jaasti dudidide | t |
places | ಯಾವ ಊರಲ್ಲಿ ಜಾಸ್ತಿ ಬೋರ್ ಆಗಿದೆ | yaava ooralli jaasti bore aagide | t |
salary | ಸ್ಟಾಫ್ ಗೆ ಎಷ್ಟು ಸಂಬಳ ಕೊಡಬೇಕು ; ಸಂಬಳ ಎಷ್ಟು ಬಾಕಿ ಇದೆ | staff ge eshtu sambala kodabeku ; sambala eshtu baaki ide | |
emi | ಇಎಂಐ ಎಷ್ಟು ಕಟ್ಟಬೇಕು ; ಮುಂದಿನ ಕಂತು ಯಾವಾಗ | emi eshtu kattabeku ; mundina kantu yaavaga | |
papers | ಇನ್ಶೂರೆನ್ಸ್ ಯಾವಾಗ ಮುಗಿಯುತ್ತೆ ; ಎಫ್‌ಸಿ ಯಾವಾಗ ಮುಗಿಯುತ್ತೆ ; ಯಾವ ಪೇಪರ್ ರಿನ್ಯೂ ಮಾಡಬೇಕು | insurance yaavaga mugiyutte ; fc yaavaga mugiyutte ; yaava paper renew madabeku | r |
price | 700 ಅಡಿಗೆ ಎಷ್ಟಾಗುತ್ತೆ ; 700 ಅಡಿ ಬೋರ್ ರೇಟ್ ಎಷ್ಟು | 700 adige eshtagutte ; 700 adi bore rate eshtu | |
compare | ಈ ತಿಂಗಳು ಹೋದ ತಿಂಗಳು ಹೋಲಿಸಿ ; ಹೋದ ತಿಂಗಳಿಗಿಂತ ಈ ತಿಂಗಳು ಹೇಗಿದೆ | ee tingalu hoda tingalu compare madi ; hoda tingaliginta ee tingalu hegide | r |
why | ಲಾಭ ಯಾಕೆ ಕಡಿಮೆ ; ಖರ್ಚು ಯಾಕೆ ಜಾಸ್ತಿ ಆಗಿದೆ | labha yaake kadime ; kharchu yaake jaasti aagide | r |
enough | ನಾಳೆಗೆ ಡೀಸೆಲ್ ಸಾಕಾಗುತ್ತಾ ; ಪೈಪ್ ಸಾಕಾ | naalege diesel saakagutta ; pipe saaka | |
bits | ಬಿಟ್ ಸೈಜ್ ಎಷ್ಟು ; ಬಿಟ್ ಎಷ್ಟು ಸವೆದಿದೆ | bit size eshtu ; bit eshtu savedide | |
hammers | ಹ್ಯಾಮರ್ ಎಷ್ಟು ಅಡಿ ಓಡಿದೆ ; ಹ್ಯಾಮರ್ ಲೈಫ್ ಎಷ್ಟಿದೆ | hammer eshtu adi odide ; hammer life eshtide | |
stock | ಸ್ಟಾಕ್ ನಲ್ಲಿ ಏನೇನಿದೆ ; ಈಗ ಸ್ಟಾಕ್ ಎಷ್ಟಿದೆ | stock nalli enenide ; eega stock eshtide | |
dieselrate | ಡೀಸೆಲ್ ರೇಟ್ ಎಷ್ಟು ; ಡೀಸೆಲ್ ಬೆಲೆ ಎಷ್ಟು | diesel rate eshtu ; diesel bele eshtu | |
average | ಒಂದು ಅಡಿಗೆ ಎಷ್ಟು ಖರ್ಚು ; ಒಂದು ಬೋರ್ ಗೆ ಎಷ್ಟು ಲಾಭ | ondu adige eshtu kharchu ; ondu bore ge eshtu labha | |
todo | ಇವತ್ತು ಏನು ಮಾಡಬೇಕು ; ಇವತ್ತು ಮುಖ್ಯ ಕೆಲಸ ಏನು | ivattu enu madabeku ; ivattu mukhya kelasa enu | |
lastbill | ಕೊನೆಯ ಬಿಲ್ ; ಕೊನೆಯ ಬಿಲ್ ತೋರಿಸಿ | koneya bill ; last bill torsi | |
agents | ಏಜೆಂಟ್ ಗೆ ಎಷ್ಟು ಕಮಿಷನ್ ಕೊಡಬೇಕು ; ಏಜೆಂಟ್ ಕಮಿಷನ್ | agent ge eshtu commission kodabeku ; agent commission eshtu | |
customers | ಒಟ್ಟು ಎಷ್ಟು ಕಸ್ಟಮರ್ ಇದ್ದಾರೆ ; ಎಷ್ಟು ಗ್ರಾಹಕರು ಇದ್ದಾರೆ | ottu eshtu customer idare ; eshtu grahakaru idare | |
summary | ಇವತ್ತು ಹೇಗಿದೆ ; ಬಿಸಿನೆಸ್ ಹೇಗೆ ನಡೀತಿದೆ | ivattu hegide ; business hege naditide | |
panchang | ಇವತ್ತು ಒಳ್ಳೆ ಸಮಯ ಯಾವಾಗ ; ಇವತ್ತು ರಾಹುಕಾಲ ಯಾವಾಗ | ivattu olle samaya yaavaga ; ivattu rahukala yaavaga | |`),
    te: read(`
work | ఎన్ని బోర్లు వేశాం ; ఎన్ని బోర్లు అయ్యాయి ; ఎన్ని అడుగులు డ్రిల్ చేశాం ; మొత్తం ఎన్ని అడుగులు | enni borlu vesam ; enni borlu ayyayi ; enni adugulu drill chesam ; motham enni adugulu | trp | t
got | ఎంత డబ్బు వచ్చింది ; కలెక్షన్ ఎంత అయింది ; ఎంత వసూలైంది | entha dabbu vachindi ; collection entha ayindi ; entha vasulaindi | trp | t
spent | ఖర్చు ఎంత అయింది ; ఎంత ఖర్చైంది ; మొత్తం ఖర్చు | kharchu entha ayindi ; entha kharchaindi ; motham kharchu | tr | t
profit | లాభం ఎంత ; ప్రాఫిట్ ఎంత వచ్చింది ; ఎంత లాభం వచ్చింది | labham entha ; profit entha vachindi ; entha labham vachindi | tr | T
dieselused | ఎంత డీజిల్ పోసాం ; డీజిల్ ఖర్చు ఎంత ; ఎంత డీజిల్ వాడాం | entha diesel posam ; diesel kharchu entha ; entha diesel vadam | tr | t
pipesused | ఎన్ని పైపులు వాడాం ; ఎన్ని పైపులు వేశాం | enni pipelu vadam ; enni pipelu vesam | trp | t
due | ఎవరు డబ్బులు ఇవ్వాలి ; బాకీ ఎంత రావాలి ; ఎవరి దగ్గర నుంచి డబ్బులు రావాలి ; ఎంత బాకీ ఉంది | evaru dabbulu ivvali ; baaki entha ravali ; evari daggara nunchi dabbulu ravali ; entha baaki undi | pa |
topay | నేను ఎవరికి డబ్బులు ఇవ్వాలి ; నేను ఎంత కట్టాలి | nenu evariki dabbulu ivvali ; nenu entha kattali | |
shops | షాపుకి ఎంత ఇవ్వాలి ; డీలర్ కి ఎంత ఇవ్వాలి | shop ki entha ivvali ; dealer ki entha ivvali | |
diesel | ఎంత డీజిల్ మిగిలింది ; ట్యాంకులో ఎంత డీజిల్ ఉంది ; డీజిల్ ఎంత ఉంది | entha diesel migilindi ; tank lo entha diesel undi ; diesel entha undi | r |
pipes | ఎన్ని పైపులు మిగిలాయి ; పైపుల స్టాక్ ఎంత ఉంది ; కేసింగ్ పైపులు ఎన్ని ఉన్నాయి | enni pipelu migilayi ; pipe stock entha undi ; casing pipelu enni unnayi | r |
cash | చేతిలో ఎంత క్యాష్ ఉంది ; నా దగ్గర ఎంత క్యాష్ ఉంది | chethilo entha cash undi ; naa daggara entha cash undi | |
booking | తర్వాత బోర్ ఎక్కడ ; తర్వాతి బుకింగ్స్ ; ఏ బుకింగ్స్ ఉన్నాయి | tarvata bore ekkada ; tarvati bookings ; ye bookings unnayi | p |
staff | ఎవరెవరు వచ్చారు ; హాజరు ; ఎవరు సెలవులో ఉన్నారు | evarevaru vacharu ; hajaru ; evaru selavulo unnaru | t | t
depth | సగటు లోతు ఎంత ; ఎంత లోతు వెళ్తుంది | sagatu lothu entha ; entha lothu velthundi | p | p
quotes | ఎన్ని కొటేషన్లు ఉన్నాయి ; కొటేషన్ లిస్ట్ | enni quotationlu unnayi ; quotation list chupinchu | |
gst | జీఎస్టీ ఎంత అయింది ; మొత్తం జీఎస్టీ | gst entha ayindi ; motham gst entha | t | t
water | ఎన్ని బోర్లలో నీళ్లు పడ్డాయి ; ఎన్ని బోర్లు డ్రై అయ్యాయి | enni borlalo neellu paddayi ; enni borlu dry ayyayi | tr | t
topbore | పెద్ద బిల్లు ఏది ; అన్నిటికంటే లోతైన బోర్ ఏది | pedda bill edi ; annitikante lothaina bore edi | tr | t
topcust | ఏ కస్టమర్ ఎక్కువ పని ఇచ్చారు ; బెస్ట్ కస్టమర్ ఎవరు | ye customer ekkuva pani icharu ; best customer evaru | t |
operators | ఏ ఆపరేటర్ ఎక్కువ డ్రిల్ చేశాడు ; ఫాస్ట్ ఆపరేటర్ ఎవరు | ye operator ekkuva drill chesadu ; fast operator evaru | t |
rigs | ఏ రిగ్ ఎక్కువ డ్రిల్ చేసింది ; ఏ రిగ్ ఎక్కువ సంపాదించింది | ye rig ekkuva drill chesindi ; ye rig ekkuva sampadinchindi | t |
places | ఏ ఊర్లో ఎక్కువ బోర్లు వేశాం | ye oorlo ekkuva borlu vesam | t |
salary | స్టాఫ్ కి ఎంత జీతం ఇవ్వాలి ; జీతం ఎంత బాకీ ఉంది | staff ki entha jeetham ivvali ; jeetham entha baaki undi | |
emi | ఈఎంఐ ఎంత కట్టాలి ; తర్వాతి వాయిదా ఎప్పుడు | emi entha kattali ; tarvati vayida eppudu | |
papers | ఇన్సూరెన్స్ ఎప్పుడు అయిపోతుంది ; ఎఫ్‌సీ ఎప్పుడు ముగుస్తుంది ; ఏ పేపర్లు రెన్యూ చేయాలి | insurance eppudu ayipothundi ; fc eppudu mugusthundi ; ye papers renew cheyali | r |
price | 700 అడుగులకి ఎంత అవుతుంది ; 700 అడుగుల బోర్ రేట్ ఎంత | 700 adugulaki entha avuthundi ; 700 adugula bore rate entha | |
compare | ఈ నెల గత నెల పోల్చి చెప్పు ; గత నెల కంటే ఈ నెల ఎలా ఉంది | ee nela gatha nela compare chey ; gatha nela kante ee nela ela undi | r |
why | లాభం ఎందుకు తక్కువ ; ఖర్చు ఎందుకు ఎక్కువ అయింది | labham enduku thakkuva ; kharchu enduku ekkuva ayindi | r |
enough | రేపటికి డీజిల్ సరిపోతుందా ; పైపులు సరిపోతాయా | repatiki diesel saripothunda ; pipelu saripothaya | |
bits | బిట్ సైజ్ ఎంత ; బిట్ ఎంత అరిగింది | bit size entha ; bit entha arigindi | |
hammers | హ్యామర్ ఎన్ని అడుగులు నడిచింది ; హ్యామర్ లైఫ్ ఎంత ఉంది | hammer enni adugulu nadichindi ; hammer life entha undi | |
stock | స్టాక్ లో ఏమేమి ఉన్నాయి ; ఇప్పుడు స్టాక్ ఎంత ఉంది | stock lo ememi unnayi ; ippudu stock entha undi | |
dieselrate | డీజిల్ రేట్ ఎంత ; డీజిల్ ధర ఎంత | diesel rate entha ; diesel dhara entha | |
average | ఒక అడుగుకి ఎంత ఖర్చు ; ఒక బోర్ కి ఎంత లాభం | oka aduguki entha kharchu ; oka bore ki entha labham | |
todo | ఈ రోజు ఏం చేయాలి ; ఈ రోజు ముఖ్యమైన పని ఏంటి | ee roju em cheyali ; ee roju mukhyamaina pani enti | |
lastbill | చివరి బిల్లు ; చివరి బిల్లు చూపించు | chivari bill ; last bill chupinchu | |
agents | ఏజెంట్ కి ఎంత కమిషన్ ఇవ్వాలి ; ఏజెంట్ కమిషన్ | agent ki entha commission ivvali ; agent commission entha | |
customers | మొత్తం ఎంతమంది కస్టమర్లు ఉన్నారు ; ఎంతమంది కస్టమర్లు | motham enthamandi customers unnaru ; enthamandi customerlu | |
summary | ఈ రోజు ఎలా ఉంది ; బిజినెస్ ఎలా నడుస్తోంది | ee roju ela undi ; business ela nadustondi | |
panchang | ఈ రోజు మంచి సమయం ఎప్పుడు ; ఈ రోజు రాహుకాలం ఎప్పుడు | ee roju manchi samayam eppudu ; ee roju rahukalam eppudu | |`),
    ml: read(`
work | എത്ര ബോർ അടിച്ചു ; എത്ര ബോർ ആയി ; എത്ര അടി ഡ്രിൽ ചെയ്തു ; ആകെ എത്ര അടി | ethra bore adichu ; ethra bore aayi ; ethra adi drill cheythu ; aake ethra adi | trp | t
got | എത്ര പൈസ കിട്ടി ; കളക്ഷൻ എത്രയായി ; എത്ര പണം വന്നു | ethra paisa kitti ; collection ethrayayi ; ethra panam vannu | trp | t
spent | ചെലവ് എത്രയായി ; എത്ര ചെലവായി ; ആകെ ചെലവ് | chelavu ethrayayi ; ethra chelavayi ; aake chelavu ethra | tr | t
profit | ലാഭം എത്ര ; പ്രോഫിറ്റ് എത്രയായി ; എത്ര ലാഭം കിട്ടി | labham ethra ; profit ethrayayi ; ethra labham kitti | tr | T
dieselused | എത്ര ഡീസൽ അടിച്ചു ; ഡീസൽ ചെലവ് എത്ര ; എത്ര ഡീസൽ ഉപയോഗിച്ചു | ethra diesel adichu ; diesel chelavu ethra ; ethra diesel upayogichu | tr | t
pipesused | എത്ര പൈപ്പ് ഉപയോഗിച്ചു ; എത്ര പൈപ്പ് ഇട്ടു | ethra pipe upayogichu ; ethra pipe ittu | trp | t
due | ആരാണ് പണം തരാനുള്ളത് ; എത്ര ബാക്കി കിട്ടാനുണ്ട് ; ആരിൽ നിന്ന് പൈസ കിട്ടാനുണ്ട് ; എത്ര കുടിശ്ശികയുണ്ട് | aaraanu panam tharanullathu ; ethra baakki kittanundu ; aaril ninnu paisa kittanundu ; ethra kudishika undu | pa |
topay | ഞാൻ ആർക്കൊക്കെ പണം കൊടുക്കണം ; ഞാൻ എത്ര കൊടുക്കണം | njan aarkokke panam kodukkanam ; njan ethra kodukkanam | |
shops | കടയിൽ എത്ര കൊടുക്കണം ; ഡീലർക്ക് എത്ര കൊടുക്കണം | kadayil ethra kodukkanam ; dealerkku ethra kodukkanam | |
diesel | എത്ര ഡീസൽ ബാക്കിയുണ്ട് ; ടാങ്കിൽ എത്ര ഡീസൽ ഉണ്ട് ; ഡീസൽ എത്രയുണ്ട് | ethra diesel baakkiyundu ; tankil ethra diesel undu ; diesel ethrayundu | r |
pipes | എത്ര പൈപ്പ് ബാക്കിയുണ്ട് ; പൈപ്പ് സ്റ്റോക്ക് എത്രയുണ്ട് ; കേസിംഗ് പൈപ്പ് എത്രയുണ്ട് | ethra pipe baakkiyundu ; pipe stock ethrayundu ; casing pipe ethrayundu | r |
cash | കയ്യിൽ എത്ര ക്യാഷ് ഉണ്ട് ; എന്റെ കയ്യിൽ എത്ര ക്യാഷ് ഉണ്ട് | kayyil ethra cash undu ; ente kayyil ethra cash undu | |
booking | അടുത്ത ബോർ എവിടെയാണ് ; അടുത്ത ബുക്കിംഗ് ; ഏതൊക്കെ ബുക്കിംഗ് ഉണ്ട് | adutha bore evideyanu ; adutha booking ethokke ; ethokke booking undu | p |
staff | ആരൊക്കെ വന്നു ; ഹാജർ ; ആരാണ് ലീവ് | aarokke vannu ; hajar ; aaraanu leave | t | t
depth | ശരാശരി ആഴം എത്ര ; എത്ര ആഴം പോകും | sharashari aazham ethra ; ethra aazham pokum | p | p
quotes | എത്ര ക്വട്ടേഷൻ ഉണ്ട് ; ക്വട്ടേഷൻ ലിസ്റ്റ് | ethra quotation undu ; quotation list kaanikku | |
gst | ജിഎസ്ടി എത്രയായി ; ആകെ ജിഎസ്ടി | gst ethrayayi ; aake gst ethra | t | t
water | എത്ര ബോറിൽ വെള്ളം കിട്ടി ; എത്ര ബോർ ഡ്രൈ ആയി | ethra boril vellam kitti ; ethra bore dry aayi | tr | t
topbore | ഏറ്റവും വലിയ ബിൽ ഏതാണ് ; ഏറ്റവും ആഴമുള്ള ബോർ | ettavum valiya bill ethanu ; ettavum aazhamulla bore | tr | t
topcust | ഏത് കസ്റ്റമർ ആണ് കൂടുതൽ പണി തന്നത് ; ബെസ്റ്റ് കസ്റ്റമർ ആരാണ് | ethu customer aanu kooduthal pani thannathu ; best customer aaraanu | t |
operators | ഏത് ഓപ്പറേറ്റർ ആണ് കൂടുതൽ ഡ്രിൽ ചെയ്തത് ; ഫാസ്റ്റ് ഓപ്പറേറ്റർ ആരാണ് | ethu operator aanu kooduthal drill cheythathu ; fast operator aaraanu | t |
rigs | ഏത് റിഗ് ആണ് കൂടുതൽ അടിച്ചത് ; ഏത് റിഗ് ആണ് കൂടുതൽ സമ്പാദിച്ചത് | ethu rig aanu kooduthal adichathu ; ethu rig aanu kooduthal sambadichathu | t |
places | ഏത് സ്ഥലത്താണ് കൂടുതൽ ബോർ അടിച്ചത് | ethu sthalathanu kooduthal bore adichathu | t |
salary | സ്റ്റാഫിന് എത്ര ശമ്പളം കൊടുക്കണം ; ശമ്പളം എത്ര ബാക്കിയുണ്ട് | staffinu ethra shambalam kodukkanam ; shambalam ethra baakkiyundu | |
emi | ഇഎംഐ എത്ര അടയ്ക്കണം ; അടുത്ത അടവ് എപ്പോഴാണ് | emi ethra adakkanam ; adutha adavu eppozhanu | |
papers | ഇൻഷുറൻസ് എപ്പോൾ തീരും ; എഫ്‌സി എപ്പോൾ തീരും ; ഏത് പേപ്പർ പുതുക്കണം | insurance eppol theerum ; fc eppol theerum ; ethu paper puthukkanam | r |
price | 700 അടിക്ക് എത്രയാകും ; 700 അടി ബോറിന് എത്ര രൂപ | 700 adikku ethrayakum ; 700 adi borinu ethra roopa | |
compare | ഈ മാസവും കഴിഞ്ഞ മാസവും താരതമ്യം ; കഴിഞ്ഞ മാസത്തേക്കാൾ ഈ മാസം എങ്ങനെയുണ്ട് | ee masavum kazhinja masavum compare cheyyu ; kazhinja masathekkal ee masam engane undu | r |
why | ലാഭം എന്താ കുറവ് ; ചെലവ് എന്തുകൊണ്ട് കൂടി | labham enthukondu kuravu ; chelavu enthukondu koodi | r |
enough | നാളത്തേക്ക് ഡീസൽ മതിയാകുമോ ; പൈപ്പ് മതിയോ | naalathekku diesel mathiyakumo ; pipe mathiyo | |
bits | ബിറ്റ് സൈസ് എത്ര ; ബിറ്റ് എത്ര തേഞ്ഞു | bit size ethra ; bit ethra thenju | |
hammers | ഹാമർ എത്ര അടി ഓടി ; ഹാമർ ലൈഫ് എത്രയുണ്ട് | hammer ethra adi odi ; hammer life ethrayundu | |
stock | സ്റ്റോക്കിൽ എന്തൊക്കെയുണ്ട് ; ഇപ്പോൾ സ്റ്റോക്ക് എത്രയുണ്ട് | stockil enthokkeyundu ; ippol stock ethrayundu | |
dieselrate | ഡീസൽ റേറ്റ് എത്ര ; ഡീസലിന്റെ വില എത്ര | diesel rate ethrayanu ; dieselinte vila ethra | |
average | ഒരു അടിക്ക് എത്ര ചെലവ് ; ഒരു ബോറിന് എത്ര ലാഭം | oru adikku ethra chelavu ; oru borinu ethra labham | |
todo | ഇന്ന് എന്ത് ചെയ്യണം ; ഇന്ന് പ്രധാന കാര്യം എന്താണ് | innu enthu cheyyanam ; innu pradhana karyam enthanu | |
lastbill | അവസാനത്തെ ബിൽ ; അവസാനത്തെ ബിൽ കാണിക്കൂ | avasanathe bill ; last bill kaanikku | |
agents | ഏജന്റിന് എത്ര കമ്മീഷൻ കൊടുക്കണം ; ഏജന്റ് കമ്മീഷൻ | agentinu ethra commission kodukkanam ; agent commission ethra | |
customers | ആകെ എത്ര കസ്റ്റമർ ഉണ്ട് ; എത്ര കസ്റ്റമേഴ്സ് ഉണ്ട് | aake ethra customer undu ; ethra customers undu | |
summary | ഇന്ന് എങ്ങനെയുണ്ട് ; ബിസിനസ് എങ്ങനെ പോകുന്നു | innu enganeyundu ; business engane pokunnu | |
panchang | ഇന്ന് നല്ല സമയം എപ്പോഴാണ് ; ഇന്ന് രാഹുകാലം എപ്പോഴാണ് | innu nalla samayam eppozhanu ; innu rahukalam eppozhanu | |`)
};

// The parts of the exam (ask-exam.mjs more), each in own letters and in English letters. time: in the order of TIME there.
const two = (t) => t.trim().split('\n').map((l) => l.split('|').map((x) => x.split(';').map((y) => y.trim())));
export const PARTS_MORE = {
    hi: { time: two(`आज | aaj
कल | kal
परसों | parso
इस महीने ; इस महीने में | is mahine ; is mahine me
पिछले महीने ; पिछले महीने में | pichle mahine ; pichhle mahine me
इस हफ्ते | is hafte
पिछले हफ्ते | pichle hafte
पिछले 3 महीने में ; पिछले 3 महीनों में | pichle 3 mahine me ; pichle teen mahine me
पिछले 10 दिन में | pichle 10 din me
नवंबर में | november me
अक्टूबर में | october me
नवंबर से | november se
इस साल | is saal
इस वित्त वर्ष में | is financial year me
5 दिसंबर से 12 दिसंबर तक | 5 december se 12 december tak
सोमवार को | somvar ko
शुक्रवार को | shukravar ko
15 दिसंबर को | 15 december ko
20/12/2026 को | 20/12/2026 ko`), rig: two(`रिग 1 | rig 1
रिग 2 ; रिग 2 का | rig 2 ; rig 2 ka
दूसरे रिग | dusre rig`), village: two(`आत्तूर में | attur me
सेलम में | salem me
नामक्कल में | namakkal me
रासीपुरम में | rasipuram me`), limit: two(`50000 से ज्यादा ; 50000 से ऊपर | 50000 se zyada ; 50000 se upar
90 दिन से ज्यादा | 90 din se zyada
1 लाख से ज्यादा | 1 lakh se upar
20000 से कम | 20000 se kam`), before: two(`; ; ; भाई ; चिट्टू | ; ; ; bhai ; chittu ; sir`)[0], after: two(`; ; ; बताओ ; दिखाओ ; बता दो | ; ; ; batao ; dikhao ; bata do`)[0] },
    kn: { time: two(`ಇವತ್ತು ; ಇಂದು | ivattu ; indu
ನಿನ್ನೆ | ninne
ಮೊನ್ನೆ | monne
ಈ ತಿಂಗಳು ; ಈ ತಿಂಗಳಲ್ಲಿ | ee tingalu ; ee tingalalli
ಹೋದ ತಿಂಗಳು ; ಕಳೆದ ತಿಂಗಳು | hoda tingalu ; kaleda tingalu
ಈ ವಾರ | ee vaara
ಹೋದ ವಾರ ; ಕಳೆದ ವಾರ | hoda vaara ; kaleda vaara
ಕಳೆದ 3 ತಿಂಗಳು ; ಕಳೆದ 3 ತಿಂಗಳಲ್ಲಿ | kaleda 3 tingalu ; kaleda 3 tingalalli
ಕಳೆದ 10 ದಿನ | kaleda 10 dina
ನವೆಂಬರ್ ನಲ್ಲಿ | november nalli
ಅಕ್ಟೋಬರ್ ನಲ್ಲಿ | october nalli
ನವೆಂಬರ್ ನಿಂದ | november ninda
ಈ ವರ್ಷ | ee varsha
ಈ ಹಣಕಾಸು ವರ್ಷ | ee financial year
5 ಡಿಸೆಂಬರ್ ನಿಂದ 12 ಡಿಸೆಂಬರ್ ವರೆಗೆ | 5 december ninda 12 december varege
ಸೋಮವಾರ | somavara
ಶುಕ್ರವಾರ | shukravara
15 ಡಿಸೆಂಬರ್ | 15 december ge
20/12/2026 | 20/12/2026 ge`), rig: two(`ರಿಗ್ 1 | rig 1
ರಿಗ್ 2 ; ರಿಗ್ 2 ರ | rig 2 ; rig 2 ra
ಎರಡನೇ ರಿಗ್ | eradane rig`), village: two(`ಆತ್ತೂರು ನಲ್ಲಿ | attur nalli
ಸೇಲಂ ನಲ್ಲಿ | salem nalli
ನಾಮಕ್ಕಲ್ ನಲ್ಲಿ | namakkal nalli
ರಾಸಿಪುರಂ ನಲ್ಲಿ | rasipuram nalli`), limit: two(`50000 ಕ್ಕಿಂತ ಜಾಸ್ತಿ ; 50000 ಮೇಲೆ | 50000 kinta jasti ; 50000 mele
90 ದಿನಕ್ಕಿಂತ ಜಾಸ್ತಿ | 90 dina kinta jasti
1 ಲಕ್ಷ ಮೇಲೆ | 1 laksha mele
20000 ಕ್ಕಿಂತ ಕಡಿಮೆ | 20000 kinta kadime`), before: two(`; ; ; ಅಣ್ಣ ; ಚಿಟ್ಟು | ; ; ; anna ; chittu ; sir`)[0], after: two(`; ; ; ಹೇಳಿ ; ತೋರಿಸಿ | ; ; ; heli ; torisi ; helu`)[0] },
    te: { time: two(`ఈ రోజు ; ఈరోజు | ee roju ; eeroju
నిన్న | ninna
మొన్న | monna
ఈ నెల ; ఈ నెలలో | ee nela ; ee nelalo
పోయిన నెల ; గత నెల ; గత నెలలో | poyina nela ; gatha nela
ఈ వారం | ee varam
పోయిన వారం ; గత వారం | poyina varam ; gatha varam
గత 3 నెలల్లో ; గత మూడు నెలల్లో | gatha 3 nelallo
గత 10 రోజుల్లో | gatha 10 rojullo
నవంబర్ లో | november lo
అక్టోబర్ లో | october lo
నవంబర్ నుండి ; నవంబర్ నుంచి | november nundi ; november nunchi
ఈ సంవత్సరం ; ఈ ఏడాది | ee samvatsaram ; ee edadi
ఈ ఆర్థిక సంవత్సరం | ee financial year
5 డిసెంబర్ నుండి 12 డిసెంబర్ వరకు | 5 december nundi 12 december varaku
సోమవారం | somavaram
శుక్రవారం | shukravaram
15 డిసెంబర్ న | 15 december na
20/12/2026 న | 20/12/2026 na`), rig: two(`రిగ్ 1 | rig 1
రిగ్ 2 | rig 2
రెండో రిగ్ | rendo rig`), village: two(`ఆత్తూర్ లో | attur lo
సేలం లో | salem lo
నామక్కల్ లో | namakkal lo
రాసిపురం లో | rasipuram lo`), limit: two(`50000 కంటే ఎక్కువ ; 50000 పైన | 50000 kante ekkuva ; 50000 paina
90 రోజుల కంటే ఎక్కువ | 90 rojula kante ekkuva
1 లక్ష పైన | 1 laksha paina
20000 కంటే తక్కువ | 20000 kante takkuva`), before: two(`; ; ; అన్నా ; చిట్టు | ; ; ; anna ; chittu ; sir`)[0], after: two(`; ; ; చెప్పు ; చూపించు ; చెప్పండి | ; ; ; cheppu ; chupinchu ; cheppandi`)[0] },
    ml: { time: two(`ഇന്ന് | innu
ഇന്നലെ | innale
മിനിഞ്ഞാന്ന് | mininjannu
ഈ മാസം ; ഈ മാസത്തെ | ee masam ; ee maasam
കഴിഞ്ഞ മാസം ; കഴിഞ്ഞ മാസത്തെ | kazhinja masam ; kazhinja maasam
ഈ ആഴ്ച | ee aazhcha
കഴിഞ്ഞ ആഴ്ച | kazhinja aazhcha
കഴിഞ്ഞ 3 മാസം ; കഴിഞ്ഞ മൂന്ന് മാസം | kazhinja 3 masam
കഴിഞ്ഞ 10 ദിവസം | kazhinja 10 divasam
നവംബറിൽ ; നവംബർ മാസം | novemberil
ഒക്ടോബറിൽ | octoberil
നവംബർ മുതൽ | november muthal
ഈ വർഷം ; ഈ കൊല്ലം | ee varsham ; ee kollam
ഈ സാമ്പത്തിക വർഷം | ee financial year
5 ഡിസംബർ മുതൽ 12 ഡിസംബർ വരെ | 5 december muthal 12 december vare
തിങ്കളാഴ്ച | thinkalazhcha
വെള്ളിയാഴ്ച | velliyazhcha
15 ഡിസംബറിന് | 15 december nu
20/12/2026 ന് | 20/12/2026 nu`), rig: two(`റിഗ് 1 | rig 1
റിഗ് 2 ; റിഗ് 2 ൽ | rig 2 ; rig 2 il
രണ്ടാമത്തെ റിഗ് | randamathe rig`), village: two(`ആത്തൂരിൽ | attur il
സേലത്ത് ; സേലത്തിൽ | salem il
നാമക്കലിൽ | namakkal il
രാസിപുരത്ത് | rasipuram il`), limit: two(`50000 ൽ കൂടുതൽ ; 50000 ന് മുകളിൽ | 50000 il kooduthal ; 50000 nu mukalil
90 ദിവസത്തിൽ കൂടുതൽ | 90 divasathil kooduthal
1 ലക്ഷത്തിന് മുകളിൽ | 1 lakshathinu mukalil
20000 ൽ താഴെ | 20000 il thazhe`), before: two(`; ; ; ചേട്ടാ ; ചിട്ടു | ; ; ; chetta ; chittu ; sir`)[0], after: two(`; ; ; പറയൂ ; കാണിക്കൂ | ; ; ; parayu ; kanikku ; para`)[0] }
};
