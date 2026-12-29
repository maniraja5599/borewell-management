// View only (owner, 23 Dec 2026): a partner or an auditor sees, and changes nothing.
// Three locks, so one missed button never changes a record:
//   the server refuses every row they send (supabase/drillrig/0053)
//   app.saveToStorage refuses every list and setting on this phone (app/StorageMixin.js)
//   buttons that add or change something are not shown (class is-change, styles/team-v2.css)
// btn() and rowIcons() in ui/sheet.js set the class from the button's own words, so a new form is covered too.
import { isViewer } from '../cloud/access.js';
import { svg3d } from './icons3d.js';

const CHANGES = /^(Add|Adjust|Buy|Save|Edit|Delete|Remove|Change|Changed|Count|Mark|Give|Pay|Make|Move|Send to dealer|Sold|Life over|Received|Not received|Serviced|Sharpened|Back to use|Back in use|Renewed|Renew|Update|Set-up|Tank now|Tank settings|Holiday|All present|You gave|You got|New bill|New Bill|New rate|Use another|Link agent|Choose agent|Loan closed|No pipes|Hide this|Show again|Paid|Fill now|Skip|Take it back|Bit|Hammer|Book|New booking)\b/;
const COPIES = /\b(PDF|Excel|picture|image)\b/i; // "Save as PDF" takes a copy, it changes nothing

/** Does a button with these words add or change something? */
export const isChange = (label) => { const t = String(label || '').trim(); return CHANGES.test(t) && !COPIES.test(t); };

/** The blue line on top of a page: why there are no buttons here. Null for everyone else. */
export function viewOnlyLine() {
    if (!isViewer()) return null;
    const box = document.createElement('div');
    box.className = 'vo-line';
    const pic = document.createElement('span');
    pic.setAttribute('aria-hidden', 'true');
    pic.innerHTML = svg3d('shield', 28);
    const tx = document.createElement('span');
    const b = document.createElement('strong');
    b.textContent = 'View only';
    tx.append(b, 'You can see and download. Only the owner can change.');
    box.append(pic, tx);
    return box;
}
