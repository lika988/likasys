import { useEffect, useState } from 'react';
import { useAuth } from '../auth.jsx';
import { api } from '../api.js';
import CopyButton from '../components/CopyButton.jsx';

function Field({ label, ...props }) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-slate-700">{label}</span>
      <input
        {...props}
        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
      />
    </label>
  );
}

export default function LoginPage() {
  const { login, setup } = useAuth();
  const [needsSetup, setNeedsSetup] = useState(null);
  const [net, setNet] = useState(null);
  const [form, setForm] = useState({
    fullName: '',
    username: '',
    password: '',
    confirm: '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api('/api/auth/status')
      .then((d) => setNeedsSetup(d.needsSetup))
      .catch(() => setNeedsSetup(false));
    api('/api/system/network')
      .then(setNet)
      .catch(() => {});
  }, []);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function onSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (needsSetup) {
        if (!form.fullName.trim()) throw new Error('Shkruaj emrin e plotë');
        if (form.username.trim().length < 3)
          throw new Error('Përdoruesi duhet të ketë të paktën 3 karaktere');
        if (form.password.length < 6)
          throw new Error('Fjalëkalimi duhet të ketë të paktën 6 karaktere');
        if (form.password !== form.confirm)
          throw new Error('Fjalëkalimet nuk përputhen');
        await setup(form);
      } else {
        await login(form.username, form.password);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-indigo-700 via-violet-700 to-slate-900 p-4">
      <div className="w-full max-w-md">
        {/* Krye */}
        <div className="text-center mb-6 text-white">
          <img
            src="/logo.png"
            className="w-14 h-14 rounded-2xl mx-auto shadow-lg"
            alt="LIKAsys"
          />
          <h1 className="text-2xl font-bold mt-3">LIKAsys</h1>
          <p className="text-indigo-200 text-sm">
            Sistem menaxhimi biznesi · server lokal
          </p>
        </div>

        {/* Kartë hyrjes */}
        <div className="bg-white rounded-2xl shadow-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-slate-900">
              {needsSetup ? 'Konfigurimi inicial' : 'Hyrje në sistem'}
            </h2>
            <span className="text-[11px] px-2 py-1 rounded-full bg-indigo-50 text-indigo-600 font-medium">
              {needsSetup === null ? '…' : needsSetup ? 'Admin i parë' : 'Likasys'}
            </span>
          </div>

          {needsSetup === null ? (
            <div className="py-8 text-center text-slate-400 text-sm">
              Duke verifikuar…
            </div>
          ) : (
            <form onSubmit={onSubmit} className="space-y-3">
              {needsSetup && (
                <Field
                  label="Emri i plotë"
                  value={form.fullName}
                  onChange={set('fullName')}
                  placeholder="p.sh. Arben Hoxha"
                  autoComplete="name"
                />
              )}
              <Field
                label="Përdoruesi"
                value={form.username}
                onChange={set('username')}
                placeholder="admin"
                autoComplete="username"
                autoCapitalize="none"
              />
              <Field
                label="Fjalëkalimi"
                type="password"
                value={form.password}
                onChange={set('password')}
                placeholder="••••••••"
                autoComplete={needsSetup ? 'new-password' : 'current-password'}
              />
              {needsSetup && (
                <Field
                  label="Konfirmo fjalëkalimin"
                  type="password"
                  value={form.confirm}
                  onChange={set('confirm')}
                  placeholder="••••••••"
                  autoComplete="new-password"
                />
              )}

              {error && (
                <div className="text-sm text-rose-600 bg-rose-50 border border-rose-100 rounded-lg px-3 py-2">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-medium rounded-lg py-2.5 transition"
              >
                {busy
                  ? 'Duke u lidhur…'
                  : needsSetup
                    ? 'Krijo administratorin'
                    : 'Hyr'}
              </button>
            </form>
          )}

          {/* Hint për telefon */}
          {net?.lan && (
            <div className="mt-5 pt-4 border-t border-slate-100">
              <div className="text-[11px] uppercase tracking-wide text-slate-400 font-semibold mb-1">
                Hyrje nga telefoni (rrjeti lokal)
              </div>
              <div className="flex items-center gap-2 justify-between bg-slate-50 rounded-lg px-3 py-2">
                <span className="font-mono text-sm text-slate-700 truncate">
                  {net.lan.url}
                </span>
                <CopyButton text={net.lan.url} />
              </div>
            </div>
          )}
        </div>

        <p className="text-center text-indigo-200/80 text-xs mt-4">
          Qasje nga jashtë shtëpisë me Tailscale — te faqja Rrjeti
        </p>
      </div>
    </div>
  );
}
