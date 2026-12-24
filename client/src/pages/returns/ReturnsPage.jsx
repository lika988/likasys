import { useEffect, useState } from 'react';
import { api } from '../../api.js';
import Icon from '../../components/Icon.jsx';

/** Moduli05 — Kthimet e produkteve: listë + krijim + procesim (restock automatik). */

const REASONS = { defective: 'Defekt', wrong: 'Gabim artikulli', warranty: 'Garanci', other: 'Tjetër' };
const CONDITIONS = { new: 'I ri', used: 'I përdorur', damaged: 'I dëmtuar' };
const LOCATIONS = { main: 'Kryesor', repair: 'Reparim', scrap: 'Skrap', other: 'Tjetër' };
const STATUS_LABEL = { pending: 'Në pritje', approved: 'Aprovuar', rejected: 'Refuzuar', completed: 'Përfunduar' };
const STATUS_BADGE = {
  pending: 'bg-amber-50 text-amber-700',
  approved: 'bg-sky-50 text-sky-700',
  rejected: 'bg-rose-50 text-rose-700',
  completed: 'bg-emerald-50 text-emerald-700',
};

const inputCls =
  'w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';

export default function ReturnsPage() {
  const [items, setItems] = useState([]);
  const [clients, setClients] = useState([]);
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    clientId: '',
    productId: '',
    invoiceNumber: '',
    reason: 'defective',
    condition: 'used',
    restock: true,
    restockLocation: 'main',
    note: '',
  });
  const [msg, setMsg] = useState('');
  const [saving, setSaving] = useState(false);

  async function load() {
    try {
      const qs = new URLSearchParams();
      if (search) qs.set('search', search);
      if (status) qs.set('status', status);
      const d = await api(`/api/returns?${qs}`);
      setItems(d.items);
    } catch (e) {
      setMsg(e.message);
    }
  }

  useEffect(() => {
    const t = setTimeout(load, search ? 300 : 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, status]);

  useEffect(() => {
    api('/api/clients?per_page=200').then((d) => setClients(d.items || [])).catch(() => {});
    api('/api/products?per_page=200').then((d) => setProducts(d.items || [])).catch(() => {});
  }, []);

  async function create() {
    if (!form.productId) {
      setMsg('Zgjidh produktin.');
      return;
    }
    setSaving(true);
    setMsg('');
    try {
      await api('/api/returns', {
        method: 'POST',
        body: JSON.stringify({
          clientId: form.clientId ? Number(form.clientId) : null,
          productId: Number(form.productId),
          invoiceNumber: form.invoiceNumber,
          reason: form.reason,
          condition: form.condition,
          restock: form.restock,
          restockLocation: form.restockLocation,
          note: form.note,
        }),
      });
      setShowForm(false);
      setForm({ ...form, productId: '', invoiceNumber: '', note: '' });
      load();
    } catch (e) {
      setMsg(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function setStatusFn(r, newStatus) {
    const confirmText =
      newStatus === 'completed'
        ? `Ta përfundojë kthimin ${r.number}?${r.restock ? ' Stoki rritet automatikisht.' : ''}`
        : newStatus === 'rejected'
        ? `Ta refuzojë kthimin ${r.number}?`
        : `Ta aprovojë kthimin ${r.number}?`;
    if (!window.confirm(confirmText)) return;
    try {
      await api(`/api/returns/${r.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus }),
      });
      load();
    } catch (e) {
      setMsg(e.message);
    }
  }

  async function remove(r) {
    if (!window.confirm(`Ta fshij kthimin ${r.number}?`)) return;
    try {
      await api(`/api/returns/${r.id}`, { method: 'DELETE' });
      load();
    } catch (e) {
      setMsg(e.message);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Kthimet</h2>
          <p className="text-slate-500 mt-1">Moduli05 — kthim produkteh me rikthim stoki</p>
        </div>
        <button
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium px-4 py-2.5 rounded-xl text-sm transition"
        >
          <Icon name={showForm ? 'x' : 'plus'} className="h-4 w-4" />
          {showForm ? 'Mbyll' : 'Kthim i ri'}
        </button>
      </div>

      {msg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{msg}</div>
      )}

      {showForm && (
        <div className="rounded-2xl border border-indigo-100 bg-indigo-50/40 p-4">
          <h3 className="font-semibold text-slate-900 mb-3">Kthim i ri</h3>
          <div className="grid sm:grid-cols-4 gap-3">
            <select className={inputCls} value={form.clientId} onChange={(e) => setForm({ ...form, clientId: e.target.value })}>
              <option value="">Klienti (opsional)</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select className={inputCls} value={form.productId} onChange={(e) => setForm({ ...form, productId: e.target.value })}>
              <option value="">Produkti *</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <input className={inputCls} placeholder="Nr. faturës (ops.)" value={form.invoiceNumber} onChange={(e) => setForm({ ...form, invoiceNumber: e.target.value })} />
            <select className={inputCls} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })}>
              {Object.entries(REASONS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <select className={inputCls} value={form.condition} onChange={(e) => setForm({ ...form, condition: e.target.value })}>
              {Object.entries(CONDITIONS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <select className={inputCls} value={form.restockLocation} onChange={(e) => setForm({ ...form, restockLocation: e.target.value })}>
              {Object.entries(LOCATIONS).map(([v, l]) => <option key={v} value={v}>Vendndodhja: {l}</option>)}
            </select>
            <label className="flex items-center gap-2 text-sm text-slate-700 px-1">
              <input type="checkbox" className="rounded accent-indigo-600" checked={form.restock} onChange={(e) => setForm({ ...form, restock: e.target.checked })} />
              Rikthe në stok
            </label>
            <div className="flex items-end">
              <button onClick={create} disabled={saving} className="w-full px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-medium transition">
                {saving ? 'Duke ruajtur…' : 'Krijo'}
              </button>
            </div>
            <input className={inputCls + ' sm:col-span-4'} placeholder="Shënim (opsional)" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Kërko numër, klient, produkt, faturë…"
          className="flex-1 min-w-[220px] max-w-md rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm bg-white">
          <option value="">Të gjitha</option>
          {Object.entries(STATUS_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        {items.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-400">Asnjë kthim.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="text-left px-4 py-3">Numri</th>
                  <th className="text-left px-4 py-3">Produkti</th>
                  <th className="text-left px-4 py-3">Klienti</th>
                  <th className="text-left px-4 py-3">Arsenya</th>
                  <th className="text-left px-4 py-3">Statusi</th>
                  <th className="text-right px-4 py-3 pr-4">Veprime</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-medium text-slate-800">{r.number}</td>
                    <td className="px-4 py-3 text-slate-800">{r.productName || '—'}</td>
                    <td className="px-4 py-3 text-slate-600">{r.clientName || '—'}</td>
                    <td className="px-4 py-3 text-slate-600 text-xs">
                      {REASONS[r.reason]} · {CONDITIONS[r.condition]}
                      {r.restock && ' · stok ✓'}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${STATUS_BADGE[r.status]}`}>
                        {STATUS_LABEL[r.status]}
                      </span>
                    </td>
                    <td className="px-4 py-3 pr-4 text-right space-x-1">
                      {r.status === 'pending' && (
                        <>
                          <button onClick={() => setStatusFn(r, 'approved')} className="px-2.5 py-1 rounded-lg bg-sky-50 text-sky-700 hover:bg-sky-100 text-xs font-medium">Aprovo</button>
                          <button onClick={() => setStatusFn(r, 'rejected')} className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs font-medium">Refuzo</button>
                        </>
                      )}
                      {r.status === 'approved' && (
                        <button onClick={() => setStatusFn(r, 'completed')} className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-medium">
                          Përfundo {r.restock && '+stok'}
                        </button>
                      )}
                      {['pending', 'rejected'].includes(r.status) && (
                        <button onClick={() => remove(r)} className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600" title="Fshij">
                          <Icon name="trash" className="h-4 w-4" />
                        </button>
                      )}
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
