// The ear: a worker, so the page never waits. It opens tinyasr (WebAssembly, Apache License 2.0) with one language file from the phone and turns
// one recording into words. Nothing goes out. Messages in: { open: { box, wasm, pause, pack } } (lists of the kept parts), { hear: { x, lang } }.
// Out: { ready }, { text, ms }, { error, gone } (gone = a file is not on the phone any more, or broken).
let ex = null; let pack = 0;
const bytes = () => new Uint8Array(ex.memory.buffer);
const put = (b) => { const p = ex.tinyasr_alloc(b.length); bytes().set(b, p); return [p, b.length]; };
const free = ([p, n]) => ex.tinyasr_dealloc(p, n);
const str = (p) => { if (!p) return ''; const m = bytes(); let e = p; while (m[e]) e++; return new TextDecoder().decode(m.slice(p, e)); };
const said = (fn) => { const e = ex.tinyasr_alloc(512); bytes()[e] = 0; try { const p = fn(e); if (!p) throw new Error(str(e) || 'could not open'); return p; } finally { ex.tinyasr_dealloc(e, 512); } };

async function file(box, keys, zip) {
    const list = await Promise.all(keys.map((k) => box.match(k)));
    if (list.some((r) => !r)) throw Object.assign(new Error('not on the phone'), { gone: true });
    const blob = new Blob(await Promise.all(list.map((r) => r.blob())));
    try { return await new Response(zip ? blob.stream().pipeThrough(new DecompressionStream('gzip')) : blob).arrayBuffer(); } catch (e) { throw Object.assign(new Error(`broken file: ${e.message}`), { gone: true }); }
}
async function open(m) {
    const box = await caches.open(m.box);
    const [wasm, pause, words] = await Promise.all([file(box, m.wasm), file(box, m.pause, true), file(box, m.pack, true)]);
    ex = (await WebAssembly.instantiate(wasm, { env: { now: () => performance.now() / 1000 } })).instance.exports;
    const a = put(new Uint8Array(words)); const v = put(new Uint8Array(pause));
    pack = said((e) => ex.tinyasr_load(a[0], a[1], v[0], v[1], e, 512));
    free(a); free(v);
}
function hear({ x, lang }) {
    const l = put(new TextEncoder().encode(`${lang}\0`)); const out = [];
    const f = said((e) => ex.tinyasr_file_new(pack, l[0], 1, e, 512)); free(l);
    const take = () => { for (let r; (r = ex.tinyasr_file_next(f));) out.push(...JSON.parse(str(r))); };
    try {
        for (let at = 0; at < x.length; at += 80000) {
            const c = x.subarray(at, at + 80000); const p = ex.tinyasr_alloc(c.length * 4);
            new Float32Array(ex.memory.buffer, p, c.length).set(c); ex.tinyasr_file_push(f, p, c.length); ex.tinyasr_dealloc(p, c.length * 4); take();
        }
        ex.tinyasr_file_finish(f); take();
    } finally { ex.tinyasr_file_free(f); }
    return out.map((w, i) => (i && !w.join ? ' ' : '') + w.text).join('').trim();
}
self.onmessage = async ({ data }) => {
    try {
        if (data.open) { await open(data.open); self.postMessage({ ready: true }); } else { const t = performance.now(); const text = hear(data.hear); self.postMessage({ text, ms: Math.round(performance.now() - t) }); }
    } catch (e) { self.postMessage({ error: String(e?.message || e), gone: Boolean(e?.gone) }); }
};
