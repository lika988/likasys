import { db, getSetting } from '../db.js';
import { authenticate } from '../auth.js';
import crypto from 'node:crypto';

/**
 * Moduli04 — Faturat · POS (InvoiceWorkspace).
 * Statuset: draft (mbajtur) → issued (e lëshuar, pa paguar) → paid (e paguar).
 * Kur fatura paguhet: zbritet automatikisht stoki i produkteve.
 */

export const SELECT = `
  SELECT i.*, c.name AS client_name,
         json_extract(c.phones, '$[0]') AS client_phone,
         c.email AS client_email
  FROM invoices i
  LEFT JOIN clients c ON c.id = i.client_id
`;

const PAY_METHODS = ['cash', 'card', 'mobile', 'split'];
const STATUSES = ['draft', 'issued', 'paid'];

export function publicInvoice(row) {
  let items = [];
  try {
    items = JSON.parse(row.items || '[]');
  } catch {
    items = [];
  }
  return {
    id: row.id,
    number: row.invoice_number,
    clientId: row.client_id,
    clientName: row.client_name || null,
    clientPhone: row.client_phone || null,
    clientEmail: row.client_email || null,
    items,
    subtotal: row.subtotal,
    discount: row.discount,
    taxRate: row.tax_rate,
    taxAmount: row.tax_amount,
    total: row.total,
    paymentMethod: row.payment_method,
    amountPaid: row.amount_paid,
    changeDue: row.change_due,
    status: row.status,
    kind: row.kind || 'invoice',
    parentId: row.parent_id ?? null,
    notes: row.notes,
    createdBy: row.created_by,
    createdAt: row.created_at,
    paidAt: row.paid_at,
  };
}

/**
 * Numri i faturës — sipas formës te Cilësimet (defaults.invoiceFormat),
 * p.sh. "INV-mm-dd-yy-###" → INV-24-12-26-001. Nëse forma mungon ose s'ka
 * "###", përdoret INV-AAAAMMDD-###.
 */
export function nextInvoiceNumber() {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yy = String(d.getFullYear()).slice(-2);
  const yyyy = d.getFullYear();
  const subDate = (s) =>
    s.replace(/yyyy/g, String(yyyy)).replace(/mm/g, mm).replace(/dd/g, dd).replace(/yy/g, yy);

  const fmt = String(getSetting('defaults.invoiceFormat', '') || '').trim();
  const hash = fmt && fmt.length <= 40 ? fmt.match(/#+/) : null;
  let before;
  let after;
  let seqLen;
  if (hash) {
    seqLen = hash[0].length;
    before = subDate(fmt.slice(0, hash.index));
    after = subDate(fmt.slice(hash.index + hash[0].length));
  } else {
    seqLen = 3;
    before = `INV-${yyyy}${mm}${dd}-`;
    after = '';
  }

  const row = db
    .prepare('SELECT COUNT(*) AS c FROM invoices WHERE invoice_number LIKE ?')
    .get(`${before}%`);
  for (let n = row.c + 1; n < row.c + 1000; n++) {
    const num = `${before}${String(n).padStart(seqLen, '0')}${after}`;
    if (!db.prepare('SELECT 1 FROM invoices WHERE invoice_number = ?').get(num)) {
      return num;
    }
  }
  return `${before}${Date.now()}${after}`;
}

/** Llogarit totalet nga artikujt (validimi bazë). */
function computeTotals(items, discountRaw, taxRateRaw) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Fatura duhet të ketë të paktën1 artikull');
  }
  const clean = items.map((it) => {
    const price = Number(it.price);
    const qty = Number(it.qty);
    if (!Number.isFinite(price) || price < 0) throw new Error('Çmimi i pasaktë');
    if (!Number.isFinite(qty) || qty < 1 || !Number.isInteger(qty)) {
      throw new Error('Sasia duhet të jetë numër i plotë ≥1');
    }
    const productId = it.product_id ? Number(it.product_id) : null;
    // Snapshot i kostos (çmimi i blerjes në momentin e shitjes) — për raportin e fitimit
    const cost = productId
      ? Number(db.prepare('SELECT purchase_price FROM products WHERE id = ?').get(productId)?.purchase_price) || 0
      : 0;
    return {
      product_id: productId,
      name: String(it.name || '').slice(0, 200),
      price,
      qty,
      cost,
    };
  });
  const subtotal = clean.reduce((s, it) => s + it.price * it.qty, 0);
  const discount = Math.min(Math.max(Number(discountRaw) || 0, 0), subtotal);
  const taxRate = Math.min(Math.max(Number(taxRateRaw) || 0, 0), 100);
  const taxAmount = ((subtotal - discount) * taxRate) / 100;
  const total = subtotal - discount + taxAmount;
  const round = (x) => Math.round(x * 100) / 100;
  return {
    items: clean,
    subtotal: round(subtotal),
    discount: round(discount),
    taxRate,
    taxAmount: round(taxAmount),
    total: round(total),
  };
}

/** Zbrit stokun (kurrë nën0 — klamposim në dispozicion). */
function deductStock(items) {
  const stmt = db.prepare(
    `UPDATE products
     SET stock_quantity = MAX(stock_quantity - ?, 0),
         updated_at = datetime('now')
     WHERE id = ?`
  );
  const tx = db.transaction((list) => {
    for (const it of list) {
      if (it.product_id) stmt.run(it.qty, it.product_id);
    }
  });
  tx(items);
}

export default async function invoiceRoutes(app) {
  // Të gjitha rrugët e këtij moduli kërkojnë hyrje
  app.addHook('preHandler', authenticate);

  // Listë me kërkim + filtr statusi
  app.get('/api/invoices', async (req) => {
    const { search = '', status = '', per_page = '200' } = req.query;
    const where = [];
    const params = [];

    const q = String(search).trim();
    if (q) {
      where.push(
        `(i.invoice_number LIKE ? OR c.name LIKE ? OR c.phones LIKE ?)`
      );
      const like = `%${q}%`;
      params.push(like, like, like);
    }
    if (STATUSES.includes(status)) {
      where.push('i.status = ?');
      params.push(status);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const limit = Math.min(Math.max(Number(per_page) || 200, 1), 500);

    const rows = db
      .prepare(`${SELECT} ${whereSql} ORDER BY i.id DESC LIMIT ?`)
      .all(...params, limit);
    return { items: rows.map(publicInvoice) };
  });

  // Një faturë
  app.get('/api/invoices/:id', async (req, reply) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: 'ID i pasaktë' });
    const row = db.prepare(`${SELECT} WHERE i.id = ?`).get(id);
    if (!row) return reply.code(404).send({ error: 'Fatura nuk u gjet' });
    return { invoice: publicInvoice(row) };
  });

  // Krijo (draft / issued / paid — pagesa e plotë → zbrit stok)
  app.post('/api/invoices', async (req, reply) => {
    const b = req.body || {};
    let t;
    try {
      t = computeTotals(b.items, b.discount, b.taxRate);
    } catch (e) {
      return reply.code(400).send({ error: e.message });
    }

    let status = ['draft', 'issued', 'paid'].includes(b.status) ? b.status : 'issued';
    const method = PAY_METHODS.includes(b.payment_method || b.paymentMethod)
      ? (b.payment_method || b.paymentMethod)
      : 'cash';
    // Nëse "paid" pa shumë të dërguar → paguhet totali
    const paidRaw = b.amount_paid ?? b.amountPaid;
    let amountPaid =
      paidRaw !== undefined && paidRaw !== null && paidRaw !== ''
        ? Math.max(Number(paidRaw) || 0, 0)
        : status === 'paid'
        ? t.total
        : 0;
    const changeDue = Math.max(amountPaid - t.total, 0);

    // Pagesë e plotë e detyrueshme për statusin "paid"
    if (status === 'paid' && amountPaid < t.total) {
      status = 'issued';
    }
    if (status === 'paid') amountPaid = t.total; // pa "kmbim" kur shlyhet totali

    const clientId = b.clientId ? Number(b.clientId) : null;
    if (clientId && !db.prepare('SELECT 1 FROM clients WHERE id = ?').get(clientId)) {
      return reply.code(400).send({ error: 'Klienti nuk u gjet' });
    }

    const number = nextInvoiceNumber();
    const info = db
      .prepare(
        `INSERT INTO invoices
           (invoice_number, client_id, items, subtotal, discount, tax_rate,
            tax_amount, total, payment_method, amount_paid, change_due,
            status, notes, created_by, paid_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        number,
        clientId,
        JSON.stringify(t.items),
        t.subtotal,
        t.discount,
        t.taxRate,
        t.taxAmount,
        t.total,
        method,
        amountPaid,
        status === 'paid' ? 0 : changeDue,
        status,
        String(b.notes || '').slice(0, 1000),
        req.user.username,
        status === 'paid' ? new Date().toISOString() : null
      );

    if (status === 'paid') deductStock(t.items);

    const row = db.prepare(`${SELECT} WHERE i.id = ?`).get(info.lastInsertRowid);
    app.log.info(`Faturë e re ${number} (${status}) nga "${req.user.username}"`);
    return reply.code(201).send({ invoice: publicInvoice(row) });
  });

  // Ndrysho (vetëm draft/issued) + kalim statusi (issued → paid zbrit stok)
  app.patch('/api/invoices/:id', async (req, reply) => {
    const id = Number(req.params.id);
    const row = db.prepare('SELECT * FROM invoices WHERE id = ?').get(id);
    if (!row) return reply.code(404).send({ error: 'Fatura nuk u gjet' });
    if (row.status === 'paid') {
      return reply.code(400).send({ error: 'Fatura e paguar nuk ndryshohet' });
    }

    const b = req.body || {};
    const sets = [];
    const args = [];

    // Përditësim përmbajtjeje (vetëm nëse dërgohen artikujt)
    let t = null;
    if (b.items !== undefined) {
      try {
        t = computeTotals(b.items, b.discount ?? row.discount, b.taxRate ?? row.tax_rate);
      } catch (e) {
        return reply.code(400).send({ error: e.message });
      }
      sets.push('items = ?', 'subtotal = ?', 'discount = ?', 'tax_rate = ?', 'tax_amount = ?', 'total = ?');
      args.push(
        JSON.stringify(t.items), t.subtotal, t.discount, t.taxRate, t.taxAmount, t.total
      );
    }
    if (b.clientId !== undefined) {
      const clientId = b.clientId ? Number(b.clientId) : null;
      if (clientId && !db.prepare('SELECT 1 FROM clients WHERE id = ?').get(clientId)) {
        return reply.code(400).send({ error: 'Klienti nuk u gjet' });
      }
      sets.push('client_id = ?');
      args.push(clientId);
    }
    if (b.notes !== undefined) {
      sets.push('notes = ?');
      args.push(String(b.notes || '').slice(0, 1000));
    }
    if (b.payment_method !== undefined || b.paymentMethod !== undefined) {
      const m = b.payment_method || b.paymentMethod;
      if (!PAY_METHODS.includes(m)) {
        return reply.code(400).send({ error: 'Mënyrë pagese e palejuar' });
      }
      sets.push('payment_method = ?');
      args.push(m);
    }

    const total = t ? t.total : row.total;

    // Kalimi në "paid"
    const wantPaid = b.status === 'paid';
    const wantDraft = b.status === 'draft';

    let amountPaid = b.amount_paid ?? b.amountPaid;
    amountPaid =
      amountPaid !== undefined
        ? Math.max(Number(amountPaid) || 0, 0)
        : wantPaid
        ? total // "Shlyej" pa shumë të dërguar → paguhet totali
        : row.amount_paid;
    if (b.status !== undefined && !STATUSES.includes(b.status)) {
      return reply.code(400).send({ error: 'Status i palejuar' });
    }
    if (wantPaid) {
      if (amountPaid < total) {
        return reply.code(400).send({
          error: `Pagesë e pamjaftueshme: duhet të paktën ${total.toFixed(2)}`,
        });
      }
      amountPaid = total;
      sets.push('status = ?', 'amount_paid = ?', 'change_due = ?', 'paid_at = ?');
      args.push('paid', amountPaid, 0, new Date().toISOString());
    } else if (wantDraft) {
      if (row.status === 'paid') {
        return reply.code(400).send({ error: 'Fatura e paguar nuk kthehet në draft' });
      }
      sets.push('status = ?');
      args.push('draft');
    } else if (b.status === 'issued') {
      sets.push('status = ?', 'amount_paid = ?', 'change_due = ?');
      args.push('issued', amountPaid, Math.max(amountPaid - total, 0));
    } else if (amountPaid !== row.amount_paid) {
      sets.push('amount_paid = ?', 'change_due = ?');
      args.push(amountPaid, Math.max(amountPaid - total, 0));
    }

    if (sets.length === 0) {
      return reply.code(400).send({ error: 'Asnjë ndryshim i dërguar' });
    }
    args.push(id);
    db.prepare(`UPDATE invoices SET ${sets.join(', ')} WHERE id = ?`).run(...args);

    if (wantPaid) {
      const fresh = db.prepare('SELECT items FROM invoices WHERE id = ?').get(id);
      let items = [];
      try { items = JSON.parse(fresh.items); } catch { items = []; }
      deductStock(items);
      app.log.info(`Fatura ${row.invoice_number} u shlye nga "${req.user.username}"`);
    }

    const updated = db.prepare(`${SELECT} WHERE i.id = ?`).get(id);
    return { invoice: publicInvoice(updated) };
  });

  // Fshij (vetëm draft)
  app.delete('/api/invoices/:id', async (req, reply) => {
    const id = Number(req.params.id);
    const row = db.prepare('SELECT * FROM invoices WHERE id = ?').get(id);
    if (!row) return reply.code(404).send({ error: 'Fatura nuk u gjet' });
    if (row.status !== 'draft') {
      return reply.code(400).send({ error: 'Fshihen vetëm draftet (jo të paguarat)' });
    }
    db.prepare('DELETE FROM invoices WHERE id = ?').run(id);
    return { ok: true };
  });

  /* ---------- QR i faturës (portali publik) ---------- */
  app.post('/api/invoices/:id/qr-token', async (req, reply) => {
    const id = Number(req.params.id);
    const row = db.prepare('SELECT * FROM invoices WHERE id = ?').get(id);
    if (!row) return reply.code(404).send({ error: 'Fatura nuk u gjet' });
    let token = row.qr_token;
    if (!token) {
      token = crypto.randomBytes(24).toString('hex');
      db.prepare('UPDATE invoices SET qr_token = ? WHERE id = ?').run(token, id);
    }
    return { token };
  });

  /* ---------- Kredinota (kthim fature) ---------- */
  // Kthen artikujt e zgjedhur në stok dhe krijon një faturë "kind=credit"
  // me totalet negative të paraqitura si rikthim (vlera pozitive, shenjë −).
  app.post('/api/invoices/:id/credit', async (req, reply) => {
    const id = Number(req.params.id);
    const row = db.prepare('SELECT * FROM invoices WHERE id = ?').get(id);
    if (!row) return reply.code(404).send({ error: 'Fatura nuk u gjet' });
    if (row.kind !== 'invoice' || row.status !== 'paid') {
      return reply.code(400).send({ error: 'Kredinota bëhet vetëm mbi fatura të paguara' });
    }
    if (
      db.prepare('SELECT 1 FROM invoices WHERE parent_id = ?').get(id)
    ) {
      return reply.code(400).send({ error: 'Kjo faturë tashmë ka kthim' });
    }

    let original = [];
    try {
      original = JSON.parse(row.items || '[]');
    } catch {
      original = [];
    }
    const wanted = Array.isArray(req.body?.items) ? req.body.items : null;
    // Zgjidhja: [{index, qty}] ose e tëra nëse s'ka specifikim
    const lines = (
      wanted ||
      original.map((it, i) => ({ index: i, qty: it.qty }))
    )
      .map((w) => {
        const src = original[Number(w.index)];
        if (!src) return null;
        const qty = Math.min(Math.max(Number(w.qty) || 0, 1), src.qty);
        return { product_id: src.product_id, name: src.name, price: src.price, qty, cost: src.cost ?? 0 };
      })
      .filter(Boolean);
    if (lines.length === 0) {
      return reply.code(400).send({ error: 'Zgjidh artikujt për kthim' });
    }

    const total = lines.reduce((s, it) => s + it.price * it.qty, 0);
    const number = nextInvoiceNumber();
    const info = db
      .prepare(
        `INSERT INTO invoices
           (invoice_number, client_id, items, subtotal, discount, tax_rate,
            tax_amount, total, payment_method, amount_paid, change_due,
            status, notes, created_by, paid_at, kind, parent_id)
         VALUES (?, ?, ?, ?, 0, ?, ?, ?, 'cash', ?, 0, 'paid', ?, ?, ?, 'credit', ?)`
      )
      .run(
        number,
        row.client_id,
        JSON.stringify(lines),
        total,
        row.tax_rate,
        0, // kredinota = vlera e rikthyer pa TVSH shtesë
        total,
        total,
        `Kthim nga fatura ${row.invoice_number}`,
        req.user.username,
        new Date().toISOString(),
        id
      );

    // Rikthim stoki
    const stmt = db.prepare(
      `UPDATE products SET stock_quantity = stock_quantity + ?,
         updated_at = datetime('now') WHERE id = ?`
    );
    const tx = db.transaction((list) => {
      for (const it of list) {
        if (it.product_id) stmt.run(it.qty, it.product_id);
      }
    });
    tx(lines);

    const fresh = db.prepare(`${SELECT} WHERE i.id = ?`).get(info.lastInsertRowid);
    app.log.info(`Kredinota ${number} për faturën ${row.invoice_number}`);
    return reply.code(201).send({ invoice: publicInvoice(fresh) });
  });
}
