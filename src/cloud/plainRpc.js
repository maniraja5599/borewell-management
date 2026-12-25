// Ask the server something and get either its answer or an Error with words a person can read.
// err.why: 'missing' (server older than the app) | 'offline' | 'denied' | 'said' (the server's own words) | 'other'.
import { getSupabase } from './auth.js';

const fail = (text, why) => Object.assign(new Error(text), { why });

export async function plainRpc(name, args, { offline = 'No internet. Try again.' } = {}) {
    let res;
    try { res = await (await getSupabase()).rpc(name, args); } catch { throw fail(offline, 'offline'); }
    const { data, error } = res;
    if (error) {
        const t = `${error.message || ''} ${error.code || ''}`;
        console.warn('[rpc]', name, t);
        if (/PGRST202|could not find the function/i.test(t)) throw fail('Not ready yet. Close DrillRig, open it again and try.', 'missing');
        if (/fetch|network|timeout|load failed|in time/i.test(t)) throw fail(offline, 'offline');
        if (/42501|jwt|permission|not allowed/i.test(t)) throw fail('You cannot do this with this sign-in.', 'denied');
        throw fail('Something went wrong. Try again.', 'other');
    }
    if (data && data.ok === false) throw Object.assign(fail(data.error || 'Something went wrong. Try again.', 'said'), { data });
    return data;
}
