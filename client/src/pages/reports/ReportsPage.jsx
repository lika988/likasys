import { useEffect, useState } from 'react';
import { api } from '../../api.js';
import { eur } from '../offers/constants.js';

/** Raporti mujor i fitimit — vetëm për admin. */
export default function ReportsPage() {
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [r, setR] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setR(null);
    setError('');
    api(`/api/reports/monthly?month=${month}`)
      .then(setR)
      .catch((e) => setError(e.message));
  }, [month]);

  const neg = (n) => (n < 0 ? 'text-rose-600' : 'text-slate-900');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500">Sa fitove me të vërtetë në muaj: shitjet − kostoja − shpenzimet − pagat.</p>
        <input
          type="month"
          value={month}
          onChange={(e) => e.target.value && setMonth(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
        />
      </div>

      {error && <div className="rounded-lg bg-rose-50 border border-rose-200 text-rose-700 p-3 text-sm">{error}</div>}
      {!r && !error && <div className="p-8 text-center text-sm text-slate-400">Duke llogaritur…</div>}

      {r && (
        <>
          <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
            <Card label="Të ardhura neto" value={eur(r.revenue)} sub={`${r.invoiceCount} fatura · pa TVSH`} />
            <Card label="Kosto e mallit" value={eur(r.cogs)} sub="çmimi i blerjes i shitur" />
            <Card label="Fitimi bruto" value={eur(r.grossProfit)} sub="para shpenzimeve" tone={r.grossProfit < 0 ? 'bad' : 'good'} />
            <Card
              label="Fitimi neto"
              value={eur(r.netProfit)}
              sub={`marzhi ${r.margin}%`}
              tone={r.netProfit < 0 ? 'bad' : 'good'}
              strong
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="font-semibold text-slate-900 mb-3">Llogaritja</h3>
              <table className="w-full text-sm">
                <tbody className="divide-y divide-slate-100">
                  <Line label="Shitjet (pa TVSH)" value={eur(r.salesNet)} />
                  <Line label="− Kthimet (kredinota)" value={`−${eur(r.returns)}`} />
                  <Line label="= Të ardhura neto" value={eur(r.revenue)} bold />
                  <Line label="− Kosto e mallit" value={`−${eur(r.cogs)}`} />
                  <Line label="= Fitimi bruto" value={eur(r.grossProfit)} bold className={neg(r.grossProfit)} />
                  <Line label="− Shpenzimet" value={`−${eur(r.expenses)}`} />
                  <Line label="− Pagat e paguara" value={`−${eur(r.salaries)}`} />
                  <Line label="= Fitimi neto" value={eur(r.netProfit)} bold className={neg(r.netProfit)} />
                </tbody>
              </table>
              <p className="text-xs text-slate-400 mt-3">
                TVSH e mbledhur ({eur(r.tax)}) nuk numërohet si fitim. Blerjet e stokut ({eur(r.stockBought)}) nuk
                numërohen si shpenzim — kosto bëhet kur shiten mallrat.
              </p>
              {r.estimatedLines > 0 && (
                <p className="text-xs text-amber-700 mt-2">
                  {r.estimatedLines} artikuj nga faturat e vjetra: kosto e vlerësuar me çmimin aktual të blerjes.
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="font-semibold text-slate-900 mb-3">Produktet më fitimprurëse</h3>
              {r.topProducts.length === 0 ? (
                <p className="text-sm text-slate-400">Nuk ka shitje në këtë muaj.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead className="text-left text-xs uppercase text-slate-500">
                    <tr>
                      <th className="py-2">Produkti</th>
                      <th className="py-2 text-right">Sasia</th>
                      <th className="py-2 text-right">Shitjet</th>
                      <th className="py-2 text-right">Fitimi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {r.topProducts.map((p, i) => (
                      <tr key={i}>
                        <td className="py-2">{p.name}</td>
                        <td className="py-2 text-right font-mono">{p.qty}</td>
                        <td className="py-2 text-right font-mono">{eur(p.revenue)}</td>
                        <td className={`py-2 text-right font-mono font-semibold ${p.profit < 0 ? 'text-rose-600' : 'text-emerald-700'}`}>{eur(p.profit)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Card({ label, value, sub, tone, strong }) {
  const color = tone === 'bad' ? 'text-rose-600' : tone === 'good' ? 'text-emerald-700' : 'text-slate-900';
  return (
    <div className={`rounded-2xl border p-4 bg-white ${strong ? 'border-emerald-200 bg-emerald-50/40' : 'border-slate-200'}`}>
      <div className="text-xs uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`mt-1 text-2xl font-bold font-mono ${color}`}>{value}</div>
      <div className="text-xs text-slate-400 mt-1">{sub}</div>
    </div>
  );
}

function Line({ label, value, bold, className = '' }) {
  return (
    <tr>
      <td className={`py-2 ${bold ? 'font-semibold text-slate-900' : 'text-slate-600'}`}>{label}</td>
      <td className={`py-2 text-right font-mono ${bold ? 'font-semibold' : ''} ${className}`}>{value}</td>
    </tr>
  );
}
