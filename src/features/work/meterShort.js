// Hour meter: only the last 2 digits are typed (owner's pick A, 1 Jan 2027). The meter only goes up, so after 1,288 "94" is
// 1,294 and "06" is 1,306. The whole number typed out works as before. Pure: no DOM.
/**
 * shortMeter(text, start) → { value, lead, going }
 *   value  the reading as text ('' = nothing typed)
 *   lead   what stands grey before the typed digits: "1,2" for 94; '' when the whole number was typed
 *   going  true = in the middle of typing the whole number, so nothing is judged yet
 */
export function shortMeter(text, start) {
    const t = String(text ?? '');
    const [w, dec] = t.split('.');
    const s = start === '' || start === null || start === undefined ? NaN : Number(start);
    if (!w || !Number.isFinite(s)) return { value: t, lead: '', going: false };
    const base = Math.floor(s);
    const n = String(base).length;
    if (!(w.length <= 2 && (w.length < n || w[0] === '0'))) return { value: t, lead: '', going: w.length < n };
    const unit = 10 ** w.length;
    let v = Math.floor(base / unit) * unit + Number(w);
    const part = dec ? Number(`0.${dec}`) : 0;
    const going = v === base && !dec && s > base; // 1,288.5 before, "88" or "88." typed: ".7" may come
    if (!going && v + part < s) v += unit;
    return { value: `${v}${dec === undefined ? '' : `.${dec}`}`, lead: leadOf(v, w.length), going };
}

/** "1,2" of 1,294 without its last 2 digits. */
function leadOf(v, digits) {
    let text = v.toLocaleString('en-IN');
    for (let left = digits; left > 0 && text; text = text.slice(0, -1)) if (/\d/.test(text.at(-1))) left -= 1;
    return text;
}
/** What stands grey in the empty box: 1,288 → "1,2". Nothing for a small number. */
export const emptyLead = (start) => { const s = Math.floor(Number(start)); return start !== '' && start !== null && start !== undefined && s >= 100 ? leadOf(s, 2) : ''; };
