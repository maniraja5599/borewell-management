// Auto-split from the original single-file app.js. Methods are mixed into BoreBillSaaSApp (see app/App.js).
import { STORAGE_KEYS } from '../../data/storage.js';
import { drawUpiQr } from './upiQr.js';
import { paintBillQr } from '../bookings/bookLink.js';
import { paintLook } from '../bill/billLook.js';
import { openLogoCropper } from './logoCropper.js';

export class BrandMixin {
    getDocFooterTermsNote(docType = 'INVOICE') {
        const b = this.brand || this.defaultBrand;
        if (docType === 'QUOTATION') {
            return (b.termsNote ?? '').trim();
        }
        let billNote = (b.finalBillTermsNote ?? '').trim();
        // Guarantee the Quotation rock-strata disclaimer or old Tamil thank-you never appears on a Final Bill
        if (/பாறை கடினம்|rock strata|எங்கள் நிறுவனத்தைத்|நன்றி/i.test(billNote)) {
            billNote = 'Thank you !';
        }
        return billNote;
    }

    getCasing1Name() {
        return (this.brand?.casing1Name || '7" Casing Pipe').trim();
    }

    getCasing2Name() {
        return (this.brand?.casing2Name || '10" Casing Pipe').trim();
    }

    getCasing1ShortName() {
        const name = this.getCasing1Name();
        const m = name.match(/\d+(?:\.\d+)?["″]/);
        return m ? m[0] : (name.length > 10 ? name.slice(0, 8) : name);
    }

    getCasing2ShortName() {
        const name = this.getCasing2Name();
        const m = name.match(/\d+(?:\.\d+)?["″]/);
        return m ? m[0] : (name.length > 10 ? name.slice(0, 8) : name);
    }

    syncCasingNamesUI() {
        const c1 = this.getCasing1Name();
        const c2 = this.getCasing2Name();

        // New bill stage 3 labels: clean header without trailing "Pipe" so ₹badge never causes truncation
        const lbl1 = document.getElementById('labelPvc7Name');
        if (lbl1) lbl1.textContent = c1.replace(/\s+Pipe$/i, '');
        const lbl2 = document.getElementById('labelPvc10Name');
        if (lbl2) lbl2.textContent = c2.replace(/\s+Pipe$/i, '');

        // Rates › Casing pipes (the only place pipe names and rates are edited)
        const s1 = document.getElementById('setCasing1Name');
        if (s1 && document.activeElement !== s1) s1.value = c1;
        const s2 = document.getElementById('setCasing2Name');
        if (s2 && document.activeElement !== s2) s2.value = c2;
        const sR1 = document.getElementById('setCasing1Rate');
        if (sR1 && document.activeElement !== sR1) sR1.value = this.liveRates().pvc7Rate || 400;
        const sR2 = document.getElementById('setCasing2Rate');
        if (sR2 && document.activeElement !== sR2) sR2.value = this.liveRates().pvc10Rate || 700;
    }

    applyCasingSettings(p1Name, p1Rate, p2Name, p2Rate) {
        if (p1Name) this.brand.casing1Name = p1Name.trim();
        if (p2Name) this.brand.casing2Name = p2Name.trim();
        // Default pipe rates belong to the company: the live rates and the applied rate card.
        // A saved bill that is open keeps the prices it was billed at.
        const live = this.liveRates();
        const card = this.getActiveRateProfile?.();
        const editingSavedBill = Boolean(this.ratesBeforeBillEdit);
        const setRate = (key, val, inputId) => {
            if (val === undefined || isNaN(val) || val <= 0) return;
            live[key] = val;
            if (card?.rates) card.rates[key] = val;
            if (!editingSavedBill) {
                const inp = document.getElementById(inputId);
                if (inp) inp.value = val;
            }
        };
        setRate('pvc7Rate', p1Rate, 'pvc7RateInput');
        setRate('pvc10Rate', p2Rate, 'pvc10RateInput');
        this.saveToStorage(STORAGE_KEYS.brand, this.brand);
        this.saveToStorage(STORAGE_KEYS.rates, live);
        if (card) this.saveToStorage(STORAGE_KEYS.rateProfiles, this.rateProfiles);
        this.renderRateProfilesUI?.();
        this.syncCasingNamesUI();
        this.calculateAndRender();
    }

    /** The company's details in their clean form (Company profile, first-day setup, share). Saves them. */
    tidyBrand(saveStorage = true) {
        const b = this.brand;
        const text = (v) => String(v ?? '').trim();
        b.phoneCountryCode = b.phoneCountryCode || this.defaultCountryCode || '+91';
        b.companyName = text(b.companyName) || 'MY BOREWELLS';
        b.tagline = text(b.tagline);
        b.phones = text(b.phones) ? this.formatCompanyPhonesWithCountryCode(text(b.phones), b.phoneCountryCode) : '';
        b.billPrefix = text(b.billPrefix).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
        b.nextQuoteSeq = Math.max(1, parseInt(b.nextQuoteSeq, 10) || 101);
        b.nextBillSeq = Math.max(1, parseInt(b.nextBillSeq, 10) || 101);
        b.address = text(b.address);
        b.website = text(b.website);
        b.gstNumber = text(b.gstNumber).toUpperCase();
        b.termsNote = text(b.termsNote);
        b.finalBillTermsNote = this.getDocFooterTermsNote('INVOICE');

        // Pipe rates are saved only by Rates › Casing pipes › Save (applyCasingSettings).
        if (saveStorage) {
            this.saveToStorage(STORAGE_KEYS.brand, this.brand);
            this.saveToStorage(STORAGE_KEYS.rates, this.rates);
        }
    }

    applyBrandToUI() {
        const b = this.brand;
        const themeName = b.theme || 'emerald';
        document.documentElement.setAttribute('data-theme', themeName);

        const themeColorMap = {
            emerald: '#15803d',
            royal: '#1d4ed8',
            crimson: '#b91c1c',
            amber: '#b45309',
            violet: '#7c3aed',
            slate: '#0f172a',
            teal: '#0f766e',
            copper: '#c2410c',
            indigo: '#4338ca',
            graphite: '#334155'
        };
        const metaTheme = document.getElementById('metaThemeColor');
        if (metaTheme) {
            metaTheme.setAttribute('content', themeColorMap[themeName] || '#15803d');
        }

        const compName = (b.companyName || '').trim() || 'MY BOREWELL COMPANY';
        const tagline = (b.tagline || '').trim();
        const address = (b.address || '').trim();
        const brandPhoneCode = b.phoneCountryCode || this.defaultCountryCode || '+91';
        const phones = this.formatCompanyPhonesWithCountryCode((b.phones || '').trim(), brandPhoneCode);
        const website = (b.website || '').trim();

        const headerCompEl = document.getElementById('headerCompanyName');
        if (headerCompEl) {
            headerCompEl.textContent = compName;
            this.fitHeaderTitles?.();
        }
        const headerTaglineEl = document.getElementById('headerCompanyTagline');
        if (headerTaglineEl) {
            headerTaglineEl.textContent = tagline;
            headerTaglineEl.style.display = 'none'; // Slogan completely hidden in top fixed bar
        }
        const headerLocKicker = document.getElementById('marqueeLocKicker');
        if (headerLocKicker) {
            const locText = (address.split(',')[0] || '').trim();
            headerLocKicker.textContent = locText ? `📍 ${locText}` : '';
        }

        document.getElementById('receiptCompanyName').textContent = compName;
        const rcptTaglineEl = document.getElementById('receiptCompanyTagline');
        if (rcptTaglineEl) {
            rcptTaglineEl.textContent = tagline;
            rcptTaglineEl.style.display = tagline ? 'block' : 'none';
        }
        const rcptAddrEl = document.getElementById('receiptCompanyAddress');
        if (rcptAddrEl) {
            rcptAddrEl.textContent = address;
            rcptAddrEl.style.display = address ? 'block' : 'none';
        }
        const rcptPhoneEl = document.getElementById('receiptCompanyPhone');
        if (rcptPhoneEl) {
            rcptPhoneEl.textContent = phones;
            const phoneRow = rcptPhoneEl.closest('span');
            if (phoneRow) phoneRow.style.display = phones ? '' : 'none';
        }
        document.getElementById('rcptSignCompany').textContent = compName;

        const rcptTermsEl = document.getElementById('receiptTermsText');
        if (rcptTermsEl) {
            const activeDoc = (this.lastResult?.docType || this.state?.docType || 'INVOICE') === 'QUOTATION' ? 'QUOTATION' : 'INVOICE';
            const activeFooterNote = this.getDocFooterTermsNote(activeDoc);
            rcptTermsEl.textContent = activeFooterNote;
            rcptTermsEl.style.display = activeFooterNote ? 'block' : 'none';
            rcptTermsEl.classList.toggle('is-quotation', activeDoc === 'QUOTATION');
            rcptTermsEl.classList.toggle('is-final-bill', activeDoc !== 'QUOTATION');
        }
        const rcptWebBox = document.getElementById('rcptWebsiteBox');
        const rcptWebTxt = document.getElementById('rcptWebsiteText');
        if (rcptWebBox && rcptWebTxt) {
            rcptWebTxt.textContent = website;
            rcptWebBox.style.display = website ? 'block' : 'none';
        }

        const setCardTxt = (id, val) => {
            const el = document.getElementById(id);
            if (el) el.textContent = val;
        };
        // Populate Data Vault Stats (Tab 5)
        setCardTxt('vaultStatCustomers', (this.customers || []).length);
        setCardTxt('vaultStatBills', (this.history || []).length);
        setCardTxt('vaultStatRates', (this.rateProfiles || []).length);

        const gstBadge = document.getElementById('receiptCompanyGstBadge');
        if (b.gstNumber && b.gstNumber.trim()) {
            gstBadge.style.display = 'inline-block';
            document.getElementById('receiptCompanyGstNo').textContent = b.gstNumber.trim();
        } else {
            gstBadge.style.display = 'none';
        }

        const upiBox = document.getElementById('rcptUpiBox');
        if (b.upiId && b.upiId.trim()) {
            upiBox.style.display = 'flex';
            document.getElementById('rcptUpiId').textContent = b.upiId.trim();
            const upiNameLine = document.getElementById('rcptUpiNameLine');
            const upiNameVal = document.getElementById('rcptUpiName');
            if (upiNameLine && upiNameVal) {
                if (b.upiName && b.upiName.trim()) {
                    upiNameVal.textContent = b.upiName.trim();
                    upiNameLine.style.display = 'block';
                } else {
                    upiNameLine.style.display = 'none';
                }
            }

            // The QR (upiQr.js). A mobile number is not a UPI ID: shown as text, no QR that cannot pay.
            const qrCanvas = document.getElementById('rcptUpiQrCanvas');
            const drawn = drawUpiQr(qrCanvas, b);
            const qrCard = qrCanvas?.closest?.('.rcpt-qr-card');
            if (qrCard) qrCard.style.display = drawn ? '' : 'none';
            const upiTitle = document.getElementById('rcptUpiTitle');
            if (upiTitle) upiTitle.textContent = drawn ? 'Scan to pay by UPI' : 'UPI / GPay';
        } else {
            upiBox.style.display = 'none';
        }

        paintBillQr(b); // the QR of the own booking link, when the owner wants it on the bill

        const hasLogo = Boolean(b.logoDataUrl);
        // Bill paper: the letterhead keeps the logo's own shape, and is centred when there is none.
        document.getElementById('printableBillCard')?.classList.toggle('has-logo', hasLogo);
        paintLook(document.getElementById('printableBillCard'), b); // design and colour (Menu › Bill look)
        ['headerLogo', 'receiptLogo'].forEach(p => {
            const img = document.getElementById(`${p}Img`);
            const fb = document.getElementById(`${p}Fallback`);
            if (img && fb) {
                if (hasLogo) {
                    img.src = b.logoDataUrl;
                    img.style.display = 'block';
                    fb.style.display = 'none';
                } else {
                    img.src = '';
                    img.style.display = 'none';
                    fb.style.display = 'inline-flex';
                }
            }
        });

        const themeLabels = {
            emerald: 'Emerald Green',
            royal: 'Royal Blue',
            crimson: 'Rig Red',
            amber: 'Earth Gold',
            violet: 'Royal Violet',
            slate: 'Slate Dark',
            teal: 'Aqua Teal',
            copper: 'Copper Bronze',
            indigo: 'Deep Indigo',
            graphite: 'Graphite Pro'
        };

        const activeLbl = document.getElementById('activeThemeBadgeLabel');
        if (activeLbl) {
            activeLbl.textContent = `Active: ${themeLabels[themeName] || themeName}`;
        }

        const tlpName = document.getElementById('tlpSampleCompanyName');
        if (tlpName) {
            tlpName.textContent = compName;
        }

        document.querySelectorAll('.theme-swatch, .theme-preset-card').forEach(sw => {
            sw.classList.toggle('active', sw.dataset.theme === themeName);
        });

        this.syncCasingNamesUI();
        this.renderCompanyPage?.();
    }

    handleLogoUpload(file) {
        if (!file) return;
        if (!file.type || !file.type.startsWith("image/")) {
            this.showToast("⚠️ Please select a valid image file (PNG, JPG, WebP)");
            return;
        }
        if (file.size > 10 * 1024 * 1024) {
            this.showToast("⚠️ Logo file is too large (max 10MB)");
            return;
        }
        const reader = new FileReader();
        reader.onerror = () => {
            this.showToast("❌ Failed to read image file");
        };
        // The crop sheet saves a fixed-size image (Square 384×384 or Wide 512×256), so the logo
        // fits the same way on every screen.
        reader.onload = (e) => this.openLogoCrop(e.target.result);
        reader.readAsDataURL(file);
    }

    /** Crop sheet for a new logo, or to re-fit the current one (tap the logo on the Company card). */
    openLogoCrop(srcDataUrl = this.brand?.logoDataUrl) {
        if (!srcDataUrl) return;
        openLogoCropper(this, srcDataUrl, {
            onDone: (dataUrl) => {
                this.brand.logoDataUrl = dataUrl;
                this.saveToStorage(STORAGE_KEYS.brand, this.brand);
                this.applyBrandToUI();
                this.showToast('✅ Company Logo updated!');
            },
        });
    }

    /* ==========================================================================
       MULTI-RATE PROFILES, MASTER SLAB RATES & PRICE SETTINGS MANAGEMENT
       ========================================================================== */
}
