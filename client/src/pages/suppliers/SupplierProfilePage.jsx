import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../api.js';
import Icon from '../../components/Icon.jsx';
import { eur } from '../offers/constants.js';

const todayIso = () => new Date().toISOString().slice(0, 10);

function emptyLine() {
  return { productId: '', quantity: 1, unitCost: '' };
}

/** Profili i furnitorit: të dhënat, blerja e re (rrit stokun), historia dhe çmimet sipas produktit. */
export default function SupplierProfilePage() {
  const { id } = useParams();
  const [supplier, setSupplier] = useState(null);
  const [purchases, setPurchases] = useState([]);
  const [products, setProducts] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  // Forma e blerjes
  const [lines, setLines] = useState([emptyLine()]);
  const [note, setNote] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(todayIso());
  const [saving, setSaving] = useState(false);
  const [formMsg, setFormMsg] = useState(null); // { type: 'ok'|'err', text }

  // Historia e çmimeve sipas produktit
  const [historyProduct, setHistoryProduct] = useState('');
  const [history, setHistory] = useState([]);

  async function load() {
    try {
      const d = await api(`/api/suppliers/${id}`);
      setSupplier(d.supplier);
      setPurchases(d.purchases);
      setError('');
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    api('/api/products?status=active&per_page=200')
      .then((d) => setProducts(d.items))
      .catch(() => {});
  }, [id]);

  useEffect(() => {
    if (!historyProduct) {
      setHistory([]);
      return;
    }
    api(`/api/suppliers/price-history?productId=${historyProduct}`)
      .then((d) => setHistory(d.items))
      .catch(() => setHistory([]));
  }, [historyProduct]);

  const total = useMemo(
    () =>
      lines.reduce((s, l) => s + (Number(l.quantity) || 0) * (Number(l.unitCost) || 0), 0),
    [lines]
  );

  function setLine(i, patch) {
    setLines((prev) => prev.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  }

  function onPickProduct(i, productId) {
    const p = products.find((x) => String(x.id) === String(productId));
    setLine(i, {
      productId,
      // parapërcaktim: çmimi i fundit i blerjes; ti e ndryshon sipas faturës së X
      unitCost: p && p.purchasePrice ? String(p.purchasePrice) : '',
    });
  }

  async function registerPurchase() {
    setFormMsg(null);
    const items = lines
      .filter((l) => l.productId)
      .map((l) => ({
        productId: Number(l.productId),
        quantity: Number(l.quantity),
        unitCost: Number(l.unitCost),
      }));
    if (items.length === 0) {
      setFormMsg({ type: 'err', text: 'Zgjidh të paktën një produkt.' });
      return;
    }
    setSaving(true);
    try {
      const res = await api(`/api/suppliers/${id}/purchases`, {
        method: 'POST',
        body: JSON.stringify({ items, note, purchaseDate }),
      });
      setFormMsg({
        type: 'ok',
        text: `U regjistrua: ${res.itemCount} artikuj, ${eur(res.total)}. Stoku u rrit.`,
      });
      setLines([emptyLine()]);
      setNote('');
      await load();
      if (historyProduct) {
        const d = await api(`/api/suppliers/price-history?productId=${historyProduct}`);
        setHistory(d.items);
      }
    } catch (e) {
      setFormMsg({ type: 'err', text: e.message });
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <div className="p-8 text-center text-sm text-slate-400">Duke ngarkuar…</div>;
  if (error || !supplier) {
    return (
      <div className="space-y-3">
        <div className="rounded-lg bg-rose-50 border border-rose-200 text-rose-700 p-3 text-sm">{error || 'Furnitori nuk u gjet'}</div>
        <Link to="/suppliers" className="text-sm text-sky-600">← Kthehu te furnitorët</Link>
      </div>
    );
  }

  const inputCls =
    'w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/suppliers" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
          <Icon name="arrowLeft" className="h-4 w-4" /> Furnitorët
        </Link>
      </div>

      {/* Të dhënat + përmbledhja */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="md:col-span-2 rounded-2xl border border-slate-200 bg-white p-5 space-y-2">
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-semibold text-slate-900">{supplier.name}</h2>
            <span
              className={`text-xs px-2 py-0.5 rounded-full ${
                supplier.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
              }`}
            >
              {supplier.status === 'active' ? 'Aktiv' : 'Joaktiv'}
            </span>
          </div>
          <div className="text-sm text-slate-600">{supplier.phone || '—'} {supplier.email && `· ${supplier.email}`}</div>
          {supplier.address && <div className="text-sm text-slate-600">{supplier.address}</div>}
          {supplier.note && <div className="text-sm text-slate-500 whitespace-pre-wrap">{supplier.note}</div>}
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2 text-sm">
          <div className="flex justify-between"><span className="text-slate-500">Blerje gjithsej</span><span className="font-mono">{supplier.purchaseCount}</span></div>
          <div className="flex justify-between"><span className="text-slate-500">Shpenzuar</span><span className="font-mono font-semibold">{eur(supplier.totalSpent)}</span></div>
          <div className="flex justify-between"><span className="text-slate-500">Blerja e fundit</span><span>{supplier.lastPurchaseDate || '—'}</span></div>
        </div>
      </div>

      {/* Blerja e re */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div>
          <h3 className="font-semibold text-slate-900">Regjistro blerje nga {supplier.name}</h3>
          <p className="text-xs text-slate-400">
            Shkruaj çmimin real që paguan (pas zbritjes). Stoku rritet automatikisht dhe çmimi i blerjes përditësohet.
          </p>
        </div>

        {supplier.status !== 'active' && (
          <div className="rounded-lg bg-amber-50 border border-amber-200 text-amber-700 p-3 text-sm">
            Furnitori është joaktiv. Aktivizoje që të regjistrosh blerje.
          </div>
        )}

        <div className="space-y-2">
          {lines.map((l, i) => (
            <div key={i} className="grid grid-cols-12 gap-2 items-end">
              <div className="col-span-12 md:col-span-6">
                <span className="text-xs font-medium text-slate-500">Produkti</span>
                <select className={`${inputCls} mt-1`} value={l.productId} onChange={(e) => onPickProduct(i, e.target.value)}>
                  <option value="">— Zgjidh produktin —</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} {p.model ? `(${p.model})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-4 md:col-span-2">
                <span className="text-xs font-medium text-slate-500">Sasia</span>
                <input type="number" min="1" step="1" className={`${inputCls} mt-1`} value={l.quantity}
                  onChange={(e) => setLine(i, { quantity: e.target.value })} />
              </div>
              <div className="col-span-5 md:col-span-3">
                <span className="text-xs font-medium text-slate-500">Çmimi i blerjes (€)</span>
                <input type="number" min="0" step="0.01" className={`${inputCls} mt-1`} value={l.unitCost}
                  onChange={(e) => setLine(i, { unitCost: e.target.value })} />
              </div>
              <div className="col-span-3 md:col-span-1 flex justify-end">
                {lines.length > 1 && (
                  <button onClick={() => setLines((p) => p.filter((_, idx) => idx !== i))}
                    className="p-2 text-slate-400 hover:text-rose-600" aria-label="Hiq rreshtin">
                    <Icon name="trash" className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button onClick={() => setLines((p) => [...p, emptyLine()])}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-sky-600 hover:text-sky-800">
            <Icon name="plus" className="h-4 w-4" /> Shto produkt
          </button>
          <div className="text-sm">Totali: <span className="font-mono font-semibold">{eur(total)}</span></div>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <label className="block md:col-span-2">
            <span className="text-xs font-medium text-slate-500">Shënim (p.sh. faturë nr., porosi)</span>
            <input className={`${inputCls} mt-1`} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-500">Data</span>
            <input type="date" className={`${inputCls} mt-1`} value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} />
          </label>
        </div>

        {formMsg && (
          <div className={`text-sm ${formMsg.type === 'ok' ? 'text-emerald-700' : 'text-rose-600'}`}>{formMsg.text}</div>
        )}

        <div className="flex justify-end">
          <button onClick={registerPurchase} disabled={saving || supplier.status !== 'active'}
            className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-medium rounded-lg px-5 py-2 text-sm transition">
            {saving ? 'Duke regjistruar…' : 'Regjistro blerjen'}
          </button>
        </div>
      </div>

      {/* Historia e çmimeve sipas produktit */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-semibold text-slate-900">Historia e çmimeve</h3>
          <select className="rounded-lg border border-slate-200 px-3 py-2 text-sm" value={historyProduct}
            onChange={(e) => setHistoryProduct(e.target.value)}>
            <option value="">— Zgjidh produktin —</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>
        {historyProduct && (
          history.length === 0 ? (
            <p className="text-sm text-slate-400">Nuk ka blerje të regjistruara për këtë produkt.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2">Data</th>
                  <th className="py-2">Furnitori</th>
                  <th className="py-2 text-right">Sasia</th>
                  <th className="py-2 text-right">Çmimi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((h) => (
                  <tr key={h.id}>
                    <td className="py-2 text-slate-600">{h.purchaseDate}</td>
                    <td className="py-2">{h.supplierName}</td>
                    <td className="py-2 text-right font-mono">{h.quantity}</td>
                    <td className="py-2 text-right font-mono font-semibold">{eur(h.unitCost)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        )}
      </div>

      {/* Blerjet e regjistruara */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
        <h3 className="font-semibold text-slate-900">Blerjet</h3>
        {purchases.length === 0 ? (
          <p className="text-sm text-slate-400">Ende nuk ka blerje.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="py-2">Data</th>
                <th className="py-2">Produkti</th>
                <th className="py-2 text-right">Sasia</th>
                <th className="py-2 text-right">Çmimi</th>
                <th className="py-2 text-right">Totali</th>
                <th className="py-2">Shënim</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {purchases.map((p) => (
                <tr key={p.id}>
                  <td className="py-2 text-slate-600">{p.purchaseDate}</td>
                  <td className="py-2">{p.productName}</td>
                  <td className="py-2 text-right font-mono">{p.quantity}</td>
                  <td className="py-2 text-right font-mono">{eur(p.unitCost)}</td>
                  <td className="py-2 text-right font-mono font-semibold">{eur(p.total)}</td>
                  <td className="py-2 text-slate-500">{p.note || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
