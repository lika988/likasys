import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import Icon from '../../components/Icon.jsx';

const EMPTY = { name: '', description: '', status: 'active' };

/** CategoryManager — listë + modal shtimi/redaktimi, fshirje e mbrojtur. */
export default function CategoriesPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modal, setModal] = useState(null); // { mode: 'add'|'edit', id? }
  const [form, setForm] = useState(EMPTY);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

  async function load() {
    try {
      const res = await api('/api/categories');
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

  function openEdit(cat) {
    setForm({ name: cat.name, description: cat.description, status: cat.status });
    setFormError('');
    setModal({ mode: 'edit', id: cat.id });
  }

  async function save() {
    setSaving(true);
    setFormError('');
    try {
      if (modal.mode === 'add') {
        await api('/api/categories', { method: 'POST', body: JSON.stringify(form) });
      } else {
        await api(`/api/categories/${modal.id}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
      }
      setModal(null);
      await load();
    } catch (e) {
      setFormError(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    setDeleting(true);
    setDeleteError('');
    try {
      await api(`/api/categories/${deleteTarget.id}`, { method: 'DELETE' });
      setDeleteTarget(null);
      await load();
    } catch (e) {
      // p.sh. 409: kategoria është në përdorim
      setDeleteError(e.message);
    } finally {
      setDeleting(false);
    }
  }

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
            <span>Kategoritë</span>
          </div>
          <h2 className="text-2xl font-bold text-slate-900 mt-1">Kategoritë</h2>
          <p className="text-slate-500 mt-1">
            {loading
              ? 'Duke ngarkuar…'
              : `${items.length} kategori · të disponueshme menjëherë te produktet`}
          </p>
        </div>
        <button
          onClick={openAdd}
          className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-medium rounded-lg px-4 py-2.5 text-sm transition justify-center"
        >
          <Icon name="plus" className="h-4 w-4" /> Kategori e re
        </button>
      </div>

      {error && (
        <div className="text-sm text-rose-600 bg-rose-50 border border-rose-100 rounded-lg px-4 py-3">
          {error}
        </div>
      )}

      {/* Tabela */}
      {!loading && items.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3 font-semibold">Emri</th>
                <th className="px-4 py-3 font-semibold">Përshkrimi</th>
                <th className="px-4 py-3 font-semibold">Produktet</th>
                <th className="px-4 py-3 font-semibold">Statusi</th>
                <th className="px-4 py-3 text-right font-semibold">Veprimet</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-medium text-slate-900">{c.name}</td>
                  <td className="px-4 py-3 text-slate-500 max-w-[280px] truncate">
                    {c.description || '—'}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                        c.productCount > 0
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-400'
                      }`}
                    >
                      {c.productCount} produkt
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                        c.status === 'active' ? 'text-emerald-700' : 'text-slate-400'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          c.status === 'active' ? 'bg-emerald-500' : 'bg-slate-300'
                        }`}
                      />
                      {c.status === 'active' ? 'Aktive' : 'Joaktive'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => openEdit(c)}
                        className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-800 text-sm font-medium"
                      >
                        <Icon name="edit" className="h-3.5 w-3.5" /> Ndrysho
                      </button>
                      <button
                        onClick={() => {
                          setDeleteTarget(c);
                          setDeleteError('');
                        }}
                        className="inline-flex items-center gap-1 text-rose-600 hover:text-rose-800 text-sm font-medium"
                      >
                        <Icon name="trash" className="h-3.5 w-3.5" /> Fshi
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Bosh */}
      {!loading && !error && items.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white py-14 text-center">
          <span className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 grid place-items-center mx-auto">
            <Icon name="grid" className="h-6 w-6" />
          </span>
          <p className="mt-3 font-medium text-slate-700">Ende nuk ka kategori</p>
          <p className="text-sm text-slate-500 mt-1">
            Krijo kategorinë e parë — shfaqet menjëherë te produktet.
          </p>
          <button
            onClick={openAdd}
            className="mt-4 inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-medium rounded-lg px-4 py-2.5 text-sm transition"
          >
            <Icon name="plus" className="h-4 w-4" /> Kategori e re
          </button>
        </div>
      )}

      {/* Modal: shto / ndrysho */}
      {modal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-semibold text-slate-900">
                {modal.mode === 'add' ? 'Kategori e re' : 'Ndrysho kategorinë'}
              </h3>
              <button
                onClick={() => setModal(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
                title="Mbyll"
              >
                <Icon name="x" className="h-4 w-4" />
              </button>
            </div>

            <div className="px-5 py-4 space-y-4">
              <label className="block">
                <span className="text-sm font-medium text-slate-700">
                  Emri <span className="text-rose-500">*</span>
                </span>
                <input
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="p.sh. Telefonë"
                  maxLength={80}
                  autoFocus
                />
              </label>

              <label className="block">
                <span className="text-sm font-medium text-slate-700">Përshkrimi</span>
                <textarea
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm min-h-[70px] focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="Përshkrim opsional…"
                  maxLength={500}
                />
              </label>

              <div>
                <span className="text-sm font-medium text-slate-700">Statusi</span>
                <div className="mt-1 grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                  {[
                    { id: 'active', label: 'Aktive' },
                    { id: 'inactive', label: 'Joaktive' },
                  ].map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, status: s.id }))}
                      className={`py-2 rounded-md text-sm font-medium transition ${
                        form.status === s.id
                          ? 'bg-white text-emerald-700 shadow-sm'
                          : 'text-slate-500'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              {formError && (
                <div className="text-sm text-rose-600 bg-rose-50 border border-rose-100 rounded-lg px-3 py-2">
                  {formError}
                </div>
              )}
            </div>

            <div className="px-5 py-4 border-t border-slate-100 flex gap-3">
              <button
                onClick={save}
                disabled={saving}
                className="flex-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-medium rounded-lg py-2.5 text-sm transition"
              >
                {saving ? 'Duke ruajtur…' : 'Ruaj'}
              </button>
              <button
                onClick={() => setModal(null)}
                disabled={saving}
                className="border border-slate-300 hover:bg-slate-50 text-slate-700 font-medium rounded-lg px-4 py-2.5 text-sm transition"
              >
                Anulo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Konfirmim fshirjeje (me mbrojtje "në përdorim") */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6">
            <div className="w-11 h-11 rounded-full bg-rose-50 text-rose-600 grid place-items-center">
              <Icon name="trash" className="h-5 w-5" />
            </div>
            <h3 className="font-semibold text-slate-900 mt-4">Fshi kategorinë?</h3>
            <p className="text-sm text-slate-500 mt-2">
              <span className="font-medium text-slate-700">{deleteTarget.name}</span> do të hiqet
              përgjithmonë. Nëse ka produkte të lidhura, fshirja ndalohet.
            </p>
            {deleteError && (
              <div className="mt-3 text-sm text-rose-600 bg-rose-50 border border-rose-100 rounded-lg px-3 py-2">
                {deleteError}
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
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="flex-1 border border-slate-300 hover:bg-slate-50 text-slate-700 font-medium rounded-lg py-2.5 text-sm transition"
              >
                Anulo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
