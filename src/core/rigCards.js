// Which rate card a rig uses (owner, 23 Dec 2026: one list of cards for the company, each rig has its own default).
// Kept in the company profile: brand.rigCards = { '*': cardId, [rigId]: cardId }. '*' = every rig without its own.
// Not there yet = as before: the card in use is the company's, for every rig. Pure: no DOM, no storage.
import { isSizeOnlyCard } from './boreSize.js';

export const ANY = '*';
const usable = (cards, id) => Boolean(id) && (cards || []).some((c) => c?.id === id) && !isSizeOnlyCard(cards, id);

export const hasRigCards = (brand) => Boolean(brand?.rigCards && typeof brand.rigCards === 'object' && !Array.isArray(brand.rigCards) && Object.keys(brand.rigCards).length);

/** The card of rigs without their own: '*', else the default card, else the first one not made for a bore size. */
export function companyCard(brand, cards) {
    const star = brand?.rigCards?.[ANY];
    if (usable(cards, star)) return star;
    return ((cards || []).find((c) => c?.isDefault) || (cards || []).find((c) => c && !c.dia) || (cards || [])[0])?.id || null;
}
/** A deleted card, or a rig never set: the company's card. */
export function cardOfRig(brand, cards, rigId) {
    const own = brand?.rigCards?.[rigId];
    return usable(cards, own) ? own : companyCard(brand, cards);
}
/** Rigs that use a card, in the rigs' own order. */
export const rigsOfCard = (brand, cards, rigIds, cardId) => rigIds.filter((id) => cardOfRig(brand, cards, id) === cardId);

/** brand.rigCards with these rigs on this card. was = the company's card until now (kept for the other rigs). all = every rig. */
export function withRigs(brand, cards, rigIds, cardId, { was = null, all = false } = {}) {
    const now = hasRigCards(brand) ? { ...brand.rigCards } : { [ANY]: was || companyCard(brand, cards) };
    for (const id of rigIds) now[id] = cardId;
    if (all) return { [ANY]: cardId };
    return now;
}
