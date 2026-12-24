import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import Icon from '../../components/Icon.jsx';
import { OFFER_STATUS, eur } from './constants.js';

/** Lista e ofertave — kërkim, filër statusi, veprime të shpejta. */
export default function OffersPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams();
        if (search.trim()) params.set('search', search.trim());
        if (status) params.set('status', status);
        const res = await api(`/api/offers?${params.toString()}`);
        if (alive) {
          setItems(res.items);
          setTotal(res.total);
          setError('');
        }
      } catch (e) {
        if (alive) setError(e.message);
      } finally {
        if (alive) setLoading(false);
      }
    }, 250);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [search, status]);

  const hasFilters = search || status;

  return (
    <div className="space-y-5">
      {/* Krye */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Ofertat</h2>
          <p className="text-slate-500 mt-1">
            {loading ? 'Duke ngarkuar…' : `${total} ofert${total === 1 ? 'ë' : 'a'} në sistem`}
          </p>
        </div>
        <Link
          to="/offers/new"
          className="inline-flex items-center gap-2 bg-sky-600 hover:bg-sky-700 text-white font-medium rounded-lg px-4 py-2.5 text-sm transition justify-center"
        >
          <Icon name="plus" className="h-4 w-4" /> Ofertë e re
        </Link>
      </div>

      {/* Kërkim + filtra */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Icon name="search" className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Kërko me nr. OFR ose emër klienti…"
            className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-sky-500"
          />
        </div>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
        >
          <option value="">Të gjitha statuset</option>
          {Object.entries(OFFER_STATUS).map(([id, s]) => (
            <option key={id} value={id}>
              {s.label}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="text-sm text-rose-600 bg-rose-50 border border-rose-100 rounded-lg px-4 py-3">
          {error}
        </div>
      )}

      {/* Tabela — desktop */}
      {!error && items.length > 0 && (
        <div className="hidden lg:block rounded-xl border border-slate-200 bg-white overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3 font-semibold">Nr.</th>
                <th className="px-4 py-3 font-semibold">Klienti</th>
                <th className="px-4 py-3 font-semibold">Data</th>
                <th className="px-4 py-3 font-semibold">Vlen deri</th>
                <th className="px-4 py-3 font-semibold">Artikuj</th>
                <th className="px-4 py-3 font-semibold">Gjithsej</th>
                <th className="px-4 py-3 font-semibold">Statusi</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((o) => {
                const st = OFFER_STATUS[o.status] || OFFER_STATUS.Draft;
                return (
                  <tr key={o.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <Link
                        to={`/offers/${o.id}`}
                        className="font-mono font-medium text-slate-900 hover:text-sky-700"
                      >
                        {o.offerNumber}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-800">{o.clientName}</div>
                      {o.clientBusiness && (
                        <div className="text-xs text-slate-400">{o.clientBusiness}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{o.offerDate}</td>
                    <td className="px-4 py-3 text-slate-500">{o.validUntil || '—'}</td>
                    <td className="px-4 py-3 text-slate-600">{o.items.length}</td>
                    <td className="px-4 py-3 font-mono font-medium text-slate-900">
                      {eur(o.total)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-medium px-2 py-0.5 rounded-full ${st.badge}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                        {st.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        to={`/offers/${o.id}`}
                        className="text-sky-600 hover:text-sky-800 text-sm font-medium"
                      >
                        Shiko →
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Kartëza — telefon */}
      {!error && items.length > 0 && (
        <div className="lg:hidden space-y-3">
          {items.map((o) => {
            const st = OFFER_STATUS[o.status] || OFFER_STATUS.Draft;
            return (
              <Link
                key={o.id}
                to={`/offers/${o.id}`}
                className="block rounded-xl border border-slate-200 bg-white p-4 hover:border-sky-300 transition"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-mono font-semibold text-slate-900">{o.offerNumber}</div>
                    <div className="text-sm text-slate-500 truncate">{o.clientName}</div>
                  </div>
                  <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${st.badge}`}>
                    {st.label}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between text-sm">
                  <span className="text-slate-400">{o.offerDate}</span>
                  <span className="font-mono font-semibold text-slate-900">{eur(o.total)}</span>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {/* Bosh */}
      {!loading && !error && items.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white py-14 text-center">
          <span className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 grid place-items-center mx-auto">
            <Icon name="tag" className="h-6 w-6" />
          </span>
          <p className="mt-3 font-medium text-slate-700">
            {hasFilters ? 'Asnjë ofertë nuk përputhet' : 'Ende nuk ka oferta'}
          </p>
          <p className="text-sm text-slate-500 mt-1">
            {hasFilters
              ? 'Provo të ndryshosh kërkimin ose filtrin.'
              : 'Krijo ofertën e parë për klientët.'}
          </p>
          {!hasFilters && (
            <Link
              to="/offers/new"
              className="mt-4 inline-flex items-center gap-2 bg-sky-600 hover:bg-sky-700 text-white font-medium rounded-lg px-4 py-2.5 text-sm transition"
            >
              <Icon name="plus" className="h-4 w-4" /> Ofertë e re
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
