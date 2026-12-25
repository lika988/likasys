import { db } from '../db.js';
import { authenticate } from '../auth.js';

/**
 * Moduli05 — Shërbim (reparime) & Kthim (produktet).
 * - Reparime: statuset received→diagnosed→in_progress→repaired→delivered;
 *   pjesët përdorura zbriten stok kur shkon te "repaired".
 * - Kthimet: pending→approved/rejected→completed; me restock=1 stoki rritet
 *   kur complete-ohet.
 */

const SELECT_TICKET = `
  SELECT t.*, c.name AS client_name, p.name AS product_name
  FROM service_tickets t
  LEFT JOIN clients c ON c.id = t.client_id
  LEFT JOIN products p ON p.id = t.product_id
`;
const SELECT_RETURN = `
  SELECT r.*, c.name AS client_name, p.name AS product_name
  FROM returns r
  LEFT JOIN clients c ON c.id = r.client_id
  LEFT JOIN products p ON p.id = r.product_id
`;

const TICKET_STATUSES = ['received', 'diagnosed', 'in_progress', 'repaired', 'delivered'];
const RETURN_STATUSES = ['pending', 'approved', 'rejected', 'completed'];
const REASONS = ['defective', 'wrong', 'warranty', 'other'];
const CONDITIONS = ['new', 'used', 'damaged'];
const RESTOCK_LOCATIONS = ['main', 'repair', 'scrap', 'other'];

function parseJson(s, fallback) {
  try {
    return JSON.parse(s);
  } catch {
    return fallback;
  }
}

function publicTicket(row) {
  return {
    id: row.id,
    number: row.ticket_number,
    clientId: row.client_id,
    clientName: row.client_name || null,
    productId: row.product_id,
    productName: row.product_name || null,
    device: row.device,
    model: row.model,
    serialNumber: row.serial_number,
    problem: row.problem,
    diagnostics: row.diagnostics,
    technician: row.technician,
    status: row.status,
    cost: row.cost,
    warranty: !!row.warranty,
    warrantyMonths: row.warranty_months ?? 0,
    warrantyUntil: row.warranty_until || '',
    notifiedAt: row.notified_at || '',
    partsUsed: parseJson(row.parts_used, []),
    partsDeducted: !!row.parts_deducted,
    notes: row.notes,
    createdBy: row.created_by,
    createdAt: row.created_at,
    deliveredAt: row.delivered_at,
  };
}

function publicReturn(row) {
  return {
    id: row.id,
    number: row.return_number,
    clientId: row.client_id,
    clientName: row.client_name || null,
    invoiceNumber: row.invoice_number,
    productId: row.product_id,
    productName: row.product_name || null,
    reason: row.reason,
    condition: row.condition_state,
    restock: !!row.restock,
    restockLocation: row.restock_location,
    status: row.status,
    note: row.note,
    createdBy: row.created_by,
    createdAt: row.created_at,
    processedAt: row.processed_at,
  };
}

function nextNumber(table, prefixCol, prefix) {
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(
    d.getDate()
  ).padStart(2, '0')}`;
  const p = `${prefix}-${ymd}-`;
  const row = db
    .prepare(`SELECT COUNT(*) AS c FROM ${table} WHERE ${prefixCol} LIKE ?`)
    .get(`${p}%`);
  for (let n = row.c + 1; n < row.c + 1000; n++) {
    const num = `${p}${String(n).padStart(3, '0')}`;
    if (!db.prepare(`SELECT 1 FROM ${table} WHERE ${prefixCol} = ?`).get(num)) return num;
  }
  return `${p}${Date.now()}`;
}

export default async function serviceRoutes(app) {
  app.addHook('preHandler', authenticate);

  /* ---------------- Reparime ---------------- */

  app.get('/api/service/tickets', async (req) => {
    const { search = '', status = '' } = req.query;
    const where = [];
    const params = [];
    const q = String(search).trim();
    if (q) {
      where.push(
        `(t.ticket_number LIKE ? OR c.name LIKE ? OR t.device LIKE ? OR t.serial_number LIKE ? OR t.technician LIKE ?)`
      );
      const like = `%${q}%`;
      params.push(like, like, like, like, like);
    }
    if (TICKET_STATUSES.includes(status)) {
      where.push('t.status = ?');
      params.push(status);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const rows = db
      .prepare(`${SELECT_TICKET} ${whereSql} ORDER BY t.id DESC LIMIT 300`)
      .all(...params);
    return { items: rows.map(publicTicket) };
  });

  app.get('/api/service/tickets/:id', async (req, reply) => {
    const id = Number(req.params.id);
    const row = db.prepare(`${SELECT_TICKET} WHERE t.id = ?`).get(id);
    if (!row) return reply.code(404).send({ error: 'Reparimi nuk u gjet' });
    return { ticket: publicTicket(row) };
  });

  app.post('/api/service/tickets', async (req, reply) => {
    const b = req.body || {};
    const device = String(b.device || b.name || '').trim();
    if (!device) return reply.code(400).send({ error: 'Pajisja është e detyrueshme' });

    const clientId = b.clientId ? Number(b.clientId) : null;
    if (clientId && !db.prepare('SELECT 1 FROM clients WHERE id = ?').get(clientId)) {
      return reply.code(400).send({ error: 'Klienti nuk u gjet' });
    }
    const productId = b.productId ? Number(b.productId) : null;
    let model = String(b.model || '').slice(0, 150);
    let serial = String(b.serialNumber || b.serial_number || '').slice(0, 150);
    if (productId) {
      const p = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
      if (!p) return reply.code(400).send({ error: 'Produkti nuk u gjet' });
      model = model || p.model;
      serial = serial || p.serial_number;
    }

    const number = nextNumber('service_tickets', 'ticket_number', 'SRV');
    const info = db
      .prepare(
        `INSERT INTO service_tickets
           (ticket_number, client_id, product_id, device, model, serial_number,
            problem, diagnostics, technician, status, cost, warranty, parts_used,
            notes, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        number,
        clientId,
        productId,
        device,
        model,
        serial,
        String(b.problem || '').slice(0, 2000),
        String(b.diagnostics || '').slice(0, 2000),
        String(b.technician || '').slice(0, 150),
        TICKET_STATUSES.includes(b.status) ? b.status : 'received',
        Math.max(Number(b.cost) || 0, 0),
        b.warranty ? 1 : 0,
        JSON.stringify(Array.isArray(b.partsUsed) ? b.partsUsed : []),
        String(b.notes || '').slice(0, 1000),
        req.user.username
      );
    const row = db.prepare(`${SELECT_TICKET} WHERE t.id = ?`).get(info.lastInsertRowid);
    app.log.info(`Reparim i ri ${number} nga "${req.user.username}"`);
    return reply.code(201).send({ ticket: publicTicket(row) });
  });

  app.patch('/api/service/tickets/:id', async (req, reply) => {
    const id = Number(req.params.id);
    const row = db.prepare('SELECT * FROM service_tickets WHERE id = ?').get(id);
    if (!row) return reply.code(404).send({ error: 'Reparimi nuk u gjet' });

    const b = req.body || {};
    const sets = [];
    const args = [];

    const simple = {
      device: 150,
      model: 150,
      serialNumber: 150,
      problem: 2000,
      diagnostics: 2000,
      technician: 150,
      notes: 1000,
    };
    const colMap = {
      device: 'device',
      model: 'model',
      serialNumber: 'serial_number',
      serial_number: 'serial_number',
      problem: 'problem',
      diagnostics: 'diagnostics',
      technician: 'technician',
      notes: 'notes',
    };
    for (const [k, max] of Object.entries(simple)) {
      if (b[k] !== undefined) {
        sets.push(`${colMap[k]} = ?`);
        args.push(String(b[k]).slice(0, max));
      }
    }
    if (b.cost !== undefined) {
      sets.push('cost = ?');
      args.push(Math.max(Number(b.cost) || 0, 0));
    }
    if (b.warranty !== undefined) {
      sets.push('warranty = ?');
      args.push(b.warranty ? 1 : 0);
    }
    if (b.warrantyMonths !== undefined) {
      const m = Number(b.warrantyMonths);
      if (!Number.isInteger(m) || m < 0 || m > 60) {
        return reply.code(400).send({ error: 'Garancia duhet të jetë 0–60 muaj' });
      }
      sets.push('warranty_months = ?');
      args.push(m);
    }
    if (b.partsUsed !== undefined) {
      sets.push('parts_used = ?');
      args.push(JSON.stringify(Array.isArray(b.partsUsed) ? b.partsUsed : []));
    }
    if (b.clientId !== undefined) {
      const cid = b.clientId ? Number(b.clientId) : null;
      if (cid && !db.prepare('SELECT 1 FROM clients WHERE id = ?').get(cid)) {
        return reply.code(400).send({ error: 'Klienti nuk u gjet' });
      }
      sets.push('client_id = ?');
      args.push(cid);
    }

    const wantStatus = b.status;
    if (wantStatus !== undefined) {
      if (!TICKET_STATUSES.includes(wantStatus)) {
        return reply.code(400).send({ error: 'Status i palejuar' });
      }
      sets.push('status = ?');
      args.push(wantStatus);
      if (wantStatus === 'delivered') {
        const now = new Date();
        sets.push('delivered_at = ?');
        args.push(now.toISOString());
        const months =
          b.warrantyMonths !== undefined ? Number(b.warrantyMonths) : Number(row.warranty_months) || 0;
        if (months > 0) {
          const until = new Date(now);
          until.setMonth(until.getMonth() + months);
          sets.push('warranty_until = ?');
          args.push(until.toISOString().slice(0, 10));
        } else {
          sets.push("warranty_until = ''");
        }
      }
    }

    if (sets.length === 0) return reply.code(400).send({ error: 'Asnjë ndryshim' });
    args.push(id);
    db.prepare(`UPDATE service_tickets SET ${sets.join(', ')} WHERE id = ?`).run(...args);

    // Zbritje e pjesëve kur shkon te "repared" (një herë)
    if (wantStatus === 'repaired' && !row.parts_deducted) {
      let parts = [];
      try {
        parts = JSON.parse(row.parts_used || '[]');
      } catch {
        parts = [];
      }
      if (parts.length > 0) {
        const stmt = db.prepare(
          `UPDATE products SET stock_quantity = MAX(stock_quantity - ?, 0),
             updated_at = datetime('now') WHERE id = ?`
        );
        const tx = db.transaction((list) => {
          for (const it of list) {
            if (it.product_id) stmt.run(Number(it.qty) || 1, Number(it.product_id));
          }
        });
        tx(parts);
        db.prepare('UPDATE service_tickets SET parts_deducted = 1 WHERE id = ?').run(id);
      }
    }

    const fresh = db.prepare(`${SELECT_TICKET} WHERE t.id = ?`).get(id);
    return { ticket: publicTicket(fresh) };
  });

  // Njoftimi "gati për dorëzim" u dërgua (shënohet pasi e dërgon përdoruesi)
  app.post('/api/service/tickets/:id/notified', async (req, reply) => {
    const id = Number(req.params.id);
    const row = db.prepare('SELECT id FROM service_tickets WHERE id = ?').get(id);
    if (!row) return reply.code(404).send({ error: 'Reparimi nuk u gjet' });
    db.prepare('UPDATE service_tickets SET notified_at = ? WHERE id = ?').run(new Date().toISOString(), id);
    const fresh = db.prepare(`${SELECT_TICKET} WHERE t.id = ?`).get(id);
    return { ticket: publicTicket(fresh) };
  });

  // Historia e pajisjes sipas IMEI/serialit (të gjitha reparimet e saj)
  app.get('/api/service/history', async (req, reply) => {
    const serial = String(req.query?.serial ?? '').trim();
    if (serial.length < 3) {
      return reply.code(400).send({ error: 'Shkruaj të paktën 3 karaktere të IMEI/serialit' });
    }
    const rows = db
      .prepare(
        `${SELECT_TICKET} WHERE t.serial_number = ? COLLATE NOCASE ORDER BY t.created_at DESC LIMIT 100`
      )
      .all(serial);
    return { items: rows.map(publicTicket), total: rows.length };
  });

  // Garancitë që skadojnë së shpejti (pajisje të dorëzuara me garanci)
  app.get('/api/service/warranty-reminders', async (req) => {
    const days = Math.min(Math.max(Number(req.query?.days) || 30, 1), 365);
    const rows = db
      .prepare(
        `${SELECT_TICKET}
         WHERE t.status = 'delivered' AND t.warranty_until != ''
           AND t.warranty_until >= date('now') AND t.warranty_until <= date('now', ?)
         ORDER BY t.warranty_until ASC LIMIT 200`
      )
      .all(`+${days} days`);
    const today = Date.parse(new Date().toISOString().slice(0, 10));
    return {
      items: rows.map((r) => ({
        ...publicTicket(r),
        daysLeft: Math.round((Date.parse(r.warranty_until) - today) / 86400000),
      })),
      total: rows.length,
    };
  });

  app.delete('/api/service/tickets/:id', async (req, reply) => {
    const id = Number(req.params.id);
    const row = db.prepare('SELECT * FROM service_tickets WHERE id = ?').get(id);
    if (!row) return reply.code(404).send({ error: 'Reparimi nuk u gjet' });
    if (row.status === 'delivered') {
      return reply.code(400).send({ error: 'Reparimet e dorëzuara nuk fshihen' });
    }
    db.prepare('DELETE FROM service_tickets WHERE id = ?').run(id);
    return { ok: true };
  });

  /* ---------------- Kthimet ---------------- */

  app.get('/api/returns', async (req) => {
    const { search = '', status = '' } = req.query;
    const where = [];
    const params = [];
    const q = String(search).trim();
    if (q) {
      where.push(
        `(r.return_number LIKE ? OR c.name LIKE ? OR p.name LIKE ? OR r.invoice_number LIKE ?)`
      );
      const like = `%${q}%`;
      params.push(like, like, like, like);
    }
    if (RETURN_STATUSES.includes(status)) {
      where.push('r.status = ?');
      params.push(status);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const rows = db
      .prepare(`${SELECT_RETURN} ${whereSql} ORDER BY r.id DESC LIMIT 300`)
      .all(...params);
    return { items: rows.map(publicReturn) };
  });

  app.post('/api/returns', async (req, reply) => {
    const b = req.body || {};
    const productId = b.productId ? Number(b.productId) : null;
    if (!productId) return reply.code(400).send({ error: 'Produkti është i detyrueshëm' });
    const p = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
    if (!p) return reply.code(400).send({ error: 'Produkti nuk u gjet' });

    const clientId = b.clientId ? Number(b.clientId) : null;
    if (clientId && !db.prepare('SELECT 1 FROM clients WHERE id = ?').get(clientId)) {
      return reply.code(400).send({ error: 'Klienti nuk u gjet' });
    }

    const number = nextNumber('returns', 'return_number', 'RET');
    const info = db
      .prepare(
        `INSERT INTO returns
           (return_number, client_id, invoice_number, product_id, reason,
            condition_state, restock, restock_location, status, note, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        number,
        clientId,
        String(b.invoiceNumber || '').slice(0, 60),
        productId,
        REASONS.includes(b.reason) ? b.reason : 'other',
        CONDITIONS.includes(b.condition) ? b.condition : 'used',
        b.restock === false ? 0 : 1,
        RESTOCK_LOCATIONS.includes(b.restockLocation) ? b.restockLocation : 'main',
        'pending',
        String(b.note || '').slice(0, 1000),
        req.user.username
      );
    const row = db.prepare(`${SELECT_RETURN} WHERE r.id = ?`).get(info.lastInsertRowid);
    return reply.code(201).send({ return: publicReturn(row) });
  });

  app.patch('/api/returns/:id', async (req, reply) => {
    const id = Number(req.params.id);
    const row = db.prepare('SELECT * FROM returns WHERE id = ?').get(id);
    if (!row) return reply.code(404).send({ error: 'Kthimi nuk u gjet' });

    const b = req.body || {};
    if (b.status !== undefined) {
      if (!RETURN_STATUSES.includes(b.status)) {
        return reply.code(400).send({ error: 'Status i palejuar' });
      }
      // Complete → rikthe stok (nëse restock=1), një herë
      if (b.status === 'completed' && row.status !== 'completed') {
        if (row.restock && row.product_id) {
          const qty = Math.max(Number(b.qty) || 1, 1);
          db.prepare(
            `UPDATE products SET stock_quantity = stock_quantity + ?,
               updated_at = datetime('now') WHERE id = ?`
          ).run(qty, row.product_id);
        }
        db.prepare('UPDATE returns SET status = ?, processed_at = ? WHERE id = ?').run(
          'completed',
          new Date().toISOString(),
          id
        );
        const fresh = db.prepare(`${SELECT_RETURN} WHERE r.id = ?`).get(id);
        return { return: publicReturn(fresh) };
      }
      db.prepare('UPDATE returns SET status = ? WHERE id = ?').run(b.status, id);
      if (['approved', 'rejected'].includes(b.status) && !row.processed_at) {
        /* status i ndërmjetëm — pa efekt stokësh */
      }
    }
    if (b.note !== undefined) {
      db.prepare('UPDATE returns SET note = ? WHERE id = ?').run(
        String(b.note).slice(0, 1000),
        id
      );
    }
    const fresh = db.prepare(`${SELECT_RETURN} WHERE r.id = ?`).get(id);
    return { return: publicReturn(fresh) };
  });

  app.delete('/api/returns/:id', async (req, reply) => {
    const id = Number(req.params.id);
    const row = db.prepare('SELECT * FROM returns WHERE id = ?').get(id);
    if (!row) return reply.code(404).send({ error: 'Kthimi nuk u gjet' });
    if (!['pending', 'rejected'].includes(row.status)) {
      return reply.code(400).send({ error: 'Fshihen vetëm kthimet në pritje/të refuzuara' });
    }
    db.prepare('DELETE FROM returns WHERE id = ?').run(id);
    return { ok: true };
  });
}
