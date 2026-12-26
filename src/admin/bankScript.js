// The small script for the owner's own Gmail (Google Apps Script; owner, 26 Dec 2026; server: SQL 0070). Every minute it reads the
// new "credited" mails of Canara Bank and sends four things: UPI number, amount, name of the payer, time. The balance and the account
// number stay in the mail. "sure" is only true when Google checked that the mail really comes from the bank (dmarc=pass).
const CODE = String.raw`
var SERVER = '%URL%/rest/v1/rpc/drillrig_bank_mail';
var APP_KEY = '%ANON%';
var SECRET = '%SECRET%';

// Run this one once: it looks every minute from now on.
function start() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('look').timeBased().everyMinutes(1).create();
  PropertiesService.getScriptProperties().deleteAllProperties();
  look();
}

function look() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    var box = PropertiesService.getScriptProperties();
    var now = Date.now();
    var threads = GmailApp.search('from:canarabank@canarabank.com newer_than:2d', 0, 10);
    var last = threads.reduce(function (n, t) { return Math.max(n, t.getLastMessageDate().getTime()); }, 0);
    var fresh = String(last) !== box.getProperty('last');
    if (!fresh && now - Number(box.getProperty('said') || 0) < 30 * 60000) return; // nothing new; twice an hour it says "I am running"
    var seen = JSON.parse(box.getProperty('seen') || '[]');
    var ids = []; var list = [];
    if (fresh) threads.forEach(function (t) {
      t.getMessages().forEach(function (m) {
        if (now - m.getDate().getTime() > 2 * 86400000 || seen.indexOf(m.getId()) >= 0) return;
        ids.push(m.getId());
        var x = readMail(m.getPlainBody(), m.getHeader('Authentication-Results'));
        if (x) { x.at = m.getDate().toISOString(); list.push(x); }
      });
    });
    for (var i = 0; i === 0 || i < list.length; i += 20) send(list.slice(i, i + 20));
    box.setProperties({ last: String(last), said: String(now), seen: JSON.stringify(seen.concat(ids).slice(-300)) });
  } finally { lock.releaseLock(); }
}

function readMail(text, checked) {
  var t = String(text || '').replace(/\s+/g, ' ');
  var m = /amount of INR ([\d,]+(?:\.\d{1,2})?) has been CREDITED .*? from (.*?) with UPI Ref No\.? ?: ?(\d{12})\b/i.exec(t);
  if (!m) return null;
  var h = String(checked || '');
  return { utr: m[3], paise: Math.round(Number(m[1].replace(/,/g, '')) * 100), payer: m[2].slice(0, 60),
    sure: /^\s*mx\.google\.com;/.test(h) && /\bdmarc=pass\b[^;]*header\.from=canarabank\.com(?![\w.-])/.test(h) };
}

function send(list) {
  var r = UrlFetchApp.fetch(SERVER, { method: 'post', contentType: 'application/json', headers: { apikey: APP_KEY },
    payload: JSON.stringify({ p_key: SECRET, p: list }), muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('DrillRig did not take it (' + r.getResponseCode() + '). It tries again in a minute.');
}
`;
export const bankScript = ({ url, anon, secret }) => CODE.replace('%URL%', url).replace('%ANON%', anon).replace('%SECRET%', secret).trim();
