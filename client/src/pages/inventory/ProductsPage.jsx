import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import Icon from '../../components/Icon.jsx';
import { exportCsv, parseCsv, mapHeaders, csvTemplate, downloadText } from '../../utils/csv.js';

/** Fjalori i kolonave CSV → fushat e produktit (import). */
const PRODUCT_DICT = {
  name: ['emri', 'name', 'emri i produktit'],
  model: ['model'],
  imei: ['imei', 'seri', 'serial', 'serial number', 'numër serie'],
  category: ['kategoria', 'category'],
  stockQuantity: ['stok', 'sasia', 'stock', 'stock quantity', 'sasia në stok'],
  purchasePrice: ['blerje', 'çmimi i blerjes', 'purchase price', 'purchase'],
  sellingPrice: ['shitje', 'çmimi i shitjes', 'selling price', 'selling'],
  supplier: ['furnitor', 'supplier'],
  notes: ['shënim', 'shënimet', 'notes', 'përshkrim', 'description'],
};
const PRODUCT_COLS = [
  { key: 'name', label: 'Emri' },
  { key: 'categoryName', label: 'Kategoria' },
  { key: 'stockQuantity', label: 'Stok' },
  { key: 'purchasePrice', label: 'Blerje' },
  { key: 'sellingPrice', label: 'Shitje' },
  { key: 'status', label: 'Statusi' },
];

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
  const [reloadKey, setReloadKey] = useState(0);

  // Inventarizim (stocktake)
  const [stockOpen, setStockOpen] = useState(false);
  const [stockList, setStockList] = useState([]);
  const [stockCounts, setStockCounts] = useState({});
  const [stockBusy, setStockBusy] = useState(false);
  // Import CSV
  const [importOpen, setImportOpen] = useState(false);
  const [importBusy, setImportBusy] = useState(false);
  const [importResult, setImportResult] = useState(null);

  useEffect(() => {
    api('/api/categories')
      .then((d) => setCategories(d.items))
      .catch(() => {});
  }, []);

  const openStocktake = async () => {
    setStockOpen(true);
    setStockBusy(true);
    try {
      const d = await api('/api/products?per_page=200&sort=name');
      setStockList(d.items);
      setStockCounts(Object.fromEntries(d.items.map((p) => [p.id, String(p.stockQuantity)])));
    } catch (e) {
      setError(e.message);
      setStockOpen(false);
    } finally {
      setStockBusy(false);
    }
  };

  const saveStocktake = async () => {
    setStockBusy(true);
    try {
      const counts = Object.entries(stockCounts).map(([productId, counted]) => ({
        productId: Number(productId),
        counted: Number(counted),
      }));
      await api('/api/products/stocktake', {
        method: 'POST',
        body: JSON.stringify({ counts }),
      });
      setStockOpen(false);
      setReloadKey((k) => k + 1);
    } catch (e) {
      setError(e.message);
    } finally {
      setStockBusy(false);
    }
  };

  const onImportFile = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setImportBusy(true);
    setImportResult(null);
    try {
      const text = await f.text();
      const { headers, rows } = parseCsv(text);
      const map = mapHeaders(headers, PRODUCT_DICT);
      const mapped = rows.map((r) => {
        const out = {};
        for (const [csvH, field] of Object.entries(map)) out[field] = r[csvH];
        return out;
      });
      if (!mapped.length) {
        setImportResult({ imported: 0, skipped: 0, errors: ["CSV s'ka rreshta të dhënash"] });
        return;
      }
      const res = await api('/api/products/import', {
        method: 'POST',
        body: JSON.stringify({ rows: mapped }),
      });
      setImportResult(res);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setImportResult({ imported: 0, skipped: 0, errors: [err.message] });
    } finally {
      setImportBusy(false);
      e.target.value = '';
    }
  };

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
  }, [search, category, status, sort, reloadKey]);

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
        <div className="flex flex-wrap gap-2">
          <button
            onClick={openStocktake}
            className="inline-flex items-center gap-2 border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 font-medium rounded-lg px-4 py-2.5 text-sm transition justify-center"
            title="Numërim real i stokut"
          >
            📋 Inventarizim
          </button>
          <button
            onClick={() => {
              setImportResult(null);
              setImportOpen(true);
            }}
            className="inline-flex items-center gap-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-medium rounded-lg px-4 py-2.5 text-sm transition justify-center"
            title="Importo produkte nga CSV"
          >
            ⬆️ Import
          </button>
          <button
            onClick={() => exportCsv('produkte.csv', items, PRODUCT_COLS)}
            className="inline-flex items-center gap-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-medium rounded-lg px-4 py-2.5 text-sm transition justify-center"
            title="Eksporto listën e dukshme si CSV"
          >
            ⬇️ Eksport
          </button>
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

      {/* Inventarizim — numërim real i stokut */}
      {stockOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-start justify-center p-4 pt-[8vh] overflow-y-auto"
          onClick={() => !stockBusy && setStockOpen(false)}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-2xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <div className="font-semibold text-slate-900">📋 Inventarizim i stokut</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Shkruaj sasinë reale të numëruar për çdo produkt
                </div>
              </div>
              <button
                onClick={() => setStockOpen(false)}
                className="text-slate-400 hover:text-slate-700 text-xl leading-none"
              >
                ✕
              </button>
            </div>
            <div className="max-h-[55vh] overflow-y-auto divide-y divide-slate-100">
              {stockBusy && !stockList.length && (
                <div className="py-10 text-center text-sm text-slate-400">Duke ngarkuar…</div>
              )}
              {stockList.map((p) => (
                <div key={p.id} className="flex items-center gap-3 px-5 py-2.5">
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-slate-800 truncate">{p.name}</div>
                    <div className="text-xs text-slate-400">Sistemi: {p.stockQuantity}</div>
                  </div>
                  <input
                    type="number"
                    min="0"
                    value={stockCounts[p.id] ?? ''}
                    onChange={(e) =>
                      setStockCounts((c) => ({ ...c, [p.id]: e.target.value }))
                    }
                    className="w-24 px-2 py-1.5 border border-slate-300 rounded-lg text-sm text-right font-mono"
                  />
                </div>
              ))}
            </div>
            <div className="px-5 py-4 border-t border-slate-200 flex justify-end gap-2">
              <button
                onClick={() => setStockOpen(false)}
                disabled={stockBusy}
                className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50"
              >
                Anulo
              </button>
              <button
                onClick={saveStocktake}
                disabled={stockBusy}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-sm font-medium"
              >
                {stockBusy ? 'Duke ruajtur…' : 'Ruaj numërimin'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Import CSV i produkteve */}
      {importOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 grid place-items-center p-4"
          onClick={() => !importBusy && setImportOpen(false)}
        >
          <div
            className="bg-white rounded-2xl p-6 w-full max-w-lg shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div className="font-semibold text-slate-900">⬆️ Import produkte nga CSV</div>
              <p className="text-xs text-slate-500 mt-1">
                Kolonat e pranuara: Emri, Model, IMEI, Kategoria, Stok, Blerje, Shitje, Furnitor,
                Shënim. Rreshtat me emër ekzistues (sipas IMEI) anashkalohen.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 items-center">
              <label className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-medium rounded-lg px-4 py-2.5 text-sm cursor-pointer transition">
                {importBusy ? 'Duke importuar…' : 'Zgjidh skedarin CSV'}
                <input
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  disabled={importBusy}
                  onChange={onImportFile}
                />
              </label>
              <button
                onClick={() =>
                  downloadText(
                    'model-produkte.csv',
                    csvTemplate([
                      'Emri',
                      'Model',
                      'IMEI',
                      'Kategoria',
                      'Stok',
                      'Blerje',
                      'Shitje',
                      'Furnitor',
                      'Shënim',
                    ])
                  )
                }
                className="px-4 py-2.5 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50"
              >
                ⬇️ Shkarko modelin
              </button>
            </div>
            {importResult && (
              <div
                className={`text-sm rounded-lg px-4 py-3 border ${
                  importResult.errors?.length && !importResult.imported
                    ? 'bg-rose-50 border-rose-100 text-rose-700'
                    : 'bg-emerald-50 border-emerald-100 text-emerald-700'
                }`}
              >
                <div className="font-medium">
                  {importResult.imported} të importuar · {importResult.skipped} anashkaluar
                  {importResult.errors?.length ? ` · ${importResult.errors.length} gabime` : ''}
                </div>
                {importResult.errors?.slice(0, 5).map((e, i) => (
                  <div key={i} className="text-xs mt-1">
                    • {e}
                  </div>
                ))}
                {importResult.errors?.length > 5 && (
                  <div className="text-xs mt-1">… dhe {importResult.errors.length - 5} të tjera</div>
                )}
              </div>
            )}
            <div className="flex justify-end">
              <button
                onClick={() => setImportOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50"
              >
                Mbyll
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
