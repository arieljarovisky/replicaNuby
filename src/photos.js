// Reemplaza fotos de un producto en Tiendanube sin perder el orden ni la foto asignada a cada variante.
// swaps: [{ from: parte de la dirección de la foto actual, src: dirección de la foto nueva }]
const tnDefault = require('./tiendanube');

const byPos = (a, b) => (a.position || 0) - (b.position || 0) || a.id - b.id;

async function replacePhotos(store, productId, swaps, { dryRun = false, tn = tnDefault } = {}) {
  const base = `/products/${productId}`;
  const product = await tn.get(store, base);
  if (!product) throw new Error('No existe el producto ' + productId);
  const before = (product.images || []).slice().sort(byPos);
  const order = before.map((i) => i.id);
  const plan = [], missing = [];
  for (const s of swaps) {
    const hit = before.filter((i) => String(i.src).includes(s.from));
    if (hit.length !== 1) { missing.push(s.from); continue; }
    plan.push({ old: hit[0], src: s.src, variants: (product.variants || []).filter((v) => v.image_id === hit[0].id).map((v) => v.id) });
  }
  const report = {
    productId: String(productId), total: before.length, missing,
    before: before.map((i) => ({ id: i.id, src: i.src, variants: (product.variants || []).filter((v) => v.image_id === i.id).map((v) => v.id) })),
    changes: plan.map((p) => ({ from: p.old.id, src: p.src, variants: p.variants.length }))
  };
  if (dryRun || !plan.length) return report;

  for (const p of plan) {
    const body = { src: p.src };
    if (p.old.alt && Object.keys(p.old.alt).length) body.alt = p.old.alt;
    const img = await tn.post(store, `${base}/images`, body);
    if (!img || !img.id) throw new Error('Tiendanube no devolvió la foto nueva');
    const moved = [];
    try {
      for (const v of p.variants) { await tn.api(store, 'PUT', `${base}/variants/${v}`, { image_id: img.id }); moved.push(v); }
    } catch (e) {
      // La foto vieja sigue ahí: se devuelven las variantes y se saca la nueva
      for (const v of moved) await tn.api(store, 'PUT', `${base}/variants/${v}`, { image_id: p.old.id }).catch(() => {});
      await tn.api(store, 'DELETE', `${base}/images/${img.id}`).catch(() => {});
      throw e;
    }
    await tn.api(store, 'DELETE', `${base}/images/${p.old.id}`);
    order[order.indexOf(p.old.id)] = img.id;
  }
  // El orden se corrige al final, solo donde haga falta
  for (let n = 0; n < order.length; n++) {
    const now = ((await tn.get(store, `${base}/images`)) || []).sort(byPos).map((i) => i.id);
    const at = order.findIndex((id, i) => now[i] !== id);
    if (at < 0) break;
    await tn.api(store, 'PUT', `${base}/images/${order[at]}`, { position: at + 1 });
  }
  const after = await tn.get(store, base);
  const imgs = (after.images || []).slice().sort(byPos);
  report.after = imgs.map((i) => ({ id: i.id, src: i.src }));
  report.ordered = imgs.length === order.length && imgs.every((i, k) => i.id === order[k]);
  const was = new Map((product.variants || []).map((v) => [v.id, before.findIndex((i) => i.id === v.image_id)]));
  report.variantsOk = (after.variants || []).every((v) => imgs.findIndex((i) => i.id === v.image_id) === was.get(v.id));
  return report;
}

module.exports = { replacePhotos };
