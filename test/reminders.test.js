// Necesita DATABASE_URL apuntando a una base de prueba (crea y borra la tienda 998).
const test = require('node:test');
const assert = require('node:assert');
if (!process.env.DATABASE_URL) { test('recordatorios', { skip: 'falta DATABASE_URL' }, () => {}); return; }
process.env.WA_TOKEN = 'x'; process.env.WA_PHONE_NUMBER_ID = '1';
process.env.BOT_LOG_URL = 'http://bot.test/ext/log-outbound'; process.env.NUBEBOOST_LOG_KEY = 'k';
for (const k of ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS']) delete process.env[k];

const { pool, query, migrate } = require('../src/db');
const tn = require('../src/tiendanube');
const jobs = require('../src/jobs');
const MIN = 60000, H = 60 * MIN, PHONE = '3515550101';
const iso = (ms) => new Date(ms).toISOString();
let orders, carts, sent, signals, botDown, tnDown;

tn.get = async (store, path) => {
  if (tnDown) throw new Error('Tiendanube caída');
  const u = new URL('http://x' + path), q = u.searchParams;
  if (u.pathname === '/checkouts') return q.get('page') === '1' ? carts : [];
  const one = u.pathname.match(/^\/orders\/(\d+)$/);
  if (one) return orders.find((o) => String(o.id) === one[1]) || null;
  if (Number(q.get('page') || 1) > 1) return [];
  return orders.filter((o) => o.created_at >= q.get('created_at_min') && (!q.get('payment_status') || o.payment_status === q.get('payment_status')) && (!q.get('status') || o.status === q.get('status')) && (!q.get('q') || o.contact_email === q.get('q')));
};
global.fetch = async (url, opt) => {
  const u = String(url), body = JSON.parse(opt.body);
  if (u.includes('graph.facebook.com')) { sent.push(body.template.name); return new Response('{}'); }
  if (u.endsWith('/ext/payment-signals')) {
    if (botDown) return new Response('no', { status: 502 });
    const ok = (t) => (t && t >= Date.parse(body.since) ? iso(t) : null);
    return new Response(JSON.stringify({ receipt_at: ok(signals.receipt), file_at: ok(signals.file) }));
  }
  return new Response('{}');
};
const store = { id: 998, name: 'Prueba', domain: 'tienda.test', access_token: 't' };
const cfg = (x) => ({ abandoned: { enabled: true, enabledAt: iso(Date.now() - 90 * H), delayMinutes: 60, email: false, sendFrom: 0, sendTo: 24, pendingPay: { enabled: true, enabledAt: iso(Date.now() - 90 * H), delayHours: 3 }, ...x } });
const order = (id, ago, x) => ({ id, number: id, token: 'tk', total: '43559.30', payment_status: 'pending', status: 'open', contact_email: 'rosa@x.com', contact_phone: '+54' + PHONE, contact_name: 'Rosa', products: [], created_at: iso(Date.now() - ago), ...x });
const cart = (ago, x) => ({ id: 1, contact_email: 'rosa@x.com', contact_phone: '+549' + PHONE, contact_name: 'Rosa', total: '50000', products: [], abandoned_checkout_url: 'https://tienda.test/c', created_at: iso(Date.now() - ago), ...x });
const why = async (t) => (await query(`SELECT id, status, error FROM ${t} WHERE store_id=998 ORDER BY id`)).rows;

test.before(migrate);
test.beforeEach(async () => {
  orders = []; carts = []; sent = []; signals = {}; botDown = tnDown = false; store.config = cfg();
  await query('DELETE FROM stores WHERE id=998');
  await query("INSERT INTO stores (id, name, access_token) VALUES (998,'Prueba','t')");
});
test.after(async () => { await query('DELETE FROM stores WHERE id=998'); await pool.end(); });

test('caso real: dos pedidos, comprobante del segundo y un carrito: no se manda nada', async () => {
  orders = [order(2850, 3.6 * H, { total: '53850.85' }), order(2851, 3.1 * H)];
  carts = [cart(3.3 * H, { contact_email: 'otro@x.com' })];
  signals = { receipt: Date.now() - 3.05 * H, file: Date.now() - 3.05 * H };
  await jobs.syncAbandoned(store); await jobs.syncPendingOrders(store);
  assert.deepEqual(sent, []);
  const p = await why('pending_orders');
  assert.match(p[0].error, /otro pedido después \(#2851\)/); assert.match(p[1].error, /comprobante/);
  assert.match((await why('abandoned_carts'))[0].error, /pendiente de pago/);
});
test('sin comprobante: el recordatorio de pago sale una sola vez', async () => {
  orders = [order(1, 4 * H)];
  await jobs.syncPendingOrders(store); await jobs.syncPendingOrders(store);
  assert.deepEqual(sent, ['pago_pendiente']);
});
test('sin comprobante ni pedido: el recordatorio de carrito sale', async () => {
  carts = [cart(2 * H)]; await jobs.syncAbandoned(store);
  assert.deepEqual(sent, ['carrito_abandonado']);
});
test('una foto anterior al pedido no frena el recordatorio; una posterior sí', async () => {
  orders = [order(1, 4 * H)]; signals = { file: Date.now() - 4.5 * H };
  await jobs.syncPendingOrders(store); assert.deepEqual(sent, ['pago_pendiente']);
  await query('DELETE FROM pending_orders WHERE store_id=998'); sent = []; signals = { file: Date.now() - 3 * H };
  await jobs.syncPendingOrders(store); assert.deepEqual(sent, []);
});
test('un comprobante de una compra vieja no frena un pedido nuevo', async () => {
  orders = [order(1, 4 * H)]; signals = { receipt: Date.now() - 48 * H };
  await jobs.syncPendingOrders(store); assert.deepEqual(sent, ['pago_pendiente']);
});
test('carrito: no se manda si mandó comprobante o si compró poco antes con otro email', async () => {
  carts = [cart(2 * H)]; signals = { receipt: Date.now() - 2.2 * H };
  await jobs.syncAbandoned(store); assert.deepEqual(sent, []);
  await query('DELETE FROM abandoned_carts WHERE store_id=998'); signals = {};
  orders = [order(5, 3 * H, { payment_status: 'paid', contact_email: 'otro@x.com' })];
  await jobs.syncAbandoned(store); assert.deepEqual(sent, []);
  assert.equal((await why('abandoned_carts'))[0].error, 'ya compró');
});
test('otro cliente o un pedido cancelado no frenan el recordatorio', async () => {
  orders = [order(1, 4 * H), order(2, 1 * H, { status: 'cancelled' }), order(3, 1 * H, { contact_email: 'b@x.com', contact_phone: '1155550000' })];
  await jobs.syncPendingOrders(store); assert.deepEqual(sent, ['pago_pendiente']);
});
test('si el bot o Tiendanube no contestan se espera y se manda en la próxima revisión', async () => {
  orders = [order(1, 4 * H)]; carts = [cart(2 * H, { contact_email: 'c@x.com', contact_phone: '1155550000' })]; botDown = true;
  await jobs.syncPendingOrders(store); await jobs.syncAbandoned(store); assert.deepEqual(sent, []);
  botDown = false; tnDown = true;
  await assert.rejects(jobs.syncPendingOrders(store)); assert.deepEqual(sent, []);
  tnDown = false;
  await jobs.syncPendingOrders(store); await jobs.syncAbandoned(store);
  assert.deepEqual(sent.sort(), ['carrito_abandonado', 'pago_pendiente']);
});
test('horario: de 9 a 21 de Argentina si no se cambia, y se puede apagar', () => {
  const at = (h) => Date.parse(`2026-12-22T${h}:00-03:00`);
  assert.deepEqual(['01:37', '08:59', '09:00', '20:59', '21:00'].map((h) => jobs.inSendWindow({}, at(h))), [false, false, true, true, false]);
  assert.equal(jobs.inSendWindow({ quietHours: false }, at('03:17')), true);
  assert.equal(jobs.inSendWindow({ sendFrom: 0, sendTo: 24 }, at('00:10')), true);
});
test('fuera de horario queda pendiente, no se pierde', async () => {
  const h = new Date(Date.now() - 3 * H).getUTCHours();
  orders = [order(1, 4 * H)]; carts = [cart(2 * H, { contact_email: 'c@x.com', contact_phone: '1155550000' })];
  store.config = cfg({ sendFrom: (h + 2) % 24, sendTo: (h + 3) % 24 });
  await jobs.syncPendingOrders(store); await jobs.syncAbandoned(store); assert.deepEqual(sent, []);
  store.config = cfg();
  await jobs.syncPendingOrders(store); await jobs.syncAbandoned(store); assert.equal(sent.length, 2);
});

test('carrito descartado: no se le manda nada, ni solo ni a mano, y Tiendanube no lo reactiva', async () => {
  carts = [cart(2 * H)];
  store.config = cfg({ enabled: false }); await jobs.syncAbandoned(store);
  assert.equal(await jobs.discardCarts(store, ['1']), 1);
  store.config = cfg(); await jobs.syncAbandoned(store);
  await assert.rejects(jobs.remindNow(store, '1', 'whatsapp'), /descartado/);
  assert.deepEqual(sent, []); assert.equal((await why('abandoned_carts'))[0].status, 'discarded');
});
test('restaurar un carrito le devuelve el estado que tenía; uno recuperado no se descarta', async () => {
  carts = [cart(2 * H), cart(3 * H, { id: 2, contact_email: 'ana@x.com', contact_phone: null })];
  store.config = cfg({ enabled: false }); await jobs.syncAbandoned(store);
  await query("UPDATE abandoned_carts SET status='recovered' WHERE store_id=998 AND id=2");
  assert.equal(await jobs.discardCarts(store, ['1', '2']), 1);
  assert.equal(await jobs.discardCarts(store, ['1', '2'], true), 1);
  assert.deepEqual((await why('abandoned_carts')).map((c) => c.status), ['pending', 'recovered']);
});
test('el cupón del carrito se suma a otras promos, salvo que lo apaguen', async () => {
  const post = tn.post, made = [];
  tn.post = async (s, path, body) => { if (path === '/coupons') made.push(body.combines_with_other_discounts); return { id: made.length }; };
  try {
    for (const couponCombine of [undefined, false]) {
      await query('DELETE FROM abandoned_carts WHERE store_id=998');
      store.config = cfg({ autoCoupon: true, discountTiers: [{ min: 0, pct: 10 }], couponCombine });
      carts = [cart(2 * H)]; await jobs.syncAbandoned(store);
    }
  } finally { tn.post = post; }
  assert.deepEqual(made, [true, false]);
});
