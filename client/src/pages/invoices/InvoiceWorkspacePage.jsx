import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../api.js';
import Icon from '../../components/Icon.jsx';

/**
 * Moduli04 — InvoiceWorkspace (POS):
 * kërkim i shpejtë Produkte → karrocë live → klienti → pagesa → Mbaj / Shlyej.
 */

const METHODS = [
  ['cash', '💵 Cash'],
  ['card', '💳 Kartë'],
  ['mobile', '📱 Mobil'],
  ['split', '🔀 E ndarë'],
];

export default function InvoiceWorkspacePage() {
  const navigate = useNavigate();

  // Kërkim produkte
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [hl, setHl] = useState(0); // rezultati i theksuar (tastiera)
  const searchRef = useRef(null);

  // Karroca
  const [cart, setCart] = useState([]);

  // Fatura
  const [clients, setClients] = useState([]);
  const [clientId, setClientId] = useState('');
  const [discount, setDiscount] = useState('0');
  const [taxRate, setTaxRate] = useState('0');
  const [method, setMethod] = useState('cash');
  const [paid, setPaid] = useState('');
  const [notes, setNotes] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Ngarko klientët + TVSH-në e parazgjedhur
  useEffect(() => {
    api('/api/clients?per_page=200')
      .then((d) => setClients(d.items || []))
      .catch(() => {});
    api('/api/settings')
      .then((d) => setTaxRate(String(d.settings['defaults.taxRate'] ?? '0')))
      .catch(() => {});
    searchRef.current?.focus();
  }, []);

  // Kërkim me vonesë250ms
  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setResults([]);
      return;
    }
    let alive = true;
    const t = setTimeout(() => {
      api(`/api/products?search=${encodeURIComponent(q)}`)
        .then((d) => alive && setResults((d.items || []).slice(0, 8)))
        .catch(() => alive && setResults([]));
    }, 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [query]);

  function addProduct(p) {
    setCart((c) => {
      const i = c.findIndex((x) => x.product_id === p.id);
      if (i >= 0) {
        const next = [...c];
        next[i] = { ...next[i], qty: next[i].qty + 1 };
        return next;
      }
      return [
        ...c,
        {
          product_id: p.id,
          name: p.name,
          price: Number(p.selling_price) || 0,
          qty: 1,
          stock: Number(p.stock_quantity) || 0,
        },
      ];
    });
    setQuery('');
    setResults([]);
    setHl(0);
    searchRef.current?.focus();
  }

  function onSearchKey(e) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHl((h) => Math.min(h + 1, results.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHl((h) => Math.max(h - 1, 0));
    } else if (e.key === 'Enter' && results[hl]) {
      e.preventDefault();
      addProduct(results[hl]);
    }
  }

  const setQty = (i, qty) =>
    setCart((c) => {
      const next = [...c];
      next[i] = { ...next[i], qty: Math.max(1, Number(qty) || 1) };
      return next;
    });
  const setPrice = (i, price) =>
    setCart((c) => {
      const next = [...c];
      next[i] = { ...next[i], price: Math.max(0, Number(price) || 0) };
      return next;
    });
  const removeAt = (i) => setCart((c) => c.filter((_, x) => x !== i));

  const subtotal = cart.reduce((s, it) => s + it.price * it.qty, 0);
  const disc = Math.min(Math.max(Number(discount) || 0, 0), subtotal);
  const rate = Math.min(Math.max(Number(taxRate) || 0, 0), 100);
  const tax = ((subtotal - disc) * rate) / 100;
  const total = subtotal - disc + tax;
  const paidNum = Number(paid) || 0;
  const change = Math.max(paidNum - total, 0);
  const round2 = (x) => Math.round(x * 100) / 100;

  function reset() {
    setCart([]);
    setQuery('');
    setDiscount('0');
    setPaid('');
    setNotes('');
    setClientId('');
    setError('');
    searchRef.current?.focus();
  }

  async function save(status) {
    if (cart.length === 0) {
      setError('Shto të paktën një produkt në faturë.');
      return;
    }
    if (status === 'paid' && paidNum < total) {
      setError(`Pagesë e pamjaftueshme — duhet të paktën ${round2(total).toFixed(2)}.`);
      return;
    }
    setSaving(true);
    setError('');
    try {
      const res = await api('/api/invoices', {
        method: 'POST',
        body: JSON.stringify({
          clientId: clientId ? Number(clientId) : null,
          items: cart.map(({ product_id, name, price, qty }) => ({
            product_id,
            name,
            price,
            qty,
          })),
          discount: disc,
          taxRate: rate,
          payment_method: method,
          amount_paid: status === 'paid' ? total : paidNum,
          notes,
          status,
        }),
      });
      navigate(`/invoices/${res.invoice.id}`, { replace: true });
    } catch (e) {
      setError(e.message);
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Faturë e re</h2>
          <p className="text-slate-500 mt-1">
            Kërko produktin → shto në karrocë → shlyej
          </p>
        </div>
        <button
          onClick={reset}
          className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium transition"
        >
          🧹 Faturë e re
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-4 items-start">
        {/* --- Kërkimi + karroca (2 kolona) --- */}
        <div className="lg:col-span-2 space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <label className="relative block">
              <Icon
                name="search"
                className="h-5 w-5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                ref={searchRef}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setHl(0);
                }}
                onKeyDown={onSearchKey}
                placeholder="Kërko emrin, modelin ose barkodin… (Enter = shto)"
                className="w-full rounded-xl border border-slate-200 pl-10 pr-3 py-3 text-[15px] focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </label>

            {results.length > 0 && (
              <ul className="mt-2 divide-y divide-slate-100">
                {results.map((p, i) => (
                  <li key={p.id}>
                    <button
                      onClick={() => addProduct(p)}
                      className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 text-left transition ${
                        i === hl ? 'bg-indigo-50' : 'hover:bg-slate-50'
                      }`}
                    >
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-slate-800 truncate">
                          {p.name}{' '}
                          {p.model && (
                            <span className="text-slate-400 font-normal">{p.model}</span>
                          )}
                        </span>
                        <span className="text-xs text-slate-400">
                          {p.barcode && `barkod ${p.barcode} · `}
                          stok: {p.stock_quantity}
                        </span>
                      </span>
                      <span className="font-mono text-sm font-semibold text-slate-900 shrink-0">
                        {Number(p.selling_price).toFixed(2)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {query.trim() && results.length === 0 && (
              <p className="text-xs text-slate-400 mt-2">Asnjë produkt për “{query}”.</p>
            )}
          </div>

          {/* Karroca */}
          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-semibold text-slate-900">Karroca ({cart.length})</h3>
              {cart.length > 0 && (
                <button
                  onClick={() => setCart([])}
                  className="text-xs text-slate-400 hover:text-rose-600"
                >
                  Pastro
                </button>
              )}
            </div>
            {cart.length === 0 ? (
              <p className="p-6 text-center text-sm text-slate-400">
                Kërko lart dhe shto produkte — ose skano barkodin.
              </p>
            ) : (
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-400">
                  <tr>
                    <th className="text-left px-4 py-2">Produkti</th>
                    <th className="text-right px-2 py-2">Çmimi</th>
                    <th className="text-center px-2 py-2">Sasia</th>
                    <th className="text-right px-2 py-2">Totali</th>
                    <th className="px-2 py-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {cart.map((it, i) => (
                    <tr key={it.product_id ?? i}>
                      <td className="px-4 py-2.5">
                        <span className="text-slate-800 font-medium">{it.name}</span>
                        <span className="block text-xs text-slate-400">stok: {it.stock}</span>
                      </td>
                      <td className="px-2 py-2 text-right">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={it.price}
                          onChange={(e) => setPrice(i, e.target.value)}
                          className="w-20 rounded-lg border border-slate-200 px-2 py-1 text-right text-sm font-mono"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => setQty(i, it.qty - 1)}
                            className="w-6 h-6 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-600 text-sm"
                          >
                            −
                          </button>
                          <input
                            type="number"
                            min="1"
                            value={it.qty}
                            onChange={(e) => setQty(i, e.target.value)}
                            className="w-12 rounded-lg border border-slate-200 px-1 py-1 text-center text-sm font-mono"
                          />
                          <button
                            onClick={() => setQty(i, it.qty + 1)}
                            className="w-6 h-6 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-600 text-sm"
                          >
                            +
                          </button>
                        </div>
                      </td>
                      <td className="px-2 py-2 text-right font-mono font-medium text-slate-900">
                        {(it.price * it.qty).toFixed(2)}
                      </td>
                      <td className="px-2 py-2 text-center">
                        <button
                          onClick={() => removeAt(i)}
                          className="p-1 rounded text-slate-400 hover:text-rose-600"
                          title="Hiq"
                        >
                          <Icon name="x" className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* --- Pagesa --- */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4 lg:sticky lg:top-20">
          <h3 className="font-semibold text-slate-900">Pagesa</h3>

          <label className="block">
            <span className="text-sm font-medium text-slate-700">Klienti (opsional)</span>
            <select
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="">— Klienti rrugës (pa emër) —</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.phone ? ` · ${c.phone}` : ''}
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-sm font-medium text-slate-700">Zbritje</span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono"
              />
            </label>
            <label className="block">
              <span className="text-sm font-medium text-slate-700">TVSH (%)</span>
              <input
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={taxRate}
                onChange={(e) => setTaxRate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono"
              />
            </label>
          </div>

          <div className="rounded-xl bg-slate-50 p-3 space-y-1.5 text-sm">
            <div className="flex justify-between text-slate-500">
              <span>Nëntotali</span>
              <span className="font-mono">{subtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-slate-500">
              <span>Zbritja</span>
              <span className="font-mono">−{disc.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-slate-500">
              <span>TVSH {rate}%</span>
              <span className="font-mono">+{tax.toFixed(2)}</span>
            </div>
            <div className="flex justify-between font-bold text-slate-900 text-base pt-1.5 border-t border-slate-200">
              <span>Totali</span>
              <span className="font-mono">{round2(total).toFixed(2)}</span>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex gap-1 bg-slate-100 rounded-xl p-1">
              {METHODS.map(([v, label]) => (
                <button
                  key={v}
                  onClick={() => setMethod(v)}
                  className={`flex-1 px-2 py-1.5 rounded-lg text-xs font-medium transition ${
                    method === v ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-sm font-medium text-slate-700">U pagua</span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={paid}
                  onChange={(e) => setPaid(e.target.value)}
                  placeholder="0.00"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono"
                />
              </label>
              <div>
                <span className="text-sm font-medium text-slate-700">Kmbimi</span>
                <div className="mt-1 w-full rounded-lg bg-slate-50 border border-slate-100 px-3 py-2.5 text-sm font-mono text-slate-700">
                  {change.toFixed(2)}
                </div>
              </div>
            </div>

            <label className="block">
              <span className="text-sm font-medium text-slate-700">Shënim</span>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="opsional…"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              />
            </label>
          </div>

          <div className="space-y-2 pt-1">
            <button
              onClick={() => save('paid')}
              disabled={saving || cart.length === 0}
              className="w-full px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold text-sm transition"
            >
              ✅ Shlyej &amp; Printo
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => save('issued')}
                disabled={saving || cart.length === 0}
                className="px-3 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-medium transition"
              >
                Ruaj faturën
              </button>
              <button
                onClick={() => save('draft')}
                disabled={saving || cart.length === 0}
                className="px-3 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-medium transition"
              >
                ⏸ Mbaj më vonë
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
