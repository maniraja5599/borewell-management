// Chittu and the "Look of the app" (1 Jan 2027): "make the letters bigger", "app colour blue", "sunlight on", "back to normal look".
// appLookIn is pure (tests/look.test.js); doAppLook does it with the page's own functions, always with Undo.
import { isOwnerOrLocal } from '../../cloud/access.js';
import { COLOURS, LETTERS, SIZES, canBuzz, colourOf, isPhone, letterNames, phoneLook, setPhoneLook } from '../../ui/look.js';
import { saveColour } from '../settings/lookPage.js';
import { en } from './askSay.js';

const LETTER = /\bletters?\b|\bfonts?\b|\btext size\b|\bwords? size\b|ezh?ut?thu|eluthu|yeluthu|\bakshar\w*|எழுத்|ஃபான்ட்|अक्षर|फ़?ॉन्ट|ಅಕ್ಷರ|ಫಾಂಟ್|అక్షరా?|ఫాంట్|അക്ഷര|ഫോണ്ട്/iu;
const BIG = /\b(big|bigger|large|larger|increase|enlarge|perusu|perusa|perisu|perisa|periya|periyadhu|bada|badi|bade|dodda|doddadu|dodadu|pedda|peddadi|peddaga|valiya|valuthu|valuthakku)\b|பெரு|பெரி|बड़|ದೊಡ್ಡ|పెద్ద|വലു|വലിയ/iu;
const SMALL = /\b(small|smaller|reduce|decrease|tiny|chinna|chinnadhu|chinnadha|sinna|chhota|chota|chhote|chikka|chikkadu|chinnaga|cheriya|cheruthu|cheruthakku|kammi)\b|சின்ன|சிறி|छोट|ಚಿಕ್ಕ|చిన్న|ചെറു|ചെറിയ/iu;
const MORE = /\b(extra|very|too|most|biggest|romba|rombha|innum|bahut|tumba|chala|valare)\b|ரொம்ப|இன்னும்|बहुत|ತುಂಬಾ|చాలా|വളരെ/iu;
const NORMAL = /\bnormal\b|\bas before\b|pazhaya|பழைய|நார்மல்|नॉर्मल|ನಾರ್ಮಲ್|నార్మల్|നോർമൽ/iu;
const SUN = /\bsun ?light\b|\bin the sun\b|\bveyil\w*|\bveyyil\w*|\bdhoop\b|\bbisil\w*|வெயில்|धूप|ಬಿಸಿಲ|ఎండలో|വെയില/iu;
const BUZZ = /\bbuzz\w*|\bvibrat\w*|வைப்ரேஷ|வைப்ரேட்|वाइब्रे|ವೈಬ್ರೇ|వైబ్రే|വൈബ്രേ/iu;
const CALM = /\b(less|reduce|no|stop|kammi) (the )?(movements?|moving|animations?)\b|\b(movements?|animations?)\b.*\b(off|on|stop|less|kammi|venam|vendam|reduce)\b/i;
const OFF = /\b(off|stop|remove|disable|venam|vendam|niruthu|niruthidu|band|beda|vaddu|venda)\b|வேண்டாம்|வேணாம்|நிறுத்து|बंद|ಬೇಡ|వద్దు|വേണ്ട/iu;
const ON = /\b(on|enable|podu|pottu|pannu|pannidu|karo|maadu|cheyyi|mode|start|venum)\b|cannot see|can'?t (see|read)|theriyala|தெரியல|போடு|चालू|ಹಾಕು|ఆన్|ഓൺ/iu;
const ASKS = /\?\s*$|\b(what|which|why|when|who|where|is|are|does|did|enna|ethu|edhu|yen|enga)\b/i;
const NAMES = { emerald: 'green pachai hara hasiru pacha', royal: 'blue neelam neela', crimson: 'red sivappu sigappu laal kempu', amber: 'gold golden yellow manjal', violet: 'violet purple oodha', slate: 'black karuppu kala', teal: 'teal', copper: 'copper orange', indigo: 'indigo', graphite: 'graphite grey gray', wine: 'wine maroon', navy: 'navy', ocean: 'ocean sky', olive: 'olive', pink: 'pink rose', coffee: 'coffee brown' };

/** { do: 'applook', size | letters | sun | calm | buzz | colour | reset } or null. */
export function appLookIn(q, now = phoneLook()) {
    if (ASKS.test(q) || /\b(bill|invoice|rig \d|rate)\b|பில்|बिल|ಬಿಲ್|బిల్|ബിൽ/iu.test(q)) return null;
    const out = (x) => ({ do: 'applook', ...x });
    const font = LETTERS.find(([k]) => new RegExp(`\\b${k}\\b`, 'i').test(q));
    if (font && (LETTER.test(q) || /\b(use|change|set)\b/i.test(q))) return out({ letters: font[0] });
    if (LETTER.test(q)) {
        const at = SIZES.findIndex((s) => s[0] === now.size);
        if (NORMAL.test(q)) return out({ size: 'normal' });
        if (BIG.test(q)) return out({ size: MORE.test(q) ? 'xl' : SIZES[Math.min(at + 1, 3)][0] });
        if (SMALL.test(q)) return out({ size: SIZES[Math.max(at - 1, 0)][0] });
        return null;
    }
    if (SUN.test(q) && (ON.test(q) || OFF.test(q))) return out({ sun: !OFF.test(q) });
    if (CALM.test(q)) return out({ calm: !/\bon\b/i.test(q) || /\b(less|reduce|no)\b/i.test(q) });
    if (BUZZ.test(q) && (ON.test(q) || OFF.test(q))) return out({ buzz: !OFF.test(q) });
    const app = /\b(app|screen|theme|drillrig)\b|ஆப்|ऐप|ಆ್ಯಪ್|యాప్|ആപ്പ്/iu.test(q);
    if (/\b(normal|old|first) look\b|\blook (back )?to normal\b/i.test(q) || (app && NORMAL.test(q) && /look|colou?r|theme/i.test(q))) return out({ reset: true });
    if (app && /\b(colou?r|theme|kalar|niram|rang|banna)\b|கலர்|நிறம்|रंग|कलर|ಬಣ್ಣ|రంగు|കളർ/iu.test(q)) { const c = COLOURS.find(([k]) => new RegExp(`\\b(${k}|${NAMES[k].split(' ').join('|')})(a|ah|aa)?\\b`, 'i').test(q)); if (c) return out({ colour: c[0] }); }
    return null;
}

/** ownerOnly, done = the cards of askDo.js. */
export async function doAppLook(c, w, { ownerOnly, done }) {
    const was = phoneLook(); const b = c.app.brand; const old = [b.theme || 'emerald', b.themeColor || ''];
    const colourBack = () => saveColour(c.app, old[0], old[1]);
    const card = (head, s, back) => done(c, { head, what: head, s, art: 'palette', acts: [{ text: 'Look of the app', go: () => (c.app.menuPages?.() || []).find((p) => p.title === 'Look of the app')?.open() }] }, back);
    const here = c.say('Only on this phone.', 'Indha phone-la mattum.', 'இந்த போன்ல மட்டும்.');
    if (w.colour) {
        if (!isOwnerOrLocal()) return ownerOnly(c);
        saveColour(c.app, w.colour); const n = colourOf(b)[1];
        return card(c.say(en`The app is ${n} now`, `App ippo ${n}`, `ஆப் இப்போ ${n}`), c.say('For the whole business.', 'Unga business mozhukka.', 'உங்க பிசினஸ் முழுக்க.'), colourBack);
    }
    if (w.reset) {
        const mine = isOwnerOrLocal(); setPhoneLook({ size: 'normal', letters: 'inter', sun: false, calm: false, buzz: false }); if (mine && old[0] !== 'emerald') saveColour(c.app, 'emerald');
        return card(c.say('The app looks as before', 'App pazhaya maari aayiduchu', 'ஆப் பழைய மாதிரி ஆயிடுச்சு'), here, () => { setPhoneLook(was); if (mine && old[0] !== 'emerald') colourBack(); });
    }
    if (w.size && !isPhone()) return { head: c.say('On a computer hold Ctrl and press + or -.', 'Computer-la Ctrl pidichu + illa - azhuthunga.', 'கம்ப்யூட்டர்ல Ctrl பிடிச்சு + இல்ல - அழுத்துங்க.'), mood: 'happy' };
    if (w.buzz && !canBuzz()) return { head: c.say('This phone has no buzz for web pages.', 'Indha phone-la buzz varaadhu.', 'இந்த போன்ல பஸ் வராது.'), mood: 'sorry' };
    const key = ['size', 'letters', 'sun', 'calm', 'buzz'].find((k) => w[k] !== undefined);
    const name = key === 'size' ? SIZES.find((x) => x[0] === w.size)[1] : key === 'letters' ? letterNames(w.letters) : { sun: 'Sunlight', calm: 'Less movement', buzz: 'Buzz on tap' }[key];
    const text = key === 'size' || key === 'letters' ? c.say(en`Letters: ${name}`, `Ezhuthu: ${name}`, `எழுத்து: ${name}`) : w[key] ? c.say(en`${name} is on`, `${name} on aachu`, `${name} ஆன் ஆச்சு`) : c.say(en`${name} is off`, `${name} off aachu`, `${name} ஆஃப் ஆச்சு`);
    if (was[key] === w[key]) return { head: c.say(en`${text} already`, `${text}, munnadiye`, `${text}, முன்னாடியே`), mood: 'happy' };
    setPhoneLook({ [key]: w[key] });
    return card(text, here, () => setPhoneLook(was));
}
