import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import Icon from '../../components/Icon.jsx';
import { exportCsv } from '../../utils/csv.js';

/** Moduli04 — Lista e faturave: kërkim, filtra statusi, shlyerje, shiko/printo. */

const STATUS_TABS = [
  ['', 'Të gjitha'],
  ['draft', 'Draft'],
  ['issued', 'Të lëshuara'],
  ['paid', 'Të paguara'],
];

const STATUS_BADGE = {
  draft: 'bg-slate-100 text-slate-600',
  issued: 'bg-amber-50 text-amber-700',
  paid: 'bg-emerald-50 text-emerald-700',
};

const STATUS_LABEL = { draft: 'Draft', issued: 'E lëshuar', paid: 'E paguar' };

const METHOD_LABEL = { cash: 'Cash', card: 'Kartë', mobile: 'Mobil', split: 'E ndarë' };

export default function InvoicesPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [msg, setMsg] = useState('');

  async function load() {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search) qs.set('search', search);
      if (status) qs.set('status', status);
      const d = await api(`/api/invoices?${qs}`);
      setItems(d.items);
    } catch (e) {
      setMsg(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const t = setTimeout(load, search ? 300 : 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, status]);

  async function markPaid(inv) {
    if (!window.confirm(`Ta shlyej faturën ${inv.number} (${inv.total.toFixed(2)})?`)) return;
    try {
      await api(`/api/invoices/${inv.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'paid' }),
      });
      setMsg('');
      load();
    } catch (e) {
      setMsg(e.message);
    }
  }

  async function removeDraft(inv) {
    if (!window.confirm(`Ta fshij draftin ${inv.number}?`)) return;
    try {
      await api(`/api/invoices/${inv.id}`, { method: 'DELETE' });
      load();
    } catch (e) {
      setMsg(e.message);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Faturat</h2>
          <p className="text-slate-500 mt-1">Moduli04 — faturim i shpejtë stil POS</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() =>
              exportCsv('faturat.csv', items, [
                { key: 'number', label: 'Numri' },
                { key: 'clientName', label: 'Klienti' },
                { key: 'total', label: 'Totali' },
                { key: 'status', label: 'Statusi' },
                { key: 'createdAt', label: 'Data' },
              ])
            }
            className="inline-flex items-center gap-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-medium px-4 py-2.5 rounded-xl text-sm transition"
            title="Eksporto si CSV"
          >
            ⬇️ Eksport
          </button>
          <Link
            to="/invoices/new"
            className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium px-4 py-2.5 rounded-xl text-sm transition"
          >
            <Icon name="plus" className="h-4 w-4" /> Faturë e re
          </Link>
        </div>
      </div>

      {msg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {msg}
        </div>
      )}

      {/* Kërkim + filtra */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Icon
            name="search"
            className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Kërko numër ose klient…"
            className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <div className="flex gap-1 bg-slate-100 rounded-xl p-1">
          {STATUS_TABS.map(([v, label]) => (
            <button
              key={v}
              onClick={() => setStatus(v)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition ${
                status === v ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Tabela */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-slate-400 text-sm">Duke ngarkuar…</div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-slate-500">Asnjë faturë.</p>
            <Link
              to="/invoices/new"
              className="inline-flex items-center gap-2 text-indigo-600 font-medium text-sm"
            >
              <Icon name="plus" className="h-4 w-4" /> Krijo faturën e parë
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="text-left px-4 py-3">Numri</th>
                  <th className="text-left px-4 py-3">Klienti</th>
                  <th className="text-right px-4 py-3">Totali</th>
                  <th className="text-left px-4 py-3">Pagesa</th>
                  <th className="text-left px-4 py-3">Statusi</th>
                  <th className="text-right px-4 py-3">Data</th>
                  <th className="text-right px-4 py-3 pr-4">Veprime</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <Link
                        to={`/invoices/${inv.id}`}
                        className="font-mono font-medium text-indigo-600 hover:underline"
                      >
                        {inv.number}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{inv.clientName || '—'}</td>
                    <td className="px-4 py-3 text-right font-mono font-medium text-slate-900">
                      {inv.total.toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-slate-500 text-xs">
                      {METHOD_LABEL[inv.paymentMethod]}
                      {inv.status === 'paid' && inv.changeDue > 0 && (
                        <span> · kmbim {inv.changeDue.toFixed(2)}</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-1 rounded-full text-xs font-medium ${STATUS_BADGE[inv.status]}`}
                      >
                        {STATUS_LABEL[inv.status]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-400 text-xs text-right font-mono">
                      {String(inv.createdAt).slice(0, 16)}
                    </td>
                    <td className="px-4 py-3 pr-4 text-right space-x-1">
                      {inv.status === 'issued' && (
                        <button
                          onClick={() => markPaid(inv)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-medium transition"
                          title="Shlyej"
                        >
                          Shlyej
                        </button>
                      )}
                      {inv.status === 'draft' && (
                        <button
                          onClick={() => removeDraft(inv)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                          title="Fshij draftin"
                        >
                          <Icon name="trash" className="h-4 w-4" />
                        </button>
                      )}
                      <Link
                        to={`/invoices/${inv.id}`}
                        className="p-1.5 inline-block rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition"
                        title="Shiko"
                      >
                        <Icon name="eye" className="h-4 w-4" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
