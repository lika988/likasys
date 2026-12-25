import crypto from 'node:crypto';
import { db } from '../db.js';
import { authenticate } from '../auth.js';

/** Furnitorët — lista, blerjet me stok automatik dhe historia e çmimeve të blerjes. */

const r2 = (n) => Math.round(n * 100) / 100;

function publicSupplier(row) {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone || '',
    email: row.email || '',
    address: row.address || '',
    note: row.note || '',
    status: row.status,
    purchaseCount: row.purchase_count ?? 0,
    totalSpent: r2(row.total_spent ?? 0),
    lastPurchaseDate: row.last_purchase_date || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function publicPurchase(row) {
  return {
    id: row.id,
    batch: row.batch,
    supplierId: row.supplier_id,
    productId: row.product_id,
    productName: row.product_name,
    quantity: row.quantity,
    unitCost: r2(row.unit_cost),
    total: r2(row.total),
    note: row.note || '',
    purchaseDate: row.purchase_date,
    createdBy: row.created_by || '',
    createdAt: row.created_at,
  };
}

function sanitizeSupplier(body = {}) {
  const name = String(body.name ?? '').trim();
  if (!name) return { error: 'Emri i furnitorit është i detyrueshëm' };
  if (name.length < 2) return { error: 'Emri duhet të ketë të paktën 2 karaktere' };
  if (name.length > 120) return { error: 'Emri është shumë i gjatë (maks. 120)' };
  const status = String(body.status ?? 'active');
  if (status !== 'active' && status !== 'inactive') return { error: 'Statusi nuk është i vlefshëm' };
  return {
    data: {
      name,
      phone: String(body.phone ?? '').trim().slice(0, 40),
      email: String(body.email ?? '').trim().slice(0, 120),
      address: String(body.address ?? '').trim().slice(0, 300),
      note: String(body.note ?? '').trim().slice(0, 1000),
      status,
    },
  };
}

const SELECT_LIST = `
  SELECT s.*,
         COUNT(sp.id)                AS purchase_count,
         COALESCE(SUM(sp.total), 0)  AS total_spent,
         MAX(sp.purchase_date)       AS last_purchase_date
  FROM suppliers s
  LEFT JOIN supplier_purchases sp ON sp.supplier_id = s.id
`;

export default async function supplierRoutes(app) {
  app.addHook('preHandler', authenticate);

  app.get('/api/suppliers', async () => {
    const rows = db
      .prepare(`${SELECT_LIST} GROUP BY s.id ORDER BY s.name COLLATE NOCASE`)
      .all();
    return { items: rows.map(publicSupplier), total: rows.length };
  });

  // Historia e çmimeve të një produkti, nga të gjithë furnitorët
  app.get('/api/suppliers/price-history', async (req, reply) => {
    const productId = Number(req.query?.productId);
    if (!Number.isInteger(productId) || productId <= 0) {
      return reply.code(400).send({ error: 'Produkti i pasaktë' });
    }
    const rows = db
      .prepare(
        `SELECT sp.*, s.name AS supplier_name
         FROM supplier_purchases sp
         JOIN suppliers s ON s.id = sp.supplier_id
         WHERE sp.product_id = ?
         ORDER BY sp.purchase_date DESC, sp.id DESC
         LIMIT 200`
      )
      .all(productId);
    return {
      items: rows.map((r) => ({ ...publicPurchase(r), supplierName: r.supplier_name })),
      total: rows.length,
    };
  });

  app.get('/api/suppliers/:id', async (req, reply) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: 'ID i pasaktë' });
    const row = db.prepare(`${SELECT_LIST} WHERE s.id = ? GROUP BY s.id`).get(id);
    if (!row) return reply.code(404).send({ error: 'Furnitori nuk u gjet' });
    const purchases = db
      .prepare(
        `SELECT * FROM supplier_purchases WHERE supplier_id = ?
         ORDER BY purchase_date DESC, id DESC LIMIT 300`
      )
      .all(id);
    return { supplier: publicSupplier(row), purchases: purchases.map(publicPurchase) };
  });

  app.post('/api/suppliers', async (req, reply) => {
    const { error, data } = sanitizeSupplier(req.body);
    if (error) return reply.code(400).send({ error });
    const info = db
      .prepare(
        `INSERT INTO suppliers (name, phone, email, address, note, status)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(data.name, data.phone, data.email, data.address, data.note, data.status);
    const row = db.prepare(`${SELECT_LIST} WHERE s.id = ? GROUP BY s.id`).get(info.lastInsertRowid);
    app.log.info(`Furnitor i ri: "${data.name}" (#${row.id})`);
    return reply.code(201).send({ supplier: publicSupplier(row) });
  });

  app.put('/api/suppliers/:id', async (req, reply) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: 'ID i pasaktë' });
    const existing = db.prepare('SELECT id FROM suppliers WHERE id = ?').get(id);
    if (!existing) return reply.code(404).send({ error: 'Furnitori nuk u gjet' });
    const { error, data } = sanitizeSupplier(req.body);
    if (error) return reply.code(400).send({ error });
    db.prepare(
      `UPDATE suppliers SET name=?, phone=?, email=?, address=?, note=?, status=?,
         updated_at=datetime('now') WHERE id=?`
    ).run(data.name, data.phone, data.email, data.address, data.note, data.status, id);
    const row = db.prepare(`${SELECT_LIST} WHERE s.id = ? GROUP BY s.id`).get(id);
    return { supplier: publicSupplier(row) };
  });

  app.delete('/api/suppliers/:id', async (req, reply) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: 'ID i pasaktë' });
    const existing = db.prepare('SELECT id FROM suppliers WHERE id = ?').get(id);
    if (!existing) return reply.code(404).send({ error: 'Furnitori nuk u gjet' });
    const used = db.prepare('SELECT COUNT(*) AS n FROM supplier_purchases WHERE supplier_id = ?').get(id);
    if (used.n > 0) {
      return reply
        .code(409)
        .send({ error: 'Furnitori ka blerje të regjistruara — vendose si joaktiv në vend të fshirjes' });
    }
    db.prepare('DELETE FROM suppliers WHERE id = ?').run(id);
    return { ok: true };
  });

  /**
   * Blerje nga furnitori: rrit stokun, vendos çmimin e blerjes (çmimin real të paguar),
   * ruan historinë dhe e regjistron totalin te Shpenzimet.
   * body: { items: [{ productId, quantity, unitCost }], note?, purchaseDate? }
   */
  app.post('/api/suppliers/:id/purchases', async (req, reply) => {
    const supplierId = Number(req.params.id);
    if (!Number.isInteger(supplierId)) return reply.code(400).send({ error: 'ID i pasaktë' });
    const supplier = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(supplierId);
    if (!supplier) return reply.code(404).send({ error: 'Furnitori nuk u gjet' });
    if (supplier.status !== 'active') {
      return reply.code(400).send({ error: 'Furnitori është joaktiv — aktivizoje para blerjes' });
    }

    const body = req.body || {};
    const rawItems = Array.isArray(body.items) ? body.items : [];
    if (rawItems.length === 0) return reply.code(400).send({ error: 'Shto të paktën një produkt' });
    if (rawItems.length > 50) return reply.code(400).send({ error: 'Maksimumi 50 artikuj për blerje' });

    const items = [];
    for (const raw of rawItems) {
      const productId = Number(raw?.productId);
      if (!Number.isInteger(productId) || productId <= 0) {
        return reply.code(400).send({ error: 'Produkti është i detyrueshëm te çdo rresht' });
      }
      const product = db.prepare('SELECT id, name FROM products WHERE id = ?').get(productId);
      if (!product) return reply.code(400).send({ error: 'Një produkt i zgjedhur nuk ekziston' });
      const quantity = Number(raw?.quantity);
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100000) {
        return reply.code(400).send({ error: 'Sasia duhet të jetë numër i plotë (1–100000)' });
      }
      const unitCost = Number(raw?.unitCost);
      if (!Number.isFinite(unitCost) || unitCost < 0 || unitCost > 1e9) {
        return reply.code(400).send({ error: 'Çmimi i blerjes nuk është i vlefshëm' });
      }
      items.push({ product, quantity, unitCost: r2(unitCost) });
    }

    const purchaseDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body.purchaseDate ?? ''))
      ? String(body.purchaseDate)
      : new Date().toISOString().slice(0, 10);
    const note = String(body.note ?? '').trim().slice(0, 500);
    const batch = crypto.randomUUID();
    const createdBy = req.user?.username || '';
    let grandTotal = 0;

    const insertPurchase = db.prepare(
      `INSERT INTO supplier_purchases
         (supplier_id, batch, product_id, product_name, quantity, unit_cost, total, note, purchase_date, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const bumpStock = db.prepare(
      `UPDATE products SET stock_quantity = stock_quantity + ?, purchase_price = ?,
         updated_at = datetime('now') WHERE id = ?`
    );
    const insertExpense = db.prepare(
      `INSERT INTO expenses (type, amount, paid_by, payment_method, linked_module,
         linked_record, expense_date, notes, created_by)
       VALUES ('inventory_purchase', ?, 'company', 'cash', 'suppliers', ?, ?, ?, ?)`
    );

    const tx = db.transaction(() => {
      for (const it of items) {
        const total = r2(it.quantity * it.unitCost);
        grandTotal += total;
        insertPurchase.run(
          supplierId,
          batch,
          it.product.id,
          it.product.name,
          it.quantity,
          it.unitCost,
          total,
          note,
          purchaseDate,
          createdBy
        );
        bumpStock.run(it.quantity, it.unitCost, it.product.id);
      }
      grandTotal = r2(grandTotal);
      if (grandTotal > 0) {
        insertExpense.run(
          grandTotal,
          supplier.name,
          purchaseDate,
          `Blerje nga ${supplier.name} (${items.length} artikuj)${note ? ' — ' + note : ''}`,
          createdBy
        );
      }
    });
    tx();

    app.log.info(`Blerje nga "${supplier.name}": ${items.length} artikuj, ${grandTotal}€`);
    return reply.code(201).send({ batch, total: grandTotal, itemCount: items.length });
  });
}
