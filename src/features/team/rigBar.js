// Bill screen: does the subscription of this bill's rig allow new bills? (a line on top when it ended or ends soon)
// Which rig the bill is for is chosen in ONE place: the "Which rig?" box (rigPickBox.js).
import {
    hasRigs, getCurrentRig, canCreateBill, onAccessChange,
    rigDaysLeft, getRole, getAccess, rigLetters, subscriptionEnded, freeBillsOnly
} from '../../cloud/access.js';
import { renewLink, isEarlyAccess } from '../../config/plans.js';
import { initRigPickBox } from './rigPickBox.js';

function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
        if (k === 'text') node.textContent = v;
        else if (k === 'class') node.className = v;
        else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
        else node.setAttribute(k, v);
    }
    for (const c of [].concat(children)) if (c) node.appendChild(c);
    return node;
}

function statusLine(rig) {
    const days = rigDaysLeft(rig);
    if (!rig.active) return 'Subscription ended';
    const paid = Date.parse(rig.paid_until || '') > Date.parse(rig.trial_ends_at || '');
    if (!paid && isEarlyAccess()) return 'Free Early Access';
    return `${paid ? 'Paid' : 'Free trial'} · ${days} day${days === 1 ? '' : 's'} left`;
}

export function initRigBar(app) {
    const banner = document.getElementById('rigStatusBanner');
    if (!banner) return;

    const render = () => {
        if (!hasRigs()) { banner.hidden = true; return; }
        const rig = getCurrentRig();
        banner.textContent = '';
        banner.className = 'rig-status-banner';
        const owner = getRole() === 'owner';
        const days = rig ? rigDaysLeft(rig) : 99;
        let msg = '';
        if (rig && subscriptionEnded()) {
            banner.classList.add('is-ended');
            msg = freeBillsOnly(rig) ? 'Your plan has ended. Bills are still free, but new bills stay only on this phone until you renew. Reports, staff, stock, expenses, agents and bookings are locked.'
                : `⛔ The plan has ended. Old bills, dues and payments still work.${owner ? ' New bills: choose your first rig, or renew.' : ' Ask the owner to renew.'}`;
        } else if (rig && !rig.active) {
            banner.classList.add('is-ended');
            msg = freeBillsOnly(rig) ? `${rig.name}: the plan has ended. Bills are still free, but new bills of this rig stay only on this phone until you renew.` : `⛔ ${rig.name}: subscription ended. Old bills, dues and payments still work — new bills and entries on this rig are paused.`;
            if (!owner) msg += ' Ask the owner to renew.';
        } else if (rig && owner && days <= 7) {
            banner.classList.add('is-warning');
            msg = `⏳ ${rig.name}: ${statusLine(rig).toLowerCase()}.`;
        }
        if (!msg) { banner.hidden = true; return; }
        banner.appendChild(el('span', { text: msg }));
        if (owner) {
            banner.appendChild(el('a', {
                class: 'rig-renew-btn', target: '_blank', rel: 'noopener', text: 'Renew',
                href: renewLink({ companyName: getAccess()?.companyName, rigName: rig.name, rigId: rig.id })
            }));
        }
        banner.hidden = false;
    };

    initRigPickBox(app, {
        statusOf: (r) => (!r || r.active ? '' : freeBillsOnly(r) ? 'Plan ended · bills on this phone only' : 'Subscription ended · old bills only'),
        sub: (r) => {
            const letters = rigLetters(r, app.brand?.billPrefix);
            return [letters ? `Bills ${letters}` : '', app.rigStockText?.(r.id) || ''].filter(Boolean).join(' · ');
        }
    });
    onAccessChange(() => {
        render();
        if (!app.loadedHistoryBillId) { try { app.syncAutoBillNumber?.(true); } catch { /* ignore */ } }
    });
    render();

    // A rig whose subscription has ended takes no NEW bills, but for the free one of the owner (freeBillsOnly).
    const origSave = app.saveCurrentBillToHistory.bind(app);
    app.saveCurrentBillToHistory = async (...args) => {
        if (!app.loadedHistoryBillId && !canCreateBill()) {
            const rig = getCurrentRig();
            app.showToast?.(`⛔ ${rig?.name || 'This rig'}: subscription ended — renew to make new bills.`);
            return undefined;
        }
        return origSave(...args);
    };
}
