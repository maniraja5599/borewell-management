// Runs every e2e/*.e2e.mjs one after another (needs `npm run build` and the 4173 preview, like each suite).
// Prints one line per suite and a list of the failed ones at the end; exit code 1 if any failed.
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const dir = dirname(fileURLToPath(import.meta.url));
const only = process.argv.slice(2);
const suites = readdirSync(dir).filter((f) => f.endsWith('.e2e.mjs') && (!only.length || only.some((o) => f.startsWith(o)))).sort();
const failed = [];
for (const f of suites) {
    const t = Date.now();
    const r = spawnSync(process.execPath, [join(dir, f)], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    const ok = r.status === 0;
    if (!ok) failed.push(f);
    console.log(`${ok ? 'PASS' : 'FAIL'} ${f} (${Math.round((Date.now() - t) / 1000)} s)`);
    if (!ok) console.log(`${r.stdout || ''}${r.stderr || ''}`.split('\n').filter((l) => /FAIL|Error/i.test(l)).slice(0, 15).join('\n'));
}
console.log(failed.length ? `\n${failed.length} of ${suites.length} suites failed: ${failed.join(', ')}` : `\nAll ${suites.length} suites passed.`);
process.exit(failed.length ? 1 : 0);
