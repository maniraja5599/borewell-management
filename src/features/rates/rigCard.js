// Each rig brings its own rate card to New Bill (owner, 23 Dec 2026, canvas R1 and R2). The cards are one list for the
// company; which rig uses which card is in the company profile (core/rigCards.js), so only the owner sets it.
//   choosing a rig on New Bill       its card is filled in
//   picking another card (owner)     "Use it for Rig 2 from now on?" Yes, always / Only for this bill
//   Rates page                       chips of the rigs on each card, "Choose rigs" ticks them
// One rig: nothing changes, the card in use is the company's.
import { STORAGE_KEYS } from '../../data/storage.js';
import { visibleRigs, getCurrentRig, isOwnerOrLocal, onAccessChange } from '../../cloud/access.js';
import { ANY, hasRigCards, companyCard, cardOfRig, withRigs } from '../../core/rigCards.js';
import { isSizeOnlyCard } from '../../core/boreSize.js';
import { el, btn, input, openSheet } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { rigSlot, rigSvg } from '../../ui/rigArt.js';

const CHIPS = 5;
/** "Kolli Hills rates": the word once, whatever the card is called. */
export const ratesName = (name) => (/\brates?$/i.test(String(name || '').trim()) ? String(name).trim() : `${String(name || 'This').trim()} rates`);

export function initRigCard(app) {
    const cards = () => app.rateProfiles || [];
    const byId = (id) => cards().find((c) => c.id === id);
    const many = () => visibleRigs().length > 1;
    const booking = () => (app.state?.agentBooking?.prevProfileId ? app.state.agentBooking : null);

    /** The company's card before any rig had its own: the one in use, not an agent's or a bore size's. */
    function liveCard() {
        const id = booking()?.prevProfileId || (app.ratesBeforeBillEdit || {}).profileId || app.activeRateProfileId;
        const back = isSizeOnlyCard(cards(), id) ? app.state?.sizePrevProfileId : id;
        return byId(back) && !isSizeOnlyCard(cards(), back) ? back : companyCard(app.brand, cards());
    }
    app.hasRigCards = () => hasRigCards(app.brand);
    app.companyCardId = () => (app.hasRigCards() ? companyCard(app.brand, cards()) : liveCard());
    const cardFor = (rigId) => (app.hasRigCards() ? cardOfRig(app.brand, cards(), rigId) : liveCard());
    /** Card list with rigs on it: only when there is more than one rig. */
    app.showsRigsOnCards = many;
    app.canSetRigCards = () => many() && isOwnerOrLocal();

    function save(rigCards) {
        app.brand.rigCards = rigCards;
        app.saveToStorage(STORAGE_KEYS.brand, app.brand);
    }
    const redraw = () => { app.renderRateProfilesUI?.(); app.renderRigBox?.(); };

    /** The card a new bill starts with, or null (one card for all rigs, as before). A 4.75" bill keeps its size's card. */
    app.newBillCardId = () => {
        if (!app.hasRigCards()) return null;
        const want = cardFor(getCurrentRig()?.id);
        app.state.cardOnlyBill = false;
        const on = app.getActiveRateProfile();
        if (on?.dia && isSizeOnlyCard(cards(), on.id) && app.state.boreDia === on.dia) { app.state.sizePrevProfileId = want; return on.id; }
        return want;
    };

    /** New Bill takes the rig's card (never a saved bill, never over an agent's own card). */
    function takeRigCard() {
        if (!app.hasRigCards() || app.loadedHistoryBillId) return;
        const want = cardFor(getCurrentRig()?.id);
        app.state.cardOnlyBill = false;
        const b = booking();
        if (b) { b.prevProfileId = want; return; }
        const id = app.newBillCardId();
        if (id && id !== app.activeRateProfileId) app.applyRateProfileToBill(id, false);
        app.renderRigBox?.();
    }

    /** Something came from another phone, or a card was changed: an empty new bill follows it; a bill being typed keeps its rates. */
    app.refreshRigCard = () => {
        if (!app.hasRigCards() || app.loadedHistoryBillId || app.isRateStudioOpen?.() || booking() || app.state?.cardOnlyBill || app.hasBillFiguresTyped?.()) return;
        const id = app.newBillCardId();
        const c = byId(id);
        const same = (k) => JSON.stringify(app.rates?.[k] ?? null) === JSON.stringify(c?.rates?.[k] ?? null);
        if (c && (id !== app.activeRateProfileId || !['baseDrillingRate', 'boreBataRate', 'pvc5Rate', 'pvc7Rate', 'pvc10Rate', 'oldBoreRate'].every(same)
            || JSON.stringify(app.normalizeSlabArray(app.rates?.slabRates, app.rates?.baseDrillingRate)) !== JSON.stringify(app.normalizeSlabArray(c.rates.slabRates, c.rates.baseDrillingRate)))) app.applyRateProfileToBill(id, false);
    };

    /** After a card was saved on the Rates page: false = put it on the bill as before (one rig). defaultId: saved as Default = for rigs without their own. */
    app.keepRigCards = (defaultId = null) => {
        if (!many()) return false;
        if (!app.hasRigCards()) { if (!isOwnerOrLocal()) return false; save({ [ANY]: liveCard() }); }
        if (defaultId && isOwnerOrLocal() && !isSizeOnlyCard(cards(), defaultId)) save({ ...app.brand.rigCards, [ANY]: defaultId });
        app.applyRateProfileToBill(app.activeRateProfileId, false);
        app.refreshRigCard();
        return true;
    };

    /** A card tapped by hand (New Bill, "Use another card", a new card). */
    app.pickRateCard = (id, toast = true) => {
        const card = byId(id);
        const rig = getCurrentRig();
        if (!card || !rig || app.loadedHistoryBillId || isSizeOnlyCard(cards(), id) || booking()) { app.applyRateProfileToBill(id, toast); return; }
        if (!many() || !isOwnerOrLocal()) {
            if (app.hasRigCards() && isOwnerOrLocal()) save({ [ANY]: id }); // one rig left: its card is the company's
            else if (app.hasRigCards()) app.state.cardOnlyBill = id !== cardFor(rig.id);
            app.applyRateProfileToBill(id, toast);
            app.renderRigBox?.();
            return;
        }
        const want = cardFor(rig.id);
        if (!app.hasRigCards()) save({ [ANY]: want }); // from now on each rig keeps its card
        app.state.cardOnlyBill = id !== want;
        app.applyRateProfileToBill(id, toast && id === want);
        app.renderRigBox?.();
        if (id !== want) ask(card, rig, byId(want));
    };

    function ask(card, rig, was) {
        const sheet = openSheet({ title: `${ratesName(card.name)} picked`, sub: was ? `${rig.name} was on ${ratesName(was.name)}` : rig.name, ic: 'calculator' });
        sheet.body.replaceChildren(
            el('h3', { class: 'rk-q', text: `Use it for ${rig.name} from now on?` }),
            btn(`Yes, always for ${rig.name}`, { kind: 'pri', cls: 'rk-go', onclick: () => {
                save(withRigs(app.brand, cards(), [rig.id], card.id));
                app.state.cardOnlyBill = false;
                sheet.close();
                redraw();
                app.showToast?.(`${rig.name} uses ${ratesName(card.name)} from now on`);
            } }),
            btn('Only for this bill', { cls: 'rk-go', onclick: () => { sheet.close(); } }),
            el('p', { class: 'sh-note is-mid', text: 'Asked only when you pick a different card. Saved bills do not change.' })
        );
        paintIcons();
    }

    // ------------------------------------------------------------------ Rates page
    /** Chips under a card: the rigs that use it. */
    app.rigChipsHtml = (cardId) => {
        const rigs = visibleRigs();
        const chip = (rig, text) => `<span class="rk-chip">${rig ? rigSvg(rig, 18) : ''}${app.escapeHtml(text)}</span>`;
        if (isSizeOnlyCard(cards(), cardId)) return `${chip(rigs[0], 'All rigs')}<small class="rk-by">comes by the bore size</small>`;
        const on = rigs.filter((r) => cardFor(r.id) === cardId);
        if (!on.length) return '<small class="rk-by">No rig uses it</small>';
        if (on.length === rigs.length) return chip(rigs[0], 'All rigs');
        const show = on.length > CHIPS ? on.slice(0, CHIPS - 1) : on;
        return show.map((r) => chip(r, r.name)).join('') + (on.length > show.length ? chip(null, `+ ${on.length - show.length} more`) : '');
    };

    /** "Choose rigs": tick the rigs that use this card. */
    app.openCardRigs = (cardId) => {
        const card = byId(cardId);
        if (!card || !app.canSetRigCards()) return;
        const rigs = visibleRigs();
        const had = new Set(rigs.filter((r) => cardFor(r.id) === cardId).map((r) => r.id));
        const on = new Set(had);
        const sheet = openSheet({ title: 'Which rigs use it?', sub: ratesName(card.name), ic: 'calculator' });
        const tick = (yes) => el('span', { class: `rk-tick${yes ? ' is-on' : ''}`, 'aria-hidden': 'true' }, [icon('check')]);
        const list = el('div', { class: 'tt-card tt-picks' });
        const find = rigs.length > 6 ? input('rkFind', { type: 'search', placeholder: 'Search rig name', 'aria-label': 'Search rigs' }) : null;
        function draw() {
            const q = (find?.value || '').toLowerCase().trim();
            const every = on.size === rigs.length;
            const row = (yes, art, name, sub, onclick, key) => el('button', { type: 'button', class: `tt-pick${yes ? ' is-on' : ''}`, role: 'checkbox', 'aria-checked': String(yes), 'data-key': key, onclick }, [art, el('span', { class: 'tt-row-main' }, [el('strong', { text: name }), sub ? el('small', { text: sub }) : null]), tick(yes)]);
            list.replaceChildren(...[
                q ? null : row(every, rigSlot('tt-tile', rigs[0], 30), 'All rigs', `${rigs.length} rigs`, () => { sheet.say(''); if (every) { on.clear(); had.forEach((id) => on.add(id)); } else rigs.forEach((r) => on.add(r.id)); draw(); }, 'all'),
                ...rigs.filter((r) => !q || r.name.toLowerCase().includes(q)).map((r) => row(on.has(r.id), rigSlot('tt-tile', r, 30), r.name, had.has(r.id) ? 'Uses this card' : `Now on ${ratesName(byId(cardFor(r.id))?.name)}`, () => {
                    sheet.say('');
                    if (!on.has(r.id)) on.add(r.id);
                    else if (had.has(r.id)) sheet.say(`${r.name} needs a card. Open the other card and tick ${r.name} there.`);
                    else on.delete(r.id);
                    draw();
                }, r.id))
            ].filter(Boolean));
            paintIcons();
        }
        find?.addEventListener('input', draw);
        sheet.body.replaceChildren(...[find, list, btn('Save', { kind: 'pri', ic: 'check', cls: 'rk-go', onclick: () => {
            const add = rigs.filter((r) => on.has(r.id) && !had.has(r.id)).map((r) => r.id);
            sheet.close();
            if (!add.length) return;
            save(withRigs(app.brand, cards(), add, cardId, { was: liveCard(), all: on.size === rigs.length }));
            app.refreshRigCard();
            redraw();
            app.showToast?.(`${ratesName(card.name)}: ${on.size === rigs.length ? 'all rigs' : `${on.size} rig${on.size === 1 ? '' : 's'}`}`);
        } }), el('p', { class: 'sh-note', text: 'For new bills. Saved bills do not change.' })].filter(Boolean));
        draw();
    };

    // The line under the rig's name on New Bill
    app.rigCardLine = () => {
        if (!many() || !app.hasRigCards() || app.loadedHistoryBillId) return '';
        const c = app.getActiveRateProfile();
        return c ? `${ratesName(c.name)} filled in` : '';
    };

    let lastRig = getCurrentRig()?.id || null;
    let lastMany = many();
    onAccessChange(() => {
        const now = getCurrentRig()?.id || null;
        try {
            if (now !== lastRig) { lastRig = now; takeRigCard(); }
            if (many() !== lastMany) { lastMany = many(); app.renderRateProfilesUI?.(); }
        } catch (e) { console.warn('[rigCard]', e); }
    });
    app.refreshRigCard();
    redraw();
}
