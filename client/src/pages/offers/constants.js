/** Konstantet e Modulit 03 — Ofertat. */

export const OFFER_STATUS = {
  Draft: { label: 'Draft', badge: 'bg-slate-100 text-slate-600', dot: 'bg-slate-400' },
  Sent: { label: 'Dërguar', badge: 'bg-sky-50 text-sky-700', dot: 'bg-sky-500' },
  Accepted: { label: 'Pranuar', badge: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
  Rejected: { label: 'Refuzuar', badge: 'bg-rose-50 text-rose-600', dot: 'bg-rose-500' },
};

export const eur = (n) => `€${Number(n || 0).toFixed(2)}`;

/** Llogaritja e totaleve (pasqyrë me serverin — i njëjti formulë). */
export function computeTotals(items, discountType, discountValue, taxPercent) {
  const r2 = (n) => Math.round(n * 100) / 100;
  const subtotal = r2(
    items.reduce((s, it) => s + (Number(it.quantity) || 0) * (Number(it.unitPrice) || 0), 0)
  );
  const dv = Number(discountValue) || 0;
  let discount = discountType === 'percent' ? subtotal * (dv / 100) : dv;
  discount = r2(Math.min(Math.max(discount, 0), subtotal));
  const taxable = r2(subtotal - discount);
  const tax = r2(taxable * ((Number(taxPercent) || 0) / 100));
  const total = r2(taxable + tax);
  return { subtotal, discount, tax, total };
}
