import { config } from '../config.js';
import { getNetworkInfo } from '../network.js';
import { authenticate, requireAdmin } from '../auth.js';
import { db, state, getSetting, setSetting } from '../db.js';
import { spawn } from 'node:child_process';
import fsp from 'node:fs/promises';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

// Të trija mund të mbishkruhen për testim (p.sh. server lokal mock)
const REPO = process.env.LIKASYS_GITHUB_REPO || 'lika988/likasys';
const GITHUB_API = process.env.LIKASYS_GITHUB_API || 'https://api.github.com';
const GITHUB_WEB = process.env.LIKASYS_GITHUB_WEB || 'https://github.com';

/** Rezultati i fundit i kontrollit ( në memorje ). */
let updateState = null;
/** true gjatë shkarkimit/instalimit — mbron nga klikime të dyfishta. */
let installing = false;
/** Progresi i shkarkimit (poll-ohe nga UI-ja gjatë instalimit). */
const updateProgress = { state: 'idle', received: 0, total: 0 };

function parseVersion(v) {
  const m = String(v || '').trim().replace(/^v/, '').match(/^(\d+)\.(\d+)\.(\d+)/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** a > b ? */
function isNewer(a, b) {
  const va = parseVersion(a);
  const vb = parseVersion(b);
  if (!va || !vb) return false;
  for (let i = 0; i < 3; i++) {
    if (va[i] !== vb[i]) return va[i] > vb[i];
  }
  return false;
}

/**
 * Rruga1 (kryesore): github.com/releases/latest → redirect te tag-u më i ri.
 * Përdoret faqja publike e GitHub-it (pa API, pa kufizim kërkesash) —
 * funksionon edhe kur rrjeti bllokon api.github.com.
 * Emri i skedarit të instaluesit është deterministik: LIKAsys-<ver>-Setup.exe.
 */
async function fetchLatestViaWeb() {
  const res = await fetch(`${GITHUB_WEB}/${REPO}/releases/latest`, {
    headers: { 'User-Agent': 'LIKAsys-Updater' },
    redirect: 'manual', // duam vetëm Location header-in, pa faqen
    signal: AbortSignal.timeout(8000),
  });
  const loc = res.headers.get('location') || '';
  const m = loc.match(/\/releases\/tag\/v?(\d+\.\d+\.\d+)/);
  if (!m) return null; // rrjeti bllokoi / s'ka release → bie te API
  const ver = m[1];
  const tag = `v${ver}`;
  return {
    tag_name: tag,
    html_url: `${GITHUB_WEB}/${REPO}/releases/tag/${tag}`,
    body: null,
    assets: [
      {
        name: `LIKAsys-${ver}-Setup.exe`,
        browser_download_url: `${GITHUB_WEB}/${REPO}/releases/download/${tag}/LIKAsys-${ver}-Setup.exe`,
      },
    ],
  };
}

/**
 * Rruga2 (fallback): api.github.com — me3 shtresa:
 * 1) /releases/latest
 * 2) /releases?per_page=5 (kur "latest" kthehet404/5xx)
 * 3) gabim i detajuar: statusi + mesazhi i GitHub + kufizim kërkesash
 */
async function fetchLatestViaApi() {
  const headers = {
    'User-Agent': 'LIKAsys-Updater',
    Accept: 'application/vnd.github+json',
  };
  let lastStatus = 0;
  let lastDetail = '';
  let lastHeaders = null;

  const attempt = async (url) => {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
    lastHeaders = res.headers;
    if (res.ok) return res.json();
    lastStatus = res.status;
    try {
      const body = await res.text();
      try {
        lastDetail = JSON.parse(body).message || body.slice(0, 160);
      } catch {
        lastDetail = body.slice(0, 160);
      }
    } catch {
      lastDetail = '';
    }
    return null;
  };

  // 1) Rruga kryesore
  let data = await attempt(`${GITHUB_API}/repos/${REPO}/releases/latest`);

  // 2) Fallback: lista e release-eve (i njëjti informacion, rrugë tjetër)
  if (!data && (lastStatus === 404 || lastStatus >= 500)) {
    const list = await attempt(`${GITHUB_API}/repos/${REPO}/releases?per_page=5`);
    if (Array.isArray(list)) {
      data = list.find((r) => r && !r.draft && !r.prerelease) || null;
    }
  }

  if (data) return data;

  // 3) Gabim i qartë për përdoruesin
  const rateLeft = lastHeaders?.get?.('x-ratelimit-remaining');
  throw new Error(
    `GitHub API: ${lastStatus}` +
      (lastDetail ? ` — ${lastDetail}` : '') +
      (lastStatus === 403 && rateLeft === '0'
        ? ' · kufizim kërkesash — provo pas disa minutash'
        : '') +
      ` (nga ${GITHUB_API})`
  );
}

/**
 * URL-ja e shkarkimit të instaluesit:
 * 1) aset i Release-it (kur ngarkohet normalisht), përndryshe
 * 2) skedari i kommituar në repo (releases/LIKAsys-<ver>-Setup.exe)
 *    → merret përmes api.github.com (i arritshëm nga çdo rrjet).
 */
function resolveDownloadUrl(latest, release) {
  const asset = (release.assets || []).find((a) =>
    /^LIKAsys-.*-Setup\.exe$/i.test(a.name || '')
  );
  if (asset?.browser_download_url) {
    return { url: asset.browser_download_url, acceptRaw: false };
  }
  return {
    url: `${GITHUB_API}/repos/${REPO}/contents/releases/LIKAsys-${latest}-Setup.exe`,
    acceptRaw: true,
  };
}

async function runCheck() {
  // Kanal me porosi / testim: p.sh. LIKASYS_UPDATE_LATEST=9.9.9
  const forced = process.env.LIKASYS_UPDATE_LATEST;
  if (forced) {
    const latest = String(forced).replace(/^v/, '');
    updateState = {
      current: config.version,
      latest,
      updateAvailable: isNewer(latest, config.version),
      url: `${GITHUB_API}/repos/${REPO}/contents/releases/LIKAsys-${latest}-Setup.exe`,
      acceptRaw: true,
      releaseUrl: null,
      notes: null,
      checkedAt: new Date().toISOString(),
      error: null,
    };
    return updateState;
  }
  try {
    // Së pari github.com (faqja publike — kalon edhe kur API-ja bllokohet),
    // pastaj api.github.com si fallback.
    let release = null;
    try {
      release = await fetchLatestViaWeb();
    } catch {
      /* rruga web dështoi → provo API-në */
    }
    if (!release) release = await fetchLatestViaApi();

    const latest = String(release.tag_name || '').replace(/^v/, '');
    const { url, acceptRaw } = resolveDownloadUrl(latest, release);
    updateState = {
      current: config.version,
      latest,
      updateAvailable: isNewer(latest, config.version),
      url,
      acceptRaw,
      releaseUrl: release.html_url,
      notes: String(release.body || '').slice(0, 1200),
      checkedAt: new Date().toISOString(),
      error: null,
    };
  } catch (e) {
    updateState = {
      current: config.version,
      latest: null,
      updateAvailable: false,
      url: null,
      releaseUrl: null,
      notes: null,
      checkedAt: new Date().toISOString(),
      error: `Kontrolli dështoi: ${e.message}`,
    };
  }
  return updateState;
}

async function downloadUpdate(state) {
  const dest = path.join(os.tmpdir(), `LIKAsys-${state.latest}-Setup.exe`);
  const headers = { 'User-Agent': 'LIKAsys-Updater' };
  if (state.acceptRaw) headers.Accept = 'application/vnd.github.raw';

  updateProgress.state = 'downloading';
  updateProgress.received = 0;
  updateProgress.total = 0;

  // Pa kufizim të kohës totale (instaluesi ~135 MB; lidhja e ngadaltë mund të zgjasë >5 min).
  // Ndërpritet vetëm nëse ndalon rrjedha e të dhënave për 60 sekonda.
  const STALL_MS = 60000;
  const controller = new AbortController();
  let stallTimer = null;
  const armStall = () => {
    clearTimeout(stallTimer);
    stallTimer = setTimeout(() => controller.abort(), STALL_MS);
  };
  const netErr = () => new Error('Shkarkimi u ndërpre — kontrollo lidhjen dhe provo sërish');
  armStall();
  let buf;
  try {
    let res;
    try {
      res = await fetch(state.url, { headers, signal: controller.signal });
    } catch {
      throw netErr();
    }
    if (!res.ok) throw new Error(`Shkarkimi dështoi (HTTP ${res.status})`);
    const total = Number(res.headers.get('content-length')) || 0;
    updateProgress.total = total;

    // Stream me raportim progresi (p.sh. "45.2 / 134 MB")
    if (res.body && typeof res.body.getReader === 'function') {
      const reader = res.body.getReader();
      const chunks = [];
      for (;;) {
        let r;
        try {
          r = await reader.read();
        } catch {
          throw netErr();
        }
        if (r.done) break;
        armStall();
        chunks.push(r.value);
        updateProgress.received += r.value.length;
      }
      buf = Buffer.concat(chunks);
    } else {
      buf = Buffer.from(await res.arrayBuffer());
      updateProgress.received = buf.length;
    }
  } finally {
    clearTimeout(stallTimer);
  }

  // Verifikim minimal: skedar PE (MZ) dhe madhësi reale
  if (buf.length < 10 * 1024 * 1024 || buf[0] !== 0x4d || buf[1] !== 0x5a) {
    updateProgress.state = 'idle';
    throw new Error('Skedari i shkarkuar nuk është instalues i vlefshëm');
  }
  await fsp.writeFile(dest, buf);
  updateProgress.state = 'ready';
  return dest;
}

export default async function systemRoutes(app) {
  /* ---------- Publike ---------- */
  app.get('/api/system/health', async () => ({
    ok: true,
    name: config.name,
    version: config.version,
    dataVersion: state.dataVersion,
    time: new Date().toISOString(),
    uptime: Math.round(process.uptime()),
  }));

  /* ---------- Backup & Rikthim (admin) ---------- */

  // Backup automatik ditor + në start
  async function autoBackup() {
    try {
      const dir = path.join(config.dataDir, 'backups');
      fs.mkdirSync(dir, { recursive: true });
      const stamp = new Date().toISOString().slice(0, 10);
      const dest = path.join(dir, `likasys-${stamp}.db`);
      if (!fs.existsSync(dest)) await db.backup(dest);
      // mbaj vetëm7 backup-et e fundit
      const files = fs
        .readdirSync(dir)
        .filter((f) => f.startsWith('likasys-') && f.endsWith('.db'))
        .sort();
      for (const f of files.slice(0, Math.max(files.length - 7, 0))) {
        fs.unlinkSync(path.join(dir, f));
      }
    } catch (e) {
      app.log.warn(`Backup automatik dështoi: ${e.message}`);
    }
  }
  autoBackup();
  setInterval(autoBackup, 24 * 60 * 60 * 1000).unref?.();

  // Shkarkim backup-i (kopje e sigurt me db.backup)
  app.get(
    '/api/system/backup',
    { preHandler: [authenticate, requireAdmin] },
    async (req, reply) => {
      const dir = path.join(config.dataDir, 'backups');
      fs.mkdirSync(dir, { recursive: true });
      const dest = path.join(dir, `likasys-manual-${Date.now()}.db`);
      await db.backup(dest);
      reply.header(
        'Content-Disposition',
        `attachment; filename="likasys-backup-${new Date().toISOString().slice(0, 10)}.db"`
      );
      reply.type('application/octet-stream');
      return reply.send(fs.createReadStream(dest));
    }
  );

  // Rikthim: pranon skedarin SQLite (base64) → vendoset si "pending" dhe
  // aplikohet në rilëshimin e radhës (i sigurt — pa shkrim mbi db të hapur)
  app.post(
    '/api/system/restore',
    { preHandler: [authenticate, requireAdmin] },
    async (req, reply) => {
      const b64 = req.body?.backup;
      if (!b64 || typeof b64 !== 'string') {
        return reply.code(400).send({ error: 'Mungon skedari i backup-it' });
      }
      let buf;
      try {
        buf = Buffer.from(b64, 'base64');
      } catch {
        return reply.code(400).send({ error: 'Base64 i pasaktë' });
      }
      if (buf.length < 100 || buf.subarray(0, 15).toString() !== 'SQLite format 3') {
        return reply.code(400).send({ error: 'Skedari nuk është backup i vlefshëm SQLite' });
      }
      const dest = path.join(config.dataDir, 'restore-pending.db');
      await fsp.writeFile(dest, buf);
      app.log.warn(`Rikthim u programua nga "${req.user.username}" (${buf.length} bytes)`);
      return { ok: true, restartRequired: true };
    }
  );

  /* ---------- Progresi i përditësimit ---------- */
  // (përdoret nga UI-ja gjatë shkarkimit të instaluesit)
  app.get('/api/system/update/progress', { preHandler: authenticate }, async () => ({
    ...updateProgress,
  }));

  app.get('/api/system/network', async () => getNetworkInfo());

  /* ---------- Përditësimet (kërkoje hyrje) ---------- */

  // Kontroll: a ka version të ri në GitHub?
  app.get('/api/system/update/check', { preHandler: authenticate }, async () =>
    runCheck()
  );

  // Instalim me një klik: shkarkon versionin e ri dhe e ekzekuton
  // instaluesin në modalitetin silent (/S). Instaluesi ndalon serverin e
  // vjetër, vendos skedarët e rinj dhe hap vetë programin e ri.
  app.post(
    '/api/system/update/install',
    { preHandler: authenticate },
    async (req, reply) => {
    if (installing) {
      return reply.code(409).send({ error: 'Përditësimi është duke u kryer tashmë' });
    }

    const state = updateState?.updateAvailable ? updateState : await runCheck();
    if (!state.updateAvailable) {
      return reply.code(400).send({ error: 'Nuk ka asnjë përditësim të disponueshëm' });
    }

    installing = true;
    try {
      const file = await downloadUpdate(state);
      updateProgress.state = 'installing';

      if (process.platform !== 'win32') {
        // Jo në Windows: skedari u verifikua, por instalimi kryhet vetëm atje.
        return {
          ok: false,
          downloaded: true,
          latest: state.latest,
          file,
          reason: 'jo-win32',
        };
      }

      // Përgjigja dërgohet PARA se instaluesi të ndalojë këtë proces.
      reply.send({ ok: true, latest: state.latest, installing: true });
      setTimeout(() => {
        try {
          const child = spawn(file, ['/S'], { detached: true, stdio: 'ignore' });
          child.unref();
        } catch {
          /* instaluesi nuk u ngrit — përdoruesi mund të instalojë manualisht */
        }
        // Mbyll programin e vjetër që instaluesi të mund të zëvendësojë skedarët
        // dhe porta3000 të lirohet për versionin e ri (runAfterFinish e hap vetë).
        setTimeout(() => {
          if (process.env.ELECTRON_RUN_AS_NODE === '1') {
            // Shell Electron: prindin (dritaren) + veten
            try { process.kill(process.ppid, 'SIGTERM'); } catch { /* mbyllur */ }
          }
          // Në të dyja rastet (Edge-nsis ose Electron): ndalo këtë server të vjetër
          try { process.exit(0); } catch { /* mbyllur */ }
        }, 1400).unref?.();
      }, 600).unref?.();
      return reply;
    } catch (e) {
      updateProgress.state = 'idle';
      return reply.code(500).send({ error: e.message });
    } finally {
      installing = false;
    }
  });

  /* ---------- Regjistri i auditit (vetëm admin) ---------- */
  app.get('/api/audit', { preHandler: [authenticate, requireAdmin] }, async (req) => {
    const limit = Math.min(Math.max(Number(req.query?.limit) || 200, 1), 1000);
    const rows = db
      .prepare('SELECT * FROM audit_log ORDER BY id DESC LIMIT ?')
      .all(limit);
    return {
      entries: rows.map((r) => ({
        id: r.id,
        username: r.username,
        method: r.method,
        path: r.path,
        status: r.status,
        at: r.created_at,
      })),
    };
  });

  /* ---------- Portali publik i faturës (me QR — pa hyrje) ---------- */
  // Tokeni gjenerohet nga fatura (POST /api/invoices/:id/qr-token)
  app.get('/api/public/invoice/:token', async (req, reply) => {
    const token = String(req.params.token || '').slice(0, 64);
    if (!/^[a-f0-9]{32,64}$/i.test(token)) {
      return reply.code(400).send({ error: 'Token i pasaktë' });
    }
    const row = db
      .prepare(
        `SELECT invoice_number, items, subtotal, discount, tax_rate, tax_amount,
                total, status, created_at, kind
         FROM invoices WHERE qr_token = ?`
      )
      .get(token);
    if (!row) return reply.code(404).send({ error: 'Fatura nuk u gjet' });
    let items = [];
    try {
      items = JSON.parse(row.items || '[]');
    } catch {
      items = [];
    }
    return {
      invoice: {
        number: row.invoice_number,
        kind: row.kind,
        items: items.map((it) => ({ name: it.name, qty: it.qty, price: it.price })),
        subtotal: row.subtotal,
        discount: row.discount,
        taxRate: row.tax_rate,
        taxAmount: row.tax_amount,
        total: row.total,
        status: row.status,
        createdAt: row.created_at,
      },
      business: {
        name: getSetting('business.name', ''),
        phone: getSetting('business.phone', ''),
        address: getSetting('business.address', ''),
        logoDataUrl: getSetting('business.logoDataUrl', ''),
      },
    };
  });

  /* ---------- Oferta publike (QR — klienti pranon ose refuzon pa hyrje) ---------- */
  // Tokeni gjenerohet nga oferta (POST /api/offers/:id/public-token).
  // Çmimet e blerjes NUK dalin kurrë këtu.
  const offerByToken = (token) =>
    db
      .prepare(
        `SELECT o.*, c.name AS client_name
         FROM offers o LEFT JOIN clients c ON c.id = o.client_id
         WHERE o.public_token = ?`
      )
      .get(token);

  app.get('/api/public/offer/:token', async (req, reply) => {
    const token = String(req.params.token || '').slice(0, 64);
    if (!/^[a-f0-9]{32,64}$/i.test(token)) {
      return reply.code(400).send({ error: 'Token i pasaktë' });
    }
    const row = offerByToken(token);
    if (!row) return reply.code(404).send({ error: 'Oferta nuk u gjet' });
    let items = [];
    try {
      items = JSON.parse(row.items || '[]');
    } catch {
      items = [];
    }
    const today = new Date().toISOString().slice(0, 10);
    return {
      offer: {
        number: row.offer_number,
        offerDate: row.offer_date,
        validUntil: row.valid_until,
        expired: Boolean(row.valid_until) && row.valid_until < today,
        status: row.status,
        responded: row.status === 'Accepted' || row.status === 'Rejected',
        respondedAt: row.responded_at || '',
        clientName: row.client_name || '',
        items: items.map((it) => ({
          name: it.name,
          description: it.description || '',
          qty: it.quantity,
          price: it.unitPrice,
          total: Math.round(Number(it.quantity) * Number(it.unitPrice) * 100) / 100,
        })),
        subtotal: row.subtotal,
        discountType: row.discount_type,
        discountValue: row.discount_value,
        taxPercent: row.tax_percent,
        total: row.total,
        note: row.note || '',
      },
      business: {
        name: getSetting('business.name', ''),
        phone: getSetting('business.phone', ''),
        address: getSetting('business.address', ''),
        logoDataUrl: getSetting('business.logoDataUrl', ''),
      },
    };
  });

  // Klienti pranon ose refuzon ofertën (vetëm një herë, nëse nuk ka skaduar)
  app.post('/api/public/offer/:token/respond', async (req, reply) => {
    const token = String(req.params.token || '').slice(0, 64);
    if (!/^[a-f0-9]{32,64}$/i.test(token)) {
      return reply.code(400).send({ error: 'Token i pasaktë' });
    }
    const row = offerByToken(token);
    if (!row) return reply.code(404).send({ error: 'Oferta nuk u gjet' });

    const decision = req.body?.decision;
    if (decision !== 'accept' && decision !== 'reject') {
      return reply.code(400).send({ error: 'Zgjedhja nuk është e vlefshme' });
    }
    if (row.status === 'Accepted' || row.status === 'Rejected') {
      return reply.code(409).send({ error: 'Kjo ofertë është përgjigjur tashmë' });
    }
    const today = new Date().toISOString().slice(0, 10);
    if (row.valid_until && row.valid_until < today) {
      return reply.code(410).send({ error: 'Oferta ka skaduar — kontakto dyqanin për një ofertë të re' });
    }
    const name = String(req.body?.name ?? '').trim().slice(0, 120);
    if (decision === 'accept' && name.length < 2) {
      return reply.code(400).send({ error: 'Shkruaj emrin tënd për ta pranuar ofertën' });
    }

    const status = decision === 'accept' ? 'Accepted' : 'Rejected';
    db.prepare(
      `UPDATE offers SET status = ?, responded_at = ?, responded_name = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(status, new Date().toISOString(), name, row.id);
    app.log.info(`Oferta ${row.offer_number} u ${decision === 'accept' ? 'pranua' : 'refuzua'} nga klienti (publik)`);
    return { ok: true, status };
  });

  /* ---------- Portali publik i klientit (QR — pa hyrje) ---------- */
  // Tokeni gjenerohet nga profili (POST /api/clients/:id/portal-token).
  // Klienti sheh faturat, borxhet dhe kthimet e veta.
  app.get('/api/public/client/:token', async (req, reply) => {
    const token = String(req.params.token || '').slice(0, 64);
    if (!/^[a-f0-9]{32,64}$/i.test(token)) {
      return reply.code(400).send({ error: 'Token i pasaktë' });
    }
    const c = db
      .prepare(
        'SELECT id, name, phones, email FROM clients WHERE portal_token = ?'
      )
      .get(token);
    if (!c) return reply.code(404).send({ error: 'Klienti nuk u gjet' });

    const s = db
      .prepare(
        `SELECT
           COALESCE(SUM(CASE WHEN kind = 'invoice' AND status != 'draft' THEN total END), 0) AS purchased,
           COALESCE(SUM(CASE WHEN kind = 'invoice' AND status != 'draft' THEN amount_paid END), 0) AS paid,
           COALESCE(SUM(CASE WHEN kind = 'invoice' AND status = 'issued' THEN total - amount_paid END), 0) AS owed,
           COALESCE(SUM(CASE WHEN kind = 'credit' THEN total END), 0) AS returned,
           COUNT(CASE WHEN kind = 'credit' OR status != 'draft' THEN 1 END) AS invoiceCount
         FROM invoices WHERE client_id = ?`
      )
      .get(c.id);

    const invoices = db
      .prepare(
        `SELECT invoice_number, kind, status, total, amount_paid, created_at
         FROM invoices WHERE client_id = ? AND (kind = 'credit' OR status != 'draft')
         ORDER BY created_at DESC, id DESC LIMIT 200`
      )
      .all(c.id);

    return {
      client: {
        name: c.name,
        phones: (() => {
          try {
            const p = JSON.parse(c.phones || '[]');
            return Array.isArray(p) ? p : [];
          } catch {
            return [];
          }
        })(),
        email: c.email || '',
      },
      summary: {
        purchased: s.purchased,
        paid: s.paid,
        owed: s.owed,
        returned: s.returned,
        invoiceCount: s.invoiceCount,
      },
      invoices: invoices.map((r) => ({
        number: r.invoice_number,
        kind: r.kind,
        status: r.status,
        total: r.total,
        // Borxhi i mbetur — llogaritet (s'ruhet si kolonë)
        balance:
          r.kind === 'credit'
            ? 0
            : Math.max(0, Math.round((r.total - r.amount_paid) * 100) / 100),
        createdAt: r.created_at,
      })),
      business: {
        name: getSetting('business.name', ''),
        phone: getSetting('business.phone', ''),
        address: getSetting('business.address', ''),
        logoDataUrl: getSetting('business.logoDataUrl', ''),
      },
    };
  });
}
