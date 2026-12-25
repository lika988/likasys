import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import QRCode from 'qrcode';
import { api } from '../../api.js';
import Icon from '../../components/Icon.jsx';

const TYPE_LABELS = {
  Individual: 'Individuale',
  Business: 'Biznes',
  VIP: 'VIP',
  Other: 'Tjetër',
};

const CHANNEL_LABELS = {
  whatsapp: 'WhatsApp',
  viber: 'Viber',
  phone: 'Telefon',
  email: 'Email',
};

function InfoRow({ label, value, mono = false }) {
  return (
    <div className="py-2.5 border-b border-slate-50 last:border-0 flex flex-col sm:flex-row sm:justify-between sm:gap-4">
      <dt className="text-sm text-slate-500 shrink-0">{label}</dt>
      <dd className={`text-sm text-slate-800 sm:text-right ${mono ? 'font-mono' : ''}`}>
        {value || <span className="text-slate-300">—</span>}
      </dd>
    </div>
  );
}

export default function ClientProfilePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [client, setClient] = useState(null);
  const [error, setError] = useState('');
  const [showDelete, setShowDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showPrint, setShowPrint] = useState(false);
  const [portalOpen, setPortalOpen] = useState(false);
  const [portalQr, setPortalQr] = useState('');
  const [portalLink, setPortalLink] = useState('');

  useEffect(() => {
    let alive = true;
    api(`/api/clients/${id}`)
      .then((res) => alive && setClient(res.client))
      .catch((e) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [id]);

  async function confirmDelete() {
    setDeleting(true);
    try {
      await api(`/api/clients/${id}`, { method: 'DELETE' });
      navigate('/clients', { replace: true });
    } catch (e) {
      setError(e.message);
      setDeleting(false);
      setShowDelete(false);
    }
  }

  if (error && !client) {
    return (
      <div className="text-center py-16 space-y-3">
        <div className="text-sm text-rose-600 bg-rose-50 border border-rose-100 rounded-lg px-4 py-3 inline-block">
          {error}
        </div>
        <div>
          <Link to="/clients" className="text-indigo-600 font-medium">
            ← Kthehu te klientët
          </Link>
        </div>
      </div>
    );
  }

  if (!client) {
    return <div className="py-16 text-center text-slate-400 text-sm">Duke ngarkuar…</div>;
  }

  const initial = (client.name || '?').slice(0, 1).toUpperCase();

  return (
    <div className="space-y-5 max-w-4xl">
      {/* Krye */}
      <div className="flex items-center gap-3">
        <Link
          to="/clients"
          className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
          title="Kthehu"
        >
          <Icon name="arrowLeft" className="h-4 w-4" />
        </Link>
        <span className="text-sm text-slate-400">Klientët / Profili</span>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-start gap-4 justify-between">
          <div className="flex items-start gap-4 min-w-0">
            <div className="w-14 h-14 rounded-2xl bg-indigo-600 text-white grid place-items-center text-xl font-bold shrink-0">
              {initial}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold text-slate-900">{client.name}</h2>
                <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                  {TYPE_LABELS[client.clientType] || client.clientType}
                </span>
                <span
                  className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                    client.status === 'active'
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {client.status === 'active' ? '● Aktiv' : '○ Joaktiv'}
                </span>
              </div>
              {client.businessName && (
                <p className="text-slate-500 mt-1">{client.businessName}</p>
              )}
              <p className="text-xs text-slate-400 mt-1 font-mono">
                #{client.id} · Krijuar {String(client.createdAt).slice(0, 16).replace('T', ' ')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            <Link
              to={`/clients/${client.id}/edit`}
              className="inline-flex items-center gap-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-medium rounded-lg px-3.5 py-2 text-sm transition"
            >
              <Icon name="edit" className="h-4 w-4" /> Ndrysho
            </Link>
            <button
              onClick={() => setShowPrint(true)}
              className="inline-flex items-center gap-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-medium rounded-lg px-3.5 py-2 text-sm transition"
            >
              <Icon name="file" className="h-4 w-4" /> Print
            </button>
            <button
              onClick={async () => {
                setPortalOpen(true);
                if (portalQr) return;
                try {
                  const d = await api(`/api/clients/${client.id}/portal-token`, {
                    method: 'POST',
                  });
                  const url = `${window.location.origin}/p/client/${d.token}`;
                  const img = await QRCode.toDataURL(url, { width: 220, margin: 1 });
                  setPortalLink(url);
                  setPortalQr(img);
                } catch (e) {
                  setError(e.message);
                  setPortalOpen(false);
                }
              }}
              className="inline-flex items-center gap-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-medium rounded-lg px-3.5 py-2 text-sm transition"
              title="QR i portali publik të klientit — faturat, borxhet, kthimet"
            >
              <Icon name="qr" className="h-4 w-4" /> Portal
            </button>
            <button
              onClick={() => setShowDelete(true)}
              className="inline-flex items-center gap-1.5 border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-medium rounded-lg px-3.5 py-2 text-sm transition"
            >
              <Icon name="trash" className="h-4 w-4" /> Fshi
            </button>
          </div>
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        {/* Të dhënat */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="font-semibold text-slate-900 mb-2">Të dhënat</h3>
          <dl>
            <InfoRow label="Telefonat" value={client.phones.join(', ')} mono />
            {client.email && <InfoRow label="Email" value={client.email} mono />}
            <InfoRow
              label="Kanale kontakti"
              value={client.channels.map((c) => CHANNEL_LABELS[c] || c).join(', ')}
            />
            <InfoRow label="Adresa" value={client.address} />
            <InfoRow label="Lokacioni" value={client.location} />
            <InfoRow label="Stafi i caktuar" value={client.assignedStaff} />
            <InfoRow label="Shënimi" value={client.note} />
            <InfoRow label="Ndryshuar së fundi" value={String(client.updatedAt).slice(0, 16)} />
          </dl>
        </div>

        {/* Tag-e + të dhënat e lidhura */}
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h3 className="font-semibold text-slate-900 mb-3">Tag-e</h3>
            {client.tags.length ? (
              <div className="flex flex-wrap gap-2">
                {client.tags.map((t) => (
                  <span
                    key={t}
                    className="bg-indigo-50 text-indigo-700 text-sm font-medium px-2.5 py-1 rounded-full"
                  >
                    {t}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-400">Asnjë tag</p>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h3 className="font-semibold text-slate-900 mb-1">Të dhënat e lidhura</h3>
            <p className="text-xs text-slate-400 mb-3">
              Lidhjet plotësohen automatikisht me modulet përkatëse.
            </p>
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'Fatura', icon: 'file' },
                { label: 'Ofertat', icon: 'tag' },
                { label: 'Blerjet', icon: 'box' },
                { label: 'Shërbimet', icon: 'wrench' },
              ].map((x) => (
                <div
                  key={x.label}
                  className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3 py-3 text-center"
                >
                  <Icon
                    name={x.icon}
                    className="h-4 w-4 text-slate-400 mx-auto"
                  />
                  <div className="text-lg font-bold text-slate-300 mt-1">0</div>
                  <div className="text-[11px] text-slate-400">{x.label}</div>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-slate-400 mt-3">
              Në ndërtim: modulet 03–05 lidhen këtu automatikisht.
            </p>
          </div>
        </div>
      </div>

      {/* Konfirmim fshirjeje */}
      {showDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6">
            <div className="w-11 h-11 rounded-full bg-rose-50 text-rose-600 grid place-items-center">
              <Icon name="trash" className="h-5 w-5" />
            </div>
            <h3 className="font-semibold text-slate-900 mt-4">Fshi klientin?</h3>
            <p className="text-sm text-slate-500 mt-2">
              <span className="font-medium text-slate-700">{client.name}</span> do të hiqet
              përgjithmonë nga sistemi. Kjo veprim nuk mund të zhbëhet.
            </p>
            {error && (
              <div className="mt-3 text-sm text-rose-600 bg-rose-50 border border-rose-100 rounded-lg px-3 py-2">
                {error}
              </div>
            )}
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

      {/* Portal publik i klientit (QR) */}
      {portalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 grid place-items-center p-4 no-print"
          onClick={() => setPortalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl p-6 w-full max-w-sm text-center space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="font-semibold text-slate-900">Portal i klientit</div>
            {portalQr ? (
              <img src={portalQr} alt="QR" className="mx-auto rounded-lg" />
            ) : (
              <div className="py-10 text-slate-400 text-sm">Duke gjeneruar…</div>
            )}
            <p className="text-xs text-slate-500">
              Klienti skanon dhe sheh faturat, borxhet dhe kthimet e tij — pa hyrje në
              sistem.
            </p>
            <div className="flex gap-2 justify-center">
              <button
                onClick={() => navigator.clipboard?.writeText(portalLink)}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium"
              >
                Kopjo lidhjen
              </button>
              <button
                onClick={() => setPortalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50"
              >
                Mbyll
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Print */}
      {showPrint && <PrintSheet client={client} onClose={() => setShowPrint(false)} />}
    </div>
  );
}

/** Fletë printimi A4 — profili i klientit + të dhënat e lidhura. */
function PrintSheet({ client, onClose }) {
  const printedAt = new Date().toLocaleString('sq-AL');

  return (
    <div className="print-sheet fixed inset-0 z-50 bg-slate-200 overflow-y-auto p-4 sm:p-8">
      <div className="no-print max-w-[210mm] mx-auto flex gap-2 mb-4">
        <button
          onClick={() => window.print()}
          className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-lg px-5 py-2.5 text-sm transition"
        >
          Printoj
        </button>
        <button
          onClick={onClose}
          className="bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-medium rounded-lg px-5 py-2.5 text-sm transition"
        >
          Mbyll
        </button>
      </div>

      <div className="max-w-[210mm] mx-auto bg-white p-8 sm:p-10 shadow-xl text-slate-900">
        {/* Krye printimi */}
        <div className="flex items-start justify-between border-b-2 border-slate-900 pb-4">
          <div className="flex items-center gap-3">
            <img src="/logo.png" alt="" className="w-10 h-10 rounded-lg" />
            <div>
              <div className="font-bold text-lg leading-tight">LIKAsys</div>
              <div className="text-xs text-slate-500">Profili i klientit</div>
            </div>
          </div>
          <div className="text-right text-xs text-slate-500">
            <div>#: {client.id}</div>
            <div>Printuar: {printedAt}</div>
          </div>
        </div>

        {/* Emri */}
        <div className="mt-6">
          <h1 className="text-2xl font-bold">{client.name}</h1>
          {client.businessName && (
            <p className="text-slate-600">{client.businessName}</p>
          )}
          <div className="mt-2 text-sm text-slate-600">
            {TYPE_LABELS[client.clientType] || client.clientType} ·{' '}
            {client.status === 'active' ? 'Aktiv' : 'Joaktiv'}
          </div>
        </div>

        {/* Të dhënat */}
        <div className="mt-6 grid grid-cols-2 gap-x-8 gap-y-1.5 text-sm">
          <PrintField label="Telefonat" value={client.phones.join(', ')} />
          {client.email && <PrintField label="Email" value={client.email} />}
          <PrintField
            label="Kanale"
            value={
              client.channels.map((c) => CHANNEL_LABELS[c] || c).join(', ') || '—'
            }
          />
          <PrintField label="Adresa" value={client.address} />
          <PrintField label="Lokacioni" value={client.location} />
          <PrintField label="Stafi" value={client.assignedStaff} />
          <PrintField label="Krijuar" value={String(client.createdAt).slice(0, 16)} />
        </div>

        {client.note && (
          <div className="mt-4 text-sm">
            <div className="font-semibold text-slate-800">Shënim:</div>
            <div className="text-slate-600 whitespace-pre-wrap">{client.note}</div>
          </div>
        )}

        {client.tags.length > 0 && (
          <div className="mt-4 text-sm">
            <div className="font-semibold text-slate-800 mb-1">Tag-e:</div>
            <div className="flex flex-wrap gap-1.5">
              {client.tags.map((t) => (
                <span
                  key={t}
                  className="border border-slate-400 px-2 py-0.5 rounded-full text-xs"
                >
                  {t}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Të dhënat e lidhura */}
        <div className="mt-6">
          <div className="font-semibold text-slate-800 text-sm mb-2">
            Të dhënat e lidhura (sistem)
          </div>
          <table className="w-full text-sm border border-slate-300">
            <thead>
              <tr className="bg-slate-100">
                <th className="text-left px-3 py-1.5 border-b border-slate-300">Moduli</th>
                <th className="text-left px-3 py-1.5 border-b border-slate-300">Regjistrime</th>
                <th className="text-left px-3 py-1.5 border-b border-slate-300">Statusi</th>
              </tr>
            </thead>
            <tbody>
              {[
                ['Fatura (04)', 0, 'Në ndërtim'],
                ['Ofertat (03)', 0, 'Në ndërtim'],
                ['Blerjet / Inventari (02)', 0, 'Në ndërtim'],
                ['Shërbimet (05)', 0, 'Në ndërtim'],
              ].map(([label, count, status]) => (
                <tr key={label}>
                  <td className="px-3 py-1.5 border-b border-slate-200">{label}</td>
                  <td className="px-3 py-1.5 border-b border-slate-200">{count}</td>
                  <td className="px-3 py-1.5 border-b border-slate-200 text-slate-500">
                    {status}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Nënshkrimet */}
        <div className="mt-10 grid grid-cols-2 gap-10 text-xs text-slate-500">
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

function PrintField({ label, value }) {
  return (
    <div className="flex gap-2 border-b border-slate-100 py-1">
      <span className="text-slate-500 w-28 shrink-0">{label}:</span>
      <span className="text-slate-800">{value || '—'}</span>
    </div>
  );
}
