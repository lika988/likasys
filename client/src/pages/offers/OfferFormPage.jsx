import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../api.js';
import Icon from '../../components/Icon.jsx';
import { OFFER_STATUS, eur, computeTotals } from './constants.js';

const inputCls =
  'w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-sky-500';

const emptyItem = () => ({ kind: 'product', productId: '', description: '', quantity: 1, unitPrice: '' });
const emptyLabor = (name = 'Montim kamere', price = '') => ({
  kind: 'labor',
  productId: '',
  name,
  description: '',
  quantity: 1,
  unitPrice: price === '' ? '' : String(price),
});

/**
 * OfferBuilder — formulari i ofertës:
 * Klienti*, Data, Nr. (auto), Vlen deri, Shënimi, Statusi;
 * artikujt (Produkt* → model/çmim auto, Sasia*, Çmimi*, Totali);
 * Zbritje (% ose €) + Taksa → Gjithsej; Parapamje; Modelet (Use Template).
 */
export default function OfferFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const editing = Boolean(id);

  const [clients, setClients] = useState([]);
  const [products, setProducts] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [initial, setInitial] = useState(null);
  const [loading, setLoading] = useState(editing);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [showPreview, setShowPreview] = useState(false);

  const [form, setForm] = useState({
    clientId: '',
    offerDate: new Date().toISOString().slice(0, 10),
    validUntil: '',
    note: '',
    status: 'Draft',
    discountType: 'percent',
    discountValue: '',
    taxPercent: '',
    items: [emptyItem()],
  });
  const [templateName, setTemplateName] = useState('');

  /* Ngarkimet bazë */
  useEffect(() => {
    api('/api/clients?per_page=200')
      .then((d) => setClients(d.items))
      .catch((e) => setLoadError(e.message));
    api('/api/products?status=active&per_page=200')
      .then((d) => setProducts(d.items))
      .catch(() => {});
    api('/api/offer-templates')
      .then((d) => setTemplates(d.items))
      .catch(() => {});
  }, []);

  /* Ngarkimi i ofertës (redaktim) */
  useEffect(() => {
    if (!editing) return;
    let alive = true;
    api(`/api/offers/${id}`)
      .then((res) => {
        if (!alive) return;
        const o = res.offer;
        setInitial(o);
        setForm({
          clientId: String(o.clientId),
          offerDate: o.offerDate,
          validUntil: o.validUntil || '',
          note: o.note || '',
          status: o.status,
          discountType: o.discountType,
          discountValue: String(o.discountValue || ''),
          taxPercent: String(o.taxPercent || ''),
          items: o.items.length
            ? o.items.map((it) => ({
                kind: it.kind === 'labor' ? 'labor' : 'product',
                productId: it.productId ? String(it.productId) : '',
                name: it.name || '',
                description: it.description || '',
                quantity: it.quantity,
                unitPrice: String(it.unitPrice),
                model: it.model,
                purchasePrice: it.purchasePrice,
              }))
            : [emptyItem()],
        });
      })
      .catch((e) => alive && setLoadError(e.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [id, editing]);

  const productMap = useMemo(() => {
    const m = new Map();
    products.forEach((p) => m.set(String(p.id), p));
    return m;
  }, [products]);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  /* Artikujt */
  const setItem = (i, patch) =>
    setForm((f) => {
      const items = [...f.items];
      items[i] = { ...items[i], ...patch };
      return { ...f, items };
    });

  const onProductChange = (i, productId) => {
    const p = productMap.get(productId);
    setItem(i, {
      productId,
      unitPrice: p ? String(p.sellingPrice) : '',
      description: p ? p.description || '' : '',
    });
  };

  const addItem = () => setForm((f) => ({ ...f, items: [...f.items, emptyItem()] }));
  const removeItem = (i) =>
    setForm((f) => {
      const items = f.items.filter((_, idx) => idx !== i);
      return { ...f, items: items.length ? items : [emptyItem()] };
    });

  const totals = useMemo(
    () =>
      computeTotals(form.items, form.discountType, form.discountValue, form.taxPercent),
    [form.items, form.discountType, form.discountValue, form.taxPercent]
  );

  /* Fitimi live — kosto e blerjes (te furnitori) kundrejt çmimit të shitjes */
  const cost = useMemo(() => {
    let sum = 0;
    for (const it of form.items) {
      if (it.kind === 'labor' || !it.productId) continue;
      const p = productMap.get(it.productId);
      const purchase = Number(it.purchasePrice ?? p?.purchasePrice ?? 0) || 0;
      sum += purchase * (Number(it.quantity) || 0);
    }
    return Math.round(sum * 100) / 100;
  }, [form.items, productMap]);
  const net = Math.round((totals.subtotal - totals.discount) * 100) / 100;
  const profit = Math.round((net - cost) * 100) / 100;
  const marginPct = net > 0 ? Math.round((profit / net) * 1000) / 10 : 0;

  /* Shto rresht pune/montimi — çmimi ndryshohet lirisht rast pas rasti */
  const addLabor = (name, price) =>
    setForm((f) => ({ ...f, items: [...f.items, emptyLabor(name, price)] }));

  /* Validim + ruajtje */
  function validate() {
    if (!form.clientId) return 'Zgjidh klientin';
    const filled = form.items.filter((it) =>
      it.kind === 'labor' ? String(it.name || '').trim() : it.productId
    );
    if (filled.length === 0) return 'Shto të paktën një artikull (produkt ose punë)';
    for (const it of form.items) {
      if (it.kind === 'labor') {
        if (!String(it.name || '').trim()) return 'Puna/montimi duhet të ketë emër';
      } else if (!it.productId) continue;
      if (!(Number(it.quantity) >= 1)) return 'Sasia duhet të jetë ≥ 1';
      if (!(Number(it.unitPrice) >= 0) || it.unitPrice === '')
        return 'Çmimi i njësisë duhet të jetë ≥ 0';
    }
    if (form.discountType === 'percent' && Number(form.discountValue) > 100)
      return 'Zbritja në % nuk mund të kalojë 100';
    if (Number(form.taxPercent) > 100) return 'Taksa duhet të jetë 0–100%';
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
    const payload = {
      ...form,
      clientId: Number(form.clientId),
      discountValue: Number(form.discountValue) || 0,
      taxPercent: Number(form.taxPercent) || 0,
      items: form.items
        .filter((it) => (it.kind === 'labor' ? String(it.name || '').trim() : it.productId))
        .map((it) =>
          it.kind === 'labor'
            ? {
                kind: 'labor',
                name: it.name,
                description: it.description,
                quantity: Number(it.quantity),
                unitPrice: Number(it.unitPrice),
              }
            : {
                kind: 'product',
                productId: Number(it.productId),
                description: it.description,
                quantity: Number(it.quantity),
                unitPrice: Number(it.unitPrice),
              }
        ),
    };
    setSaving(true);
    try {
      const res = editing
        ? await api(`/api/offers/${id}`, { method: 'PUT', body: JSON.stringify(payload) })
        : await api('/api/offers', { method: 'POST', body: JSON.stringify(payload) });
      navigate(`/offers/${res.offer.id}`, { replace: true });
    } catch (e) {
      setError(e.message);
      setShowPreview(false);
      setSaving(false);
    }
  }

  /* Modelet */
  async function useTemplate(tid) {
    if (!tid) return;
    try {
      const res = await api(`/api/offer-templates/${tid}`);
      const p = res.template.payload || {};
      setForm((f) => ({
        ...f,
        note: p.note ?? f.note,
        discountType: p.discountType ?? f.discountType,
        discountValue: String(p.discountValue ?? f.discountValue),
        taxPercent: String(p.taxPercent ?? f.taxPercent),
        items:
          Array.isArray(p.items) && p.items.length
            ? p.items.map((it) => ({
                kind: it.kind === 'labor' ? 'labor' : 'product',
                productId: it.productId ? String(it.productId) : '',
                name: it.name || '',
                description: it.description || '',
                quantity: it.quantity || 1,
                unitPrice: String(it.unitPrice ?? ''),
              }))
            : f.items,
      }));
      setError('');
    } catch (e) {
      setError(e.message);
    }
  }

  async function saveTemplate() {
    const err = validate();
    if (err) {
      setError(err);
      return;
    }
    const name = templateName.trim();
    if (name.length < 2) return setError('Shkruaj emrin e modelit (2+ karaktere)');
    try {
      await api('/api/offer-templates', {
        method: 'POST',
        body: JSON.stringify({
          name,
          payload: {
            items: form.items
              .filter((it) => (it.kind === 'labor' ? String(it.name || '').trim() : it.productId))
              .map((it) =>
                it.kind === 'labor'
                  ? {
                      kind: 'labor',
                      name: it.name,
                      description: it.description,
                      quantity: Number(it.quantity),
                      unitPrice: Number(it.unitPrice),
                    }
                  : {
                      kind: 'product',
                      productId: Number(it.productId),
                      description: it.description,
                      quantity: Number(it.quantity),
                      unitPrice: Number(it.unitPrice),
                    }
              ),
            discountType: form.discountType,
            discountValue: Number(form.discountValue) || 0,
            taxPercent: Number(form.taxPercent) || 0,
            note: form.note,
          },
        }),
      });
      setTemplateName('');
      const d = await api('/api/offer-templates');
      setTemplates(d.items);
      setError('');
    } catch (e) {
      setError(e.message);
    }
  }

  const selectedClient = clients.find((c) => String(c.id) === form.clientId);

  return (
    <div className="space-y-5 max-w-4xl">
      {/* Krye */}
      <div className="flex items-center gap-3">
        <Link
          to={editing ? `/offers/${id}` : '/offers'}
          className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
          title="Kthehu"
        >
          <Icon name="arrowLeft" className="h-4 w-4" />
        </Link>
        <div className="min-w-0">
          <h2 className="text-2xl font-bold text-slate-900">
            {editing ? `Ndrysho ofertën` : 'Ofertë e re'}
          </h2>
          <p className="text-slate-500 mt-0.5 font-mono text-sm">
            {editing && initial ? initial.offerNumber : 'Nr. gjenerohet automatikisht (OFR-0001)'}
          </p>
        </div>
      </div>

      {error && (
        <div className="text-sm text-rose-600 bg-rose-50 border border-rose-100 rounded-lg px-4 py-3">
          {error}
        </div>
      )}
      {loadError && (
        <div className="text-sm text-rose-600 bg-rose-50 border border-rose-100 rounded-lg px-4 py-3">
          {loadError}
        </div>
      )}

      {loading ? (
        <div className="py-10 text-center text-slate-400 text-sm">Duke ngarkuar…</div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            doSave();
          }}
          className="space-y-5"
        >
          {/* Detajet e ofertës */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <h3 className="font-semibold text-slate-900">Detajet e ofertës</h3>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="sm:col-span-2 lg:col-span-1">
                <span className="text-sm font-medium text-slate-700">
                  Klienti <span className="text-rose-500">*</span>
                </span>
                <select
                  className={`${inputCls} mt-1`}
                  value={form.clientId}
                  onChange={set('clientId')}
                >
                  <option value="">— Zgjidh klientin —</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.businessName ? ` — ${c.businessName}` : ''}
                    </option>
                  ))}
                </select>
                {clients.length === 0 && (
                  <p className="text-xs text-amber-600 mt-1">
                    Asnjë klient —{' '}
                    <Link to="/clients/new" className="underline">
                      shto klientin e parë
                    </Link>
                  </p>
                )}
              </div>
              <div>
                <span className="text-sm font-medium text-slate-700">Data e ofertës</span>
                <input
                  type="date"
                  className={`${inputCls} mt-1`}
                  value={form.offerDate}
                  onChange={set('offerDate')}
                />
              </div>
              <div>
                <span className="text-sm font-medium text-slate-700">Vlen deri (opsional)</span>
                <input
                  type="date"
                  className={`${inputCls} mt-1`}
                  value={form.validUntil}
                  onChange={set('validUntil')}
                />
              </div>
              <div>
                <span className="text-sm font-medium text-slate-700">Statusi</span>
                <select
                  className={`${inputCls} mt-1`}
                  value={form.status}
                  onChange={set('status')}
                >
                  {Object.entries(OFFER_STATUS).map(([id2, s]) => (
                    <option key={id2} value={id2}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <span className="text-sm font-medium text-slate-700">
                  Shënim / kushtet (opsional)
                </span>
                <textarea
                  className={`${inputCls} mt-1 min-h-[70px]`}
                  value={form.note}
                  onChange={set('note')}
                  placeholder="p.sh. Oferta vlen 15 ditë. Transporti falas brenda Prishtinës."
                  maxLength={2000}
                />
              </div>
            </div>
          </div>

          {/* Modelet */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-wrap items-end gap-3">
            <div className="flex-1 min-w-[180px]">
              <span className="text-xs font-medium text-slate-500 uppercase tracking-wide">
                Përdor model
              </span>
              <select
                className={`${inputCls} mt-1`}
                value=""
                onChange={(e) => useTemplate(e.target.value)}
                disabled={templates.length === 0}
              >
                <option value="">
                  {templates.length ? '— Zgjidh një model…' : '— asnjë model —'}
                </option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex-1 min-w-[180px]">
              <span className="text-xs font-medium text-slate-500 uppercase tracking-wide">
                Ruaj si model
              </span>
              <div className="flex gap-2 mt-1">
                <input
                  className={inputCls}
                  value={templateName}
                  onChange={(e) => setTemplateName(e.target.value)}
                  placeholder="p.sh. Ofertë standard"
                  maxLength={80}
                />
                <button
                  type="button"
                  onClick={saveTemplate}
                  className="shrink-0 border border-slate-300 hover:bg-slate-50 text-slate-700 font-medium rounded-lg px-3 text-sm transition"
                >
                  Ruaj
                </button>
              </div>
            </div>
          </div>

          {/* Artikujt */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="font-semibold text-slate-900">
                Artikujt <span className="text-rose-500">*</span>
              </h3>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={addItem}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-sky-600 hover:text-sky-700"
                >
                  <Icon name="plus" className="h-4 w-4" /> Produkt
                </button>
                <span className="text-xs text-slate-300 mx-1">|</span>
                <span className="text-xs font-medium text-slate-500">🔧 Montim:</span>
                {[25, 40, 80].map((price) => (
                  <button
                    key={price}
                    type="button"
                    onClick={() => addLabor('Montim kamere', price)}
                    className="border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-700 rounded-lg px-2.5 py-1.5 text-xs font-medium transition"
                    title={`Shto punë: Montim kamere ${price}€/copë (sasia dhe çmimi ndryshohen lirisht)`}
                  >
                    {price}€/copë
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => addLabor('Montim / punë', '')}
                  className="border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-700 rounded-lg px-2.5 py-1.5 text-xs font-medium transition"
                  title="Shto punë tjetër me çmim të lirë"
                >
                  + Punë tjetër
                </button>
              </div>
            </div>

            {products.length === 0 && (
              <div className="text-sm text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2 mb-3">
                Asnjë produkt aktiv —{' '}
                <Link to="/inventory/products/new" className="underline">
                  shto produktet te Inventari
                </Link>
              </div>
            )}

            <div className="space-y-3">
              {form.items.map((it, i) => {
                const p = productMap.get(it.productId);
                const lineTotal = (Number(it.quantity) || 0) * (Number(it.unitPrice) || 0);
                return (
                  <div
                    key={i}
                    className="rounded-xl border border-slate-200 p-3 sm:p-4 grid gap-3 lg:grid-cols-12 items-start"
                  >
                    {it.kind === 'labor' ? (
                      <div className="lg:col-span-5">
                        <span className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
                          Puna / montimi{' '}
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-700">
                            Punë
                          </span>
                        </span>
                        <input
                          className={`${inputCls} mt-1`}
                          value={it.name || ''}
                          onChange={(e) => setItem(i, { name: e.target.value })}
                          placeholder="p.sh. Montim kamere"
                          maxLength={200}
                        />
                        <input
                          className="mt-1.5 w-full rounded-lg border border-dashed border-slate-200 px-2.5 py-1.5 text-xs text-slate-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
                          value={it.description}
                          onChange={(e) => setItem(i, { description: e.target.value })}
                          placeholder="Përshkrim (opsional)"
                          maxLength={500}
                        />
                      </div>
                    ) : (
                      <div className="lg:col-span-5">
                        <span className="text-xs font-medium text-slate-500">Produkti *</span>
                        <select
                          className={`${inputCls} mt-1`}
                          value={it.productId}
                          onChange={(e) => onProductChange(i, e.target.value)}
                        >
                          <option value="">— Zgjidh produktin —</option>
                          {products.map((pr) => (
                            <option key={pr.id} value={pr.id}>
                              {pr.name} {pr.model ? `(${pr.model})` : ''}
                            </option>
                          ))}
                        </select>
                        {p && (
                          <input
                            className="mt-1.5 w-full rounded-lg border border-dashed border-slate-200 px-2.5 py-1.5 text-xs text-slate-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
                            value={it.description}
                            onChange={(e) => setItem(i, { description: e.target.value })}
                            placeholder="Përshkrimi (auto-plotësohet, ndryshueshëm)"
                            maxLength={500}
                          />
                        )}
                      </div>
                    )}
                    <div className="lg:col-span-2">
                      <span className="text-xs font-medium text-slate-500">Modeli</span>
                      <div className="mt-1 px-1 py-2.5 text-sm font-mono text-slate-500">
                        {it.kind === 'labor' ? 'Punë' : p?.model || it.model || '—'}
                      </div>
                    </div>
                    <div className="lg:col-span-1">
                      <span className="text-xs font-medium text-slate-500">Sasia *</span>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        className={`${inputCls} mt-1`}
                        value={it.quantity}
                        onChange={(e) => setItem(i, { quantity: e.target.value })}
                      />
                    </div>
                    <div className="lg:col-span-2">
                      <span className="text-xs font-medium text-slate-500">Çmimi (€) *</span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        className={`${inputCls} mt-1`}
                        value={it.unitPrice}
                        onChange={(e) => setItem(i, { unitPrice: e.target.value })}
                        placeholder="0.00"
                      />
                    </div>
                    <div className="lg:col-span-1">
                      <span className="text-xs font-medium text-slate-500">Totali</span>
                      <div className="mt-1 px-1 py-2.5 text-sm font-mono font-semibold text-slate-800">
                        {eur(lineTotal)}
                      </div>
                    </div>
                    <div className="lg:col-span-1 flex lg:justify-end items-end h-full">
                      <button
                        type="button"
                        onClick={() => removeItem(i)}
                        disabled={form.items.length === 1}
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-30 transition"
                        title="Hiq rreshtin"
                      >
                        <Icon name="x" className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Përmbledhja */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h3 className="font-semibold text-slate-900 mb-4">Përmbledhja</h3>
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-3">
                <div>
                  <span className="text-sm font-medium text-slate-700">Zbritja</span>
                  <div className="mt-1 flex gap-2">
                    <select
                      className={`${inputCls} w-28`}
                      value={form.discountType}
                      onChange={set('discountType')}
                    >
                      <option value="percent">%</option>
                      <option value="fixed">€</option>
                    </select>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className={inputCls}
                      value={form.discountValue}
                      onChange={set('discountValue')}
                      placeholder="0"
                    />
                  </div>
                </div>
                <div>
                  <span className="text-sm font-medium text-slate-700">Taksa (%)</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    className={`${inputCls} mt-1`}
                    value={form.taxPercent}
                    onChange={set('taxPercent')}
                    placeholder="0"
                  />
                </div>
              </div>

              <div className="space-y-3">
                <div className="rounded-xl bg-slate-50 p-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-500">Nëntotali</span>
                  <span className="font-mono text-slate-800">{eur(totals.subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Zbritja</span>
                  <span className="font-mono text-rose-600">−{eur(totals.discount)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">
                    Taksa {Number(form.taxPercent) > 0 ? `(${form.taxPercent}%)` : ''}
                  </span>
                  <span className="font-mono text-slate-800">{eur(totals.tax)}</span>
                </div>
                  <div className="flex justify-between border-t border-slate-200 pt-2 mt-1">
                    <span className="font-semibold text-slate-900">Gjithsej</span>
                    <span className="font-mono font-bold text-slate-900 text-base">
                      {eur(totals.total)}
                    </span>
                  </div>
                </div>

                {net > 0 && (
                  <div className="rounded-xl bg-emerald-50 border border-emerald-100 p-4 space-y-1.5 text-sm">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Kosto e blerjes</span>
                      <span className="font-mono text-slate-700">{eur(cost)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Fitimi yt</span>
                      <span
                        className={`font-mono font-bold ${
                          profit >= 0 ? 'text-emerald-700' : 'text-rose-600'
                        }`}
                      >
                        {eur(profit)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Marzhi</span>
                      <span
                        className={`font-mono font-semibold ${
                          profit >= 0 ? 'text-emerald-700' : 'text-rose-600'
                        }`}
                      >
                        {marginPct}%
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 pt-1">
                      Para TVSH-së, nga çmimet e blerjes te produktet. Puna (montimi) s&apos;ka
                      kosto → tërë fitim.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Veprimet */}
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
            <button
              type="submit"
              disabled={saving}
              className="bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white font-medium rounded-lg px-5 py-2.5 text-sm transition"
            >
              {saving ? 'Duke ruajtur…' : editing ? 'Ruaj ndryshimet' : 'Ruaj ofertën'}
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
              onClick={() => navigate(editing ? `/offers/${id}` : '/offers')}
              className="text-slate-500 hover:text-slate-700 font-medium text-sm px-3 py-2.5"
            >
              Anulo
            </button>
            {selectedClient && (
              <span className="text-xs text-slate-400 ml-auto">
                Klienti: {selectedClient.name}
              </span>
            )}
          </div>
        </form>
      )}

      {/* Parapamje */}
      {showPreview && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-2xl rounded-t-2xl sm:rounded-2xl shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-slate-100 px-5 py-4 flex items-center justify-between">
              <h3 className="font-semibold text-slate-900">Parapamje e ofertës</h3>
              <button
                onClick={() => setShowPreview(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
                title="Mbyll"
              >
                <Icon name="x" className="h-4 w-4" />
              </button>
            </div>

            <div className="px-5 py-4 space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="text-xs text-slate-400">Klienti</div>
                  <div className="font-medium text-slate-800">
                    {selectedClient?.name || '—'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Data / Vlen deri</div>
                  <div className="text-slate-800">
                    {form.offerDate}
                    {form.validUntil ? ` → ${form.validUntil}` : ''}
                  </div>
                </div>
              </div>

              <table className="w-full text-sm border border-slate-200">
                <thead>
                  <tr className="bg-slate-50 text-left text-xs text-slate-500">
                    <th className="px-3 py-2">Produkti</th>
                    <th className="px-3 py-2 text-center">Sasia</th>
                    <th className="px-3 py-2 text-right">Çmimi</th>
                    <th className="px-3 py-2 text-right">Totali</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {form.items
                    .filter((it) =>
                      it.kind === 'labor' ? String(it.name || '').trim() : it.productId
                    )
                    .map((it, i) => {
                      const p = productMap.get(it.productId);
                      return (
                        <tr key={i}>
                          <td className="px-3 py-2">
                            <div className="font-medium text-slate-800">
                              {p?.name || it.name || '—'}
                              {it.kind === 'labor' && (
                                <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-700">
                                  Punë
                                </span>
                              )}
                            </div>
                            {p?.model && (
                              <div className="text-xs text-slate-400 font-mono">{p.model}</div>
                            )}
                          </td>
                          <td className="px-3 py-2 text-center">{it.quantity}</td>
                          <td className="px-3 py-2 text-right font-mono">
                            {eur(it.unitPrice)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-medium">
                            {eur((Number(it.quantity) || 0) * (Number(it.unitPrice) || 0))}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>

              <div className="flex justify-end">
                <div className="w-56 space-y-1.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Nëntotali</span>
                    <span className="font-mono">{eur(totals.subtotal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Zbritja</span>
                    <span className="font-mono text-rose-600">−{eur(totals.discount)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Taksa</span>
                    <span className="font-mono">{eur(totals.tax)}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-1.5 font-semibold">
                    <span>Gjithsej</span>
                    <span className="font-mono">{eur(totals.total)}</span>
                  </div>
                </div>
              </div>

              {form.note && (
                <div className="text-slate-600 bg-slate-50 rounded-lg p-3 whitespace-pre-wrap">
                  {form.note}
                </div>
              )}
            </div>

            <div className="sticky bottom-0 bg-white border-t border-slate-100 px-5 py-4 flex gap-3">
              <button
                onClick={doSave}
                disabled={saving}
                className="flex-1 bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white font-medium rounded-lg py-2.5 text-sm transition"
              >
                {saving ? 'Duke ruajtur…' : 'Ruaj ofertën'}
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
