import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import Icon from '../../components/Icon.jsx';

/** Moduli05 — Reparimet: listë + krijim i shpejtë. */

export const TICKET_STATUS = {
  received: 'Marrë',
  diagnosed: 'Diagnostikuar',
  in_progress: 'Në punim',
  repaired: 'Reparuar',
  delivered: 'Dorëzuar',
};
export const TICKET_BADGE = {
  received: 'bg-slate-100 text-slate-600',
  diagnosed: 'bg-sky-50 text-sky-700',
  in_progress: 'bg-amber-50 text-amber-700',
  repaired: 'bg-indigo-50 text-indigo-700',
  delivered: 'bg-emerald-50 text-emerald-700',
};

const inputCls =
  'w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';

function WarrantyReminders() {
  const [items, setItems] = useState(null);
  useEffect(() => {
    api('/api/service/warranty-reminders?days=30')
      .then((d) => setItems(d.items))
      .catch(() => setItems([]));
  }, []);
  if (!items || items.length === 0) return null;
  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 space-y-2">
      <div className="font-semibold text-amber-800 text-sm">
        Garanci që skadojnë brenda 30 ditësh ({items.length})
      </div>
      <ul className="divide-y divide-amber-100 text-sm">
        {items.map((t) => (
          <li key={t.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
            <Link to={`/service/${t.id}`} className="text-slate-800 hover:underline">
              {t.device} {t.model && `· ${t.model}`} <span className="text-slate-500">· {t.clientName || 'pa klient'}</span>
            </Link>
            <span className="text-xs text-amber-800">
              deri {t.warrantyUntil} · {t.daysLeft === 0 ? 'sot' : `mbeten ${t.daysLeft} ditë`}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function ServicePage() {
  const [items, setItems] = useState([]);
  const [clients, setClients] = useState([]);
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    clientId: '',
    productId: '',
    device: '',
    problem: '',
    technician: '',
    cost: '0',
  });
  const [msg, setMsg] = useState('');
  const [saving, setSaving] = useState(false);

  async function load() {
    try {
      const qs = new URLSearchParams();
      if (search) qs.set('search', search);
      if (status) qs.set('status', status);
      const d = await api(`/api/service/tickets?${qs}`);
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
    if (!form.device.trim()) {
      setMsg('Shkruaj pajisjen.');
      return;
    }
    setSaving(true);
    setMsg('');
    try {
      const res = await api('/api/service/tickets', {
        method: 'POST',
        body: JSON.stringify({
          clientId: form.clientId ? Number(form.clientId) : null,
          productId: form.productId ? Number(form.productId) : null,
          device: form.device,
          problem: form.problem,
          technician: form.technician,
          cost: Number(form.cost) || 0,
        }),
      });
      window.location.href = `/service/${res.ticket.id}`;
    } catch (e) {
      setMsg(e.message);
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <WarrantyReminders />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Shërbimi & Reparimet</h2>
          <p className="text-slate-500 mt-1">Moduli05 — raportet e reparimit</p>
        </div>
        <button
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium px-4 py-2.5 rounded-xl text-sm transition"
        >
          <Icon name={showForm ? 'x' : 'plus'} className="h-4 w-4" />
          {showForm ? 'Mbyll' : 'Reparim i ri'}
        </button>
      </div>

      {msg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {msg}
        </div>
      )}

      {showForm && (
        <div className="rounded-2xl border border-indigo-100 bg-indigo-50/40 p-4">
          <h3 className="font-semibold text-slate-900 mb-3">Reparim i ri</h3>
          <div className="grid sm:grid-cols-3 gap-3">
            <select
              className={inputCls}
              value={form.clientId}
              onChange={(e) => setForm({ ...form, clientId: e.target.value })}
            >
              <option value="">Klienti (opsional)</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <select
              className={inputCls}
              value={form.productId}
              onChange={(e) => setForm({ ...form, productId: e.target.value })}
            >
              <option value="">Produkti (opsional)</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            <input
              className={inputCls}
              placeholder="Pajisja *"
              value={form.device}
              onChange={(e) => setForm({ ...form, device: e.target.value })}
            />
            <input
              className={inputCls + ' sm:col-span-2'}
              placeholder="Problemi i përshkruar"
              value={form.problem}
              onChange={(e) => setForm({ ...form, problem: e.target.value })}
            />
            <input
              className={inputCls}
              placeholder="Tekniku"
              value={form.technician}
              onChange={(e) => setForm({ ...form, technician: e.target.value })}
            />
            <input
              className={inputCls}
              type="number"
              min="0"
              placeholder="Kosti"
              value={form.cost}
              onChange={(e) => setForm({ ...form, cost: e.target.value })}
            />
            <div className="flex items-end">
              <button
                onClick={create}
                disabled={saving}
                className="w-full px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-medium transition"
              >
                {saving ? 'Duke ruajtur…' : 'Krijo'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Kërkim + filtra */}
      <div className="flex flex-wrap items-center gap-3">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Kërko numër, klient, pajisje, teknik…"
          className="flex-1 min-w-[220px] max-w-md rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm bg-white"
        >
          <option value="">Të gjitha statuset</option>
          {Object.entries(TICKET_STATUS).map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>
      </div>

      {/* Lista */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        {items.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-400">Asnjë reparim.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="text-left px-4 py-3">Numri</th>
                  <th className="text-left px-4 py-3">Pajisja</th>
                  <th className="text-left px-4 py-3">Klienti</th>
                  <th className="text-left px-4 py-3">Tekniku</th>
                  <th className="text-right px-4 py-3">Kosti</th>
                  <th className="text-left px-4 py-3">Statusi</th>
                  <th className="text-right px-4 py-3 pr-4">Data</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <Link to={`/service/${t.id}`} className="font-mono font-medium text-indigo-600 hover:underline">
                        {t.number}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-slate-800 font-medium">
                      {t.device}
                      {t.model && <span className="text-slate-400 font-normal"> {t.model}</span>}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{t.clientName || '—'}</td>
                    <td className="px-4 py-3 text-slate-600">{t.technician || '—'}</td>
                    <td className="px-4 py-3 text-right font-mono">{t.cost.toFixed(2)}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${TICKET_BADGE[t.status]}`}>
                        {TICKET_STATUS[t.status]}
                      </span>
                    </td>
                    <td className="px-4 py-3 pr-4 text-right text-xs text-slate-400 font-mono">
                      {String(t.createdAt).slice(0, 10)}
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
