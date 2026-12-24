import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { api } from '../api.js';
import Icon from '../components/Icon.jsx';
import CopyButton from '../components/CopyButton.jsx';

/** Kartë me QR për një adresë (LAN ose Tailscale). */
function QrCard({ title, desc, url, tone }) {
  const [qr, setQr] = useState('');

  useEffect(() => {
    let alive = true;
    if (url) {
      QRCode.toDataURL(url, {
        width: 260,
        margin: 1,
        color: { dark: '#0f172a', light: '#ffffff' },
      })
        .then((d) => alive && setQr(d))
        .catch(() => {});
    }
    return () => {
      alive = false;
    };
  }, [url]);

  const tones = {
    green: 'border-emerald-200 bg-emerald-50/40',
    violet: 'border-violet-200 bg-violet-50/40',
  };

  return (
    <div className={`rounded-2xl border p-5 ${tones[tone] || 'border-slate-200 bg-white'}`}>
      <div className="flex items-center gap-2 mb-1">
        <h3 className="font-semibold text-slate-900">{title}</h3>
        <span
          className={`w-2 h-2 rounded-full ${url ? 'bg-emerald-500' : 'bg-slate-300'}`}
        />
      </div>
      <p className="text-sm text-slate-500 mb-4">{desc}</p>

      {url ? (
        <div className="flex flex-col items-center gap-3">
          <div className="bg-white p-3 rounded-xl shadow-sm border border-slate-100">
            {qr ? (
              <img src={qr} alt={`QR për ${url}`} width={200} height={200} />
            ) : (
              <div className="w-[200px] h-[200px] animate-pulse bg-slate-100 rounded" />
            )}
          </div>
          <div className="w-full flex items-center gap-2 bg-white rounded-lg border border-slate-200 px-3 py-2">
            <span className="font-mono text-sm text-slate-700 truncate flex-1">{url}</span>
            <CopyButton text={url} />
          </div>
        </div>
      ) : (
        <div className="text-sm text-slate-500 bg-white rounded-lg border border-dashed border-slate-300 p-4">
          Jo i disponueshëm — shih hapat më poshtë.
        </div>
      )}
    </div>
  );
}

export default function NetworkPage() {
  const [net, setNet] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/api/system/network')
      .then(setNet)
      .catch((e) => setError(e.message));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Rrjeti & Lidhja</h2>
        <p className="text-slate-500 mt-1">
          Si të hysh në LIKAsys nga telefoni — lokal ose nga jashtë.
        </p>
      </div>

      {error && (
        <div className="text-sm text-rose-600 bg-rose-50 border border-rose-100 rounded-lg px-4 py-3">
          {error}
        </div>
      )}
      {!net && !error && (
        <div className="text-slate-400 text-sm">Duke lexuar info e rrjetit…</div>
      )}

      {net && (
        <>
          <div className="grid gap-5 md:grid-cols-2">
            <QrCard
              title="Rrjeti lokal (Wi-Fi)"
              desc="Telefoni duhet të jetë në të njëjtin Wi-Fi me PC-në. Skano QR-në ose shkruaj adresën."
              url={net.lan?.url}
              tone="green"
            />
            <QrCard
              title="Tailscale (jashtë shtëpisë)"
              desc="Punon nga kudo në botë — pa port-forwarding, enkriptuar me WireGuard."
              url={net.tailscale?.url}
              tone="violet"
            />
          </div>

          {!net.tailscale && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="font-semibold text-slate-900 flex items-center gap-2">
                <Icon name="shield" className="h-5 w-5 text-indigo-600" />
                Aktivizo qasjen nga jashtë me Tailscale
              </h3>
              <ol className="mt-3 space-y-2 text-sm text-slate-600 list-decimal list-inside">
                <li>
                  Instalo{' '}
                  <a
                    className="text-indigo-600 font-medium underline"
                    href="https://tailscale.com/download"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Tailscale
                  </a>{' '}
                  në PC dhe në telefon
                </li>
                <li>Kyçu me të njëjtin llogari në të dy pajisjet</li>
                <li>
                  Rifresko këtë faqe — adresa <span className="font-mono">100.x.y.z</span> do
                  të shfaqet lart
                </li>
                <li>Hap adresën në telefon, kudo që të jesh</li>
              </ol>
              <p className="mt-3 text-xs text-slate-400">
                Pa Tailscale, LIKAsys punon normalisht vetëm në rrjetin lokal.
              </p>
            </div>
          )}

          {/* Info serveri */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h3 className="font-semibold text-slate-900 mb-3">Info e serverit</h3>
            <dl className="grid gap-x-6 text-sm sm:grid-cols-2">
              <div className="flex justify-between border-b border-slate-100 py-2 gap-4">
                <dt className="text-slate-500 shrink-0">Hosti</dt>
                <dd className="font-mono text-slate-800 truncate">{net.hostname}</dd>
              </div>
              <div className="flex justify-between border-b border-slate-100 py-2 gap-4">
                <dt className="text-slate-500 shrink-0">Porti</dt>
                <dd className="font-mono text-slate-800">{net.port}</dd>
              </div>
              <div className="flex justify-between border-b border-slate-100 py-2 gap-4">
                <dt className="text-slate-500 shrink-0">IP lokale</dt>
                <dd className="font-mono text-slate-800 truncate">
                  {net.lan?.ip || '—'}
                </dd>
              </div>
              <div className="flex justify-between border-b border-slate-100 py-2 gap-4">
                <dt className="text-slate-500 shrink-0">IP Tailscale</dt>
                <dd className="font-mono text-slate-800 truncate">
                  {net.tailscale?.ip || 'jo aktiv'}
                </dd>
              </div>
            </dl>
          </div>
        </>
      )}
    </div>
  );
}
