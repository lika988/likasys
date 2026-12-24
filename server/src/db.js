import path from 'node:path';
import Database from 'better-sqlite3';
import { config } from './config.js';

const dbPath = path.join(config.dataDir, 'likasys.db');

export const db = new Database(dbPath);

db.pragma('journal_mode = WAL'); // lexime paralele nga shumë pajisje (telefon + PC)
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');

/**
 * Skema bazë (Faza 1–2).
 * Tabelat e moduleve (clients, products, offers, …) shtohen këtu
 * me secilin modul — gjithmonë me CREATE TABLE IF NOT EXISTS.
 */
const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT    NOT NULL,
  full_name     TEXT    NOT NULL DEFAULT '',
  role          TEXT    NOT NULL DEFAULT 'admin' CHECK (role IN ('admin','manager','staff')),
  status        TEXT    NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS clients (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  name           TEXT    NOT NULL,
  phones         TEXT    NOT NULL DEFAULT '[]',
  channels       TEXT    NOT NULL DEFAULT '[]',
  address        TEXT    NOT NULL DEFAULT '',
  location       TEXT    NOT NULL DEFAULT '',
  business_name  TEXT    NOT NULL DEFAULT '',
  note           TEXT    NOT NULL DEFAULT '',
  client_type    TEXT    NOT NULL DEFAULT 'Individual'
                 CHECK (client_type IN ('Individual','Business','VIP','Other')),
  tags           TEXT    NOT NULL DEFAULT '[]',
  assigned_staff TEXT    NOT NULL DEFAULT '',
  status         TEXT    NOT NULL DEFAULT 'active'
                 CHECK (status IN ('active','inactive')),
  created_at     TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_clients_name ON clients (name COLLATE NOCASE);

CREATE TABLE IF NOT EXISTS categories (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  description TEXT    NOT NULL DEFAULT '',
  status      TEXT    NOT NULL DEFAULT 'active'
              CHECK (status IN ('active','inactive')),
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS products (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  name            TEXT    NOT NULL,
  model           TEXT    NOT NULL DEFAULT '',
  serial_number   TEXT    NOT NULL DEFAULT '',
  description     TEXT    NOT NULL DEFAULT '',
  category_id     INTEGER NOT NULL REFERENCES categories(id),
  stock_quantity  INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
  purchase_price  REAL    NOT NULL DEFAULT 0 CHECK (purchase_price >= 0),
  selling_price   REAL    NOT NULL DEFAULT 0 CHECK (selling_price >= 0),
  supplier        TEXT    NOT NULL DEFAULT '',
  sku             TEXT    NOT NULL DEFAULT '',
  barcode         TEXT    NOT NULL DEFAULT '',
  warranty_period TEXT    NOT NULL DEFAULT '',
  tags            TEXT    NOT NULL DEFAULT '[]',
  status          TEXT    NOT NULL DEFAULT 'active'
                  CHECK (status IN ('active','inactive')),
  created_at      TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_products_category ON products (category_id);
CREATE INDEX IF NOT EXISTS idx_products_name ON products (name COLLATE NOCASE);

CREATE TABLE IF NOT EXISTS offers (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  offer_number   TEXT    NOT NULL UNIQUE,
  client_id      INTEGER NOT NULL REFERENCES clients(id),
  offer_date     TEXT    NOT NULL,
  valid_until    TEXT    NOT NULL DEFAULT '',
  note           TEXT    NOT NULL DEFAULT '',
  status         TEXT    NOT NULL DEFAULT 'Draft'
                 CHECK (status IN ('Draft','Sent','Accepted','Rejected')),
  subtotal       REAL    NOT NULL DEFAULT 0,
  discount_type  TEXT    NOT NULL DEFAULT 'percent'
                 CHECK (discount_type IN ('percent','fixed')),
  discount_value REAL    NOT NULL DEFAULT 0,
  tax_percent    REAL    NOT NULL DEFAULT 0,
  total          REAL    NOT NULL DEFAULT 0,
  items          TEXT    NOT NULL DEFAULT '[]',
  created_at     TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_offers_client ON offers (client_id);
CREATE INDEX IF NOT EXISTS idx_offers_number ON offers (offer_number);

CREATE TABLE IF NOT EXISTS offer_templates (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  payload    TEXT    NOT NULL,
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS offer_attachments (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  offer_id    INTEGER NOT NULL REFERENCES offers(id) ON DELETE CASCADE,
  filename    TEXT    NOT NULL,
  stored_name TEXT    NOT NULL,
  mime        TEXT    NOT NULL DEFAULT '',
  size        INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- Faturat (moduli04 — POS)
CREATE TABLE IF NOT EXISTS invoices (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_number TEXT    NOT NULL UNIQUE,
  client_id      INTEGER REFERENCES clients(id),
  items          TEXT    NOT NULL DEFAULT '[]',
  subtotal       REAL    NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  discount       REAL    NOT NULL DEFAULT 0 CHECK (discount >= 0),
  tax_rate       REAL    NOT NULL DEFAULT 0 CHECK (tax_rate >= 0),
  tax_amount     REAL    NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  total          REAL    NOT NULL DEFAULT 0 CHECK (total >= 0),
  payment_method TEXT    NOT NULL DEFAULT 'cash'
                   CHECK (payment_method IN ('cash','card','mobile','split')),
  amount_paid    REAL    NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  change_due     REAL    NOT NULL DEFAULT 0 CHECK (change_due >= 0),
  status         TEXT    NOT NULL DEFAULT 'draft'
                   CHECK (status IN ('draft','issued','paid')),
  notes          TEXT    NOT NULL DEFAULT '',
  created_by     TEXT    NOT NULL DEFAULT '',
  created_at     TEXT    NOT NULL DEFAULT (datetime('now')),
  paid_at        TEXT
);

CREATE INDEX IF NOT EXISTS idx_invoices_client ON invoices (client_id);
CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices (status);

-- Historiku i ndryshimeve të cilësimeve (audit trail — moduli 09)
CREATE TABLE IF NOT EXISTS settings_audit (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  key        TEXT NOT NULL,
  old_value  TEXT NOT NULL DEFAULT '',
  new_value  TEXT NOT NULL DEFAULT '',
  username   TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`;

db.exec(SCHEMA);

/** Lexo një cilësim (key -> value), me fallback. */
export function getSetting(key, fallback = null) {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : fallback;
}

/** Ruaj/mbi-shkruaj një cilësim. */
export function setSetting(key, value) {
  db.prepare(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  ).run(key, String(value));
}

/** Sa përdorues ekzistojnë? (setup-i i parë kryhet vetëm kur = 0) */
export function countUsers() {
  return db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
}
