const test = require('node:test');
const assert = require('node:assert');
if (!process.env.DATABASE_URL) { test('votación', { skip: 'falta DATABASE_URL' }, () => {}); return; }
const flash = require('../src/flash');
const cfg = flash.cfgOf({ config: { flash: { count: 4 } } });
const P = (id, name, cats, stock = 50) => ({ id: String(id), name, stock, variants: 1, variantsInStock: 1, price: 1000, onSale: false, category: String(cats[0]), categoryName: cats[0], categoryNames: cats });
const products = [P(1, 'Corpiño Lupo sin aro', ['Corpiños']), P(2, 'Corpiño deportivo', ['Corpiños']), P(3, 'Corpiño triángulo', ['Corpiños']),
  P(4, 'Boxer sin costura', ['Bóxers']), P(5, 'Media 3/4', ['Medias']), P(6, 'Panty 20 den', ['Medias']), P(7, 'Faja media pierna', ['Fajas modeladoras']), P(8, 'Pijama corto', ['Pijamas'], 2)];
const run = (extra) => flash.pick({ day: '2026-12-30', cfg, products, sales: { 1: 9, 4: 5 }, seen: {}, past: [], ...extra });

test('la prenda votada entra primero y ocupa hasta la mitad', () => {
  const { picks } = run({ vote: 'corpinos' });
  assert.equal(picks.length, 4);
  assert.deepEqual(picks.map((x) => x.role === 'votada'), [true, true, false, false]);
  assert.ok(picks.slice(0, 2).every((x) => /Corpiño/.test(x.p.name)));
  assert.equal(new Set(picks.map((x) => x.p.id)).size, 4);
  picks.forEach((x) => assert.ok(x.pct >= cfg.minPct && x.pct <= cfg.maxPct));
});
test('sin votación, o si la prenda no tiene stock, se elige como siempre', () => {
  const base = run({}).picks.map((x) => x.p.id);
  assert.ok(run({}).picks.every((x) => x.role !== 'votada'));
  assert.deepEqual(run({ vote: 'pijamas' }).picks.map((x) => x.p.id), base);
});
test('si todos están descansando, igual cumple con la votación', () => {
  const past = [4].map((id) => ({ day: '2026-12-29', product_id: id, units: 0 }));
  assert.equal(run({ vote: 'boxers', past }).picks[0].p.id, '4');
});
test('las pantys y las fajas de media pierna no son medias', () => {
  assert.equal(run({}).votable.medias, 1);
  assert.equal(run({}).votable.pijamas, 0);
});
test('no deja votar para hoy, fechas raras ni prendas inexistentes', async () => {
  const s = { id: 1 };
  const t = new Date(Date.parse(flash.arDay()) + 86400000).toISOString().slice(0, 10);
  await assert.rejects(flash.setVote(s, flash.arDay(), 'fajas'), /mañana/);
  await assert.rejects(flash.setVote(s, '2027-02-31', 'fajas'), /inválida/);
  await assert.rejects(flash.setVote(s, t, 'zapatos'), /Prenda/);
});
test('recorrido completo: se guarda el voto y ese día la prenda entra en las ofertas', async (t) => {
  const { pool, query, migrate } = require('../src/db');
  const tn = require('../src/tiendanube');
  const realGet = tn.get, realNow = Date.now;
  t.after(async () => { tn.get = realGet; Date.now = realNow; await query('DELETE FROM stores WHERE id=997'); await pool.end(); });
  await migrate(); await flash.migrate(); await flash.migrate();
  await query("INSERT INTO stores (id, access_token, config) VALUES (997,'x','{}') ON CONFLICT (id) DO NOTHING");
  const store = { id: 997, access_token: 'x', config: { flash: { enabled: true, audience: 'all' } } };
  tn.get = async (s, path) => /^\/products\?/.test(path) && /[?&]page=1&/.test(path)
    ? products.map((p) => ({ id: Number(p.id), name: { es: p.name }, handle: { es: 'x' }, images: [], variants: [{ stock: p.stock, price: '1000' }], categories: p.categoryNames.map((c, i) => ({ id: Number(p.id) * 10 + i, name: { es: c } })) })) : [];
  const opts = await flash.voteOptions(store);
  assert.equal(opts.find((o) => o.key === 'corpinos').products, 3);
  await flash.ensureToday(store);
  const before = await flash.todayMap(store);
  await flash.setVote(store, null, 'fajas');
  await flash.setVote(store, null, 'boxers'); // cambiar de idea pisa la anterior
  assert.deepEqual((await flash.votes(store)).map((v) => v.label), ['Bóxers']);
  assert.deepEqual(await flash.todayMap(store), before); // hoy no cambia
  Date.now = () => realNow() + 86400000;
  await flash.ensureToday(store);
  const v = await flash.adminView(store);
  assert.equal(v.today[0].role, 'votada');
  assert.equal(v.today[0].product_id, '4');
  assert.equal(v.today.length, 4);
});
