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

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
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
