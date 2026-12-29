// The agents list on this phone (storage list 'agents', synced as kind 'agent').
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { cleanRule } from './agentMath.js';
import { currentUser, can } from '../../cloud/access.js';
import { FEATURES } from '../../config/features.js';

/** Agents are on and this person may see commission and the agents list. */
export const agentsAllowed = () => Boolean(FEATURES.agents) && can('agents');

export function getAgents() {
    const list = storage.getList(STORAGE_KEYS.agents);
    return Array.isArray(list) ? list.filter((a) => a && a.id && !a.deleted) : [];
}

export const findAgent = (id) => getAgents().find((a) => String(a.id) === String(id)) || null;

// The app, once initAgents runs: saving through app.saveToStorage also starts a cloud sync
// (as stock, workers and cash do). Without it an agent change waited for some other save.
let boundApp = null;
export const bindAgentStore = (app) => { boundApp = app; };

function saveAll(list, changedIds) {
    if (boundApp?.saveToStorage) boundApp.saveToStorage(STORAGE_KEYS.agents, list, changedIds);
    else storage.setList(STORAGE_KEYS.agents, list, changedIds);
    try { window.dispatchEvent(new CustomEvent('drillrig:agents-changed')); } catch { /* ignore */ }
}

const newId = (p) => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/** Add or change an agent. data: { id?, name, phone, place, note, rule, discount, rateProfileId }. Returns the agent. */
export function saveAgent(data) {
    const list = storage.getList(STORAGE_KEYS.agents) || [];
    const now = new Date().toISOString();
    const clean = {
        name: String(data.name || '').trim().slice(0, 80),
        phone: String(data.phone || '').trim().slice(0, 20),
        place: String(data.place || '').trim().slice(0, 80),
        note: String(data.note || '').trim().slice(0, 500),
        rule: cleanRule(data.rule),
        discount: Math.max(0, Math.round(Number(data.discount) || 0)),
        rateProfileId: String(data.rateProfileId || '')
    };
    const idx = data.id ? list.findIndex((a) => a && String(a.id) === String(data.id)) : -1;
    let agent;
    if (idx >= 0) {
        agent = { ...list[idx], ...clean, updatedAt: now };
        list[idx] = agent;
    } else {
        const me = currentUser();
        agent = { id: newId('agt'), ...clean, payments: [], createdAt: now, updatedAt: now, ...(me ? { createdBy: { id: me.id, name: me.name || '' } } : {}) };
        list.unshift(agent);
    }
    saveAll(list, [agent.id]);
    return agent;
}

/** Remove an agent (bills keep their agent details). */
export function removeAgent(id) {
    const list = (storage.getList(STORAGE_KEYS.agents) || []).filter((a) => a && String(a.id) !== String(id));
    saveAll(list, []);
}

/** Money given to an agent: { kind: 'paid' | 'advance', amount, date, mode, note }. */
export function addAgentPayment(agentId, entry) {
    const list = storage.getList(STORAGE_KEYS.agents) || [];
    const idx = list.findIndex((a) => a && String(a.id) === String(agentId));
    if (idx < 0) return null;
    const me = currentUser();
    const pay = {
        id: newId('ap'),
        kind: entry.kind === 'advance' ? 'advance' : 'paid',
        // "He gave back" is kept as a negative amount (agentMath.agentLedger explains why).
        amount: entry.back ? -Math.abs(Math.round(Number(entry.amount) || 0)) : Math.max(0, Math.round(Number(entry.amount) || 0)),
        ...(entry.back ? { back: true } : {}),
        ...(entry.billId ? { billId: String(entry.billId).slice(0, 80), billNo: String(entry.billNo || '').slice(0, 40) } : {}),
        date: String(entry.date || '').slice(0, 10),
        mode: String(entry.mode || 'Cash').slice(0, 20),
        note: String(entry.note || '').trim().slice(0, 200),
        createdAt: new Date().toISOString(),
        ...(me ? { by: { id: me.id, name: me.name || '' } } : {})
    };
    if (!pay.amount) return null;
    const a = { ...list[idx], payments: [...(Array.isArray(list[idx].payments) ? list[idx].payments : []), pay] }; // updatedAt = the details only (cloud/syncPlan.js mergeTwoCopies)
    list[idx] = a;
    saveAll(list, [a.id]);
    return pay;
}

/** Take back one money entry (kept on the removed list so another phone does not bring it back). */
export function removeAgentPayment(agentId, payId) {
    const list = storage.getList(STORAGE_KEYS.agents) || [];
    const idx = list.findIndex((a) => a && String(a.id) === String(agentId));
    if (idx < 0) return;
    const a = list[idx];
    const removed = [...new Set([...(Array.isArray(a.removedPaymentIds) ? a.removedPaymentIds : []), payId])];
    list[idx] = { ...a, payments: (a.payments || []).filter((p) => p.id !== payId), removedPaymentIds: removed };
    saveAll(list, [a.id]);
}
