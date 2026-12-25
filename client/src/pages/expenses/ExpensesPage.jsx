import { useEffect, useState } from 'react';
import { api } from '../../api.js';
import Icon from '../../components/Icon.jsx';
import { exportCsv } from '../../utils/csv.js';

/** Moduli07 — Shpenzimet: përmbledhje + listë + shtim + filtra. */

export const EXPENSE_TYPES = {
  inventory_purchase: 'Blerje inventari',
  staff_payment: 'Pagesë stafi',
  job_expense: 'Shpenzim pune',
  service_repair: 'Reparim',
  return_handling: 'Trajtim kthimi',
  fuel_transport: 'Karburant / transport',
  food: 'Ushqim / mikpritje',
  tools: 'Mjete / pajisje',
  marketing: 'Marketing / reklama',
  rent_utilities: 'Qira / utilitete',
  software_hosting: 'Software / hosting',
  office: 'Zyrë',
  legal_accounting: 'Ligjore / kontabilitet',
  other: 'Tjetër',
};
const PAID_BY = { company: 'Kompania', staff: 'Stafi', client: 'Klienti' };
const METHODS = { cash: 'Cash', card: 'Kartë', bank: 'Bankë', mobile: 'Mobil', other: 'Tjetër' };

const inputCls =
  'w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';

export default function ExpensesPage() {
  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState(null);
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    type: 'other',
    amount: '',
    paidBy: 'company',
    paymentMethod: 'cash',
    expenseDate: new Date().toISOString().slice(0, 10),
    recurring: false,
    notes: '',
  });
  const [msg, setMsg] = useState('');
  const [saving, setSaving] = useState(false);

  async function load() {
    try {
      const qs = new URLSearchParams();
      if (search) qs.set('search', search);
      if (type) qs.set('type', type);
      if (from) qs.set('from', from);
      if (to) qs.set('to', to);
      const d = await api(`/api/expenses?${qs}`);
      setItems(d.items);
    } catch (e) {
      setMsg(e.message);
    }
    api('/api/expenses/summary').then(setSummary).catch(() => {});
  }

  useEffect(() => {
    const t = setTimeout(load, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, type, from, to]);

  async function create() {
    if (!(Number(form.amount) > 0)) {
      setMsg('Shuma duhet të jetë > 0.');
      return;
    }
    setSaving(true);
    setMsg('');
    try {
      await api('/api/expenses', { method: 'POST', body: JSON.stringify({ ...form, amount: Number(form.amount) }) });
      setShowForm(false);
      setForm({ ...form, amount: '', notes: '' });
      load();
    } catch (e) {
      setMsg(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function remove(x) {
    if (!window.confirm(`Ta fshijë shpenzimin ${x.amount.toFixed(2)}?`)) return;
    try {
      await api(`/api/expenses/${x.id}`, { method: 'DELETE' });
      load();
    } catch (e) {
      setMsg(e.message);
    }
  }

  const monthMax = Math.max(...(summary?.byType || [{ total: 0 }]).map((t) => t.total), 1);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Shpenzimet</h2>
          <p className="text-slate-500 mt-1">Moduli07 — të gjitha shpenzimet në një vend</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() =>
              exportCsv('shpenzimet.csv', items, [
                { key: 'expenseDate', label: 'Data' },
                { key: 'type', label: 'Lloji' },
                { key: 'amount', label: 'Shuma' },
                { key: 'paidBy', label: 'Paguar nga' },
                { key: 'paymentMethod', label: 'Pagesa' },
                { key: 'notes', label: 'Shënim' },
              ])
            }
            className="inline-flex items-center gap-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-medium px-4 py-2.5 rounded-xl text-sm transition"
            title="Eksporto si CSV"
          >
            ⬇️ Eksport
          </button>
          <button
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium px-4 py-2.5 rounded-xl text-sm transition"
          >
            <Icon name={showForm ? 'x' : 'plus'} className="h-4 w-4" />
            {showForm ? 'Mbyll' : 'Shpenzim i ri'}
          </button>
        </div>
      </div>

      {/* Përmbledhje */}
      {summary && (
        <div className="grid sm:grid-cols-2 gap-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-400 uppercase tracking-wide">Këtë muaj</div>
            <div className="text-2xl font-bold text-slate-900 font-mono mt-1">{Number(summary.monthTotal).toFixed(2)}</div>
            <div className="text-xs text-slate-400 mt-1">gjithsej {Number(summary.allTotal).toFixed(2)} të gjitha kohërat</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-400 uppercase tracking-wide mb-2">Sipas llojit (ky muaj)</div>
            {summary.byType.length === 0 ? (
              <p className="text-xs text-slate-400">Ende asnjë shpenzim.</p>
            ) : (
              <div className="space-y-1.5">
                {summary.byType.slice(0, 4).map((t) => (
                  <div key={t.type} className="flex items-center gap-2 text-xs">
                    <span className="w-28 shrink-0 truncate text-slate-600">{EXPENSE_TYPES[t.type] || t.type}</span>
                    <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${(t.total / monthMax) * 100}%` }} />
                    </div>
                    <span className="font-mono text-slate-800 w-16 text-right">{Number(t.total).toFixed(2)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {msg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{msg}</div>
      )}

      {showForm && (
        <div className="rounded-2xl border border-indigo-100 bg-indigo-50/40 p-4">
          <h3 className="font-semibold text-slate-900 mb-3">Shpenzim i ri</h3>
          <div className="grid sm:grid-cols-4 gap-3">
            <select className={inputCls} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
              {Object.entries(EXPENSE_TYPES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <input className={inputCls} type="number" min="0" step="0.01" placeholder="Shuma *" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            <input className={inputCls} type="date" value={form.expenseDate} onChange={(e) => setForm({ ...form, expenseDate: e.target.value })} />
            <select className={inputCls} value={form.paymentMethod} onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}>
              {Object.entries(METHODS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <select className={inputCls} value={form.paidBy} onChange={(e) => setForm({ ...form, paidBy: e.target.value })}>
              {Object.entries(PAID_BY).map(([v, l]) => <option key={v} value={v}>Paguar nga: {l}</option>)}
            </select>
            <label className="flex items-center gap-2 text-sm text-slate-700 px-1">
              <input type="checkbox" className="rounded accent-indigo-600" checked={form.recurring} onChange={(e) => setForm({ ...form, recurring: e.target.checked })} />
              Përsëritëse (muajore)
            </label>
            <div className="sm:col-span-2 flex items-end">
              <button onClick={create} disabled={saving} className="w-full px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-medium transition">
                {saving ? 'Duke ruajtur…' : 'Ruaj'}
              </button>
            </div>
            <input className={inputCls + ' sm:col-span-4'} placeholder="Shënim / lidhur me…" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>
        </div>
      )}

      {/* Filtra */}
      <div className="flex flex-wrap items-center gap-3">
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Kërko në shënim…" className="flex-1 min-w-[180px] max-w-xs rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
        <select value={type} onChange={(e) => setType(e.target.value)} className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm bg-white">
          <option value="">Të gjitha llojet</option>
          {Object.entries(EXPENSE_TYPES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm" />
        <span className="text-slate-400 text-sm">→</span>
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm" />
      </div>

      {/* Lista */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        {items.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-400">Asnjë shpenzim.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="text-left px-4 py-3">Data</th>
                  <th className="text-left px-4 py-3">Lloji</th>
                  <th className="text-right px-4 py-3">Shuma</th>
                  <th className="text-left px-4 py-3">Metoda</th>
                  <th className="text-left px-4 py-3">Shënimi</th>
                  <th className="text-right px-4 py-3 pr-4"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((x) => (
                  <tr key={x.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">{x.expenseDate}</td>
                    <td className="px-4 py-3">
                      <span className="text-slate-800 font-medium">{EXPENSE_TYPES[x.type] || x.type}</span>
                      {x.recurring && <span className="ml-1.5 text-xs text-indigo-500">↻</span>}
                      {x.linkedModule && <span className="ml-1.5 text-xs text-slate-400">· {x.linkedModule}</span>}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900">{x.amount.toFixed(2)}</td>
                    <td className="px-4 py-3 text-slate-500 text-xs">{METHODS[x.paymentMethod]} · {PAID_BY[x.paidBy]}</td>
                    <td className="px-4 py-3 text-slate-500 text-xs max-w-[200px] truncate">{x.notes || '—'}</td>
                    <td className="px-4 py-3 pr-4 text-right">
                      <button onClick={() => remove(x)} className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600" title="Fshij">
                        <Icon name="trash" className="h-4 w-4" />
                      </button>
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
