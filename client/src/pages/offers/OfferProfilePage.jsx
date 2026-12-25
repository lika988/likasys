import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, getToken } from '../../api.js';
import Icon from '../../components/Icon.jsx';
import { OFFER_STATUS, eur } from './constants.js';

/** Profili i ofertës — veprimet, bashkëngjitjet, printimi A4. */
export default function OfferProfilePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [offer, setOffer] = useState(null);
  const [error, setError] = useState('');
  const [showDelete, setShowDelete] = useState(false);
  const [publicLink, setPublicLink] = useState('');
  const [publicQr, setPublicQr] = useState('');
  const [linkMsg, setLinkMsg] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [showPrint, setShowPrint] = useState(false);
  const [convertNotice, setConvertNotice] = useState('');
  const [converting, setConverting] = useState(false);

  // Fitimi (vetëm në ekran — nuk shfaqet në printimin që i jepet klientit)
  const hasCost = Boolean(offer?.items?.some((it) => Number(it.purchasePrice) > 0));
  const cost =
    offer?.items?.reduce(
      (s, it) => s + (Number(it.purchasePrice) || 0) * (Number(it.quantity) || 0),
      0
    ) || 0;
  const discountAmt = offer
    ? offer.discountType === 'percent'
      ? (offer.subtotal * offer.discountValue) / 100
      : Number(offer.discountValue) || 0
    : 0;
  const net = (offer?.subtotal || 0) - discountAmt;
  const profit = Math.round((net - cost) * 100) / 100;
  const marginPct = net > 0 ? Math.round((profit / net) * 1000) / 10 : 0;

  // Oferta → Faturë me një klik (serveri numëron faturën sipas Cilësimeve)
  const convertToInvoice = async () => {
    setConverting(true);
    setConvertNotice('');
    try {
      const res = await api(`/api/offers/${offer.id}/to-invoice`, { method: 'POST' });
      navigate(`/invoices/${res.invoice.id}`);
    } catch (e) {
      setConvertNotice(e.message || 'Konvertimi dështoi');
      setConverting(false);
    }
  };
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef(null);

  async function load() {
    const res = await api(`/api/offers/${id}`);
    setOffer(res.offer);
  }

  useEffect(() => {
    let alive = true;
    api(`/api/offers/${id}`)
      .then((res) => alive && setOffer(res.offer))
      .catch((e) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [id]);

  async function setStatus(status) {
    try {
      const res = await api(`/api/offers/${id}/status`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      setOffer(res.offer);
      setError('');
    } catch (e) {
      setError(e.message);
    }
  }

  async function sendOffer() {
    await setStatus('Sent');
    setShowPrint(true); // "Dërgo" → statusi + export/print (email vjen me SMTP te Moduli 09)
  }

  async function confirmDelete() {
    setDeleting(true);
    try {
      await api(`/api/offers/${id}`, { method: 'DELETE' });
      navigate('/offers', { replace: true });
    } catch (e) {
      setError(e.message);
      setDeleting(false);
      setShowDelete(false);
    }
  }

  /* Bashkëngjitjet */
  async function onUpload(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError('Maksimumi 5MB për skedar');
      return;
    }
    setUploading(true);
    setError('');
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => resolve(fr.result);
        fr.onerror = () => reject(new Error('Leximi i skedarit dështoi'));
        fr.readAsDataURL(file);
      });
      await api(`/api/offers/${id}/attachments`, {
        method: 'POST',
        body: JSON.stringify({ filename: file.name, mime: file.type, data: dataUrl }),
      });
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setUploading(false);
    }
  }

  async function download(att) {
    try {
      const res = await fetch(`/api/offers/${id}/attachments/${att.id}`, {
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      if (!res.ok) throw new Error('Shkarkimi dështoi');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = att.filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e.message);
    }
  }

  async function removeAttachment(att) {
    try {
      await api(`/api/offers/${id}/attachments/${att.id}`, { method: 'DELETE' });
      await load();
    } catch (e) {
      setError(e.message);
    }
  }

  if (error && !offer) {
    return (
      <div className="text-center py-16 space-y-3">
        <div className="text-sm text-rose-600 bg-rose-50 border border-rose-100 rounded-lg px-4 py-3 inline-block">
          {error}
        </div>
        <div>
          <Link to="/offers" className="text-sky-600 font-medium">
            ← Kthehu te ofertat
          </Link>
        </div>
      </div>
    );
  }

  if (!offer) {
    return <div className="py-16 text-center text-slate-400 text-sm">Duke ngarkuar…</div>;
  }

  const st = OFFER_STATUS[offer.status] || OFFER_STATUS.Draft;
  const attachments = offer.attachments || [];

  return (
    <div className="space-y-5 max-w-4xl">
      {/* Krye */}
      <div className="flex items-center gap-3">
        <Link
          to="/offers"
          className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
          title="Kthehu"
        >
          <Icon name="arrowLeft" className="h-4 w-4" />
        </Link>
        <span className="text-sm text-slate-400">Ofertat / Profili</span>
      </div>

      {error && (
        <div className="text-sm text-rose-600 bg-rose-50 border border-rose-100 rounded-lg px-4 py-3">
          {error}
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-start gap-4 justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold font-mono text-slate-900">{offer.offerNumber}</h2>
              <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${st.badge}`}>
                {st.label}
              </span>
            </div>
            <p className="text-slate-600 mt-1">
              {offer.clientName}
              {offer.clientBusiness ? ` · ${offer.clientBusiness}` : ''}
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Data: {offer.offerDate}
              {offer.validUntil ? ` · Vlen deri: ${offer.validUntil}` : ''} ·{' '}
              {offer.items.length} artikuj
            </p>
          </div>

          <div className="text-right shrink-0">
            <div className="text-xs text-slate-400">Gjithsej</div>
            <div className="text-2xl font-bold font-mono text-slate-900">
              {eur(offer.total)}
            </div>
          </div>
        </div>

        {/* Veprimet */}
        <div className="flex flex-wrap gap-2 mt-4 pt-4 border-t border-slate-100">
          <Link
            to={`/offers/${offer.id}/edit`}
            className="inline-flex items-center gap-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-medium rounded-lg px-3.5 py-2 text-sm transition"
          >
            <Icon name="edit" className="h-4 w-4" /> Ndrysho
          </Link>
          {offer.status === 'Draft' && (
            <button
              onClick={sendOffer}
              className="inline-flex items-center gap-1.5 bg-sky-600 hover:bg-sky-700 text-white font-medium rounded-lg px-3.5 py-2 text-sm transition"
            >
              <Icon name="check" className="h-4 w-4" /> Dërgo
            </button>
          )}
          {offer.status === 'Sent' && (
            <>
              <button
                onClick={() => setStatus('Accepted')}
                className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium rounded-lg px-3.5 py-2 text-sm transition"
              >
                <Icon name="check" className="h-4 w-4" /> Prano
              </button>
              <button
                onClick={() => setStatus('Rejected')}
                className="inline-flex items-center gap-1.5 border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-medium rounded-lg px-3.5 py-2 text-sm transition"
              >
                <Icon name="x" className="h-4 w-4" /> Refuzo
              </button>
            </>
          )}
          <button
            onClick={() => setShowPrint(true)}
            className="inline-flex items-center gap-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-medium rounded-lg px-3.5 py-2 text-sm transition"
          >
            <Icon name="file" className="h-4 w-4" /> Print
          </button>
          {offer.convertedInvoiceId ? (
            <Link
              to={`/invoices/${offer.convertedInvoiceId}`}
              className="inline-flex items-center gap-1.5 border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-medium rounded-lg px-3.5 py-2 text-sm transition"
            >
              <Icon name="file" className="h-4 w-4" /> Shiko faturën
            </Link>
          ) : (
            <button
              onClick={convertToInvoice}
              disabled={converting}
              className="inline-flex items-center gap-1.5 border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-700 font-medium rounded-lg px-3.5 py-2 text-sm transition"
            >
              <Icon name="arrowLeft" className="h-4 w-4 rotate-180" />
              {converting ? 'Duke kthyer…' : 'Kthej në Faturë'}
            </button>
          )}
          <button
            onClick={() => setShowDelete(true)}
            className="inline-flex items-center gap-1.5 border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-medium rounded-lg px-3.5 py-2 text-sm transition sm:ml-auto"
          >
            <Icon name="trash" className="h-4 w-4" /> Fshi
          </button>
        </div>

        {convertNotice && (
          <div className="mt-3 text-sm text-rose-800 bg-rose-50 border border-rose-100 rounded-lg px-4 py-3 flex gap-2">
            <Icon name="alert" className="h-4 w-4 shrink-0 mt-0.5" />
            <div>{convertNotice}</div>
          </div>
        )}
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        {/* Artikujt */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 md:col-span-2">
          <h3 className="font-semibold text-slate-900 mb-3">Produktet e ofertës</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-slate-400 border-b border-slate-100">
                  <th className="py-2 pr-3">Produkti</th>
                  <th className="py-2 pr-3">Modeli</th>
                  <th className="py-2 pr-3 text-center">Sasia</th>
                  <th className="py-2 pr-3 text-right">Çmimi</th>
                  <th className="py-2 text-right">Totali</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {offer.items.map((it, i) => (
                  <tr key={i}>
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-slate-800">
                        {it.name}
                        {it.kind === 'labor' && (
                          <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 align-middle">
                            Punë
                          </span>
                        )}
                      </div>
                      {it.description && (
                        <div className="text-xs text-slate-400">{it.description}</div>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-xs text-slate-500">
                      {it.model || '—'}
                    </td>
                    <td className="py-2.5 pr-3 text-center">{it.quantity}</td>
                    <td className="py-2.5 pr-3 text-right font-mono">{eur(it.unitPrice)}</td>
                    <td className="py-2.5 text-right font-mono font-medium">
                      {eur(it.quantity * it.unitPrice)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Përmbledhja */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="font-semibold text-slate-900 mb-3">Përmbledhja</h3>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">Nëntotali</span>
              <span className="font-mono">{eur(offer.subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">
                Zbritja{' '}
                {offer.discountValue > 0 &&
                  (offer.discountType === 'percent' ? `(${offer.discountValue}%)` : '')}
              </span>
              <span className="font-mono text-rose-600">−{eur(
                offer.discountType === 'percent'
                  ? (offer.subtotal * offer.discountValue) / 100
                  : offer.discountValue
              )}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">
                Taksa {offer.taxPercent > 0 ? `(${offer.taxPercent}%)` : ''}
              </span>
              <span className="font-mono">
                {eur(
                  (offer.subtotal -
                    (offer.discountType === 'percent'
                      ? (offer.subtotal * offer.discountValue) / 100
                      : offer.discountValue)) *
                    (offer.taxPercent / 100)
                )}
              </span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2 font-semibold">
              <span>Gjithsej</span>
              <span className="font-mono text-base">{eur(offer.total)}</span>
            </div>
            {hasCost && (
              <div className="mt-3 rounded-xl bg-emerald-50 border border-emerald-100 p-3 space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500">Kosto e blerjes</span>
                  <span className="font-mono text-slate-700">{eur(cost)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Fitimi yt</span>
                  <span
                    className={`font-mono font-bold ${
                      profit >= 0 ? 'text-emerald-700' : 'text-rose-600'
                    }`}
                  >
                    {eur(profit)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Marzhi</span>
                  <span
                    className={`font-mono font-semibold ${
                      profit >= 0 ? 'text-emerald-700' : 'text-rose-600'
                    }`}
                  >
                    {marginPct}%
                  </span>
                </div>
              </div>
            )}
          </div>
          {offer.note && (
            <div className="mt-4 text-sm text-slate-600 bg-slate-50 rounded-lg p-3 whitespace-pre-wrap">
              <span className="font-medium text-slate-700">Shënimi:</span> {offer.note}
            </div>
          )}
        </div>

        {/* Linku / QR publik — klienti pranon ose refuzon pa hyrje */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 no-print">
          <h3 className="font-semibold text-slate-900">Linku publik (QR)</h3>
          <p className="text-xs text-slate-400">Klienti e hap me telefon, shikon ofertën dhe e pranon ose refuzon vetë.</p>
          {!publicLink ? (
            <button
              onClick={async () => {
                try {
                  const d = await api(`/api/offers/${offer.id}/public-token`, { method: 'POST' });
                  const url = `${window.location.origin}/p/offer/${d.token}`;
                  setPublicQr(await QRCode.toDataURL(url, { width: 220, margin: 1 }));
                  setPublicLink(url);
                } catch (e) {
                  setLinkMsg(e.message);
                }
              }}
              className="w-full inline-flex items-center justify-center gap-2 border border-dashed border-slate-300 hover:border-sky-400 hover:bg-sky-50/50 text-slate-600 font-medium rounded-lg px-4 py-3 text-sm transition"
            >
              Gjenero QR / link
            </button>
          ) : (
            <div className="flex gap-4 items-start">
              <img src={publicQr} alt="QR i ofertës" className="w-32 h-32 rounded-lg border border-slate-200" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="text-xs break-all text-slate-600 font-mono">{publicLink}</div>
                <button
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(publicLink);
                      setLinkMsg('Linku u kopjua.');
                    } catch {
                      setLinkMsg('Nuk u kopjua — kopjoje manualisht.');
                    }
                  }}
                  className="text-sm font-medium text-sky-600 hover:text-sky-800"
                >
                  Kopjo linkun
                </button>
                {offer.status === 'Accepted' && <div className="text-sm text-emerald-700">✅ Klienti e pranoi ofertën{offer.respondedName ? ` (${offer.respondedName})` : ''}.</div>}
                {offer.status === 'Rejected' && <div className="text-sm text-slate-500">Klienti e refuzoi ofertën.</div>}
              </div>
            </div>
          )}
          {linkMsg && <div className="text-xs text-slate-500">{linkMsg}</div>}
        </div>

        {/* Bashkëngjitjet */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="font-semibold text-slate-900 mb-1">Bashkëngjitjet</h3>
          <p className="text-xs text-slate-400 mb-3">PDF ose imazhe, maks. 5MB, deri në 10 skedarë.</p>

          <input
            ref={fileRef}
            type="file"
            accept=".pdf,image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={onUpload}
          />
          <button
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="w-full inline-flex items-center justify-center gap-2 border border-dashed border-slate-300 hover:border-sky-400 hover:bg-sky-50/50 text-slate-600 font-medium rounded-lg px-4 py-3 text-sm transition disabled:opacity-60"
          >
            <Icon name="plus" className="h-4 w-4" />
            {uploading ? 'Duke ngarkuar…' : 'Shto skedar (PDF / imazh)'}
          </button>

          {attachments.length > 0 ? (
            <ul className="mt-3 space-y-2">
              {attachments.map((att) => (
                <li
                  key={att.id}
                  className="flex items-center gap-2 border border-slate-100 rounded-lg px-3 py-2"
                >
                  <Icon name="file" className="h-4 w-4 text-slate-400 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm text-slate-700 truncate">{att.filename}</div>
                    <div className="text-[11px] text-slate-400">
                      {(att.size / 1024).toFixed(0)} KB
                    </div>
                  </div>
                  <button
                    onClick={() => download(att)}
                    className="text-xs font-medium text-sky-600 hover:text-sky-800"
                  >
                    Shkarko
                  </button>
                  <button
                    onClick={() => removeAttachment(att)}
                    className="text-xs font-medium text-rose-500 hover:text-rose-700"
                    title="Hiq"
                  >
                    Hiq
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-400 mt-3">Asnjë skedar i bashkëngjitur.</p>
          )}
        </div>
      </div>

      {/* Konfirmim fshirjeje */}
      {showDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6">
            <div className="w-11 h-11 rounded-full bg-rose-50 text-rose-600 grid place-items-center">
              <Icon name="trash" className="h-5 w-5" />
            </div>
            <h3 className="font-semibold text-slate-900 mt-4">Fshi ofertën?</h3>
            <p className="text-sm text-slate-500 mt-2">
              <span className="font-mono font-medium text-slate-700">{offer.offerNumber}</span>{' '}
              do të fshihet përgjithmonë, bashkë me skedarët e bashkëngjitur.
            </p>
            <div className="flex gap-3 mt-5">
              <button
                onClick={confirmDelete}
                disabled={deleting}
                className="flex-1 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-medium rounded-lg py-2.5 text-sm transition"
              >
                {deleting ? 'Duke fshirë…' : 'Po, fshi'}
              </button>
              <button
                onClick={() => setShowDelete(false)}
                disabled={deleting}
                className="flex-1 border border-slate-300 hover:bg-slate-50 text-slate-700 font-medium rounded-lg py-2.5 text-sm transition"
              >
                Anulo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Print */}
      {showPrint && <PrintSheet offer={offer} onClose={() => setShowPrint(false)} />}
    </div>
  );
}

/** Fletë A4 e ofertës — të dhënat e plotë të klientit dhe produkteve. */
function PrintSheet({ offer, onClose }) {
  const [biz, setBiz] = useState({});
  useEffect(() => {
    api('/api/settings')
      .then((d) => setBiz(d.settings || {}))
      .catch(() => {});
  }, []);
  const printedAt = new Date().toLocaleString('sq-AL');
  const st = OFFER_STATUS[offer.status] || OFFER_STATUS.Draft;
  const discountAmount =
    offer.discountType === 'percent'
      ? (offer.subtotal * offer.discountValue) / 100
      : offer.discountValue;
  const taxable = offer.subtotal - discountAmount;
  const taxAmount = taxable * (offer.taxPercent / 100);

  return (
    <div className="print-sheet fixed inset-0 z-50 bg-slate-200 overflow-y-auto p-4 sm:p-8">
      <div className="no-print max-w-[210mm] mx-auto flex gap-2 mb-4">
        <button
          onClick={() => window.print()}
          className="bg-sky-600 hover:bg-sky-700 text-white font-medium rounded-lg px-5 py-2.5 text-sm transition"
        >
          Printoj / Eksporto PDF
        </button>
        <button
          onClick={onClose}
          className="bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-medium rounded-lg px-5 py-2.5 text-sm transition"
        >
          Mbyll
        </button>
      </div>

      <div className="max-w-[210mm] mx-auto bg-white p-8 sm:p-10 shadow-xl text-slate-900">
        {/* Krye */}
        <div className="flex items-start justify-between border-b-2 border-slate-900 pb-4">
          <div className="flex items-center gap-3">
            <img
              src={biz['business.logoDataUrl'] || '/logo.png'}
              alt=""
              className="w-10 h-10 rounded-lg object-contain bg-white"
            />
            <div>
              <div className="font-bold text-lg leading-tight">
                {biz['business.name'] || 'LIKAsys'}
              </div>
              <div className="text-xs text-slate-500">Ofertë / Offer</div>
            </div>
          </div>
          <div className="text-right">
            <div className="font-mono font-bold text-lg">{offer.offerNumber}</div>
            <div className="text-xs text-slate-500">Data: {offer.offerDate}</div>
            {offer.validUntil && (
              <div className="text-xs text-slate-500">Vlen deri: {offer.validUntil}</div>
            )}
            <div className="text-xs mt-1 inline-block border border-slate-400 px-2 py-0.5 rounded">
              {st.label}
            </div>
          </div>
        </div>

        {/* Klienti */}
        <div className="mt-5 grid grid-cols-2 gap-6 text-sm">
          <div>
            <div className="font-semibold text-slate-800 mb-1">Për:</div>
            <div className="text-slate-700">{offer.clientName}</div>
            {offer.clientBusiness && (
              <div className="text-slate-600">{offer.clientBusiness}</div>
            )}
            {offer.clientPhones.length > 0 && (
              <div className="text-slate-600">{offer.clientPhones.join(', ')}</div>
            )}
            {offer.clientAddress && (
              <div className="text-slate-600">{offer.clientAddress}</div>
            )}
            {offer.clientLocation && <div className="text-slate-600">{offer.clientLocation}</div>}
          </div>
          <div className="text-right text-slate-600">
            <div className="font-semibold text-slate-800 mb-1">Nga:</div>
            <div>LIKAsys</div>
            <div className="text-xs text-slate-400">Server lokal · docs</div>
          </div>
        </div>

        {/* Artikujt */}
        <table className="mt-6 w-full text-sm border border-slate-400">
          <thead>
            <tr className="bg-slate-100">
              <th className="text-left px-3 py-2 border-b border-slate-400">#</th>
              <th className="text-left px-3 py-2 border-b border-slate-400">Produkti</th>
              <th className="text-left px-3 py-2 border-b border-slate-400">Modeli</th>
              <th className="text-center px-3 py-2 border-b border-slate-400">Sasia</th>
              <th className="text-right px-3 py-2 border-b border-slate-400">Çmimi</th>
              <th className="text-right px-3 py-2 border-b border-slate-400">Totali</th>
            </tr>
          </thead>
          <tbody>
            {offer.items.map((it, i) => (
              <tr key={i}>
                <td className="px-3 py-2 border-b border-slate-200">{i + 1}</td>
                <td className="px-3 py-2 border-b border-slate-200">
                  <div className="font-medium">{it.name}</div>
                  {it.description && (
                    <div className="text-xs text-slate-500">{it.description}</div>
                  )}
                </td>
                <td className="px-3 py-2 border-b border-slate-200 font-mono text-xs">
                  {it.model || '—'}
                </td>
                <td className="px-3 py-2 border-b border-slate-200 text-center">{it.quantity}</td>
                <td className="px-3 py-2 border-b border-slate-200 text-right font-mono">
                  {eur(it.unitPrice)}
                </td>
                <td className="px-3 py-2 border-b border-slate-200 text-right font-mono">
                  {eur(it.quantity * it.unitPrice)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Totale */}
        <div className="mt-4 flex justify-end">
          <div className="w-64 text-sm space-y-1.5">
            <div className="flex justify-between">
              <span className="text-slate-600">Nëntotali</span>
              <span className="font-mono">{eur(offer.subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">
                Zbritja {offer.discountType === 'percent' ? `(${offer.discountValue}%)` : ''}
              </span>
              <span className="font-mono">−{eur(discountAmount)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">
                Taksa {offer.taxPercent > 0 ? `(${offer.taxPercent}%)` : ''}
              </span>
              <span className="font-mono">{eur(taxAmount)}</span>
            </div>
            <div className="flex justify-between border-t-2 border-slate-800 pt-1.5 font-bold text-base">
              <span>GJITHSEJ</span>
              <span className="font-mono">{eur(offer.total)}</span>
            </div>
          </div>
        </div>

        {/* Shënimi */}
        {offer.note && (
          <div className="mt-5 text-sm">
            <div className="font-semibold text-slate-800">Kushtet / Shënimi:</div>
            <div className="text-slate-600 whitespace-pre-wrap mt-1">{offer.note}</div>
          </div>
        )}

        {/* Nënshkrimet */}
        <div className="mt-12 grid grid-cols-2 gap-10 text-xs text-slate-500">
          <div className="border-t border-slate-400 pt-1.5">Nënshkrimi i klientit</div>
          <div className="border-t border-slate-400 pt-1.5">Përgjegjësi</div>
        </div>

        <div className="mt-6 text-center text-[11px] text-slate-400 border-t border-slate-200 pt-3">
          Gjeneruar nga LIKAsys · {printedAt}
        </div>
      </div>
    </div>
  );
}
