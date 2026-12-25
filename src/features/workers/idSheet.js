// Two pages about one staff person (owner, 25 Dec 2026):
//   openIdSheet     board 25: the Aadhaar number, locked. Show = 30 seconds, who may open it, who opened it
//   openForPolice   board 26: "For police or hospital": who they are, whom to call, the last bore, as a page (PDF)
// The number is drawn only while it is shown: closing, or leaving the app, takes it off the screen.
import { can, getRole } from '../../cloud/access.js';
import { el, btn, openSheet } from '../../ui/sheet.js';
import { lineRow, lineBox, lineBtn, kvBox } from '../../ui/lineRow.js';
import { pickFrom } from '../../ui/ledger.js';
import { paintIcons } from '../../ui/icon.js';
import { dialMobile, showMobile } from '../../core/phone.js';
import { canShoot, paperPdf } from '../../ui/paperShot.js';
import { fileSafe, shareOrSave } from '../../ui/saveFile.js';
import { noteError } from '../../cloud/errorLog.js';
import { shortDate } from '../tools/toolsMath.js';
import { workerAvatar } from './workerLook.js';
import { typeOf } from './workersMath.js';
import { isActive } from './attendanceMath.js';
import { masked, spaced } from './aadhaar.js';
import { SHOW_SECONDS, allowId, idInfo, mayOpenIds, openId } from './idLock.js';
import { readWorkers } from './staffForm.js';
import { readAttendance } from './attendanceUI.js';
import { billRigId, multiRig } from '../team/rigFilter.js';
import { isHired } from '../../core/hired.js';

const ROLE = { manager: 'Manager', office: 'Office staff' };
const findW = (id) => readWorkers().find((x) => x?.id === id) || null;
const when = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : `${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}, ${d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}`; };

/** The number behind a Show button: { el, btn, hide, number() }. onOpen after it was opened. */
function lockedNumber(w, { say, onOpen, seconds = SHOW_SECONDS } = {}) {
    const text = el('strong', { class: 'id-no', text: masked(w) });
    const left = el('small', { hidden: true });
    let full = '';
    let timer = 0;
    const hide = () => { clearInterval(timer); full = ''; text.textContent = masked(findW(w.id) || w); left.hidden = true; b.hidden = false; b.disabled = false; };
    const away = () => { if (document.visibilityState !== 'visible') hide(); };
    const b = lineBtn('Show', async () => {
        b.disabled = true;
        try { full = spaced(await openId(w.id)); } catch (e) { b.disabled = false; say(e.message); return; }
        if (!text.isConnected) { full = ''; return; }
        text.textContent = full; b.hidden = true;
        let n = seconds;
        if (n) { const tick = () => { left.textContent = `Closes in ${n} seconds`; }; left.hidden = false; tick(); timer = setInterval(() => { n -= 1; if (n <= 0 || !text.isConnected) hide(); else tick(); }, 1000); }
        onOpen?.();
    }, 'is-pri');
    document.addEventListener('visibilitychange', away);
    return { el: el('span', { class: 'su-tx' }, [text, left]), btn: b, hide, number: () => full, end: () => { hide(); document.removeEventListener('visibilitychange', away); } };
}

export function openIdSheet(app, workerId) {
    const w = findW(workerId);
    if (!w || !can('workers')) return null;
    let no = null;
    const sheet = openSheet({ title: 'Aadhaar number', sub: w.name, ic: 'key', onClose: () => no?.end() });
    no = lockedNumber(w, { say: (t) => sheet.say(t), onOpen: () => load() });
    const owner = getRole() === 'owner';
    let info = null;
    let bad = '';
    async function load() { try { info = await idInfo(workerId); bad = ''; } catch (e) { bad = e.message; } draw(); }
    function choose() {
        pickFrom({
            title: 'Who else may open it?', sub: 'One person. You see each time they open one', ic: 'key', value: info.person?.id || '',
            options: [{ key: '', label: 'Nobody', sub: 'Only you' }, ...(info.people || []).map((p) => ({ key: p.id, label: p.name || 'No name', sub: ROLE[p.role] || '' }))],
            onPick: async (id) => { try { await allowId(id); await load(); } catch (e) { sheet.say(e.message); } }
        });
    }
    function draw() {
        if (!sheet.body.isConnected) return;
        const one = info?.person;
        sheet.body.replaceChildren(...[
            lineBox([el('div', { class: 'su-row ln-kv' }, [no.el, no.btn])]),
            ...(owner ? [
                el('p', { class: 'su-lbl', text: 'Who can open it' }),
                lineBox([
                    lineRow({ art: 'worker-office', title: one ? `You and ${one.name}` : 'Only you, the owner', sub: 'The others see the last 4 digits' }),
                    info ? lineRow({ art: 'users', title: 'One person you allow', sub: one ? one.name : info.people?.length ? 'Nobody now' : 'Nobody in your team signs in yet', end: info.people?.length ? lineBtn(one ? 'Change' : 'Choose', choose) : null }) : null
                ]),
                info?.log?.length ? el('p', { class: 'su-lbl', text: 'Opened by' }) : null,
                info?.log?.length ? lineBox(info.log.map((l) => lineRow({ art: 'clock', title: l.mine ? 'You' : l.by || 'Someone', sub: when(l.at) }))) : null,
                bad ? el('p', { class: 'ln-p', text: bad }) : null
            ] : []),
            el('p', { class: 'ln-p', text: 'Locked in the cloud. It is not on any phone, not in a backup, a report or a WhatsApp message.' })
        ].filter(Boolean));
        paintIcons();
    }
    draw();
    if (owner) load();
    return sheet;
}

/**
 * The last bill this person worked on: { billNo, place, day } or null. Work details name only the operator (25 Dec 2026):
 * for the others it is a bore of the rig they were marked at work on that day. attendance = their marks.
 */
export function lastBoreOf(bills, workerId, { attendance = [], sameRig = (b, rigId) => (b.rigId || null) === rigId } = {}) {
    const there = new Map(attendance.filter((a) => a && !a.deleted && a.workerId === workerId && ['present', 'half'].includes(a.status)).map((a) => [a.date, a.rigId || null]));
    const day = (b) => String(b?.billDate || b?.createdAt || '').slice(0, 10);
    let best = null;
    for (const b of bills || []) {
        const k = b?.work;
        const named = k && (k.operatorId === workerId || k.operator2Id === workerId || (k.helperIds || []).includes(workerId));
        const marked = b?.snapshot?.docType === 'INVOICE' && there.has(day(b)) && !isHired(b) && sameRig(b, there.get(day(b)));
        if (!b || b.deleted || (!named && !marked)) continue;
        if (!best || day(b) > day(best)) best = b;
    }
    return best ? { billNo: best.billNo || '', place: String(best.custLocation || '').trim(), day: day(best) } : null;
}
/** A number to call in "Lakshmi, wife 98940 12345" (typed before the mobile had its own box). */
const homePhone = (w) => dialMobile(w.emergencyPhone) || dialMobile((String(w.emergency || '').match(/\+?\d[\d\s-]{8,}\d/) || [''])[0]);

export function openForPolice(app, workerId) {
    const w = findW(workerId);
    if (!w || !can('workers')) return null;
    let no = null;
    const sheet = openSheet({ title: 'For police or hospital', sub: w.name, ic: 'shield', onClose: () => no?.end() });
    no = lockedNumber(w, { say: (t) => sheet.say(t), seconds: 0 });
    no.btn.hidden = true; // until we know this person may open it
    const call = (to) => (to ? el('a', { class: 'ln-btn', href: `tel:${to}` }, ['Call']) : null);
    const bore = lastBoreOf(app?.history, w.id, { attendance: w.type === 'office' ? [] : readAttendance(), sameRig: (b, rigId) => !multiRig() || billRigId(b) === rigId });
    const about = [w.dob ? `Born ${shortDate(w.dob)}` : '', `${typeOf(w.type).label}${w.joinedOn ? ` since ${shortDate(w.joinedOn)}` : ''}`, w.blood ? `Blood ${w.blood}` : '', isActive(w) ? '' : 'Not working here now'].filter(Boolean).join(' · ');
    const rows = () => [
        ['Mobile', showMobile(w.phone), call(dialMobile(w.phone))], ['Home address', w.address], ['Family person', [w.emergency, showMobile(w.emergencyPhone)].filter(Boolean).join(' · '), call(homePhone(w))],
        ['Who sent them', [w.refName, showMobile(w.refPhone)].filter(Boolean).join(' · '), call(dialMobile(w.refPhone))]
    ];
    const lastBore = bore ? [bore.billNo ? `#${bore.billNo}` : '', bore.place, bore.day ? shortDate(bore.day) : ''].filter(Boolean).join(', ') : '';
    const gaps = [['home address', w.address], ['family person', w.emergency], ['Aadhaar number', masked(w)]].filter(([, v]) => !v).map(([k]) => k);

    async function send() {
        if (!canShoot() || typeof window.jspdf === 'undefined') { sheet.say('PDF maker not loaded yet. Check the internet and try again.'); return; }
        const line = (k, v) => (v ? el('div', { class: 'id-pr' }, [el('span', { text: k }), el('strong', { text: v })]) : null);
        const owner = app?.brand || {};
        const paper = el('div', { class: 'id-paper' }, [
            el('div', { class: 'id-ph' }, [el('strong', { text: owner.companyName || 'Borewell company' }), el('span', { text: [owner.address, owner.phones].filter(Boolean).join(' · ') })]),
            el('h1', { text: w.name }), el('p', { text: about }),
            ...rows().map(([k, v]) => line(k, v)), line('Aadhaar number', no.number() || masked(w)), line('Other ID', [w.licence ? `Driving licence ${w.licence}` : '', ...(w.own || []).map((o) => `${o.label} ${o.value}`)].filter(Boolean).join(' · ')), line('Last work place', lastBore),
            el('p', { class: 'id-pf', text: `Given by ${owner.companyName || 'the owner'} on ${when(new Date().toISOString())}. Private: for the police or the hospital only.` })
        ].filter(Boolean));
        const host = el('div', { class: 'sp-share-host' }, [paper]);
        document.body.appendChild(host);
        const go = sheet.body.querySelector('.id-send'); go.disabled = true;
        try { await shareOrSave(app, await paperPdf(paper, w.name), `${fileSafe(w.name) || 'staff'}-details.pdf`, 'application/pdf', w.name); } catch (e) { noteError(e, 'police page'); sheet.say('Could not make the page. Try again.'); } finally { host.remove(); go.disabled = false; }
    }
    sheet.body.replaceChildren(...[
        lineBox([lineRow({ art: workerAvatar(w, 'tt-avatar id-face', 46), title: w.name, sub: about })]),
        kvBox([...rows(), ['Aadhaar', masked(w) ? no.el : '', no.btn], ['Last bore', lastBore]]),
        gaps.length ? el('p', { class: 'ln-p is-warn', text: `Not filled yet: ${gaps.join(', ')}. Add it in Edit, or give ${w.name} the app: they fill it themselves.` }) : null,
        el('p', { class: 'ln-p', text: masked(w) ? 'The full Aadhaar number needs signal. Each opening is noted.' : 'Call 108 for an ambulance, 100 for the police.' }),
        btn('Send as a page (PDF)', { kind: 'pri', ic: 'send', cls: 'tt-wide su-big id-send', onclick: send })
    ].filter(Boolean));
    paintIcons();
    if (masked(w)) mayOpenIds(w.id).then((yes) => { if (yes) no.btn.hidden = false; else no.btn.replaceWith(el('small', { class: 'ln-ask', text: 'Ask the owner' })); });
    return sheet;
}
