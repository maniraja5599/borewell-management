// The script for the owner's Gmail, run here with a pretend Gmail (src/admin/bankScript.js).
import { describe, it, expect } from 'vitest';
import { bankScript } from '../src/admin/bankScript.js';
import { scriptState } from '../src/admin/bankPage.js';
import { paiseText, upiLink } from '../src/features/pay/payMath.js';
import { waiting } from '../src/features/pay/payExact.js';

const OK = 'mx.google.com; dkim=pass header.i=@canarabank.com header.s=x; spf=pass (google.com: domain of a@ncmail.canarabank.com designates 1.1.1.1 as permitted sender) smtp.mailfrom=a@ncmail.canarabank.com; dmarc=pass (p=REJECT sp=REJECT dis=NONE) header.from=canarabank.com';
const body = (inr, utr, from = 'SELVAM K') => `Dear Customer,\r\n\r\nThanking you for banking with Canara Bank.\r\n\r\nAn amount of INR ${inr} has been CREDITED on 26/12/26 to your account  XXXX0000 from ${from} with UPI Ref No.:${utr}. Total Available Balance INR 1,455.84.If you are not expecting this credit`;
function world(mails, { status = 200 } = {}) {
    const props = {}; const sent = []; let triggers = [];
    const thread = { getLastMessageDate: () => new Date(Math.max(...mails.map((m) => m.at))), getMessages: () => mails.map((m, i) => ({ getId: () => m.id || `m${i}`, getDate: () => new Date(m.at), getPlainBody: () => m.body, getHeader: () => m.head ?? OK })) };
    const g = {
        ScriptApp: { getProjectTriggers: () => triggers, deleteTrigger: () => { triggers = []; }, newTrigger: (n) => ({ timeBased: () => ({ everyMinutes: (k) => ({ create: () => triggers.push(`${n} ${k}`) }) }) }) },
        PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null, setProperties: (o) => Object.assign(props, o), deleteAllProperties: () => Object.keys(props).forEach((k) => delete props[k]) }) },
        LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
        GmailApp: { search: () => (mails.length ? [thread] : []) },
        UrlFetchApp: { fetch: (url, o) => { sent.push({ url, ...JSON.parse(o.payload) }); return { getResponseCode: () => g.status }; } }, status
    };
    const code = bankScript({ url: 'https://s.example', anon: 'ANON', secret: 'SECRET' });
    const f = new Function(...Object.keys(g), `${code}; return { start, look, readMail };`)(...Object.values(g));
    return { ...f, sent, props, g, triggers: () => triggers };
}
describe('the script in Gmail', () => {
    it('reads amount, UPI number and name; the balance and the account number never leave', () => {
        const w = world([{ at: Date.now() - 5e3, body: body('1,248.63', '434512345678') }]); w.start();
        expect(w.triggers()).toEqual(['look 1']);
        expect(w.sent).toHaveLength(1);
        expect(w.sent[0]).toMatchObject({ url: 'https://s.example/rest/v1/rpc/drillrig_bank_mail', p_key: 'SECRET', p: [{ utr: '434512345678', paise: 124863, payer: 'SELVAM K', sure: true }] });
        expect(JSON.stringify(w.sent)).not.toMatch(/1,?455|XXXX/);
    });
    it('one mail is sent once; many in one conversation are all read, 20 in one call', () => {
        const mails = Array.from({ length: 25 }, (_, i) => ({ at: Date.now() - i * 1000, body: body(`${i + 1}.37`, `4345123456${String(i).padStart(2, '0')}`) }));
        const w = world(mails); w.look(); w.look(); w.look();
        expect(w.sent.map((s) => s.p.length)).toEqual([20, 5]);
        mails.push({ id: 'new', at: Date.now() + 1000, body: body('9.09', '434512345699') }); w.look();
        expect(w.sent.at(-1).p.map((x) => x.paise)).toEqual([909]);
    });
    it('nothing new: quiet, and "I am running" twice an hour', () => {
        const w = world([]); w.look(); w.look(); expect(w.sent.map((s) => s.p)).toEqual([[]]);
        w.props.said = String(Date.now() - 31 * 60000); w.look(); expect(w.sent).toHaveLength(2);
    });
    it('the server did not take it: the mail is not forgotten', () => {
        const mails = [{ at: Date.now(), body: body('5.55', '434512345677') }];
        const w = world(mails, { status: 500 }); expect(() => w.look()).toThrow(/did not take/); expect(w.props.seen).toBeUndefined();
    });
    it('a mail that only looks like the bank is not "sure"; money that went out is not read', () => {
        const { readMail } = world([]);
        const s = (head) => readMail(body('5.00', '434512345677'), head).sure;
        expect([s(OK), s(''), s(OK.replace('dmarc=pass', 'dmarc=fail')), s(OK.replace('header.from=canarabank.com', 'header.from=canarabank.com.evil.in')), s(`evil.in; ${OK}`)]).toEqual([true, false, false, false, false]);
        expect(readMail('An amount of INR 500.00 has been DEBITED on 26/12/26 from your account to X with UPI Ref No.:434512345678', OK)).toBeNull();
    });
});
describe('the amount in the app', () => {
    it('₹1,248.63 in words and in the UPI link; a round sum as before', () => {
        expect([paiseText(124863), paiseText(14810), paiseText(12345678)]).toEqual(['₹1,248.63', '₹148.10', '₹1,23,456.78']);
        expect(upiLink(1248.1)).toMatch(/am=1248\.10&/); expect(upiLink(1499)).toMatch(/am=1499&/); expect(upiLink(1)).toMatch(/pa=manirajacanara%40ybl/);
    });
    it('the script is working, stopped, or not there', () => {
        const at = (m) => new Date(Date.now() - m * 60e3).toISOString();
        expect([scriptState(null), scriptState({ made_at: at(5) }), scriptState({ made_at: at(500), seen_at: at(40) }), scriptState({ made_at: at(500), seen_at: at(120) })]).toEqual(['none', 'new', 'ok', 'late']);
        expect(waiting('c1')).toBeNull();
    });
});
