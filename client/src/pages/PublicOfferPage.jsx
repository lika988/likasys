import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';

/** Oferta publike (hapet me QR/link, pa hyrje) — klienti shikon dhe pranon ose refuzon. */

const eur = (n) => `€${Number(n || 0).toFixed(2)}`;

async function call(path, options) {
  const res = await fetch(path, {
    ...options,
    headers: { 'content-type': 'application/json' },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Gabim ${res.status}`);
  return data;
}

export default function PublicOfferPage() {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null); // 'Accepted' | 'Rejected'
  const [msg, setMsg] = useState('');

  useEffect(() => {
    call(`/api/public/offer/${token}`)
      .then(setData)
      .catch((e) => setError(e.message));
  }, [token]);

  async function respond(decision) {
    setBusy(true);
    setMsg('');
    try {
      await call(`/api/public/offer/${token}/respond`, {
        method: 'POST',
        body: JSON.stringify({ decision, name }),
      });
      setDone(decision === 'accept' ? 'Accepted' : 'Rejected');
    } catch (e) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  }

  if (error) {
    return (
      <Shell>
        <div className="text-center py-16 text-slate-500">{error}</div>
      </Shell>
    );
  }
  if (!data) return <Shell><div className="text-center py-16 text-slate-400">Duke ngarkuar…</div></Shell>;

  const o = data.offer;
  const b = data.business;
  const decided = done || (o.responded ? o.status : null);
  const canRespond = !decided && !o.expired;

  return (
    <Shell>
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            {b.logoDataUrl && <img src={b.logoDataUrl} alt="" className="h-12 w-12 object-contain" />}
            <div>
              <div className="font-bold text-slate-900">{b.name || 'LIKAsys'}</div>
              <div className="text-xs text-slate-500">{[b.phone, b.address].filter(Boolean).join(' · ')}</div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs uppercase tracking-wide text-slate-400">Ofertë</div>
            <div className="font-mono font-semibold">{o.number}</div>
            <div className="text-xs text-slate-500">{o.offerDate}</div>
          </div>
        </div>

        <div className="px-6 py-4 text-sm text-slate-600 flex flex-wrap gap-x-6 gap-y-1">
          {o.clientName && <div>Për: <b className="text-slate-900">{o.clientName}</b></div>}
          {o.validUntil && <div>E vlefshme deri: <b className={o.expired ? 'text-rose-600' : 'text-slate-900'}>{o.validUntil}</b></div>}
        </div>

        <div className="px-6 pb-2 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-slate-400 border-b border-slate-200">
              <tr>
                <th className="py-2">Artikulli</th>
                <th className="py-2 text-right">Sasia</th>
                <th className="py-2 text-right">Çmimi</th>
                <th className="py-2 text-right">Totali</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {o.items.map((it, i) => (
                <tr key={i}>
                  <td className="py-2.5 pr-3">
                    <div className="font-medium text-slate-800">{it.name}</div>
                    {it.description && <div className="text-xs text-slate-400">{it.description}</div>}
                  </td>
                  <td className="py-2.5 text-right font-mono">{it.qty}</td>
                  <td className="py-2.5 text-right font-mono">{eur(it.price)}</td>
                  <td className="py-2.5 text-right font-mono">{eur(it.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="px-6 py-4 bg-slate-50 space-y-1.5 text-sm">
          <Row label="Nëntotali" value={eur(o.subtotal)} />
          {o.discountValue > 0 && (
            <Row
              label="Zbritja"
              value={`−${eur(o.discountType === 'percent' ? (o.subtotal * o.discountValue) / 100 : o.discountValue)}`}
            />
          )}
          {o.taxPercent > 0 && <Row label={`Taksa (${o.taxPercent}%)`} value={eur(o.total - (o.subtotal - (o.discountType === 'percent' ? (o.subtotal * o.discountValue) / 100 : o.discountValue)))} />}
          <div className="flex justify-between border-t border-slate-200 pt-2 font-semibold text-base">
            <span>Gjithsej</span>
            <span className="font-mono">{eur(o.total)}</span>
          </div>
        </div>

        {o.note && <div className="px-6 py-4 text-sm text-slate-600 whitespace-pre-wrap">{o.note}</div>}

        <div className="px-6 py-5 border-t border-slate-200">
          {decided === 'Accepted' && (
            <Banner tone="ok">✅ Oferta u pranua. Faleminderit! Do të të kontaktojmë për hapat e radhës.</Banner>
          )}
          {decided === 'Rejected' && <Banner tone="muted">Oferta u refuzua. Faleminderit që e shikove.</Banner>}
          {o.expired && !decided && (
            <Banner tone="err">Kjo ofertë ka skaduar. Kontakto dyqanin për një ofertë të re.</Banner>
          )}

          {canRespond && (
            <div className="space-y-3">
              <label className="block">
                <span className="text-sm font-medium text-slate-700">Emri yt (për ta pranuar)</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={120}
                  placeholder="p.sh. Arben Krasniqi"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  onClick={() => respond('accept')}
                  disabled={busy || name.trim().length < 2}
                  className="flex-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold py-3 transition"
                >
                  Pranoj ofertën
                </button>
                <button
                  onClick={() => respond('reject')}
                  disabled={busy}
                  className="sm:w-40 rounded-xl border border-slate-300 hover:bg-slate-50 disabled:opacity-50 text-slate-700 font-medium py-3 transition"
                >
                  Refuzo
                </button>
              </div>
              {msg && <div className="text-sm text-rose-600">{msg}</div>}
            </div>
          )}
        </div>
      </div>
      <p className="text-center text-xs text-slate-400 mt-4">Oferta u gjenerua nga LIKAsys</p>
    </Shell>
  );
}

function Shell({ children }) {
  return (
    <div className="min-h-screen bg-slate-100 py-8 px-4">
      <div className="max-w-2xl mx-auto">{children}</div>
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex justify-between">
      <span className="text-slate-500">{label}</span>
      <span className="font-mono">{value}</span>
    </div>
  );
}

function Banner({ tone, children }) {
  const cls =
    tone === 'ok'
      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
      : tone === 'err'
        ? 'bg-rose-50 text-rose-700 border-rose-200'
        : 'bg-slate-50 text-slate-600 border-slate-200';
  return <div className={`rounded-xl border p-4 text-sm ${cls}`}>{children}</div>;
}
