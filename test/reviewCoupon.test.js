// Necesita DATABASE_URL apuntando a una base de prueba (crea y borra la tienda 997).
const test = require('node:test');
const assert = require('node:assert');
if (!process.env.DATABASE_URL) { test('cupón por foto', { skip: 'falta DATABASE_URL' }, () => {}); return; }
const { pool, query, migrate } = require('../src/db');
const tn = require('../src/tiendanube');
const msg = require('../src/messaging');
const reviews = require('../src/reviews');
const rr = require('../src/reviewRequests');
let created = 0; const mails = [];
tn.post = async () => { created++; return { id: 1 }; };
msg.emailConfigured = () => true;
msg.sendEmail = async (s, to, subject, html, kind) => { mails.push({ to, html }); await query("INSERT INTO messages (store_id, channel, recipient, kind, status) VALUES ($1,'email',$2,$3,'sent')", [s, to, kind]); };
const store = { id: 997, name: 'LUPO', domain: 'lupo.ar', config: {} };
const list = async () => rr.withCoupons(store, (await query('SELECT * FROM reviews WHERE store_id=997 ORDER BY id')).rows);

test('cupón por foto en el panel', async () => {
  await migrate(); await reviews.migrate(); await rr.migrate();
  await query('DELETE FROM stores WHERE id=997');
  await query("INSERT INTO stores (id, name) VALUES (997,'LUPO')");
  await query("INSERT INTO review_requests (store_id, order_id, email, name, phone, token) VALUES (997,1,'a@b.com','Aldana Paz','11 5555-0101','t997a'),(997,2,'c@b.com','Eva','','t997b')");
  await query(`INSERT INTO reviews (store_id, product_id, author, rating, body, images, verified, status, source, order_id)
    VALUES (997,1,'Aldana',5,'x','["u"]',true,'published','email',1),(997,2,'Aldana',5,'x','[]',true,'published','email',1),(997,3,'Eva',5,'x','[]',true,'published','email',2)`);
  let r = await list();
  assert.equal(r[0].coupon.missing, true);
  assert.equal(r[2].coupon, undefined);
  await assert.rejects(rr.couponAction(store, r[2].id, 'create'), /foto/);
  await assert.rejects(rr.couponAction(store, r[0].id, 'email'), /no hay cupón/);
  await rr.couponAction(store, r[0].id, 'create'); await rr.couponAction(store, r[1].id, 'create');
  assert.equal(created, 1); assert.equal(mails.length, 0);
  // cambiar el % después no altera los cupones ya creados
  store.config = { reviewRequest: { photoCoupon: { pct: 25 } } };
  r = await list();
  const c = r[0].coupon;
  assert.equal(c.pct, 10); assert.equal(c.phone, '5491155550101'); assert.equal(c.mailStatus, null);
  assert.equal(c.code, r[1].coupon.code);
  assert.ok(c.text.startsWith('¡Hola Aldana!') && c.text.includes(c.code) && c.text.includes('https://lupo.ar/discount/' + c.code));
  await rr.couponAction(store, r[0].id, 'email');
  assert.equal(mails[0].to, 'a@b.com'); assert.ok(mails[0].html.includes(c.code));
  assert.equal((await list())[0].coupon.mailStatus, 'sent');
});
test.after(async () => { await query('DELETE FROM stores WHERE id=997'); await pool.end(); });
