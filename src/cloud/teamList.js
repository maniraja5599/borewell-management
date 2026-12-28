// The people of this business (for "Who gave the money?" and Give cash): asked from the server once a
// session, remembered on the phone so the names are there without internet too. Never used for rights:
// the server decides who may save what.
import { getAccess } from './access.js';
import { getSupabase } from './auth.js';

const KEY = 'drillrig_team_names';
/** A Google profile picture, small; '' for any other address (a person can write any link into their own account). */
export const facePhoto = (url) => (/^https:\/\/lh\d\.googleusercontent\.com\/[\w\-./=]+$/.test(String(url || '')) ? `${String(url).replace(/=s\d+(-c)?$/, '')}=s96-c` : '');

let asked = null;
let askedFor = '';
const idNow = () => { const a = getAccess(); return a?.companyId && a?.userId ? `${a.companyId}|${a.userId}` : ''; };

/** [{ id, name, role, rigIds, expenses, me, photo }] as last known; [] when never asked. */
export function teamNow() {
    try {
        const v = JSON.parse(localStorage.getItem(KEY) || 'null');
        return v && v.for === idNow() && Array.isArray(v.people) ? v.people.filter((p) => p && p.id) : [];
    } catch { return []; }
}

/** Ask the server (once a session, or again with fresh). Resolves to the list; without internet the last known one. */
export function loadTeam({ fresh = false } = {}) {
    const me = idNow();
    if (!me) return Promise.resolve([]);
    if (asked && askedFor === me && !fresh) return asked;
    askedFor = me;
    asked = (async () => {
        try {
            const sb = await getSupabase();
            const { data, error } = await sb.rpc('drillrig_team', { p_company: getAccess().companyId });
            if (error || !data) { asked = null; return teamNow(); }
            const people = (data.members || []).filter((m) => m && m.user_id).map((m) => ({
                id: m.user_id, name: String(m.name || m.email || 'Staff').slice(0, 80), role: m.role, rigIds: Array.isArray(m.rig_ids) ? m.rig_ids : [], expenses: m.perms?.expenses === true, me: m.is_me === true, photo: facePhoto(m.photo)
            }));
            if (idNow() === me) { try { localStorage.setItem(KEY, JSON.stringify({ for: me, people })); } catch { /* full */ } }
            return people;
        } catch { asked = null; return teamNow(); }
    })();
    return asked;
}
