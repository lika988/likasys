import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../api.js';
import Icon from '../../components/Icon.jsx';
import { ROLE_LABELS } from './StaffPage.jsx';

/** Moduli06 — Profili i stafit: info + pagesat + kartë e printueshme. */

const PAY_TYPE = { per_job: 'Punë', per_day: 'Ditë', monthly: 'Mujor' };
const PAY_STATUS = { paid: 'Paguar', unpaid: 'Papaguar', pending: 'Në pritje' };
const PAY_BADGE = {
  paid: 'bg-emerald-50 text-emerald-700',
  unpaid: 'bg-rose-50 text-rose-700',
  pending: 'bg-amber-50 text-amber-700',
};

const inputCls =
  'w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';

export default function StaffProfilePage() {
  const { id } = useParams();
  const [s, setS] = useState(null);
  const [payments, setPayments] = useState([]);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [np, setNp] = useState({ type: 'per_job', amount: '', payDate: '', status: 'paid', jobRef: '', notes: '' });

  async function load() {
    try {
      const d = await api(`/api/staff?search=`); // lista e plotë — gjej id-në
      const found = (d.items || []).find((x) => x.id === Number(id));
      if (!found) throw new Error('Stafi nuk u gjet');
      setS(found);
    } catch (e) {
      setError(e.message);
    }
    api(`/api/staff/payments?staff_id=${id}`)
      .then((d) => setPayments(d.items))
      .catch(() => {});
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function addPayment() {
    if (!(Number(np.amount) > 0)) {
      setMsg('Shuma duhet të jetë > 0.');
      return;
    }
    setMsg('');
    try {
      await api('/api/staff/payments', {
        method: 'POST',
        body: JSON.stringify({ staffId: Number(id), ...np, amount: Number(np.amount) }),
      });
      setNp({ ...np, amount: '', jobRef: '', notes: '' });
      api(`/api/staff/payments?staff_id=${id}`).then((d) => setPayments(d.items)).catch(() => {});
    } catch (e) {
      setMsg(e.message);
    }
  }

  async function payStatus(p, status) {
    try {
      await api(`/api/staff/payments/${p.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      api(`/api/staff/payments?staff_id=${id}`).then((d) => setPayments(d.items)).catch(() => {});
    } catch (e) {
      setMsg(e.message);
    }
  }

  if (error && !s) {
    return (
      <div className="text-center py-10 space-y-3">
        <p className="text-rose-600">{error}</p>
        <Link to="/staff" className="text-indigo-600 font-medium">← Kthehu</Link>
      </div>
    );
  }
  if (!s) return <div className="text-slate-400 text-sm py-10 text-center">Duke ngarkuar…</div>;

  const totalPaid = payments.filter((p) => p.status === 'paid').reduce((a, p) => a + p.amount, 0);
  const totalPending = payments.filter((p) => p.status !== 'paid').reduce((a, p) => a + p.amount, 0);

  return (
    <div className="space-y-4 max-w-3xl">
      {msg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 no-print">{msg}</div>
      )}

      <div className="flex flex-wrap items-center gap-3 no-print">
        <Link to="/staff" className="p-2 rounded-lg text-slate-500 hover:bg-slate-100" title="Kthehu">
          <Icon name="arrowLeft" className="h-4 w-4" />
        </Link>
        <div className="flex-1">
          <h2 className="text-2xl font-bold text-slate-900">{s.fullName}</h2>
          <p className="text-slate-500 mt-0.5 text-sm">{ROLE_LABELS[s.role]} · {s.phone}</p>
        </div>
        <button onClick={() => window.print()} className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-medium transition">
          🖨 Printo kartën
        </button>
      </div>

      {/* Karta (print) */}
      <div className="print-sheet bg-white rounded-2xl border border-slate-200 p-6">
        <div className="flex items-center gap-4 border-b border-slate-200 pb-4">
          <div className="w-14 h-14 rounded-full bg-indigo-600 text-white grid place-items-center text-xl font-bold">
            {s.fullName.slice(0, 1)}
          </div>
          <div>
            <div className="font-bold text-slate-900 text-lg">{s.fullName}</div>
            <div className="text-sm text-slate-500">{ROLE_LABELS[s.role]}</div>
          </div>
          <div className="ml-auto text-right text-sm text-slate-600">
            <div className="font-mono">{s.phone}</div>
            {s.location && <div>{s.location}</div>}
          </div>
        </div>
        {s.note && <p className="text-sm text-slate-600 mt-3">{s.note}</p>}
        <div className="grid grid-cols-2 gap-4 mt-4 text-sm">
          <div className="rounded-xl bg-slate-50 p-3">
            <div className="text-xs text-slate-400 uppercase">Gjithsej paguar</div>
            <div className="font-mono font-bold text-emerald-700">{totalPaid.toFixed(2)}</div>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <div className="text-xs text-slate-400 uppercase">Në pritje</div>
            <div className="font-mono font-bold text-amber-700">{totalPending.toFixed(2)}</div>
          </div>
        </div>
      </div>

      {/* Shto pagesë */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 no-print">
        <h3 className="font-semibold text-slate-900 mb-3">Shto pagesë</h3>
        <div className="grid sm:grid-cols-5 gap-3">
          <select className={inputCls} value={np.type} onChange={(e) => setNp({ ...np, type: e.target.value })}>
            {Object.entries(PAY_TYPE).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <input className={inputCls} type="number" min="0" placeholder="Shuma *" value={np.amount} onChange={(e) => setNp({ ...np, amount: e.target.value })} />
          <input className={inputCls} type="date" value={np.payDate} onChange={(e) => setNp({ ...np, payDate: e.target.value })} />
          <select className={inputCls} value={np.status} onChange={(e) => setNp({ ...np, status: e.target.value })}>
            {Object.entries(PAY_STATUS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <button onClick={addPayment} className="px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium transition">
            Shto
          </button>
          <input className={inputCls + ' sm:col-span-2'} placeholder="Lidhur me punën (nr.)" value={np.jobRef} onChange={(e) => setNp({ ...np, jobRef: e.target.value })} />
          <input className={inputCls + ' sm:col-span-3'} placeholder="Shënim" value={np.notes} onChange={(e) => setNp({ ...np, notes: e.target.value })} />
        </div>
      </div>

      {/* Historiku i pagesave */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden no-print">
        <div className="px-4 py-3 border-b border-slate-100 font-semibold text-slate-900">Historiku i pagesave</div>
        {payments.length === 0 ? (
          <p className="p-6 text-center text-sm text-slate-400">Ende pa pagesa.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-400">
              <tr>
                <th className="text-left px-4 py-2">Data</th>
                <th className="text-left px-4 py-2">Lloji</th>
                <th className="text-right px-4 py-2">Shuma</th>
                <th className="text-left px-4 py-2">Puna</th>
                <th className="text-left px-4 py-2">Statusi</th>
                <th className="text-right px-4 py-2 pr-4"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-2.5 font-mono text-xs">{p.payDate}</td>
                  <td className="px-4 py-2.5 text-slate-600">{PAY_TYPE[p.type]}</td>
                  <td className="px-4 py-2.5 text-right font-mono font-medium">{p.amount.toFixed(2)}</td>
                  <td className="px-4 py-2.5 text-slate-500 text-xs">{p.jobRef || '—'}</td>
                  <td className="px-4 py-2.5">
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${PAY_BADGE[p.status]}`}>{PAY_STATUS[p.status]}</span>
                  </td>
                  <td className="px-4 py-2.5 pr-4 text-right">
                    {p.status !== 'paid' && (
                      <button onClick={() => payStatus(p, 'paid')} className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-medium">
                        Shlyej
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
