import { useEffect, useState } from 'react';
import { useAuth } from '../auth.jsx';
import { api } from '../api.js';
import Icon from '../components/Icon.jsx';

export default function SettingsPage() {
  const { user, logout } = useAuth();
  const [health, setHealth] = useState(null);
  const [net, setNet] = useState(null);

  useEffect(() => {
    api('/api/system/health')
      .then(setHealth)
      .catch(() => {});
    api('/api/system/network')
      .then(setNet)
      .catch(() => {});
  }, []);

  const rows = [
    ['Versioni', health ? `v${health.version}` : '…'],
    ['Serveri', health?.ok ? 'Online ✅' : '…'],
    ['Hosti', net?.hostname || '…'],
    ['Porti', net?.port ?? '…'],
    ['IP lokale', net?.lan?.url || '—'],
    ['Tailscale', net?.tailscale?.url || 'jo aktiv'],
    [
      'Përdoruesi',
      user ? `${user.username} (${user.role})` : '—',
    ],
  ];

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Cilësimet</h2>
        <p className="text-slate-500 mt-1">
          Moduli 09 — <span className="font-mono text-sm">SystemSettingsPanel</span>
        </p>
      </div>

      {/* Njoftim ndërtimi */}
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 flex gap-2">
        <Icon name="alert" className="h-5 w-5 shrink-0 mt-0.5" />
        <div>
          <strong>Në ndërtim.</strong> Këtu do të vijnë: profili i biznesit, rolet & lejet,
          togglet e moduleve, branding, automatizimet dhe integrimet — sipas specifikimit
          (moduli 09).
        </div>
      </div>

      {/* Info sistemi */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="font-semibold text-slate-900 mb-3">Sistemi (info aktuale)</h3>
        <dl className="divide-y divide-slate-100 text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 py-2">
              <dt className="text-slate-500 shrink-0">{k}</dt>
              <dd className="font-mono text-slate-800 text-right truncate">{v}</dd>
            </div>
          ))}
        </dl>
      </div>

      {/* Sesion */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="font-semibold text-slate-900 mb-1">Sesion</h3>
        <p className="text-sm text-slate-500 mb-3">
          Hyrja: {user?.fullName || user?.username} · roli{' '}
          <span className="capitalize">{user?.role}</span>
        </p>
        <button
          onClick={logout}
          className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-medium transition"
        >
          Dil nga sistemi
        </button>
      </div>
    </div>
  );
}
