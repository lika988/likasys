import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../api.js';
import Icon from '../../components/Icon.jsx';
import { TICKET_STATUS, TICKET_BADGE } from './ServicePage.jsx';
import ServiceExtras from './ServiceExtras.jsx';

/** Moduli05 — Profili i reparimit: veprime statusi + print raporti + kthim në faturë. */

const inputCls =
  'w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';

const NEXT = {
  received: 'diagnosed',
  diagnosed: 'in_progress',
  in_progress: 'repaired',
  repaired: 'delivered',
};

export default function ServiceProfilePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [t, setT] = useState(null);
  const [biz, setBiz] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [diag, setDiag] = useState('');
  const [cost, setCost] = useState('');

  async function load() {
    try {
      const d = await api(`/api/service/tickets/${id}`);
      setT(d.ticket);
      setDiag(d.ticket.diagnostics || '');
      setCost(String(d.ticket.cost));
    } catch (e) {
      setError(e.message);
    }
    api('/api/settings').then((d) => setBiz(d.settings)).catch(() => {});
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function patch(body) {
    setBusy(true);
    setError('');
    try {
      const d = await api(`/api/service/tickets/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      setT(d.ticket);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveDiagCost() {
    await patch({ diagnostics: diag, cost: Number(cost) || 0 });
  }

  async function toInvoice() {
    if (!window.confirm('Ta kthejë këtë reparim në faturë?')) return;
    setBusy(true);
    setError('');
    try {
      const res = await api('/api/invoices', {
        method: 'POST',
        body: JSON.stringify({
          clientId: t.clientId,
          items: [{ name: `Reparim: ${t.device} (${t.number})`, price: t.cost, qty: 1 }],
          status: 'issued',
          notes: `Nga reparimi ${t.number}`,
        }),
      });
      navigate(`/invoices/${res.invoice.id}`);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm('Ta fshij këtë reparim?')) return;
    try {
      await api(`/api/service/tickets/${id}`, { method: 'DELETE' });
      navigate('/service', { replace: true });
    } catch (e) {
      setError(e.message);
    }
  }

  if (error && !t) {
    return (
      <div className="text-center py-10 space-y-3">
        <p className="text-rose-600">{error}</p>
        <Link to="/service" className="text-indigo-600 font-medium">← Kthehu</Link>
      </div>
    );
  }
  if (!t) return <div className="text-slate-400 text-sm py-10 text-center">Duke ngarkuar…</div>;

  const next = NEXT[t.status];

  return (
    <div className="space-y-4">
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 no-print">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 no-print">
        <Link to="/service" className="p-2 rounded-lg text-slate-500 hover:bg-slate-100" title="Kthehu">
          <Icon name="arrowLeft" className="h-4 w-4" />
        </Link>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-2xl font-bold text-slate-900 font-mono">{t.number}</h2>
            <span className={`px-2 py-1 rounded-full text-xs font-medium ${TICKET_BADGE[t.status]}`}>
              {TICKET_STATUS[t.status]}
            </span>
            {t.warranty && (
              <span className="px-2 py-1 rounded-full text-xs font-medium bg-purple-50 text-purple-700">
                Garanci
              </span>
            )}
          </div>
          <p className="text-slate-500 mt-0.5 text-sm">
            {t.device} {t.model && `· ${t.model}`} · {t.clientName || 'pa klient'}
          </p>
        </div>
        <button onClick={() => window.print()} className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-medium transition">
          🖨 Printo raportin
        </button>
        {t.status !== 'delivered' && t.cost > 0 && (
          <button onClick={toInvoice} disabled={busy} className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-medium transition">
            🧾 Kthej në faturë
          </button>
        )}
        {next && (
          <button onClick={() => patch({ status: next })} disabled={busy} className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-medium transition">
            → {TICKET_STATUS[next]}
          </button>
        )}
        {t.status !== 'delivered' && (
          <button onClick={remove} className="px-3 py-2.5 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-sm transition" title="Fshij">
            <Icon name="trash" className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Raporti (print) */}
      <ServiceExtras t={t} biz={biz} onChanged={(nt) => setT(nt)} />

      <div className="print-sheet bg-white rounded-2xl border border-slate-200 p-6 max-w-3xl mx-auto space-y-4">
        <div className="flex items-start justify-between border-b-2 border-slate-900 pb-3">
          <div>
            <div className="font-bold text-slate-900">{biz['business.name'] || 'LIKAsys'}</div>
            <div className="text-xs text-slate-500">{biz['business.phone']} {biz['business.address']}</div>
          </div>
          <div className="text-right">
            <div className="font-bold">RAPORT REPARIMI</div>
            <div className="font-mono text-sm">{t.number}</div>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-3 text-sm">
          <div><span className="text-slate-400">Klienti:</span> <b>{t.clientName || '—'}</b></div>
          <div><span className="text-slate-400">Tekniku:</span> <b>{t.technician || '—'}</b></div>
          <div><span className="text-slate-400">Pajisja:</span> <b>{t.device}</b></div>
          <div><span className="text-slate-400">Modeli:</span> <b>{t.model || '—'}</b></div>
          <div><span className="text-slate-400">Seri:</span> <b className="font-mono">{t.serialNumber || '—'}</b></div>
          <div><span className="text-slate-400">Data:</span> <b>{String(t.createdAt).slice(0, 16)}</b></div>
        </div>

        <div className="text-sm">
          <div className="text-slate-400 text-xs uppercase">Problemi</div>
          <p className="text-slate-800 whitespace-pre-wrap">{t.problem || '—'}</p>
        </div>

        <div className="text-sm no-print">
          <div className="text-slate-400 text-xs uppercase mb-1">Diatnostika (redakto)</div>
          <textarea
            className={inputCls}
            rows={3}
            value={diag}
            onChange={(e) => setDiag(e.target.value)}
            placeholder="Shënimet e teknikut…"
          />
        </div>
        <div className="text-sm hidden no-print:flex no-print:gap-3" style={{ display: 'none' }} />

        <div className="grid sm:grid-cols-2 gap-3 text-sm">
          <div>
            <span className="text-slate-400">Statusi:</span>{' '}
            <b>{TICKET_STATUS[t.status]}</b>
          </div>
          <div className="no-print flex items-center gap-2">
            <span className="text-slate-400">Kosti:</span>
            <input
              type="number"
              min="0"
              className="w-28 rounded-lg border border-slate-300 px-2 py-1 text-sm font-mono"
              value={cost}
              onChange={(e) => setCost(e.target.value)}
            />
            <button
              onClick={saveDiagCost}
              disabled={busy}
              className="px-3 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-medium"
            >
              Ruaj
            </button>
          </div>
          <div className="hidden sm:block print:block">
            <span className="text-slate-400">Kosti:</span> <b className="font-mono">{t.cost.toFixed(2)}</b>
          </div>
        </div>

        {t.partsUsed.length > 0 && (
          <div className="text-sm">
            <div className="text-slate-400 text-xs uppercase">Pjesët e përdorura</div>
            <ul className="mt-1">
              {t.partsUsed.map((p, i) => (
                <li key={i} className="flex justify-between border-b border-slate-100 py-1">
                  <span>{p.name}</span>
                  <span className="font-mono">{p.qty} × {Number(p.price || 0).toFixed(2)}</span>
                </li>
              ))}
            </ul>
            {t.partsDeducted && <p className="text-xs text-emerald-600 mt-1">✓ Stoki u zbrit</p>}
          </div>
        )}

        {t.diagnostics && (
          <div className="text-sm">
            <div className="text-slate-400 text-xs uppercase">Diatnostika e ruajtur</div>
            <p className="whitespace-pre-wrap text-slate-800">{t.diagnostics}</p>
          </div>
        )}

        <div className="flex justify-between text-xs text-slate-500 border-t border-dashed border-slate-300 pt-3">
          <span>Krijuar nga: {t.createdBy}</span>
          <span>{t.deliveredAt ? `Dorëzuar: ${String(t.deliveredAt).slice(0, 16)}` : ''}</span>
        </div>
      </div>
    </div>
  );
}
