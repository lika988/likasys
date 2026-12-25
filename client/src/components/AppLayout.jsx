import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useEffect, useState, useRef, Suspense, useMemo } from 'react';
import { useAuth } from '../auth.jsx';
import { MODULES } from '../modules.js';
import { api } from '../api.js';
import Icon from './Icon.jsx';

const NAV = [
  { to: '/', label: 'Kryefaqja', icon: 'home', end: true, group: 'Kryesore' },
  { to: '/clients', label: 'Klientët', icon: 'users', mod: 'clients', group: 'Shitja' },
  { to: '/offers', label: 'Ofertat', icon: 'tag', mod: 'offers', group: 'Shitja' },
  { to: '/invoices', label: 'Faturat', icon: 'file', mod: 'invoices', group: 'Shitja' },
  { to: '/inventory', label: 'Inventari', icon: 'box', mod: 'inventory', group: 'Stoku' },
  { to: '/suppliers', label: 'Furnitorët', icon: 'box', mod: 'inventory', group: 'Stoku' },
  { to: '/service', label: 'Shërbimi', icon: 'wrench', mod: 'service', group: 'Shërbimi' },
  { to: '/reports', label: 'Raporti', icon: 'grid', mod: 'invoices', group: 'Menaxhimi' },
  { to: '/expenses', label: 'Shpenzimet', icon: 'wallet', mod: 'expenses', group: 'Menaxhimi' },
  { to: '/staff', label: 'Stafi', icon: 'user', mod: 'staff', group: 'Menaxhimi' },
  { to: '/calendar', label: 'Kalendari', icon: 'calendar', mod: 'calendar', group: 'Menaxhimi' },
  { to: '/network', label: 'Rrjeti', icon: 'wifi', mobile: false, group: 'Sistemi' },
  { to: '/settings', label: 'Cilësimet', icon: 'sliders', group: 'Sistemi' },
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
  '/suppliers': 'Furnitorët',
  '/reports': 'Raporti i fitimit',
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
  `group relative flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition ${
    isActive
      ? 'bg-indigo-50 text-indigo-700'
      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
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

  // Statusi i serverit — poll çdo20 sekonda + ndryshimet e të dhënave (dataVersion)
  const [dataNotice, setDataNotice] = useState(false);
  const lastDataVersion = useRef(null);
  useEffect(() => {
    let alive = true;
    const ping = () =>
      api('/api/system/health')
        .then((d) => {
          if (!alive) return;
          setOnline(true);
          setServerVersion(d.version);
          const v = Number(d.dataVersion) || 0;
          if (lastDataVersion.current === null) {
            lastDataVersion.current = v;
          } else if (v !== lastDataVersion.current) {
            lastDataVersion.current = v;
            setDataNotice(true); // dikush tjetër ndryshoi të dhënat → njoftim
          }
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

  // Progresi i shkarkimit gjatë instalimit (poll sa herë "installing")
  const [dlProgress, setDlProgress] = useState(null);
  useEffect(() => {
    if (updatePhase !== 'installing') return;
    let alive = true;
    const tick = () =>
      api('/api/system/update/progress')
        .then((d) => alive && setDlProgress(d))
        .catch(() => {});
    tick();
    const id = setInterval(tick, 1000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [updatePhase]);

  const installUpdate = async () => {
    setUpdatePhase('installing');
    setUpdateError(null);
    setDlProgress(null);
    try {
      await api('/api/system/update/install', { method: 'POST' });
      // Instaluesi niset pas ~0.6s dhe ndalon serverin — dritara e re hapet vetë.
    } catch (e) {
      setUpdatePhase('error');
      setUpdateError(e.message);
    }
  };

  /* ---------- Kërkimi global (Ctrl+K) ---------- */
  const navigate = useNavigate();
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQ, setSearchQ] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searchBusy, setSearchBusy] = useState(false);
  const searchInputRef = useRef(null);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
      if (e.key === 'Escape') setSearchOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (searchOpen) {
      setSearchQ('');
      setSearchResults([]);
      setTimeout(() => searchInputRef.current?.focus(), 30);
    }
  }, [searchOpen]);

  useEffect(() => {
    const q = searchQ.trim();
    if (q.length < 2) {
      setSearchResults([]);
      return;
    }
    let alive = true;
    setSearchBusy(true);
    const t = setTimeout(() => {
      Promise.all([
        api(`/api/clients?search=${encodeURIComponent(q)}&per_page=4`).catch(() => null),
        api(`/api/products?search=${encodeURIComponent(q)}&per_page=4`).catch(() => null),
        api(`/api/invoices?search=${encodeURIComponent(q)}&per_page=4`).catch(() => null),
        api(`/api/offers?search=${encodeURIComponent(q)}&per_page=4`).catch(() => null),
      ])
        .then(([c, p, i, o]) => {
          if (!alive) return;
          const out = [];
          for (const x of c?.items || [])
            out.push({ type: 'Klient', label: x.name, sub: x.phones?.[0] || '', to: `/clients/${x.id}` });
          for (const x of p?.items || [])
            out.push({
              type: 'Produkt',
              label: x.name,
              sub: x.model || x.imei || x.serialNumber || '',
              to: `/inventory/products/${x.id}`,
            });
          for (const x of i?.items || [])
            out.push({ type: 'Faturë', label: x.number || x.invoiceNumber, sub: x.clientName || '', to: `/invoices/${x.id}` });
          for (const x of o?.items || [])
            out.push({ type: 'Ofertë', label: x.offerNumber, sub: x.clientName || '', to: `/offers/${x.id}` });
          setSearchResults(out.slice(0, 10));
          setSearchBusy(false);
        })
        .catch(() => alive && setSearchBusy(false));
    }, 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [searchQ]);

  const goResult = (r) => {
    setSearchOpen(false);
    navigate(r.to);
  };

  useEffect(() => {
    setTitle(titleFor(location.pathname));
  }, [location.pathname]);

  const initial = (user?.fullName || user?.username || '?').slice(0, 1).toUpperCase();

  // Filtro artikujt sipas moduleve të aktive (Cilësimet → Modulet)
  const visibleNav = NAV.filter(
    (item) => !item.mod || !enabledMods || enabledMods.has(item.mod)
  );
  // Grupet për shiritin anësor (renditja e NAV-it ruhet)
  const navGroups = useMemo(() => {
    const groups = [];
    for (const item of visibleNav) {
      const last = groups[groups.length - 1];
      if (last && last.label === item.group) last.items.push(item);
      else groups.push({ label: item.group, items: [item] });
    }
    return groups;
  }, [visibleNav]);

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

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-4">
          {navGroups.map((g) => (
            <div key={g.label}>
              <div className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {g.label}
              </div>
              <div className="space-y-0.5">
                {g.items.map((item) => (
                  <NavLink key={item.to} to={item.to} end={item.end} className={desktopLinkClass}>
                    <Icon name={item.icon} className="h-[18px] w-[18px] shrink-0" />
                    <span className="truncate">{item.label}</span>
                    {item.to === '/settings' && update && !updateDismissed && (
                      <span
                        className="ml-auto w-2 h-2 rounded-full bg-amber-500"
                        title="Ka përditësim të ri — shiko te Cilësimet"
                      />
                    )}
                  </NavLink>
                ))}
              </div>
            </div>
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
            <button
              onClick={() => setSearchOpen(true)}
              className="hidden md:inline-flex items-center gap-2 h-8 w-64 rounded-lg border border-slate-200 bg-slate-50 hover:bg-white px-3 text-sm text-slate-400 transition"
              title="Kërko (Ctrl+K)"
            >
              <Icon name="search" className="h-4 w-4" />
              <span className="flex-1 text-left">Kërko…</span>
              <kbd className="text-[11px] font-mono text-slate-400 border border-slate-200 rounded px-1 bg-white">Ctrl K</kbd>
            </button>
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
                  ? dlProgress?.state === 'downloading' && dlProgress.total > 0
                    ? `⏳ Duke shkarkuar… ${Math.round(
                        (dlProgress.received / dlProgress.total) * 100
                      )}%`
                    : dlProgress?.state === 'installing'
                      ? '📦 Duke instaluar… programi do të hapet vetë'
                      : '⏳ Duke përgatitur…'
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
          <Suspense fallback={<div className="py-24 text-center text-sm text-slate-400">Duke ngarkuar…</div>}>
            <Outlet />
          </Suspense>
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

      {/* Njoftim: të dhënat u ndryshuan nga përdorues tjerë (realtime) */}
      {dataNotice && (
        <div className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-40 bg-slate-900 text-white text-sm px-4 py-2.5 rounded-xl shadow-lg flex items-center gap-3">
          <span>🔄 Të dhënat u ndryshuan në server</span>
          <button
            onClick={() => window.location.reload()}
            className="bg-indigo-500 hover:bg-indigo-400 px-2.5 py-1 rounded-lg font-medium"
          >
            Rifresko
          </button>
          <button
            onClick={() => setDataNotice(false)}
            className="text-slate-400 hover:text-white"
            title="Mbyll"
          >
            ✕
          </button>
        </div>
      )}

      {/* Kërkimi global — Ctrl+K */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-start justify-center pt-[12vh] px-4"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 px-4 border-b border-slate-200">
              <Icon name="search" className="h-5 w-5 text-slate-400" />
              <input
                ref={searchInputRef}
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && searchResults[0]) goResult(searchResults[0]);
                }}
                placeholder="Kërko klient, produkt, faturë, ofertë…"
                className="flex-1 py-3.5 text-[15px] outline-none placeholder:text-slate-400"
              />
              <kbd className="text-[10px] text-slate-400 border border-slate-200 rounded px-1.5 py-0.5">
                ESC
              </kbd>
            </div>
            <div className="max-h-72 overflow-y-auto">
              {searchQ.trim().length < 2 && (
                <div className="px-4 py-6 text-sm text-slate-400 text-center">
                  Shkruaj të paktën2 karaktere për të kërkuar
                </div>
              )}
              {searchQ.trim().length >= 2 && searchBusy && !searchResults.length && (
                <div className="px-4 py-6 text-sm text-slate-400 text-center">Duke kërkuar…</div>
              )}
              {searchQ.trim().length >= 2 && !searchBusy && !searchResults.length && (
                <div className="px-4 py-6 text-sm text-slate-400 text-center">Asgjë nuk u gjet</div>
              )}
              {searchResults.map((r, idx) => (
                <button
                  key={`${r.type}-${r.to}`}
                  onClick={() => goResult(r)}
                  className={`w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-indigo-50 transition ${
                    idx === 0 ? 'bg-slate-50' : ''
                  }`}
                >
                  <span className="text-[10px] font-bold uppercase tracking-wide text-indigo-600 bg-indigo-100 px-2 py-1 rounded">
                    {r.type}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-slate-800 truncate">{r.label}</span>
                    {r.sub && <span className="block text-xs text-slate-500 truncate">{r.sub}</span>}
                  </span>
                  <span className="text-slate-300">↵</span>
                </button>
              ))}
            </div>
            <div className="px-4 py-2 border-t border-slate-100 text-[11px] text-slate-400 flex gap-4">
              <span>Ctrl+K = kërkim</span>
              <span>Enter = hap të parin</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
