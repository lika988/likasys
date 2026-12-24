import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import Icon from '../../components/Icon.jsx';

/** Moduli08 — Kalendari: muaj + ngjarje me ngjyra + krijim + njoftime. */

const MODULE_META = {
  invoice: { label: 'Faturë', dot: 'bg-blue-500' },
  job: { label: 'Punë', dot: 'bg-emerald-500' },
  staff: { label: 'Staf', dot: 'bg-orange-500' },
  service: { label: 'Shërbim', dot: 'bg-red-500' },
  expense: { label: 'Shpenzim', dot: 'bg-purple-500' },
  return: { label: 'Kthim', dot: 'bg-rose-400' },
  manual: { label: 'Kujtesë', dot: 'bg-slate-400' },
};
const STATUS_LABEL = { scheduled: 'Planifikuar', completed: 'Kryer', cancelled: 'Anuluar' };
const REPEATS = { none: 'Seksi', daily: 'Çdo ditë', weekly: 'Çdo javë', monthly: 'Çdo muaj' };

const inputCls =
  'w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';

const MONTHS_SQ = [
  'Janar', 'Shkurt', 'Mars', 'Prill', 'Maj', 'Qershor',
  'Korrik', 'Gusht', 'Shtator', 'Tetor', 'Nëntor', 'Dhjetor',
];
const DAYS_SQ = ['Hë', 'Mar', 'Mër', 'Enj', 'Pre', 'Sht', 'Die'];

export default function CalendarPage() {
  const [cursor, setCursor] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [events, setEvents] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    title: '',
    module: 'manual',
    startAt: '',
    repeat: 'none',
    notes: '',
  });
  const [msg, setMsg] = useState('');
  const [saving, setSaving] = useState(false);
  const [selected, setSelected] = useState(null); // ngjarja e hapur

  const from = cursor.toISOString().slice(0, 10);
  const nextMonth = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
  const to = nextMonth.toISOString().slice(0, 10);

  async function load() {
    try {
      const d = await api(`/api/events?from=${from}&to=${to}`);
      setEvents(d.items);
    } catch (e) {
      setMsg(e.message);
    }
    api('/api/notifications').then((d) => setNotifications(d.items)).catch(() => {});
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to]);

  const byDay = useMemo(() => {
    const m = {};
    for (const e of events) {
      const day = String(e.startAt).slice(0, 10);
      (m[day] = m[day] || []).push(e);
    }
    return m;
  }, [events]);

  const grid = useMemo(() => {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const first = new Date(year, month, 1);
    const startPad = (first.getDay() + 6) % 7; // e hënë = 0
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < startPad; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    return cells;
  }, [cursor]);

  const todayStr = new Date().toISOString().slice(0, 10);

  async function create() {
    if (!form.title.trim() || !form.startAt) {
      setMsg('Titulli dhe data janë të detyrueshme.');
      return;
    }
    setSaving(true);
    setMsg('');
    try {
      await api('/api/events', { method: 'POST', body: JSON.stringify(form) });
      setShowForm(false);
      setForm({ title: '', module: 'manual', startAt: '', repeat: 'none', notes: '' });
      load();
    } catch (e) {
      setMsg(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function setStatusFn(ev, status) {
    try {
      await api(`/api/events/${ev.id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      setSelected(null);
      load();
    } catch (e) {
      setMsg(e.message);
    }
  }

  async function remove(ev) {
    if (!window.confirm(`Ta fshijë ngjarjen "${ev.title}"?`)) return;
    try {
      await api(`/api/events/${ev.id}`, { method: 'DELETE' });
      setSelected(null);
      load();
    } catch (e) {
      setMsg(e.message);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Kalendari</h2>
          <p className="text-slate-500 mt-1">Moduli08 — afatet, punët dhe kujtesat</p>
        </div>
        <button
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium px-4 py-2.5 rounded-xl text-sm transition"
        >
          <Icon name={showForm ? 'x' : 'plus'} className="h-4 w-4" />
          {showForm ? 'Mbyll' : 'Ngjarje e re'}
        </button>
      </div>

      {msg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{msg}</div>
      )}

      {showForm && (
        <div className="rounded-2xl border border-indigo-100 bg-indigo-50/40 p-4">
          <div className="grid sm:grid-cols-4 gap-3">
            <input className={inputCls + ' sm:col-span-2'} placeholder="Titulli *" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            <select className={inputCls} value={form.module} onChange={(e) => setForm({ ...form, module: e.target.value })}>
              {Object.entries(MODULE_META).map(([v, m]) => <option key={v} value={v}>{m.label}</option>)}
            </select>
            <input className={inputCls} type="datetime-local" value={form.startAt} onChange={(e) => setForm({ ...form, startAt: e.target.value })} />
            <select className={inputCls} value={form.repeat} onChange={(e) => setForm({ ...form, repeat: e.target.value })}>
              {Object.entries(REPEATS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <input className={inputCls + ' sm:col-span-2'} placeholder="Shënim" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            <div className="flex items-end">
              <button onClick={create} disabled={saving} className="w-full px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-medium transition">
                {saving ? 'Duke ruajtur…' : 'Krijo'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-4 items-start">
        {/* Kalendari */}
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between mb-3">
            <button onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))} className="p-2 rounded-lg hover:bg-slate-100 text-slate-500">←</button>
            <h3 className="font-semibold text-slate-900">
              {MONTHS_SQ[cursor.getMonth()]} {cursor.getFullYear()}
            </h3>
            <button onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))} className="p-2 rounded-lg hover:bg-slate-100 text-slate-500">→</button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-xs text-slate-400 mb-1">
            {DAYS_SQ.map((d) => <div key={d} className="py-1">{d}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {grid.map((day, i) => {
              if (day === null) return <div key={`x${i}`} />;
              const dateStr = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              const dayEvents = byDay[dateStr] || [];
              const isToday = dateStr === todayStr;
              return (
                <div
                  key={dateStr}
                  className={`min-h-[64px] rounded-xl border p-1.5 text-left align-top transition ${
                    isToday ? 'border-indigo-400 bg-indigo-50/60' : 'border-slate-100 hover:border-slate-200'
                  }`}
                >
                  <div className={`text-xs font-medium ${isToday ? 'text-indigo-600' : 'text-slate-500'}`}>{day}</div>
                  <div className="space-y-0.5 mt-0.5">
                    {dayEvents.slice(0, 2).map((e) => (
                      <button
                        key={e.id}
                        onClick={() => setSelected(e)}
                        title={e.title}
                        className="w-full flex items-center gap-1 text-[10px] leading-tight truncate"
                      >
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${MODULE_META[e.module]?.dot || 'bg-slate-400'}`} />
                        <span className="truncate text-slate-600">{e.title}</span>
                      </button>
                    ))}
                    {dayEvents.length > 2 && (
                      <div className="text-[10px] text-slate-400">+{dayEvents.length - 2}</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Legjenda */}
          <div className="flex flex-wrap gap-3 mt-3 pt-3 border-t border-slate-100">
            {Object.entries(MODULE_META).map(([k, m]) => (
              <span key={k} className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                <span className={`w-2 h-2 rounded-full ${m.dot}`} /> {m.label}
              </span>
            ))}
          </div>
        </div>

        {/* Anash: ngjarja e zgjedhur + njoftimet */}
        <div className="space-y-4">
          {selected && (
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className={`inline-block w-2 h-2 rounded-full ${MODULE_META[selected.module]?.dot} mr-1.5`} />
                  <span className="font-semibold text-slate-900">{selected.title}</span>
                </div>
                <button onClick={() => setSelected(null)} className="text-slate-400 hover:text-slate-600"><Icon name="x" className="h-4 w-4" /></button>
              </div>
              <div className="text-sm text-slate-600 space-y-1">
                <div>📅 {String(selected.startAt).replace('T', ' ')}</div>
                <div>Status: <b>{STATUS_LABEL[selected.status]}</b> · {MODULE_META[selected.module]?.label}</div>
                {selected.repeat !== 'none' && <div>↻ {REPEATS[selected.repeat]}</div>}
                {selected.notes && <div className="text-slate-500">{selected.notes}</div>}
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                {selected.status === 'scheduled' && (
                  <>
                    <button onClick={() => setStatusFn(selected, 'completed')} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium">✓ Kryer</button>
                    <button onClick={() => setStatusFn(selected, 'cancelled')} className="px-3 py-1.5 rounded-lg bg-slate-200 text-slate-700 text-xs font-medium">Anulo</button>
                  </>
                )}
                <button onClick={() => remove(selected)} className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-600 text-xs font-medium">Fshij</button>
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <h3 className="font-semibold text-slate-900 mb-3">🔔 Njoftimet</h3>
            {notifications.length === 0 ? (
              <p className="text-sm text-slate-400">Gjithçka në rregull — pa njoftime. ✅</p>
            ) : (
              <ul className="space-y-2">
                {notifications.map((n, i) => (
                  <li key={i}>
                    <Link to={n.link} className="flex items-start gap-2 text-sm text-slate-600 hover:text-indigo-600 rounded-lg px-2 py-1.5 hover:bg-slate-50">
                      <span>{n.icon}</span>
                      <span className="flex-1">{n.text}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
