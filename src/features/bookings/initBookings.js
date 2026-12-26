import { initBookingBill } from './bookingBill.js';
import { openAdvance, openBookingForm } from './bookingForms.js';
import { openBooking, openBookings } from './bookingUI.js';
import { initBookLink } from './bookLink.js';
import { openPrice } from './pricePage.js';

export function initBookings(app) {
    if (typeof document === 'undefined' || !app) return;
    app.openBookings = (o) => openBookings(app, o);
    app.openBooking = (id) => openBooking(app, id);
    app.openBookingForm = (o) => openBookingForm(app, o);
    app.openAdvance = (id) => openAdvance(app, id);
    app.openPrice = () => openPrice(app);
    initBookingBill(app);
    initBookLink(app);
}
