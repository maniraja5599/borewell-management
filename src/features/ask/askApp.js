// Chittu knows the app itself (owner, 30 Dec 2026: "Chittu ku app la iruka ellame theriyanum"): the plan, the referral code, every
// vehicle and its number, meters, every rate, the GST number, a bill by its number, what was bought, the recycle bin, the backup, the
// booking link … askMath.js knows the numbers of the work; here each subject has its own words, tried first because they are exact.
// Like every answer: only read from this phone, from the functions the pages use; what this person may not see is said, never shown.
// A new page or feature: give it a subject here, and a topic in the Help guide (matchTopics finds the steps by itself).
import { can, canSeeBills, getAccess, isOwnerOrLocal, seesRig, visibleRigs, rigById } from '../../cloud/access.js';
import { getSyncInfo } from '../../cloud/sync.js';
import { teamNow } from '../../cloud/teamList.js';
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { supportWhatsAppDisplay } from '../../config/plans.js';
import { APP_VERSION } from '../../config/version.js';
import { getEffectiveSlabs } from '../../core/slabEngine.js';
import { boreCount, newFeet } from '../../core/bores.js';
import { needsMyOk } from '../approvals/approvalStore.js';
import { readBin } from '../bin/binStore.js';
import { openRecycleBin } from '../bin/recycleBin.js';
import { bookLink, linkText, openBookLink, requests } from '../bookings/bookLink.js';
import { readBookings, seesBookings, seesRequests } from '../bookings/bookingStore.js';
import { dayText, titleOf } from '../bookings/bookingMath.js';
import { openBooking } from '../bookings/bookingUI.js';
import { openHelp, openTopic } from '../help/helpGuide.js';
import { artOf, matchTopics, stepsText } from '../help/helpMatch.js';
import { openCash } from '../cash/cashUI.js';
import { isReceiver, me } from '../cash/expenseStore.js';
import { byMonth } from '../cash/spendPeriods.js';
import { hireNow, isAgent, seesProfit, showsHire } from '../hire/hireStore.js';
import { agentMonth, toPay } from '../hire/hireMath.js';
import { inr } from '../money/moneyMath.js';
import { openLegal } from '../../ui/legalPage.js';
import { billDay, isInvoice, totalOf } from '../report/reportMath.js';
import { billRigId } from '../team/rigFilter.js';
import { planNow } from '../team/planPage.js';
import { dayLabel, planDays, rigTill } from '../team/rigPlan.js';
import { inIosApp } from '../../platform/iosApp.js';
import { openDeleteAccount } from '../account/deleteAccount.js';
import { cachedRewards, planPrices } from '../team/rewardsStore.js';
import { CALL } from '../support/contact.js';
import { openTicketNews } from '../support/support.js';
import { KINDS, kindOf, shortDate, toolName } from '../tools/toolsMath.js';
import { openTools, readTools } from '../tools/toolsUI.js';
import { compressorHours } from '../units/compressorPage.js';
import { assetOf, valueTotal } from '../units/assetMath.js';
import { compressorStatus, rigCompressor, servicesDue, serviceWhen, vehicleTitle, vehiclesOf } from '../units/unitMath.js';
import { canSeeVehicles, readVehicles, unitRigs } from '../units/unitsUI.js';
import { isActive } from '../workers/attendanceMath.js';
import { openStaffPerson } from '../workers/staffPerson.js';
import { readWorkers } from '../workers/staffForm.js';
import { typeOf as staffType, wageText } from '../workers/workersMath.js';
import { boreSpeed } from '../work/workMath.js';
import { inside, nf, no, notGiven, ownerOnly, TOP, finals, bores, join, samePlace } from './askAnswers.js';
import { en } from './askSay.js';
import { monthPeriod } from './askTime.js';

const list = (k) => (storage.getList(k) || []).filter((x) => x && !x.deleted);
const page = (c, ...titles) => (c.app.menuPages?.() || []).find((p) => titles.includes(p.title));
/** "Open …" under an answer: only a page this person has. */
const act = (c, ...titles) => { const p = page(c, ...titles); return p ? [{ text: p.title, go: p.open }] : []; };
const rigs = (c) => unitRigs().filter((r) => !c.rig || r.id === c.rig.id);
const thisMonth = (c) => (c.u.period && c.u.period.from <= c.today ? c.u.period : monthPeriod(c.today.slice(0, 7), c.today));
const capital = (t) => t.charAt(0).toUpperCase() + t.slice(1);

// ------------------------------------------------------------------ the business and the app
function plan(c) {
    if (!isOwnerOrLocal()) return ownerOnly(c);
    const p = planNow(); const acts = act(c, 'My plan');
    if (!p || inIosApp()) return { head: c.say('Your bills are free on this phone.', 'Indha phone-la unga bill ellam free.', 'இந்த போன்ல உங்க பில் எல்லாம் இலவசம்.'), mood: 'happy', acts };
    const price = planPrices()?.year?.[0];
    return {
        head: p.key === 'ended' ? c.say('Your plan has ended.', 'Unga plan mudinjidhu.', 'உங்க பிளான் முடிஞ்சது.') : c.say(en`Your plan is till ${dayLabel(p.till)}, ${nf(p.days)} days more`, `Unga plan ${dayLabel(p.till)} varaikkum, innum ${nf(p.days)} naal`, `உங்க பிளான் ${dayLabel(p.till)} வரைக்கும், இன்னும் ${nf(p.days)} நாள்`),
        rows: visibleRigs().slice(0, 8).map((r) => ({ art: 'rig', t: r.name, s: dayLabel(rigTill(r)), e: c.say(en`${nf(planDays(r))} days`, `${nf(planDays(r))} naal`, `${nf(planDays(r))} நாள்`) })),
        note: price ? c.say(en`One rig for one year is ${inr(price)}.`, `Oru rig oru varushathukku ${inr(price)}.`, `ஒரு ரிக் ஒரு வருஷத்துக்கு ${inr(price)}.`) : '', mood: p.key === 'ended' ? 'worry' : 'talk', acts
    };
}
function refer(c) {
    if (inIosApp()) return support(c); // no Refer and earn in the iPhone app
    const r = cachedRewards(); const acts = act(c, 'Refer and earn');
    if (!isOwnerOrLocal()) return ownerOnly(c);
    if (!r?.code) return { head: c.say('Your code is on the Refer and earn page.', 'Unga code Refer and earn page-la irukku.', 'உங்க கோடு Refer and earn பக்கத்துல இருக்கு.'), mood: 'happy', acts };
    return { head: c.say(en`Your code is ${r.code}`, `Unga code ${r.code}`, `உங்க கோடு ${r.code}`), rows: [{ art: 'wallet', t: 'My balance', e: inr(r.balance?.now) }, ...(r.rules?.you ? [{ art: 'gift', t: 'For each friend', e: inr(r.rules.you) }] : [])], mood: 'happy', acts };
}
const support = (c) => ({ head: c.say(en`Call us: ${supportWhatsAppDisplay()}`, `Engalukku call pannunga: ${supportWhatsAppDisplay()}`, `எங்களுக்கு கால் பண்ணுங்க: ${supportWhatsAppDisplay()}`), mood: 'happy', acts: [{ text: 'Call', href: CALL }, ...(getAccess() ? [{ text: 'My tickets', go: openTicketNews }] : []), ...(c.app.openSupport ? [{ text: 'Support', go: () => c.app.openSupport() }] : [])] });
function company(c) {
    const b = c.app.brand || {}; const rows = [['building-2', 'Name', b.companyName], ['file-text', 'GST number', b.gstNumber || b.gstin], ['indian-rupee', 'UPI ID', b.upiId], ['phone-user', 'Mobile', b.phones], ['map-pin', 'Address', b.address], ['receipt', 'Bill number begins with', b.billPrefix]]
        .filter(([, , v]) => String(v || '').trim()).map(([art, t, v]) => ({ art, t, s: String(v).trim().slice(0, 140) }));
    const acts = act(c, 'Company profile');
    if (/gst/i.test(c.q) && !(b.gstNumber || b.gstin)) return { head: c.say('No GST number is entered yet.', 'GST number innum podala.', 'GST நம்பர் இன்னும் போடல.'), mood: 'calm', acts };
    if (/upi/i.test(c.q) && !b.upiId) return { head: c.say('No UPI ID is entered yet.', 'UPI ID innum podala.', 'UPI ID இன்னும் போடல.'), mood: 'calm', acts };
    return { head: c.say('This is on your bills', 'Unga bill-la idhu dhaan irukku', 'உங்க பில்ல இது தான் இருக்கு'), rows, mood: 'talk', acts };
}
function team(c) {
    if (!isOwnerOrLocal() && !can('team')) return ownerOnly(c);
    const l = teamNow(); const acts = act(c, 'Team');
    if (!l.length) return { head: c.say('See your team on its page.', 'Unga team andha page-la irukku.', 'உங்க டீம் அந்த பக்கத்துல இருக்கு.'), mood: 'talk', acts };
    return { head: c.say(en`${nf(l.length)} people use your DrillRig`, `Unga DrillRig-a ${nf(l.length)} peru use pandraanga`, `உங்க DrillRig-ஐ ${nf(l.length)} பேர் பயன்படுத்துறாங்க`), rows: l.slice(0, 8).map((x) => ({ art: 'users', t: x.name || 'No name', s: capital(String(x.role || '')) })), mood: 'talk', acts };
}
function approvals(c) {
    if (!isOwnerOrLocal()) return ownerOnly(c);
    const l = needsMyOk(); const acts = c.app.openNotifications ? [{ text: 'Notifications', go: () => c.app.openNotifications() }] : [];
    return { head: l.length ? c.say(en`${l.length} waiting for your OK`, `${l.length} unga OK-kku kaathirukku`, `${l.length} உங்க OK-க்கு காத்திருக்கு`) : c.say('Nothing is waiting for your OK.', 'Unga OK-kku edhuvum kaathirukkala.', 'உங்க OK-க்கு எதுவும் காத்திருக்கல.'), rows: l.slice(0, TOP).map((x) => ({ art: 'key', t: x.title || x.what || 'Asked for your OK', s: join(x.by_name || x.name, x.bill && `#${x.bill}`) })), mood: l.length ? 'worry' : 'happy', acts };
}
function backup(c) {
    const s = getSyncInfo(); const acts = act(c, 'Backup');
    if (!getAccess() || !s) return { head: c.say('Your bills are only on this phone. Sign in to keep them safe.', 'Unga bill indha phone-la mattum irukku. Sign in pannina safe.', 'உங்க பில் இந்த போன்ல மட்டும் இருக்கு. Sign in பண்ணினா பாதுகாப்பு.'), mood: 'worry', acts };
    const at = Number(s.lastSyncAt) ? new Date(Number(s.lastSyncAt)) : null; const t = at && !Number.isNaN(at.getTime()) ? at.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
    return { head: t ? c.say(en`Everything is safe in the cloud, ${t}`, `Ellaam cloud-la safe, ${t}`, `எல்லாம் கிளவுட்ல பாதுகாப்பு, ${t}`) : c.say('Your bills are kept in the cloud.', 'Unga bill cloud-la irukku.', 'உங்க பில் கிளவுட்ல இருக்கு.'), mood: 'happy', acts };
}
/** Things about the app that are no number: signing out, a second phone, the language, the colour, who made it. */
const FACTS = [
    [/log ?out|sign ?out/i, (say) => say('Sign out is at the top of the Menu, next to your name.', 'Menu mela, unga per pakkathula Sign out irukku.', 'மெனு மேல, உங்க பேர் பக்கத்துல Sign out இருக்கு.')],
    [/(delete|remove|close) (my |the )*(whole )?account/i, (say) => say('Menu, the last line: Delete my account. You can change your mind for 30 days.', 'Menu-la kadaisi vari: Delete my account. 30 naal varaikkum manasu maathalaam.', 'மெனுல கடைசி வரி: Delete my account. 30 நாள் வரைக்கும் மனசு மாத்தலாம்.'), (c) => [getAccess()?.userId ? { text: 'Delete my account', go: () => openDeleteAccount(c.app) } : { text: 'Delete your account', go: () => openLegal('delete-account.html') }]],
    [/\blanguages?\b|app in (tamil|hindi|english|kannada|telugu|malayalam)\b|மொழி/i, (say) => say('The app is in English. You can ask me in English, Tamil, Hindi, Kannada, Telugu or Malayalam.', 'App English-la irukku. Enna English, Tamil, Hindi, Kannada, Telugu, Malayalam-la kekkalaam.', 'ஆப் ஆங்கிலத்துல இருக்கு. என்னை ஆங்கிலம், தமிழ், இந்தி, கன்னடம், தெலுங்கு, மலையாளத்துல கேக்கலாம்.')],
    [/dark (mode|colou?r|theme)|night mode/i, (say) => say('There is no dark look yet. You can choose the colour of the app, bigger letters and Sunlight.', 'Dark look innum illa. App colour, periya ezhuthu, Sunlight neenga maathalaam.', 'டார்க் லுக் இன்னும் இல்ல. ஆப் கலர், பெரிய எழுத்து, Sunlight நீங்க மாத்தலாம்.'), (c) => act(c, 'Look of the app')],
    [/(two|2|second|another|other|both) phones?|(two|2) mobiles?/i, (say) => say('Yes. Sign in with the same Google account on the other phone. The same bills are there.', 'Aama. Innoru phone-la adhe Google account-la sign in pannunga. Adhe bills anga irukkum.', 'ஆமா. இன்னொரு போன்ல அதே Google அக்கவுண்ட்ல சைன் இன் பண்ணுங்க. அதே பில்கள் அங்க இருக்கும்.')],
    [/who (made|built|created|trained) (you|this|the app|drillrig|chittu)/i, (say) => say('DrillRig made me, for borewell owners.', 'DrillRig dhaan enna uruvaakuchu, borewell owners-kaaga.', 'DrillRig தான் என்னை உருவாக்குச்சு, போர்வெல் ஓனர்களுக்காக.')],
    [/festival (wish|message|greeting)/i, (say) => say('On a festival DrillRig sends you a wish at 9 in the morning.', 'Festival annaikku kaalaila 9 manikku DrillRig ungalukku wish anuppum.', 'பண்டிகை அன்னைக்கு காலைல 9 மணிக்கு DrillRig உங்களுக்கு வாழ்த்து அனுப்பும்.')],
    [/moving (text|line|message|words)/i, (say) => say('The moving line on top is a message from DrillRig.', 'Mela odura vari DrillRig anuppina message.', 'மேல ஓடுற வரி DrillRig அனுப்பின செய்தி.')]
];
const about = (c) => { const f = FACTS.find(([re]) => re.test(c.q)) || FACTS.find(([re]) => re.test('who made you')); return { head: f[1](c.say), mood: 'happy', acts: f[2]?.(c) || [] }; };
/** Bookings that were called off, the newest day first. */
function cancelled(c) {
    const all = readBookings().filter((b) => b.status === 'cancelled' && (!c.rig || b.rigId === c.rig.id)).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    return { head: !all.length ? c.say('No booking was cancelled.', 'Edhuvum cancel aagala.', 'எதுவும் கேன்சல் ஆகல.') : all.length === 1 ? c.say('1 booking was cancelled', '1 booking cancel aachu', '1 புக்கிங் கேன்சல் ஆச்சு') : c.say(en`${all.length} bookings were cancelled`, `${all.length} bookings cancel aachu`, `${all.length} புக்கிங் கேன்சல் ஆச்சு`), mood: 'calm',
        rows: all.slice(0, 5).map((b) => ({ art: 'booking', t: titleOf(b), s: b.date ? dayText(b.date) : '', go: () => openBooking(c.app, b.id) })), acts: act(c, 'Bookings') };
}
const version = (c) => ({ head: c.say(en`This is DrillRig ${APP_VERSION}`, `Idhu DrillRig ${APP_VERSION}`, `இது DrillRig ${APP_VERSION}`), mood: 'happy', acts: [{ text: 'Help guide', go: () => openHelp(c.app) }] });
function bin(c) {
    if (!can('bills') && !isOwnerOrLocal()) return notGiven(c);
    const l = readBin(); const name = (x) => x?.item?.custName || x?.item?.name || x?.item?.title || x?.kind || '';
    return { head: l.length ? c.say(en`${nf(l.length)} in the recycle bin`, `Recycle bin-la ${nf(l.length)} irukku`, `ரீசைக்கிள் பின்ல ${nf(l.length)} இருக்கு`) : c.say('The recycle bin is empty.', 'Recycle bin kaali.', 'ரீசைக்கிள் பின் காலி.'), rows: l.slice(0, TOP).map((x) => ({ art: x.kind === 'bill' ? 'receipt' : 'trash-2', t: String(name(x)), s: join(x.item?.billNo && `#${x.item.billNo}`, x.kind) })), note: l.length ? c.say('Deleted things stay 30 days on this phone.', 'Delete pannadhu 30 naal indha phone-la irukkum.', 'நீக்கினது 30 நாள் இந்த போன்ல இருக்கும்.') : '', mood: 'talk', acts: [{ text: 'Recycle bin', go: () => openRecycleBin(c.app) }] };
}
function booklink(c) {
    if (!seesRequests()) return ownerOnly(c);
    const l = requests(); const slug = bookLink()?.slug; const acts = [...(l.length && c.app.openBookings ? [{ text: 'Bookings', go: () => c.app.openBookings() }] : []), { text: 'Booking link', go: () => openBookLink(c.app) }];
    return { head: l.length ? c.say(en`${l.length} booking request${l.length === 1 ? '' : 's'} to answer`, `${l.length} booking request badhil kaathirukku`, `${l.length} புக்கிங் கோரிக்கைக்கு பதில் வேணும்`) : slug ? c.say(en`Your booking link: ${linkText(slug)}`, `Unga booking link: ${linkText(slug)}`, `உங்க புக்கிங் லிங்க்: ${linkText(slug)}`) : c.say('Customers can book by your link.', 'Unga link-la customer-e book pannalaam.', 'உங்க லிங்க்ல கஸ்டமரே புக் பண்ணலாம்.'),
        rows: l.slice(0, TOP).map((r) => ({ art: 'booking', t: join(r.name, r.village || r.place), s: String(r.phone || '') })), mood: l.length ? 'worry' : 'happy', acts };
}

// ------------------------------------------------------------------ rigs, vehicles, staff
function vehicles(c) {
    if (!canSeeVehicles()) return notGiven(c);
    const all = readVehicles(); const rs = rigs(c); const v = rs.flatMap((r) => vehiclesOf(all, r.id).map((x) => ({ x, r })));
    return { head: c.say(en`${nf(rs.length)} rig${rs.length === 1 ? '' : 's'}, ${nf(v.length)} vehicle${v.length === 1 ? '' : 's'}`, `${nf(rs.length)} rig, ${nf(v.length)} vandi`, `${nf(rs.length)} ரிக், ${nf(v.length)} வண்டி`),
        rows: v.slice(0, 12).map(({ x, r }) => ({ art: x.type === 'compressor' ? 'compressor' : x.type === 'rig' ? 'rig' : 'support', t: vehicleTitle(x, all), s: r.name, e: x.number || '' })), mood: 'talk', acts: act(c, 'Rigs & vehicles') };
}
function meter(c) {
    if (!canSeeVehicles()) return notGiven(c);
    const all = readVehicles(); const rs = rigs(c); const month = thisMonth(c).from.slice(0, 7);
    const rows = rs.flatMap((r) => { const v = rigCompressor(all, r.id); const s = v && compressorStatus(v); const h = v ? compressorHours(c.bills, v, month).month : 0; return s ? [{ art: 'compressor', t: r.name, s: join(s.text.replace(/ · /g, ', '), h ? `${nf(h)} hrs this month` : ''), tone: s.warn ? 'bad' : '' }] : []; });
    const due = servicesDue(all, rs.map((r) => r.id)).filter((x) => x.v.type !== 'compressor' && x.state !== 'none').slice(0, TOP);
    rows.push(...due.map((x) => ({ art: 'wrench', t: join(vehicleTitle(x.v, all).split(' · ')[0], rigById(x.rigId)?.name), s: `${x.item.label} ${serviceWhen(x.v, x.item)}`, tone: x.state === 'over' ? 'bad' : '' })));
    const bad = rows.filter((r) => r.tone).length;
    return { head: !rows.length ? c.say('No meter reading is entered yet.', 'Meter reading innum podala.', 'மீட்டர் ரீடிங் இன்னும் போடல.') : bad ? c.say(en`${bad} service${bad === 1 ? '' : 's'} due`, `${bad} service pannanum`, `${bad} சர்வீஸ் பண்ணணும்`) : c.say('Meter and service now', 'Meter, service ippo', 'மீட்டர், சர்வீஸ் இப்போ'), rows, mood: bad ? 'worry' : 'talk', acts: act(c, 'Rigs & vehicles') };
}
function value(c) {
    if (!isOwnerOrLocal()) return ownerOnly(c);
    const all = readVehicles(); const l = rigs(c).map((r) => ({ r, v: valueTotal(assetOf(all, r.id)) })).filter((x) => x.v); const sum = l.reduce((t, x) => t + x.v, 0);
    return { head: sum ? c.say(en`Your rigs and vehicles cost ${inr(sum)}`, `Unga rig, vandi vilai ${inr(sum)}`, `உங்க ரிக், வண்டி விலை ${inr(sum)}`) : c.say('No price of a rig or vehicle is entered yet.', 'Rig, vandi vilai innum podala.', 'ரிக், வண்டி விலை இன்னும் போடல.'), rows: l.length > 1 ? l.map((x) => ({ art: 'rig', t: x.r.name, e: inr(x.v) })) : [], mood: 'talk', acts: act(c, 'Rigs & vehicles') };
}
const STAFF_WORDS = [['driver', /driver|டிரைவர்|ஓட்டுநர்/i], ['operator', /operator|ஆபரேட்டர்/i], ['helper', /helper|ஹெல்பர்/i], ['manager', /manager|மேனேஜர்/i]];
function people(c) {
    if (!can('workers') || isAgent(c.app)) return notGiven(c);
    const want = STAFF_WORDS.find(([, re]) => re.test(c.q))?.[0]; const label = (w) => String(staffType(w.type).label || '');
    const all = readWorkers().filter((w) => w && !w.deleted && isActive(w) && (!c.rig || w.rigId === c.rig.id));
    const l = want ? all.filter((w) => label(w).toLowerCase().includes(want)) : all;
    return { head: l.length ? c.say(en`${nf(l.length)} ${l.length === 1 ? 'person' : 'people'} in your staff`, `${nf(l.length)} staff irukkaanga`, `${nf(l.length)} ஸ்டாஃப் இருக்காங்க`) : c.say('Nobody like that is in your staff list.', 'Appadi yaarum staff list-la illa.', 'அப்படி யாரும் ஸ்டாஃப் லிஸ்ட்ல இல்ல.'), s: c.rig?.name,
        rows: l.slice(0, 12).map((w) => ({ art: 'hard-hat', t: w.name || 'No name', s: join(label(w), rigById(w.rigId)?.name), e: isOwnerOrLocal() ? wageText(w) : '', go: () => openStaffPerson(c.app, w.id) })), mood: 'talk', acts: act(c, 'Staff') };
}
function hours(c) {
    if (!canSeeBills()) return notGiven(c);
    const p = thisMonth(c); const l = finals(c.mine, p).map((b) => ({ b, h: Number(boreSpeed(b.work, b.snapshot || {}).hours) || 0 })).filter((x) => x.h > 0); const h = l.reduce((t, x) => t + x.h, 0);
    const by = visibleRigs().map((r) => ({ r, h: l.filter((x) => billRigId(x.b) === r.id).reduce((t, x) => t + x.h, 0) })).filter((x) => x.h);
    return { head: h ? c.say(en`${nf(h)} hours of drilling ${c.when(p)}`, `${capital(c.when(p))} ${nf(h)} mani neram bore`, `${c.when(p)} ${nf(h)} மணி நேரம் போர்`) : c.say('No hours are entered in Work details.', 'Work details-la mani neram podala.', 'Work details-ல மணி நேரம் போடல.'), s: c.rig?.name, rows: by.length > 1 ? by.map((x) => ({ art: 'rig', t: x.r.name, e: `${nf(x.h)} hrs` })) : [], mood: 'talk', acts: act(c, 'Work log') };
}

// ------------------------------------------------------------------ rates
function rates(c) {
    if (!can('bills')) return notGiven(c);
    const card = c.app.getDefaultRateProfile?.(); const r = card?.rates || c.app.rates || {}; const q = c.q.toLowerCase();
    const n1 = c.app.getCasing1ShortName?.() || '7"'; const n2 = c.app.getCasing2ShortName?.() || '10"'; const rs = (v) => (Number(v) > 0 ? `${inr(v)} / ft` : '');
    const drill = getEffectiveSlabs(r, Number(r.baseDrillingRate) || 90, 0).map((s) => ({ k: 'drill', art: 'drill', t: `${s.start} to ${s.end} ft`, e: rs(s.rate) }));
    const other = [{ k: 'pipe', art: 'cylinder', t: `${n1} pipe`, e: rs(r.pvc7Rate) }, { k: 'pipe', art: 'cylinder', t: `${n2} pipe`, e: rs(r.pvc10Rate) }, { k: 're', art: 'drill', t: 'Re-bore', e: rs(r.oldBoreRate) }, { k: 'bata', art: 'hard-hat', t: 'Bata for a bore', e: Number(r.boreBataRate) > 0 ? inr(r.boreBataRate) : '' }];
    const more = (c.app.savedExtras || []).filter((x) => x.name && Number(x.rate ?? x.amount ?? x.price) > 0).map((x) => ({ k: 'item', art: 'package', t: String(x.name), e: inr(x.rate ?? x.amount ?? x.price) }));
    const word = more.filter((x) => x.t.toLowerCase().split(/\s+/).some((w) => w.length > 2 && q.includes(w)));
    const kind = word.length ? '' : /re-?\s?bore|old bore|பழைய/.test(q) ? 're' : /bata|பேட்டா/.test(q) ? 'bata' : /casing|pipe|pvc|inch|பைப்|கேசிங்/.test(q) && !/4\.75/.test(q) ? 'pipe' : '';
    const rows = (word.length ? word : kind ? other.filter((x) => x.k === kind) : [...drill.slice(0, 8), ...other]).filter((x) => x.e);
    if (/transport|weld|collar|cap\b|survey/.test(q) && !word.length) return { head: c.say('You type this in the bill each time.', 'Idha ovvoru bill-layum neenga podanum.', 'இதை ஒவ்வொரு பில்லயும் நீங்க போடணும்.'), mood: 'talk', acts: act(c, 'Rates & slabs') };
    return { head: c.say('Your rates now', 'Ippo unga rate', 'இப்போ உங்க ரேட்'), s: card?.name || '', rows, mood: 'talk', acts: act(c, 'Rates & slabs') };
}

// ------------------------------------------------------------------ bought, bits and hammers
function bought(c) {
    if (!can('stock') || isAgent(c.app)) return notGiven(c);
    const p = thisMonth(c); const on = inside(p); const q = c.q.toLowerCase(); const mine = (x) => (!c.rig || x.rigId === c.rig.id) && (!x.rigId || seesRig(x.rigId));
    const tools = readTools().filter((t) => on(t.purchasedOn) && mine(t)); const pipes = list(STORAGE_KEYS.stock).filter((x) => x.type === 'purchase' && on(x.date) && mine(x));
    const only = /\bbit|பிட்/.test(q) ? 'bit' : /hammer|ஹேமர்/.test(q) ? 'hammer' : /pipe|casing|பைப்|கேசிங்/.test(q) ? 'pipe' : '';
    const rows = [...(only === '' || only === 'pipe' ? pipes.map((x) => ({ art: 'cylinder', t: join(x.casing1Ft ? `7" pipe ${nf(x.casing1Ft)} ft` : '', x.casing2Ft ? `10" pipe ${nf(x.casing2Ft)} ft` : '') || 'Pipes', s: join(shortDate(x.date), rigById(x.rigId)?.name), v: Number(x.amount) || 0, d: x.date })) : []),
        ...(only === 'pipe' ? [] : tools.filter((t) => !only || t.tool === only).map((t) => ({ art: KINDS[kindOf(t)].art, t: toolName(t), s: join(shortDate(t.purchasedOn), rigById(t.rigId)?.name), v: Number(t.price) || 0, d: t.purchasedOn })))].sort((a, b) => String(b.d).localeCompare(String(a.d)));
    const sum = rows.reduce((t, x) => t + x.v, 0); const name = { bit: 'Bits', hammer: 'Hammers', pipe: 'Pipes' }[only];
    return { head: rows.length ? c.say(en`Bought ${c.when(p)}: ${inr(sum)}`, `${capital(c.when(p))} vaanginadhu ${inr(sum)}`, `${c.when(p)} வாங்கினது ${inr(sum)}`) : c.say(en`Nothing was bought ${c.when(p)}.`, `${capital(c.when(p))} edhuvum vaangala.`, `${c.when(p)} எதுவும் வாங்கல.`), s: join(name, c.rig?.name), rows: rows.slice(0, 8).map(({ v, d, ...x }) => ({ ...x, e: v ? inr(v) : '' })), mood: 'talk', acts: act(c, 'Stock') };
}
function toolinfo(c) {
    if (!can('stock') || isAgent(c.app)) return notGiven(c);
    const q = c.q.toLowerCase(); const kind = /hammer|ஹேமர்/.test(q) ? (/\bob\b/.test(q) ? 'ob' : 'hammer') : 'bit';
    const l = readTools().filter((t) => kindOf(t) === kind && !['finished', 'sold'].includes(t.status) && (!c.rig || t.rigId === c.rig.id) && (!t.rigId || seesRig(t.rigId)));
    const times = (n, one) => (n ? `${n} ${one}${n === 1 ? '' : 's'}` : '');
    return { head: l.length ? c.say(en`${nf(l.length)} in use or in the godown`, `${nf(l.length)} use-la, godown-la irukku`, `${nf(l.length)} பயன்பாட்டில, குடோன்ல இருக்கு`) : c.say('None is entered yet.', 'Innum edhuvum podala.', 'இன்னும் எதுவும் போடல.'), s: KINDS[kind].many || '', rows: l.slice(0, 8).map((t) => ({ art: KINDS[kind].art, t: toolName(t), s: join(rigById(t.rigId)?.name, t.purchasedOn && `Bought ${shortDate(t.purchasedOn)}`, times(t.sharpens?.length, 'sharpening'), times(t.services?.length, 'service')), e: t.price ? inr(t.price) : '', go: () => openTools(c.app, { kind, rigId: t.rigId, show: t.id }) })), mood: 'talk', acts: act(c, 'Stock') };
}

// ------------------------------------------------------------------ bills
const billGo = (c, b) => (c.app.openBillDetailModal ? () => c.app.openBillDetailModal(b.id) : null);
const oneBill = (c, b, e) => ({ art: 'receipt', t: join(`#${b.billNo}`, b.custName && b.custName !== 'Walk-in Customer' ? b.custName : ''), s: join(shortDate(billDay(b)), b.custLocation, isInvoice(b) ? '' : 'Quotation'), e, go: billGo(c, b) });
function billno(c) {
    if (!canSeeBills()) return notGiven(c);
    const n = c.q.match(/(\d{1,6})(?!.*\d)/)?.[1]; const l = c.bills.filter((b) => String(b.billNo || '').match(/(\d+)\D*$/)?.[1]?.replace(/^0+/, '') === String(Number(n))).sort((a, b) => billDay(b).localeCompare(billDay(a)));
    if (!l.length) return no(c, en`There is no bill number ${n}.`, `${n} number bill illa.`, `${n} நம்பர் பில் இல்ல.`);
    return { head: c.say(en`Bill number ${n}`, `${n} number bill`, `${n} நம்பர் பில்`), rows: l.slice(0, TOP).map((b) => oneBill(c, b, inr(totalOf(b)))), mood: 'happy' };
}
function billcount(c) {
    if (!canSeeBills()) return notGiven(c);
    const p = c.u.period && c.u.period.from <= c.today ? c.u.period : null; const l = c.mine.filter((b) => !p || inside(p)(billDay(b))); const f = l.filter(isInvoice);
    return { head: p ? c.say(en`${nf(f.length)} bills ${c.when(p)}`, `${capital(c.when(p))} ${nf(f.length)} bill`, `${c.when(p)} ${nf(f.length)} பில்`) : c.say(en`${nf(f.length)} bills till now`, `Idhuvaraikkum ${nf(f.length)} bill`, `இதுவரைக்கும் ${nf(f.length)} பில்`), s: c.rig?.name,
        rows: [{ art: 'receipt', t: 'Bill amount', e: inr(f.reduce((t, b) => t + totalOf(b), 0)) }, { art: 'file-text', t: 'Quotations', e: nf(l.length - f.length) }], mood: 'talk', acts: [{ text: 'Bills', go: () => c.app.switchTab('tab-history') }] };
}
function discount(c) {
    if (!canSeeBills()) return notGiven(c);
    const p = thisMonth(c); const l = finals(c.mine, p).map((b) => ({ b, d: Math.round(Number(b.snapshot?.discountAmount) || 0) })).filter((x) => x.d > 0).sort((a, b) => b.d - a.d); const sum = l.reduce((t, x) => t + x.d, 0);
    return { head: sum ? c.say(en`Discount given ${c.when(p)}: ${inr(sum)}`, `${capital(c.when(p))} discount ${inr(sum)}`, `${c.when(p)} தள்ளுபடி ${inr(sum)}`) : c.say(en`No discount ${c.when(p)}.`, `${capital(c.when(p))} discount illa.`, `${c.when(p)} தள்ளுபடி இல்ல.`), rows: l.slice(0, TOP).map((x) => oneBill(c, x.b, inr(x.d))), mood: 'talk' };
}
function bestmonth(c) {
    if (!canSeeBills()) return notGiven(c);
    const by = new Map(); for (const b of finals(c.mine, null)) { const m = billDay(b).slice(0, 7); if (!/^\d{4}-\d\d$/.test(m)) continue; const x = by.get(m) || { m, v: 0, n: 0, ft: 0 }; x.v += totalOf(b); x.n += boreCount(b.snapshot); x.ft += newFeet(b.snapshot || {}); by.set(m, x); }
    const low = /worst|least|low|less|kammi|கம்மி/i.test(c.q); const l = [...by.values()].sort((a, b) => (low ? a.v - b.v : b.v - a.v)); const name = (m) => c.when(monthPeriod(m, c.today));
    if (!l.length) return no(c, 'There is no final bill yet.', 'Innum final bill illa.', 'இன்னும் ஃபைனல் பில் இல்ல.');
    return { head: low ? c.say(en`The lowest month is ${name(l[0].m)}, ${inr(l[0].v)}`, `Kammi ${name(l[0].m)}, ${inr(l[0].v)}`, `கம்மி ${name(l[0].m)}, ${inr(l[0].v)}`) : c.say(en`The best month is ${name(l[0].m)}, ${inr(l[0].v)}`, `Adhigam ${name(l[0].m)}, ${inr(l[0].v)}`, `அதிகம் ${name(l[0].m)}, ${inr(l[0].v)}`), s: c.rig?.name, rows: l.slice(0, 6).map((x) => ({ art: 'bar-chart-3', t: capital(name(x.m)), s: join(bores(c, x.n), `${nf(x.ft)} ft`), e: inr(x.v) })), mood: low ? 'talk' : 'happy' };
}
/** What was spent month by month, the numbers of the Month side of the Expenses page; a tap opens that month. */
const SPEND_MONTHS = /(?=.*(expen[sc]\w*|selavu|selav|\bspen[dt]\w*|kharch\w*|செலவு|खर्च|ಖರ್ಚು|ఖర్చు|ചെലവ്))(?=.*(month ?wise|month(ly)?\s*(list|expen|spend|selav|kharch)|\bmonthly\b|month by month|(every|each) month|year ?wise|yearly|(which|entha|endha|yendha) (month|maasam|masam|maasathula|maasathla|masathula)|maasa ?maasam|maasam maasam|எந்த மாச|மாசா ?மாச|மாத வாரி|किस महीने|हर महीने|ಯಾವ ತಿಂಗಳ|ಪ್ರತಿ ತಿಂಗಳ|ఏ నెల|ప్రతి నెల|ഏത് മാസ|എല്ലാ മാസ))/i;
function spendmonths(c) {
    if (!can('expenses')) return notGiven(c);
    const l = [...byMonth(c.cash.filter((e) => e && (!c.rig || e.rigId === c.rig.id)), isReceiver() ? null : me().id)].map(([m, x]) => ({ m, ...x })).filter((x) => x.amount > 0).sort((a, b) => b.m.localeCompare(a.m));
    const go = (view, key) => () => openCash(c.app, { view, key, ...(c.rig ? { rigId: c.rig.id } : {}) }); const now = c.today.slice(0, 7); const acts = [{ text: 'Expenses', go: go('year', now.slice(0, 4)) }];
    if (!l.length) return { ...no(c, 'None is entered yet.', 'Innum edhuvum podala.', 'இன்னும் எதுவும் போடல.'), acts };
    const low = /least|lowest|less|kammi|கம்மி/i.test(c.q); const full = low && l.length > 1 ? l.filter((x) => x.m !== now) : l; // a month still running is not the least
    const top = full.reduce((b, x) => ((low ? x.amount < b.amount : x.amount > b.amount) ? x : b)); const when = c.when(monthPeriod(top.m, c.today));
    return { head: low ? c.say(en`Least was spent ${when}, ${inr(top.amount)}`, `Kammi selavu ${when}, ${inr(top.amount)}`, `கம்மி செலவு ${when}, ${inr(top.amount)}`) : c.say(en`Most was spent ${when}, ${inr(top.amount)}`, `Adhiga selavu ${when}, ${inr(top.amount)}`, `அதிக செலவு ${when}, ${inr(top.amount)}`), s: c.rig?.name,
        rows: l.slice(0, 12).map((x) => ({ art: 'wallet', t: capital(c.when(monthPeriod(x.m, c.today))), e: inr(x.amount), go: go('month', x.m) })), mood: 'talk', acts };
}
function smallbore(c) {
    if (!canSeeBills()) return notGiven(c);
    const p = c.u.period && c.u.period.from <= c.today ? c.u.period : null; const l = finals(c.mine, p).filter((b) => boreCount(b.snapshot) === 1 && Number(b.snapshot?.totalDepth) > 0).sort((a, b) => a.snapshot.totalDepth - b.snapshot.totalDepth);
    if (!l.length) return no(c, 'There is no final bill yet.', 'Innum final bill illa.', 'இன்னும் ஃபைனல் பில் இல்ல.');
    return { head: c.say(en`The shortest bore is ${nf(l[0].snapshot.totalDepth)} ft`, `Chinna bore ${nf(l[0].snapshot.totalDepth)} adi`, `சின்ன போர் ${nf(l[0].snapshot.totalDepth)} அடி`), rows: l.slice(0, TOP).map((b) => oneBill(c, b, `${nf(b.snapshot.totalDepth)} ft`)), mood: 'talk' };
}
function rebore(c) {
    if (!canSeeBills()) return notGiven(c);
    const p = c.u.period && c.u.period.from <= c.today ? c.u.period : null; const l = finals(c.mine, p).filter((b) => (b.snapshot?.drillingType || 'new') !== 'new').sort((a, b) => billDay(b).localeCompare(billDay(a)));
    return { head: l.length ? c.say(en`${nf(l.length)} re-bore bill${l.length === 1 ? '' : 's'}`, `${nf(l.length)} re-bore bill`, `${nf(l.length)} ரீ-போர் பில்`) : c.say('No re-bore bill.', 'Re-bore bill illa.', 'ரீ-போர் பில் இல்ல.'), s: p ? capital(c.when(p)) : '', rows: l.slice(0, TOP).map((b) => oneBill(c, b, inr(totalOf(b)))), mood: 'talk' };
}
function custin(c) {
    if (!canSeeBills()) return notGiven(c);
    const place = c.u.places[0].name; const l = (c.app.customers || []).filter((x) => x && !x.deleted && samePlace({ custLocation: x.village }, place));
    return { head: c.say(en`${nf(l.length)} customer${l.length === 1 ? '' : 's'} in ${place}`, `${place}-la ${nf(l.length)} customer`, `${place}ல ${nf(l.length)} கஸ்டமர்`), rows: l.slice(0, 8).map((x) => ({ art: 'users', t: x.name || 'No name', s: String(x.phone || ''), go: c.app.openCustomerDetailModal ? () => c.app.openCustomerDetailModal(x.id) : null })), mood: 'talk', acts: act(c, 'Customers') };
}
function hire(c) {
    if (!showsHire(c.app)) return { head: c.say('No hired rig is entered.', 'Vaadagai rig edhuvum podala.', 'வாடகை ரிக் எதுவும் போடல.'), mood: 'calm', acts: [{ text: 'Help guide', go: () => openHelp(c.app) }] };
    const books = hireNow(c.app); const pay = toPay(books); const p = thisMonth(c); const m = agentMonth({ bills: c.app.history || [], cash: c.cash, month: p.from.slice(0, 7) });
    return { head: pay.total ? c.say(en`${inr(pay.total)} to pay for hired rigs`, `Vaadagai rig-ku ${inr(pay.total)} kudukanum`, `வாடகை ரிக்குக்கு ${inr(pay.total)} கொடுக்கணும்`) : c.say('Nothing to pay for hired rigs.', 'Vaadagai rig-ku edhuvum kudukka vendaam.', 'வாடகை ரிக்குக்கு எதுவும் கொடுக்க வேண்டாம்.'), rows: [...books.filter((b) => b.due > 0).slice(0, TOP).map((b) => ({ art: 'rig', t: b.name || b.rig?.name || 'Rig', e: inr(b.due) })), ...(seesProfit() ? [{ art: 'coins', t: `Profit, ${c.when(p)}`, e: inr(m.profit) }] : [])], mood: 'talk', acts: act(c, 'Rigs I hire') };
}

/** Open a page, or do something on it: the page with one tap, and the steps under it. */
function open(c) {
    const p = pageIn(c.app, c.q); const t = matchTopics(c.q, 2);
    return { head: c.say(en`${p.title}: tap to open`, `${p.title}: thodunga, open aagum`, `${p.title}: தொடுங்க, திறக்கும்`), rows: [{ art: p.ic, t: p.title, s: 'Open the page', go: p.open, tone: 'good' }, ...t.map((x) => ({ art: artOf(x), t: x.title, s: stepsText(x), go: () => openTopic(c.app, x) }))], mood: 'happy' };
}
const DO = /^\s*(please\s+)?(open|go to|goto|show me the|take me to|start|create|make|add|enter|new|put)\b|\b(open pannu|open panu|page|pakkam|podanum|podu|kaattu|kaatu|ponum|poganum|pogalaam)\s*$|(திற|பக்கம்|போடணும்|போகணும்)\s*$/i;
const PAGE_WORDS = [['New Bill', /new bill|(make|create|start|add|put|new).*\bbill|bill (podanum|podu)|புது பில்|பில் போடணும்/i], ['Bills', /\bbills\b|history|saved bill/i], ['Expenses', /expens|selavu|cash|செலவு/i], ['Rates & slabs', /\brates?\b|slab|ரேட்/i], ['Customers', /customer|கஸ்டமர்/i], ['Bookings', /booking|calend|புக்கிங்|காலண்டர்/i], ['Staff', /staff|worker|attendance|salary|ஸ்டாஃப்/i],
    ['Stock', /stock|pipe|diesel|hammer|\bbits?\b|ஸ்டாக்|டீசல்|பைப்/i], ['Rigs & vehicles', /\brigs?\b|vehicle|paper|insurance|compressor|vandi|வண்டி/i], ['Reports', /report|excel|gst|ரிப்போர்ட்/i], ['Dealers', /dealer|shop|bunk|கடை/i], ['Agents', /agent|broker|ஏஜென்ட்/i], ['Team', /\bteam\b|manager|partner/i], ['Profit & Loss', /money|profit|laabam|labam|nashtam|nastam|price check|dashboard|லாபம்|நஷ்டம்/i], ['Work log', /work log|work details/i], ['My plan', /\bplan\b/i],
    ['Refer and earn', /refer|coupon/i], ['Company profile', /company|profile|logo|upi|business/i], ['Bill look', /bill look|bill design|design|template/i], ['Backup', /backup/i], ['Help guide', /help|guide/i], ['Phone alerts', /alert|notification/i], ['Rigs I hire', /hire/i]];
function pageIn(app, text) {
    const have = [...(canSeeBills() ? [{ title: 'Bills', ic: 'receipt', open: () => app.switchTab('tab-history') }] : []), ...(can('bills') ? [{ title: 'New Bill', ic: 'file-text', open: () => app.switchTab('tab-bill') }] : []), ...(app.menuPages?.() || [])];
    const t = String(text || '').toLowerCase(); const same = have.find((p) => t.replace(DO, '').replace(/[^a-z& ]/g, '').trim() === p.title.toLowerCase());
    return same || PAGE_WORDS.filter(([, re]) => re.test(t)).map(([title]) => have.find((p) => p.title === title)).find(Boolean) || null;
}

// ------------------------------------------------------------------ which subject
// [subject, the words that say it, words that say it is something else]. Exact: a sentence about the work itself never fits.
// "Which bit for the next bore?", in the six languages (1 Jan 2027). Not the one that was used most, bought or is to be changed.
const BIT = /\b(button |drill )?bits?\b|பிட்|बिट|ಬಿಟ್|బిట్|ബിറ്റ്/i;
const NEXT = /\b(next|which|what|adutha|aduththa|enna|entha|endha|naalai\w*|tomorrow|agl[aei]|kaun ?s[aei]|mundina|yaava?|tharuvatha|tarvata|edi|aduttha|ethu?)\b|அடுத்த|எந்த|என்ன|நாளை|अगल|कौन|कल|ಮುಂದಿನ|ಯಾವ|ನಾಳೆ|తదుపరి|తర్వాత|తరువాత|ఏ బిట్|రేపు|അടുത്ത|ഏത്|നാളെ/i;
const OTHER_BIT = /\b(most|used|bought|buy|vaang\w*|maath?\w*|change|worn|rate|price|cost|how|size|stock|sharpen\w*|theinj\w*|theenj\w*|details?|report)\b|வாங்க|மாத்த|மாற்ற|சைஸ்|ஸ்டாக்|தேஞ்ச/i;
export const isNextBit = (text) => { const t = String(text || '').normalize('NFC'); return BIT.test(t) && NEXT.test(t) && !OTHER_BIT.test(t); };
const RULES = [
    ['bits', { test: isNextBit }],
    ['about', { test: (t) => FACTS.some(([re]) => re.test(t)) }, /bill (colou?r|look)|phone (rate|price|cost)/i],
    ['billno', /\b(bill|invoice|quotation|quote)\s*(no\.?|num?ber|#)\s*#?\s*[a-z/-]*\d{1,6}\b|\bbill\s*#?\s*\d{1,5}\s*$|பில் நம்பர்\s*\d+/i],
    ['cancelled', { test: (t) => seesBookings() && /(cancel\w*|called off).*\bbooking|\bbookings?\b.*(cancel\w*|called off)/i.test(t) }, /how|epdi/i],
    ['company', /\b(my|our|company|business|enga|namma|unga)\b.*\b(gst\s*(no|num?ber|in)|gstin|upi\s*(id|number)|logo|address|business name|company name|bill prefix)\b|\b(gst\s*(no|num?ber)|gstin|upi id)\b|\bmy (business|company)( name| profile| details)?\s*$|\b(my|our|office|company) address\b/i, /how|change|epdi|eppadi|\badd\b|edit|maath/i],
    ['plan', /\b(my|app|drillrig|our)\b.*\b(plan|subscription|validity)\b|\b(plan|subscription|validity)\b.*\b(end|ends|over|expire|expiry|expires|days?|left|till|date|price|cost|rate|much|amount|mudiy\w*|naal|evlo|rigs?)\b|\bdrillrig (price|cost|rate|fee|charge)|\bapp (price|cost|fee|charge|amount)|(price|cost|rate|fee) of (the |this )?(app|drillrig)|how much (is|for|does) (the |this |my )?(plan|app|drillrig)\b|பிளான்|வேலிடிட்டி/i, /how to|epdi/i],
    ['refer', /\brefer(ral|rals|red)?\b|\b(my|share).*\bcode\b|friend.*(join|earn)|ரெஃபரல்/i, /how to|epdi|coupon/i],
    ['support', /\b(call|contact|phone|number|talk|speak|help ?line|customer care)\b.*\b(drillrig|support|you guys|company support)\b|\b(drillrig|support)\b.*\b(call|contact|phone|number|help)\b|\btickets?\b|customer care|complaint/i],
    ['approvals', /\bapprovals?\b|waiting for (my|the) (ok|okay|approval)|asked for my (ok|okay|approval)|\bmy ok\b|அனுமதி.*(காத்|கேட்)/i, /how|epdi/i],
    ['bin', /recycle|\btrash\b|\bbin\b|deleted (bills?|things|customers?|items?)|\brestore\b.*\b(bill|deleted)|azhichadhu|நீக்கின|ரீசைக்கிள்/i, /how|epdi/i],
    ['backup', /\b(last|my|is|data|bills?|cloud)\b.*\b(back ?up|sync(ed)?|saved|safe)\b|\b(back ?up|sync)\b.*\b(status|date|time|on|done|ok|when|last|aach\w*|irukk?a)\b|^\s*(back ?up|sync)\s*$|பேக்கப்/i, /how|epdi|எப்படி|restore|new phone/i],
    ['version', /\b(app|drillrig)?\s*version\b|which version|what.?s new|whats new|new in (the|this) (app|version)|update(d)? app/i],
    ['booklink', /booking (link|requests?|qr|page link)|\b(link|qr)\b.*\bbook|requests? (from|by) customers?|online booking|customer.*request|புக்கிங் லிங்க்/i, /how|epdi/i],
    ['meter', /compressor.*(hours?|hrs|meter|service|reading|mani)|\b(hour|km) ?meter\b|\bmeter reading|\b(oil|filter|grease) (change|service)|(next|vehicle|lorry|rig|engine) service|service (due|date|next|eppo|pending)|கம்ப்ரஸர்/i, /hammer|how to|epdi|insurance|bit/i],
    ['value', /(value|worth|price|cost) of (my |the |all )*(rigs?|vehicles?|lorry|assets?)|(vehicles?|assets?|rigs?) (value|worth)|asset/i],
    ['vehicles', /how many (rigs?|vehicles?|lorr\w+)|(list|my|all|enna|ethana).*\b(vehicles?|vandi\w*|lorr\w+)|(vehicle|vandi|lorry|rig|registration|compressor) (no|num?ber)s?\b|\b(rigs?|vehicles?|vandi) (list|irukk?u)|வண்டி (நம்பர்|எத்தனை)|எத்தனை (ரிக்|வண்டி)/i, /insurance|service|fc|permit|tax|diesel|how to|epdi|bore|feet|adi|due/i],
    ['people', /how many (staffs?|workers?|people|drivers?|operators?|helpers?|labou?rs?)\b(?!.*(came|come|leave|absent|today|worked|vand))|\b(staff|worker|driver|operator|helper) (list|names?|count)|who is (the|my|our) (driver|operator|helper|manager)|\b(driver|helper|operator) (yaar|yaaru|name|peru)|ஸ்டாஃப் (லிஸ்ட்|எத்தனை)|டிரைவர் யார்/i, /best|most|came|today|leave|salary|sambalam|how to|epdi/i],
    ['team', /how many (managers?|users?|partners?)|who (uses|is using|can see|can use|has) (the |my |this )*app|\b(my|app|office) (team|users?)\b|team (list|members?)|app users?|யார்.*ஆப்/i, /how to|epdi/i],
    ['hours', /(how many|total|drilling|work(ed|ing)?|ethana) (hours|hrs|mani neram)\b(?!.*(staff|he |she ))|hours (worked|drilled|of drilling|run)|எத்தனை மணி நேரம்/i, /compressor|staff|per hour|how to/i],
    ['rates', /\b(my|our|unga|enga|current|all) rates?\b|\brate (card|list|chart)\b|\brates? (for|of) (\d+ to \d+|\d+-\d+|each|every|7|10|5|4\.75|casing|pipe|re|old|bata|weld|transport)|\b(casing|pipe|re-?\s?bore|old bore|bata|welding|transport|collar|cap|4\.75.*|\d+ ?(inch|")) (rate|charge|price)s?\b|slab rates?|ரேட் (கார்டு|லிஸ்ட்)|என் ரேட்/i, /how to|change|epdi|eppadi|add|set|new rate|diesel|maath|(?<!to |-|\d)\d+ ?(feets?|foot|ft|adi) ?(rate|price)?\s*$|hammer|\bbits?\b|purchase|bought|cost of/i],
    ['bought', /\b(bought|purchased?|purchases|vaangi\w*|vaangu\w*)\b|வாங்கின/i, /diesel|how to|epdi|date|when|\bbits? bought|hammer bought date|dealer|baaki|due|balance|expense|order|advance|kammi|பாக்கி/i],
    ['toolinfo', /how many (bits?|hammers?|ob hammers?|button bits?)\b(?!.*(feet|sharpen|repair|worn))|\b(bits?|hammers?)\b.*\b(bought|purchase) (date|on|when)|when.*\b(bought|purchased)\b.*\b(bits?|hammers?)|\b(bits?|hammers?)\b.*\b(sharpen\w*|serviced?)\b.*(times|many|how|last)|\b(button )?(bits?|hammers?) (cost|price|list|rate)\b|hammer service/i, /how to|epdi|left|life/i],
    ['discount', /\bdiscounts?\b|தள்ளுபடி|kuraichu/i, /how|epdi|add|can i/i],
    ['spendmonths', SPEND_MONTHS, /diesel|profit|laabam|salary|sambalam|how to|epdi (add|podu)/i],
    ['bestmonth', /\b(best|worst|highest|lowest) (bill(ing)? |sales? |work )?(month|maasam|masam)\b|\b(which|entha|endha) (month|maasam|masam)\b.*\b(best|worst|high\w*|low\w*|most|more|good|adhigam|kammi|top)\b|month wise|monthly (bills?|sales?|list)|maasam maasam/i, /rig|operator|customer|agent|expense|selavu|profit|diesel|staff|spent/i],
    ['smallbore', /\b(smallest|shortest|lowest|least|chinna) (bores?|depth)|\bleast deep/i],
    ['rebore', /\bre-?\s?bores?\b|reborn bore|old bore deepen|ரீ-?\s?போர்/i, /rate|price|how|epdi|evlo aagum|cost/i],
    ['hire', /\bhired? rigs?\b|rigs? (i|we) hire|vaadagai rig|vadagai rig|வாடகை ரிக்/i, /how|epdi/i],
    ['billcount', /\b(total|number of|count of) bills\b(?!.*(due|pending|unpaid|today|gst))|how many bills( in total| till now| so far)?\s*\??$|bills? count|all bills count|மொத்த பில்/i],
];
/** The same subjects in Hindi, Kannada, Telugu, Malayalam and Tamil letters, and a plain "my plan" in any of them written in English letters. */
const HOWTO = /कैसे|kaise|ಹೇಗೆ|hege|ఎలా|\bela\b|എങ്ങനെ|engane|எப்படி|epdi|eppadi|how/i;
const WORLD = [
    ['plan', /^(?!.*\b(bore|drill|tomorrow|naal\w*|today|work)\b).*\b(mera|meri|hamara|nanna|namma|naa|na|ente|enoda|ennoda|enga|unga|my|our)\b.*\bplan\b|(प्लान|ಪ್ಲಾನ್|ప్లాన్|പ്ലാൻ|பிளான்|ப்ளான்|வேலிடிட்டி|वैलिडिटी)/i],
    ['refer', /रेफर|ರೆಫರ್|రెఫర్|റഫർ|ரெஃபர்|ரெபர்/i], ['backup', /बैकअप|ಬ್ಯಾಕಪ್|బ్యాకప్|ബാക്കപ്പ്|பேக்அப்/i], ['bin', /रीसायकल|ರೀಸೈಕಲ್|రీసైకిల్|റീസൈക്കിൾ/i],
    ['company', /(gst|जीएसटी|ಜಿಎಸ್‌ಟಿ|జీఎస్టీ|ജിഎസ്ടി|ஜிஎஸ்டி)\s*(नंबर|ನಂಬರ್|నంబర్|നമ്പർ|நம்பர்)/i], ['vehicles', /(गाड़ी|गाडी|ಗಾಡಿ|ವಾಹನ|బండి|వాహనం|വണ്ടി|வண்டி)\s*(नंबर|ನಂಬರ್|నంబర్|നമ്പർ|நம்பர்)/i],
    ['discount', /डिस्काउंट|ಡಿಸ್ಕೌಂಟ್|డిస్కౌంట్|ഡിസ്കൗണ്ട്|டிஸ்கவுண்ட்/i], ['support', /(drillrig|ड्रिलरिग|ಡ್ರಿಲ್‌ರಿಗ್|డ్రిల్‌రిగ్|ഡ്രിൽറിഗ്|டிரில்ரிக்)\s*(नंबर|ನಂಬರ್|నంబర్|നമ്പർ|நம்பர்|phone)/i]
];
/** Other ways to say what the work side already answers. */
const ALIAS = [['work', /^\s*rig \S+ (work|velai|bores?)( today| this month)?\s*\??$/i], ['whoru', /what (all )?can (i|you) (ask|do)|enna ellaam (kekka|theri)/i], ['summary', /^\s*(the |this |my )?(year|month|week|day)'?s? (total|summary)\s*\??$/i], ['howto', /^\s*(change|edit|maathanum)?\s*(my )?(mobile|phone|login) (number )?(change|maathanum)|change (my )?(mobile|phone) number|convert (a |the )?quot|export (to )?(excel|pdf)|(download|print|share) (the |my |a )*(full |work |month )*(report|bill|excel|pdf)|^\s*(work|bore|full|month) report\s*$|apply (a |my )*coupon|\bcoupon\b|(send|share|print) (a |the |my )*bill\b|bill (design|look|colou?r|format)|change (the |my )*(bill )?(colou?r|language|theme|logo)|delete (a |the |my )*(bill|account)|\baadhaa?r\b|police|quick menu|(add|apply|put) gst|^\s*notifications?\s*$|what is grace|grace feet|install|reminder time|attendance time|staff (app|link)|new phone/i]];
export const APP_IDS = [...RULES.map(([id]) => id).filter((id) => id !== 'bits'), 'custin', 'open']; // bits: a subject of the work, answered in askAnswers.js

/** The subject of a sentence about the app itself, or ''. places = the villages it names. */
export function appSubject(text, { app = null, places = [] } = {}) {
    const t = String(text || '').normalize('NFC').trim(); if (t.length < 3 || t.split(/\s+/).length > 9) return ''; // a long sentence is about the work
    if (places.length && /^\s*(\w+ ){0,3}customers?( list)?( in| at| from|$)|la (ethana )?customers?/i.test(t) && !/due|pay|baaki|balance|pending|best|new/i.test(t)) return 'custin';
    const hit = RULES.find(([, re, not]) => re.test(t) && !(not && not.test(t))); if (hit) return hit[0];
    const far = HOWTO.test(t) ? null : WORLD.find(([, re]) => re.test(t)); if (far) return far[0];
    const other = ALIAS.find(([, re]) => re.test(t)); if (other && (other[0] !== 'howto' || matchTopics(t, 1).length)) return other[0];
    return app && DO.test(t) && !/\b(today|month|week|year|yesterday)\b/i.test(t) && !/^\s*(show|start)\b.*\b(due|balance|profit)/i.test(t) && t.split(/\s+/).length <= 6 && !/\d{3,}/.test(t) && pageIn(app, t) ? 'open' : '';
}
export const APP_ANSWERS = { plan, refer, support, company, team, approvals, backup, version, bin, booklink, vehicles, meter, value, people, hours, rates, bought, toolinfo, billno, billcount, discount, bestmonth, spendmonths, smallbore, rebore, custin, hire, open, about, cancelled };
