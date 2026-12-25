import { useEffect, useState } from 'react';
import { useAuth } from '../auth.jsx';
import { api } from '../api.js';
import Icon from '../components/Icon.jsx';

/**
 * Moduli 09 — Cilësimet (SystemSettingsPanel).
 * Seksione: Profili i biznesit · Parazgjedhjet · Modulet · Përdoruesit ·
 * Eksporti & historiku · Sistemi · Sesion.
 */

const inputCls =
  'w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 disabled:bg-slate-50 disabled:text-slate-500';
const btnPrimary =
  'px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium transition disabled:opacity-60';
const btnGhost =
  'px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium transition';

const ENTITY_TYPES = [
  ['individual', 'Individuale (person fizik)'],
  ['llc', 'Sh.P.K. (socitetë me përgjegjësi të kufizuar)'],
  ['corporation', 'Korporatë'],
  ['other', 'Tjetër'],
];

const PAYMENT_TERMS = ['Para pagesës', 'Në dorëzim', 'Net 7', 'Net 14', 'Net 30'];

const MODULE_ITEMS = [
  { id: 'clients', label: 'Klientët', icon: 'users' },
  { id: 'inventory', label: 'Inventari', icon: 'box' },
  { id: 'invoices', label: 'Faturat', icon: 'file' },
  { id: 'offers', label: 'Ofertat', icon: 'tag' },
  { id: 'service', label: 'Shërbimi', icon: 'wrench' },
  { id: 'staff', label: 'Stafi', icon: 'user' },
  { id: 'expenses', label: 'Shpenzimet', icon: 'wallet' },
  { id: 'calendar', label: 'Kalendari', icon: 'calendar' },
];

const ROLE_LABELS = { admin: 'Administrator', manager: 'Menaxher', staff: 'Staf' };

function Section({ title, description, children, footer, isAdmin, lockedNote }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex items-start justify-between gap-3 mb-1">
        <div>
          <h3 className="font-semibold text-slate-900">{title}</h3>
          {description && (
            <p className="text-sm text-slate-500 mt-0.5">{description}</p>
          )}
        </div>
        {lockedNote && !isAdmin && (
          <span className="text-xs text-slate-400 shrink-0">🔒 Vetëm admin</span>
        )}
      </div>
      <div className="mt-4">{children}</div>
      {footer && <div className="mt-4 flex items-center gap-3">{footer}</div>}
    </div>
  );
}

function SavedFlash({ on }) {
  if (!on) return null;
  return (
    <span className="text-sm text-emerald-600 font-medium inline-flex items-center gap-1">
      <Icon name="check" className="h-4 w-4" /> Ruajtur
    </span>
  );
}

export default function SettingsPage() {
  const { user, logout } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [settings, setSettings] = useState(null);
  const [form, setForm] = useState(null);
  const [health, setHealth] = useState(null);
  const [net, setNet] = useState(null);
  const [users, setUsers] = useState([]);
  const [audit, setAudit] = useState([]);

  const [flash, setFlash] = useState({}); // seccion -> true (pastrohet vetë)
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Përdorues i ri (formular)
  const [nu, setNu] = useState({ username: '', fullName: '', password: '', role: 'staff' });
  const [nuError, setNuError] = useState('');

  // Përditësimi
  const [upd, setUpd] = useState(null);
  const [updBusy, setUpdBusy] = useState(false);
  const [instPhase, setInstPhase] = useState('idle'); // idle | installing | error
  const [instError, setInstError] = useState('');

  async function loadAll() {
    try {
      const s = await api('/api/settings');
      setSettings(s.settings);
      setForm(s.settings);
    } catch (e) {
      setError(e.message);
    }
    api('/api/system/health').then(setHealth).catch(() => {});
    api('/api/system/network').then(setNet).catch(() => {});
    if (isAdmin) {
      api('/api/auth/users').then((d) => setUsers(d.users)).catch(() => {});
      api('/api/settings/audit').then((d) => setAudit(d.entries)).catch(() => {});
    }
  }

  useEffect(() => {
    loadAll();
    // Kontrollo përditësimin sa hapet faqja — gjithmonë tregon statusin
    api('/api/system/update/check')
      .then(setUpd)
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const setVal = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  // Checkbox i modulit → shton/heq slug-un nga CSV-ja "modules.enabled"
  const toggleModule = (id, checked) => {
    const next = new Set(
      String(form['modules.enabled'] || '').split(',').map((s) => s.trim()).filter(Boolean)
    );
    if (checked) next.add(id);
    else next.delete(id);
    setVal('modules.enabled', [...next].join(','));
  };

  function flashOn(section) {
    setFlash((f) => ({ ...f, [section]: true }));
    setTimeout(() => setFlash((f) => ({ ...f, [section]: false })), 2500);
  }

  async function save(keys, section) {
    if (!form) return;
    setBusy(true);
    setError('');
    try {
      const payload = {};
      for (const k of keys) payload[k] = form[k];
      const res = await api('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({ settings: payload }),
      });
      setSettings(res.settings);
      setForm(res.settings);
      flashOn(section);
      if (isAdmin) {
        api('/api/settings/audit').then((d) => setAudit(d.entries)).catch(() => {});
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function exportSettings() {
    setBusy(true);
    setError('');
    try {
      const data = await api('/api/settings/export');
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: 'application/json',
      });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `likasys-cilesimet-v${data.version}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      flashOn('export');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function checkUpdate() {
    setUpdBusy(true);
    setError('');
    try {
      setUpd(await api('/api/system/update/check'));
    } catch (e) {
      setError(e.message);
    } finally {
      setUpdBusy(false);
    }
  }

  // Instalim me një klik — i njëjti rrugë si banner-i lart
  async function installUpdate() {
    setInstPhase('installing');
    setInstError('');
    try {
      await api('/api/system/update/install', { method: 'POST' });
      // Instaluesi niset pas ~0.6s dhe ndalon serverin — dritara e re hapet vetë
    } catch (e) {
      setInstPhase('error');
      setInstError(e.message);
    }
  }

  async function addUser() {
    setNuError('');
    try {
      await api('/api/auth/users', { method: 'POST', body: JSON.stringify(nu) });
      setNu({ username: '', fullName: '', password: '', role: 'staff' });
      const d = await api('/api/auth/users');
      setUsers(d.users);
      flashOn('users');
    } catch (e) {
      setNuError(e.message);
    }
  }

  async function patchUser(id, body) {
    setNuError('');
    try {
      await api(`/api/auth/users/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
      const d = await api('/api/auth/users');
      setUsers(d.users);
      flashOn('users');
    } catch (e) {
      setNuError(e.message);
    }
  }

  const loading = !form;

  if (loading) {
    return (
      <div className="text-slate-500 text-sm py-10 text-center">Duke hapur cilësimet…</div>
    );
  }

  const enabled = new Set(
    String(form['modules.enabled'] || '').split(',').map((s) => s.trim()).filter(Boolean)
  );

  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Cilësimet</h2>
        <p className="text-slate-500 mt-1">
          Profili, parazgjedhjet, modulet dhe përdoruesit — të gjitha në një vend.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* ---------- Profili i biznesit ---------- */}
      <Section
        title="Profili i biznesit"
        description="Të dhënat që shfaqen në ofertat dhe faturat"
        isAdmin={isAdmin}
        lockedNote
        footer={
          <>
            <button
              className={btnPrimary}
              disabled={busy || !isAdmin}
              onClick={() =>
                save(
                  [
                    'business.name',
                    'business.entityType',
                    'business.taxId',
                    'business.address',
                    'business.phone',
                    'business.email',
                    'business.website',
                    'business.currency',
                    'business.logoDataUrl',
                  ],
                  'profile'
                )
              }
            >
              Ruaj profilin
            </button>
            <SavedFlash on={flash.profile} />
          </>
        }
      >
        <div className="grid sm:grid-cols-2 gap-4">
          <label className="block sm:col-span-2">
            <span className="text-sm font-medium text-slate-700">Emri i biznesit</span>
            <input
              className={inputCls}
              value={form['business.name']}
              onChange={set('business.name')}
              placeholder="p.sh. Auto Servis Prishtina"
              disabled={!isAdmin}
            />
          </label>
          <label className="block">
            <span className="text-sm font-medium text-slate-700">Forma juridike</span>
            <select
              className={inputCls}
              value={form['business.entityType']}
              onChange={set('business.entityType')}
              disabled={!isAdmin}
            >
              {ENTITY_TYPES.map(([v, l]) => (
                <option key={v} value={v}>{l}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-sm font-medium text-slate-700">Nr. fiskal / TVSH</span>
            <input
              className={inputCls}
              value={form['business.taxId']}
              onChange={set('business.taxId')}
              placeholder="p.sh. P123456789"
              disabled={!isAdmin}
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="text-sm font-medium text-slate-700">Adresa</span>
            <input
              className={inputCls}
              value={form['business.address']}
              onChange={set('business.address')}
              placeholder="Rruga, qyteti"
              disabled={!isAdmin}
            />
          </label>
          <label className="block">
            <span className="text-sm font-medium text-slate-700">Telefoni</span>
            <input
              className={inputCls}
              value={form['business.phone']}
              onChange={set('business.phone')}
              placeholder="+383 …"
              disabled={!isAdmin}
            />
          </label>
          <label className="block">
            <span className="text-sm font-medium text-slate-700">Email</span>
            <input
              className={inputCls}
              type="email"
              value={form['business.email']}
              onChange={set('business.email')}
              placeholder="info@biznesi.com"
              disabled={!isAdmin}
            />
          </label>
          <label className="block">
            <span className="text-sm font-medium text-slate-700">Website</span>
            <input
              className={inputCls}
              value={form['business.website']}
              onChange={set('business.website')}
              placeholder="https://…"
              disabled={!isAdmin}
            />
          </label>
          <label className="block">
            <span className="text-sm font-medium text-slate-700">Monedha</span>
            <input
              className={inputCls}
              list="currency-list"
              value={form['business.currency']}
              onChange={set('business.currency')}
              placeholder="EUR"
              disabled={!isAdmin}
            />
            <datalist id="currency-list">
              <option value="EUR" />
              <option value="USD" />
              <option value="CHF" />
              <option value="GBP" />
            </datalist>
          </label>

          {/* Logoja — brandingu i printimeve (faturat/ofertat) */}
          <label className="block sm:col-span-2">
            <span className="text-sm font-medium text-slate-700">Logoja e biznesit</span>
            <div className="mt-1.5 flex flex-wrap items-center gap-3">
              {form['business.logoDataUrl'] ? (
                <img
                  src={form['business.logoDataUrl']}
                  alt="Logo"
                  className="h-14 w-14 object-contain rounded-xl border border-slate-200 bg-white p-1"
                />
              ) : (
                <div className="h-14 w-14 rounded-xl border border-dashed border-slate-300 grid place-items-center text-slate-400 text-[10px] text-center leading-tight">
                  Logo
                  <br />
                  bosh
                </div>
              )}
              <input
                type="file"
                accept="image/*"
                disabled={!isAdmin}
                className="text-sm file:mr-3 file:px-3 file:py-1.5 file:rounded-lg file:border-0 file:bg-slate-100 file:text-slate-700 file:text-sm file:font-medium hover:file:bg-slate-200"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  if (f.size > 300 * 1024) {
                    window.alert('Logoja duhet të jetë më e vogël se300 KB');
                    e.target.value = '';
                    return;
                  }
                  const r = new FileReader();
                  r.onload = () =>
                    setForm((prev) => ({ ...prev, 'business.logoDataUrl': r.result }));
                  r.readAsDataURL(f);
                }}
              />
              {form['business.logoDataUrl'] && (
                <button
                  type="button"
                  disabled={!isAdmin}
                  onClick={() => setForm((f) => ({ ...f, 'business.logoDataUrl': '' }))}
                  className="text-xs text-red-600 hover:underline"
                >
                  Hiq logon
                </button>
              )}
            </div>
            <span className="text-xs text-slate-400">
              Shfaqet në printimet e faturave dhe ofertave · maks300 KB
            </span>
          </label>
        </div>
      </Section>

      {/* ---------- Parazgjedhjet ---------- */}
      <Section
        title="Parazgjedhjet"
        description="Vlerat që përdoren si bazë në modulet e tjera"
        isAdmin={isAdmin}
        lockedNote
        footer={
          <>
            <button
              className={btnPrimary}
              disabled={busy || !isAdmin}
              onClick={() =>
                save(
                  ['defaults.taxRate', 'defaults.paymentTerms', 'defaults.invoiceFormat'],
                  'defaults'
                )
              }
            >
              Ruaj parazgjedhjet
            </button>
            <SavedFlash on={flash.defaults} />
          </>
        }
      >
        <div className="grid sm:grid-cols-3 gap-4">
          <label className="block">
            <span className="text-sm font-medium text-slate-700">TVSH e parazgjedhur (%)</span>
            <input
              className={inputCls}
              type="number"
              min="0"
              max="100"
              step="0.5"
              value={form['defaults.taxRate']}
              onChange={set('defaults.taxRate')}
              disabled={!isAdmin}
            />
          </label>
          <label className="block">
            <span className="text-sm font-medium text-slate-700">Afati i pagesës</span>
            <select
              className={inputCls}
              value={form['defaults.paymentTerms']}
              onChange={set('defaults.paymentTerms')}
              disabled={!isAdmin}
            >
              {PAYMENT_TERMS.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-sm font-medium text-slate-700">Formati i faturës</span>
            <input
              className={inputCls}
              value={form['defaults.invoiceFormat']}
              onChange={set('defaults.invoiceFormat')}
              disabled={!isAdmin}
            />
          </label>
        </div>
      </Section>

      {/* ---------- Modulet ---------- */}
      <Section
        title="Modulet"
        description="Zgjidh cilët module duken në anësore (të tjerët fshihen)"
        isAdmin={isAdmin}
        lockedNote
        footer={
          <>
            <button
              className={btnPrimary}
              disabled={busy || !isAdmin}
              onClick={() => save(['modules.enabled'], 'modules')}
            >
              Ruaj modulet
            </button>
            <SavedFlash on={flash.modules} />
          </>
        }
      >
        <div className="space-y-2">
          {MODULE_ITEMS.map((m) => (
            <label
              key={m.id}
              className={`flex items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 cursor-pointer hover:bg-slate-50 ${
                !isAdmin ? 'opacity-60 cursor-not-allowed' : ''
              }`}
            >
              <input
                type="checkbox"
                className="h-4 w-4 rounded accent-indigo-600"
                checked={enabled.has(m.id)}
                onChange={(e) => toggleModule(m.id, e.target.checked)}
                disabled={!isAdmin}
              />
              <Icon name={m.icon} className="h-5 w-5 text-slate-500" />
              <span className="text-sm font-medium text-slate-800">{m.label}</span>
              <span className="ml-auto text-xs text-slate-400">
                {enabled.has(m.id) ? 'Aktiv' : 'Fshirë'}
              </span>
            </label>
          ))}
          <p className="text-xs text-slate-400 pt-1">
            Të gjitha modulet e specifikimit (01–09) janë ndërtuar — zgjidh cilët duan
            të shfaqen këtu.
          </p>
        </div>
      </Section>

      {/* ---------- Përdoruesit ---------- */}
      {isAdmin && (
        <Section
          title="Përdoruesit"
          description="Kush hyn në sistem dhe me çfarë roli"
          footer={<SavedFlash on={flash.users} />}
        >
          <div className="overflow-x-auto -mx-1 px-1">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-slate-400">
                  <th className="py-2 pr-3">Përdoruesi</th>
                  <th className="py-2 pr-3">Emri</th>
                  <th className="py-2 pr-3">Roli</th>
                  <th className="py-2 pr-3">Statusi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => {
                  const self = u.id === user?.id;
                  return (
                    <tr key={u.id}>
                      <td className="py-2.5 pr-3 font-mono text-slate-800">
                        {u.username}
                        {self && (
                          <span className="ml-2 text-xs text-indigo-600 font-sans">ti</span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-600">{u.fullName || '—'}</td>
                      <td className="py-2.5 pr-3">
                        <select
                          className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs bg-white"
                          value={u.role}
                          disabled={self}
                          title={self ? 'Nuk mund të ndryshosh rolin tënd' : ''}
                          onChange={(e) => patchUser(u.id, { role: e.target.value })}
                        >
                          {Object.entries(ROLE_LABELS).map(([v, l]) => (
                            <option key={v} value={v}>{l}</option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 pr-3">
                        <button
                          className={`px-2.5 py-1 rounded-full text-xs font-medium transition ${
                            u.status === 'active'
                              ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                          } ${self ? 'cursor-not-allowed opacity-60' : ''}`}
                          disabled={self}
                          title={self ? 'Nuk mund të çaktivizosh veten' : ''}
                          onClick={() =>
                            patchUser(u.id, {
                              status: u.status === 'active' ? 'inactive' : 'active',
                            })
                          }
                        >
                          {u.status === 'active' ? 'Aktiv' : 'Joaktiv'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Shto përdorues */}
          <div className="mt-4 rounded-xl border border-dashed border-slate-300 p-4">
            <div className="text-sm font-medium text-slate-700 mb-3">➕ Përdorues i ri</div>
            <div className="grid sm:grid-cols-4 gap-3">
              <input
                className={inputCls}
                placeholder="përdoruesi *"
                value={nu.username}
                onChange={(e) => setNu({ ...nu, username: e.target.value })}
              />
              <input
                className={inputCls}
                placeholder="Emri i plotë"
                value={nu.fullName}
                onChange={(e) => setNu({ ...nu, fullName: e.target.value })}
              />
              <input
                className={inputCls}
                type="password"
                placeholder="fjalëkalimi * (6+)"
                value={nu.password}
                onChange={(e) => setNu({ ...nu, password: e.target.value })}
              />
              <div className="flex gap-2">
                <select
                  className={inputCls}
                  value={nu.role}
                  onChange={(e) => setNu({ ...nu, role: e.target.value })}
                >
                  {Object.entries(ROLE_LABELS).map(([v, l]) => (
                    <option key={v} value={v}>{l}</option>
                  ))}
                </select>
                <button className={btnPrimary} onClick={addUser}>
                  Shto
                </button>
              </div>
            </div>
            {nuError && <p className="text-xs text-rose-600 mt-2">{nuError}</p>}
          </div>
        </Section>
      )}

      {/* ---------- Eksporti & historiku ---------- */}
      <Section
        title="Eksporti & historiku"
        description="Kopje rezervë e cilësimeve dhe gjurmja e ndryshimeve"
        footer={
          <>
            <button className={btnGhost} disabled={busy} onClick={exportSettings}>
              ⬇️ Shkarko cilësimet (JSON)
            </button>
            <SavedFlash on={flash.export} />
          </>
        }
      >
        {isAdmin && audit.length > 0 && (
          <ul className="space-y-1.5 max-h-44 overflow-y-auto">
            {audit.slice(0, 12).map((a) => (
              <li key={a.id} className="text-xs text-slate-600 flex gap-2 flex-wrap">
                <span className="text-slate-400 font-mono shrink-0">{a.createdAt}</span>
                <span className="font-medium">{a.key}</span>
                <span className="text-slate-400">({a.username})</span>
              </li>
            ))}
          </ul>
        )}
        {isAdmin && audit.length === 0 && (
          <p className="text-sm text-slate-400">Ende pa ndryshime të regjistruara.</p>
        )}
        {!isAdmin && (
          <p className="text-sm text-slate-400">
            Historiku i ndryshimeve shfaqet vetëm për administratorin.
          </p>
        )}
      </Section>

      {/* ---------- Sistemi ---------- */}
      <Section
        title="Sistemi"
        description="Versioni, rrjeti dhe përditësimet — kontrollohet automatikisht sa hapet faqja"
        footer={
          <>
            <button className={btnGhost} disabled={updBusy} onClick={checkUpdate}>
              {updBusy ? 'Duke kontrolluar…' : '🔄 Kontrollo përditësim sërish'}
            </button>
            <SavedFlash on={flash.system} />
          </>
        }
      >
        <dl className="divide-y divide-slate-100 text-sm">
          {[
            ['Versioni', health ? `v${health.version}` : '…'],
            ['Serveri', health?.ok ? 'Online ✅' : '…'],
            ['Hosti', net?.hostname || '…'],
            ['Porti', net?.port ?? '…'],
            ['IP lokale', net?.lan?.url || '—'],
            ['Tailscale', net?.tailscale?.url || 'jo aktiv'],
            ['Përdoruesi', user ? `${user.username} (${ROLE_LABELS[user.role] || user.role})` : '—'],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 py-2">
              <dt className="text-slate-500 shrink-0">{k}</dt>
              <dd className="font-mono text-slate-800 text-right truncate">{v}</dd>
            </div>
          ))}
        </dl>

        {upd && (
          <div
            className={`mt-3 rounded-xl px-4 py-3 text-sm ${
              upd.updateAvailable
                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                : upd.error
                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                {upd.error
                  ? upd.error
                  : upd.updateAvailable
                  ? `⬇️ Ka version të ri: v${upd.latest} (ti ke v${upd.current})`
                  : `Je në versionin më të ri (v${upd.current}). ✅`}
              </span>
              {upd.releaseUrl && !upd.error && (
                <a
                  href={upd.releaseUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="underline shrink-0"
                >
                  Shiko ndryshimet
                </a>
              )}
            </div>
            {upd.updateAvailable && (
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <button
                  onClick={installUpdate}
                  disabled={instPhase === 'installing'}
                  className="bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-medium px-3.5 py-1.5 rounded-lg text-sm transition"
                >
                  {instPhase === 'installing'
                    ? '⏳ Duke u instaluar… programi do të hapet vetë'
                    : '⬇️ Instalo me një klik'}
                </button>
                {instPhase === 'error' && (
                  <span className="text-rose-600 text-xs">{instError}</span>
                )}
              </div>
            )}
          </div>
        )}
        {!upd && (
          <p className="mt-3 text-xs text-slate-400">Duke kontrolluar përditësimin…</p>
        )}
      </Section>

      {/* ---------- Sesion ---------- */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="font-semibold text-slate-900 mb-1">Sesion</h3>
        <p className="text-sm text-slate-500 mb-3">
          Hyrja: {user?.fullName || user?.username} · roli{' '}
          <span className="capitalize">{ROLE_LABELS[user?.role] || user?.role}</span>
        </p>
        <button
          onClick={logout}
          className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-medium transition"
        >
          Dil nga sistemi
        </button>
      </div>
    </div>
  );
}
