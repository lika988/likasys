import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import Icon from '../../components/Icon.jsx';

/**
 * Inventari — InventoryManager.
 * Dy butona kryesorë: Menaxho Produktet / Menaxho Kategoritë (të dyja në të njëjtin modul).
 */
export default function InventoryPage() {
  const [stats, setStats] = useState(null);
  const [recent, setRecent] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/api/products/stats')
      .then(setStats)
      .catch((e) => setError(e.message));
    api('/api/products?sort=created&per_page=5')
      .then((d) => setRecent(d.items))
      .catch(() => {});
  }, []);

  const cards = [
    {
      to: '/inventory/products',
      icon: 'box',
      color: 'bg-emerald-50 text-emerald-600',
      title: 'Menaxho Produktet',
      desc: 'Shto, ndrysho, fshi produkte me stok, çmime, SKU, barcode dhe garanci.',
      count: stats ? `${stats.total} produkt${stats.total === 1 ? '' : 'e'}` : '…',
    },
    {
      to: '/inventory/categories',
      icon: 'grid',
      color: 'bg-amber-50 text-amber-600',
      title: 'Menaxho Kategoritë',
      desc: 'Kategoritë shfaqen menjëherë te dropdown-i i produkteve — lidhje e plotë.',
      count: stats ? `${stats.categories} kategori` : '…',
    },
  ];

  const kpis = [
    { label: 'Produkte', value: stats?.total ?? '…', icon: 'box' },
    { label: 'Njësi në stok', value: stats?.total_stock ?? '…', icon: 'grid' },
    { label: 'Aktive', value: stats?.active_count ?? '…', icon: 'check' },
    {
      label: 'Vlera e stokut',
      value: stats ? `€${Number(stats.stock_value).toLocaleString('sq-AL', { maximumFractionDigits: 0 })}` : '…',
      icon: 'wallet',
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Inventari</h2>
        <p className="text-slate-500 mt-1">
          Produkte dhe kategori në një modul të vetëm —{' '}
          <span className="font-mono text-sm">InventoryManager</span>
        </p>
      </div>

      {error && (
        <div className="text-sm text-rose-600 bg-rose-50 border border-rose-100 rounded-lg px-4 py-3">
          {error}
        </div>
      )}

      {/* KPI */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((k) => (
          <div key={k.label} className="rounded-xl bg-white border border-slate-200 p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-500">{k.label}</span>
              <span className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 grid place-items-center">
                <Icon name={k.icon} className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-2 text-2xl lg:text-3xl font-bold text-slate-900">{k.value}</div>
          </div>
        ))}
      </div>

      {/* Dy butonat kryesorë */}
      <div className="grid gap-4 md:grid-cols-2">
        {cards.map((c) => (
          <Link
            key={c.to}
            to={c.to}
            className="group rounded-2xl border border-slate-200 bg-white p-6 hover:border-emerald-300 hover:shadow-sm transition"
          >
            <div className="flex items-start gap-4">
              <span className={`w-12 h-12 rounded-xl grid place-items-center shrink-0 ${c.color}`}>
                <Icon name={c.icon} className="h-6 w-6" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold text-slate-900 group-hover:text-emerald-700">
                    {c.title}
                  </h3>
                  <Icon
                    name="chevron"
                    className="h-4 w-4 text-slate-300 group-hover:text-emerald-600 group-hover:translate-x-0.5 transition"
                  />
                </div>
                <p className="text-sm text-slate-500 mt-1">{c.desc}</p>
                <div className="text-xs font-medium text-slate-400 mt-2">{c.count}</div>
              </div>
            </div>
          </Link>
        ))}
      </div>

      {/* Së fundi shtuar */}
      {recent.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-slate-900">Së fundi shtuar</h3>
            <Link
              to="/inventory/products"
              className="text-sm text-emerald-600 hover:text-emerald-700 font-medium"
            >
              Të gjitha produktet →
            </Link>
          </div>
          <ul className="divide-y divide-slate-100">
            {recent.map((p) => (
              <li key={p.id}>
                <Link
                  to={`/inventory/products/${p.id}`}
                  className="flex items-center justify-between gap-3 py-2.5 hover:bg-slate-50 px-2 -mx-2 rounded-lg transition"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-800 truncate">{p.name}</div>
                    <div className="text-xs text-slate-400">
                      {p.categoryName || 'Pa kategori'}
                      {p.model ? ` · ${p.model}` : ''}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-mono text-slate-700">
                      €{Number(p.sellingPrice).toFixed(2)}
                    </div>
                    <div
                      className={`text-xs ${p.stockQuantity === 0 ? 'text-rose-600 font-medium' : 'text-slate-400'}`}
                    >
                      stok: {p.stockQuantity}
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
