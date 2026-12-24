import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useAuth } from '../auth.jsx';
import { MODULES } from '../modules.js';
import { api } from '../api.js';
import Icon from './Icon.jsx';

const NAV = [
  { to: '/', label: 'Kryefaqja', icon: 'home', end: true },
  { to: '/clients', label: 'Klientët', icon: 'users', mod: 'clients' },
  { to: '/inventory', label: 'Inventari', icon: 'box', mod: 'inventory' },
  { to: '/invoices', label: 'Faturat', icon: 'file', mod: 'invoices' },
  { to: '/offers', label: 'Ofertat', icon: 'tag', mod: 'offers' },
  { to: '/service', label: 'Shërbimi', icon: 'wrench', mod: 'service' },
  { to: '/staff', label: 'Stafi', icon: 'user', mod: 'staff' },
  { to: '/expenses', label: 'Shpenzimet', icon: 'wallet', mod: 'expenses' },
  { to: '/calendar', label: 'Kalendari', icon: 'calendar', mod: 'calendar' },
  { to: '/network', label: 'Rrjeti', icon: 'wifi', mobile: false },
  { to: '/settings', label: 'Cilësimet', icon: 'sliders' },
];

const DEFAULT_MODULES = [
  'clients',
  'inventory',
  'offers',
  'invoices',
  'service',
  'staff',
  'expenses',
  'calendar',
];

const TITLES = {
  '/': 'Kryefaqja',
  '/modules': 'Të gjitha modulet',
  '/network': 'Rrjeti & Lidhja',
  '/settings': 'Cilësimet',
  '/clients': 'Klientët',
  '/inventory': 'Inventari',
  '/inventory/products': 'Produktet',
  '/inventory/products/new': 'Produkt i ri',
  '/inventory/categories': 'Kategoritë',
  '/offers': 'Ofertat',
  '/offers/new': 'Ofertë e re',
  '/invoices': 'Faturat',
  '/invoices/new': 'Faturë e re',
  '/service': 'Shërbimi & Reparimet',
  '/returns': 'Kthimet',
  '/staff': 'Stafi',
  '/expenses': 'Shpenzimet',
  '/calendar': 'Kalendari',
};

function titleFor(pathname) {
  if (pathname.startsWith('/modules/')) {
    const m = MODULES.find((x) => `/modules/${x.slug}` === pathname);
    return m ? `${m.id}. ${m.name}` : 'Moduli';
  }
  if (pathname === '/clients/new') return 'Klient i ri';
  if (/^\/clients\/\d+\/edit$/.test(pathname)) return 'Ndrysho klientin';
  if (/^\/clients\/\d+$/.test(pathname)) return 'Profili i klientit';
  if (/^\/inventory\/products\/\d+\/edit$/.test(pathname)) return 'Ndrysho produktin';
  if (/^\/inventory\/products\/\d+$/.test(pathname)) return 'Profili i produktit';
  if (/^\/offers\/\d+\/edit$/.test(pathname)) return 'Ndrysho ofertën';
  if (/^\/offers\/\d+$/.test(pathname)) return 'Profili i ofertës';
  if (/^\/invoices\/\d+$/.test(pathname)) return 'Profili i faturës';
  if (/^\/service\/\d+$/.test(pathname)) return 'Raporti i reparimit';
  if (/^\/staff\/\d+$/.test(pathname)) return 'Profili i stafit';
  return TITLES[pathname] || 'LIKAsys';
}

const desktopLinkClass = ({ isActive }) =>
  `flex items-center gap-3 px-3 py-2.5 rounded-xl text-[15px] font-medium transition ${
    isActive
      ? 'bg-indigo-600 text-white shadow-sm'
      : 'text-slate-700 hover:bg-slate-100'
  }`;

const mobileLinkClass = ({ isActive }) =>
  `flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium transition ${
    isActive ? 'text-indigo-600' : 'text-slate-500'
  }`;

export default function AppLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [online, setOnline] = useState(false);
  const [serverVersion, setServerVersion] = useState(null);
  const [title, setTitle] = useState('Kryefaqja');
  // Modulet e dukshme (nga Cilësimet → modulet); null = ende pa u lexuar
  const [enabledMods, setEnabledMods] = useState(null);

  useEffect(() => {
    let alive = true;
    api('/api/settings')
      .then((d) => {
        if (!alive) return;
        const csv = String(d?.settings?.['modules.enabled'] || '');
        setEnabledMods(new Set(csv.split(',').map((s) => s.trim()).filter(Boolean)));
      })
      .catch(() => alive && setEnabledMods(new Set(DEFAULT_MODULES)));
    return () => {
      alive = false;
    };
  }, []);

  // Përditësimi nga GitHub: versioni i ri shfaqet si banner me "një klik"
  const [update, setUpdate] = useState(null);
  const [updatePhase, setUpdatePhase] = useState('idle'); // idle | installing | error
  const [updateError, setUpdateError] = useState(null);
  const [updateDismissed, setUpdateDismissed] = useState(false);

  // Statusi i serverit — poll çdo 20 sekonda
  useEffect(() => {
    let alive = true;
    const ping = () =>
      api('/api/system/health')
        .then((d) => {
          if (!alive) return;
          setOnline(true);
          setServerVersion(d.version);
        })
        .catch(() => alive && setOnline(false));
    ping();
    const id = setInterval(ping, 20000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  // Kontrollo përditësimin në hapje + çdo 6 orë
  useEffect(() => {
    let alive = true;
    const check = () =>
      api('/api/system/update/check')
        .then((d) => alive && d.updateAvailable && setUpdate(d))
        .catch(() => {});
    check();
    const id = setInterval(check, 6 * 60 * 60 * 1000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  const installUpdate = async () => {
    setUpdatePhase('installing');
    setUpdateError(null);
    try {
      await api('/api/system/update/install', { method: 'POST' });
      // Instaluesi niset pas ~0.6s dhe ndalon serverin — dritara e re hapet vetë.
    } catch (e) {
      setUpdatePhase('error');
      setUpdateError(e.message);
    }
  };

  useEffect(() => {
    setTitle(titleFor(location.pathname));
  }, [location.pathname]);

  const initial = (user?.fullName || user?.username || '?').slice(0, 1).toUpperCase();

  // Filtro artikujt sipas moduleve të aktive (Cilësimet → Modulet)
  const visibleNav = NAV.filter(
    (item) => !item.mod || !enabledMods || enabledMods.has(item.mod)
  );

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Sidebar — desktop */}
      <aside className="hidden lg:flex fixed inset-y-0 left-0 w-64 flex-col bg-white border-r border-slate-200 z-30">
        <div className="flex items-center gap-3 h-16 px-5 border-b border-slate-100">
          <img src="/logo.png" alt="" className="w-9 h-9 rounded-xl" />
          <div className="min-w-0">
            <div className="font-bold text-slate-900 leading-tight">LIKAsys</div>
            <div className="text-[11px] text-slate-500">
              v{serverVersion || '…'} · server lokal
            </div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {visibleNav.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={desktopLinkClass}>
              <Icon name={item.icon} className="h-5 w-5" />
              <span>{item.label}</span>
              {item.to === '/settings' && update && !updateDismissed && (
                <span
                  className="ml-auto w-2.5 h-2.5 rounded-full bg-amber-500 ring-2 ring-amber-100"
                  title="Ka përditësim të ri — shiko te Cilësimet"
                />
              )}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-slate-100 p-4 flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-indigo-600 text-white grid place-items-center text-sm font-bold shrink-0">
            {initial}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-medium text-slate-800 truncate">
              {user?.fullName || user?.username}
            </div>
            <div className="text-[11px] text-slate-500 capitalize">{user?.role}</div>
          </div>
          <button
            onClick={logout}
            title="Dil"
            className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
          >
            <Icon name="logout" className="h-4 w-4" />
          </button>
        </div>
      </aside>

      {/* Përmbajtja */}
      <div className="lg:pl-64 flex flex-col min-h-screen">
        <header className="sticky top-0 z-20 h-14 bg-white/95 backdrop-blur border-b border-slate-200 flex items-center justify-between gap-3 px-4">
          <div className="flex items-center gap-2 min-w-0 lg:hidden">
            <img src="/logo.png" alt="" className="w-7 h-7 rounded-lg" />
            <span className="font-semibold text-slate-900 text-sm truncate">{title}</span>
          </div>
          <h1 className="hidden lg:block text-lg font-semibold text-slate-900">{title}</h1>
          <div className="flex items-center gap-3 shrink-0">
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full ${
                online ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  online ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'
                }`}
              />
              {online ? 'Server online' : 'Duke u lidhur…'}
            </span>
            <button
              onClick={logout}
              className="lg:hidden p-2 rounded-lg text-slate-500 hover:bg-slate-100"
              title="Dil"
            >
              <Icon name="logout" className="h-4.5 w-4.5" />
            </button>
          </div>
        </header>

        {/* Banner i përditësimit — një klik instalon versionin e ri */}
        {update && !updateDismissed && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="text-amber-800">
              🔄 Përditësim i ri disponueshëm:{' '}
              <b>v{update.latest}</b>
              {serverVersion && (
                <span className="text-amber-600"> (ti ke v{serverVersion})</span>
              )}
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={installUpdate}
                disabled={updatePhase === 'installing'}
                className="inline-flex items-center gap-1.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-medium px-3 py-1.5 rounded-lg transition"
              >
                {updatePhase === 'installing'
                  ? '⏳ Duke u instaluar… programi do të hapet vetë'
                  : '⬇️ Instalo me një klik'}
              </button>
              {updatePhase === 'error' && (
                <span className="text-red-600 text-xs">{updateError}</span>
              )}
              {updatePhase !== 'installing' && (
                <button
                  onClick={() => setUpdateDismissed(true)}
                  className="text-amber-700 hover:text-amber-900 px-2 py-1.5"
                >
                  Më vonë
                </button>
              )}
            </div>
          </div>
        )}

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 py-6 pb-24 lg:pb-8">
          <Outlet />
        </main>
      </div>

      {/* Navigimi poshtë — telefon (5 artikuj maks.) */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-20 bg-white border-t border-slate-200 flex overflow-x-auto"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        {visibleNav.filter((item) => item.mobile !== false).map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={`flex-1 shrink-0 min-w-[64px] px-1 ${mobileLinkClass}`}
          >
            <Icon name={item.icon} className="h-5 w-5 mx-auto" />
            <span className="truncate block">{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
