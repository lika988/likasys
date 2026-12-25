import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import Icon from '../../components/Icon.jsx';
import { eur } from '../offers/constants.js';

const EMPTY = { name: '', phone: '', email: '', address: '', note: '', status: 'active' };

/** Furnitorët — listë + shtim/redaktim me modal. */
export default function SuppliersPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modal, setModal] = useState(null); // { mode: 'add'|'edit', id? }
  const [form, setForm] = useState(EMPTY);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  async function load() {
    try {
      const res = await api('/api/suppliers');
      setItems(res.items);
      setError('');
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  function openAdd() {
    setForm(EMPTY);
    setFormError('');
    setModal({ mode: 'add' });
  }

  function openEdit(s) {
    setForm({
      name: s.name,
      phone: s.phone,
      email: s.email,
      address: s.address,
      note: s.note,
      status: s.status,
    });
    setFormError('');
    setModal({ mode: 'edit', id: s.id });
  }

  async function save() {
    setSaving(true);
    setFormError('');
    try {
      if (modal.mode === 'add') {
        await api('/api/suppliers', { method: 'POST', body: JSON.stringify(form) });
      } else {
        await api(`/api/suppliers/${modal.id}`, { method: 'PUT', body: JSON.stringify(form) });
      }
      setModal(null);
      await load();
    } catch (e) {
      setFormError(e.message);
    } finally {
      setSaving(false);
    }
  }

  const inputCls =
    'w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500">
          Furnitorët tu, blerjet dhe historia e çmimeve që ke paguar.
        </p>
        <button
          onClick={openAdd}
          className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-lg px-4 py-2 text-sm transition"
        >
          <Icon name="plus" className="h-4 w-4" /> Furnitor i ri
        </button>
      </div>

      {error && <div className="rounded-lg bg-rose-50 border border-rose-200 text-rose-700 p-3 text-sm">{error}</div>}

      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-400">Duke ngarkuar…</div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            Ende s'ke furnitorë. Shto furnitorin e parë (p.sh. X biznesi).
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Furnitori</th>
                  <th className="px-4 py-3">Telefoni</th>
                  <th className="px-4 py-3 text-right">Blerje</th>
                  <th className="px-4 py-3 text-right">Total i shpenzuar</th>
                  <th className="px-4 py-3">Blerja e fundit</th>
                  <th className="px-4 py-3">Statusi</th>
                  <th className="px-4 py-3 text-right">Veprime</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <Link to={`/suppliers/${s.id}`} className="font-medium text-slate-900 hover:text-sky-700">
                        {s.name}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{s.phone || '—'}</td>
                    <td className="px-4 py-3 text-right font-mono">{s.purchaseCount}</td>
                    <td className="px-4 py-3 text-right font-mono">{eur(s.totalSpent)}</td>
                    <td className="px-4 py-3 text-slate-600">{s.lastPurchaseDate || '—'}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full ${
                          s.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {s.status === 'active' ? 'Aktiv' : 'Joaktiv'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button onClick={() => openEdit(s)} className="text-sky-600 hover:text-sky-800 text-xs font-medium">
                        Redakto
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4" onClick={() => !saving && setModal(null)}>
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold text-slate-900">
              {modal.mode === 'add' ? 'Furnitor i ri' : 'Redakto furnitorin'}
            </h3>

            <label className="block">
              <span className="text-xs font-medium text-slate-500">Emri *</span>
              <input className={`${inputCls} mt-1`} value={form.name} maxLength={120}
                onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="p.sh. X biznesi" />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-medium text-slate-500">Telefoni</span>
                <input className={`${inputCls} mt-1`} value={form.phone} maxLength={40}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-500">Email</span>
                <input className={`${inputCls} mt-1`} value={form.email} maxLength={120}
                  onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </label>
            </div>
            <label className="block">
              <span className="text-xs font-medium text-slate-500">Adresa</span>
              <input className={`${inputCls} mt-1`} value={form.address} maxLength={300}
                onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-500">Shënime (kushtet, zbritja, etj.)</span>
              <textarea className={`${inputCls} mt-1`} rows={2} value={form.note} maxLength={1000}
                onChange={(e) => setForm({ ...form, note: e.target.value })} />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-500">Statusi</span>
              <select className={`${inputCls} mt-1`} value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="active">Aktiv</option>
                <option value="inactive">Joaktiv</option>
              </select>
            </label>

            {formError && <div className="text-sm text-rose-600">{formError}</div>}

            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setModal(null)} disabled={saving}
                className="rounded-lg px-4 py-2 text-sm text-slate-600 hover:bg-slate-100">
                Anulo
              </button>
              <button onClick={save} disabled={saving || !form.name.trim()}
                className="rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white px-4 py-2 text-sm font-medium">
                {saving ? 'Duke ruajtur…' : 'Ruaj'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
