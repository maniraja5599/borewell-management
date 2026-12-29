// The made-up business that Ask DrillRig is taught and examined with (ask-train.mjs, ask-exam.mjs, tests/askTrain.test.js).
const P = (name, kind, place = '') => ({ name, kind, place, id: name });
export const know = {
    today: '2026-12-29', rigs: [{ id: 'a', name: 'Rig 1' }, { id: 'b', name: 'Rig 2' }], places: ['Attur', 'Rasipuram', 'Namakkal', 'Salem'].map((name) => ({ name })), kinds: ['Spares', 'Food', 'Bike', 'Service'].map((name) => ({ name })),
    people: [P('Murugan', 'customer', 'Attur'), P('Ravi Kumar', 'customer', 'Salem'), P('Muthusamy', 'customer', 'Rasipuram'), P('Selvam', 'staff', 'Rig 1'), P('Kannan', 'staff', 'Rig 2'), P('Lakshmi Traders', 'dealer', 'Namakkal')]
};
// what is asked: [id, en, tl, ta, slots it may take: t = time, r = rig, p = village]
export const WHAT = [
    ['work', ['how many bores', 'bores', 'total feet drilled', 'how many feet'], ['evlo bore', 'ethana bore pottom', 'evlo adi pottom', 'bore count'], ['எத்தனை போர்', 'எவ்வளவு அடி போட்டோம்', 'எத்தனை போர் போட்டோம்'], 'trp', 't'],
    ['got', ['collection', 'money received', 'how much money came', 'total collection'], ['evlo panam vandhuchu', 'collection evlo', 'vasool evlo', 'evlo collection aachu'], ['எவ்வளவு பணம் வந்துச்சு', 'வசூல் எவ்வளவு', 'கலெக்ஷன் எவ்வளவு'], 'trp', 't'],
    ['spent', ['expenses', 'total expense', 'how much did we spend'], ['selavu evlo', 'evlo selavu aachu', 'total selavu'], ['செலவு எவ்வளவு', 'மொத்த செலவு எவ்வளவு', 'எவ்வளவு செலவாச்சு'], 'tr', 't'],
    ['profit', ['profit', 'net profit', 'how much profit'], ['laabam evlo', 'profit evlo', 'evlo labam'], ['லாபம் எவ்வளவு', 'எவ்வளவு லாபம்'], 'tr', 'T'],
    ['dieselused', ['diesel used', 'how much diesel was used', 'diesel expense'], ['diesel evlo pottom', 'diesel selavu evlo', 'evlo diesel pochu'], ['டீசல் எவ்வளவு போட்டோம்', 'டீசல் செலவு எவ்வளவு'], 'tr', 't'],
    ['pipesused', ['pipes used', 'casing pipes used'], ['pipe evlo use aachu', 'casing evlo pochu'], ['பைப் எவ்வளவு போச்சு', 'கேசிங் எவ்வளவு போச்சு'], 'trp', 't'],
    ['due', ['who has to pay', 'pending dues', 'customer dues'], ['yaar panam tharanum', 'baaki evlo', 'evlo baki varanum'], ['யார் பணம் தரணும்', 'பாக்கி எவ்வளவு', 'எவ்வளவு பாக்கி வரணும்'], 'pa', ''],
    ['diesel', ['diesel left', 'how much diesel is left', 'diesel balance'], ['diesel evlo iruku', 'tank la diesel evlo iruku', 'diesel balance evlo'], ['டீசல் எவ்வளவு இருக்கு', 'டேங்க்ல எவ்வளவு டீசல் இருக்கு'], 'r', ''],
    ['pipes', ['pipe stock', 'casing pipes left', 'pipes left'], ['pipe evlo iruku', 'casing stock evlo', 'pipe stock evlo iruku'], ['பைப் எவ்வளவு இருக்கு', 'கேசிங் பைப் எவ்வளவு இருக்கு'], 'r', ''],
    ['cash', ['cash in hand'], ['kaila evlo cash iruku', 'cash in hand evlo'], ['கையில எவ்வளவு காசு இருக்கு', 'கையில எவ்வளவு கேஷ் இருக்கு'], '', ''],
    ['booking', ['next bookings', 'bookings'], ['adutha bore enga', 'booking enna iruku'], ['அடுத்த போர் எங்க', 'புக்கிங் என்ன இருக்கு'], 'p', ''],
    ['staff', ['who came', 'attendance'], ['yaar vandhanga', 'attendance'], ['யார் வந்தாங்க', 'அட்டெண்டன்ஸ்'], 't', 't'],
    ['depth', ['average depth', 'how deep is the bore usually'], ['sarasari aazham evlo', 'evlo aazham pogum'], ['சராசரி ஆழம் எவ்வளவு', 'எவ்வளவு ஆழம் போகும்'], 'p', 'p'],
    ['quotes', ['open quotations', 'quotations'], ['quotation evlo iruku', 'quotation list'], ['கொட்டேஷன் எத்தனை இருக்கு', 'கொட்டேஷன் லிஸ்ட்'], '', ''],
    ['gst', ['gst', 'gst amount', 'total gst'], ['gst evlo', 'gst evlo aachu'], ['ஜிஎஸ்டி எவ்வளவு'], 't', 't'],
    ['water', ['bores with water', 'dry bores', 'how many dry bores'], ['thanni vandha bore ethana', 'dry bore ethana'], ['தண்ணி வந்த போர் எத்தனை', 'தண்ணி வராத போர் எத்தனை'], 'tr', 't'],
    ['topbore', ['biggest bill', 'deepest bore'], ['periya bill edhu', 'romba aazhamana bore'], ['பெரிய பில் எது', 'ரொம்ப ஆழமான போர்'], 'tr', 't'],
    ['salary', ['staff salary to pay', 'salary pending'], ['sambalam evlo kudukanum', 'staff sambalam baaki'], ['சம்பளம் எவ்வளவு கொடுக்கணும்'], '', ''],
    ['emi', ['emi to pay', 'next emi'], ['emi evlo kattanum', 'emi eppo'], ['இஎம்ஐ எவ்வளவு கட்டணும்'], '', ''],
    ['papers', ['insurance date', 'papers to renew', 'when does the fc end'], ['fc eppo mudiyudhu', 'insurance eppo mudiyudhu'], ['எஃப்சி எப்போ முடியுது', 'இன்சூரன்ஸ் எப்போ முடியுது'], 'r', ''],
    ['price', ['price for 700 feet', 'cost of 700 feet bore'], ['700 adi evlo aagum', '700 adi bore evlo aagum'], ['700 அடி எவ்வளவு ஆகும்'], '', ''],
    ['compare', ['this month against last month', 'compare this month with last month'], ['intha maasam pona maasam compare', 'pona maasatha vida intha maasam epdi'], ['இந்த மாசம் போன மாசத்தை விட எப்படி'], 'r', ''],
    ['why', ['why is the profit less', 'why did the expenses go up'], ['laabam yen kammi', 'selavu yen adhigam'], ['லாபம் ஏன் கம்மி', 'செலவு ஏன் அதிகம்'], 'r', ''],
    ['enough', ['is the diesel enough for tomorrow', 'are the pipes enough'], ['naalaiku diesel podhuma', 'pipe podhuma'], ['நாளைக்கு டீசல் போதுமா', 'பைப் போதுமா'], '', '']
];
