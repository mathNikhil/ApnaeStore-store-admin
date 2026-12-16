// Rental part of a combined bill (buy order + rentals booked in the same checkout).
// Rent + GST is paid at return. Today the customer pays buy cost + the refundable deposit.
export async function loadOrderRentals(api, storeId, token, orderRef) {
    if (!storeId || !token || !orderRef) return [];
    try {
        const res = await fetch(`${api}/api/store/${storeId}/admin/rentals/by-order/${encodeURIComponent(orderRef)}`, { headers: { Authorization: `Bearer ${token}` } });
        const j = await res.json();
        return j && j.success && Array.isArray(j.data) ? j.data : [];
    } catch { return []; }
}

const n = (v) => Number(v || 0);
const day = (iso) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

export function rentalSummary(rentals, buyTotal) {
    const list = (rentals || []).filter(r => !['declined', 'cancelled', 'expired', 'withdrawn'].includes(r.status));
    if (!list.length) return null;
    const rent = list.reduce((s, r) => s + n(r.rental_amount), 0);
    const gst = list.reduce((s, r) => s + n(r.breakdown && r.breakdown.gstAmount), 0);
    const deposit = list.reduce((s, r) => s + n(r.deposit_amount), 0);
    return {
        rows: list.map(r => ({ no: r.booking_no, name: r.product_name || 'Rental', qty: n(r.quantity) || 1, from: day(r.requested_start), to: day(r.requested_end), rent: n(r.rental_amount), deposit: n(r.deposit_amount) })),
        rent, gst, rentTotal: rent + gst, deposit,
        buy: n(buyTotal), payToday: Math.round((n(buyTotal) + deposit) * 100) / 100,
    };
}
