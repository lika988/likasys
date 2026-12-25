import { db } from '../db.js';
import { authenticate } from '../auth.js';

/** Moduli 02 — Produktet (ProductManager). */

const SORTS = {
  name: 'p.name COLLATE NOCASE ASC',
  stock: 'p.stock_quantity ASC',
  price: 'p.selling_price DESC',
  created: 'p.created_at DESC',
};

function parseJson(value, fallback) {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function publicProduct(row) {
  return {
    id: row.id,
    name: row.name,
    model: row.model || '',
    serialNumber: row.serial_number || '',
    description: row.description || '',
    categoryId: row.category_id,
    categoryName: row.category_name || '',
    stockQuantity: row.stock_quantity,
    purchasePrice: row.purchase_price,
    sellingPrice: row.selling_price,
    supplier: row.supplier || '',
    sku: row.sku || '',
    barcode: row.barcode || '',
    warrantyPeriod: row.warranty_period || '',
    tags: parseJson(row.tags, []),
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function asNumber(value, field, { integer = false, min = 0 } = {}) {
  const n = Number(value);
  if (!Number.isFinite(n)) return { error: `${field} duhet të jetë numër` };
  if (n < min) return { error: `${field} nuk mund të jetë më i vogël se ${min}` };
  const final = integer ? Math.trunc(n) : Math.round(n * 100) / 100;
  return { value: final };
}

function sanitize(body = {}) {
  const name = String(body.name ?? '').trim();
  if (!name) return { error: 'Emri i produktit është i detyrueshëm' };
  if (name.length < 2) return { error: 'Emri duhet të ketë të paktën 2 karaktere' };
  if (name.length > 150) return { error: 'Emri është shumë i gjatë (maks. 150)' };

  const categoryId = Number(body.categoryId);
  if (!Number.isInteger(categoryId) || categoryId <= 0) {
    return { error: 'Kategoria është e detyrueshme' };
  }
  const category = db.prepare('SELECT id FROM categories WHERE id = ?').get(categoryId);
  if (!category) return { error: 'Kategoria zgjedhur nuk ekziston' };

  if (body.stockQuantity === undefined || body.stockQuantity === null || body.stockQuantity === '') {
    return { error: 'Sasia në stok është e detyrueshme' };
  }
  const stock = asNumber(body.stockQuantity, 'Sasia në stok', { integer: true });
  if (stock.error) return stock;

  if (body.purchasePrice === undefined || body.purchasePrice === null || body.purchasePrice === '') {
    return { error: 'Çmimi i blerjes është i detyrueshëm' };
  }
  const purchase = asNumber(body.purchasePrice, 'Çmimi i blerjes');
  if (purchase.error) return purchase;

  if (body.sellingPrice === undefined || body.sellingPrice === null || body.sellingPrice === '') {
    return { error: 'Çmimi i shitjes është i detyrueshëm' };
  }
  const selling = asNumber(body.sellingPrice, 'Çmimi i shitjes');
  if (selling.error) return selling;

  const status = String(body.status ?? 'active');
  if (status !== 'active' && status !== 'inactive') {
    return { error: 'Statusi nuk është i vlefshëm' };
  }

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
      categoryId,
      stockQuantity: stock.value,
      purchasePrice: purchase.value,
      sellingPrice: selling.value,
      status,
      tags,
      model: text(body.model, 60),
      serialNumber: text(body.serialNumber, 60),
      description: text(body.description, 1000),
      supplier: text(body.supplier, 120),
      sku: text(body.sku, 60),
      barcode: text(body.barcode, 60),
      warrantyPeriod: text(body.warrantyPeriod, 50),
    },
  };
}

const SELECT_LIST = `
  SELECT p.*, c.name AS category_name
  FROM products p
  LEFT JOIN categories c ON c.id = p.category_id
`;

export default async function productRoutes(app) {
  app.addHook('preHandler', authenticate);

  // Statistika për faqen hyrëse të Inventarit
  app.get('/api/products/stats', async () => {
    const row = db
      .prepare(
        `SELECT COUNT(*) AS total,
                COALESCE(SUM(stock_quantity), 0) AS total_stock,
                COALESCE(SUM(stock_quantity * purchase_price), 0) AS stock_value,
                COALESCE(SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END), 0) AS active_count
         FROM products`
      )
      .get();
    const categories = db.prepare('SELECT COUNT(*) AS c FROM categories').get().c;
    return { ...row, categories };
  });

  // Listë me kërkim / filtra / renditje
  app.get('/api/products', async (req) => {
    const {
      search = '',
      category = '',
      status = '',
      sort = 'name',
      page = '1',
      per_page = '50',
    } = req.query;

    const where = [];
    const params = [];

    const q = String(search).trim();
    if (q) {
      where.push(
        `(p.name LIKE ? OR p.model LIKE ? OR p.sku LIKE ? OR p.barcode LIKE ?
          OR p.serial_number LIKE ? OR p.supplier LIKE ? OR p.tags LIKE ?)`
      );
      const like = `%${q}%`;
      params.push(like, like, like, like, like, like, like);
    }
    const catId = Number(category);
    if (Number.isInteger(catId) && catId > 0) {
      where.push('p.category_id = ?');
      params.push(catId);
    }
    if (status === 'active' || status === 'inactive') {
      where.push('p.status = ?');
      params.push(status);
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = db
      .prepare(`SELECT COUNT(*) AS c FROM products p ${whereSql}`)
      .get(...params).c;

    const limit = Math.min(Math.max(Number(per_page) || 50, 1), 200);
    const pageNum = Math.max(Number(page) || 1, 1);
    const order = SORTS[sort] || SORTS.name;

    const rows = db
      .prepare(`${SELECT_LIST} ${whereSql} ORDER BY ${order} LIMIT ? OFFSET ?`)
      .all(...params, limit, (pageNum - 1) * limit);

    return { items: rows.map(publicProduct), total };
  });

  // Një produkt
  app.get('/api/products/:id', async (req, reply) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: 'ID i pasaktë' });
    const row = db.prepare(`${SELECT_LIST} WHERE p.id = ?`).get(id);
    if (!row) return reply.code(404).send({ error: 'Produkti nuk u gjet' });
    return { product: publicProduct(row) };
  });

  // Krijo
  app.post('/api/products', async (req, reply) => {
    const { error, data } = sanitize(req.body);
    if (error) return reply.code(400).send({ error });

    const info = db
      .prepare(
        `INSERT INTO products
           (name, model, serial_number, description, category_id, stock_quantity,
            purchase_price, selling_price, supplier, sku, barcode, warranty_period,
            tags, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        data.name,
        data.model,
        data.serialNumber,
        data.description,
        data.categoryId,
        data.stockQuantity,
        data.purchasePrice,
        data.sellingPrice,
        data.supplier,
        data.sku,
        data.barcode,
        data.warrantyPeriod,
        JSON.stringify(data.tags),
        data.status
      );

    const row = db.prepare(`${SELECT_LIST} WHERE p.id = ?`).get(info.lastInsertRowid);
    // Logim automatik i blerjes te Shpenzimet (moduli07)
    const purchaseTotal = (Number(data.purchasePrice) || 0) * (Number(data.stockQuantity) || 0);
    if (purchaseTotal > 0) {
      db.prepare(
        `INSERT INTO expenses (type, amount, paid_by, payment_method, linked_module,
           linked_record, notes, created_by)
         VALUES ('inventory_purchase', ?, 'company', 'cash', 'inventory', ?, ?, ?)`
      ).run(
        purchaseTotal,
        data.name,
        `Blerje: ${data.name} × ${data.stockQuantity}`,
        req.user?.username || ''
      );
    }
    app.log.info(`Produkt i ri: "${data.name}" (#${row.id})`);
    return reply.code(201).send({ product: publicProduct(row) });
  });

  // Përditëso
  app.put('/api/products/:id', async (req, reply) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: 'ID i pasaktë' });
    const existing = db.prepare('SELECT id FROM products WHERE id = ?').get(id);
    if (!existing) return reply.code(404).send({ error: 'Produkti nuk u gjet' });

    const { error, data } = sanitize(req.body);
    if (error) return reply.code(400).send({ error });

    db.prepare(
      `UPDATE products SET
         name = ?, model = ?, serial_number = ?, description = ?, category_id = ?,
         stock_quantity = ?, purchase_price = ?, selling_price = ?, supplier = ?,
         sku = ?, barcode = ?, warranty_period = ?, tags = ?, status = ?,
         updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      data.name,
      data.model,
      data.serialNumber,
      data.description,
      data.categoryId,
      data.stockQuantity,
      data.purchasePrice,
      data.sellingPrice,
      data.supplier,
      data.sku,
      data.barcode,
      data.warrantyPeriod,
      JSON.stringify(data.tags),
      data.status,
      id
    );

    const row = db.prepare(`${SELECT_LIST} WHERE p.id = ?`).get(id);
    return { product: publicProduct(row) };
  });

  // Fshi
  app.delete('/api/products/:id', async (req, reply) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: 'ID i pasaktë' });
    const existing = db.prepare('SELECT name FROM products WHERE id = ?').get(id);
    if (!existing) return reply.code(404).send({ error: 'Produkti nuk u gjet' });

    db.prepare('DELETE FROM products WHERE id = ?').run(id);
    app.log.info(`Produkti u fshi: "${existing.name}" (#${id})`);
    return { ok: true, deleted: id };
  });

  /* ---------- Inventarizim (stocktake): numërim real i stokut ---------- */
  app.post('/api/products/stocktake', async (req) => {
    const counts = Array.isArray(req.body?.counts) ? req.body.counts.slice(0, 2000) : [];
    const stmt = db.prepare(
      `UPDATE products SET stock_quantity = ?, updated_at = datetime('now') WHERE id = ?`
    );
    let updated = 0;
    const tx = db.transaction((list) => {
      for (const c of list) {
        const id = Number(c.productId);
        const counted = Number(c.counted);
        if (!Number.isInteger(id) || !Number.isFinite(counted) || counted < 0) continue;
        updated += stmt.run(Math.trunc(counted), id).changes;
      }
    });
    tx(counts);
    app.log.info(`Inventarizim: ${updated} produkte u numëruan`);
    return { updated };
  });

  /* ---------- Import CSV/Excel i produkteve (JSON rreshta) ---------- */
  app.post('/api/products/import', async (req, reply) => {
    const rows = Array.isArray(req.body?.rows) ? req.body.rows.slice(0, 1000) : [];
    if (rows.length === 0) {
      return reply.code(400).send({ error: 'S\'ka rreshta për import' });
    }

    const findOrCreateCategory = (name) => {
      if (!name) {
        const def = db
          .prepare("SELECT id FROM categories WHERE name IN ('Të tjera','Pa kategori','Other') LIMIT 1")
          .get();
        if (def) return def.id;
        const ins = db.prepare('INSERT INTO categories (name) VALUES (?)');
        return ins.run('Të tjera').lastInsertRowid;
      }
      const found = db.prepare('SELECT id FROM categories WHERE name = ?').get(name);
      if (found) return found.id;
      return db.prepare('INSERT INTO categories (name) VALUES (?)').run(name).lastInsertRowid;
    };

    const insert = db.prepare(
      `INSERT INTO products
         (name, model, serial_number, description, category_id, stock_quantity,
          purchase_price, selling_price, supplier, sku, barcode, warranty_period,
          tags, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const results = { imported: 0, skipped: 0, errors: [] };
    const tx = db.transaction(() => {
      for (let i = 0; i < rows.length; i++) {
        const raw = rows[i] || {};
        try {
          const name = String(raw.name ?? '').trim();
          if (!name) {
            results.errors.push(`Rreshti ${i + 1}: emri mungon`);
            continue;
          }
          const imei = String(raw.imei ?? raw.serialNumber ?? '').trim();
          if (
            imei &&
            db.prepare('SELECT 1 FROM products WHERE serial_number = ?').get(imei)
          ) {
            results.skipped++;
            continue;
          }
          const { error, data } = sanitize({
            name,
            categoryId: findOrCreateCategory(String(raw.category ?? '').trim()),
            stockQuantity: raw.stockQuantity ?? 0,
            purchasePrice: raw.purchasePrice ?? 0,
            sellingPrice: raw.sellingPrice ?? 0,
            model: raw.model ?? '',
            serialNumber: imei,
            supplier: raw.supplier ?? '',
            description: raw.notes ?? raw.description ?? '',
            status: 'active',
          });
          if (error) {
            results.errors.push(`Rreshti ${i + 1}: ${error}`);
            continue;
          }
          insert.run(
            data.name,
            data.model,
            data.serialNumber,
            data.description,
            data.categoryId,
            data.stockQuantity,
            data.purchasePrice,
            data.sellingPrice,
            data.supplier,
            data.sku,
            data.barcode,
            data.warrantyPeriod,
            JSON.stringify(data.tags),
            data.status
          );
          results.imported++;
        } catch (e) {
          results.errors.push(`Rreshti ${i + 1}: ${e.message}`);
        }
      }
    });
    tx();
    app.log.info(`Import produkte: ${results.imported} të importuara, ${results.skipped} anashkaluara`);
    return results;
  });
}
