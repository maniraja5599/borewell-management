// "Look of the app" (Menu): the colour of the business, the letters and Sunlight reach every page through this one place.
// The style files keep their plain colours. At every build a green of the app becomes  var(--t-main, #15803d)  and a grey
// text or line becomes  var(--s-mut, #64748b). Nobody sets these names in the green look, so it is the same to the dot as before;
// src/ui/look.js sets them for the other colours and for Sunlight.
// What stays green on purpose: money that came in, profit, paid, present, done, the bill paper and WhatsApp.
/** Files with a look of their own. */
const SKIP_FILE = /^(admin|bill-paper|bill-looks|front-page|play-invite|wish|ask-acts)[\w-]*\.css$/;
const NO_LETTERS = /^(admin|bill-paper|bill-looks)/;
export const STAYS_GREEN = /paper|doc-|bp-|rcpt|receipt|whats|wa-|recv|got|profit|paid|green|ring|metaTheme|success|good|\bok\b|-ok\b|is-in\b|done|valid|verified|settled|hi-amt|cphb|cpay-|present|rpm-saved|pss-saved|\.wa\b|-wa\b|war-|wpt-|toast-msg|is-yes|sync|is-free|kpi-card:nth|wk-att|is-pay\b|signin|\.sg-|cbc-pay|is-fresh|bal-bar/i;
/** Money that came in and "paid" were drawn in the colour of the business: in a red business they looked like a due. */
const MONEY = /recv|\bgot\b|-got\b|profit|paid|settled|is-ok\b|mn-billsline|bs-p-right/i;
const FIXED = { '': '#15803d', dark: '#14532d', light: '#dcfce7', soft: '#f0fdf4' };
export const moneyGreen = (value) => value.replace(/var\(--(?:brand-primary|v3-pri|pp-pri)(?:-(dark|d|light|soft))?(?:,\s*[^()]*)?\)/g, (m, k) => FIXED[k === 'd' ? 'dark' : k || '']);
const ON_DARK = /live|tb-head|header|hero|dark|toast|hm-cash|bottom|paper|rcpt|receipt|bp-|\.ob-|is-on\b|active|aria-(pressed|selected)="true"/i;
const LINE_NAMES = /^--(v3-line2?|v3-hair|border-color|border-strong|pp-line)$/;
const isInk = (p) => p === 'color' || /^--[\w-]*(ink2?|mut|text[\w-]*)$/.test(p);

const sat = (q) => (Math.max(...q) - Math.min(...q)) / (Math.max(...q) || 1);
const light = (q) => (Math.max(...q) + Math.min(...q)) / 510;
/** One green: the name of its step, or '' when it is no green of the app. */
export function stepOf(q, text = false) {
    const [r, g, b] = q; const mx = Math.max(...q); const mn = Math.min(...q);
    const l = light(q);
    if (g !== mx || mx - mn < 9 || g - r < 7 || (l > 0.85 ? g - b < 3 : b > g * 0.93)) return '';
    if (text && ((l > 0.4 && l < 0.8) || sat(q) < 0.4 || mx - mn < 20)) return ''; // "paid" words, and the quiet grey-green notes
    return l < 0.13 ? 'deep' : l < 0.24 ? 'dark' : l < 0.5 ? 'main' : l < 0.8 ? 'mid' : l < 0.945 ? 'light' : 'soft';
}
/** One grey of a text: the name of its step for Sunlight. */
export const greyOf = (q) => { const l = light(q); return sat(q) >= 0.41 || l < 0.2 || l > 0.7 ? '' : l < 0.3 ? 'ink' : l < 0.4 ? 'mid' : l < 0.55 ? 'mut' : 'faint'; };
export const isLine = (q) => light(q) > 0.78 && light(q) < 0.935 && sat(q) < 0.13;

const COLOR = /rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)|#([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3})(?![\w-])/gi;
function swap(value, fn) {
    return value.replace(COLOR, (m, r, g, b, a, hex, at) => {
        const open = value.slice(0, at); if (/var\([^()]*$/.test(open) || /url\([^)]*$/.test(open)) return m; // already a spare colour
        let q = [r, g, b].map(Number); let al = a;
        if (hex) { const h = hex.length === 3 ? hex.replace(/./g, '$&$&') : hex; q = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); al = h.length === 8 ? String(+(parseInt(h.slice(6), 16) / 255).toFixed(3)) : undefined; }
        return fn(m, q, al) || m;
    });
}
export const greens = (value, text) => swap(value, (m, q, al) => { const s = stepOf(q, text); return s && (al === undefined ? `var(--t-${s}, ${m})` : `rgba(var(--t-${s}-n, ${q.join(', ')}), ${al})`); });
export const greys = (value) => swap(value, (m, q, al) => { const s = al === undefined && greyOf(q); return s && `var(--s-${s}, ${m})`; });
export const lines = (value) => swap(value, (m, q, al) => al === undefined && isLine(q) && `var(--s-line, ${m})`);
export const letters = (value) => value.replace(/(["']?)Plus Jakarta Sans\1/g, 'var(--f-head, "Plus Jakarta Sans")').replace(/(^|[\s,])(["']?)Inter\2(?=\s*(,|$))/g, '$1var(--f-body, Inter)');

export const lookCss = (seen) => ({
    postcssPlugin: 'drillrig-look',
    Once(root) {
        const file = String(root.source?.input?.file || '').replace(/\\/g, '/').split('/').pop();
        // "Less movement" does what the phone's own setting does: the same rules once more, under html.is-calm.
        root.walkAtRules('media', (m) => {
            if (!/^\(prefers-reduced-motion:\s*reduce\)$/.test(m.params.trim())) return;
            let at = m; m.each((r) => { if (r.type !== 'rule') return; const c = r.clone({ selectors: r.selectors.map((x) => (/^html\b/.test(x) ? x.replace(/^html/, 'html.is-calm') : `html.is-calm ${x}`)) }); at.after(c); at = c; });
        });
        const skip = SKIP_FILE.test(file); const plain = NO_LETTERS.test(file);
        root.walkDecls((d) => {
            const sel = d.parent?.selector || ''; const p = d.prop; const was = d.value;
            if (!plain && p === 'font') { // a line of its own: inside "font" a name would switch off the even digits of the numbers
                const at = was.search(/var\(--[\w-]*(font|head|body)|["']?(Plus Jakarta Sans|Inter)\b/); const f = at < 0 ? '' : was.slice(at);
                if (/--f-/.test(letters(f)) && d.next()?.prop !== 'font-family') {
                    d.cloneAfter({ prop: 'font-family', value: letters(f) });
                    // The build always put "font" last, so "even digits" in the same rule never reached a phone: kept that way, every number keeps its width.
                    d.parent.walkDecls('font-variant-numeric', (x) => { if (!x.important && !/var\(/.test(was)) x.remove(); });
                    return;
                }
            }
            if (!plain && /^(font-family|--[\w-]*(font|head|body)[\w-]*)$/.test(p) && !/--f-/.test(was)) d.value = letters(d.value);
            if (!skip && !/^--(brand|t|s|f|bl|tb|hn)-/.test(p) && !/\[data-theme/.test(sel)) {
                if (!STAYS_GREEN.test(sel) && !MONEY.test(sel) && !/^--[\w-]*(recv|got|green|paid|ok)/.test(p)) d.value = greens(d.value, isInk(p));
                if (MONEY.test(sel)) d.value = moneyGreen(d.value);
                if (!ON_DARK.test(sel)) {
                    if (isInk(p)) d.value = greys(d.value);
                    else if (/^border/.test(p) && !/radius|image/.test(p) || LINE_NAMES.test(p)) d.value = lines(d.value);
                }
            }
            if (seen && d.value !== was) seen.push([file, sel, p, was, d.value]);
        });
    }
});
