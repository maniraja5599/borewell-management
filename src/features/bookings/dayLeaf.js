// The full day, like a page of the daily calendar (owner's pick A, 26 Dec 2026). The arrows go to the next day.
import { el, openSheet } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { todayYmd } from '../workers/workersMath.js';
import { addDays, dayText } from './bookingMath.js';
import { art, wide } from './bookingKit.js';
import { dayFacts, festivalOf, moonSign } from './panchang.js';
import { moonOf, tamilText } from './tamilDate.js';

const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const inUtc = (day, opts) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { ...opts, timeZone: 'UTC' });

/** book = open the booking form with { date }; null when this person cannot book. */
export function openDayLeaf(app, first, { book = null } = {}) {
    let day = first;
    const sheet = openSheet({ title: 'The full day', sub: 'Tamil calendar', ic: 'booking' });
    sheet.body.classList.add('bk');
    const row = (name, value, more) => el('div', { class: 'bk-kv' }, [el('span', { text: name }), el('b', {}, [value, more ? el('small', { text: more }) : null])]);
    const go = (n, label) => el('button', { type: 'button', class: 'bk-arrow', 'aria-label': label, onclick: () => { day = addDays(day, n); draw(); } }, [icon(n > 0 ? 'chevron-right' : 'chevron-left')]);
    function draw() {
        const f = dayFacts(day);
        const w = new Date(`${day}T00:00:00Z`).getUTCDay();
        const fest = festivalOf(day);
        const sign = moonSign(day);
        const special = [fest?.[1], sign === 'new' ? 'Amavasai' : sign === 'full' ? 'Pournami' : '', moonOf(day).text].filter(Boolean).join(', ');
        const times = (name, list, cls) => el('div', {}, [el('h4', { class: cls, text: name }), ...list.map(([t, s]) => el('b', {}, [t, s ? el('small', { text: s }) : null]))]);
        sheet.body.replaceChildren(...[
            el('div', { class: 'bk-leaf' }, [
                el('div', { class: 'bk-mon' }, [go(-1, 'Day before'), el('span', { text: inUtc(day, { month: 'long', year: 'numeric' }) }), go(1, 'Next day')]),
                el('strong', { class: `bk-big${w === 0 ? ' is-sun' : ''}`, text: String(Number(day.slice(8))) }),
                el('b', { text: WEEK[w] }),
                el('p', { text: `${tamilText(day)}, ${f.year} year` }),
                special ? el('p', { class: 'bk-special' }, [fest ? art(fest[0], 22) : null, special]) : null
            ]),
            f.keel ? el('div', { class: 'bk-fact' }, [art('drill', 28), el('span', {}, [el('strong', { text: 'Keel Nokku day' }), el('small', { text: f.keel.text })])]) : null,
            el('div', { class: 'bk-gb' }, [
                el('div', {}, [times('Nalla Neram', f.nalla.map((t) => [t]), 'is-good'), times('Gowri Nalla Neram', f.gowri.map((t) => [t]), 'is-good')]),
                times('Leave out', [[f.rahu, 'Rahu Kalam'], [f.yama, 'Yamagandam']], 'is-bad')
            ]),
            el('div', {}, [
                row('Kuligai', f.kuli), row('Tithi', f.tithi.name, f.tithi.more), row('Star', f.star.name, f.star.more), row('Chandrashtamam', f.chandra),
                row('Soolam', f.soolam[0], `Remedy: ${f.soolam[1]}`), row('Sunrise, sunset', `${f.rise}, ${f.set}`, 'Trichy; a few minutes different in other places')
            ]),
            book && day >= todayYmd() ? wide(`Book on ${dayText(day)}`, () => { sheet.close(); book({ date: day }); }, { cls: 'is-pri is-stay', id: 'bkLeafBook' }) : null
        ].filter(Boolean));
        paintIcons();
    }
    draw();
    return sheet;
}
