import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';

const fmtM = (n) =>
  Number(n || 0).toLocaleString('sq-AL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';

/** Portali publik i klientit (QR) — pa hyrje: faturat, borxhet, kthimet. */
export default function PublicClientPage() {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    fetch(`/api/public/client/${encodeURIComponent(token)}`)
      .then((r) => r.json().then((j) => ({ ok: r.ok, j })))
      .then(({ ok, j }) => {
        if (!alive) return;
        if (!ok) setError(j.error || 'Gabim në server');
        else setData(j);
      })
      .catch(() => alive && setError('Gabim rrjeti'));
    return () => {
      alive = false;
    };
  }, [token]);

  if (error) {
    return (
      <div className="min-h-screen bg-slate-50 grid place-items-center p-6 text-center">
        <div>
          <div className="text-4xl mb-2">🔒</div>
          <p className="text-sm text-slate-600 font-medium">{error}</p>
          <p className="text-xs text-slate-400 mt-1">
            Lidhja mund të jetë e pavlefshme ose e skaduar.
          </p>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-slate-50 grid place-items-center text-slate-400 text-sm">
        Duke hapur portalin…
      </div>
    );
  }

  const { client, summary, invoices, business } = data;
  const openCount = invoices.filter(
    (i) => i.kind === 'invoice' && (i.status === 'issued' || i.status === 'partial')
  ).length;

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Koka e biznesit */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-lg mx-auto px-4 py-4 flex items-center gap-3">
          {business.logoDataUrl ? (
            <img src={business.logoDataUrl} alt="" className="h-10 w-10 rounded-lg object-contain" />
          ) : (
            <div className="h-10 w-10 rounded-lg bg-indigo-600 text-white grid place-items-center font-bold">
              {(business.name || 'L')[0]}
            </div>
          )}
          <div className="min-w-0">
            <div className="font-semibold text-slate-900 truncate">{business.name || 'Biznesi'}</div>
            <div className="text-xs text-slate-500">Portali i klientit</div>
          </div>
        </div>
      </header>

      <main className="max-w-lg mx-auto px-4 py-5">
        {/* Klienti */}
        <h1 className="text-xl font-bold text-slate-900">{client.name}</h1>
        {(client.phones?.length > 0 || client.email) && (
          <p className="text-sm text-slate-500 mt-0.5">
            {[client.phones?.join(', '), client.email].filter(Boolean).join(' · ')}
          </p>
        )}

        {/* Përmbledhja */}
        <div className="grid grid-cols-2 gap-3 mt-4">
          <SummaryCard label="Blerje gjithsej" value={fmtM(summary.purchased)} />
          <SummaryCard label="Paguar" value={fmtM(summary.paid)} tone="green" />
          <SummaryCard label="Borxh" value={fmtM(summary.owed)} tone="red" />
          <SummaryCard label="Kthyer" value={fmtM(summary.returned)} tone="amber" />
        </div>

        {summary.owed > 0 && (
          <div className="mt-3 rounded-xl bg-rose-50 border border-rose-100 px-4 py-3 text-sm text-rose-700">
            ⚠️ Keni <b>{fmtM(summary.owed)}</b> të papaguara ({openCount} fatura të hapura).
          </div>
        )}

        {/* Faturat */}
        <h2 className="font-semibold text-slate-900 mt-6 mb-2">
          Faturat <span className="text-slate-400 font-normal">({summary.invoiceCount})</span>
        </h2>
        {invoices.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-400">
            Ende nuk ka fatura të regjistruara.
          </div>
        ) : (
          <ul className="space-y-2">
            {invoices.map((inv) => (
              <li
                key={inv.number + inv.createdAt}
                className="rounded-xl border border-slate-200 bg-white p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-sm font-semibold text-slate-900">
                      {inv.number}
                    </span>
                    {inv.kind === 'credit' && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 font-medium">
                        Kthim
                      </span>
                    )}
                    <StatusPill inv={inv} />
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    {String(inv.createdAt).slice(0, 10)}
                    {inv.kind === 'invoice' && inv.status !== 'paid' && Number(inv.balance) > 0 && (
                      <span className="text-rose-600 font-medium"> · Borxhi: {fmtM(inv.balance)}</span>
                    )}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div
                    className={`text-sm font-semibold ${
                      inv.kind === 'credit' ? 'text-amber-600' : 'text-slate-900'
                    }`}
                  >
                    {inv.kind === 'credit' ? '−' : ''}
                    {fmtM(inv.total)}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}

        <p className="text-center text-xs text-slate-400 mt-6 mb-4">
          Gjeneruar me LIKAsys · {new Date().toLocaleDateString('sq-AL')}
        </p>
      </main>
    </div>
  );
}

function SummaryCard({ label, value, tone }) {
  const tones = {
    green: 'text-emerald-600',
    red: 'text-rose-600',
    amber: 'text-amber-600',
  };
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3.5">
      <div className="text-[11px] text-slate-500 uppercase tracking-wide">{label}</div>
      <div className={`text-base font-bold mt-0.5 ${tones[tone] || 'text-slate-900'}`}>{value}</div>
    </div>
  );
}

function StatusPill({ inv }) {
  if (inv.kind === 'credit') {
    return <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">Kthyer</span>;
  }
  if (inv.status === 'paid') {
    return <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700">E paguar</span>;
  }
  if (inv.status === 'issued') {
    return <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-700">E lëshuar</span>;
  }
  return <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">{inv.status}</span>;
}
