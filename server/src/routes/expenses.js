import { db } from '../db.js';
import { authenticate } from '../auth.js';

/**
 * Moduli07 — Shpenzimet.
 * Logim automatik: blerje produkteve (nga Inventari) + pagesa stafi (nga Moduli06).
 */

const TYPES = [
  'inventory_purchase',
  'staff_payment',
  'job_expense',
  'service_repair',
  'return_handling',
  'fuel_transport',
  'food',
  'tools',
  'marketing',
  'rent_utilities',
  'software_hosting',
  'office',
  'legal_accounting',
  'other',
];
const PAID_BY = ['company', 'staff', 'client'];
const METHODS = ['cash', 'card', 'bank', 'mobile', 'other'];

export const EXPENSE_TYPE_LABELS = {
  inventory_purchase: 'Blerje inventari',
  staff_payment: 'Pagesë stafi',
  job_expense: 'Shpenzim pune',
  service_repair: 'Reparim',
  return_handling: 'Trajtim kthimi',
  fuel_transport: 'Karburant / transport',
  food: 'Ushqim / mikpritje',
  tools: 'Mjete / pajisje',
  marketing: 'Marketing / reklama',
  rent_utilities: 'Qira / utilitete',
  software_hosting: 'Software / hosting',
  office: 'Zyrë',
  legal_accounting: 'Ligjore / kontabilitet',
  other: 'Tjetër',
};

function publicExpense(row) {
  return {
    id: row.id,
    type: row.type,
    amount: row.amount,
    paidBy: row.paid_by,
    paymentMethod: row.payment_method,
    linkedModule: row.linked_module,
    linkedRecord: row.linked_record,
    expenseDate: row.expense_date,
    recurring: !!row.recurring,
    notes: row.notes,
    createdBy: row.created_by,
    createdAt: row.created_at,
  };
}

export default async function expenseRoutes(app) {
  app.addHook('preHandler', authenticate);

  app.get('/api/expenses', async (req) => {
    const { search = '', type = '', from = '', to = '' } = req.query;
    const where = [];
    const params = [];
    const q = String(search).trim();
    if (q) {
      where.push('(notes LIKE ? OR linked_record LIKE ? OR type LIKE ?)');
      const like = `%${q}%`;
      params.push(like, like, like);
    }
    if (TYPES.includes(type)) {
      where.push('type = ?');
      params.push(type);
    }
    if (from) {
      where.push('expense_date >= ?');
      params.push(String(from));
    }
    if (to) {
      where.push('expense_date <= ?');
      params.push(String(to));
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const rows = db
      .prepare(`SELECT * FROM expenses ${whereSql} ORDER BY expense_date DESC, id DESC LIMIT 500`)
      .all(...params);
    return { items: rows.map(publicExpense) };
  });

  app.get('/api/expenses/summary', async () => {
    const monthTotal = db
      .prepare(
        `SELECT COALESCE(SUM(amount),0) AS s FROM expenses
         WHERE strftime('%Y-%m', expense_date) = strftime('%Y-%m','now')`
      )
      .get().s;
    const allTotal = db
      .prepare('SELECT COALESCE(SUM(amount),0) AS s FROM expenses')
      .get().s;
    const byType = db
      .prepare(
        `SELECT type, SUM(amount) AS total, COUNT(*) AS count FROM expenses
         WHERE strftime('%Y-%m', expense_date) = strftime('%Y-%m','now')
         GROUP BY type ORDER BY total DESC`
      )
      .all();

    // 6 muajt e fundit (me zero-fill) — për grafikun e dashboard-it
    const rows6 = db
      .prepare(
        `SELECT strftime('%Y-%m', expense_date) AS ym, SUM(amount) AS total
         FROM expenses
         WHERE expense_date >= date('now','start of month','-5 months')
         GROUP BY ym`
      )
      .all();
    const byMonth = new Map(rows6.map((r) => [r.ym, r.total]));
    const last6Months = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      last6Months.push({ ym, total: byMonth.get(ym) || 0 });
    }

    return { monthTotal, allTotal, byType, last6Months };
  });

  app.post('/api/expenses', async (req, reply) => {
    const b = req.body || {};
    const amount = Math.max(Number(b.amount) || 0, 0);
    if (!(amount > 0)) return reply.code(400).send({ error: 'Shuma duhet të jetë > 0' });
    const type = TYPES.includes(b.type) ? b.type : 'other';
    const info = db
      .prepare(
        `INSERT INTO expenses (type, amount, paid_by, payment_method, linked_module,
           linked_record, expense_date, recurring, notes, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        type,
        amount,
        PAID_BY.includes(b.paidBy) ? b.paidBy : 'company',
        METHODS.includes(b.paymentMethod) ? b.paymentMethod : 'cash',
        String(b.linkedModule || '').slice(0, 40),
        String(b.linkedRecord || '').slice(0, 80),
        String(b.expenseDate || new Date().toISOString().slice(0, 10)),
        b.recurring ? 1 : 0,
        String(b.notes || '').slice(0, 1000),
        req.user.username
      );
    const row = db.prepare('SELECT * FROM expenses WHERE id = ?').get(info.lastInsertRowid);
    return reply.code(201).send({ expense: publicExpense(row) });
  });

  app.patch('/api/expenses/:id', async (req, reply) => {
    const id = Number(req.params.id);
    const row = db.prepare('SELECT * FROM expenses WHERE id = ?').get(id);
    if (!row) return reply.code(404).send({ error: 'Shpenzimi nuk u gjet' });
    const b = req.body || {};
    const sets = [];
    const args = [];
    if (b.amount !== undefined) {
      const a = Math.max(Number(b.amount) || 0, 0);
      if (!(a > 0)) return reply.code(400).send({ error: 'Shuma duhet të jetë > 0' });
      sets.push('amount = ?');
      args.push(a);
    }
    if (b.type !== undefined) {
      if (!TYPES.includes(b.type)) return reply.code(400).send({ error: 'Lloj i palejuar' });
      sets.push('type = ?');
      args.push(b.type);
    }
    if (b.paidBy !== undefined && PAID_BY.includes(b.paidBy)) {
      sets.push('paid_by = ?');
      args.push(b.paidBy);
    }
    if (b.paymentMethod !== undefined && METHODS.includes(b.paymentMethod)) {
      sets.push('payment_method = ?');
      args.push(b.paymentMethod);
    }
    if (b.expenseDate !== undefined) {
      sets.push('expense_date = ?');
      args.push(String(b.expenseDate));
    }
    if (b.recurring !== undefined) {
      sets.push('recurring = ?');
      args.push(b.recurring ? 1 : 0);
    }
    if (b.notes !== undefined) {
      sets.push('notes = ?');
      args.push(String(b.notes).slice(0, 1000));
    }
    if (sets.length === 0) return reply.code(400).send({ error: 'Asnjë ndryshim' });
    args.push(id);
    db.prepare(`UPDATE expenses SET ${sets.join(', ')} WHERE id = ?`).run(...args);
    const fresh = db.prepare('SELECT * FROM expenses WHERE id = ?').get(id);
    return { expense: publicExpense(fresh) };
  });

  app.delete('/api/expenses/:id', async (req, reply) => {
    const id = Number(req.params.id);
    const row = db.prepare('SELECT * FROM expenses WHERE id = ?').get(id);
    if (!row) return reply.code(404).send({ error: 'Shpenzimi nuk u gjet' });
    db.prepare('DELETE FROM expenses WHERE id = ?').run(id);
    return { ok: true };
  });
}
