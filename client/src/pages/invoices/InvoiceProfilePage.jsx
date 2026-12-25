import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import QRCode from 'qrcode';
import { api } from '../../api.js';
import Icon from '../../components/Icon.jsx';
import { exportCsv } from '../../utils/csv.js';

/** Moduli04 — Profili i faturës + fleta e printimit (A4). */

const STATUS_BADGE = {
  draft: 'bg-slate-100 text-slate-600',
  issued: 'bg-amber-50 text-amber-700',
  paid: 'bg-emerald-50 text-emerald-700',
};
const STATUS_LABEL = { draft: 'Draft', issued: 'E lëshuar', paid: 'E paguar' };
const METHOD_LABEL = { cash: 'Cash', card: 'Kartë', mobile: 'Mobil', split: 'E ndarë' };

export default function InvoiceProfilePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [inv, setInv] = useState(null);
  const [biz, setBiz] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // QR — portali publik: portali i klientit (nëse ka) ose fatura vetë (pa hyrje)
  const [qrOpen, setQrOpen] = useState(false);
  const [qrImg, setQrImg] = useState('');
  const [qrLink, setQrLink] = useState('');
  const [qrMode, setQrMode] = useState('invoice');
  // Kredinotë (kthim i artikujve nga fatura e paguar)
  const [creditOpen, setCreditOpen] = useState(false);
  const [creditQtys, setCreditQtys] = useState([]);
  const [creditBusy, setCreditBusy] = useState(false);

  // Gjenero QR në ngarkim — gati për printim A4/PDF dhe për modalin.
  // Me klient: çon te portali i tij (faturat/borxhet/kthimet); pa klient: te fatura.
  useEffect(() => {
    if (!inv?.id) return;
    let alive = true;
    (async () => {
      try {
        let url;
        if (inv.clientId) {
          const d = await api(`/api/clients/${inv.clientId}/portal-token`, {
            method: 'POST',
          });
          url = `${window.location.origin}/p/client/${d.token}`;
          if (alive) setQrMode('client');
        } else {
          const d = await api(`/api/invoices/${inv.id}/qr-token`, { method: 'POST' });
          url = `${window.location.origin}/p/invoice/${d.token}`;
          if (alive) setQrMode('invoice');
        }
        const img = await QRCode.toDataURL(url, { width: 220, margin: 1 });
        if (!alive) return;
        setQrLink(url);
        setQrImg(img);
      } catch {
        /* QR opsional — modali mund të provojë rishtas */
      }
    })();
    return () => {
      alive = false;
    };
  }, [inv?.id, inv?.clientId]);

  async function openQr() {
    setQrOpen(true);
    if (qrImg) return;
    try {
      const d = await api(`/api/invoices/${id}/qr-token`, { method: 'POST' });
      const url = `${window.location.origin}/p/invoice/${d.token}`;
      setQrMode('invoice');
      setQrLink(url);
      const img = await QRCode.toDataURL(url, { width: 220, margin: 1 });
      setQrImg(img);
    } catch (e) {
      setError(e.message);
      setQrOpen(false);
    }
  }

  function submitCredit() {
    const items = creditQtys
      .map((q, index) => ({ index, qty: Number(q) || 0 }))
      .filter((x) => x.qty > 0);
    if (!items.length) return;
    setCreditBusy(true);
    api(`/api/invoices/${id}/credit`, {
      method: 'POST',
      body: JSON.stringify({ items }),
    })
      .then(() => {
        setCreditOpen(false);
        load();
      })
      .catch((e) => setError(e.message))
      .finally(() => setCreditBusy(false));
  }

  async function load() {
    try {
      const d = await api(`/api/invoices/${id}`);
      setInv(d.invoice);
    } catch (e) {
      setError(e.message);
    }
    api('/api/settings')
      .then((d) => setBiz(d.settings))
      .catch(() => {});
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function markPaid() {
    if (!window.confirm('Ta shlyej këtë faturë? Stoki zbritet automatikisht.')) return;
    setBusy(true);
    setError('');
    try {
      const d = await api(`/api/invoices/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'paid' }),
      });
      setInv(d.invoice);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function removeDraft() {
    if (!window.confirm('Ta fshij këtë draft?')) return;
    setBusy(true);
    try {
      await api(`/api/invoices/${id}`, { method: 'DELETE' });
      navigate('/invoices', { replace: true });
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  if (error && !inv) {
    return (
      <div className="text-center py-10 space-y-3">
        <p className="text-rose-600">{error}</p>
        <Link to="/invoices" className="text-indigo-600 font-medium">
          ← Kthehu te faturat
        </Link>
      </div>
    );
  }
  if (!inv) {
    return <div className="text-slate-400 text-sm py-10 text-center">Duke ngarkuar…</div>;
  }

  const printDate = new Date().toLocaleString('sq-AL');

  return (
    <div className="space-y-4">
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 no-print">
          {error}
        </div>
      )}

      {/* Veprime (jo për printim) */}
      <div className="flex flex-wrap items-center gap-3 no-print">
        <Link
          to="/invoices"
          className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
          title="Kthehu"
        >
          <Icon name="arrowLeft" className="h-4 w-4" />
        </Link>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-2xl font-bold text-slate-900 font-mono">{inv.number}</h2>
            <span
              className={`px-2 py-1 rounded-full text-xs font-medium ${STATUS_BADGE[inv.status]}`}
            >
              {STATUS_LABEL[inv.status]}
            </span>
            {inv.kind === 'credit' && (
              <span className="px-2 py-1 rounded-full text-xs font-medium bg-rose-50 text-rose-700">
                ↩️ Kthim
              </span>
            )}
          </div>
          <p className="text-slate-500 mt-0.5 text-sm">
            {inv.clientName || 'Klienti rrugës'} · {String(inv.createdAt).slice(0, 16)}
          </p>
        </div>
        <button
          onClick={() => window.print()}
          className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-medium transition"
        >
          🖨 Printoj / PDF
        </button>
        <button
          onClick={openQr}
          className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium transition"
          title={
            qrMode === 'client'
              ? 'QR i klientit — faturat, borxhet, kthimet (pa hyrje)'
              : 'QR i faturës — hapet pa hyrje'
          }
        >
          🔗 QR
        </button>
        {inv.clientEmail && (
          <a
            href={`mailto:${encodeURIComponent(inv.clientEmail)}?subject=${encodeURIComponent(
              `Faturë ${inv.number}`
            )}&body=${encodeURIComponent(
              `Përshëndetje,\n\nFaturës ${inv.number} me vlerë ${Number(inv.total).toFixed(
                2
              )} €.\n\nMe respekt,\n${biz['business.name'] || 'Biznesi'}`
            )}`}
            className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium transition"
            title={`Dërgo me email te ${inv.clientEmail}`}
          >
            📨 Email
          </a>
        )}
        <button
          onClick={() =>
            exportCsv(
              `fatura-${inv.number}.csv`,
              (inv.items || []).map((it, i) => ({
                nr: i + 1,
                artikull: it.name,
                sasia: it.qty,
                cmimi: it.price,
                totali: (it.price * it.qty).toFixed(2),
              }))
            )
          }
          className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium transition"
          title="Eksporto artikujt si CSV"
        >
          ⬇️ CSV
        </button>
        {inv.status === 'paid' && (inv.kind || 'invoice') === 'invoice' && !inv.parentId && (
          <button
            onClick={() => {
              setCreditQtys((inv.items || []).map(() => 0));
              setCreditOpen(true);
            }}
            className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium transition"
            title="Kthej artikujt nga kjo faturë"
          >
            ↩️ Kredinotë
          </button>
        )}
        {inv.status === 'issued' && (
          <button
            onClick={markPaid}
            disabled={busy}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-medium transition"
          >
            ✅ Shlyej ({inv.total.toFixed(2)})
          </button>
        )}
        {inv.status === 'draft' && (
          <>
            <Link
              to={`/invoices/new`}
              className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium transition"
            >
              Vazhdo në POS
            </Link>
            <button
              onClick={removeDraft}
              disabled={busy}
              className="px-4 py-2.5 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-sm font-medium transition"
            >
              Fshij
            </button>
          </>
        )}
      </div>

      {/* Fleta e printimit */}
      <div className="print-sheet bg-white rounded-2xl border border-slate-200 p-6 max-w-3xl mx-auto">
        {/* Koka e biznesit */}
        <div className="flex items-start justify-between gap-4 border-b-2 border-slate-900 pb-4">
          <div className="flex items-start gap-3">
            {biz['business.logoDataUrl'] && (
              <img
                src={biz['business.logoDataUrl']}
                alt=""
                className="w-14 h-14 object-contain rounded-lg shrink-0"
              />
            )}
            <div>
            <div className="text-lg font-bold text-slate-900">
              {biz['business.name'] || 'LIKAsys'}
            </div>
            <div className="text-xs text-slate-600 space-y-0.5 mt-1">
              {biz['business.address'] && <div>{biz['business.address']}</div>}
              {(biz['business.phone'] || biz['business.email']) && (
                <div>
                  {biz['business.phone']}
                  {biz['business.phone'] && biz['business.email'] && ' · '}
                  {biz['business.email']}
                </div>
              )}
              {biz['business.taxId'] && <div>Nr. fiskal: {biz['business.taxId']}</div>}
            </div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-xl font-bold text-slate-900">FATURË</div>
            <div className="font-mono text-sm font-semibold">{inv.number}</div>
            <div className="text-xs text-slate-500 mt-1">
              {String(inv.createdAt).slice(0, 10)}
            </div>
          </div>
        </div>

        {/* Klienti */}
        <div className="flex justify-between gap-4 py-3 text-sm">
          <div>
            <div className="text-xs uppercase tracking-wide text-slate-400">Klienti</div>
            <div className="font-medium text-slate-900">{inv.clientName || 'Klienti rrugës'}</div>
            {inv.clientPhone && <div className="text-slate-500">{inv.clientPhone}</div>}
          </div>
          <div className="text-right">
            <div className="text-xs uppercase tracking-wide text-slate-400">Statusi</div>
            <div className="font-medium text-slate-900">{STATUS_LABEL[inv.status]}</div>
          </div>
        </div>

        {/* Artikujt */}
        <table className="w-full text-sm border-t border-slate-200">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-slate-400 border-b border-slate-200">
              <th className="py-2">#</th>
              <th className="py-2">Përshkrimi</th>
              <th className="py-2 text-right">Sasia</th>
              <th className="py-2 text-right">Çmimi</th>
              <th className="py-2 text-right">Totali</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {inv.items.map((it, i) => (
              <tr key={i}>
                <td className="py-2 text-slate-400">{i + 1}</td>
                <td className="py-2 text-slate-800">{it.name}</td>
                <td className="py-2 text-right font-mono">{it.qty}</td>
                <td className="py-2 text-right font-mono">{it.price.toFixed(2)}</td>
                <td className="py-2 text-right font-mono font-medium">
                  {(it.price * it.qty).toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Totale + pagesa */}
        <div className="flex justify-end pt-3">
          <div className="w-64 space-y-1.5 text-sm">
            <div className="flex justify-between text-slate-500">
              <span>Nëntotali</span>
              <span className="font-mono">{inv.subtotal.toFixed(2)}</span>
            </div>
            {inv.discount > 0 && (
              <div className="flex justify-between text-slate-500">
                <span>Zbritja</span>
                <span className="font-mono">−{inv.discount.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-500">
              <span>TVSH {inv.taxRate}%</span>
              <span className="font-mono">+{inv.taxAmount.toFixed(2)}</span>
            </div>
            <div className="flex justify-between font-bold text-slate-900 text-base border-t border-slate-900 pt-1.5">
              <span>TOTALI</span>
              <span className="font-mono">{inv.total.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-slate-600 pt-2 border-t border-slate-100">
              <span>Pagu me {METHOD_LABEL[inv.paymentMethod]}</span>
              <span className="font-mono">{inv.amountPaid.toFixed(2)}</span>
            </div>
            {inv.changeDue > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Kmbimi</span>
                <span className="font-mono">{inv.changeDue.toFixed(2)}</span>
              </div>
            )}
          </div>
        </div>

        {inv.notes && (
          <div className="mt-3 text-xs text-slate-500 border-t border-slate-100 pt-2">
            <span className="font-medium">Shënim:</span> {inv.notes}
          </div>
        )}

        {/* Nënshkrimet */}
        <div className="flex justify-between gap-8 mt-8 pt-4 border-t border-dashed border-slate-300 text-xs text-slate-500">
          <div className="flex-1">
            <div className="border-t border-slate-400 pt-1">Krijuar nga: {inv.createdBy}</div>
          </div>
          <div className="flex-1 text-right">
            <div className="border-t border-slate-400 pt-1">
              Nënshkrimi i klientit
            </div>
          </div>
        </div>
        <div className="mt-4 flex items-center justify-center gap-3 border-t border-slate-200 pt-3">
          {qrImg && <img src={qrImg} alt="QR" className="w-16 h-16" />}
          <div className="text-[10px] text-slate-400 text-left">
            <div className="font-semibold text-slate-600">
              {qrMode === 'client'
                ? 'Skanoni: faturat, borxhet dhe kthimet tuaja'
                : 'Skanoni për versionin online të faturës'}
            </div>
            {qrLink && <div className="break-all">{qrLink}</div>}
            <div>Gjeneruar me LIKAsys · {printDate}</div>
          </div>
        </div>
      </div>

      {/* QR — portali publik i faturës */}
      {qrOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 grid place-items-center p-4 no-print"
          onClick={() => setQrOpen(false)}
        >
          <div
            className="bg-white rounded-2xl p-6 w-full max-w-sm text-center space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="font-semibold text-slate-900">
              {qrMode === 'client' ? 'Portali i klientit' : `QR për faturën ${inv.number}`}
            </div>
            {qrImg ? (
              <img src={qrImg} alt="QR" className="mx-auto rounded-lg" />
            ) : (
              <div className="py-10 text-slate-400 text-sm">Duke gjeneruar…</div>
            )}
            <p className="text-xs text-slate-500">
              {qrMode === 'client'
                ? 'Klienti skanon dhe sheh faturat, borxhet dhe kthimet e tij — pa hyrje në sistem.'
                : 'Klienti e skanon dhe sheh faturën në telefon — pa hyrje në sistem.'}
            </p>
            <div className="flex gap-2 justify-center">
              <button
                onClick={() => navigator.clipboard?.writeText(qrLink)}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium"
              >
                Kopjo lidhjen
              </button>
              <button
                onClick={() => setQrOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50"
              >
                Mbyll
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Kredinotë — kthim artikujsh nga fatura e paguar */}
      {creditOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 grid place-items-center p-4 no-print"
          onClick={() => !creditBusy && setCreditOpen(false)}
        >
          <div
            className="bg-white rounded-2xl p-6 w-full max-w-lg space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div className="font-semibold text-slate-900">↩️ Kredinotë — kthim artikujsh</div>
              <p className="text-xs text-slate-500 mt-1">
                Zgjidh sasitë për kthim. Stoki rikthehet dhe krijohet një faturë kthimi.
              </p>
            </div>
            <ul className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
              {(inv.items || []).map((it, i) => (
                <li key={i} className="flex items-center gap-3 py-2.5">
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-slate-800 truncate">{it.name}</div>
                    <div className="text-xs text-slate-500">
                      {it.qty} × {it.price.toFixed(2)} €
                    </div>
                  </div>
                  <input
                    type="number"
                    min="0"
                    max={it.qty}
                    value={creditQtys[i] ?? 0}
                    onChange={(e) => {
                      const v = Math.max(0, Math.min(it.qty, Number(e.target.value) || 0));
                      setCreditQtys((arr) => arr.map((x, idx) => (idx === i ? v : x)));
                    }}
                    className="w-20 px-2 py-1.5 border border-slate-300 rounded-lg text-sm text-right"
                  />
                </li>
              ))}
            </ul>
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-500">Vlera e kthimit</span>
              <span className="font-bold text-slate-900">
                {(inv.items || []).reduce(
                  (s, it, i) => s + it.price * (creditQtys[i] || 0),
                  0
                ).toFixed(2)}{' '}
                €
              </span>
            </div>
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setCreditOpen(false)}
                disabled={creditBusy}
                className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50"
              >
                Anulo
              </button>
              <button
                onClick={submitCredit}
                disabled={creditBusy || !creditQtys.some((q) => q > 0)}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-medium"
              >
                {creditBusy ? 'Duke kryer…' : 'Kthej artikujt'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
