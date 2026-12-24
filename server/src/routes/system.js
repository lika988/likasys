import { config } from '../config.js';
import { getNetworkInfo } from '../network.js';

/**
 * Rruga publike e rrjetit:
 * - përdoret nga faqja e hyrjes (URL-ja e telefonit pa u kyçur)
 * - nga faqja "Rrjeti" (QR + adresat)
 * - nga tray-i i Electron
 */
export default async function systemRoutes(app) {
  app.get('/api/system/health', async () => ({
    ok: true,
    name: config.name,
    version: config.version,
    time: new Date().toISOString(),
    uptime: Math.round(process.uptime()),
  }));

  app.get('/api/system/network', async () => getNetworkInfo());
}
