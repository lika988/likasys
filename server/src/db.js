import path from 'node:path';
import fs from 'node:fs';
import Database from 'better-sqlite3';
import { config } from './config.js';

const dbPath = path.join(config.dataDir, 'likasys.db');

/* Rikthim nga backup: skedari "restore-pending.db" zëvendëson databazën
   PARA hapjes — kështu rikthimi është i sigurt (pa shkrim mbi db të hapur). */
const pending = path.join(config.dataDir, 'restore-pending.db');
if (fs.existsSync(pending)) {
  try {
    const preDir = path.join(config.dataDir, 'backups');
    fs.mkdirSync(preDir, { recursive: true });
    if (fs.existsSync(dbPath)) {
      fs.copyFileSync(dbPath, path.join(preDir, `pre-restore-${Date.now()}.db`));
    }
    // Hiq WAL/SHM të DB-së së vjetre — përndryshe përziejnë faqet e tyre me
    // skedarin e rikthyer (dëmton fjalëkalimet/të dhënat).
    for (const suffix of ['-wal', '-shm']) {
      try {
        fs.unlinkSync(dbPath + suffix);
      } catch {
        /* s'ekziston — në rregull */
      }
    }
    fs.copyFileSync(pending, dbPath);
    fs.unlinkSync(pending);
    console.log('[db] Rikthim nga backup u aplikua me sukses.');
  } catch (e) {
    console.error('[db] Rikthimi dështoi:', e.message);
  }
}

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

-- Shërbim & Kthim (moduli05)
CREATE TABLE IF NOT EXISTS service_tickets (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_number  TEXT    NOT NULL UNIQUE,
  client_id      INTEGER REFERENCES clients(id),
  product_id     INTEGER REFERENCES products(id),
  device         TEXT    NOT NULL DEFAULT '',
  model          TEXT    NOT NULL DEFAULT '',
  serial_number  TEXT    NOT NULL DEFAULT '',
  problem        TEXT    NOT NULL DEFAULT '',
  diagnostics    TEXT    NOT NULL DEFAULT '',
  technician     TEXT    NOT NULL DEFAULT '',
  status         TEXT    NOT NULL DEFAULT 'received'
                   CHECK (status IN ('received','diagnosed','in_progress','repaired','delivered')),
  cost           REAL    NOT NULL DEFAULT 0 CHECK (cost >= 0),
  warranty       INTEGER NOT NULL DEFAULT 0,
  parts_used     TEXT    NOT NULL DEFAULT '[]',
  parts_deducted INTEGER NOT NULL DEFAULT 0,
  notes          TEXT    NOT NULL DEFAULT '',
  created_by     TEXT    NOT NULL DEFAULT '',
  created_at     TEXT    NOT NULL DEFAULT (datetime('now')),
  delivered_at   TEXT
);

CREATE TABLE IF NOT EXISTS returns (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  return_number     TEXT    NOT NULL UNIQUE,
  client_id         INTEGER REFERENCES clients(id),
  invoice_number    TEXT    NOT NULL DEFAULT '',
  product_id        INTEGER REFERENCES products(id),
  reason            TEXT    NOT NULL DEFAULT 'other'
                      CHECK (reason IN ('defective','wrong','warranty','other')),
  condition_state   TEXT    NOT NULL DEFAULT 'used'
                      CHECK (condition_state IN ('new','used','damaged')),
  restock           INTEGER NOT NULL DEFAULT 1,
  restock_location  TEXT    NOT NULL DEFAULT 'main'
                      CHECK (restock_location IN ('main','repair','scrap','other')),
  status            TEXT    NOT NULL DEFAULT 'pending'
                      CHECK (status IN ('pending','approved','rejected','completed')),
  note              TEXT    NOT NULL DEFAULT '',
  created_by        TEXT    NOT NULL DEFAULT '',
  created_at        TEXT    NOT NULL DEFAULT (datetime('now')),
  processed_at      TEXT
);

-- Stafi (moduli06)
CREATE TABLE IF NOT EXISTS staff (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name  TEXT    NOT NULL,
  phone      TEXT    NOT NULL DEFAULT '',
  location   TEXT    NOT NULL DEFAULT '',
  role       TEXT    NOT NULL DEFAULT 'technician'
               CHECK (role IN ('technician','installer','driver','supervisor','other')),
  status     TEXT    NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  note       TEXT    NOT NULL DEFAULT '',
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS staff_payments (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  staff_id   INTEGER NOT NULL REFERENCES staff(id),
  type       TEXT    NOT NULL DEFAULT 'per_job'
               CHECK (type IN ('per_job','per_day','monthly')),
  amount     REAL    NOT NULL DEFAULT 0 CHECK (amount >= 0),
  pay_date   TEXT    NOT NULL DEFAULT (date('now')),
  status     TEXT    NOT NULL DEFAULT 'paid' CHECK (status IN ('paid','unpaid','pending')),
  job_ref    TEXT    NOT NULL DEFAULT '',
  notes      TEXT    NOT NULL DEFAULT '',
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Shpenzimet (moduli07)
CREATE TABLE IF NOT EXISTS expenses (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  type            TEXT    NOT NULL DEFAULT 'other',
  amount          REAL    NOT NULL DEFAULT 0 CHECK (amount >= 0),
  paid_by         TEXT    NOT NULL DEFAULT 'company'
                    CHECK (paid_by IN ('company','staff','client')),
  payment_method  TEXT    NOT NULL DEFAULT 'cash'
                    CHECK (payment_method IN ('cash','card','bank','mobile','other')),
  linked_module   TEXT    NOT NULL DEFAULT '',
  linked_record   TEXT    NOT NULL DEFAULT '',
  expense_date    TEXT    NOT NULL DEFAULT (date('now')),
  recurring       INTEGER NOT NULL DEFAULT 0,
  notes           TEXT    NOT NULL DEFAULT '',
  created_by      TEXT    NOT NULL DEFAULT '',
  created_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses (expense_date);

-- Kalendari (moduli08)
CREATE TABLE IF NOT EXISTS events (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  title          TEXT    NOT NULL,
  module         TEXT    NOT NULL DEFAULT 'manual'
                   CHECK (module IN ('invoice','job','staff','service','expense','return','manual')),
  linked_record  TEXT    NOT NULL DEFAULT '',
  client_id      INTEGER REFERENCES clients(id),
  staff_name     TEXT    NOT NULL DEFAULT '',
  location       TEXT    NOT NULL DEFAULT '',
  start_at       TEXT    NOT NULL,
  end_at         TEXT    NOT NULL DEFAULT '',
  status         TEXT    NOT NULL DEFAULT 'scheduled'
                   CHECK (status IN ('scheduled','completed','cancelled')),
  repeat_rule    TEXT    NOT NULL DEFAULT 'none'
                   CHECK (repeat_rule IN ('none','daily','weekly','monthly')),
  notes          TEXT    NOT NULL DEFAULT '',
  created_by     TEXT    NOT NULL DEFAULT '',
  created_at     TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_events_start ON events (start_at);

-- Historiku i ndryshimeve të cilësimeve (audit trail — moduli 09)
CREATE TABLE IF NOT EXISTS settings_audit (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  key        TEXT NOT NULL,
  old_value  TEXT NOT NULL DEFAULT '',
  new_value  TEXT NOT NULL DEFAULT '',
  username   TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Audit i plotë i veprimeve (kush, çfarë, kur — moduli i përmirësimeve)
CREATE TABLE IF NOT EXISTS audit_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  method     TEXT NOT NULL,
  path       TEXT NOT NULL,
  username   TEXT NOT NULL DEFAULT '',
  status     INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Furnitorët (moduli 02b — Furnitorët X + historia e çmimeve të blerjes)
CREATE TABLE IF NOT EXISTS suppliers (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL,
  phone       TEXT    NOT NULL DEFAULT '',
  email       TEXT    NOT NULL DEFAULT '',
  address     TEXT    NOT NULL DEFAULT '',
  note        TEXT    NOT NULL DEFAULT '',
  status      TEXT    NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_suppliers_name ON suppliers (name COLLATE NOCASE);

CREATE TABLE IF NOT EXISTS supplier_purchases (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  supplier_id   INTEGER NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
  batch         TEXT    NOT NULL,
  product_id    INTEGER REFERENCES products(id) ON DELETE SET NULL,
  product_name  TEXT    NOT NULL DEFAULT '',
  quantity      INTEGER NOT NULL CHECK (quantity > 0),
  unit_cost     REAL    NOT NULL CHECK (unit_cost >= 0),
  total         REAL    NOT NULL DEFAULT 0 CHECK (total >= 0),
  note          TEXT    NOT NULL DEFAULT '',
  purchase_date TEXT    NOT NULL DEFAULT (date('now')),
  created_by    TEXT    NOT NULL DEFAULT '',
  created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_supplier_purchases_supplier ON supplier_purchases (supplier_id);
CREATE INDEX IF NOT EXISTS idx_supplier_purchases_product ON supplier_purchases (product_id);

`;

db.exec(SCHEMA);

/* Migrime për databazat ekzistuese (kolonat e reja te faturat) */
for (const alter of [
  'ALTER TABLE invoices ADD COLUMN kind TEXT NOT NULL DEFAULT \'invoice\'',
  'ALTER TABLE invoices ADD COLUMN parent_id INTEGER REFERENCES invoices(id)',
  'ALTER TABLE invoices ADD COLUMN qr_token TEXT',
  'ALTER TABLE offers ADD COLUMN converted_invoice_id INTEGER',
  'ALTER TABLE clients ADD COLUMN email TEXT NOT NULL DEFAULT \'\'',
  'ALTER TABLE clients ADD COLUMN portal_token TEXT',
  'ALTER TABLE service_tickets ADD COLUMN warranty_months INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE service_tickets ADD COLUMN warranty_until TEXT NOT NULL DEFAULT \'\'',
  'ALTER TABLE service_tickets ADD COLUMN notified_at TEXT NOT NULL DEFAULT \'\'',
  'ALTER TABLE offers ADD COLUMN public_token TEXT',
  'ALTER TABLE offers ADD COLUMN responded_at TEXT NOT NULL DEFAULT \'\'',
  'ALTER TABLE offers ADD COLUMN responded_name TEXT NOT NULL DEFAULT \'\'',
]) {
  try {
    db.exec(alter);
  } catch {
    /* kolona ekziston tashmë */
  }
}

/** Versioni i të dhënave — rritet me çdo ndryshim (refresh në kohë reale). */
export const state = { dataVersion: 1 };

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
