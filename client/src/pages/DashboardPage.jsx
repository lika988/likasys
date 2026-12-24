import { Link } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useAuth } from '../auth.jsx';
import { api } from '../api.js';

/**
 * Kryefaqja — e thjeshtë me qëllim:
 * butona të mëdhenj për veprimet kryesore + numrat bazë + adresa e telefonit.
 */
export default function DashboardPage() {
  const { user } = useAuth();
  const [net, setNet] = useState(null);
  const [clientCount, setClientCount] = useState(0);
  const [productCount, setProductCount] = useState(0);
  const [notifications, setNotifications] = useState([]);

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
    api('/api/notifications')
      .then((d) => setNotifications(d.items || []))
      .catch(() => {});
  }, []);

  const dateStr = new Date().toLocaleDateString('sq-AL', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const actions = [
    { to: '/clients/new', emoji: '👤', label: 'Klient i ri' },
    { to: '/inventory/products/new', emoji: '📦', label: 'Produkt i ri' },
    { to: '/invoices/new', emoji: '🧾', label: 'Faturë e re' },
    { to: '/offers/new', emoji: '📝', label: 'Ofertë e re' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">
          Mirëseardhe, {user?.fullName || user?.username} 👋
        </h2>
        <p className="text-slate-500 mt-1 capitalize">{dateStr}</p>
      </div>

      {/* Veprimet kryesore — të mëdha dhe të qarta */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {actions.map((a) => (
          <Link
            key={a.to}
            to={a.to}
            className="flex items-center justify-center gap-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-lg font-semibold px-6 py-5 shadow-sm transition"
          >
            <span className="text-2xl">{a.emoji}</span>
            {a.label}
          </Link>
        ))}
      </div>

      {/* Numrat bazë */}
      <div className="grid grid-cols-2 gap-4 max-w-md">
        <Link
          to="/clients"
          className="rounded-2xl bg-white border border-slate-200 p-5 hover:border-indigo-300 transition"
        >
          <div className="text-sm text-slate-500">Klientë</div>
          <div className="mt-1 text-3xl font-bold text-slate-900">{clientCount}</div>
        </Link>
        <Link
          to="/inventory"
          className="rounded-2xl bg-white border border-slate-200 p-5 hover:border-indigo-300 transition"
        >
          <div className="text-sm text-slate-500">Produkte</div>
          <div className="mt-1 text-3xl font-bold text-slate-900">{productCount}</div>
        </Link>
      </div>

      {/* Njoftimet e mençura (moduli08) */}
      {notifications.length > 0 && (
        <div className="rounded-2xl bg-white border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="font-semibold text-slate-900">🔔 Njoftimet</div>
            <Link to="/calendar" className="text-xs text-indigo-600 font-medium hover:underline">
              Shiko kalendarin →
            </Link>
          </div>
          <ul className="space-y-1.5">
            {notifications.slice(0, 5).map((n, i) => (
              <li key={i}>
                <Link
                  to={n.link}
                  className="flex items-start gap-2.5 text-sm text-slate-600 hover:text-indigo-700 rounded-lg px-2 py-1.5 hover:bg-slate-50 transition"
                >
                  <span>{n.icon}</span>
                  <span className="flex-1">{n.text}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Telefoni */}
      {net && (net.lan || net.tailscale) && (
        <div className="rounded-2xl bg-white border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
          <div className="min-w-0">
            <div className="font-semibold text-slate-900">📱 Hyr nga telefoni</div>
            <div className="text-slate-500 text-sm mt-1 break-all">
              Në të njëjtën Wi-Fi: <span className="font-mono text-slate-700">{net.lan?.url || '—'}</span>
              {net.tailscale && (
                <div className="mt-0.5">
                  Nga kudo (Tailscale): <span className="font-mono text-slate-700">{net.tailscale.url}</span>
                </div>
              )}
            </div>
          </div>
          <Link
            to="/network"
            className="shrink-0 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium px-4 py-2.5 rounded-xl text-sm flex items-center gap-2 justify-center transition"
          >
            📲 Shfaq QR
          </Link>
        </div>
      )}
    </div>
  );
}
