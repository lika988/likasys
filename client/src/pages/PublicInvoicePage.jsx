import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';

/**
 * Portali publik i faturës (M012) — hapet nga QR-ja, PA hyrje në sistem.
 * Rruga: /p/invoice/:token
 */
const STATUS_LABEL = { draft: 'Draft', issued: 'E lëshuar', paid: 'E paguar' };

export default function PublicInvoicePage() {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    fetch(`/api/public/invoice/${encodeURIComponent(token)}`)
      .then(async (r) => {
        const body = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(body.error || 'Fatura nuk u gjet');
        if (alive) setData(body);
      })
      .catch((e) => alive && setError(e.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [token]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 grid place-items-center text-slate-400 text-sm">
        Duke ngarkuar faturën…
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-slate-50 grid place-items-center p-6">
        <div className="text-center space-y-3">
          <div className="text-4xl">🔗</div>
          <div className="font-semibold text-slate-800">Lidhja nuk është e vlefshme</div>
          <p className="text-sm text-slate-500">{error || 'Fatura nuk u gjet'}</p>
        </div>
      </div>
    );
  }

  const { invoice: inv, business: biz } = data;
  const subtotal = Number(inv.subtotal) || 0;
  const discount = Number(inv.discount) || 0;
  const taxAmount = Number(inv.taxAmount) || 0;
  const total = Number(inv.total) || 0;

  return (
    <div className="min-h-screen bg-slate-50 py-6 px-4">
      <div className="max-w-xl mx-auto bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Koka e biznesit */}
        <div className="px-6 pt-6 pb-4 border-b-2 border-slate-900 flex items-start gap-3">
          {biz.logoDataUrl ? (
            <img src={biz.logoDataUrl} alt="" className="w-14 h-14 object-contain rounded-lg" />
          ) : null}
          <div className="flex-1 min-w-0">
            <div className="font-bold text-lg text-slate-900 truncate">
              {biz.name || 'LIKAsys'}
            </div>
            <div className="text-xs text-slate-500 space-y-0.5 mt-1">
              {biz.address && <div>{biz.address}</div>}
              {biz.phone && <div>{biz.phone}</div>}
            </div>
          </div>
          <div className="text-right shrink-0">
            <div className="text-sm font-bold uppercase tracking-wide text-slate-900">
              {inv.kind === 'credit' ? 'Kthim' : 'Faturë'}
            </div>
            <div className="font-mono text-sm font-semibold text-slate-700">{inv.number}</div>
          </div>
        </div>

        <div className="px-6 py-4 flex items-center justify-between text-xs text-slate-500">
          <span>Data: {String(inv.createdAt).slice(0, 10)}</span>
          <span
            className={`px-2 py-1 rounded-full font-medium ${
              inv.status === 'paid'
                ? 'bg-emerald-50 text-emerald-700'
                : inv.status === 'issued'
                  ? 'bg-amber-50 text-amber-700'
                  : 'bg-slate-100 text-slate-600'
            }`}
          >
            {STATUS_LABEL[inv.status] || inv.status}
          </span>
        </div>

        {/* Artikujt */}
        <div className="px-6">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-slate-400 border-b border-slate-100">
                <th className="py-2 font-semibold">Artikulli</th>
                <th className="py-2 font-semibold text-right">Sasia</th>
                <th className="py-2 font-semibold text-right">Çmimi</th>
                <th className="py-2 font-semibold text-right">Totali</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {(inv.items || []).map((it, i) => (
                <tr key={i}>
                  <td className="py-2.5 text-slate-800">{it.name}</td>
                  <td className="py-2.5 text-right font-mono text-slate-600">{it.qty}</td>
                  <td className="py-2.5 text-right font-mono text-slate-600">
                    {Number(it.price).toFixed(2)}
                  </td>
                  <td className="py-2.5 text-right font-mono font-medium text-slate-900">
                    {(Number(it.price) * Number(it.qty)).toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totales */}
        <div className="px-6 py-4 space-y-1.5 text-sm border-t border-slate-100 mt-2">
          <div className="flex justify-between text-slate-600">
            <span>Nëntotali</span>
            <span className="font-mono">{subtotal.toFixed(2)} €</span>
          </div>
          {discount > 0 && (
            <div className="flex justify-between text-slate-600">
              <span>Zbritja</span>
              <span className="font-mono">−{discount.toFixed(2)} €</span>
            </div>
          )}
          {Number(inv.taxRate) > 0 && (
            <div className="flex justify-between text-slate-600">
              <span>TVSH ({Number(inv.taxRate)}%)</span>
              <span className="font-mono">{taxAmount.toFixed(2)} €</span>
            </div>
          )}
          <div className="flex justify-between text-base font-bold text-slate-900 pt-2 border-t border-slate-200">
            <span>Totali</span>
            <span className="font-mono">{total.toFixed(2)} €</span>
          </div>
        </div>

        <div className="px-6 py-3 bg-slate-50 text-[11px] text-slate-400 text-center">
          Gjeneruar me LIKAsys · kjo faturë është e vlefshme pa nënshkrim
        </div>
      </div>
    </div>
  );
}
