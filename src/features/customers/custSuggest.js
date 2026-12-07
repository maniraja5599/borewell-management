// Add Customer popup: suggestions while typing (owner's pick "A", 7 Dec 2026).
//  - Name: customers already saved with that name → "Use" (no duplicate customer).
//  - Mobile: the number is already saved → "is <name> already · Use"; "From contacts" fills
//    name + number from the phone's contact list (Android Chrome; hidden where not offered).
//  - Place: places already used by other customers, as chips.
// Only while ADDING a customer (not on Edit). Nothing is saved until the user taps Save.

const digitsOf = (v) => String(v || '').replace(/\D/g, '').slice(-10);

/** Saved customers whose name contains the typed text (2+ letters), best first. */
export function matchByName(customers, q, limit = 3) {
    const s = String(q || '').trim().toLowerCase();
    if (s.length < 2) return [];
    const out = [];
    for (const c of customers || []) {
        const n = String(c?.name || '').toLowerCase();
        if (!n) continue;
        const at = n.indexOf(s);
        if (at < 0) continue;
        // whole-name start, then word start, then anywhere
        const rank = at === 0 ? 0 : (n[at - 1] === ' ' || n[at - 1] === '.') ? 1 : 2;
        out.push({ c, rank });
    }
    return out.sort((a, b) => a.rank - b.rank || String(a.c.name).localeCompare(String(b.c.name)))
        .slice(0, limit).map((x) => x.c);
}

/** Saved customers whose mobile starts with the typed digits (5+), exact match first. */
export function matchByPhone(customers, q, limit = 2) {
    const d = String(q || '').replace(/\D/g, '');
    if (d.length < 5) return [];
    const exact = [];
    const starts = [];
    for (const c of customers || []) {
        const p = digitsOf(c?.phone);
        if (!p) continue;
        if (d.length >= 10 && p === d.slice(-10)) exact.push(c);
        else if (p.startsWith(d)) starts.push(c);
    }
    return [...exact, ...starts].slice(0, limit);
}

/** Places already used, most used first, filtered by what is typed. */
export function placeSuggestions(customers, q, limit = 5) {
    const s = String(q || '').trim().toLowerCase();
    const count = new Map();
    for (const c of customers || []) {
        const v = String(c?.village || '').trim();
        if (!v) continue;
        const k = v.toLowerCase();
        const cur = count.get(k) || { name: v, n: 0 };
        cur.n += 1;
        count.set(k, cur);
    }
    return [...count.values()]
        .filter((x) => !s || (x.name.toLowerCase().startsWith(s) && x.name.toLowerCase() !== s))
        .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name))
        .slice(0, limit).map((x) => x.name);
}

function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null || v === false) continue;
        if (k === 'text') node.textContent = v;
        else if (k === 'class') node.className = v;
        else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
        else node.setAttribute(k, v === true ? '' : v);
    }
    for (const c of [].concat(children)) if (c) node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    return node;
}

export function initCustSuggest(app) {
    const $ = (id) => document.getElementById(id);
    const nameEl = $('crmCustName');
    const phoneEl = $('crmCustPhone');
    const placeEl = $('crmCustVillage');
    if (!app || !nameEl || !phoneEl || !placeEl || $('csNameBox')) return;

    const adding = () => !String($('crmEditCustomerId')?.value || '').trim();
    const fromBill = () => $('crmPopupFromBill')?.value === 'true';
    const list = () => app.customers || [];

    const nameBox = el('div', { class: 'cs-box', id: 'csNameBox', hidden: true });
    const phoneBox = el('div', { class: 'cs-box', id: 'csPhoneBox', hidden: true });
    const placeBox = el('div', { class: 'cs-chips', id: 'csPlaceBox', hidden: true });
    nameEl.closest('.field-group')?.appendChild(nameBox);
    phoneEl.closest('.field-group')?.appendChild(phoneBox);
    placeEl.closest('.field-group')?.appendChild(placeBox);

    // "From contacts" (Contact Picker API: Android Chrome)
    const canPick = typeof navigator !== 'undefined' && 'contacts' in navigator && typeof navigator.contacts?.select === 'function';
    if (canPick) {
        const btn = el('button', { type: 'button', class: 'cs-contacts', id: 'csContactsBtn', text: 'From contacts' });
        btn.addEventListener('click', async () => {
            try {
                const [c] = await navigator.contacts.select(['name', 'tel'], { multiple: false });
                if (!c) return;
                const tel = (c.tel || []).map(digitsOf).find((t) => t.length === 10) || digitsOf((c.tel || [])[0]);
                if (tel) { phoneEl.value = tel; phoneEl.dispatchEvent(new Event('input', { bubbles: true })); }
                const nm = String((c.name || [])[0] || '').trim();
                if (nm && !nameEl.value.trim()) { nameEl.value = nm; nameEl.dispatchEvent(new Event('input', { bubbles: true })); }
                (placeEl.value ? nameEl : placeEl).focus();
            } catch (e) { /* user closed the list */ }
        });
        $('crmPhoneGroupWrap')?.after(btn);
    }

    const useCustomer = (c) => {
        if (fromBill()) {
            app.closeCustomerPopupModal?.();
            app.selectCustomerIntoBill?.(c, '');
            const panel = $('quickCustPickerPanel');
            if (panel) panel.style.display = 'none';
            app.calculateAndRender?.();
            app.showToast?.(`👤 ${c.name} selected — now enter Drilling Depth!`);
        } else {
            app.openCustomerPopupModal?.({ editCust: c });
        }
    };
    const row = (c, extra) => el('button', { type: 'button', class: 'cs-row', onclick: () => useCustomer(c) }, [
        el('span', { class: 'cs-row-main' }, [el('strong', { text: c.name }), el('small', { text: [digitsOf(c.phone), c.village].filter(Boolean).join(' · ') })]),
        el('span', { class: 'cs-use', text: extra || 'Use ›' })
    ]);

    const paintName = () => {
        const hits = adding() ? matchByName(list(), nameEl.value) : [];
        nameBox.hidden = !hits.length;
        nameBox.replaceChildren(...(hits.length ? [el('span', { class: 'cs-title', text: 'Already saved — tap to use (no duplicate)' }), ...hits.map((c) => row(c))] : []));
    };
    const paintPhone = () => {
        const d = String(phoneEl.value || '').replace(/\D/g, '');
        const hits = adding() ? matchByPhone(list(), d) : [];
        phoneBox.hidden = !hits.length;
        const exact = hits.length && d.length >= 10 && digitsOf(hits[0].phone) === d.slice(-10);
        phoneBox.replaceChildren(...(hits.length
            ? [el('span', { class: 'cs-title', text: exact ? `${d.slice(-10)} is already saved` : 'Saved numbers starting like this' }), ...hits.map((c) => row(c))]
            : []));
        phoneBox.classList.toggle('is-exact', Boolean(exact));
    };
    const paintPlace = () => {
        const chips = placeSuggestions(list(), placeEl.value);
        placeBox.hidden = !chips.length;
        placeBox.replaceChildren(...chips.map((p) => el('button', {
            type: 'button', class: 'cs-chip', text: p,
            onclick: () => { placeEl.value = p; placeEl.dispatchEvent(new Event('input', { bubbles: true })); placeBox.hidden = true; }
        })));
    };

    nameEl.addEventListener('input', paintName);
    phoneEl.addEventListener('input', paintPhone);
    placeEl.addEventListener('input', paintPlace);
    placeEl.addEventListener('focus', paintPlace);

    // Fresh suggestions every time the popup opens (prefill from the search box too).
    const orig = app.openCustomerPopupModal?.bind(app);
    if (orig) {
        app.openCustomerPopupModal = (...args) => {
            const r = orig(...args);
            try { paintName(); paintPhone(); placeBox.hidden = true; } catch (e) { console.warn('[custSuggest]', e); }
            return r;
        };
    }
}
