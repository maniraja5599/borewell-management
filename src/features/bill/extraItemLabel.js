/** "8" MS pipe (40 ft × ₹550/ft)" — or just the name when it is a single amount. */
export function extraItemLabel(it) {
    const qty = Number(it?.qty) || 0;
    if (qty <= 0) return it?.name || 'Other item';
    const q = Number.isInteger(qty) ? qty : Number(qty.toFixed(2));
    return `${it.name} (${q} ${it.unit} × ₹${Number(it.rate).toLocaleString('en-IN')}/${it.unit})`;
}
