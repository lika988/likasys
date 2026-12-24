import { Link } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useAuth } from '../auth.jsx';
import { MODULES } from '../modules.js';
import ModuleCard from '../components/ModuleCard.jsx';
import Icon from '../components/Icon.jsx';
import { api } from '../api.js';

export default function DashboardPage() {
  const { user } = useAuth();
  const [net, setNet] = useState(null);
  const [clientCount, setClientCount] = useState(0);
  const [productCount, setProductCount] = useState(0);

  useEffect(() => {
    api('/api/system/network')
      .then(setNet)
      .catch(() => {});
    api('/api/clients?per_page=1')
      .then((d) => setClientCount(d.total))
      .catch(() => {});
    api('/api/products?per_page=1')
      .then((d) => setProductCount(d.total))
      .catch(() => {});
  }, []);

  const dateStr = new Date().toLocaleDateString('sq-AL', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const kpis = [
    { label: 'Klientë', value: String(clientCount), icon: 'users' },
    { label: 'Produkte', value: String(productCount), icon: 'box' },
    { label: 'Fatura', value: '0', icon: 'file' },
    { label: 'Shpenzime', value: '0', icon: 'wallet' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">
          Mirëseardhe, {user?.fullName || user?.username} 👋
        </h2>
        <p className="text-slate-500 mt-1 capitalize">{dateStr}</p>
      </div>

      {/* KPI */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((k) => (
          <div key={k.label} className="rounded-xl bg-white border border-slate-200 p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-500">{k.label}</span>
              <span className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 grid place-items-center">
                <Icon name={k.icon} className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-2 text-3xl font-bold text-slate-900">{k.value}</div>
            <div className="text-xs text-slate-400 mt-1">pas ndërtimit të moduleve</div>
          </div>
        ))}
      </div>

      {/* Banner rrjeti */}
      {net && (
        <div className="rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white p-5 flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
          <div className="min-w-0">
            <div className="font-semibold">Serveri është online ✅</div>
            <div className="text-indigo-100 text-sm mt-1 break-all">
              Hyr nga telefoni në të njëjtën Wi-Fi:{' '}
              <span className="font-mono">{net.lan?.url || '—'}</span>
              {net.tailscale && (
                <>
                  {' · '}Tailscale: <span className="font-mono">{net.tailscale.url}</span>
                </>
              )}
            </div>
          </div>
          <Link
            to="/network"
            className="shrink-0 bg-white/15 hover:bg-white/25 transition px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 justify-center"
          >
            <Icon name="qr" className="h-4 w-4" /> Shfaq QR & adresat
          </Link>
        </div>
      )}

      {/* Modulet */}
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-slate-900">Modulet</h3>
        <Link
          to="/modules"
          className="text-sm text-indigo-600 hover:text-indigo-700 font-medium"
        >
          Shiko të gjitha →
        </Link>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {MODULES.slice(0, 6).map((m) => (
          <ModuleCard key={m.slug} module={m} />
        ))}
      </div>
    </div>
  );
}
