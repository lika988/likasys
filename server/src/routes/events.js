import { db } from '../db.js';
import { authenticate } from '../auth.js';

/**
 * Moduli08 — Kalendari + Njoftime inteligjente.
 * Njoftimet gjenerohen automatikisht nga modulet (fatura, reparime, kthime,
 * pagesa stafi, shpenzime, kujtesat e sotme).
 */

const MODULES = ['invoice', 'job', 'staff', 'service', 'expense', 'return', 'manual'];
const STATUSES = ['scheduled', 'completed', 'cancelled'];
const REPEATS = ['none', 'daily', 'weekly', 'monthly'];

function publicEvent(row) {
  return {
    id: row.id,
    title: row.title,
    module: row.module,
    linkedRecord: row.linked_record,
    clientId: row.client_id,
    clientName: row.client_name || null,
    staffName: row.staff_name,
    location: row.location,
    startAt: row.start_at,
    endAt: row.end_at,
    status: row.status,
    repeat: row.repeat_rule,
    notes: row.notes,
    createdBy: row.created_by,
    createdAt: row.created_at,
  };
}

const SELECT = `
  SELECT e.*, c.name AS client_name
  FROM events e
  LEFT JOIN clients c ON c.id = e.client_id
`;

export default async function eventRoutes(app) {
  app.addHook('preHandler', authenticate);

  /* ---------------- Ngjarjet ---------------- */

  // Të gjitha për një interval (parazgjedhur: muaji rrthrethues)
  app.get('/api/events', async (req) => {
    const { from = '', to = '', module = '', status = '' } = req.query;
    const where = [];
    const params = [];
    const f = from || new Date().toISOString().slice(0, 10);
    const t =
      to ||
      (() => {
        const d = new Date();
        d.setMonth(d.getMonth() + 1);
        return d.toISOString().slice(0, 10);
      })();
    where.push('date(e.start_at) BETWEEN ? AND ?');
    params.push(f, t);
    if (MODULES.includes(module)) {
      where.push('e.module = ?');
      params.push(module);
    }
    if (STATUSES.includes(status)) {
      where.push('e.status = ?');
      params.push(status);
    }
    const rows = db
      .prepare(`${SELECT} WHERE ${where.join(' AND ')} ORDER BY e.start_at`)
      .all(...params);
    return { items: rows.map(publicEvent) };
  });

  app.post('/api/events', async (req, reply) => {
    const b = req.body || {};
    const title = String(b.title || '').trim();
    if (!title) return reply.code(400).send({ error: 'Titulli është i detyrueshëm' });
    const startAt = String(b.startAt || '').trim();
    if (!startAt) return reply.code(400).send({ error: 'Data/ora e nisjes është e detyrueshme' });

    const clientId = b.clientId ? Number(b.clientId) : null;
    if (clientId && !db.prepare('SELECT 1 FROM clients WHERE id = ?').get(clientId)) {
      return reply.code(400).send({ error: 'Klienti nuk u gjet' });
    }

    const info = db
      .prepare(
        `INSERT INTO events (title, module, linked_record, client_id, staff_name,
           location, start_at, end_at, status, repeat_rule, notes, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        title.slice(0, 200),
        MODULES.includes(b.module) ? b.module : 'manual',
        String(b.linkedRecord || '').slice(0, 80),
        clientId,
        String(b.staffName || '').slice(0, 150),
        String(b.location || '').slice(0, 200),
        startAt,
        String(b.endAt || '').slice(0, 40),
        STATUSES.includes(b.status) ? b.status : 'scheduled',
        REPEATS.includes(b.repeat) ? b.repeat : 'none',
        String(b.notes || '').slice(0, 1000),
        req.user.username
      );
    const row = db.prepare(`${SELECT} WHERE e.id = ?`).get(info.lastInsertRowid);
    return reply.code(201).send({ event: publicEvent(row) });
  });

  app.patch('/api/events/:id', async (req, reply) => {
    const id = Number(req.params.id);
    const row = db.prepare('SELECT * FROM events WHERE id = ?').get(id);
    if (!row) return reply.code(404).send({ error: 'Ngjarja nuk u gjet' });
    const b = req.body || {};
    const sets = [];
    const args = [];
    if (b.title !== undefined) {
      const v = String(b.title).trim();
      if (!v) return reply.code(400).send({ error: 'Titulli nuk mund të jetë bosh' });
      sets.push('title = ?');
      args.push(v.slice(0, 200));
    }
    if (b.startAt !== undefined) {
      sets.push('start_at = ?');
      args.push(String(b.startAt));
    }
    if (b.endAt !== undefined) {
      sets.push('end_at = ?');
      args.push(String(b.endAt));
    }
    if (b.status !== undefined) {
      if (!STATUSES.includes(b.status)) return reply.code(400).send({ error: 'Status i palejuar' });
      sets.push('status = ?');
      args.push(b.status);
    }
    if (b.module !== undefined && MODULES.includes(b.module)) {
      sets.push('module = ?');
      args.push(b.module);
    }
    if (b.staffName !== undefined) {
      sets.push('staff_name = ?');
      args.push(String(b.staffName).slice(0, 150));
    }
    if (b.location !== undefined) {
      sets.push('location = ?');
      args.push(String(b.location).slice(0, 200));
    }
    if (b.repeat !== undefined && REPEATS.includes(b.repeat)) {
      sets.push('repeat_rule = ?');
      args.push(b.repeat);
    }
    if (b.notes !== undefined) {
      sets.push('notes = ?');
      args.push(String(b.notes).slice(0, 1000));
    }
    if (sets.length === 0) return reply.code(400).send({ error: 'Asnjë ndryshim' });
    args.push(id);
    db.prepare(`UPDATE events SET ${sets.join(', ')} WHERE id = ?`).run(...args);
    const fresh = db.prepare(`${SELECT} WHERE e.id = ?`).get(id);
    return { event: publicEvent(fresh) };
  });

  app.delete('/api/events/:id', async (req, reply) => {
    const id = Number(req.params.id);
    const row = db.prepare('SELECT * FROM events WHERE id = ?').get(id);
    if (!row) return reply.code(404).send({ error: 'Ngjarja nuk u gjet' });
    db.prepare('DELETE FROM events WHERE id = ?').run(id);
    return { ok: true };
  });

  /* ---------------- Njoftimet inteligjente ---------------- */

  app.get('/api/notifications', async () => {
    const out = [];
    const today = new Date().toISOString().slice(0, 10);

    // Fatura të lëshuara (pa paguar)
    for (const r of db
      .prepare(
        `SELECT invoice_number, total, created_at FROM invoices
         WHERE status = 'issued' ORDER BY id DESC LIMIT 5`
      )
      .all()) {
      out.push({
        kind: 'invoice',
        icon: '📄',
        text: `Fatura ${r.invoice_number} (${Number(r.total).toFixed(2)}) pret pagesën`,
        link: '/invoices',
      });
    }

    // Reparime aktive
    for (const r of db
      .prepare(
        `SELECT ticket_number, device, status FROM service_tickets
         WHERE status NOT IN ('delivered') ORDER BY id DESC LIMIT 5`
      )
      .all()) {
      out.push({
        kind: 'service',
        icon: '🔧',
        text: `Reparimi ${r.ticket_number} (${r.device}) — ${r.status}`,
        link: '/service',
      });
    }

    // Kthime në pritje
    for (const r of db
      .prepare(
        `SELECT return_number FROM returns WHERE status = 'pending'
         ORDER BY id DESC LIMIT 3`
      )
      .all()) {
      out.push({
        kind: 'return',
        icon: '↩️',
        text: `Kthimi ${r.return_number} pret aprovim`,
        link: '/returns',
      });
    }

    // Pagesa stafi që s'janë paguar
    for (const r of db
      .prepare(
        `SELECT p.amount, s.full_name FROM staff_payments p
         JOIN staff s ON s.id = p.staff_id
         WHERE p.status != 'paid' ORDER BY p.id DESC LIMIT 3`
      )
      .all()) {
      out.push({
        kind: 'staff',
        icon: '👤',
        text: `Pagesa ${Number(r.amount).toFixed(2)} për ${r.full_name} — ${r.status === 'pending' ? 'në pritje' : 'e papaguar'}`,
        link: '/staff',
      });
    }

    // Shpenzime të sotme
    const todayExp = db
      .prepare(
        `SELECT COALESCE(SUM(amount),0) AS s, COUNT(*) AS c FROM expenses
         WHERE expense_date = ?`
      )
      .get(today);
    if (todayExp.c > 0) {
      out.push({
        kind: 'expense',
        icon: '💸',
        text: `Sot: ${todayExp.c} shpenzime gjithsej ${Number(todayExp.s).toFixed(2)}`,
        link: '/expenses',
      });
    }

    // Kujtesat e sotme (ngjarje manuale të planifikuara)
    for (const r of db
      .prepare(
        `SELECT title, start_at FROM events
         WHERE status = 'scheduled' AND date(start_at) = ?
         ORDER BY start_at LIMIT 5`
      )
      .all(today)
    ) {
      out.push({
        kind: 'reminder',
        icon: '🔔',
        text: `Sot: ${r.title} (${String(r.start_at).slice(11, 16) || 'orë'} )`,
        link: '/calendar',
      });
    }

    return { items: out.slice(0, 12), count: out.length };
  });
}
