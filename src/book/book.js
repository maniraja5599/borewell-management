// The customers' page of one business: drillrig.in/b/?murugan-borewells (owner's pick A, 26 Dec 2026; server: SQL 0073).
// No app, no sign-in, no price. It must open fast on any phone: nothing of the app is loaded here.
import '../platform/oldPhones.js'; // first: commands an old Chrome does not know
import { CLOUD } from '../config/cloud.js';
import { indianMobile, MOBILE_HELP } from '../core/phone.js';

const $ = (id) => document.getElementById(id);
const slug = ((/^\?([^&=]+)/.exec(location.search) || [])[1] || '').toLowerCase();
const form = $('form');
let company = '';
let loc = null;

async function rpc(name, args) {
    const stop = new AbortController();
    const t = setTimeout(() => stop.abort(), 20000);
    try {
        const res = await fetch(`${CLOUD.supabaseUrl}/rest/v1/rpc/${name}`, { method: 'POST', signal: stop.signal, headers: { 'Content-Type': 'application/json', apikey: CLOUD.supabasePublishableKey }, body: JSON.stringify(args) });
        if (!res.ok) throw new Error(String(res.status));
        return await res.json();
    } finally { clearTimeout(t); }
}
const nice = (p) => `${p.slice(0, 5)} ${p.slice(5)}`;
/** The last card: sent, or cannot send, with the number to call. */
function end(title, text, { phone = '', tick = false, again = false } = {}) {
    $('wait').hidden = true; $('ask').hidden = true; $('done').hidden = false;
    $('tick').style.display = tick ? '' : 'none';
    $('doneT').textContent = title; $('doneP').textContent = text;
    $('call').hidden = !phone; $('again').hidden = !again;
    if (phone) { $('call').href = `tel:+91${phone}`; $('call').textContent = `Call ${nice(phone)}`; }
    window.scrollTo(0, 0);
}
const say = (text, field = '') => {
    $('say').hidden = !text; $('say').textContent = text;
    for (const f of ['name', 'phone', 'village']) $(`f${f[0].toUpperCase()}${f.slice(1)}`).classList.toggle('is-bad', f === field);
    if (field) { const box = $(`f${field[0].toUpperCase()}${field.slice(1)}`); box.after($('say')); form.elements[field].focus(); } // the words stand under their box
    else if (text) { $('send').before($('say')); $('say').scrollIntoView({ block: 'nearest' }); }
};

async function open() {
    $('wait').hidden = false; $('done').hidden = true;
    if (!slug) { end('This link is not complete', 'Ask the borewell company to send you the link again.'); return; }
    let r;
    try { r = await rpc('drillrig_book_page', { p_slug: slug }); } catch { end('No internet', 'Check your internet and try again.', { again: true }); return; }
    if (!r?.found) { end('This link is wrong or old', 'Ask the borewell company to send you the link again.'); return; }
    company = r.name || 'the company';
    document.title = `Book a bore: ${company}`;
    $('name').textContent = company;
    $('place').hidden = !r.place; $('place').textContent = r.place || '';
    if (!r.on) { end('No booking here now', `${company} does not take bookings on this page now.${r.phone ? ' Please call.' : ''}`, { phone: r.phone || '' }); return; }
    $('wait').hidden = true; $('ask').hidden = false;
    $('send').textContent = `Send to ${company}`;
    $('who').textContent = `This goes to ${company}. They call you back.`;
}

$('loc').addEventListener('click', () => {
    const b = $('loc');
    if (loc) { loc = null; b.classList.remove('is-on'); b.textContent = 'Send my location too'; return; }
    const no = (text) => { b.disabled = false; b.textContent = text; };
    if (!navigator.geolocation) { no('This phone gives no location'); return; }
    b.disabled = true; b.textContent = 'Finding your place…';
    navigator.geolocation.getCurrentPosition(
        (p) => { loc = { lat: p.coords.latitude, lng: p.coords.longitude }; b.disabled = false; b.classList.add('is-on'); b.textContent = '✓ Location added. Tap to remove'; },
        (e) => no(e.code === 1 ? 'Location is not allowed. You can send without it' : 'Location not found. Tap to try again'),
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
});

form.addEventListener('input', () => { if (!$('say').hidden) say(''); });
form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if ($('send').disabled) return;
    const v = (n) => String(form.elements[n].value || '').trim();
    const phone = indianMobile(v('phone'));
    if (!v('name')) { say('Type your name.', 'name'); return; }
    if (!phone) { say(MOBILE_HELP, 'phone'); return; }
    if (!v('village')) { say('Type the village or place.', 'village'); return; }
    say('');
    $('send').disabled = true; $('send').textContent = 'Sending…';
    try {
        const r = await rpc('drillrig_book_send', { p_slug: slug, p: { name: v('name'), phone, village: v('village'), job: v('job'), when: v('when'), website: v('website'), ...(loc || {}) } });
        if (r.ok) { end('Sent', `${company} got your request. They call you on ${nice(phone)}.`, { phone: r.phone || '', tick: true }); return; }
        if (r.phone) { end('Not sent', r.error, { phone: r.phone }); return; }
        say(r.error || 'Not sent. Try again.', r.field || '');
    } catch { say('Not sent. Check your internet and try again.'); }
    $('send').disabled = false; $('send').textContent = `Send to ${company}`;
});
$('again').addEventListener('click', open);
open();
