import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { db } from '../db.js';
import { authenticate } from '../auth.js';
import { config } from '../config.js';
import { nextInvoiceNumber, publicInvoice, SELECT as INV_SELECT } from './invoices.js';

/** Moduli 03 — Ofertat (OfferBuilder). */

const FILES_DIR = path.join(config.dataDir, 'offer-files');
fs.mkdirSync(FILES_DIR, { recursive: true });

const STATUSES = ['Draft', 'Sent', 'Accepted', 'Rejected'];
const ALLOWED_ATTACH = {
  'application/pdf': '.pdf',
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
};
const MAX_ATTACH_BYTES = 5 * 1024 * 1024; // 5MB
const MAX_ATTACHMENTS = 10;

const r2 = (n) => Math.round(n * 100) / 100;

function parseJson(value, fallback) {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function isDate(str) {
  return /^\d{4}-\d{2}-\d{2}$/.test(str) && !Number.isNaN(new Date(str).getTime());
}

const SELECT = `
  SELECT o.*, c.name AS client_name, c.business_name AS client_business,
         c.phones AS client_phones, c.address AS client_address,
         c.location AS client_location
  FROM offers o
  LEFT JOIN clients c ON c.id = o.client_id
`;

function publicOffer(row) {
  return {
    id: row.id,
    offerNumber: row.offer_number,
    clientId: row.client_id,
    clientName: row.client_name || '',
    clientBusiness: row.client_business || '',
    clientPhones: parseJson(row.client_phones, []),
    clientAddress: row.client_address || '',
    clientLocation: row.client_location || '',
    offerDate: row.offer_date,
    validUntil: row.valid_until || '',
    note: row.note || '',
    status: row.status,
    subtotal: row.subtotal,
    discountType: row.discount_type,
    discountValue: row.discount_value,
    taxPercent: row.tax_percent,
    total: row.total,
    convertedInvoiceId: row.converted_invoice_id ?? null,
    respondedAt: row.responded_at || '',
    respondedName: row.responded_name || '',
    publicToken: row.public_token || null,
    items: parseJson(row.items, []),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Totalet llogariten GJITHMONË në server (klienti nuk i besohet). */
function computeTotals(items, discountType, discountValue, taxPercent) {
  const subtotal = r2(items.reduce((s, it) => s + it.quantity * it.unitPrice, 0));
  let discount =
    discountType === 'percent' ? subtotal * (discountValue / 100) : discountValue;
  discount = r2(Math.min(Math.max(discount, 0), subtotal));
  const taxable = r2(subtotal - discount);
  const tax = r2(taxable * (taxPercent / 100));
  const total = r2(taxable + tax);
  return { subtotal, discount, tax, total };
}

function sanitizeOffer(body = {}) {
  const clientId = Number(body.clientId);
  if (!Number.isInteger(clientId) || clientId <= 0) {
    return { error: 'Klienti është i detyrueshëm' };
  }
  const client = db.prepare('SELECT id FROM clients WHERE id = ?').get(clientId);
  if (!client) return { error: 'Klienti zgjedhur nuk ekziston' };

  let offerDate = String(body.offerDate ?? '').trim();
  if (!offerDate) offerDate = new Date().toISOString().slice(0, 10);
  if (!isDate(offerDate)) return { error: 'Data e ofertës nuk është e vlefshme' };

  let validUntil = String(body.validUntil ?? '').trim();
  if (validUntil && !isDate(validUntil)) {
    return { error: 'Data "Vlen deri" nuk është e vlefshme' };
  }

  const status = String(body.status ?? 'Draft');
  if (!STATUSES.includes(status)) return { error: 'Statusi nuk është i vlefshëm' };

  const discountType = String(body.discountType ?? 'percent') === 'fixed' ? 'fixed' : 'percent';
  const discountValue = Number(body.discountValue ?? 0);
  if (!Number.isFinite(discountValue) || discountValue < 0) {
    return { error: 'Zbritja nuk është e vlefshme' };
  }
  if (discountType === 'percent' && discountValue > 100) {
    return { error: 'Zbritja në % nuk mund të kalojë 100' };
  }
  const taxPercent = Number(body.taxPercent ?? 0);
  if (!Number.isFinite(taxPercent) || taxPercent < 0 || taxPercent > 100) {
    return { error: 'Taksa duhet të jetë 0–100%' };
  }

  const rawItems = Array.isArray(body.items) ? body.items : [];
  if (rawItems.length === 0) return { error: 'Shto të paktën një artikull në ofertë' };
  if (rawItems.length > 100) return { error: 'Maksimumi 100 artikuj' };

  // Dy lloje artikujsh: produkt (nga inventari) dhe punë/montim (pa produkt).
  // Puna jepet me emër + çmim — p.sh. \"Montim kamere\" 25€/copë ose 80€/copë.
  const items = [];
  for (const raw of rawItems) {
    const isLabor =
      raw?.kind === 'labor' || (!raw?.productId && String(raw?.name ?? '').trim() !== '');

    const qty = Number(raw?.quantity);
    if (!Number.isFinite(qty) || qty < 1 || qty > 999999) {
      return { error: 'Sasia duhet të jetë ≥ 1' };
    }
    const price = Number(raw?.unitPrice);
    if (!Number.isFinite(price) || price < 0) {
      return { error: 'Çmimi nuk është i vlefshëm' };
    }

    if (isLabor) {
      const name = String(raw?.name ?? '')
        .trim()
        .slice(0, 200);
      if (!name) return { error: 'Puna/montimi duhet të ketë emër' };
      items.push({
        kind: 'labor',
        productId: null,
        name,
        model: '',
        description: String(raw?.description ?? '')
          .trim()
          .slice(0, 500),
        quantity: Math.trunc(qty),
        unitPrice: r2(price),
        purchasePrice: 0,
      });
      continue;
    }

    const pid = Number(raw?.productId);
    if (!Number.isInteger(pid) || pid <= 0) {
      return { error: 'Çdo artikull duhet të jetë produkt ose punë (montim) me emër' };
    }
    const product = db
      .prepare(
        'SELECT id, name, model, description, purchase_price FROM products WHERE id = ?'
      )
      .get(pid);
    if (!product) return { error: `Produkti #${pid} nuk ekziston më` };

    items.push({
      kind: 'product',
      productId: product.id,
      name: product.name,
      model: product.model || '',
      description: String(raw?.description ?? product.description ?? '')
        .trim()
        .slice(0, 500),
      quantity: Math.trunc(qty),
      unitPrice: r2(price),
      // Çmimi i blerjes (te furnitori) — për llogaritjen e fitimit
      purchasePrice: r2(Number(product.purchase_price) || 0),
    });
  }

  return {
    data: {
      clientId,
      offerDate,
      validUntil,
      status,
      discountType,
      discountValue: r2(discountValue),
      taxPercent: r2(taxPercent),
      note: String(body.note ?? '').trim().slice(0, 2000),
      items,
    },
  };
}

function nextOfferNumber() {
  const last = db
    .prepare('SELECT offer_number FROM offers ORDER BY id DESC LIMIT 1')
    .get();
  let n = 1;
  if (last) {
    const m = /(\d+)$/.exec(last.offer_number);
    if (m) n = Number(m[1]) + 1;
  }
  let number = `OFR-${String(n).padStart(4, '0')}`;
  while (db.prepare('SELECT 1 FROM offers WHERE offer_number = ?').get(number)) {
    n += 1;
    number = `OFR-${String(n).padStart(4, '0')}`;
  }
  return number;
}

function attachmentPublic(row) {
  return {
    id: row.id,
    filename: row.filename,
    mime: row.mime,
    size: row.size,
    createdAt: row.created_at,
  };
}

export default async function offerRoutes(app) {
  app.addHook('preHandler', authenticate);

  /* ---------------- Ofertat ---------------- */

  app.get('/api/offers', async (req) => {
    const { search = '', status = '', page = '1', per_page = '50' } = req.query;
    const where = [];
    const params = [];

    const q = String(search).trim();
    if (q) {
      where.push('(o.offer_number LIKE ? OR c.name LIKE ? OR c.business_name LIKE ?)');
      const like = `%${q}%`;
      params.push(like, like, like);
    }
    if (STATUSES.includes(status)) {
      where.push('o.status = ?');
      params.push(status);
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = db
      .prepare(
        `SELECT COUNT(*) AS c FROM offers o
         LEFT JOIN clients c ON c.id = o.client_id ${whereSql}`
      )
      .get(...params).c;

    const limit = Math.min(Math.max(Number(per_page) || 50, 1), 200);
    const pageNum = Math.max(Number(page) || 1, 1);
    const rows = db
      .prepare(`${SELECT} ${whereSql} ORDER BY o.id DESC LIMIT ? OFFSET ?`)
      .all(...params, limit, (pageNum - 1) * limit);

    return { items: rows.map(publicOffer), total };
  });

  app.get('/api/offers/:id', async (req, reply) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: 'ID i pasaktë' });
    const row = db.prepare(`${SELECT} WHERE o.id = ?`).get(id);
    if (!row) return reply.code(404).send({ error: 'Oferta nuk u gjet' });
    const attachments = db
      .prepare('SELECT * FROM offer_attachments WHERE offer_id = ? ORDER BY id')
      .all(id)
      .map(attachmentPublic);
    return { offer: { ...publicOffer(row), attachments } };
  });

  app.post('/api/offers', async (req, reply) => {
    const { error, data } = sanitizeOffer(req.body);
    if (error) return reply.code(400).send({ error });

    const totals = computeTotals(data.items, data.discountType, data.discountValue, data.taxPercent);
    const number = nextOfferNumber();

    const info = db
      .prepare(
        `INSERT INTO offers
           (offer_number, client_id, offer_date, valid_until, note, status,
            subtotal, discount_type, discount_value, tax_percent, total, items)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        number,
        data.clientId,
        data.offerDate,
        data.validUntil,
        data.note,
        data.status,
        totals.subtotal,
        data.discountType,
        data.discountValue,
        data.taxPercent,
        totals.total,
        JSON.stringify(data.items)
      );

    const row = db.prepare(`${SELECT} WHERE o.id = ?`).get(info.lastInsertRowid);
    app.log.info(`Ofertë e re: ${number} (#${row.id})`);
    return reply.code(201).send({ offer: publicOffer(row) });
  });

  app.put('/api/offers/:id', async (req, reply) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: 'ID i pasaktë' });
    const existing = db.prepare('SELECT id FROM offers WHERE id = ?').get(id);
    if (!existing) return reply.code(404).send({ error: 'Oferta nuk u gjet' });

    const { error, data } = sanitizeOffer(req.body);
    if (error) return reply.code(400).send({ error });

    const totals = computeTotals(data.items, data.discountType, data.discountValue, data.taxPercent);

    db.prepare(
      `UPDATE offers SET
         client_id = ?, offer_date = ?, valid_until = ?, note = ?, status = ?,
         subtotal = ?, discount_type = ?, discount_value = ?, tax_percent = ?,
         total = ?, items = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      data.clientId,
      data.offerDate,
      data.validUntil,
      data.note,
      data.status,
      totals.subtotal,
      data.discountType,
      data.discountValue,
      data.taxPercent,
      totals.total,
      JSON.stringify(data.items),
      id
    );

    const row = db.prepare(`${SELECT} WHERE o.id = ?`).get(id);
    return { offer: publicOffer(row) };
  });

  // Ndryshim statusi (Dërgo / Prano / Refuzo)
  app.post('/api/offers/:id/status', async (req, reply) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: 'ID i pasaktë' });
    const existing = db.prepare('SELECT id FROM offers WHERE id = ?').get(id);
    if (!existing) return reply.code(404).send({ error: 'Oferta nuk u gjet' });

    const status = String(req.body?.status ?? '');
    if (!STATUSES.includes(status)) return reply.code(400).send({ error: 'Statusi nuk është i vlefshëm' });

    db.prepare(
      "UPDATE offers SET status = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(status, id);
    const row = db.prepare(`${SELECT} WHERE o.id = ?`).get(id);
    return { offer: publicOffer(row) };
  });

  // Linku/QR publik i ofertës (klienti pranon ose refuzon pa hyrje)
  app.post('/api/offers/:id/public-token', async (req, reply) => {
    const id = Number(req.params.id);
    const row = db.prepare('SELECT id, public_token FROM offers WHERE id = ?').get(id);
    if (!row) return reply.code(404).send({ error: 'Oferta nuk u gjet' });
    let token = row.public_token;
    if (!token) {
      token = crypto.randomBytes(24).toString('hex');
      db.prepare('UPDATE offers SET public_token = ? WHERE id = ?').run(token, id);
    }
    return { token };
  });

  app.delete('/api/offers/:id', async (req, reply) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: 'ID i pasaktë' });
    const existing = db.prepare('SELECT offer_number FROM offers WHERE id = ?').get(id);
    if (!existing) return reply.code(404).send({ error: 'Oferta nuk u gjet' });

    // Pastrimi i skedarëve të bashkëngjitur
    try {
      await fs.promises.rm(path.join(FILES_DIR, String(id)), { recursive: true, force: true });
    } catch { /* injorohet */ }

    db.prepare('DELETE FROM offers WHERE id = ?').run(id); // cascades te attachments
    app.log.info(`Oferta u fshi: ${existing.offer_number} (#${id})`);
    return { ok: true, deleted: id };
  });

  /* ---------------- Bashkëngjitjet (PDF/Imazhe) ---------------- */

  app.post(
    '/api/offers/:id/attachments',
    { bodyLimit: 10 * 1024 * 1024 },
    async (req, reply) => {
      const offerId = Number(req.params.id);
      if (!Number.isInteger(offerId)) return reply.code(400).send({ error: 'ID i pasaktë' });
      const offer = db.prepare('SELECT id FROM offers WHERE id = ?').get(offerId);
      if (!offer) return reply.code(404).send({ error: 'Oferta nuk u gjet' });

      const { filename = '', mime = '', data = '' } = req.body || {};
      if (!ALLOWED_ATTACH[mime]) {
        return reply
          .code(400)
          .send({ error: 'Lejohen vetëm PDF ose imazhe (PNG, JPEG, WebP)' });
      }

      const b64 = String(data).replace(/^data:[^,]+,/, '');
      const buf = Buffer.from(b64, 'base64');
      if (!buf.length) return reply.code(400).send({ error: 'Skedari është bosh' });
      if (buf.length > MAX_ATTACH_BYTES) {
        return reply.code(400).send({ error: 'Maksimumi 5MB për skedar' });
      }

      const count = db
        .prepare('SELECT COUNT(*) AS c FROM offer_attachments WHERE offer_id = ?')
        .get(offerId).c;
      if (count >= MAX_ATTACHMENTS) {
        return reply.code(400).send({ error: `Maksimumi ${MAX_ATTACHMENTS} bashkëngjitje` });
      }

      const stored = `${crypto.randomUUID()}${ALLOWED_ATTACH[mime]}`;
      const dir = path.join(FILES_DIR, String(offerId));
      await fs.promises.mkdir(dir, { recursive: true });
      await fs.promises.writeFile(path.join(dir, stored), buf);

      const safeName =
        path.basename(String(filename)).replace(/[^\w.\- ()]/g, '_').slice(0, 120) ||
        `skedari${ALLOWED_ATTACH[mime]}`;

      const info = db
        .prepare(
          'INSERT INTO offer_attachments (offer_id, filename, stored_name, mime, size) VALUES (?, ?, ?, ?, ?)'
        )
        .run(offerId, safeName, stored, mime, buf.length);

      return reply.code(201).send({
        attachment: attachmentPublic({
          id: info.lastInsertRowid,
          filename: safeName,
          mime,
          size: buf.length,
          created_at: new Date().toISOString(),
        }),
      });
    }
  );

  app.get('/api/offers/:id/attachments/:attId', async (req, reply) => {
    const offerId = Number(req.params.id);
    const attId = Number(req.params.attId);
    if (!Number.isInteger(offerId) || !Number.isInteger(attId)) {
      return reply.code(400).send({ error: 'ID i pasaktë' });
    }
    const att = db
      .prepare('SELECT * FROM offer_attachments WHERE id = ? AND offer_id = ?')
      .get(attId, offerId);
    if (!att) return reply.code(404).send({ error: 'Bashkëngjitja nuk u gjet' });

    const filePath = path.join(FILES_DIR, String(offerId), att.stored_name);
    if (!fs.existsSync(filePath)) {
      return reply.code(404).send({ error: 'Skedari mungon në disk' });
    }
    const buf = await fs.promises.readFile(filePath);
    return reply
      .type(att.mime || 'application/octet-stream')
      .header('Content-Disposition', `attachment; filename="${String(att.filename).replace(/"/g, '')}"`)
      .send(buf);
  });

  app.delete('/api/offers/:id/attachments/:attId', async (req, reply) => {
    const offerId = Number(req.params.id);
    const attId = Number(req.params.attId);
    if (!Number.isInteger(offerId) || !Number.isInteger(attId)) {
      return reply.code(400).send({ error: 'ID i pasaktë' });
    }
    const att = db
      .prepare('SELECT * FROM offer_attachments WHERE id = ? AND offer_id = ?')
      .get(attId, offerId);
    if (!att) return reply.code(404).send({ error: 'Bashkëngjitja nuk u gjet' });

    try {
      await fs.promises.unlink(path.join(FILES_DIR, String(offerId), att.stored_name));
    } catch { /* injorohet */ }
    db.prepare('DELETE FROM offer_attachments WHERE id = ?').run(attId);
    return { ok: true, deleted: attId };
  });

  /* ---------------- Modelet (Use Template) ---------------- */

  app.get('/api/offer-templates', async () => {
    const rows = db
      .prepare('SELECT id, name, created_at FROM offer_templates ORDER BY name COLLATE NOCASE')
      .all();
    return {
      items: rows.map((r) => ({ id: r.id, name: r.name, createdAt: r.created_at })),
      total: rows.length,
    };
  });

  app.post('/api/offer-templates', async (req, reply) => {
    const name = String(req.body?.name ?? '').trim();
    if (!name || name.length < 2) {
      return reply.code(400).send({ error: 'Emri i modelit duhet të ketë 2+ karaktere' });
    }
    if (name.length > 80) return reply.code(400).send({ error: 'Emri është shumë i gjatë' });

    const payload = req.body?.payload;
    if (!payload || typeof payload !== 'object' || !Array.isArray(payload.items)) {
      return reply.code(400).send({ error: 'Modeli nuk ka të dhëna të vlefshme' });
    }

    try {
      const info = db
        .prepare('INSERT INTO offer_templates (name, payload) VALUES (?, ?)')
        .run(name, JSON.stringify(payload));
      return reply.code(201).send({ template: { id: info.lastInsertRowid, name } });
    } catch (e) {
      if (String(e.code || '').includes('SQLITE_CONSTRAINT_UNIQUE')) {
        return reply.code(409).send({ error: `Modeli "${name}" ekziston tashmë` });
      }
      throw e;
    }
  });

  app.delete('/api/offer-templates/:id', async (req, reply) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: 'ID i pasaktë' });
    const existing = db.prepare('SELECT id FROM offer_templates WHERE id = ?').get(id);
    if (!existing) return reply.code(404).send({ error: 'Modeli nuk u gjet' });
    db.prepare('DELETE FROM offer_templates WHERE id = ?').run(id);
    return { ok: true, deleted: id };
  });

  // Lexo payload-in e një modeli (për "Përdor model")
  app.get('/api/offer-templates/:id', async (req, reply) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: 'ID i pasaktë' });
    const row = db.prepare('SELECT * FROM offer_templates WHERE id = ?').get(id);
    if (!row) return reply.code(404).send({ error: 'Modeli nuk u gjet' });
    let payload = {};
    try {
      payload = JSON.parse(row.payload);
    } catch { /* bosh */ }
    return { template: { id: row.id, name: row.name, payload } };
  });

  /* ---------- Oferta → Faturë (një klik) ---------- */
  app.post('/api/offers/:id/to-invoice', async (req, reply) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: 'ID i pasaktë' });
    const offer = db
      .prepare(
        'SELECT * FROM offers WHERE id = ?'
      )
      .get(id);
    if (!offer) return reply.code(404).send({ error: 'Oferta nuk u gjet' });
    if (offer.status === 'Rejected') {
      return reply.code(400).send({ error: 'Oferta e refuzuar nuk kthehet në faturë' });
    }
    if (offer.converted_invoice_id) {
      return reply
        .code(400)
        .send({ error: 'Kjo ofertë është kthyer tashmë në faturë' });
    }
    let items = [];
    try {
      items = JSON.parse(offer.items || '[]');
    } catch {
      items = [];
    }
    const lines = items
      .map((it) => ({
        product_id: it.productId ?? null,
        name: it.name || 'Artikull',
        price: Number(it.unitPrice) || 0,
        qty: Math.max(1, Number(it.quantity) || 1),
      }))
      .filter((l) => l.price > 0 || l.product_id);
    if (lines.length === 0) {
      return reply.code(400).send({ error: "Oferta s'ka artikuj" });
    }

    const number = nextInvoiceNumber();
    const info = db
      .prepare(
        `INSERT INTO invoices
           (invoice_number, client_id, items, subtotal, discount, tax_rate,
            tax_amount, total, payment_method, amount_paid, change_due,
            status, notes, created_by, kind)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'cash', 0, 0, 'issued', ?, ?, 'invoice')`
      )
      .run(
        number,
        offer.client_id,
        JSON.stringify(lines),
        offer.subtotal,
        offer.discount_value || 0,
        offer.tax_percent || 0,
        r2((offer.subtotal - (offer.discount_value || 0)) * (offer.tax_percent || 0) / 100),
        offer.total,
        `Nga oferta ${offer.offer_number}`,
        req.user.username
      );

    db.prepare(
      "UPDATE offers SET status = 'Accepted', converted_invoice_id = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(info.lastInsertRowid, id);

    const fresh = db.prepare(`${INV_SELECT} WHERE i.id = ?`).get(info.lastInsertRowid);
    app.log.info(`Oferta ${offer.offer_number} → fatura ${number}`);
    return reply.code(201).send({ invoice: publicInvoice(fresh) });
  });
}
