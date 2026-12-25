/**
 * Testet e serverit LIKAsys (M03) — pa varësi nga rrjeti ose shërbime të jashtme.
 * Ekzekuto: node server/tests/run-tests.mjs  (dihet edhe nga CI-ja)
 *
 * Përdor app.inject() të Fastify: nuk dëgjon port, nuk hap procese.
 * Të dhënat: një data-dir e përkohshme e pastër për çdo ekzekutim.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// ENV PARA SE E IMPORTOJ app.js (ESM-i i importeve është "hoisted"):
// pa këtë, config.js do të lexonte data-dir e parazgjedhur me përdorues ekzistues.
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'likasys-tests-'));
process.env.LIKASYS_DATA_DIR = dataDir;
process.env.LIKASYS_JWT_SECRET = 'test-secret-not-production';

const { buildApp } = await import('../src/app.js');

let passed = 0;
let failed = 0;
const failures = [];

function ok(cond, label) {
  if (cond) {
    passed++;
    console.log(`  ✓ ${label}`);
  } else {
    failed++;
    failures.push(label);
    console.log(`  ✗ ${label}`);
  }
}

function section(name) {
  console.log(`\n${name}`);
}

const app = await buildApp({ logger: false });
const H = (token) => ({ authorization: `Bearer ${token}` });
const JSONH = (token) => ({
  'content-type': 'application/json',
  ...(token ? H(token) : {}),
});

let token = '';
let adminId = 0;

/* ----------1. Thelbësore: health + setup + hyrje ---------- */
section('1. Thelbësore');
{
  const res = await app.inject({ method: 'GET', url: '/api/system/health' });
  ok(res.statusCode === 200, 'health200');
  ok(res.json().ok === true, 'health ok=true');

  const noAuth = await app.inject({ method: 'GET', url: '/api/clients' });
  ok(noAuth.statusCode === 401, 'pa token →401');

  const setup = await app.inject({
    method: 'POST',
    url: '/api/auth/setup',
    payload: { username: 'admin', password: 'admin123', fullName: 'Administrator', businessName: 'Test SH.P.K.' },
  });
  ok(setup.statusCode === 201 || setup.statusCode === 200, 'setup krijon admin');

  const bad = await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { username: 'admin', password: 'gabim' },
  });
  ok(bad.statusCode === 401, 'fjalëkalim i gabuar →401');

  const login = await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { username: 'admin', password: 'admin123' },
  });
  ok(login.statusCode === 200 && login.json().token, 'login me sukses → token');
  token = login.json().token;
  adminId = login.json().user.id;
}

/* ----------2. Klientët + importi ---------- */
section('2. Klientët');
let clientId = 0;
{
  const create = await app.inject({
    method: 'POST',
    url: '/api/clients',
    headers: JSONH(token),
    payload: { name: 'Test Klienti', phones: ['044123456'], clientType: 'Individual' },
  });
  ok(create.statusCode === 201, 'krijo klientin');
  clientId = create.json().client?.id;

  const list = await app.inject({ method: 'GET', url: '/api/clients', headers: H(token) });
  ok(list.statusCode === 200 && list.json().total >= 1, 'lista e klientëve');

  const imp = await app.inject({
    method: 'POST',
    url: '/api/clients/import',
    headers: JSONH(token),
    payload: {
      rows: [
        { name: 'Import A', phone: '044000001' },
        { name: 'Import B', phone: '044000002', type: 'Business' },
        { name: 'Import A', phone: '044000001' }, // duplikat → anashkalohet
        { name: 'x' }, // i pavlefshëm → gabim
      ],
    },
  });
  ok(imp.statusCode === 200, 'import klientësh200');
  ok(imp.json().imported === 2 && imp.json().skipped === 1, 'import:2 të importuar,1 duplikat');
  ok(imp.json().errors.length === 1, 'import:1 gabim validimi');
}

/* ----------3. Produktet + stocktake + importi ---------- */
section('3. Produktet');
let productId = 0;
{
  const cat = await app.inject({
    method: 'POST',
    url: '/api/categories',
    headers: JSONH(token),
    payload: { name: 'Telefona' },
  });
  ok(cat.statusCode === 201, 'krijo kategorinë');
  const catId = cat.json().category?.id ?? cat.json().id;

  const create = await app.inject({
    method: 'POST',
    url: '/api/products',
    headers: JSONH(token),
    payload: {
      name: 'Telefon Testi',
      categoryId: catId,
      stockQuantity: 10,
      purchasePrice: 100,
      sellingPrice: 150,
    },
  });
  ok(create.statusCode === 201, 'krijo produktin');
  productId = create.json().product?.id;

  const st = await app.inject({
    method: 'POST',
    url: '/api/products/stocktake',
    headers: JSONH(token),
    payload: { counts: [{ productId, counted: 7 }, { productId: 999999, counted: 5 }] },
  });
  ok(st.statusCode === 200 && st.json().updated === 1, 'stocktake:1 i vlefshëm,1 i panjohur');
  const after = await app.inject({ method: 'GET', url: `/api/products/${productId}`, headers: H(token) });
  ok(after.json().product?.stockQuantity === 7, 'stoku u vendos në7');

  const imp = await app.inject({
    method: 'POST',
    url: '/api/products/import',
    headers: JSONH(token),
    payload: {
      rows: [
        { name: 'Import P1', category: 'Telefona', stockQuantity: 3, purchasePrice: 50, sellingPrice: 80 },
        { name: 'Import P2', category: 'Tv', stockQuantity: 2, purchasePrice: 200, sellingPrice: 300 },
        { name: '', stockQuantity: 1, purchasePrice: 1, sellingPrice: 2 }, // emër bosh
      ],
    },
  });
  ok(imp.statusCode === 200 && imp.json().imported === 2, 'import produktesh:2 të vlefshme');
  ok(imp.json().errors.length === 1, 'import produktesh:1 gabim');
}

/* ----------4. Oferta → Faturë ---------- */
section('4. Oferta → Faturë');
let offerId = 0;
let invoiceId = 0;
{
  const offer = await app.inject({
    method: 'POST',
    url: '/api/offers',
    headers: JSONH(token),
    payload: {
      clientId,
      offerDate: '2026-01-15',
      validUntil: '2026-02-15',
      status: 'Draft',
      items: [{ productId, quantity: 2, unitPrice: 150 }],
    },
  });
  ok(offer.statusCode === 201, 'krijo ofertën');
  offerId = offer.json().offer?.id;

  const conv = await app.inject({
    method: 'POST',
    url: `/api/offers/${offerId}/to-invoice`,
    headers: JSONH(token),
  });
  ok(conv.statusCode === 201, 'oferta → faturë201');
  ok(conv.json().invoice?.number?.startsWith('INV-'), 'numri i faturës INV-');
  invoiceId = conv.json().invoice?.id;
  ok(!!invoiceId, 'fatura u krijua');

  const again = await app.inject({
    method: 'POST',
    url: `/api/offers/${offerId}/to-invoice`,
    headers: JSONH(token),
  });
  ok(again.statusCode === 400, 'konvertim i dytë →400');
}

/* ----------5. Fatura: pagim + stok + kredinotë + QR ---------- */
section('5. Fatura + Kredinotë + QR');
{
  // Faturë e re e paguar → stok mbetet i paprekur deri te pagimi (ky rast: pagim menjëherë)
  const before = await app.inject({ method: 'GET', url: `/api/products/${productId}`, headers: H(token) });
  const stockBefore = before.json().product.stockQuantity;

  const inv = await app.inject({
    method: 'POST',
    url: '/api/invoices',
    headers: JSONH(token),
    payload: {
      clientId,
      status: 'paid',
      paymentMethod: 'cash',
      items: [{ product_id: productId, name: 'Telefon Testi', price: 150, qty: 2 }],
    },
  });
  ok(inv.statusCode === 201, 'krijo faturë të paguar');
  const paidId = inv.json().invoice.id;
  ok(inv.json().invoice.status === 'paid', 'statusi paid');

  const afterPay = await app.inject({ method: 'GET', url: `/api/products/${productId}`, headers: H(token) });
  ok(
    afterPay.json().product.stockQuantity === stockBefore - 2,
    'pagimi zbriti2 nga stoku'
  );

  // Kredinota mbi faturën e paguar
  const credit = await app.inject({
    method: 'POST',
    url: `/api/invoices/${paidId}/credit`,
    headers: JSONH(token),
    payload: { items: [{ index: 0, qty: 1 }] },
  });
  ok(credit.statusCode === 201, 'kredinota201');
  ok(credit.json().invoice.kind === 'credit', 'kind=credit');
  ok(credit.json().invoice.parentId === paidId, 'lidhur me faturën amë');

  const afterCredit = await app.inject({ method: 'GET', url: `/api/products/${productId}`, headers: H(token) });
  ok(
    afterCredit.json().product.stockQuantity === stockBefore - 1,
    'kthimi riktheu1 në stok'
  );

  const twice = await app.inject({
    method: 'POST',
    url: `/api/invoices/${paidId}/credit`,
    headers: JSONH(token),
  });
  ok(twice.statusCode === 400, 'kredinotë e dytë →400');

  // QR + portali publik
  const qr = await app.inject({
    method: 'POST',
    url: `/api/invoices/${paidId}/qr-token`,
    headers: JSONH(token),
  });
  ok(qr.statusCode === 200 && /^[a-f0-9]{48}$/.test(qr.json().token), 'qr-token gjenerohet');

  const pub = await app.inject({ method: 'GET', url: `/api/public/invoice/${qr.json().token}` });
  ok(pub.statusCode === 200, 'portali publik pa hyrje200');
  ok(pub.json().invoice?.number?.startsWith('INV-'), 'portali kthehet numrin');
  ok(!JSON.stringify(pub.json()).includes('password'), 'pa të dhëna sekrete');

  const nope = await app.inject({ method: 'GET', url: '/api/public/invoice/deadbeef' });
  ok(nope.statusCode === 400 || nope.statusCode === 404, 'token i gabuar →4xx');
}

/* ----------6. Shpenzimet (grafiku6 muaj) ---------- */
section('6. Shpenzimet');
{
  const e1 = await app.inject({
    method: 'POST',
    url: '/api/expenses',
    headers: JSONH(token),
    payload: { type: 'rent', amount: 300, paidBy: 'company', paymentMethod: 'cash' },
  });
  ok(e1.statusCode === 201, 'shpenzim manual201');

  const sum = await app.inject({ method: 'GET', url: '/api/expenses/summary', headers: H(token) });
  ok(sum.statusCode === 200, 'summary200');
  ok(Array.isArray(sum.json().last6Months) && sum.json().last6Months.length === 6, 'last6Months:6 rreshta');
}

/* ----------7. Backup + audit + dataVersion ---------- */
section('7. Backup + Audit');
{
  const bk = await app.inject({ method: 'GET', url: '/api/system/backup', headers: H(token) });
  ok(bk.statusCode === 200, 'backup200');
  ok(
    bk.rawPayload.slice(0, 15).toString() === 'SQLite format 3',
    'backup = SQLite i vlefshëm'
  );

  const audit = await app.inject({ method: 'GET', url: '/api/audit?limit=20', headers: H(token) });
  ok(audit.statusCode === 200, 'audit200');
  ok(audit.json().entries.length > 0, 'audit ka rreshta (regjistrime mutacionesh)');

  const health = await app.inject({ method: 'GET', url: '/api/system/health' });
  ok(Number(health.json().dataVersion) >= 1, 'health me dataVersion');
}

/* ----------8. Cilësimet + numërimi i faturave ---------- */
section('8. Cilësimet + Numërimi');
{
  const set = await app.inject({
    method: 'PUT',
    url: '/api/settings',
    headers: JSONH(token),
    payload: { settings: { 'defaults.invoiceFormat': 'FAT-mm-yy-####' } },
  });
  ok(set.statusCode === 200, 'ruaj formatin e numërimit');

  const inv = await app.inject({
    method: 'POST',
    url: '/api/invoices',
    headers: JSONH(token),
    payload: {
      clientId,
      status: 'issued',
      items: [{ product_id: null, name: 'Sherbim', price: 50, qty: 1 }],
    },
  });
  ok(inv.statusCode === 201, 'faturë e re');
  const num = inv.json().invoice.number;
  const yy = String(new Date().getFullYear()).slice(-2);
  const mm = String(new Date().getMonth() + 1).padStart(2, '0');
  ok(
    num.startsWith('FAT-') && num.includes(`-${mm}-${yy}-`) && /-\d{4}$/.test(num),
    `numri sipas formës FAT-mm-yy-####: ${num}`
  );
}

/* ----------9. Mbrojtja nga provimet e hyrjes (rate-limit) ---------- */
section('9. Rate-limit i hyrjes');
{
  // Përdorues që NUK ekziston: çelësi është (IP + përdorues) → nuk bllokon admin-in.
  let last = 0;
  for (let i = 0; i < 5; i++) {
    const r = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { username: 'ghost', password: 'gabim' },
    });
    last = r.statusCode;
  }
  ok(last === 401, '5 dështime → ende401');

  const locked = await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { username: 'ghost', password: 'gabim' },
  });
  ok(locked.statusCode === 429, '6-ta provim →429');

  const adminStill = await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { username: 'admin', password: 'admin123' },
  });
  ok(adminStill.statusCode === 200, 'admin-i nuk u bllokua nga provimet e ghost-it');
}

/* ----------9. Ofertat me punë (montim) + modelet ---------- */
section('9. Ofertat me punë (montim)');
{
  // Ofertë mikse: produkt + montim pa produkt (rasti real: kamera + montim për copë)
  const mixed = await app.inject({
    method: 'POST',
    url: '/api/offers',
    headers: JSONH(token),
    payload: {
      clientId,
      items: [
        { kind: 'product', productId, quantity: 2, unitPrice: 100 },
        { kind: 'labor', name: 'Montim kamere', quantity: 2, unitPrice: 25 },
      ],
    },
  });
  ok(mixed.statusCode === 201, 'ofertë me produkt + montim 201');
  const mo = mixed.json().offer;
  ok(mo.items.length === 2, '2 artikuj (produkt + punë)');
  ok(mo.items[1].kind === 'labor' && mo.items[1].productId === null, 'puna ruhet pa produkt');
  ok(mo.total === 250, 'totali 2×100 + 2×25 = 250');
  ok(typeof mo.items[0].purchasePrice === 'number', 'produkti ruan çmimin e blerjes (për fitimin)');

  // Punë pa emër → 400
  const noName = await app.inject({
    method: 'POST',
    url: '/api/offers',
    headers: JSONH(token),
    payload: { clientId, items: [{ kind: 'labor', name: '  ', quantity: 1, unitPrice: 50 }] },
  });
  ok(noName.statusCode === 400, 'punë pa emër →400');

  // Ofertë VETËM me punë (montim) → lejohet
  const laborOnly = await app.inject({
    method: 'POST',
    url: '/api/offers',
    headers: JSONH(token),
    payload: {
      clientId,
      items: [{ kind: 'labor', name: 'Montim kamere', quantity: 4, unitPrice: 80 }],
    },
  });
  ok(laborOnly.statusCode === 201 && laborOnly.json().offer.total === 320, 'ofertë vetëm me punë (4×80=320)');

  // Montimi kthehet në faturë me emrin dhe sasinë e vet
  const liId = laborOnly.json().offer.id;
  const convLabor = await app.inject({
    method: 'POST',
    url: `/api/offers/${liId}/to-invoice`,
    headers: JSONH(token),
  });
  ok(convLabor.statusCode === 201, 'oferta me punë → faturë201');
  const liItems = convLabor.json().invoice.items;
  ok(
    liItems.length === 1 && liItems[0].name === 'Montim kamere' && liItems[0].qty === 4,
    'puna kalon te fatura (emër + sasi)'
  );

  // Modeli (paketa) ruan edhe punën
  const tpl = await app.inject({
    method: 'POST',
    url: '/api/offer-templates',
    headers: JSONH(token),
    payload: {
      name: 'Paketë 4 kamera',
      payload: {
        items: [
          { kind: 'product', productId, quantity: 4, unitPrice: 100 },
          { kind: 'labor', name: 'Montim kamere', quantity: 4, unitPrice: 25 },
        ],
      },
    },
  });
  ok(tpl.statusCode === 201, 'model me punë201');
  const tid = tpl.json().template.id;
  const tplGet = await app.inject({
    method: 'GET',
    url: `/api/offer-templates/${tid}`,
    headers: H(token),
  });
  ok(tplGet.json().template.payload.items[1].kind === 'labor', 'modeli ruan llojin e punës');
  const tplDel = await app.inject({
    method: 'DELETE',
    url: `/api/offer-templates/${tid}`,
    headers: H(token),
  });
  ok(tplDel.statusCode === 200, 'modeli fshihet');
}

/* ---------- 10. Furnitorët + blerjet ---------- */
section('10. Furnitorët + blerjet');
{
  const created = await app.inject({
    method: 'POST', url: '/api/suppliers', headers: JSONH(token),
    payload: { name: 'X Biznesi', phone: '044111222', email: 'x@biz.test' },
  });
  ok(created.statusCode === 201, 'furnitor i ri 201');
  const supplierId = created.json().supplier?.id;

  const noName = await app.inject({ method: 'POST', url: '/api/suppliers', headers: JSONH(token), payload: { name: '' } });
  ok(noName.statusCode === 400, 'furnitor pa emër →400');

  const stockBefore = (await app.inject({ method: 'GET', url: `/api/products/${productId}`, headers: H(token) })).json().product.stockQuantity;

  const buy = await app.inject({
    method: 'POST', url: `/api/suppliers/${supplierId}/purchases`, headers: JSONH(token),
    payload: { items: [{ productId, quantity: 10, unitCost: 40 }], note: 'Porosi e parë', purchaseDate: '2026-12-20' },
  });
  ok(buy.statusCode === 201 && buy.json().total === 400, 'blerje 10×40 = 400', String(buy.body).slice(0, 80));

  const prod = (await app.inject({ method: 'GET', url: `/api/products/${productId}`, headers: H(token) })).json().product;
  ok(prod.stockQuantity === stockBefore + 10, 'stoku u rrit me 10');
  ok(prod.purchasePrice === 40, 'çmimi i blerjes u përditësua në 40');

  const sup = (await app.inject({ method: 'GET', url: `/api/suppliers/${supplierId}`, headers: H(token) })).json();
  ok(sup.supplier.purchaseCount === 1 && sup.supplier.totalSpent === 400, 'furnitori: 1 blerje, 400€ total');
  ok(sup.purchases[0]?.productId === productId && sup.purchases[0]?.quantity === 10, 'historia ruan rreshtin');

  const hist = await app.inject({ method: 'GET', url: `/api/suppliers/price-history?productId=${productId}`, headers: H(token) });
  ok(hist.statusCode === 200 && hist.json().items[0]?.supplierName === 'X Biznesi', 'historia e çmimeve sipas furnitorit');

  const badQty = await app.inject({
    method: 'POST', url: `/api/suppliers/${supplierId}/purchases`, headers: JSONH(token),
    payload: { items: [{ productId, quantity: 0, unitCost: 10 }] },
  });
  ok(badQty.statusCode === 400, 'sasi 0 → 400');

  const badProd = await app.inject({
    method: 'POST', url: `/api/suppliers/${supplierId}/purchases`, headers: JSONH(token),
    payload: { items: [{ productId: 999999, quantity: 1, unitCost: 10 }] },
  });
  ok(badProd.statusCode === 400, 'produkt i panjohur → 400');

  const delUsed = await app.inject({ method: 'DELETE', url: `/api/suppliers/${supplierId}`, headers: H(token) });
  ok(delUsed.statusCode === 409, 'furnitor me blerje nuk fshihet (409)');

  const inactive = await app.inject({
    method: 'PUT', url: `/api/suppliers/${supplierId}`, headers: JSONH(token),
    payload: { name: 'X Biznesi', status: 'inactive' },
  });
  ok(inactive.statusCode === 200, 'furnitori u vendos joaktiv');
  const blockedBuy = await app.inject({
    method: 'POST', url: `/api/suppliers/${supplierId}/purchases`, headers: JSONH(token),
    payload: { items: [{ productId, quantity: 1, unitCost: 10 }] },
  });
  ok(blockedBuy.statusCode === 400, 'blerje nga furnitor joaktiv → 400');

  const emptyId = (await app.inject({ method: 'POST', url: '/api/suppliers', headers: JSONH(token), payload: { name: 'Pa blerje' } })).json().supplier.id;
  const delOk = await app.inject({ method: 'DELETE', url: `/api/suppliers/${emptyId}`, headers: H(token) });
  ok(delOk.statusCode === 200, 'furnitor pa blerje fshihet');
}

/* ---------- 11. Servisi: IMEI, garancia, njoftimi ---------- */
section('11. Servisi: IMEI, garancia, njoftimi');
{
  const IMEI = '356938035643809';
  const mk = async (problem) => (await app.inject({
    method: 'POST', url: '/api/service/tickets', headers: JSONH(token),
    payload: { device: 'Telefon', model: 'Samsung A54', serialNumber: IMEI, problem },
  })).json().ticket;
  const t1 = await mk('Ekran i thyer');
  ok(t1 && t1.serialNumber === IMEI, 'riparim me IMEI u krijua');

  const badW = await app.inject({ method: 'PATCH', url: `/api/service/tickets/${t1.id}`, headers: JSONH(token), payload: { warrantyMonths: 99 } });
  ok(badW.statusCode === 400, 'garanci 99 muaj → 400');

  await app.inject({ method: 'PATCH', url: `/api/service/tickets/${t1.id}`, headers: JSONH(token), payload: { status: 'repaired' } });
  const deliv = await app.inject({ method: 'PATCH', url: `/api/service/tickets/${t1.id}`, headers: JSONH(token), payload: { status: 'delivered', warrantyMonths: 12 } });
  const d1 = deliv.json().ticket;
  ok(deliv.statusCode === 200 && d1.warrantyMonths === 12 && /^\d{4}-\d{2}-\d{2}$/.test(d1.warrantyUntil), 'dorëzim me garanci 12 muaj → data llogaritur');

  const t2 = await mk('Bateria');
  const hist = await app.inject({ method: 'GET', url: `/api/service/history?serial=${IMEI.toLowerCase()}`, headers: H(token) });
  ok(hist.statusCode === 200 && hist.json().total === 2, 'historia sipas IMEI (case-insensitive) → 2 riparime');
  const shortQ = await app.inject({ method: 'GET', url: '/api/service/history?serial=12', headers: H(token) });
  ok(shortQ.statusCode === 400, 'IMEI shumë i shkurtër → 400');

  const notif = await app.inject({ method: 'POST', url: `/api/service/tickets/${t2.id}/notified`, headers: H(token) });
  ok(notif.statusCode === 200 && notif.json().ticket.notifiedAt !== '', 'njoftimi u shënua');

  const rem = await app.inject({ method: 'GET', url: '/api/service/warranty-reminders?days=30', headers: H(token) });
  ok(rem.statusCode === 200 && rem.json().total === 0, 'garanci 12 muaj s\'del te kujtesa 30-ditore');
}

/* ---------- 12. Oferta publike (QR) ---------- */
section('12. Oferta publike (QR)');
{
  const mkOffer = async (extra = {}) => (await app.inject({
    method: 'POST', url: '/api/offers', headers: JSONH(token),
    payload: { clientId, items: [{ kind: 'labor', name: 'Montim kamere', quantity: 2, unitPrice: 25 }], ...extra },
  })).json().offer;
  const o1 = await mkOffer();
  const tk = (await app.inject({ method: 'POST', url: `/api/offers/${o1.id}/public-token`, headers: H(token) })).json().token;
  ok(/^[a-f0-9]{48}$/.test(tk), 'token publik u gjenerua');
  const tk2 = (await app.inject({ method: 'POST', url: `/api/offers/${o1.id}/public-token`, headers: H(token) })).json().token;
  ok(tk === tk2, 'token i njëjtë në përsëritje');

  const pub = await app.inject({ method: 'GET', url: `/api/public/offer/${tk}` });
  const po = pub.json();
  ok(pub.statusCode === 200 && po.offer.total === 50, 'oferta publike shfaqet (total 50)');
  ok(!JSON.stringify(po).includes('purchasePrice'), 'çmimi i blerjes NUK del publikisht');
  ok(po.offer.items[0].total === 50 && po.offer.responded === false, 'artikulli + statusi i saktë');

  const noName = await app.inject({ method: 'POST', url: `/api/public/offer/${tk}/respond`, payload: { decision: 'accept', name: '' } });
  ok(noName.statusCode === 400, 'pranim pa emër → 400');
  const bad = await app.inject({ method: 'POST', url: `/api/public/offer/${tk}/respond`, payload: { decision: 'maybe' } });
  ok(bad.statusCode === 400, 'zgjedhje e pavlefshme → 400');

  const acc = await app.inject({ method: 'POST', url: `/api/public/offer/${tk}/respond`, payload: { decision: 'accept', name: 'Arben Krasniqi' } });
  ok(acc.statusCode === 200 && acc.json().status === 'Accepted', 'klienti pranoi ofertën');
  const again = await app.inject({ method: 'POST', url: `/api/public/offer/${tk}/respond`, payload: { decision: 'reject' } });
  ok(again.statusCode === 409, 'përgjigje e dytë → 409 (vetëm një herë)');
  const after = (await app.inject({ method: 'GET', url: `/api/offers/${o1.id}`, headers: H(token) })).json();
  ok((after.offer || after).status === 'Accepted' && ((after.offer || after).respondedName === 'Arben Krasniqi'), 'statusi + emri u ruajtën te oferta');

  const o2 = await mkOffer({ validUntil: '2020-01-01' });
  const tk3 = (await app.inject({ method: 'POST', url: `/api/offers/${o2.id}/public-token`, headers: H(token) })).json().token;
  const exp = await app.inject({ method: 'POST', url: `/api/public/offer/${tk3}/respond`, payload: { decision: 'accept', name: 'Test Klient' } });
  ok(exp.statusCode === 410, 'ofertë e skaduar → 410');

  const fake = await app.inject({ method: 'GET', url: '/api/public/offer/' + 'a'.repeat(48) });
  ok(fake.statusCode === 404, 'token i panjohur → 404');
  const junk = await app.inject({ method: 'GET', url: '/api/public/offer/zz' });
  ok(junk.statusCode === 400, 'token i pavlefshëm → 400');
}

/* ---------- 13. Raporti mujor i fitimit ---------- */
section('13. Raporti mujor i fitimit');
{
  const month = new Date().toISOString().slice(0, 7);
  const getR = async () => (await app.inject({ method: 'GET', url: `/api/reports/monthly?month=${month}`, headers: H(token) })).json();
  const pp = (await app.inject({ method: 'GET', url: `/api/products/${productId}`, headers: H(token) })).json().product.purchasePrice;

  const before = await getR();
  const inv = await app.inject({
    method: 'POST', url: '/api/invoices', headers: JSONH(token),
    payload: { clientId, items: [{ product_id: productId, name: 'Raport-test', price: 100, qty: 2 }], status: 'paid', amountPaid: 200, paymentMethod: 'cash' },
  });
  ok(inv.statusCode === 201, 'faturë për raport u krijua', String(inv.body).slice(0, 80));
  const mid = await getR();
  ok(Math.round((mid.salesNet - before.salesNet) * 100) === 20000, 'shitjet neto +200€');
  ok(Math.round((mid.cogs - before.cogs) * 100) === Math.round(2 * pp * 100), `kostoja e mallit = 2 × çmimi i blerjes (${pp})`);

  const cr = await app.inject({
    method: 'POST', url: `/api/invoices/${inv.json().invoice.id}/credit`, headers: JSONH(token),
    payload: { items: [{ index: 0, qty: 1 }] },
  });
  ok(cr.statusCode === 201, 'kredinotë 1 copë u krijua', String(cr.body).slice(0, 80));
  const after = await getR();
  ok(Math.round((after.returns - before.returns) * 100) === 10000, 'kthimet +100€');
  ok(Math.round((after.cogs - before.cogs) * 100) === Math.round(pp * 100), 'mallit e kthyer kthehen në kosto (−1 copë)');
  ok(after.netProfit === Math.round((after.grossProfit - after.expenses - after.salaries) * 100) / 100, 'fitimi neto = bruto − shpenzime − paga');
  ok(Array.isArray(after.topProducts) && after.topProducts.length > 0, 'top produktet ekzistojnë');

  const badM = await app.inject({ method: 'GET', url: '/api/reports/monthly?month=2026-13', headers: H(token) });
  ok(badM.statusCode === 400, 'muaj i pavlefshëm → 400');
  const noAuth = await app.inject({ method: 'GET', url: '/api/reports/monthly' });
  ok(noAuth.statusCode === 401, 'raporti kërkon hyrje');
}

/* ---------- Përfundim ---------- */
console.log(`\n${'='.repeat(46)}`);
console.log(`Rezultati: ${passed} kaluan, ${failed} dështuan`);
if (failed > 0) {
  console.log('Dështimet:');
  for (const f of failures) console.log(`  - ${f}`);
}
try {
  fs.rmSync(dataDir, { recursive: true, force: true });
} catch {
  /* pastro nëse mundet */
}
await app.close();
process.exit(failed > 0 ? 1 : 0);
