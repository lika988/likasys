import { db, getSetting, setSetting } from '../db.js';
import { authenticate, requireAdmin } from '../auth.js';
import { config } from '../config.js';

/**
 * Moduli 09 — Cilësimet (SystemSettingsPanel).
 * Çelësat e lejuar me parazgjedhjet e tyre; çdo ndryshim regjistrohet
 * te settings_audit (kush, çfarë, kur).
 */
export const SETTINGS_DEFAULTS = {
  // Profili i biznesit
  'business.name': '',
  'business.entityType': 'individual', // individual | llc | corporation | other
  'business.taxId': '',
  'business.address': '',
  'business.phone': '',
  'business.email': '',
  'business.website': '',
  'business.currency': 'EUR', // EUR | USD | tjetër (tekst i lirë)
  // Parazgjedhjet
  'defaults.taxRate': '0',
  'defaults.paymentTerms': 'Net 7',
  'defaults.invoiceFormat': 'INV-mm-dd-yy-###',
  // Modulet e dukshme në anësore (CSV e slug-ëve)
  'modules.enabled': 'clients,inventory,offers,invoices,service,staff,expenses,calendar',
};

const ALLOWED_KEYS = new Set(Object.keys(SETTINGS_DEFAULTS));
const MAX_VALUE_LEN = 500;

/** Harta aktuale: parazgjedhjet + vlerat e ruajtura. */
function currentSettings() {
  const out = {};
  for (const [key, fallback] of Object.entries(SETTINGS_DEFAULTS)) {
    out[key] = getSetting(key, fallback);
  }
  return out;
}

function logAudit(key, oldValue, newValue, username) {
  db.prepare(
    `INSERT INTO settings_audit (key, old_value, new_value, username)
     VALUES (?, ?, ?, ?)`
  ).run(key, String(oldValue ?? ''), String(newValue ?? ''), String(username ?? ''));
}

export default async function settingsRoutes(app) {
  // Harta e plotë e cilësimeve (autentifikim)
  app.get('/api/settings', { preHandler: authenticate }, async () => ({
    settings: currentSettings(),
  }));

  // Ruajtja (vetëm admin) — vetëm çelësa të lejuar, çdo ndryshim auditohet
  app.put(
    '/api/settings',
    { preHandler: [authenticate, requireAdmin] },
    async (req, reply) => {
      const incoming = req.body?.settings;
      if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
        return reply.code(400).send({ error: 'Struktura e duhur: { settings: { … } }' });
      }

      const updates = [];
      for (const [key, rawValue] of Object.entries(incoming)) {
        if (!ALLOWED_KEYS.has(key)) continue; // çelës i panjohur → injorohet
        const value = String(rawValue ?? '').slice(0, MAX_VALUE_LEN).trim();
        const old = getSetting(key, SETTINGS_DEFAULTS[key]);
        if (value === old) continue;
        updates.push({ key, old, value });
      }

      if (updates.length === 0) {
        return { settings: currentSettings(), changed: 0 };
      }

      const save = db.transaction((items) => {
        for (const u of items) {
          setSetting(u.key, u.value);
          logAudit(u.key, u.old, u.value, req.user.username);
        }
      });
      save(updates);

      app.log.info(
        `Cilësimet u përditësuan nga "${req.user.username}": ` +
          updates.map((u) => u.key).join(', ')
      );
      return { settings: currentSettings(), changed: updates.length };
    }
  );

  // Eksporti i plotë (JSON) — kopje rezervë / përdorim ligjor / migrim
  app.get('/api/settings/export', { preHandler: authenticate }, async (req, reply) => {
    const payload = {
      app: config.name,
      version: config.version,
      exportedAt: new Date().toISOString(),
      exportedBy: req.user.username,
      settings: currentSettings(),
    };
    reply.header(
      'Content-Disposition',
      `attachment; filename="likasys-cilesimet-v${config.version}.json"`
    );
    return payload;
  });

  // Historiku i ndryshimeve (vetëm admin) — audit trail
  app.get(
    '/api/settings/audit',
    { preHandler: [authenticate, requireAdmin] },
    async () => ({
      entries: db
        .prepare(
          `SELECT id, key, old_value AS oldValue, new_value AS newValue,
                  username, created_at AS createdAt
           FROM settings_audit ORDER BY id DESC LIMIT 100`
        )
        .all(),
    })
  );
}
