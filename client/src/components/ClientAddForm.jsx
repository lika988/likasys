import { useState } from 'react';
import Icon from './Icon.jsx';

/**
 * ClientAddForm — Moduli 01 (sipas specifikimit):
 * Emri*, Telefonat* (+ shto numër), Kanale kontakti (WhatsApp/Viber/Telefon/Email),
 * Adresa, Lokacioni, Biznesi, Shënimi, Lloji, Tag-et, Data e krijimit (auto),
 * Stafi i caktuar, Statusi. Veprimet: Ruaj, Anulo, Parapamje.
 */

const CLIENT_TYPES = ['Individual', 'Business', 'VIP', 'Other'];

const CHANNELS = [
  { id: 'whatsapp', label: 'WhatsApp' },
  { id: 'viber', label: 'Viber' },
  { id: 'phone', label: 'Telefon' },
  { id: 'email', label: 'Email' },
];

const TYPE_LABELS = {
  Individual: 'Individuale',
  Business: 'Biznes',
  VIP: 'VIP',
  Other: 'Tjetër',
};

const EMPTY_FORM = {
  name: '',
  email: '',
  phones: [''],
  channels: [],
  address: '',
  location: '',
  businessName: '',
  note: '',
  clientType: 'Individual',
  tags: [],
  assignedStaff: '',
  status: 'active',
};

const inputCls =
  'w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500';

function FieldLabel({ children, required }) {
  return (
    <span className="text-sm font-medium text-slate-700">
      {children}
      {required && <span className="text-rose-500 ml-0.5">*</span>}
    </span>
  );
}

function Row({ label, children, hint }) {
  return (
    <div>
      <FieldLabel>{label}</FieldLabel>
      <div className="mt-1">{children}</div>
      {hint && <p className="text-xs text-slate-400 mt-1">{hint}</p>}
    </div>
  );
}

export default function ClientAddForm({ initial = null, onSave, onCancel, busy = false }) {
  const [form, setForm] = useState(() =>
    initial
      ? {
          ...EMPTY_FORM,
          ...initial,
          phones: initial.phones?.length ? [...initial.phones] : [''],
          tags: [...(initial.tags || [])],
          channels: [...(initial.channels || [])],
        }
      : { ...EMPTY_FORM }
  );
  const [error, setError] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const [tagDraft, setTagDraft] = useState('');

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  /* Telefonat */
  const setPhone = (i, value) =>
    setForm((f) => {
      const phones = [...f.phones];
      phones[i] = value;
      return { ...f, phones };
    });
  const addPhone = () =>
    setForm((f) => (f.phones.length >= 10 ? f : { ...f, phones: [...f.phones, ''] }));
  const removePhone = (i) =>
    setForm((f) => {
      const phones = f.phones.filter((_, idx) => idx !== i);
      return { ...f, phones: phones.length ? phones : [''] };
    });

  /* Kanale kontakti */
  const toggleChannel = (id) =>
    setForm((f) => ({
      ...f,
      channels: f.channels.includes(id)
        ? f.channels.filter((c) => c !== id)
        : [...f.channels, id],
    }));

  /* Tag-e */
  const addTag = () => {
    const t = tagDraft.trim();
    if (!t) return;
    setForm((f) =>
      f.tags.includes(t) || f.tags.length >= 20 ? f : { ...f, tags: [...f.tags, t] }
    );
    setTagDraft('');
  };
  const removeTag = (t) => setForm((f) => ({ ...f, tags: f.tags.filter((x) => x !== t) }));

  /* Validim (klientor — edhe serveri validon përsëri) */
  function validate() {
    if (!form.name.trim()) return 'Emri është i detyrueshëm';
    const phones = form.phones.map((p) => p.trim()).filter(Boolean);
    if (!phones.length) return 'Të paktën një numër telefoni është i detyrueshëm';
    for (const p of phones) {
      if (p.length < 5 || p.length > 25 || !/^\+?[\d\s\-()]+$/.test(p)) {
        return `Numri "${p}" nuk është i vlefshëm`;
      }
    }
    const email = form.email.trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return 'Adresa e email-it nuk është e vlefshme';
    }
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
        email: form.email.trim(),
        phones: form.phones.map((p) => p.trim()).filter(Boolean),
      });
    } catch (e) {
      setError(e.message);
      setShowPreview(false);
    }
  }

  const cleanPhones = form.phones.map((p) => p.trim()).filter(Boolean);
  const channelLabels = CHANNELS.filter((c) => form.channels.includes(c.id)).map((c) => c.label);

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
        {/* Emri */}
        <div>
          <FieldLabel required>Emri</FieldLabel>
          <input
            className={`${inputCls} mt-1`}
            value={form.name}
            onChange={set('name')}
            placeholder="p.sh. Arben Hoxha"
            maxLength={120}
            autoFocus
          />
        </div>

        {/* Telefonat */}
        <div>
          <div className="flex items-center justify-between">
            <FieldLabel required>Numrat e telefonit</FieldLabel>
            <span className="text-xs text-slate-400">{cleanPhones.length}/10</span>
          </div>
          <div className="mt-1 space-y-2">
            {form.phones.map((phone, i) => (
              <div key={i} className="flex gap-2">
                <input
                  className={inputCls}
                  value={phone}
                  onChange={(e) => setPhone(i, e.target.value)}
                  placeholder={i === 0 ? '+383 49 123 456' : 'Numër tjetër…'}
                  inputMode="tel"
                  maxLength={25}
                />
                <button
                  type="button"
                  onClick={() => removePhone(i)}
                  disabled={form.phones.length === 1 && !phone}
                  className="shrink-0 w-11 rounded-lg border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200 disabled:opacity-40 transition grid place-items-center"
                  title="Hiq numrin"
                >
                  <Icon name="x" className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={addPhone}
            disabled={form.phones.length >= 10}
            className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:text-indigo-700 disabled:opacity-50"
          >
            <Icon name="plus" className="h-4 w-4" /> Shto numër tjetër
          </button>
        </div>

        {/* Email — për dërgimin e faturave (M011) */}
        <div>
          <FieldLabel>Email</FieldLabel>
          <input
            className={inputCls}
            type="email"
            value={form.email}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            placeholder="klienti@example.com"
            maxLength={120}
          />
          <p className="text-xs text-slate-400 mt-1">
            Përdoret për të dërguar faturat me email (opsionale).
          </p>
        </div>

        {/* Kanale kontakti */}
        <div>
          <FieldLabel>Kanal e kontaktit</FieldLabel>
          <div className="mt-1 flex flex-wrap gap-2">
            {CHANNELS.map((ch) => {
              const active = form.channels.includes(ch.id);
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => toggleChannel(ch.id)}
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium border transition ${
                    active
                      ? 'bg-indigo-600 border-indigo-600 text-white'
                      : 'bg-white border-slate-300 text-slate-600 hover:border-indigo-300'
                  }`}
                >
                  {ch.label}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Si dëshiron të kontaktohet ky klient (opsionale).
          </p>
        </div>

        {/* Lloji + Statusi */}
        <div className="grid gap-4 sm:grid-cols-2">
          <Row label="Lloji i klientit">
            <select className={inputCls} value={form.clientType} onChange={set('clientType')}>
              {CLIENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </Row>
          <div>
            <FieldLabel>Statusi</FieldLabel>
            <div className="mt-1 grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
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
        </div>

        {/* Biznesi + Stafi */}
        <div className="grid gap-4 sm:grid-cols-2">
          <Row label="Emri i biznesit">
            <input
              className={inputCls}
              value={form.businessName}
              onChange={set('businessName')}
              placeholder="p.sh. TechStore sh.p.k."
              maxLength={120}
            />
          </Row>
          <Row label="Stafi i caktuar" hint="Lidhje me Modulin 06 (Stafi) së shpejti">
            <input
              className={inputCls}
              value={form.assignedStaff}
              onChange={set('assignedStaff')}
              placeholder="p.sh. Luan"
              maxLength={120}
            />
          </Row>
        </div>

        {/* Adresa + Lokacioni */}
        <div className="grid gap-4 sm:grid-cols-2">
          <Row label="Adresa">
            <input
              className={inputCls}
              value={form.address}
              onChange={set('address')}
              placeholder="Rr. e Dardanisë nr. 12, Prishtinë"
              maxLength={300}
            />
          </Row>
          <Row label="Lokacioni" hint="Qyteti, rajoni ose koordinatat GPS">
            <input
              className={inputCls}
              value={form.location}
              onChange={set('location')}
              placeholder="Prishtinë"
              maxLength={300}
            />
          </Row>
        </div>

        {/* Tag-e */}
        <div>
          <FieldLabel>Tag-e</FieldLabel>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {form.tags.map((t) => (
              <span
                key={t}
                className="inline-flex items-center gap-1 bg-indigo-50 text-indigo-700 text-sm font-medium px-2.5 py-1 rounded-full"
              >
                {t}
                <button
                  type="button"
                  onClick={() => removeTag(t)}
                  className="hover:text-indigo-900"
                  title="Hiq tag-un"
                >
                  <Icon name="x" className="h-3 w-3" />
                </button>
              </span>
            ))}
            <input
              className="flex-1 min-w-[160px] rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              value={tagDraft}
              onChange={(e) => setTagDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ',') {
                  e.preventDefault();
                  addTag();
                }
              }}
              onBlur={addTag}
              placeholder={form.tags.length >= 20 ? 'Maksimumi 20 tag-e' : 'Shkruaj tag-un…'}
              disabled={form.tags.length >= 20}
              maxLength={30}
            />
          </div>
        </div>

        {/* Shënimi */}
        <Row label="Shënim">
          <textarea
            className={`${inputCls} min-h-[90px] resize-y`}
            value={form.note}
            onChange={set('note')}
            placeholder="Shënime të lira rreth klientit…"
            maxLength={2000}
          />
        </Row>

        {/* Data e krijimit */}
        <div className="text-xs text-slate-400">
          {initial?.createdAt
            ? `Krijuar më: ${initial.createdAt} · Ndryshuar së fundi: ${initial.updatedAt}`
            : 'Data e krijimit: automatike kur të ruash'}
        </div>

        {/* Veprimet */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
          <button
            type="submit"
            disabled={busy}
            className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-medium rounded-lg px-5 py-2.5 text-sm transition"
          >
            {busy ? 'Duke ruajtur…' : initial ? 'Ruaj ndryshimet' : 'Ruaj klientin'}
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

      {/* Parapamja përpara ruajtjes */}
      {showPreview && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-slate-100 px-5 py-4 flex items-center justify-between">
              <h3 className="font-semibold text-slate-900">Parapamje e klientit</h3>
              <button
                onClick={() => setShowPreview(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
                title="Mbyll"
              >
                <Icon name="x" className="h-4 w-4" />
              </button>
            </div>

            <dl className="px-5 py-4 space-y-3 text-sm">
              <PreviewRow label="Emri" value={form.name || '—'} bold />
              <PreviewRow label="Telefonat" value={cleanPhones.join(', ') || '—'} />
              <PreviewRow
                label="Kanale"
                value={channelLabels.length ? channelLabels.join(', ') : '—'}
              />
              <PreviewRow label="Lloji" value={TYPE_LABELS[form.clientType]} />
              <PreviewRow label="Statusi" value={form.status === 'active' ? 'Aktiv' : 'Joaktiv'} />
              <PreviewRow label="Biznesi" value={form.businessName || '—'} />
              <PreviewRow label="Adresa" value={form.address || '—'} />
              <PreviewRow label="Lokacioni" value={form.location || '—'} />
              <PreviewRow label="Stafi" value={form.assignedStaff || '—'} />
              <PreviewRow
                label="Tag-e"
                value={form.tags.length ? form.tags.join(', ') : '—'}
              />
              <PreviewRow label="Shënimi" value={form.note || '—'} />
            </dl>

            <div className="sticky bottom-0 bg-white border-t border-slate-100 px-5 py-4 flex gap-3">
              <button
                onClick={doSave}
                disabled={busy}
                className="flex-1 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-medium rounded-lg py-2.5 text-sm transition"
              >
                {busy ? 'Duke ruajtur…' : 'Ruaj klientin'}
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

function PreviewRow({ label, value, bold }) {
  return (
    <div className="flex justify-between gap-4 border-b border-slate-50 pb-2">
      <dt className="text-slate-500 shrink-0">{label}</dt>
      <dd className={`text-slate-800 text-right ${bold ? 'font-semibold' : ''}`}>{value}</dd>
    </div>
  );
}
