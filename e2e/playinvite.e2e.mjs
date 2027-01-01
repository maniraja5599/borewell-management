// "Help us launch on Play Store" (22 Dec 2026): asked once, waits its turn, keeps the mail, install page; the server is faked.
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish, rpcStub, popupProblems } = await startHarness('playinvite');
const RIG = '00000000-0000-4000-8000-00000000dd01';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
let srv = { state: 'ask', login: 'raju.borewells@gmail.com', mail: null, name: 'Raju' };
const calls = [];
rpcStub('drillrig_tester_me', () => { calls.push(['me']); return srv; });
rpcStub('drillrig_tester_shown', () => { calls.push(['shown']); if (srv.state === 'ask') srv = { ...srv, state: 'later' }; return null; });
rpcStub('drillrig_tester_answer', (b) => { calls.push(['answer', b]); srv = { ...srv, state: b.p_yes ? 'yes' : 'no', mail: b.p_yes ? b.p_mail : null }; return { ok: true, ...srv }; });
rpcStub('drillrig_push_save', (b) => { calls.push(['save', b]); return { ok: true }; });
rpcStub('drillrig_push_items', () => null);
const n = (k) => calls.filter((c) => c[0] === k).length;
const top = () => app(() => document.querySelector('.pi-sheet')?.innerText.replace(/\s+/g, ' ') || '');
const tap = (re) => app((src) => { const b = [...document.querySelectorAll('.pi-sheet .pi-btn')].find((x) => new RegExp(src).test(x.textContent.trim())); b?.click(); return !!b; }, re.source);
const shot = (name) => p.screenshot({ path: `${OUT}/${name}.png` });
const access = (user = 'u1') => app((RIG, user) => localStorage.setItem('drillrig_access_v1', JSON.stringify({ userId: user, userName: 'Raju', companyId: 'c1', companyName: 'Sri Murugan Borewells', role: 'owner', perms: {},
    rigs: [{ id: RIG, name: 'Rig 1', bill_prefix: 'SM', is_default: true, active: true, archived: false }], companies: [], invites: [], currentRigId: RIG, updatedAt: Date.now() })), RIG, user);
const reopen = async (ms = 13500, tab = 'tab-history') => { await app(() => localStorage.removeItem('drillrig_auto_popup_day')); await p.reload({ waitUntil: 'networkidle0' }); await app((t) => window.boreBillApp.switchTab(t), tab); await wait(ms); };
const forget = () => app(() => localStorage.removeItem('drillrig_play_invite'));

await freshCompany();
await step('A not for a computer / iPhone', async () => {
    await access(); await reopen(6500);
    check('A1 no popup and the server is not asked', !(await top()) && n('me') === 0, calls);
});
await p.setUserAgent(ANDROID);
await p.evaluateOnNewDocument(() => { // a phone that gives a push address when asked
    let perm = 'default';
    Object.defineProperty(Notification, 'permission', { get: () => perm, configurable: true });
    Notification.requestPermission = async () => (perm = 'granted');
    PushManager.prototype.getSubscription = async () => null;
    PushManager.prototype.subscribe = async () => ({ toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/x', keys: { p256dh: 'p'.repeat(80), auth: 'a'.repeat(22) } }) });
});
await step('B waits: New Bill open, another popup open', async () => {
    await reopen(12500, 'tab-bill');
    check('B1 never over a bill being made', !(await top()) && n('me') === 1, calls);
    await app(() => { window.boreBillApp.switchTab('tab-history'); window.boreBillApp.openHelp(); }); await wait(8500);
    check('B2 waits while another popup is open', !(await top()));
    await app(() => document.querySelector('.tt-sheet .is-close').click()); await wait(12000);
    check('B2b not right after the other popup is closed', !(await top()));
    await wait(12500);
    const t = await top();
    check('B3 then it comes: the question with both answers', /Help us bring this app to Play Store/.test(t) && /Interested/.test(t) && /Not interested/.test(t) && n('shown') === 1, t);
    check('B4 Play Store 3D picture in the head and big in the popup; nothing overlaps', (await app(() => document.querySelectorAll('.pi-sheet svg.ic3d').length)) >= 2 && !(await popupProblems('ask')).length, await popupProblems('ask'));
    await shot('1_ask');
});
await step('C interested → mail → thank you', async () => {
    await tap(/^Interested$/); await wait(300);
    check('C1 shows the known mail', /Is this your Play Store mail\?/.test(await top()) && /raju\.borewells@gmail\.com/.test(await top()), await top());
    await shot('2_mail');
    await tap(/Use another Gmail/); await wait(300);
    await p.type('#piMail', 'raju play'); await tap(/Save this mail/); await wait(200);
    check('C2 a wrong mail is not sent', /Check the mail/.test(await top()) && n('answer') === 0, await top());
    check('C2b nothing overlaps on the mail page', !(await popupProblems('mail')).length, await popupProblems('mail'));
    await shot('3_other');
    await tap(/^Back$/); await wait(200); await tap(/this mail is OK/); await wait(600);
    const t = await top();
    check('C3 saved: thank you, launch partner', /Thank you, Raju!/.test(t) && /launch partner/.test(t) && JSON.stringify(calls.at(-1)) === JSON.stringify(['answer', { p_yes: true, p_mail: 'raju.borewells@gmail.com' }]), calls.at(-1));
    await wait(700); await shot('4_thanks');
    check('C3b offers the phone message, says what else comes', /Tell me on this phone/.test(t) && /new bills, payments and reminders/.test(t), t);
    check('C3c nothing overlaps on the thank you page', !(await popupProblems('thanks')).length, await popupProblems('thanks'));
    await tap(/Tell me on this phone/); await wait(900);
    const t2 = await top();
    check('C3d phone alerts on: saved for this phone, the line changes', n('save') === 1 && /Phone alerts are on/.test(t2) && /message on this phone when it is ready/.test(t2) && !/Tell me on this phone/.test(t2), t2);
    await tap(/^OK$/); await wait(200);
    await app(() => window.boreBillApp.switchTab('tab-brand')); await wait(400);
    check('C4 Menu tile says it is being added', /Play Store app\s*We are adding you/.test(await app(() => document.getElementById('menuTiles').innerText)));
    await shot('5_menu');
});
await step('D asked once', async () => {
    await reopen();
    check('D1 no popup again after yes', !(await top()));
    srv = { ...srv, state: 'later', mail: null }; await forget(); await reopen();
    check('D2 shown but not answered: no popup again, Menu has it', !(await top()) && await app(() => { window.boreBillApp.switchTab('tab-brand'); return /Help us launch it/.test(document.getElementById('menuTiles').innerText); }));
    await app(() => window.boreBillApp.openPlayInvite()); await wait(300); await tap(/^Not interested$/); await wait(600);
    check('D3 not interested: closed, saved, gone from Menu', !(await top()) && calls.at(-1)[1].p_yes === false && !(await app(() => /Play Store app/.test(document.getElementById('menuTiles').innerText))), calls.at(-1));
    await reopen(9500); check('D4 and never asked again', !(await top()));
});
await step('E added → ready page once, join then install', async () => {
    srv = { ...srv, state: 'added', mail: 'raju.play@gmail.com' }; await forget();
    await app(() => { window.__opened = []; });
    await reopen(14000);
    await app(() => { window.__opened = []; window.open = (u) => { window.__opened.push(u); return null; }; });
    const t = await top();
    check('E1 "ready" opens by itself, with both mails named right', /Your Play Store app is ready/.test(t) && /Pick raju\.play@gmail\.com/.test(t) && /sign in with raju\.borewells@gmail\.com/.test(t) && /14 days/.test(t), t);
    check('E2 nothing overlaps', !(await popupProblems('ready')).length, await popupProblems('ready'));
    await app(() => { document.querySelector('.pi-sheet .tt-body').scrollTop = 0; }); await shot('6_ready');
    await tap(/Open the join page/); await wait(700); await tap(/^Open Play Store$/); await wait(200);
    check('E3 join page, then the store page', JSON.stringify(await app(() => window.__opened)) === JSON.stringify(['https://play.google.com/apps/testing/in.drillrig.app', 'https://play.google.com/store/apps/details?id=in.drillrig.app']), await app(() => window.__opened));
    await reopen(); check('E4 not by itself a second time', !(await top()));
    await p.goto(`${(await app(() => location.origin))}/index.html?playapp=1`, { waitUntil: 'networkidle0' }); await wait(3500);
    check('E5 the phone message opens it, address cleaned', /Your Play Store app is ready/.test(await top()) && !(await app(() => /playapp/.test(location.search))));
});
await step('H on Play Store: everyone, once', async () => {
    srv = { state: 'store', login: 'raju.borewells@gmail.com', mail: null, name: 'Raju', bills: false, partner: false }; await forget(); await reopen();
    const t = await top();
    check('H1 "DrillRig is on Play Store" with the mail to sign in with', /DrillRig is on Play Store/.test(t) && /raju\.borewells@gmail\.com/.test(t) && /Install from Play Store/.test(t) && !(await popupProblems('store')).length, t);
    await shot('9_store');
    await app(() => { window.__opened = []; window.open = (u) => { window.__opened.push(u); return null; }; });
    await tap(/Install from Play Store/); await wait(300);
    check('H2 opens the store page and closes', (await app(() => window.__opened[0])) === 'https://play.google.com/store/apps/details?id=in.drillrig.app' && !(await top()));
    await reopen(9500); check('H3 not by itself again; Menu has it', !(await top()) && await app(() => { window.boreBillApp.switchTab('tab-brand'); return /Install it now/.test(document.getElementById('menuTiles').innerText); }));
    await p.goto(`${(await app(() => location.origin))}/index.html?playapp=1`, { waitUntil: 'networkidle0' }); await wait(3500);
    check('H4 the phone message opens it', /DrillRig is on Play Store/.test(await top()));
    srv = { ...srv, state: 'ask' }; await forget(); await reopen(6000);
    await app(() => window.boreBillApp.openPlayInvite()); await wait(400);
    check('H5 somebody without a bill is not told that they make bills', /already use DrillRig/.test(await top()) && !/make your bills/.test(await top()), await top());
});
await step('F another person on the same phone', async () => {
    srv = { state: 'none', login: 'x@gmail.com', mail: null, name: '' }; await access('u2'); await reopen(5500);
    check('F1 sees nothing of the first person', !(await top()) && !(await app(() => { window.boreBillApp.switchTab('tab-brand'); return /Play Store app|Launch partner/.test(document.getElementById('tab-brand').innerText); })));
});
await step('G narrow phone, 360', async () => {
    srv = { state: 'later', login: 'sri.murugan.borewells.namakkal.office@gmail.com', mail: null, name: 'Raju' }; await access('u1'); await forget();
    await p.setViewport({ width: 360, height: 640, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true });
    await reopen(6000); await app(() => window.boreBillApp.openPlayInvite()); await wait(900);
    check('G1 question fits', !(await popupProblems('360')).length, await popupProblems('360')); await shot('7_360_ask');
    await tap(/^Interested$/); await wait(400);
    check('G2 long mail stays inside', (await app(() => { const b = document.querySelector('.pi-mail b'); return b.scrollWidth <= b.clientWidth + 1; })) && !(await popupProblems('360m')).length); await shot('8_360_mail');
});
await finish();
