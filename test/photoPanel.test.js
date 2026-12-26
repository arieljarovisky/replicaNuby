const test = require('node:test');
const assert = require('node:assert');
const { make, coverOf, stem } = require('../src/photoPanel');
const NB = require('../public/skins-tienda.js');
const BASE = 'https://app.test';

function world(config = {}) {
  let next = 100; const calls = [], hist = [];
  const store = { id: 7, access_token: 'x', config };
  const p = { id: 1, name: { es: 'Faja' }, attributes: [{ es: 'Talle' }, { es: 'Color' }],
    images: [1, 2, 3].map((n) => ({ id: n, position: n, src: `https://cdn.x/products/foto-larga-${n}-1024-1024.webp` })),
    variants: [['P', 'Negro', 1], ['M', 'Negro', 1], ['P', 'Natural', 2], ['M', 'Natural', 1]].map((v, i) => ({ id: 11 + i, values: [{ es: v[0] }, { es: v[1] }], image_id: v[2], stock: 3 })) };
  const renum = () => p.images.forEach((i, k) => { i.position = k + 1; });
  const tn = {
    get: async (s, u) => JSON.parse(JSON.stringify(u.endsWith('/images') ? p.images : p)),
    post: async (s, u, b) => { const i = { id: next++, src: b.src, position: p.images.length + 1 }; p.images.push(i); calls.push('POST'); return { ...i }; },
    api: async (s, m, u, b) => {
      calls.push(m); const id = Number(u.split('/').pop());
      if (/variants/.test(u)) { p.variants.find((v) => v.id === id).image_id = b.image_id; return {}; }
      const k = p.images.findIndex((i) => i.id === id);
      if (m === 'DELETE') { p.images.splice(k, 1); renum(); return {}; }
      const [i] = p.images.splice(k, 1); p.images.splice(b.position - 1, 0, i); renum(); return {};
    } };
  const db = { query: async (q, a) => {
    if (/^INSERT INTO photo_history/.test(q)) { hist.unshift({ id: hist.length + 1, kind: a[2], src: a[3], sm: a[4] }); return { rows: [] }; }
    if (/FROM photo_history/.test(q)) return { rows: hist };
    if (/^SELECT config->/.test(q)) return { rows: [{ c: (store.config.photoCovers || {})[a[1]] || null }] };
    if (/^SELECT config/.test(q)) return { rows: [{ config: store.config }] };
    if (/photoCovers/.test(q)) { store.config.photoCovers = { ...(store.config.photoCovers || {}), [a[1]]: JSON.parse(a[2]) }; return { rows: [] }; }
    const path = a[1], last = path[path.length - 1]; path.slice(0, -1).reduce((o, k) => o[k], store.config)[last] = JSON.parse(a[2]); return { rows: [] };
  } };
  let copies = 0;
  const ctx = { base: BASE, types: { 'image/webp': '.webp' }, saveMedia: () => `${BASE}/media/copia-${++copies}.webp` };
  const net = { ok: true };
  const m = make({ db, tn, fetch: async () => ({ ok: net.ok, headers: { get: () => 'image/webp' }, arrayBuffer: async () => new ArrayBuffer(8) }) });
  return { store, p, calls, hist, net, go: (b) => m.change(store, '1', b, ctx) };
}
const UP = { src: BASE + '/media/a.jpg', sm: BASE + '/media/a-sm.jpg' };

test('portada: se guarda, no toca Tiendanube y la anterior queda en el historial', async () => {
  const w = world();
  assert.equal((await w.go({ op: 'cover', ...UP })).cover.kind, 'panel');
  const d = await w.go({ op: 'cover', src: BASE + '/media/b.jpg', sm: BASE + '/media/b-sm.jpg' });
  assert.equal(d.cover.src, BASE + '/media/b.jpg'); assert.equal(d.history[0].src, UP.src); assert.equal(w.calls.length, 0);
  assert.equal((await w.go({ op: 'cover-first' })).cover.kind, 'tiendanube');
  assert.equal((await w.go({ op: 'cover-reset' })).hidden, false);
});
test('solo acepta fotos subidas al panel', async () => {
  const w = world();
  for (const src of ['https://otro.com/a.jpg', BASE + '/media/a.jpg"><script>', null]) await assert.rejects(w.go({ op: 'cover', src, sm: UP.sm }));
  await assert.rejects(w.go({ op: 'add', src: 'https://otro.com/a.jpg' }));
});
test('ordenar, y rechazar un orden viejo', async () => {
  const w = world();
  assert.deepEqual((await w.go({ op: 'order', ids: [3, 1, 2] })).images.map((i) => i.id), [3, 1, 2]);
  await assert.rejects(w.go({ op: 'order', ids: [3, 1] })); await assert.rejects(w.go({ op: 'order', ids: [3, 3, 1] }));
});
test('borrar: guarda copia y avisa si la usa un color', async () => {
  const w = world({ convBoost: { homeCats: [{ t: 'Fajas', img: 'https://cdn.x/products/foto-larga-3-480-0.webp' }] } });
  await assert.rejects(w.go({ op: 'delete', imageId: 1 }), /color usa/);
  const d = await w.go({ op: 'delete', imageId: 3 });
  assert.equal(d.images.length, 2); assert.equal(d.history[0].kind, 'foto');
  assert.equal(w.store.config.convBoost.homeCats[0].img, BASE + '/media/copia-1.webp', 'el inicio pasa a la copia');
});
test('si no se puede guardar la copia, no borra ni reemplaza', async () => {
  const w = world(); w.net.ok = false;
  await assert.rejects(w.go({ op: 'delete', imageId: 3 })); await assert.rejects(w.go({ op: 'replace', imageId: 1, src: UP.src }));
  assert.equal(w.calls.length, 0);
});
test('reemplazar conserva el lugar y los colores', async () => {
  const w = world(), d = await w.go({ op: 'replace', imageId: 1, src: UP.src });
  assert.equal(d.images[0].src, UP.src); assert.equal(d.colors[0].imageId, d.images[0].id);
});
test('foto por color: todos los talles, y deja de taparla la de NubeBoost', async () => {
  const w = world(); let d = await w.go({ op: 'cover', ...UP });
  assert.equal(d.colors.find((c) => c.name === 'Natural').mixed, true);
  d = await w.go({ op: 'color', color: 'Natural', imageId: 2 });
  assert.deepEqual(w.p.variants.map((v) => v.image_id), [1, 1, 2, 2]);
  assert.deepEqual(w.store.config.photoCovers['1'], { ...UP, own: ['natural'] });
  assert.equal((await w.go({ op: 'cover-first' })).cover.kind, 'tiendanube'); assert.deepEqual(w.store.config.photoCovers['1'].own, ['natural']);
});
test('la tienda usa la portada elegida', () => {
  const id = '198566910';
  try {
    assert.ok(NB.face(id, BASE, 'Negro'));
    NB.covers = { [id]: { ...UP, own: ['negro'] }, 5: UP, 198441344: { off: true } };
    assert.equal(NB.face(id, BASE).src, UP.src); assert.equal(NB.face(id, BASE, 'Negro'), null); assert.ok(NB.face(id, BASE, 'Blanco'));
    assert.equal(NB.face('5', BASE).src, UP.src); assert.equal(NB.face('198441344', BASE), null);
  } finally { NB.covers = {}; }
  assert.equal(coverOf({ config: {} }, id, [], BASE).kind, 'app');
  assert.equal(stem('https://a/x-1-abc-1024-1024.webp?x'), 'x-1-abc');
});
test('un talle sin foto elegida cuenta como la primera, que es la que muestra la tienda', async () => {
  const w = world(); w.p.variants[0].image_id = null; w.p.variants[1].image_id = 999;
  const c = (await w.go({ op: 'cover', ...UP })).colors.find((x) => x.name === 'Negro');
  assert.equal(c.mixed, false); assert.equal(c.imageId, 1);
});
