// Necesita DATABASE_URL apuntando a una base de prueba (crea y borra la tienda 996).
const test = require('node:test');
const assert = require('node:assert');
if (!process.env.DATABASE_URL) { test('comparación de la ficha', { skip: 'falta DATABASE_URL' }, () => {}); return; }
const { pool, query, migrate } = require('../src/db');
const { skinStats } = require('../src/skinStats');

test('comparación de la ficha: personas y agregados después de verla', async () => {
  await migrate();
  await query('DELETE FROM stores WHERE id=996');
  await query("INSERT INTO stores (id, name) VALUES (996,'LUPO')");
  const ev = (v, type, meta, min) => query(`INSERT INTO events (store_id, type, visitor, meta, created_at) VALUES (996,$1,$2,$3, now() - ($4 || ' minutes')::interval)`, [type, v, meta && JSON.stringify(meta), String(min)]);
  const see = (v, arm, min) => ev(v, 'skin_view', { skin: 'product', arm }, min);
  await see('a', 'new', 50); await see('a', 'new', 40); await ev('a', 'add_to_cart', null, 30); // vio dos fichas y agregó
  await see('b', 'new', 50); await ev('b', 'add_to_cart', null, 60);                            // agregó antes de verla: no cuenta
  await see('c', 'old', 50); await ev('c', 'add_to_cart', null, 10); await ev('c', 'add_to_cart', null, 5);
  await see('d', 'old', 50);
  await see('e', 'old', 60 * 24 * 5);                                                          // fuera del período
  await ev('f', 'add_to_cart', null, 5);                                                       // nunca entró en la prueba
  const r = await skinStats(996, new Date(Date.now() - 86400000), new Date());
  assert.deepEqual(r, { product: { old: { people: 2, added: 1, rate: 0.5 }, new: { people: 2, added: 1, rate: 0.5 } } });
  await query('DELETE FROM stores WHERE id=996');
  assert.deepEqual(await skinStats(996, new Date(0), new Date()), {});
  await pool.end();
});
