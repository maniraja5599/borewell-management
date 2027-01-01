// Style rules for an old Chrome (1 Jan 2027: a new user with Chrome 87). Used by vite.config.js for every build.
// Each rule an old phone would throw away gets a copy in front of it that the old phone understands. The copy is never stronger
// than the rule itself and stands before it, so a newer phone looks exactly as before.
//   .a :is(.b, .c) { }        -> .a .b, .a .c { }   (:is came with Chrome 88)
//   .a, .b:has(.c) { }        -> .a { }             (:has came with Chrome 105, the whole rule was lost before)
//   .a:has(input:checked) { } -> .a.has-checked { } (src/platform/oldPhones.js sets that name, only on an old phone)
//   max-height: 92dvh         -> max-height: 92vh   (dvh came with Chrome 108)
const closing = (s, i) => { for (let d = 0, k = i; k < s.length; k++) { if (s[k] === '(') d++; else if (s[k] === ')' && !--d) return k; } return -1; };
export function parts(list) {
    const out = []; let d = 0; let from = 0;
    for (let k = 0; k < list.length; k++) { if (list[k] === '(' || list[k] === '[') d++; else if (list[k] === ')' || list[k] === ']') d--; else if (list[k] === ',' && !d) { out.push(list.slice(from, k)); from = k + 1; } }
    return [...out, list.slice(from)].map((x) => x.trim()).filter(Boolean);
}
/** One selector without :is(), as a list. null = cannot be written the old way (or it would be far too long). */
export function withoutIs(sel, most = 40) {
    const i = sel.indexOf(':is(');
    if (i < 0) return [sel];
    const end = closing(sel, i + 3);
    if (end < 0 || /:not\([^)]*$/.test(sel.slice(0, i))) return null;
    const before = sel.slice(0, i); const after = sel.slice(end + 1); const out = [];
    for (const one of parts(sel.slice(i + 4, end))) {
        // ".x:is(h2)" would be ".xh2": the name of an element has to come first
        const glued = /[^\s>+~(]$/.test(before); if (glued && /^[a-z*]/i.test(one)) return null;
        if (glued && /[\s>+~]/.test(one.replace(/\([^)]*\)/g, ''))) return null;
        const more = withoutIs(before + one + after, most); if (!more) return null;
        out.push(...more); if (out.length > most) return null;
    }
    return out;
}
export function oldSelectors(list) {
    const all = parts(list); const ok = [];
    for (const one of all) {
        const s = one.replace(/:has\(input:checked\)/g, '.has-checked');
        if (/:has\(|:where\(|:not\([^()]*,/.test(s)) continue; const w = withoutIs(s); if (w) ok.push(...w);
    }
    return ok.length && ok.join() !== all.join() ? ok.join(', ') : '';
}
export const oldPhoneCss = () => ({
    postcssPlugin: 'drillrig-old-phones',
    Once(root) {
        root.walkDecls((d) => {
            if (!/\d(dvh|svh)\b/.test(d.value)) return;
            const p = d.prev(); if (p?.type === 'decl' && p.prop === d.prop && p.important === d.important) return; // written by hand already
            d.cloneBefore({ value: d.value.replace(/(\d)(dvh|svh)\b/g, '$1vh') });
        });
        root.walkRules((r) => {
            if (r.parent?.type === 'atrule' && /keyframes/.test(r.parent.name)) return;
            if (!/:is\(|:has\(|:where\(|:not\([^()]*,/.test(r.selector)) return;
            const old = oldSelectors(r.selector); if (old) r.cloneBefore({ selector: old });
        });
    }
});
