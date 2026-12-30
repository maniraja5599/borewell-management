// Ask DrillRig in Hindi, Kannada, Telugu and Malayalam. What Chittu needs for them comes when one of them is asked in, so nobody
// else waits for it: the trained part for all four (askModelMore.js) and the sentences of that one (tell/). The files stay on the
// phone after that (sw.js). Without them it still reads the question by its words (askLangs.js) and answers in English.
import { learn } from './askMath.js';
import { addSay, speaks } from './askSay.js';
import { addAsks } from './askSuggest.js';

const FILES = { hi: () => import('./tell/hi.js'), kn: () => import('./tell/kn.js'), te: () => import('./tell/te.js'), ml: () => import('./tell/ml.js') };
export const MORE_LANGS = Object.keys(FILES);
const coming = {};
/** The sentences of a language alone: the staff page has a trained part of its own (mywork/myModel.js). */
export function needSay(lang) {
    if (!FILES[lang] || speaks(lang)) return Promise.resolve(true);
    return (coming[lang] ||= FILES[lang]().then((m) => { addSay(lang, m.default); addAsks(lang, m.default); return true; }).catch(() => { delete coming[lang]; return false; }));
}
const needModel = () => (coming.model ||= import('./askModelMore.js').then((m) => { learn(m.IDS_MORE, m.PACK_MORE, true); return true; }).catch(() => { delete coming.model; return false; }));
/** All of a language: true = it is understood and spoken now. */
export const needLang = (lang) => (FILES[lang] ? Promise.all([needSay(lang), needModel()]).then((l) => l.every(Boolean)) : Promise.resolve(true));
/** The languages this phone is set to, of the four. */
export const phoneLangs = () => [...new Set((navigator.languages || []).map((l) => l.slice(0, 2)))].filter((l) => FILES[l]);
