import Icon from '../components/Icon.jsx';
import { Link } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useAuth } from '../auth.jsx';
import { api } from '../api.js';

/**
 * Kryefaqja — e thjeshtë me qëllim:
 * butona të mëdhenj për veprimet kryesore + numrat bazë + adresa e telefonit.
 */
const MONTHS_SQ = ['Jan', 'Shk', 'Mar', 'Pri', 'Maj', 'Qer', 'Kor', 'Gsh', 'Sht', 'Tet', 'Nën', 'Dhj'];

export default function DashboardPage() {
  const { user } = useAuth();
  const [net, setNet] = useState(null);
  const [clientCount, setClientCount] = useState(0);
  const [productCount, setProductCount] = useState(0);
  const [notifications, setNotifications] = useState([]);
  const [expenseMonths, setExpenseMonths] = useState(null);
  const [notifPerm, setNotifPerm] = useState(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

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
    api('/api/expenses/summary')
      .then((d) => setExpenseMonths(d.last6Months || []))
      .catch(() => {});
    api('/api/notifications')
      .then((d) => {
        const items = d.items || [];
        setNotifications(items);
        // Njoftime desktop (M016) — vetëm kur lejohet dhe kur ka të reja
        try {
          const prev = Number(localStorage.getItem('likasys.notifCount') || 0);
          if (
            items.length > prev &&
            typeof Notification !== 'undefined' &&
            Notification.permission === 'granted'
          ) {
            new Notification('LIKAsys 🔔', {
              body: items[0]?.text || `Ke ${items.length} njoftime`,
            });
          }
          localStorage.setItem('likasys.notifCount', String(items.length));
        } catch {
          /* shfletues pa Notification */
        }
      })
      .catch(() => {});
  }, []);

  const enableNotifications = async () => {
    if (typeof Notification === 'undefined') return;
    try {
      const p = await Notification.requestPermission();
      setNotifPerm(p);
    } catch {
      /* refuzuar */
    }
  };

  const dateStr = new Date().toLocaleDateString('sq-AL', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const actions = [
    { to: '/invoices/new', label: 'Faturë e re', icon: 'file', primary: true },
    { to: '/offers/new', label: 'Ofertë e re', icon: 'tag' },
    { to: '/clients/new', label: 'Klient i ri', icon: 'users' },
    { to: '/inventory/products/new', label: 'Produkt i ri', icon: 'plus' },
  ];

  return (
    <div className="space-y-6">
      {/* Titulli dhe veprimet kryesore */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="page-title text-2xl">Mirëseardhe, {user?.fullName || user?.username}</h2>
          <p className="page-sub mt-1 capitalize">{dateStr}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {actions.map((a) => (
            <Link key={a.to} to={a.to} className={a.primary ? 'btn btn-primary' : 'btn btn-secondary'}>
              <Icon name={a.icon} className="h-4 w-4" />
              {a.label}
            </Link>
          ))}
        </div>
      </div>

      {/* Grafiku + numrat */}
      <div className="grid gap-4 lg:grid-cols-3">
        {expenseMonths && expenseMonths.length > 0 && (
          <div className="card p-5 lg:col-span-2">
            <div className="flex items-center justify-between">
              <div>
                <div className="card-title">Shpenzimet</div>
                <div className="text-xs text-slate-500 mt-0.5">6 muajt e fundit</div>
              </div>
              <Link to="/expenses" className="link-action">
                Shiko të gjitha <Icon name="chevron" className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="flex items-end gap-3 h-44 mt-6">
              {(() => {
                const max = Math.max(...expenseMonths.map((m) => m.total), 1);
                const last = expenseMonths.length - 1;
                return expenseMonths.map((m, idx) => {
                  const h = m.total > 0 ? Math.max(4, Math.round((m.total / max) * 100)) : 2;
                  const monthIdx = Number(m.ym.slice(5, 7)) - 1;
                  return (
                    <div key={m.ym} className="flex-1 flex flex-col items-center gap-2 min-w-0">
                      <div className="text-[11px] font-medium text-slate-600 tabular-nums h-4">
                        {m.total > 0 ? `${Math.round(m.total)} €` : ''}
                      </div>
                      <div className="w-full flex-1 flex items-end">
                        <div
                          title={`${m.ym}: ${m.total} €`}
                          className={`w-full rounded-md transition ${
                            idx === last ? 'bg-indigo-600' : 'bg-slate-200 hover:bg-slate-300'
                          }`}
                          style={{ height: `${h}%` }}
                        />
                      </div>
                      <div className={`text-[11px] ${idx === last ? 'font-semibold text-slate-900' : 'text-slate-400'}`}>
                        {MONTHS_SQ[monthIdx]}
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          </div>
        )}

        <div className="grid gap-4 content-start">
          <Link to="/clients" className="card p-5 flex items-center justify-between hover:border-slate-300 transition">
            <div>
              <div className="text-sm text-slate-500">Klientë</div>
              <div className="mt-1 text-3xl font-semibold text-slate-900 tabular-nums">{clientCount}</div>
            </div>
            <div className="h-10 w-10 rounded-lg bg-indigo-50 text-indigo-600 grid place-items-center">
              <Icon name="users" className="h-5 w-5" />
            </div>
          </Link>
          <Link to="/inventory" className="card p-5 flex items-center justify-between hover:border-slate-300 transition">
            <div>
              <div className="text-sm text-slate-500">Produkte</div>
              <div className="mt-1 text-3xl font-semibold text-slate-900 tabular-nums">{productCount}</div>
            </div>
            <div className="h-10 w-10 rounded-lg bg-indigo-50 text-indigo-600 grid place-items-center">
              <Icon name="box" className="h-5 w-5" />
            </div>
          </Link>
        </div>
      </div>

      {/* Njoftimet + qasja nga telefoni */}
      <div className="grid gap-4 lg:grid-cols-2">
        {(notifications.length > 0 || notifPerm === 'default') && (
          <div className="card p-5">
            <div className="flex items-center justify-between gap-3">
              <div className="card-title">Njoftimet</div>
              <Link to="/calendar" className="link-action">
                Kalendari <Icon name="chevron" className="h-3.5 w-3.5" />
              </Link>
            </div>
            {notifPerm === 'default' && (
              <button onClick={enableNotifications} className="mt-3 text-xs font-medium text-indigo-600 hover:text-indigo-700">
                Aktivizo njoftimet e kompjuterit
              </button>
            )}
            <ul className="mt-3 divide-y divide-slate-100">
              {notifications.slice(0, 5).map((n, i) => (
                <li key={i}>
                  <Link to={n.link} className="flex items-start gap-3 py-2.5 text-sm text-slate-700 hover:text-indigo-700">
                    <span className="mt-2 h-1.5 w-1.5 rounded-full bg-indigo-500 shrink-0" />
                    <span className="flex-1">{n.text}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}

        {net && (net.lan || net.tailscale) && (
          <div className="card p-5 flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
            <div className="flex items-start gap-3 min-w-0">
              <div className="h-10 w-10 shrink-0 rounded-lg bg-slate-100 text-slate-600 grid place-items-center">
                <Icon name="wifi" className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="card-title">Hyrja nga telefoni</div>
                <div className="text-sm text-slate-500 mt-1 break-all">
                  Në të njëjtën Wi-Fi: <span className="font-mono text-slate-700">{net.lan?.url || '—'}</span>
                </div>
                {net.tailscale && (
                  <div className="text-sm text-slate-500 mt-0.5 break-all">
                    Nga kudo (Tailscale): <span className="font-mono text-slate-700">{net.tailscale.url}</span>
                  </div>
                )}
              </div>
            </div>
            <Link to="/network" className="btn btn-secondary shrink-0">
              <Icon name="qr" className="h-4 w-4" />
              Shfaq QR
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
