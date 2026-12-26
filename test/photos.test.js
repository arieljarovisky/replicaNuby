const test = require('node:test');
const assert = require('node:assert');
const { replacePhotos } = require('../src/photos');

function fake({ failVariant } = {}) {
  let next = 100;
  const p = { id: 1, images: [1, 2, 3].map((n) => ({ id: n, src: `https://x/products/foto-${n}-h${n}-1024-1024.jpg`, position: n, alt: {} })),
    variants: [{ id: 11, image_id: 1 }, { id: 12, image_id: 2 }, { id: 13, image_id: 2 }, { id: 14, image_id: null }] };
  const renum = () => p.images.forEach((i, k) => { i.position = k + 1; });
  const calls = [];
  return { p, calls,
    get: async (s, u) => JSON.parse(JSON.stringify(u.endsWith('/images') ? p.images : p)),
    post: async (s, u, b) => { const i = { id: next++, src: b.src, position: p.images.length + 1 }; p.images.push(i); calls.push('POST'); return { ...i }; },
    api: async (s, m, u, b) => {
      calls.push(m); const id = Number(u.split('/').pop());
      if (/variants/.test(u)) { if (failVariant === id && b.image_id >= 100) throw new Error('falló'); p.variants.find((v) => v.id === id).image_id = b.image_id; return {}; }
      const k = p.images.findIndex((i) => i.id === id);
      if (m === 'DELETE') { p.images.splice(k, 1); renum(); return {}; }
      const [i] = p.images.splice(k, 1); p.images.splice(b.position - 1, 0, i); renum(); return {};
    } };
}
const swaps = [{ from: 'foto-1-h1', src: 'https://n/a.jpg' }, { from: 'foto-2-h2', src: 'https://n/b.jpg' }];

test('cambia las fotos y conserva orden y variantes', async () => {
  const tn = fake(); const r = await replacePhotos({}, 1, swaps, { tn });
  assert.deepStrictEqual(tn.p.images.map((i) => i.src), ['https://n/a.jpg', 'https://n/b.jpg', 'https://x/products/foto-3-h3-1024-1024.jpg']);
  assert.deepStrictEqual(tn.p.variants.map((v) => v.image_id), [100, 101, 101, null]);
  assert.ok(r.ordered && r.variantsOk);
});
test('el ensayo no toca nada', async () => {
  const tn = fake(); const r = await replacePhotos({}, 1, swaps, { tn, dryRun: true });
  assert.strictEqual(tn.calls.length, 0); assert.strictEqual(r.changes.length, 2); assert.strictEqual(r.changes[1].variants, 2);
});
test('una foto que ya no está se informa y no se cambia', async () => {
  const tn = fake(); const r = await replacePhotos({}, 1, [{ from: 'otra', src: 'https://n/a.jpg' }], { tn });
  assert.deepStrictEqual(r.missing, ['otra']); assert.strictEqual(tn.calls.length, 0);
});
test('si falla una variante queda todo como estaba', async () => {
  const tn = fake({ failVariant: 13 });
  await assert.rejects(replacePhotos({}, 1, [swaps[1]], { tn }));
  assert.deepStrictEqual(tn.p.images.map((i) => i.id), [1, 2, 3]);
  assert.deepStrictEqual(tn.p.variants.map((v) => v.image_id), [1, 2, 2, null]);
});
test('ordena aunque Tiendanube deje posiciones repetidas', async () => {
  const { orderPhotos } = require('../src/photos');
  const im = [{ id: 1, position: 1 }, { id: 2, position: 2 }, { id: 3, position: 3 }];
  // Mover una foto no corre a las demás
  const tn = { get: async () => im.map((i) => ({ ...i })), api: async (s, m, u, b) => { im.find((i) => i.id === Number(u.split('/').pop())).position = b.position; } };
  assert.strictEqual(await orderPhotos({}, 1, [1, 3, 2], { tn }), true);
  await assert.rejects(orderPhotos({}, 1, [1, 3], { tn }));
});
test('suma fotos detrás de la indicada y asigna las nuevas por color', async () => {
  const tn = fake(); tn.p.variants[1].values = [{ es: 'Blanco' }]; tn.p.variants[2].values = [{ es: 'Negro' }];
  const r = await replacePhotos({}, 1, [swaps[1]], { tn, adds: [{ after: 'foto-2-h2', src: 'https://n/c.jpg' }, { after: 'foto-2-h2', src: 'https://n/d.jpg' }], assign: [{ option: 'Blanco', src: 'https://n/c.jpg' }] });
  assert.deepStrictEqual(tn.p.images.map((i) => i.src.split('/').pop()), ['foto-1-h1-1024-1024.jpg', 'b.jpg', 'c.jpg', 'd.jpg', 'foto-3-h3-1024-1024.jpg']);
  assert.deepStrictEqual(tn.p.variants.map((v) => v.image_id), [1, 101, 100, null]);
  assert.ok(r.ordered && r.variantsOk);
});
test('si un color no existe, no toca nada', async () => {
  const tn = fake();
  await assert.rejects(replacePhotos({}, 1, [swaps[0]], { tn, assign: [{ option: 'Verde', src: 'https://n/a.jpg' }] }));
  assert.strictEqual(tn.calls.length, 0);
});
