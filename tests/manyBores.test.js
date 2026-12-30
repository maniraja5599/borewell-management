import { describe, it, expect } from 'vitest';
import { computeBillTotals, boreAmounts } from '../src/core/slabEngine.js';
import { boreCount, boreDepths, boresBetween, bataNote, cleanBore, depthText, plainRange, savedBores, slabGroups, typedBores } from '../src/core/bores.js';
import { firstSmallCard, isSampleLadder, isSizeOnlyCard, isTenInch, ownsFiveInch, rateStep, smallCard, smallSlabs } from '../src/core/boreSize.js';
import { slabsFromForm } from '../src/features/bill/rateSheet.js';
import { slabRowsHtml } from '../src/features/bill/slabRows.js';
import { ratesForSavedBill, ratesForSnapshot } from '../src/core/billRates.js';
import { billLines, billChips } from '../src/features/bill/liveBill.js';
import { headLines } from '../src/features/bill/topBar.js';
import { summarize, depthBands } from '../src/features/report/reportMath.js';
import { workFor, depthByPlace } from '../src/features/home/homeMath.js';
import { itemStock, makeItemEntry } from '../src/features/stock/otherStockMath.js';
import { toolFeet } from '../src/features/tools/toolLife.js';
import { toolUsage } from '../src/features/work/workMath.js';
import { HeaderMixin } from '../src/ui/HeaderMixin.js';
import { DEPTH_SLABS_DEFINITION as SAMPLE } from '../src/config/constants.js';

const rates = smallCard({}).rates;
const sampleRates = { baseDrillingRate: 90, oldBoreRate: 40, pvc7Rate: 400, pvc10Rate: 700, boreBataRate: 2000, slabBufferFt: 5, gstPercentage: 18, slabRates: SAMPLE.map((s) => ({ ...s, rate: s.defaultRate })) };
const st = (o = {}) => ({ drillingType: 'new', docType: 'INVOICE', boreDia: '4.75"', totalDepth: 0, oldBoreDepth: 0, baseDrillingRate: 130, pvc7Length: 0, pvc10Length: 0, collarCapCost: 0, transportSurveyCost: 0, customExtraLabel: '', customExtraAmount: 0, extraItems: [], discountAmount: 0, advancePaidAmount: 0, paymentDiscount: 0, gstEnabled: false, ...o });
const bore = (totalDepth, o = {}) => ({ totalDepth, baseDrillingRate: 130, bata: 1000, ...o });

describe('4.75" card (owner, 23 Dec 2026)', () => {
    it('₹130 till 200, 140, 160, 210, 310; bata 1,000; 5" ₹300, 7" ₹400', () => {
        expect(rates.slabRates.map((s) => [s.start, s.end, s.rate])).toEqual([[1, 200, 130], [201, 300, 140], [301, 400, 160], [401, 500, 210], [501, 600, 310]]);
        expect([rates.boreBataRate, rates.pvc5Rate, rates.pvc7Rate]).toEqual([1000, 300, 400]);
        const r = computeBillTotals(rates, st({ totalDepth: 600, pvc5Length: 40, pvc7Length: 20 }));
        expect(r.drillingCost).toBe(26000 + 14000 + 16000 + 21000 + 31000);
        expect(r.grandTotal).toBe(108000 + 12000 + 8000 + 1000);
        expect(r.pvc5Cost).toBe(12000);
        expect(r.extraItems[0]).toMatchObject({ id: 'pvc5', qty: 40, rate: 300, amount: 12000 });
    });
    it('− / + is ₹5 only for 4.75"', () => { expect([rateStep('4.75"'), rateStep('6.5"'), rateStep(undefined)]).toEqual([5, 1, 1]); });
    it('first tap: new company gets ₹130; sample ladder with old bills keeps its last base; own ladder is left alone', () => {
        const old = (base, dia = '4.75"', date = '2026-12-01', bata = 2000) => ({ billDate: date, snapshot: { boreDia: dia, totalDepth: 300, baseDrillingRate: base, boreBataCost: bata } });
        expect(firstSmallCard({ rates: sampleRates, sample: SAMPLE }).rates.baseDrillingRate).toBe(130);
        expect(firstSmallCard({ rates: sampleRates, bills: [old(100, '6.5"')], sample: SAMPLE }).rates.baseDrillingRate).toBe(130);
        const mine = firstSmallCard({ rates: sampleRates, bills: [old(140, '4.75"', '2026-11-01'), old(150, '4.75"', '2026-12-10', 1500)], sample: SAMPLE });
        expect([mine.rates.baseDrillingRate, mine.rates.slabRates[1].rate, mine.rates.boreBataRate]).toEqual([150, 160, 1500]);
        const own = { ...sampleRates, slabRates: smallSlabs(88) };
        expect(firstSmallCard({ rates: own, bills: [old(88)], sample: SAMPLE })).toBe(null);
        expect(firstSmallCard({ rates: own, bills: [null, {}, { snapshot: null }], sample: SAMPLE }).dia).toBe('4.75"');
        expect(isSampleLadder(sampleRates.slabRates.map((s) => ({ ...s, rate: s.rate + 60 })), SAMPLE)).toBe(true);
    });
    it('a size card is never the live rate, unless the owner made it the default', () => {
        const c = smallCard({});
        expect(isSizeOnlyCard([c], c.id)).toBe(true);
        expect(isSizeOnlyCard([{ ...c, isDefault: true }], c.id)).toBe(false);
        expect(isSizeOnlyCard([{ id: 'x' }], 'x')).toBe(false);
        expect(isSizeOnlyCard(undefined, undefined)).toBe(false);
    });
    it('knows 5" and 10" pipe names, never 4.5" or 15"', () => {
        expect(ownsFiveInch('5" Casing Pipe', '7"')).toBe(true);
        expect(ownsFiveInch('7" pipe', '5 inch PVC')).toBe(true);
        for (const x of ['4.5" pipe', '15" pipe', '6" pipe', '']) expect(ownsFiveInch(x, '7"')).toBe(false);
        expect(isTenInch('10" Casing Pipe')).toBe(true);
        expect(isTenInch('110" x')).toBe(false);
    });
    it('change sheet: first range and steps make the ladder', () => {
        const s = slabsFromForm({ firstEnd: '250', base: '135', spans: [100, 100], ups: ['10', '-5'] });
        expect(s.map((x) => [x.start, x.end, x.rate])).toEqual([[1, 250, 135], [251, 350, 145], [351, 450, 140]]);
        expect(slabsFromForm({ firstEnd: '', base: '', spans: [100], ups: ['x'] }).map((x) => x.rate)).toEqual([1, 1]);
    });
});

describe('several bores on one bill', () => {
    const three = st({ totalDepth: 500, bores: [bore(200), bore(300, { pvc5Length: 20 }), bore(500)], openBore: 2 });
    const r = computeBillTotals(rates, three);
    it('adds every bore from its first foot, and one bata each', () => {
        const cost = (d) => computeBillTotals(rates, st({ totalDepth: d })).drillingCost;
        expect([cost(200), cost(300), cost(500)]).toEqual([26000, 40000, 77000]);
        expect(r.drillingCost).toBe(143000);
        expect([r.totalDepth, r.boreBataCost, r.pvc5Cost]).toEqual([1000, 3000, 6000]);
        expect(r.grandTotal).toBe(152000);
        expect(r.bores.map((b) => b.drillingCost)).toEqual([26000, 40000, 77000]);
        expect(r.slabDetails.reduce((t, s) => t + s.cost, 0)).toBe(r.drillingCost);
        expect(boreAmounts(rates, three, cleanBore(bore(300, { pvc5Length: 20 }))).total).toBe(47000);
    });
    it('bits, hammers and the top bar count its bores too', () => {
        expect([boresBetween(r, 0, 1000), boresBetween(r, 0, 150), boresBetween(r, 150, 450), boresBetween(r, 500, 1000), boresBetween({ totalDepth: 600 }, 0, 600)]).toEqual([3, 1, 2, 1, 1]);
        const b = { id: 'b', billDate: '2026-12-23', snapshot: r, work: { bits: [{ toolId: 'k1', mm: 165 }, { toolId: 'k2', mm: 164, atFt: 500 }], hammerId: 'h' } };
        expect(toolFeet([{ id: 'k', tool: 'bit' }], [{ ...b, work: null }]).k).toEqual({ feet: 980, bores: 3 }); // the 20 ft of 5" pipe in the second bore are the OB hammer's
        const u = toolUsage([b]);
        expect([u.h, u.k1, u.k2].map((x) => [x.feet, x.bores])).toEqual([[980, 3], [480, 2], [500, 1]]);
    });
    it('the top bar: bores and feet of today, never a quotation, and an odd date in one bill does not stop it', () => {
        const spans = {}; const el = (id) => (spans[id] ||= { style: {}, classList: { contains: () => false, add() {}, remove() {} }, textContent: '' });
        const old = globalThis.document; globalThis.document = { getElementById: el, querySelectorAll: () => [], querySelector: () => null };
        try {
            const day = '2026-12-23'; const bill = (o) => ({ billDate: day, snapshot: r, ...o });
            const app = Object.assign(Object.create(HeaderMixin.prototype), { history: [bill({}), bill({ snapshot: { docType: 'QUOTATION', totalDepth: 700 } }), bill({ billDate: '2026-12-01', createdAt: 1766467200000 }), bill({ billDate: 20261201, createdAt: null })], toLocalYMD: () => day, getBillPendingAmount: () => 0, formatINR: String, _topMarqueeTimer: 1 });
            app.updateTopHeaderDynamicMarquee();
            expect([spans.marqueeTodayWorkTitle.textContent, spans.marqueeTodayDepthBadge.textContent]).toEqual(['3 Bores', '1000 FT']);
        } finally { globalThis.document = old; }
    });
    it('own rate and own bata per bore', () => {
        const x = computeBillTotals(rates, st({ bores: [bore(200, { baseDrillingRate: 150 }), bore(200, { bata: 500 })] }));
        expect([x.drillingCost, x.boreBataCost, bataNote(x)]).toEqual([56000, 1500, '(2 bores)']);
    });
    it('an empty bore costs nothing; one bore left = an ordinary bill', () => {
        const x = computeBillTotals(rates, st({ bores: [bore(200), bore(0), bore(300)] }));
        expect([x.bores.length, x.boreBataCost]).toEqual([2, 2000]);
        const one = computeBillTotals(rates, st({ bores: [bore(0), bore(300)] }));
        expect(one).toEqual(computeBillTotals(rates, st({ totalDepth: 300 })));
        expect('bores' in one).toBe(false);
    });
    it('Re-Bore: each bore flushes its own old feet', () => {
        const x = computeBillTotals(rates, st({ drillingType: 'repair', bores: [bore(300, { oldBoreDepth: 200 }), bore(200, { oldBoreDepth: 100 })] }));
        const a = computeBillTotals(rates, st({ drillingType: 'repair', totalDepth: 300, oldBoreDepth: 200 }));
        const b = computeBillTotals(rates, st({ drillingType: 'repair', totalDepth: 200, oldBoreDepth: 100 }));
        expect(x.drillingCost).toBe(a.drillingCost + b.drillingCost);
        expect([x.oldBoreDepth, x.oldBoreCost]).toEqual([300, a.oldBoreCost + b.oldBoreCost]);
    });
    it('opened again, a saved bill gives the same money', () => {
        const snap = JSON.parse(JSON.stringify({ ...r, rates: ratesForSnapshot(rates) }));
        const again = computeBillTotals(ratesForSavedBill(snap, sampleRates), { ...st(), ...snap, extraItems: snap.extraItems });
        expect(again.grandTotal).toBe(r.grandTotal);
        expect(again.bores).toEqual(r.bores);
        expect(again.extraItems.length).toBe(1);
    });
    it('papers: a heading per bore, ranges stay readable on old versions', () => {
        expect(r.slabDetails[1].range).toMatch(/^Bore 2 · 1\D200 ft$/);
        expect(plainRange(r.slabDetails[1].range)).toMatch(/^1\D200 ft$/);
        expect(slabGroups(r).map((g) => [g.n, g.depth, g.cost, g.slabs.length])).toEqual([[1, 200, 26000, 1], [2, 300, 40000, 2], [3, 500, 77000, 4]]);
        const html = slabRowsHtml(r, (v) => `₹${v}`, String);
        expect(html.match(/bore-head/g).length).toBe(3);
        expect(html).not.toMatch(/Drilling Bore/);
        expect([depthText(r), bataNote(r)]).toEqual(['3 bores · 1,000 ft', '(3 bores × ₹1,000)']);
        expect(billLines(r).find((l) => l.label.startsWith('Bore bata')).label).toBe('Bore bata (3 bores × ₹1,000)');
        expect(billChips(r)).toEqual(['3 bores 1000 ft', '5" 20 ft']);
        expect(headLines(r)).toEqual([['Drilling', 143000], ['Casing', 6000], ['Others', 3000]]);
    });
    it('reports count bores, not bills', () => {
        const bill = { id: 'a', billDate: '2026-12-23', custLocation: 'Rasipuram', payments: [], snapshot: r };
        const one = { id: 'b', billDate: '2026-12-22', custLocation: 'Rasipuram', payments: [], snapshot: computeBillTotals(rates, st({ totalDepth: 400 })) };
        const s = summarize([bill, one]);
        expect([s.bills, s.bores, s.avgDepth]).toEqual([2, 4, 350]);
        expect(depthBands([bill, one]).map((x) => x.bores)).toEqual([2, 2, 0, 0]);
        expect(workFor({ bills: [bill, one], month: '2026-12' })).toMatchObject({ bores: 4, avgDepth: 350 });
        expect(depthByPlace([bill, one])[0]).toMatchObject({ n: 4, avg: 350 });
    });
    it('5" pipe kept in Stock > Other items goes down by the bill', () => {
        const { entry } = makeItemEntry({ kind: 'purchase', name: '5" Casing Pipe', unit: 'ft', qty: 500, day: '2026-12-20' });
        const s = st({ bores: [bore(200, { pvc5Length: 40 }), bore(300, { pvc5Length: 60 })], openBore: 0, totalDepth: 200, pvc5Length: 40 });
        const snapshot = { ...computeBillTotals(rates, s), docType: 'INVOICE' };
        expect(itemStock({ entries: [entry], bills: [{ billDate: '2026-12-23', snapshot }] })[0]).toMatchObject({ used: 100, balance: 400 });
    });
    it('damaged rows never throw', () => {
        for (const bores of [null, 'x', {}, [null, null], [1, 2], [{}, {}], [bore('abc'), bore(-5)], Array(500).fill(bore(100))]) {
            expect(() => computeBillTotals(rates, st({ totalDepth: 100, bores }))).not.toThrow();
            expect(Number.isFinite(computeBillTotals(rates, st({ totalDepth: 100, bores })).grandTotal)).toBe(true);
        }
        expect(typedBores({ bores: Array(500).fill(bore(1)) }).length).toBe(20);
        expect([savedBores(null), boreCount(undefined), boreDepths(null), depthText(null), slabGroups(null)[0].slabs]).toEqual([[], 1, [0], '', []]);
    });
});

describe('ordinary bills stay exactly as before', () => {
    it('no new keys, and leftovers of the new ones change nothing', () => {
        const s = st({ boreDia: '6.5"', baseDrillingRate: 90, totalDepth: 500, pvc7Length: 40, pvc10Length: 20 });
        const a = computeBillTotals(sampleRates, s);
        for (const k of ['bores', 'pvc5Length', 'pvc5Rate', 'pvc5Cost']) expect(k in a).toBe(false);
        expect(a.extraItems).toEqual([]);
        expect(computeBillTotals(sampleRates, { ...s, pvc5Length: 0, bores: undefined, openBore: 0 })).toEqual(a);
        expect(a.grandTotal).toBe(49000 + 16000 + 14000 + 2000);
    });
});
