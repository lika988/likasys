import { db } from '../db.js';
import { authenticate, requireAdmin } from '../auth.js';

/**
 * Raporti mujor i fitimit (vetëm admin).
 *
 *   Shitjet pa TVSH  (subtotal − zbritja, faturat e lëshuara/paguara)
 * − Kthimet          (kredinotat)
 * = Të ardhura neto
 * − Kostoja e mallit (çmimi i blerjes në momentin e shitjes × sasia)
 * = Fitimi bruto
 * − Shpenzimet       (pa blerjet e stokut — ato hyjnë si kosto kur shiten)
 * − Pagat e paguara
 * = Fitimi neto
 */

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

function parseItems(raw) {
  try {
    const v = JSON.parse(raw || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function currentMonth() {
  return new Date().toISOString().slice(0, 7);
}

export default async function reportRoutes(app) {
  app.addHook('preHandler', authenticate);

  app.get('/api/reports/monthly', { preHandler: [requireAdmin] }, async (req, reply) => {
    const month = String(req.query?.month || currentMonth());
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      return reply.code(400).send({ error: 'Muaji duhet të jetë në formatin YYYY-MM' });
    }

    const sales = db
      .prepare(
        `SELECT items, subtotal, discount, tax_amount, total FROM invoices
         WHERE kind = 'invoice' AND status IN ('issued','paid') AND substr(created_at,1,7) = ?`
      )
      .all(month);
    const credits = db
      .prepare(
        `SELECT items, total FROM invoices WHERE kind = 'credit' AND substr(created_at,1,7) = ?`
      )
      .all(month);

    // Kosto: snapshot i ruajtur; faturat e vjetra (pa snapshot) → çmimi aktual i blerjes
    const priceNow = db.prepare('SELECT purchase_price FROM products WHERE id = ?');
    let estimatedLines = 0;
    const costOf = (it) => {
      if (typeof it.cost === 'number') return it.cost;
      if (!it.product_id) return 0;
      estimatedLines++;
      return Number(priceNow.get(it.product_id)?.purchase_price) || 0;
    };

    let grossSales = 0;
    let tax = 0;
    let salesNet = 0;
    let cogs = 0;
    const products = new Map();

    for (const inv of sales) {
      grossSales += inv.total;
      tax += inv.tax_amount;
      salesNet += inv.subtotal - inv.discount;
      for (const it of parseItems(inv.items)) {
        const qty = Number(it.qty) || 0;
        const revenue = (Number(it.price) || 0) * qty;
        const lineCost = costOf(it) * qty;
        cogs += lineCost;
        const key = it.product_id ? `p:${it.product_id}` : `n:${it.name}`;
        const row = products.get(key) || { name: it.name || '—', qty: 0, revenue: 0, cost: 0 };
        row.qty += qty;
        row.revenue += revenue;
        row.cost += lineCost;
        products.set(key, row);
      }
    }

    let returns = 0;
    for (const cr of credits) {
      returns += cr.total;
      for (const it of parseItems(cr.items)) {
        cogs -= costOf(it) * (Number(it.qty) || 0); // mallit e kthyer kthehen në stok
      }
    }

    const revenue = salesNet - returns;
    const grossProfit = revenue - cogs;

    const opex = db
      .prepare(
        `SELECT COALESCE(SUM(amount),0) AS s FROM expenses
         WHERE type != 'inventory_purchase' AND substr(expense_date,1,7) = ?`
      )
      .get(month).s;
    const stockBought = db
      .prepare(
        `SELECT COALESCE(SUM(amount),0) AS s FROM expenses
         WHERE type = 'inventory_purchase' AND substr(expense_date,1,7) = ?`
      )
      .get(month).s;
    const salaries = db
      .prepare(
        `SELECT COALESCE(SUM(amount),0) AS s FROM staff_payments
         WHERE status = 'paid' AND substr(pay_date,1,7) = ?`
      )
      .get(month).s;

    const netProfit = grossProfit - opex - salaries;
    const topProducts = [...products.values()]
      .map((p) => ({
        name: p.name,
        qty: p.qty,
        revenue: r2(p.revenue),
        cost: r2(p.cost),
        profit: r2(p.revenue - p.cost),
      }))
      .sort((a, b) => b.profit - a.profit)
      .slice(0, 10);

    return {
      month,
      invoiceCount: sales.length,
      creditCount: credits.length,
      grossSales: r2(grossSales),
      tax: r2(tax),
      salesNet: r2(salesNet),
      returns: r2(returns),
      revenue: r2(revenue),
      cogs: r2(cogs),
      grossProfit: r2(grossProfit),
      expenses: r2(opex),
      salaries: r2(salaries),
      netProfit: r2(netProfit),
      margin: revenue > 0 ? Math.round((netProfit / revenue) * 1000) / 10 : 0,
      stockBought: r2(stockBought),
      estimatedLines,
      topProducts,
    };
  });
}
