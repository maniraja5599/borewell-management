// The three language files of the microphone in Ask DrillRig (src/features/ask/voicePacks.js) into a finished build:
//   node scripts/voiceFiles.mjs dist
// 32 to 39 MB each, so they are not in git. Each is fetched once, checked by its sha256 and kept in node_modules/.cache (the GitHub
// workflow keeps that folder between builds). Our own website first, then the two places of the maker, both at a fixed version.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { PACKS } from '../src/features/ask/voicePacks.js';

const keep = 'node_modules/.cache/drillrig-voice';
const out = path.join(process.argv[2] || 'dist', 'voice');
const places = (f) => [`https://drillrig.in/voice/${f.name}`, `https://huggingface.co/TelegramMessenger/TinyASR/resolve/e536ec4abc61625b162a37275b9bdb6b23c1cc5d/models/${f.from}`, `https://raw.githubusercontent.com/dkaraush/tinyasr/caecfc07cc1ebc5cc13337642ae7641c56455a6d/models/${f.from}`];
const good = (f, b) => b.length === f.size && createHash('sha256').update(b).digest('hex') === f.sha;

async function get(f) {
    const at = path.join(keep, f.name);
    if (fs.existsSync(at)) { const b = fs.readFileSync(at); if (good(f, b)) return b; }
    for (const url of places(f)) {
        try {
            const res = await fetch(url, { signal: AbortSignal.timeout(180e3) });
            const b = res.ok ? Buffer.from(await res.arrayBuffer()) : null;
            if (b && good(f, b)) { fs.writeFileSync(at, b); console.log(`voice: ${f.name} from ${new URL(url).host}`); return b; }
            console.log(`voice: ${new URL(url).host} has no right ${f.name} (${res.status})`);
        } catch (e) { console.log(`voice: ${new URL(url).host}: ${e.message}`); }
    }
    throw new Error(`voice: ${f.name} could not be fetched from any place`);
}
fs.mkdirSync(keep, { recursive: true });
const files = await Promise.all(PACKS.map(get)); // all or nothing: a build without one of them must not go live
fs.mkdirSync(out, { recursive: true });
PACKS.forEach((f, i) => fs.writeFileSync(path.join(out, f.name), files[i]));
console.log(`voice: ${PACKS.length} files in ${out}`);
