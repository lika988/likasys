import { useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';

/**
 * ProductAddForm — Moduli 02 (sipas spec-it):
 * Emri*, Modeli, Nr. serik, Përshkrimi, Kategoria* (dropdown i lidhur),
 * Sasia*, Çmimi i blerjes*, Çmimi i shitjes*, Furnitori, SKU, Barcode,
 * Garancia, Data (auto), Tag-et, Statusi. Veprimet: Ruaj, Parapamje, Anulo.
 */

const EMPTY_FORM = {
  name: '',
  model: '',
  serialNumber: '',
  description: '',
  categoryId: '',
  stockQuantity: '0',
  purchasePrice: '',
  sellingPrice: '',
  supplier: '',
  sku: '',
  barcode: '',
  warrantyPeriod: '',
  tags: [],
  status: 'active',
};

const inputCls =
  'w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500';

function FieldLabel({ children, required }) {
  return (
    <span className="text-sm font-medium text-slate-700">
      {children}
      {required && <span className="text-rose-500 ml-0.5">*</span>}
    </span>
  );
}

export default function ProductAddForm({ initial = null, categories = [], onSave, onCancel, busy = false }) {
  const [form, setForm] = useState(() =>
    initial
      ? {
          ...EMPTY_FORM,
          ...initial,
          categoryId: String(initial.categoryId || ''),
          stockQuantity: String(initial.stockQuantity ?? 0),
          purchasePrice: String(initial.purchasePrice ?? ''),
          sellingPrice: String(initial.sellingPrice ?? ''),
          tags: [...(initial.tags || [])],
        }
      : { ...EMPTY_FORM }
  );
  const [error, setError] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const [tagDraft, setTagDraft] = useState('');

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const addTag = () => {
    const t = tagDraft.trim();
    if (!t) return;
    setForm((f) => (f.tags.includes(t) || f.tags.length >= 20 ? f : { ...f, tags: [...f.tags, t] }));
    setTagDraft('');
  };
  const removeTag = (t) => setForm((f) => ({ ...f, tags: f.tags.filter((x) => x !== t) }));

  function validate() {
    if (!form.name.trim()) return 'Emri i produktit është i detyrueshëm';
    if (!form.categoryId) return 'Zgjidh një kategori';
    if (form.stockQuantity === '' || !Number.isFinite(Number(form.stockQuantity)) || Number(form.stockQuantity) < 0)
      return 'Sasia duhet të jetë numër ≥ 0';
    if (form.purchasePrice === '' || !Number.isFinite(Number(form.purchasePrice)) || Number(form.purchasePrice) < 0)
      return 'Çmimi i blerjes duhet të jetë numër ≥ 0';
    if (form.sellingPrice === '' || !Number.isFinite(Number(form.sellingPrice)) || Number(form.sellingPrice) < 0)
      return 'Çmimi i shitjes duhet të jetë numër ≥ 0';
    return '';
  }

  async function doSave() {
    const err = validate();
    if (err) {
      setError(err);
      setShowPreview(false);
      return;
    }
    setError('');
    try {
      await onSave({
        ...form,
        categoryId: Number(form.categoryId),
        stockQuantity: Number(form.stockQuantity),
        purchasePrice: Number(form.purchasePrice),
        sellingPrice: Number(form.sellingPrice),
      });
    } catch (e) {
      setError(e.message);
      setShowPreview(false);
    }
  }

  const selectedCat = categories.find((c) => String(c.id) === form.categoryId);
  const margin =
    Number(form.sellingPrice) > 0 && Number(form.purchasePrice) >= 0
      ? Number(form.sellingPrice) - Number(form.purchasePrice)
      : null;

  if (categories.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50 p-6 text-center">
        <Icon name="alert" className="h-6 w-6 text-amber-600 mx-auto" />
        <p className="mt-2 font-medium text-amber-800">Duhet një kategori fillimisht</p>
        <p className="text-sm text-amber-700 mt-1">
          Produkti kërkon kategori të detyrueshme — krijo një te Kategoritë.
        </p>
        <Link
          to="/inventory/categories"
          className="mt-3 inline-flex items-center gap-2 bg-amber-600 hover:bg-amber-700 text-white font-medium rounded-lg px-4 py-2 text-sm transition"
        >
          <Icon name="plus" className="h-4 w-4" /> Krijo kategorinë e parë
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-3xl">
      {error && (
        <div className="mb-4 text-sm text-rose-600 bg-rose-50 border border-rose-100 rounded-lg px-4 py-3">
          {error}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          doSave();
        }}
        className="space-y-5"
      >
        {/* Emri + Kategoria */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel required>Emri i produktit</FieldLabel>
            <input
              className={`${inputCls} mt-1`}
              value={form.name}
              onChange={set('name')}
              placeholder="p.sh. iPhone 15 128GB"
              maxLength={150}
              autoFocus
            />
          </div>
          <div>
            <FieldLabel required>Kategoria</FieldLabel>
            <select
              className={`${inputCls} mt-1`}
              value={form.categoryId}
              onChange={set('categoryId')}
            >
              <option value="">— Zgjidh kategorinë —</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Stok + Çmime */}
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <FieldLabel required>Sasia në stok</FieldLabel>
            <input
              type="number"
              min="0"
              step="1"
              className={`${inputCls} mt-1`}
              value={form.stockQuantity}
              onChange={set('stockQuantity')}
            />
          </div>
          <div>
            <FieldLabel required>Çmimi i blerjes (€)</FieldLabel>
            <input
              type="number"
              min="0"
              step="0.01"
              className={`${inputCls} mt-1`}
              value={form.purchasePrice}
              onChange={set('purchasePrice')}
              placeholder="0.00"
            />
          </div>
          <div>
            <FieldLabel required>Çmimi i shitjes (€)</FieldLabel>
            <input
              type="number"
              min="0"
              step="0.01"
              className={`${inputCls} mt-1`}
              value={form.sellingPrice}
              onChange={set('sellingPrice')}
              placeholder="0.00"
            />
          </div>
        </div>
        {margin !== null && (
          <div className="text-xs text-slate-400 -mt-2">
            Marzhi: <span className="font-medium text-emerald-600">€{margin.toFixed(2)}</span>
            {Number(form.purchasePrice) > 0 && (
              <span> · {(((Number(form.sellingPrice) - Number(form.purchasePrice)) / Number(form.purchasePrice)) * 100).toFixed(1)}%</span>
            )}
          </div>
        )}

        {/* Modeli + Seria + SKU + Barcode */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <FieldLabel>Modeli</FieldLabel>
            <input className={`${inputCls} mt-1`} value={form.model} onChange={set('model')} placeholder="A3090" maxLength={60} />
          </div>
          <div>
            <FieldLabel>Nr. serik</FieldLabel>
            <input className={`${inputCls} mt-1`} value={form.serialNumber} onChange={set('serialNumber')} placeholder="SN-…" maxLength={60} />
          </div>
          <div>
            <FieldLabel>SKU</FieldLabel>
            <input className={`${inputCls} mt-1`} value={form.sku} onChange={set('sku')} placeholder="SKU-…" maxLength={60} />
          </div>
          <div>
            <FieldLabel>Barcode</FieldLabel>
            <input className={`${inputCls} mt-1`} value={form.barcode} onChange={set('barcode')} placeholder="123456789" maxLength={60} inputMode="numeric" />
          </div>
        </div>

        {/* Furnitori + Garanci */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel>Furnitori</FieldLabel>
            <input className={`${inputCls} mt-1`} value={form.supplier} onChange={set('supplier')} placeholder="p.sh. Distributori sh.p.k." maxLength={120} />
          </div>
          <div>
            <FieldLabel>Periudha e garancisë</FieldLabel>
            <input className={`${inputCls} mt-1`} value={form.warrantyPeriod} onChange={set('warrantyPeriod')} placeholder="p.sh. 12 muaj" maxLength={50} />
          </div>
        </div>

        {/* Përshkrimi */}
        <div>
          <FieldLabel>Përshkrimi</FieldLabel>
          <textarea
            className={`${inputCls} mt-1 min-h-[80px] resize-y`}
            value={form.description}
            onChange={set('description')}
            placeholder="Përshkrim i produktit…"
            maxLength={1000}
          />
        </div>

        {/* Tag-et */}
        <div>
          <FieldLabel>Tag-et</FieldLabel>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {form.tags.map((t) => (
              <span
                key={t}
                className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 text-sm font-medium px-2.5 py-1 rounded-full"
              >
                {t}
                <button type="button" onClick={() => removeTag(t)} className="hover:text-emerald-900" title="Hiq">
                  <Icon name="x" className="h-3 w-3" />
                </button>
              </span>
            ))}
            <input
              className="flex-1 min-w-[160px] rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              value={tagDraft}
              onChange={(e) => setTagDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ',') {
                  e.preventDefault();
                  addTag();
                }
              }}
              onBlur={addTag}
              placeholder={form.tags.length >= 20 ? 'Maksimumi 20 tag-e' : 'Shkruaj tagun…'}
              disabled={form.tags.length >= 20}
              maxLength={30}
            />
          </div>
        </div>

        {/* Statusi */}
        <div>
          <FieldLabel>Statusi</FieldLabel>
          <div className="mt-1 grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg sm:w-64">
            {[
              { id: 'active', label: 'Aktiv' },
              { id: 'inactive', label: 'Joaktiv' },
            ].map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setForm((f) => ({ ...f, status: s.id }))}
                className={`py-2 rounded-md text-sm font-medium transition ${
                  form.status === s.id
                    ? s.id === 'active'
                      ? 'bg-white text-emerald-700 shadow-sm'
                      : 'bg-white text-slate-600 shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <div className="text-xs text-slate-400">
          {initial?.createdAt
            ? `Shtuar më: ${initial.createdAt} · Ndryshuar: ${initial.updatedAt}`
            : 'Data e shtimit: automatike kur të ruash'}
        </div>

        {/* Veprimet */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
          <button
            type="submit"
            disabled={busy}
            className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-medium rounded-lg px-5 py-2.5 text-sm transition"
          >
            {busy ? 'Duke ruajtur…' : initial ? 'Ruaj ndryshimet' : 'Shto produktin'}
          </button>
          <button
            type="button"
            onClick={() => setShowPreview(true)}
            className="inline-flex items-center gap-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-medium rounded-lg px-4 py-2.5 text-sm transition"
          >
            <Icon name="eye" className="h-4 w-4" /> Parapamje
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="text-slate-500 hover:text-slate-700 font-medium text-sm px-3 py-2.5"
          >
            Anulo
          </button>
        </div>
      </form>

      {/* Parapamje */}
      {showPreview && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-slate-100 px-5 py-4 flex items-center justify-between">
              <h3 className="font-semibold text-slate-900">Parapamje e produktit</h3>
              <button
                onClick={() => setShowPreview(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
                title="Mbyll"
              >
                <Icon name="x" className="h-4 w-4" />
              </button>
            </div>

            <dl className="px-5 py-4 space-y-3 text-sm">
              <Row label="Emri" value={form.name || '—'} bold />
              <Row label="Kategoria" value={selectedCat?.name || '—'} />
              <Row label="Stok" value={form.stockQuantity} />
              <Row label="Çmimi i blerjes" value={`€${Number(form.purchasePrice || 0).toFixed(2)}`} />
              <Row label="Çmimi i shitjes" value={`€${Number(form.sellingPrice || 0).toFixed(2)}`} />
              <Row label="Modeli" value={form.model || '—'} />
              <Row label="Nr. serik" value={form.serialNumber || '—'} />
              <Row label="SKU" value={form.sku || '—'} />
              <Row label="Barcode" value={form.barcode || '—'} />
              <Row label="Furnitori" value={form.supplier || '—'} />
              <Row label="Garancia" value={form.warrantyPeriod || '—'} />
              <Row label="Përshkrimi" value={form.description || '—'} />
              <Row label="Tag-e" value={form.tags.length ? form.tags.join(', ') : '—'} />
              <Row label="Statusi" value={form.status === 'active' ? 'Aktiv' : 'Joaktiv'} />
            </dl>

            <div className="sticky bottom-0 bg-white border-t border-slate-100 px-5 py-4 flex gap-3">
              <button
                onClick={doSave}
                disabled={busy}
                className="flex-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-medium rounded-lg py-2.5 text-sm transition"
              >
                {busy ? 'Duke ruajtur…' : 'Ruaj produktin'}
              </button>
              <button
                onClick={() => setShowPreview(false)}
                className="border border-slate-300 hover:bg-slate-50 text-slate-700 font-medium rounded-lg px-4 py-2.5 text-sm transition"
              >
                Kthehu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Row({ label, value, bold }) {
  return (
    <div className="flex justify-between gap-4 border-b border-slate-50 pb-2">
      <dt className="text-slate-500 shrink-0">{label}</dt>
      <dd className={`text-slate-800 text-right ${bold ? 'font-semibold' : ''}`}>{value}</dd>
    </div>
  );
}
