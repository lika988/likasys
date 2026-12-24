import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import Icon from '../../components/Icon.jsx';

/** ProductManager — listë me kërkim, filtra dhe renditje. */
export default function ProductsPage() {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState('name');
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/api/categories')
      .then((d) => setCategories(d.items))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let alive = true;
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams();
        if (search.trim()) params.set('search', search.trim());
        if (category) params.set('category', category);
        if (status) params.set('status', status);
        params.set('sort', sort);
        const res = await api(`/api/products?${params.toString()}`);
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
  }, [search, category, status, sort]);

  const hasFilters = search || category || status;

  return (
    <div className="space-y-5">
      {/* Krye */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-sm text-slate-400">
            <Link to="/inventory" className="hover:text-slate-600">
              Inventari
            </Link>
            <span>/</span>
            <span>Produktet</span>
          </div>
          <h2 className="text-2xl font-bold text-slate-900 mt-1">Produktet</h2>
          <p className="text-slate-500 mt-1">
            {loading ? 'Duke ngarkuar…' : `${total} produkt${total === 1 ? '' : 'e'} në sistem`}
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            to="/inventory/categories"
            className="inline-flex items-center gap-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-medium rounded-lg px-4 py-2.5 text-sm transition justify-center"
          >
            <Icon name="grid" className="h-4 w-4" /> Kategoritë
          </Link>
          <Link
            to="/inventory/products/new"
            className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-medium rounded-lg px-4 py-2.5 text-sm transition justify-center"
          >
            <Icon name="plus" className="h-4 w-4" /> Produkt i ri
          </Link>
        </div>
      </div>

      {/* Kërkim + filtra */}
      <div className="flex flex-col lg:flex-row gap-3">
        <div className="relative flex-1">
          <Icon name="search" className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Kërko: emër, model, SKU, barcode, seri, furnitor…"
            className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
        >
          <option value="">Të gjitha kategoritë</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
        >
          <option value="">Të gjitha statuset</option>
          <option value="active">Aktive</option>
          <option value="inactive">Joaktive</option>
        </select>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
        >
          <option value="name">Renditja: Emri</option>
          <option value="stock">Stoki (i ulët → i lartë)</option>
          <option value="price">Çmimi (i lartë → i ulët)</option>
          <option value="created">Së fundi shtuar</option>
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
                <th className="px-4 py-3 font-semibold">Kategoria</th>
                <th className="px-4 py-3 font-semibold">Stok</th>
                <th className="px-4 py-3 font-semibold">Blerje</th>
                <th className="px-4 py-3 font-semibold">Shitje</th>
                <th className="px-4 py-3 font-semibold">Statusi</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <Link
                      to={`/inventory/products/${p.id}`}
                      className="font-medium text-slate-900 hover:text-emerald-700"
                    >
                      {p.name}
                    </Link>
                    <div className="text-xs text-slate-400">
                      {[p.model, p.sku && `SKU: ${p.sku}`].filter(Boolean).join(' · ') || '—'}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">
                      {p.categoryName || '—'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`font-mono text-sm font-medium ${
                        p.stockQuantity === 0
                          ? 'text-rose-600'
                          : p.stockQuantity < 5
                            ? 'text-amber-600'
                            : 'text-slate-700'
                      }`}
                    >
                      {p.stockQuantity}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">
                    €{Number(p.purchasePrice).toFixed(2)}
                  </td>
                  <td className="px-4 py-3 font-mono text-sm text-slate-800">
                    €{Number(p.sellingPrice).toFixed(2)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                        p.status === 'active' ? 'text-emerald-700' : 'text-slate-400'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          p.status === 'active' ? 'bg-emerald-500' : 'bg-slate-300'
                        }`}
                      />
                      {p.status === 'active' ? 'Aktiv' : 'Joaktiv'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      to={`/inventory/products/${p.id}`}
                      className="text-emerald-600 hover:text-emerald-800 text-sm font-medium"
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
          {items.map((p) => (
            <Link
              key={p.id}
              to={`/inventory/products/${p.id}`}
              className="block rounded-xl border border-slate-200 bg-white p-4 hover:border-emerald-300 transition"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 truncate">{p.name}</div>
                  <div className="text-xs text-slate-400 truncate">
                    {p.categoryName || 'Pa kategori'}
                    {p.model ? ` · ${p.model}` : ''}
                  </div>
                </div>
                <span
                  className={`text-sm font-mono font-semibold shrink-0 ${
                    p.stockQuantity === 0 ? 'text-rose-600' : 'text-slate-700'
                  }`}
                >
                  ×{p.stockQuantity}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between">
                <span className="font-mono text-sm text-slate-800">
                  €{Number(p.sellingPrice).toFixed(2)}
                </span>
                <span
                  className={`text-[11px] font-medium ${
                    p.status === 'active' ? 'text-emerald-600' : 'text-slate-400'
                  }`}
                >
                  {p.status === 'active' ? '● Aktiv' : '○ Joaktiv'}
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
            <Icon name="box" className="h-6 w-6" />
          </span>
          <p className="mt-3 font-medium text-slate-700">
            {hasFilters ? 'Asnjë produkt nuk përputhet' : 'Ende nuk ka produkte'}
          </p>
          <p className="text-sm text-slate-500 mt-1">
            {hasFilters
              ? 'Provo të ndryshosh kërkimin ose filtrat.'
              : 'Shto produktin e parë për të filluar.'}
          </p>
          {!hasFilters && (
            <Link
              to="/inventory/products/new"
              className="mt-4 inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-medium rounded-lg px-4 py-2.5 text-sm transition"
            >
              <Icon name="plus" className="h-4 w-4" /> Produkt i ri
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
