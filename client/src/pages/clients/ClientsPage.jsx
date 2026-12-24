import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import Icon from '../../components/Icon.jsx';

const TYPE_BADGES = {
  Individual: 'bg-slate-100 text-slate-600',
  Business: 'bg-sky-50 text-sky-700',
  VIP: 'bg-amber-50 text-amber-700',
  Other: 'bg-violet-50 text-violet-700',
};

const TYPE_LABELS = {
  Individual: 'Individuale',
  Business: 'Biznes',
  VIP: 'VIP',
  Other: 'Tjetër',
};

export default function ClientsPage() {
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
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
        if (type) params.set('type', type);
        if (status) params.set('status', status);
        const res = await api(`/api/clients?${params.toString()}`);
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
  }, [search, type, status]);

  const hasFilters = search || type || status;

  return (
    <div className="space-y-5">
      {/* Krye */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Klientët</h2>
          <p className="text-slate-500 mt-1">
            {loading ? 'Duke ngarkuar…' : `${total} klient${total === 1 ? '' : 'ë'} në sistem`}
          </p>
        </div>
        <Link
          to="/clients/new"
          className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-lg px-4 py-2.5 text-sm transition justify-center"
        >
          <Icon name="plus" className="h-4 w-4" /> Klient i ri
        </Link>
      </div>

      {/* Kërkim + filtra */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Icon
            name="search"
            className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Kërko sipas emrit, biznesit, telefonit ose tag-u…"
            className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          />
        </div>
        <select
          value={type}
          onChange={(e) => setType(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="">Të gjitha llojet</option>
          {Object.entries(TYPE_LABELS).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="">Të gjitha statuset</option>
          <option value="active">Aktivë</option>
          <option value="inactive">Joaktivë</option>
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
                <th className="px-4 py-3 font-semibold">Emri</th>
                <th className="px-4 py-3 font-semibold">Lloji</th>
                <th className="px-4 py-3 font-semibold">Telefonat</th>
                <th className="px-4 py-3 font-semibold">Tag-e</th>
                <th className="px-4 py-3 font-semibold">Statusi</th>
                <th className="px-4 py-3 font-semibold">Krijuar</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <Link
                      to={`/clients/${c.id}`}
                      className="font-medium text-slate-900 hover:text-indigo-700"
                    >
                      {c.name}
                    </Link>
                    {c.businessName && (
                      <div className="text-xs text-slate-400">{c.businessName}</div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                        TYPE_BADGES[c.clientType] || TYPE_BADGES.Individual
                      }`}
                    >
                      {TYPE_LABELS[c.clientType] || c.clientType}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">
                    {c.phones[0]}
                    {c.phones.length > 1 && (
                      <span className="text-slate-400"> +{c.phones.length - 1}</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {c.tags.slice(0, 3).map((t) => (
                        <span
                          key={t}
                          className="text-[11px] bg-indigo-50 text-indigo-600 px-1.5 py-0.5 rounded"
                        >
                          {t}
                        </span>
                      ))}
                      {c.tags.length > 3 && (
                        <span className="text-[11px] text-slate-400">+{c.tags.length - 3}</span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                        c.status === 'active' ? 'text-emerald-700' : 'text-slate-400'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          c.status === 'active' ? 'bg-emerald-500' : 'bg-slate-300'
                        }`}
                      />
                      {c.status === 'active' ? 'Aktiv' : 'Joaktiv'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-400">
                    {String(c.createdAt).slice(0, 10)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      to={`/clients/${c.id}`}
                      className="text-indigo-600 hover:text-indigo-800 text-sm font-medium"
                    >
                      Shiko →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Kartëza — telefon */}
      {!error && items.length > 0 && (
        <div className="lg:hidden space-y-3">
          {items.map((c) => (
            <Link
              key={c.id}
              to={`/clients/${c.id}`}
              className="block rounded-xl border border-slate-200 bg-white p-4 hover:border-indigo-300 transition"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 truncate">{c.name}</div>
                  {c.businessName && (
                    <div className="text-xs text-slate-400 truncate">{c.businessName}</div>
                  )}
                </div>
                <span
                  className={`text-[11px] font-medium px-2 py-0.5 rounded-full shrink-0 ${
                    TYPE_BADGES[c.clientType] || TYPE_BADGES.Individual
                  }`}
                >
                  {TYPE_LABELS[c.clientType] || c.clientType}
                </span>
              </div>
              <div className="mt-2 font-mono text-xs text-slate-600">{c.phones.join(' · ')}</div>
              <div className="mt-2 flex items-center justify-between">
                <div className="flex flex-wrap gap-1">
                  {c.tags.slice(0, 3).map((t) => (
                    <span
                      key={t}
                      className="text-[11px] bg-indigo-50 text-indigo-600 px-1.5 py-0.5 rounded"
                    >
                      {t}
                    </span>
                  ))}
                </div>
                <span
                  className={`text-[11px] font-medium ${
                    c.status === 'active' ? 'text-emerald-600' : 'text-slate-400'
                  }`}
                >
                  {c.status === 'active' ? '● Aktiv' : '○ Joaktiv'}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* Bosh */}
      {!loading && !error && items.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white py-14 text-center">
          <span className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 grid place-items-center mx-auto">
            <Icon name="users" className="h-6 w-6" />
          </span>
          <p className="mt-3 font-medium text-slate-700">
            {hasFilters ? 'Asnjë klient nuk përputhet' : 'Ende nuk ka klientë'}
          </p>
          <p className="text-sm text-slate-500 mt-1">
            {hasFilters
              ? 'Provo të ndryshosh kërkimin ose filtrat.'
              : 'Shto klientin e parë për të filluar.'}
          </p>
          {!hasFilters && (
            <Link
              to="/clients/new"
              className="mt-4 inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-lg px-4 py-2.5 text-sm transition"
            >
              <Icon name="plus" className="h-4 w-4" /> Klient i ri
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
