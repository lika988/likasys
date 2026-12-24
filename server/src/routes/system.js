import { config } from '../config.js';
import { getNetworkInfo } from '../network.js';
import { authenticate } from '../auth.js';
import { spawn } from 'node:child_process';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

// Të trija mund të mbishkruhen për testim (p.sh. server lokal mock)
const REPO = process.env.LIKASYS_GITHUB_REPO || 'lika988/likasys';
const GITHUB_API = process.env.LIKASYS_GITHUB_API || 'https://api.github.com';
const GITHUB_WEB = process.env.LIKASYS_GITHUB_WEB || 'https://github.com';

/** Rezultati i fundit i kontrollit ( në memorje ). */
let updateState = null;
/** true gjatë shkarkimit/instalimit — mbron nga klikime të dyfishta. */
let installing = false;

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

  const res = await fetch(state.url, { headers, signal: AbortSignal.timeout(120000) });
  if (!res.ok) throw new Error(`Shkarkimi dështoi (HTTP ${res.status})`);
  const buf = Buffer.from(await res.arrayBuffer());

  // Verifikim minimal: skedar PE (MZ) dhe madhësi reale
  if (buf.length < 10 * 1024 * 1024 || buf[0] !== 0x4d || buf[1] !== 0x5a) {
    throw new Error('Skedari i shkarkuar nuk është instalues i vlefshëm');
  }
  await fsp.writeFile(dest, buf);
  return dest;
}

export default async function systemRoutes(app) {
  /* ---------- Publike ---------- */
  app.get('/api/system/health', async () => ({
    ok: true,
    name: config.name,
    version: config.version,
    time: new Date().toISOString(),
    uptime: Math.round(process.uptime()),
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
      return reply.code(500).send({ error: e.message });
    } finally {
      installing = false;
    }
  });
}
