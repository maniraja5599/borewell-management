// Commands that an old Chrome does not know (1 Jan 2027: a new user with Chrome 87 on Android 10 had an empty Menu, because
// [].at() came with Chrome 92). Imported first of all by main.js and admin.js. On a newer phone nothing here is used.
const put = (on, name, value) => { if (on && !on[name]) Object.defineProperty(on, name, { value, configurable: true, writable: true }); };

export function teachOldPhones(w = globalThis) {
    const at = function at(i) { const n = Math.trunc(i) || 0; return this[n < 0 ? this.length + n : n]; };
    for (const T of [w.Array, w.String, w.Uint8Array && Object.getPrototypeOf(w.Uint8Array)]) put(T?.prototype, 'at', at); // Chrome 92
    put(w.Array.prototype, 'findLast', function findLast(ok, me) { for (let i = this.length - 1; i >= 0; i--) if (ok.call(me, this[i], i, this)) return this[i]; return undefined; }); // 97
    put(w.Object, 'hasOwn', (o, k) => Object.prototype.hasOwnProperty.call(o, k)); // 93
    put(w.String.prototype, 'replaceAll', function replaceAll(what, by) { // 85
        if (what instanceof RegExp) return this.replace(what, by);
        const s = String(this); const a = String(what);
        return typeof by === 'function' ? s.replace(new RegExp(a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), by) : s.split(a).join(String(by));
    });
    put(w, 'structuredClone', (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)))); // 98; the app copies only what it saves as JSON
    put(w.Element?.prototype, 'replaceChildren', function replaceChildren(...kids) { while (this.lastChild) this.removeChild(this.lastChild); this.append(...kids); }); // 86
    put(w.Element?.prototype, 'getAnimations', () => []); // 84
}

/** :has(input:checked) came with Chrome 105: an old phone gets the name "has-checked" on the chosen label instead (oldPhoneCss.mjs). */
export function markChosen(doc = document) {
    for (const i of doc.querySelectorAll('input[type="radio"], input[type="checkbox"]')) i.closest('label')?.classList.toggle('has-checked', i.checked);
}
function watchChosen(w) {
    if (!w.document || !w.CSS?.supports || w.CSS.supports('selector(:has(a))')) return;
    let soon = 0;
    const later = () => { clearTimeout(soon); soon = setTimeout(markChosen, 40); };
    for (const e of ['change', 'click']) w.document.addEventListener(e, later, true);
    new MutationObserver(later).observe(w.document.documentElement, { childList: true, subtree: true });
}
teachOldPhones();
watchChosen(globalThis);
