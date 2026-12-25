import crypto from 'node:crypto';
import { db } from '../db.js';
import { authenticate } from '../auth.js';

/** Moduli 01 — Klientët (ClientAddForm). */
const CLIENT_TYPES = ['Individual', 'Business', 'VIP', 'Other'];
const CHANNELS = ['whatsapp', 'viber', 'phone', 'email'];

function parseJson(value, fallback) {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function publicClient(row) {
  return {
    id: row.id,
    name: row.name,
    phones: parseJson(row.phones, []),
    channels: parseJson(row.channels, []),
    address: row.address || '',
    location: row.location || '',
    businessName: row.business_name || '',
    email: row.email || '',
    note: row.note || '',
    clientType: row.client_type,
    tags: parseJson(row.tags, []),
    assignedStaff: row.assigned_staff || '',
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Valido + pastro input-in. Kthehen { error } ose { data }. */
function sanitizeInput(body = {}) {
  const name = String(body.name ?? '').trim();
  if (!name) return { error: 'Emri është i detyrueshëm' };
  if (name.length < 2) return { error: 'Emri duhet të ketë të paktën 2 karaktere' };
  if (name.length > 120) return { error: 'Emri është shumë i gjatë (maks. 120 karaktere)' };

  const phones = (Array.isArray(body.phones) ? body.phones : [])
    .map((p) => String(p ?? '').trim())
    .filter(Boolean);
  if (phones.length === 0) return { error: 'Të paktën një numër telefoni është i detyrueshëm' };
  if (phones.length > 10) return { error: 'Maksimumi 10 numra telefoni' };
  for (const phone of phones) {
    if (phone.length < 5 || phone.length > 25 || !/^\+?[\d\s\-()]+$/.test(phone)) {
      return { error: `Numri "${phone}" nuk është i vlefshëm` };
    }
  }

  const clientType = String(body.clientType ?? 'Individual');
  if (!CLIENT_TYPES.includes(clientType)) {
    return { error: 'Lloji i klientit nuk është i vlefshëm' };
  }

  const status = String(body.status ?? 'active');
  if (status !== 'active' && status !== 'inactive') {
    return { error: 'Statusi nuk është i vlefshëm' };
  }

  const channels = [
    ...new Set((Array.isArray(body.channels) ? body.channels : []).map(String)),
  ].filter((c) => CHANNELS.includes(c));

  const tags = [
    ...new Set(
      (Array.isArray(body.tags) ? body.tags : [])
        .map((t) => String(t ?? '').trim())
        .filter(Boolean)
    ),
  ].slice(0, 20);
  for (const tag of tags) {
    if (tag.length > 30) return { error: `Tag-u "${tag}" është shumë i gjatë (maks. 30)` };
  }

  const text = (value, max) => String(value ?? '').trim().slice(0, max);

  return {
    data: {
      name,
      phones,
      channels,
      clientType,
      status,
      tags,
      address: text(body.address, 300),
      location: text(body.location, 300),
      businessName: text(body.businessName, 120),
      email: text(body.email, 120),
      note: text(body.note, 2000),
      assignedStaff: text(body.assignedStaff, 120),
    },
  };
}

const SELECT_COLUMNS = `
  id, name, phones, channels, address, location, business_name, note,
  email, client_type, tags, assigned_staff, status, created_at, updated_at
`;

export default async function clientRoutes(app) {
  // Të gjitha rrugët e këtij moduli kërkojnë hyrje
  app.addHook('preHandler', authenticate);

  // Listë me kërkim / filtra
  app.get('/api/clients', async (req) => {
    const { search = '', type = '', status = '', page = '1', per_page = '50' } = req.query;

    const where = [];
    const params = [];

    const q = String(search).trim();
    if (q) {
      where.push('(name LIKE ? OR business_name LIKE ? OR phones LIKE ? OR tags LIKE ?)');
      const like = `%${q}%`;
      params.push(like, like, like, like);
    }
    if (type && CLIENT_TYPES.includes(type)) {
      where.push('client_type = ?');
      params.push(type);
    }
    if (status === 'active' || status === 'inactive') {
      where.push('status = ?');
      params.push(status);
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = db
      .prepare(`SELECT COUNT(*) AS c FROM clients ${whereSql}`)
      .get(...params).c;

    const limit = Math.min(Math.max(Number(per_page) || 50, 1), 200);
    const pageNum = Math.max(Number(page) || 1, 1);
    const rows = db
      .prepare(
        `SELECT ${SELECT_COLUMNS} FROM clients ${whereSql}
         ORDER BY name COLLATE NOCASE
         LIMIT ? OFFSET ?`
      )
      .all(...params, limit, (pageNum - 1) * limit);

    return { items: rows.map(publicClient), total };
  });

  // Një klient
  app.get('/api/clients/:id', async (req, reply) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: 'ID i pasaktë' });
    const row = db.prepare(`SELECT ${SELECT_COLUMNS} FROM clients WHERE id = ?`).get(id);
    if (!row) return reply.code(404).send({ error: 'Klienti nuk u gjet' });
    return { client: publicClient(row) };
  });

  // Krijo
  app.post('/api/clients', async (req, reply) => {
    const { error, data } = sanitizeInput(req.body);
    if (error) return reply.code(400).send({ error });

    const info = db
      .prepare(
        `INSERT INTO clients
           (name, phones, channels, address, location, business_name, note,
            email, client_type, tags, assigned_staff, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        data.name,
        JSON.stringify(data.phones),
        JSON.stringify(data.channels),
        data.address,
        data.location,
        data.businessName,
        data.note,
        data.email,
        data.clientType,
        JSON.stringify(data.tags),
        data.assignedStaff,
        data.status
      );

    const row = db
      .prepare(`SELECT ${SELECT_COLUMNS} FROM clients WHERE id = ?`)
      .get(info.lastInsertRowid);
    app.log.info(`Klient i ri: "${data.name}" (#${row.id})`);
    return reply.code(201).send({ client: publicClient(row) });
  });

  // Përditëso
  app.put('/api/clients/:id', async (req, reply) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: 'ID i pasaktë' });

    const existing = db.prepare('SELECT id FROM clients WHERE id = ?').get(id);
    if (!existing) return reply.code(404).send({ error: 'Klienti nuk u gjet' });

    const { error, data } = sanitizeInput(req.body);
    if (error) return reply.code(400).send({ error });

    db.prepare(
      `UPDATE clients SET
         name = ?, phones = ?, channels = ?, address = ?, location = ?,
         business_name = ?, note = ?, email = ?, client_type = ?, tags = ?,
         assigned_staff = ?, status = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      data.name,
      JSON.stringify(data.phones),
      JSON.stringify(data.channels),
      data.address,
      data.location,
      data.businessName,
      data.note,
      data.email,
      data.clientType,
      JSON.stringify(data.tags),
      data.assignedStaff,
      data.status,
      id
    );

    const row = db.prepare(`SELECT ${SELECT_COLUMNS} FROM clients WHERE id = ?`).get(id);
    return { client: publicClient(row) };
  });

  // Fshi
  app.delete('/api/clients/:id', async (req, reply) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: 'ID i pasaktë' });

    const existing = db.prepare('SELECT name FROM clients WHERE id = ?').get(id);
    if (!existing) return reply.code(404).send({ error: 'Klienti nuk u gjet' });

    db.prepare('DELETE FROM clients WHERE id = ?').run(id);
    app.log.info(`Klienti u fshi: "${existing.name}" (#${id})`);
    return { ok: true, deleted: id };
  });

  /* ---------- Import CSV/Excel i klientëve (JSON rreshta) ---------- */
  /* ---------- Tokeni i portalit publik të klientit (QR) ---------- */
// Idempotent: ruan tokenin e parë gjeneruar; skedari publik /p/client/:token
// i jep klientit faturat, borxhet dhe kthimet e tij pa hyrje në sistem.
app.post('/api/clients/:id/portal-token', async (req, reply) => {
  const { id } = req.params;
  const row = db
    .prepare('SELECT portal_token FROM clients WHERE id = ?')
    .get(id);
  if (!row) return reply.code(404).send({ error: 'Klienti nuk u gjet' });
  let token = row.portal_token;
  if (!token) {
    token = crypto.randomBytes(24).toString('hex');
    db.prepare('UPDATE clients SET portal_token = ? WHERE id = ?').run(token, id);
  }
  return { token };
});

app.post('/api/clients/import', async (req, reply) => {
    const rows = Array.isArray(req.body?.rows) ? req.body.rows.slice(0, 1000) : [];
    if (rows.length === 0) {
      return reply.code(400).send({ error: 'S\'ka rreshta për import' });
    }

    const insert = db.prepare(
      `INSERT INTO clients (name, phones, business_name, address, location, note, email, client_type)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const results = { imported: 0, skipped: 0, errors: [] };

    for (let i = 0; i < rows.length; i++) {
      const raw = rows[i] || {};
      try {
        const name = String(raw.name ?? '').trim().slice(0, 120);
        if (name.length < 2) {
          results.errors.push(`Rreshti ${i + 1}: emri duhet të ketë paktën 2 karaktere`);
          continue;
        }
        if (db.prepare('SELECT 1 FROM clients WHERE name = ? COLLATE NOCASE').get(name)) {
          results.skipped++;
          continue;
        }
        const phones = (
          Array.isArray(raw.phones)
            ? raw.phones
            : String(raw.phone ?? '').split(/[;,]/)
        )
          .map((p) => String(p).trim())
          .filter(Boolean)
          .slice(0, 10);
        const type = CLIENT_TYPES.includes(raw.type) ? raw.type : 'Individual';
        insert.run(
          name,
          JSON.stringify(phones),
          String(raw.businessName ?? '').trim().slice(0, 120),
          String(raw.address ?? '').trim().slice(0, 200),
          String(raw.location ?? '').trim().slice(0, 120),
          String(raw.notes ?? '').trim().slice(0, 1000),
          String(raw.email ?? '').trim().slice(0, 120),
          type
        );
        results.imported++;
      } catch (e) {
        results.errors.push(`Rreshti ${i + 1}: ${e.message}`);
      }
    }
    app.log.info(`Import klientësh: ${results.imported} të importuar, ${results.skipped} anashkaluar`);
    return results;
  });
}
