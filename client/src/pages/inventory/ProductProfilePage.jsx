import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../api.js';
import Icon from '../../components/Icon.jsx';

function InfoRow({ label, value, mono = false }) {
  return (
    <div className="py-2.5 border-b border-slate-50 last:border-0 flex flex-col sm:flex-row sm:justify-between sm:gap-4">
      <dt className="text-sm text-slate-500 shrink-0">{label}</dt>
      <dd className={`text-sm text-slate-800 sm:text-right ${mono ? 'font-mono' : ''}`}>
        {value || <span className="text-slate-300">—</span>}
      </dd>
    </div>
  );
}

/** Profili i produktit — të dhënat, veprimet (Ndrysho/Print/Fshi) dhe printimi A4. */
export default function ProductProfilePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [product, setProduct] = useState(null);
  const [error, setError] = useState('');
  const [showDelete, setShowDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showPrint, setShowPrint] = useState(false);

  useEffect(() => {
    let alive = true;
    api(`/api/products/${id}`)
      .then((res) => alive && setProduct(res.product))
      .catch((e) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [id]);

  async function confirmDelete() {
    setDeleting(true);
    try {
      await api(`/api/products/${id}`, { method: 'DELETE' });
      navigate('/inventory/products', { replace: true });
    } catch (e) {
      setError(e.message);
      setDeleting(false);
      setShowDelete(false);
    }
  }

  if (error && !product) {
    return (
      <div className="text-center py-16 space-y-3">
        <div className="text-sm text-rose-600 bg-rose-50 border border-rose-100 rounded-lg px-4 py-3 inline-block">
          {error}
        </div>
        <div>
          <Link to="/inventory/products" className="text-emerald-600 font-medium">
            ← Kthehu te produktet
          </Link>
        </div>
      </div>
    );
  }

  if (!product) {
    return <div className="py-16 text-center text-slate-400 text-sm">Duke ngarkuar…</div>;
  }

  const stockTone =
    product.stockQuantity === 0
      ? 'text-rose-600 bg-rose-50'
      : product.stockQuantity < 5
        ? 'text-amber-600 bg-amber-50'
        : 'text-emerald-700 bg-emerald-50';

  return (
    <div className="space-y-5 max-w-4xl">
      {/* Krye */}
      <div className="flex items-center gap-3">
        <Link
          to="/inventory/products"
          className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
          title="Kthehu"
        >
          <Icon name="arrowLeft" className="h-4 w-4" />
        </Link>
        <span className="text-sm text-slate-400">Inventari / Produkti</span>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-start gap-4 justify-between">
          <div className="flex items-start gap-4 min-w-0">
            <div className="w-14 h-14 rounded-2xl bg-emerald-600 text-white grid place-items-center shrink-0">
              <Icon name="box" className="h-7 w-7" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold text-slate-900">{product.name}</h2>
                <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                  {product.categoryName || 'Pa kategori'}
                </span>
                <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${stockTone}`}>
                  Stok: {product.stockQuantity}
                </span>
                <span
                  className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                    product.status === 'active'
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {product.status === 'active' ? '● Aktiv' : '○ Joaktiv'}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1 font-mono">
                #{product.id} · Shtuar {String(product.createdAt).slice(0, 16)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            <Link
              to={`/inventory/products/${product.id}/edit`}
              className="inline-flex items-center gap-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-medium rounded-lg px-3.5 py-2 text-sm transition"
            >
              <Icon name="edit" className="h-4 w-4" /> Ndrysho
            </Link>
            <button
              onClick={() => setShowPrint(true)}
              className="inline-flex items-center gap-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-medium rounded-lg px-3.5 py-2 text-sm transition"
            >
              <Icon name="file" className="h-4 w-4" /> Print
            </button>
            <button
              onClick={() => setShowDelete(true)}
              className="inline-flex items-center gap-1.5 border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-medium rounded-lg px-3.5 py-2 text-sm transition"
            >
              <Icon name="trash" className="h-4 w-4" /> Fshi
            </button>
          </div>
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        {/* Të dhënat */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="font-semibold text-slate-900 mb-2">Të dhënat</h3>
          <dl>
            <InfoRow label="Modeli" value={product.model} mono />
            <InfoRow label="Nr. serik" value={product.serialNumber} mono />
            <InfoRow label="SKU" value={product.sku} mono />
            <InfoRow label="Barcode" value={product.barcode} mono />
            <InfoRow label="Furnitori" value={product.supplier} />
            <InfoRow label="Garancia" value={product.warrantyPeriod} />
            <InfoRow label="Përshkrimi" value={product.description} />
            <InfoRow label="Ndryshuar" value={String(product.updatedAt).slice(0, 16)} />
          </dl>
        </div>

        <div className="space-y-5">
          {/* Çmimet */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h3 className="font-semibold text-slate-900 mb-3">Çmimet & stoku</h3>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-lg bg-slate-50 p-3">
                <div className="text-xs text-slate-500">Blerje</div>
                <div className="font-mono font-bold text-slate-800 mt-0.5">
                  €{Number(product.purchasePrice).toFixed(2)}
                </div>
              </div>
              <div className="rounded-lg bg-emerald-50 p-3">
                <div className="text-xs text-emerald-600">Shitje</div>
                <div className="font-mono font-bold text-emerald-700 mt-0.5">
                  €{Number(product.sellingPrice).toFixed(2)}
                </div>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <div className="text-xs text-slate-500">Marzhi</div>
                <div className="font-mono font-bold text-slate-800 mt-0.5">
                  €
                  {(Number(product.sellingPrice) - Number(product.purchasePrice)).toFixed(2)}
                </div>
              </div>
            </div>
            <div className="mt-3 text-center">
              <span className={`text-sm font-medium px-3 py-1 rounded-full ${stockTone}`}>
                {product.stockQuantity} njësi në stok
              </span>
            </div>
          </div>

          {/* Tag-e */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h3 className="font-semibold text-slate-900 mb-3">Tag-e</h3>
            {product.tags.length ? (
              <div className="flex flex-wrap gap-2">
                {product.tags.map((t) => (
                  <span
                    key={t}
                    className="bg-emerald-50 text-emerald-700 text-sm font-medium px-2.5 py-1 rounded-full"
                  >
                    {t}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-400">Asnjë tag</p>
            )}
          </div>

          {/* Të dhënat e lidhura */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h3 className="font-semibold text-slate-900 mb-1">Të dhënat e lidhura</h3>
            <p className="text-xs text-slate-400 mb-3">
              Lëvizjet dhe shitjet plotësohen me modulet përkatëse.
            </p>
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'Lëvizje stoku', icon: 'grid' },
                { label: 'Shitje', icon: 'file' },
              ].map((x) => (
                <div
                  key={x.label}
                  className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3 py-3 text-center"
                >
                  <Icon name={x.icon} className="h-4 w-4 text-slate-400 mx-auto" />
                  <div className="text-lg font-bold text-slate-300 mt-1">0</div>
                  <div className="text-[11px] text-slate-400">{x.label}</div>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-slate-400 mt-3">
              Në ndërtim: Moduli 04 (Faturat) lidhet këtu automatikisht.
            </p>
          </div>
        </div>
      </div>

      {/* Konfirmim fshirjeje */}
      {showDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6">
            <div className="w-11 h-11 rounded-full bg-rose-50 text-rose-600 grid place-items-center">
              <Icon name="trash" className="h-5 w-5" />
            </div>
            <h3 className="font-semibold text-slate-900 mt-4">Fshi produktin?</h3>
            <p className="text-sm text-slate-500 mt-2">
              <span className="font-medium text-slate-700">{product.name}</span> do të hiqet
              përgjithmonë nga inventari.
            </p>
            {error && (
              <div className="mt-3 text-sm text-rose-600 bg-rose-50 border border-rose-100 rounded-lg px-3 py-2">
                {error}
              </div>
            )}
            <div className="flex gap-3 mt-5">
              <button
                onClick={confirmDelete}
                disabled={deleting}
                className="flex-1 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-medium rounded-lg py-2.5 text-sm transition"
              >
                {deleting ? 'Duke fshirë…' : 'Po, fshi'}
              </button>
              <button
                onClick={() => setShowDelete(false)}
                disabled={deleting}
                className="flex-1 border border-slate-300 hover:bg-slate-50 text-slate-700 font-medium rounded-lg py-2.5 text-sm transition"
              >
                Anulo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Print */}
      {showPrint && <PrintSheet product={product} onClose={() => setShowPrint(false)} />}
    </div>
  );
}

/** Fletë printimi A4 — të dhënat e produktit + të dhënat e lidhura. */
function PrintSheet({ product, onClose }) {
  const printedAt = new Date().toLocaleString('sq-AL');
  const margin = Number(product.sellingPrice) - Number(product.purchasePrice);

  return (
    <div className="print-sheet fixed inset-0 z-50 bg-slate-200 overflow-y-auto p-4 sm:p-8">
      <div className="no-print max-w-[210mm] mx-auto flex gap-2 mb-4">
        <button
          onClick={() => window.print()}
          className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium rounded-lg px-5 py-2.5 text-sm transition"
        >
          Printoj
        </button>
        <button
          onClick={onClose}
          className="bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-medium rounded-lg px-5 py-2.5 text-sm transition"
        >
          Mbyll
        </button>
      </div>

      <div className="max-w-[210mm] mx-auto bg-white p-8 sm:p-10 shadow-xl text-slate-900">
        {/* Krye */}
        <div className="flex items-start justify-between border-b-2 border-slate-900 pb-4">
          <div className="flex items-center gap-3">
            <img src="/logo.png" alt="" className="w-10 h-10 rounded-lg" />
            <div>
              <div className="font-bold text-lg leading-tight">LIKAsys</div>
              <div className="text-xs text-slate-500">Fletë e produktit</div>
            </div>
          </div>
          <div className="text-right text-xs text-slate-500">
            <div>#: {product.id}</div>
            <div>Printuar: {printedAt}</div>
          </div>
        </div>

        {/* Emri */}
        <div className="mt-6">
          <h1 className="text-2xl font-bold">{product.name}</h1>
          <div className="mt-1 text-sm text-slate-600">
            {product.categoryName || 'Pa kategori'}
            {product.model ? ` · Modeli: ${product.model}` : ''} ·{' '}
            {product.status === 'active' ? 'Aktiv' : 'Joaktiv'}
          </div>
        </div>

        {/* Të dhënat */}
        <div className="mt-6 grid grid-cols-2 gap-x-8 gap-y-1.5 text-sm">
          <PrintField label="Nr. serik" value={product.serialNumber} />
          <PrintField label="SKU" value={product.sku} />
          <PrintField label="Barcode" value={product.barcode} />
          <PrintField label="Furnitori" value={product.supplier} />
          <PrintField label="Garancia" value={product.warrantyPeriod} />
          <PrintField label="Shtuar më" value={String(product.createdAt).slice(0, 16)} />
        </div>

        {/* Çmimet + stoku */}
        <table className="mt-6 w-full text-sm border border-slate-300">
          <thead>
            <tr className="bg-slate-100">
              <th className="text-left px-3 py-2 border-b border-slate-300">Çmimi i blerjes</th>
              <th className="text-left px-3 py-2 border-b border-slate-300">Çmimi i shitjes</th>
              <th className="text-left px-3 py-2 border-b border-slate-300">Marzhi</th>
              <th className="text-left px-3 py-2 border-b border-slate-300">Stoku</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="px-3 py-2 border-b border-slate-200 font-mono">
                €{Number(product.purchasePrice).toFixed(2)}
              </td>
              <td className="px-3 py-2 border-b border-slate-200 font-mono">
                €{Number(product.sellingPrice).toFixed(2)}
              </td>
              <td className="px-3 py-2 border-b border-slate-200 font-mono">€{margin.toFixed(2)}</td>
              <td className="px-3 py-2 border-b border-slate-200 font-mono">
                {product.stockQuantity}
              </td>
            </tr>
          </tbody>
        </table>

        {product.description && (
          <div className="mt-4 text-sm">
            <div className="font-semibold text-slate-800">Përshkrimi:</div>
            <div className="text-slate-600 whitespace-pre-wrap">{product.description}</div>
          </div>
        )}

        {product.tags.length > 0 && (
          <div className="mt-4 text-sm">
            <div className="font-semibold text-slate-800 mb-1">Tag-e:</div>
            <div className="flex flex-wrap gap-1.5">
              {product.tags.map((t) => (
                <span key={t} className="border border-slate-400 px-2 py-0.5 rounded-full text-xs">
                  {t}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Të dhënat e lidhura */}
        <div className="mt-6">
          <div className="font-semibold text-slate-800 text-sm mb-2">
            Të dhënat e lidhura (sistem)
          </div>
          <table className="w-full text-sm border border-slate-300">
            <thead>
              <tr className="bg-slate-100">
                <th className="text-left px-3 py-1.5 border-b border-slate-300">Burimi</th>
                <th className="text-left px-3 py-1.5 border-b border-slate-300">Regjistrime</th>
                <th className="text-left px-3 py-1.5 border-b border-slate-300">Statusi</th>
              </tr>
            </thead>
            <tbody>
              {[
                ['Lëvizje stoku', 0, 'Në ndërtim'],
                ['Shitje / Fatura (04)', 0, 'Në ndërtim'],
                ['Ofertat (03)', 0, 'Në ndërtim'],
              ].map(([label, count, status]) => (
                <tr key={label}>
                  <td className="px-3 py-1.5 border-b border-slate-200">{label}</td>
                  <td className="px-3 py-1.5 border-b border-slate-200">{count}</td>
                  <td className="px-3 py-1.5 border-b border-slate-200 text-slate-500">{status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-6 text-center text-[11px] text-slate-400 border-t border-slate-200 pt-3">
          Gjeneruar nga LIKAsys · {printedAt}
        </div>
      </div>
    </div>
  );
}

function PrintField({ label, value }) {
  return (
    <div className="flex gap-2 border-b border-slate-100 py-1">
      <span className="text-slate-500 w-28 shrink-0">{label}:</span>
      <span className="text-slate-800">{value || '—'}</span>
    </div>
  );
}
