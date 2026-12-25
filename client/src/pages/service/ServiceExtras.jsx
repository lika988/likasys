import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { eur } from '../offers/constants.js';

/** Shtesat e servisit: njoftimi "gati për dorëzim", garancia dhe historia sipas IMEI/serialit. */

const inputCls =
  'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';

/** Numri për WhatsApp/Viber/SMS: 044 123 456 → 38344123456 (kodi i Kosovës). */
function toIntlDigits(phone) {
  let d = String(phone || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  else if (d.startsWith('0')) d = '383' + d.slice(1);
  return d;
}

function buildMessage(t, biz) {
  const who = t.clientName ? `Përshëndetje ${t.clientName}! ` : 'Përshëndetje! ';
  const dev = `${t.device}${t.model ? ` (${t.model})` : ''}`;
  const price = Number(t.cost) > 0 ? ` Totali: ${eur(t.cost)}.` : '';
  const shop = biz['business.name'] || '';
  const phone = biz['business.phone'] || '';
  const sign = [shop, phone].filter(Boolean).join(' · ');
  return `${who}Pajisja juaj ${dev} (${t.number}) është riparuar dhe është gati për dorëzim.${price}${
    sign ? ` ${sign}` : ''
  }`;
}

export default function ServiceExtras({ t, biz, onChanged }) {
  const [clientPhone, setClientPhone] = useState('');
  const [months, setMonths] = useState(String(t.warrantyMonths ?? 0));
  const [history, setHistory] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  useEffect(() => {
    setMonths(String(t.warrantyMonths ?? 0));
  }, [t.id, t.warrantyMonths]);

  useEffect(() => {
    setClientPhone('');
    if (t.clientId) {
      api(`/api/clients/${t.clientId}`)
        .then((d) => setClientPhone((d.client || d).phones?.[0] || ''))
        .catch(() => {});
    }
  }, [t.clientId]);

  useEffect(() => {
    setHistory(null);
    if (String(t.serialNumber || '').trim().length >= 3) {
      api(`/api/service/history?serial=${encodeURIComponent(t.serialNumber.trim())}`)
        .then((d) => setHistory(d.items.filter((x) => x.id !== t.id)))
        .catch(() => setHistory([]));
    }
  }, [t.id, t.serialNumber]);

  const message = buildMessage(t, biz);
  const digits = toIntlDigits(clientPhone);

  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      setMsg({ type: 'ok', text: 'Mesazhi u kopjua.' });
    } catch {
      setMsg({ type: 'err', text: 'Nuk u kopjua — zgjidhe tekstin dhe kopjoje manualisht.' });
    }
  }

  async function markNotified() {
    setBusy(true);
    try {
      const d = await api(`/api/service/tickets/${t.id}/notified`, { method: 'POST' });
      onChanged(d.ticket);
      setMsg({ type: 'ok', text: 'U shënua si i njoftuar.' });
    } catch (e) {
      setMsg({ type: 'err', text: e.message });
    } finally {
      setBusy(false);
    }
  }

  async function saveWarranty() {
    setBusy(true);
    setMsg(null);
    try {
      const d = await api(`/api/service/tickets/${t.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ warrantyMonths: Number(months) || 0 }),
      });
      onChanged(d.ticket);
      setMsg({ type: 'ok', text: 'Garancia u ruajt.' });
    } catch (e) {
      setMsg({ type: 'err', text: e.message });
    } finally {
      setBusy(false);
    }
  }

  const ready = t.status === 'repaired' || t.status === 'delivered';
  const btn =
    'inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition';

  return (
    <div className="no-print grid gap-4 md:grid-cols-2">
      {/* Njoftimi */}
      <div className={`rounded-2xl border p-5 space-y-3 ${ready ? 'border-emerald-200 bg-emerald-50/40' : 'border-slate-200 bg-white'}`}>
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-semibold text-slate-900">Njoftimi për klientin</h3>
          {t.notifiedAt && (
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
              Njoftuar {String(t.notifiedAt).slice(0, 16).replace('T', ' ')}
            </span>
          )}
        </div>
        {!ready && (
          <p className="text-xs text-amber-700">Njoftimi bëhet kur statusi të jetë „Riparuar" ose „Dorëzuar".</p>
        )}
        <textarea readOnly rows={4} value={message} className={`${inputCls} text-xs bg-white`} />
        <div className="flex flex-wrap gap-2">
          <button onClick={copy} className={btn}>Kopjo tekstin</button>
          {digits ? (
            <>
              <a href={`https://wa.me/${digits}?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer" className={btn}>WhatsApp</a>
              <a href={`viber://forward?text=${encodeURIComponent(message)}`} className={btn}>Viber</a>
              <a href={`sms:+${digits}?body=${encodeURIComponent(message)}`} className={btn}>SMS</a>
            </>
          ) : (
            <span className="text-xs text-slate-400 self-center">Shto numrin e telefonit te klienti për WhatsApp/Viber/SMS.</span>
          )}
        </div>
        <button onClick={markNotified} disabled={busy}
          className="w-full rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-medium py-2 transition">
          E dërgova — shëno si të njoftuar
        </button>
      </div>

      {/* Garancia + historia */}
      <div className="space-y-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <h3 className="font-semibold text-slate-900">Garancia</h3>
          <div className="flex items-end gap-2">
            <label className="flex-1">
              <span className="text-xs font-medium text-slate-500">Muaj garanci pas dorëzimit</span>
              <input type="number" min="0" max="60" step="1" className={`${inputCls} mt-1`} value={months}
                onChange={(e) => setMonths(e.target.value)} />
            </label>
            <button onClick={saveWarranty} disabled={busy}
              className="rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-medium px-4 py-2">
              Ruaj
            </button>
          </div>
          <p className="text-xs text-slate-500">
            {t.warrantyUntil
              ? `Garanci deri më: ${t.warrantyUntil}. Do të shfaqet te kujtesa e garancive para skadimit.`
              : 'Kur të dorëzohet, garancia llogaritet automatikisht nga data e dorëzimit.'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <h3 className="font-semibold text-slate-900">Historia e pajisjes (IMEI/seri)</h3>
          {String(t.serialNumber || '').trim().length < 3 ? (
            <p className="text-xs text-slate-400">Shto IMEI/serialin te reparimi për të parë historinë.</p>
          ) : history === null ? (
            <p className="text-xs text-slate-400">Duke ngarkuar…</p>
          ) : history.length === 0 ? (
            <p className="text-xs text-slate-400">Ky është reparimi i parë për këtë IMEI/seri.</p>
          ) : (
            <ul className="divide-y divide-slate-100 text-sm">
              {history.map((h) => (
                <li key={h.id} className="py-2 flex items-center justify-between gap-2">
                  <Link to={`/service/${h.id}`} className="text-indigo-700 hover:underline font-mono text-xs">{h.number}</Link>
                  <span className="text-xs text-slate-500 truncate flex-1">{h.problem || '—'}</span>
                  <span className="text-xs text-slate-500">{String(h.createdAt).slice(0, 10)}</span>
                  <span className="font-mono text-xs">{eur(h.cost)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {msg && (
        <div className={`md:col-span-2 text-sm ${msg.type === 'ok' ? 'text-emerald-700' : 'text-rose-600'}`}>{msg.text}</div>
      )}
    </div>
  );
}
