import { db } from '../db.js';
import { authenticate } from '../auth.js';

/** Moduli 02 — Kategoritë (CategoryManager). */

function publicCategory(row) {
  return {
    id: row.id,
    name: row.name,
    description: row.description || '',
    status: row.status,
    productCount: row.product_count ?? 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function sanitize(body = {}) {
  const name = String(body.name ?? '').trim();
  if (!name) return { error: 'Emri i kategorisë është i detyrueshëm' };
  if (name.length < 2) return { error: 'Emri duhet të ketë të paktën 2 karaktere' };
  if (name.length > 80) return { error: 'Emri është shumë i gjatë (maks. 80)' };

  const status = String(body.status ?? 'active');
  if (status !== 'active' && status !== 'inactive') {
    return { error: 'Statusi nuk është i vlefshëm' };
  }

  return {
    data: {
      name,
      description: String(body.description ?? '').trim().slice(0, 500),
      status,
    },
  };
}

const SELECT_ONE = `
  SELECT c.*,
         (SELECT COUNT(*) FROM products WHERE category_id = c.id) AS product_count
  FROM categories c
`;

export default async function categoryRoutes(app) {
  app.addHook('preHandler', authenticate);

  // Të gjitha kategoritë me numrin e produkteve (lidhja me Product dropdown)
  app.get('/api/categories', async () => {
    const rows = db
      .prepare(
        `SELECT c.*, COUNT(p.id) AS product_count
         FROM categories c
         LEFT JOIN products p ON p.category_id = c.id
         GROUP BY c.id
         ORDER BY c.name COLLATE NOCASE`
      )
      .all();
    return { items: rows.map(publicCategory), total: rows.length };
  });

  app.get('/api/categories/:id', async (req, reply) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: 'ID i pasaktë' });
    const row = db.prepare(`${SELECT_ONE} WHERE c.id = ?`).get(id);
    if (!row) return reply.code(404).send({ error: 'Kategoria nuk u gjet' });
    return { category: publicCategory(row) };
  });

  app.post('/api/categories', async (req, reply) => {
    const { error, data } = sanitize(req.body);
    if (error) return reply.code(400).send({ error });

    try {
      const info = db
        .prepare('INSERT INTO categories (name, description, status) VALUES (?, ?, ?)')
        .run(data.name, data.description, data.status);
      const row = db
        .prepare(`${SELECT_ONE} WHERE c.id = ?`)
        .get(info.lastInsertRowid);
      app.log.info(`Kategori e re: "${data.name}" (#${row.id})`);
      return reply.code(201).send({ category: publicCategory(row) });
    } catch (e) {
      if (String(e.code || '').includes('SQLITE_CONSTRAINT_UNIQUE')) {
        return reply.code(409).send({ error: `Kategoria "${data.name}" ekziston tashmë` });
      }
      throw e;
    }
  });

  app.put('/api/categories/:id', async (req, reply) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: 'ID i pasaktë' });
    const existing = db.prepare('SELECT id FROM categories WHERE id = ?').get(id);
    if (!existing) return reply.code(404).send({ error: 'Kategoria nuk u gjet' });

    const { error, data } = sanitize(req.body);
    if (error) return reply.code(400).send({ error });

    try {
      db.prepare(
        `UPDATE categories
         SET name = ?, description = ?, status = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(data.name, data.description, data.status, id);
    } catch (e) {
      if (String(e.code || '').includes('SQLITE_CONSTRAINT_UNIQUE')) {
        return reply.code(409).send({ error: `Kategoria "${data.name}" ekziston tashmë` });
      }
      throw e;
    }

    const row = db.prepare(`${SELECT_ONE} WHERE c.id = ?`).get(id);
    return { category: publicCategory(row) };
  });

  // Fshi — ndalohet nëse përdoret nga produkte (sill sipas spec-it)
  app.delete('/api/categories/:id', async (req, reply) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: 'ID i pasaktë' });

    const row = db.prepare(`${SELECT_ONE} WHERE c.id = ?`).get(id);
    if (!row) return reply.code(404).send({ error: 'Kategoria nuk u gjet' });

    if (row.product_count > 0) {
      return reply.code(409).send({
        error: `Kategoria "${row.name}" është në përdorim nga ${row.product_count} produkt(e) — hiq produktet ose ndrysho kategorinë e tyre fillimisht`,
        count: row.product_count,
      });
    }

    db.prepare('DELETE FROM categories WHERE id = ?').run(id);
    app.log.info(`Kategoria u fshi: "${row.name}" (#${id})`);
    return { ok: true, deleted: id };
  });
}
