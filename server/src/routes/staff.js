import { db } from '../db.js';
import { authenticate } from '../auth.js';

/**
 * Moduli06 — Stafi: profile + pagesa (tracker).
 * Pagesa e paguar gjeneron automatikisht një shpenzim (moduli07).
 */

const ROLES = ['technician', 'installer', 'driver', 'supervisor', 'other'];
const PAY_TYPES = ['per_job', 'per_day', 'monthly'];
const PAY_STATUSES = ['paid', 'unpaid', 'pending'];

function publicStaff(row) {
  return {
    id: row.id,
    fullName: row.full_name,
    phone: row.phone,
    location: row.location,
    role: row.role,
    status: row.status,
    note: row.note,
    createdAt: row.created_at,
  };
}

function publicPayment(row) {
  return {
    id: row.id,
    staffId: row.staff_id,
    staffName: row.staff_name || null,
    type: row.type,
    amount: row.amount,
    payDate: row.pay_date,
    status: row.status,
    jobRef: row.job_ref,
    notes: row.notes,
    createdAt: row.created_at,
  };
}

const PAY_SELECT = `
  SELECT p.*, s.full_name AS staff_name
  FROM staff_payments p
  JOIN staff s ON s.id = p.staff_id
`;

/** Shpenzim automatik kur një pagesë shënohet "paid". */
function autoLogExpense(amount, staffName, jobRef, username) {
  if (!(amount > 0)) return;
  db.prepare(
    `INSERT INTO expenses (type, amount, paid_by, payment_method, linked_module,
       linked_record, notes, created_by)
     VALUES ('staff_payment', ?, 'company', 'cash', 'staff', ?, ?, ?)`
  ).run(amount, String(staffName || ''), `Pagesë stafi: ${staffName}${jobRef ? ` · ${jobRef}` : ''}`, username);
}

export default async function staffRoutes(app) {
  app.addHook('preHandler', authenticate);

  /* ---------------- Stafi ---------------- */

  app.get('/api/staff', async (req) => {
    const { search = '', status = '' } = req.query;
    const where = [];
    const params = [];
    const q = String(search).trim();
    if (q) {
      where.push('(full_name LIKE ? OR phone LIKE ? OR role LIKE ?)');
      const like = `%${q}%`;
      params.push(like, like, like);
    }
    if (['active', 'inactive'].includes(status)) {
      where.push('status = ?');
      params.push(status);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const rows = db
      .prepare(`SELECT * FROM staff ${whereSql} ORDER BY full_name COLLATE NOCASE`)
      .all(...params);
    return { items: rows.map(publicStaff) };
  });

  app.post('/api/staff', async (req, reply) => {
    const b = req.body || {};
    const fullName = String(b.fullName || b.full_name || '').trim();
    const phone = String(b.phone || '').trim();
    if (!fullName) return reply.code(400).send({ error: 'Emri është i detyrueshëm' });
    if (!phone) return reply.code(400).send({ error: 'Telefoni është i detyrueshëm' });
    const role = ROLES.includes(b.role) ? b.role : 'technician';
    const info = db
      .prepare(
        `INSERT INTO staff (full_name, phone, location, role, status, note)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        fullName.slice(0, 150),
        phone.slice(0, 50),
        String(b.location || '').slice(0, 150),
        role,
        b.status === 'inactive' ? 'inactive' : 'active',
        String(b.note || '').slice(0, 1000)
      );
    const row = db.prepare('SELECT * FROM staff WHERE id = ?').get(info.lastInsertRowid);
    return reply.code(201).send({ staff: publicStaff(row) });
  });

  app.patch('/api/staff/:id', async (req, reply) => {
    const id = Number(req.params.id);
    const row = db.prepare('SELECT * FROM staff WHERE id = ?').get(id);
    if (!row) return reply.code(404).send({ error: 'Stafi nuk u gjet' });
    const b = req.body || {};
    const sets = [];
    const args = [];
    if (b.fullName !== undefined) {
      const v = String(b.fullName).trim();
      if (!v) return reply.code(400).send({ error: 'Emri nuk mund të jetë bosh' });
      sets.push('full_name = ?');
      args.push(v.slice(0, 150));
    }
    if (b.phone !== undefined) {
      sets.push('phone = ?');
      args.push(String(b.phone).slice(0, 50));
    }
    if (b.location !== undefined) {
      sets.push('location = ?');
      args.push(String(b.location).slice(0, 150));
    }
    if (b.role !== undefined) {
      if (!ROLES.includes(b.role)) return reply.code(400).send({ error: 'Rol i palejuar' });
      sets.push('role = ?');
      args.push(b.role);
    }
    if (b.status !== undefined) {
      if (!['active', 'inactive'].includes(b.status)) {
        return reply.code(400).send({ error: 'Status i palejuar' });
      }
      sets.push('status = ?');
      args.push(b.status);
    }
    if (b.note !== undefined) {
      sets.push('note = ?');
      args.push(String(b.note).slice(0, 1000));
    }
    if (sets.length === 0) return reply.code(400).send({ error: 'Asnjë ndryshim' });
    args.push(id);
    db.prepare(`UPDATE staff SET ${sets.join(', ')} WHERE id = ?`).run(...args);
    const fresh = db.prepare('SELECT * FROM staff WHERE id = ?').get(id);
    return { staff: publicStaff(fresh) };
  });

  app.delete('/api/staff/:id', async (req, reply) => {
    const id = Number(req.params.id);
    const row = db.prepare('SELECT * FROM staff WHERE id = ?').get(id);
    if (!row) return reply.code(404).send({ error: 'Stafi nuk u gjet' });
    const pays = db
      .prepare('SELECT COUNT(*) AS c FROM staff_payments WHERE staff_id = ?')
      .get(id).c;
    if (pays > 0) {
      // me pagesa → çaktivizo në vend të fshirjes
      db.prepare("UPDATE staff SET status = 'inactive' WHERE id = ?").run(id);
      return { ok: true, deactivated: true };
    }
    db.prepare('DELETE FROM staff WHERE id = ?').run(id);
    return { ok: true };
  });

  /* ---------------- Pagesat ---------------- */

  app.get('/api/staff/payments', async (req) => {
    const { staff_id = '', status = '' } = req.query;
    const where = [];
    const params = [];
    if (staff_id && Number(staff_id)) {
      where.push('p.staff_id = ?');
      params.push(Number(staff_id));
    }
    if (PAY_STATUSES.includes(status)) {
      where.push('p.status = ?');
      params.push(status);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const rows = db
      .prepare(`${PAY_SELECT} ${whereSql} ORDER BY p.id DESC LIMIT 300`)
      .all(...params);
    return { items: rows.map(publicPayment) };
  });

  app.post('/api/staff/payments', async (req, reply) => {
    const b = req.body || {};
    const staffId = Number(b.staffId);
    const s = db.prepare('SELECT * FROM staff WHERE id = ?').get(staffId);
    if (!s) return reply.code(400).send({ error: 'Stafi nuk u gjet' });
    const amount = Math.max(Number(b.amount) || 0, 0);
    const status = PAY_STATUSES.includes(b.status) ? b.status : 'paid';
    const info = db
      .prepare(
        `INSERT INTO staff_payments (staff_id, type, amount, pay_date, status, job_ref, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        staffId,
        PAY_TYPES.includes(b.type) ? b.type : 'per_job',
        amount,
        String(b.payDate || new Date().toISOString().slice(0, 10)),
        status,
        String(b.jobRef || '').slice(0, 60),
        String(b.notes || '').slice(0, 500)
      );
    if (status === 'paid') {
      autoLogExpense(amount, s.full_name, b.jobRef, req.user.username);
    }
    const row = db.prepare(`${PAY_SELECT} WHERE p.id = ?`).get(info.lastInsertRowid);
    return reply.code(201).send({ payment: publicPayment(row) });
  });

  app.patch('/api/staff/payments/:id', async (req, reply) => {
    const id = Number(req.params.id);
    const row = db.prepare('SELECT * FROM staff_payments WHERE id = ?').get(id);
    if (!row) return reply.code(404).send({ error: 'Pagesa nuk u gjet' });
    const b = req.body || {};
    if (b.status !== undefined) {
      if (!PAY_STATUSES.includes(b.status)) {
        return reply.code(400).send({ error: 'Status i palejuar' });
      }
      db.prepare('UPDATE staff_payments SET status = ? WHERE id = ?').run(b.status, id);
      if (b.status === 'paid' && row.status !== 'paid') {
        const s = db.prepare('SELECT full_name FROM staff WHERE id = ?').get(row.staff_id);
        autoLogExpense(row.amount, s?.full_name, row.job_ref, req.user.username);
      }
    }
    if (b.amount !== undefined) {
      db.prepare('UPDATE staff_payments SET amount = ? WHERE id = ?').run(
        Math.max(Number(b.amount) || 0, 0),
        id
      );
    }
    if (b.notes !== undefined) {
      db.prepare('UPDATE staff_payments SET notes = ? WHERE id = ?').run(
        String(b.notes).slice(0, 500),
        id
      );
    }
    const fresh = db.prepare(`${PAY_SELECT} WHERE p.id = ?`).get(id);
    return { payment: publicPayment(fresh) };
  });

  app.delete('/api/staff/payments/:id', async (req, reply) => {
    const id = Number(req.params.id);
    const row = db.prepare('SELECT * FROM staff_payments WHERE id = ?').get(id);
    if (!row) return reply.code(404).send({ error: 'Pagesa nuk u gjet' });
    db.prepare('DELETE FROM staff_payments WHERE id = ?').run(id);
    return { ok: true };
  });

  /* ---------------- Statistika (dashboard widgets) ---------------- */

  app.get('/api/staff/stats', async () => {
    const total = db.prepare('SELECT COUNT(*) AS c FROM staff').get().c;
    const active = db
      .prepare("SELECT COUNT(*) AS c FROM staff WHERE status = 'active'")
      .get().c;
    const pending = db
      .prepare("SELECT COALESCE(SUM(amount),0) AS s FROM staff_payments WHERE status != 'paid'")
      .get().s;
    const paidMonth = db
      .prepare(
        `SELECT COALESCE(SUM(amount),0) AS s FROM staff_payments
         WHERE status = 'paid' AND strftime('%Y-%m', pay_date) = strftime('%Y-%m','now')`
      )
      .get().s;
    return { total, active, pendingUnpaid: pending, paidThisMonth: paidMonth };
  });
}
