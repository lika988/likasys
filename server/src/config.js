import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(SERVER_ROOT, '..');

export const config = {
  name: 'LIKAsys',
  version: '0.3.2',

  /** Adresa e dëgjimit — 0.0.0.0 lejon qasje nga LAN (telefonat). */
  host: process.env.LIKASYS_HOST || '0.0.0.0',
  port: Number(process.env.LIKASYS_PORT || 3000),

  /** Dosja e databazës dhe sekreteve (runtime, i ignoruar nga git). */
  dataDir: process.env.LIKASYS_DATA_DIR || path.join(SERVER_ROOT, 'data'),

  /** Build-i i UI-së që shërbehet nga serveri. */
  clientDist: process.env.LIKASYS_CLIENT_DIST || path.join(REPO_ROOT, 'client', 'dist'),
};

fs.mkdirSync(config.dataDir, { recursive: true });
