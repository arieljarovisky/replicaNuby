// Necesita DATABASE_URL apuntando a una base de prueba (crea y borra la tienda 999)
const test = require('node:test');
const assert = require('node:assert');
if (!process.env.DATABASE_URL) { test('avisos', { skip: 'falta DATABASE_URL' }, () => {}); return; }

const { pool, query, migrate } = require('../src/db');
const tn = require('../src/tiendanube');
let orders = [], fail = false;
tn.get = async (store, path) => {
  if (fail) throw new Error('Tiendanube caída');
  const q = new URL('http://x' + path).searchParams;
  if (Number(q.get('page') || 1) > 1) return null;
  const email = q.get('q');
  return orders.filter((o) => (!email || o.contact_email === email) && (!q.get('created_at_max') || (o.created_at >= q.get('created_at_min') && o.created_at <= q.get('created_at_max'))));
};
const alerts = require('../src/alerts');
const H = 3600000, NOW = Date.parse('2026-12-21T21:05:00-03:00');
const store = { id: 999, access_token: 't', config: {} };
const iso = (ms) => new Date(ms).toISOString();
const paid = (id, ms, extra) => ({ id, number: id, total: '67163.00', payment_status: 'paid', status: 'open', created_at: iso(ms), paid_at: iso(ms), products: [{ quantity: 2 }], ...extra });
let sent, sendError;
alerts._setSender(async (s, p) => { if (sendError) throw sendError; sent.push({ to: s.endpoint, ...JSON.parse(p) }); });

async function device(name, prefs, since = NOW - 48 * H) {
  const endpoint = 'https://push.test/' + name;
  await alerts.subscribe(store, { endpoint, keys: { p256dh: 'a', auth: 'b' } }, prefs);
  await query('UPDATE push_subscriptions SET since=$2 WHERE endpoint=$1', [endpoint, JSON.stringify({ sales: since, carts: since, daily: since })]);
  return endpoint;
}
const cart = (id, total, ms, email = `c${id}@x.com`, status = 'pending') => query(`INSERT INTO abandoned_carts (id, store_id, email, total, products, tn_created_at, status) VALUES ($1,999,$2,$3,'[{"quantity":1}]',$4,$5)`, [id, email, total, new Date(ms), status]);

test.before(async () => { await migrate(); await alerts.migrate(); });
test.beforeEach(async () => {
  sent = []; sendError = null; fail = false; orders = [];
  await query('DELETE FROM stores WHERE id=999');
  await query("INSERT INTO stores (id, name, access_token) VALUES (999,'Prueba','t')");
});
test.after(async () => { await query('DELETE FROM stores WHERE id=999'); await pool.end(); });

test('venta pagada: avisa una sola vez, aunque se revise en paralelo', async () => {
  await device('a'); orders = [paid(1, NOW - H)];
  await Promise.all([alerts.checkSales(store, NOW), alerts.checkSales(store, NOW)]);
  await alerts.checkSales(store, NOW);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].title, 'Venta pagada: $67.163');
  assert.equal(sent[0].body, 'Pedido #1 · 2 productos');
});
test('no avisa pedidos sin pagar, cancelados, viejos ni anteriores al alta', async () => {
  await device('a', {}, NOW - 2 * H);
  orders = [paid(1, NOW - H, { payment_status: 'pending' }), paid(2, NOW - H, { status: 'cancelled' }), paid(3, NOW - 72 * H), paid(4, NOW - 3 * H)];
  assert.equal(await alerts.checkSales(store, NOW), 0);
});
test('pedido viejo que se paga hoy sí avisa', async () => {
  await device('a'); orders = [paid(1, NOW - H, { created_at: iso(NOW - 90 * H) })];
  assert.equal(await alerts.checkSales(store, NOW), 1);
});
test('si el envío falla se reintenta; si el celular se dio de baja, se borra', async () => {
  const ep = await device('a'); orders = [paid(1, NOW - H)];
  sendError = Object.assign(new Error('x'), { statusCode: 500 });
  assert.equal(await alerts.checkSales(store, NOW), 0);
  sendError = null;
  assert.equal(await alerts.checkSales(store, NOW), 1);
  sendError = Object.assign(new Error('x'), { statusCode: 410 }); orders.push(paid(2, NOW - H));
  await alerts.checkSales(store, NOW);
  assert.equal((await alerts.status(ep)).on, false);
});
test('carritos: respeta el monto de cada celular, la espera, el estado y si ya pidió', async () => {
  await device('a', { cartMin: 80000 }); await device('b', { cartMin: 200000 });
  await cart(1, 80000, NOW - 2 * H); await cart(2, 79999, NOW - 2 * H); await cart(3, 90000, NOW - H / 2);
  await cart(4, 95000, NOW - 2 * H, 'compro@x.com'); await cart(5, 99000, NOW - 2 * H, 'z@x.com', 'skipped'); await cart(6, 250000, NOW - 2 * H);
  orders = [paid(9, NOW - H, { contact_email: 'compro@x.com' })];
  await alerts.checkCarts(store, NOW); await alerts.checkCarts(store, NOW);
  assert.deepEqual(sent.map((s) => s.to.slice(-1) + s.tag).sort(), ['acart-1', 'acart-6', 'bcart-6']);
  assert.ok(!JSON.stringify(sent).includes('@'), 'sin datos de clientes');
});
test('resumen: a la hora elegida, una vez por día, y reintenta si Tiendanube falla', async () => {
  await device('a'); orders = [paid(1, NOW - H), paid(2, NOW - 2 * H)];
  assert.equal(await alerts.checkDaily(store, NOW - H), 0);
  fail = true; await assert.rejects(alerts.checkDaily(store, NOW)); fail = false;
  assert.equal(await alerts.checkDaily(store, NOW), 1);
  assert.equal(await alerts.checkDaily(store, NOW + H), 0);
  assert.equal(sent[0].title, 'Hoy: $134.326 en 2 ventas');
});
test('resumen: si se activa después de la hora, empieza mañana', async () => {
  await device('a', {}, NOW - 60000);
  assert.equal(await alerts.checkDaily(store, NOW), 0);
});
test('volver a prender un aviso no manda los atrasados', async () => {
  const ep = await device('a'); const real = Date.now();
  await alerts.setPrefs(ep, { sales: false }); await alerts.setPrefs(ep, { sales: true });
  orders = [paid(1, real - H)];
  assert.equal(await alerts.checkSales(store, real), 0);
  assert.equal((await alerts.status(ep)).prefs.cartMin, 80000);
});
test('preferencias inválidas quedan dentro de los límites', () => {
  assert.deepEqual(alerts.cleanPrefs({ cartMin: 'abc', dailyHour: 3, sales: 'no' }), { ...alerts.DEFAULTS, dailyHour: 18 });
  assert.equal(alerts.cleanPrefs({ cartMin: '' }).cartMin, 80000);
});
