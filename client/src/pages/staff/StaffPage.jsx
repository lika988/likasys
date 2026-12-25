import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import Icon from '../../components/Icon.jsx';
import { exportCsv } from '../../utils/csv.js';

/** Moduli06 — Stafi: widget + listë + shtim i shpejtë. */

export const ROLE_LABELS = {
  technician: 'Teknik',
  installer: 'Instalues',
  driver: 'Shofer',
  supervisor: 'Supervizor',
  other: 'Tjetër',
};

const inputCls =
  'w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';

export default function StaffPage() {
  const [items, setItems] = useState([]);
  const [stats, setStats] = useState(null);
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ fullName: '', phone: '', location: '', role: 'technician', note: '' });
  const [msg, setMsg] = useState('');
  const [saving, setSaving] = useState(false);

  async function load() {
    try {
      const qs = search ? `?search=${encodeURIComponent(search)}` : '';
      const d = await api(`/api/staff${qs}`);
      setItems(d.items);
    } catch (e) {
      setMsg(e.message);
    }
    api('/api/staff/stats').then(setStats).catch(() => {});
  }

  useEffect(() => {
    const t = setTimeout(load, search ? 300 : 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  async function create() {
    if (!form.fullName.trim() || !form.phone.trim()) {
      setMsg('Emri dhe telefoni janë të detyrueshëm.');
      return;
    }
    setSaving(true);
    setMsg('');
    try {
      await api('/api/staff', { method: 'POST', body: JSON.stringify(form) });
      setShowForm(false);
      setForm({ fullName: '', phone: '', location: '', role: 'technician', note: '' });
      load();
    } catch (e) {
      setMsg(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(s) {
    try {
      await api(`/api/staff/${s.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: s.status === 'active' ? 'inactive' : 'active' }),
      });
      load();
    } catch (e) {
      setMsg(e.message);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Stafi</h2>
          <p className="text-slate-500 mt-1">Moduli06 — ekipi dhe pagesat e tyre</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() =>
              exportCsv('stafi.csv', items, [
                { key: 'fullName', label: 'Emri' },
                { key: 'phone', label: 'Telefon' },
                { key: 'location', label: 'Vendndodhja' },
                { key: 'role', label: 'Roli' },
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
            {showForm ? 'Mbyll' : 'Staf i ri'}
          </button>
        </div>
      </div>

      {/* Widget */}
      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            ['Anëtarë', stats.total, 'users'],
            ['Aktivë', stats.active, 'check'],
            ['Pa paguar', Number(stats.pendingUnpaid).toFixed(2), 'alert'],
            ['Paguar këtë muaj', Number(stats.paidThisMonth).toFixed(2), 'wallet'],
          ].map(([label, value, icon]) => (
            <div key={label} className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex items-center gap-2 text-xs text-slate-400 uppercase tracking-wide">
                <Icon name={icon} className="h-4 w-4" /> {label}
              </div>
              <div className="text-xl font-bold text-slate-900 mt-1 font-mono">{value}</div>
            </div>
          ))}
        </div>
      )}

      {msg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{msg}</div>
      )}

      {showForm && (
        <div className="rounded-2xl border border-indigo-100 bg-indigo-50/40 p-4">
          <h3 className="font-semibold text-slate-900 mb-3">Staf i ri</h3>
          <div className="grid sm:grid-cols-4 gap-3">
            <input className={inputCls} placeholder="Emri i plotë *" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
            <input className={inputCls} placeholder="Telefoni *" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            <input className={inputCls} placeholder="Vendndodhja" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
            <select className={inputCls} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
              {Object.entries(ROLE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <input className={inputCls + ' sm:col-span-3'} placeholder="Shënim" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
            <div className="flex items-end">
              <button onClick={create} disabled={saving} className="w-full px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-medium transition">
                {saving ? 'Duke ruajtur…' : 'Shto'}
              </button>
            </div>
          </div>
        </div>
      )}

      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Kërko emër, telefon, rol…"
        className="w-full max-w-md rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
      />

      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        {items.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-400">Asnjë anëtar stafi.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="text-left px-4 py-3">Emri</th>
                  <th className="text-left px-4 py-3">Telefoni</th>
                  <th className="text-left px-4 py-3">Roli</th>
                  <th className="text-left px-4 py-3">Vendi</th>
                  <th className="text-left px-4 py-3">Statusi</th>
                  <th className="text-right px-4 py-3 pr-4">Veprime</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <Link to={`/staff/${s.id}`} className="font-medium text-indigo-600 hover:underline">{s.fullName}</Link>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-600">{s.phone}</td>
                    <td className="px-4 py-3 text-slate-600">{ROLE_LABELS[s.role]}</td>
                    <td className="px-4 py-3 text-slate-500">{s.location || '—'}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${s.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                        {s.status === 'active' ? 'Aktiv' : 'Inaktiv'}
                      </span>
                    </td>
                    <td className="px-4 py-3 pr-4 text-right space-x-1">
                      <button onClick={() => toggleStatus(s)} className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-medium">
                        {s.status === 'active' ? 'Çaktivizo' : 'Aktivizo'}
                      </button>
                      <Link to={`/staff/${s.id}`} className="p-1.5 inline-block rounded-lg text-slate-400 hover:text-indigo-600" title="Hap">
                        <Icon name="eye" className="h-4 w-4" />
                      </Link>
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
