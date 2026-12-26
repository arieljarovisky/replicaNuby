// Sección "Fotos" del panel. Dos cosas distintas:
//  - portada: la foto grande de la ficha y de los listados. Vive en NubeBoost (config.photoCovers) y no toca Tiendanube
//  - galería y foto de cada color: se cambian en Tiendanube
// Antes de borrar o reemplazar una foto se guarda una copia (photo_history), para poder volver a ponerla.
const tnDefault = require('./tiendanube');
const { replacePhotos, orderPhotos } = require('./photos');
const NB = require('../public/skins-tienda.js');

const byPos = (a, b) => (a.position || 0) - (b.position || 0) || a.id - b.id;
const fail = (m) => Object.assign(new Error(m), { user: true });
const stem = (src) => String(src).split('?')[0].split('/').pop().replace(/(-\d+-\d+)?\.\w+$/, '');
const small = (src) => String(src).replace(/-\d+-\d+(\.\w+)$/, '-480-0$1');
const coversOf = (s) => (s.config || {}).photoCovers || {};

// La portada que ven las clientas: la elegida en el panel, la que trae NubeBoost o la primera de Tiendanube
function coverOf(store, pid, images, base) {
  const c = coversOf(store)[pid] || {};
  if (c.src && !c.off) return { kind: 'panel', src: c.src, sm: c.sm || c.src };
  const f = c.off ? null : NB.face(String(pid), base);
  if (f) return { kind: 'app', src: f.src, sm: f.srcset.split(' ')[0] };
  return images[0] ? { kind: 'tiendanube', src: images[0].src, sm: small(images[0].src) } : { kind: 'none', src: '', sm: '' };
}

function colorsOf(product, cover) {
  const at = (product.attributes || []).findIndex((a) => /^colou?r(es)?$/i.test(tnDefault.pickLang(a).trim()));
  if (at < 0) return [];
  const m = new Map(), first = product.images && product.images[0] ? product.images.slice().sort(byPos)[0].id : null;
  (product.variants || []).forEach((v) => {
    const name = tnDefault.pickLang((v.values || [])[at]); if (!name) return;
    const c = m.get(name) || { name, images: [], variants: [], stock: 0, unlimited: false };
    c.variants.push(v.id); c.images.push((product.images || []).some((i) => i.id === v.image_id) ? v.image_id : first); // sin foto, o con una ya borrada, la tienda muestra la primera
    if (v.stock == null) c.unlimited = true; else c.stock += Math.max(0, Number(v.stock) || 0);
    m.set(name, c);
  });
  return [...m.values()].map((c) => {
    const uniq = [...new Set(c.images)];
    return { name: c.name, imageId: uniq.length === 1 ? uniq[0] : null, mixed: uniq.length > 1, soldOut: !c.unlimited && c.stock === 0, app: cover(c.name), variants: c.variants };
  });
}

function make({ db = require('./db'), tn = tnDefault, fetch: get = (...a) => fetch(...a) } = {}) {
  async function product(store, pid) {
    const p = await tn.get(store, `/products/${pid}`);
    if (!p) throw fail('Ese producto ya no existe en Tiendanube');
    p.images = (p.images || []).slice().sort(byPos);
    return p;
  }

  async function list(store, { base }) {
    const out = [];
    for (let page = 1; page <= 15; page++) {
      let l;
      try { l = await tn.get(store, `/products?per_page=200&page=${page}&fields=id,name,images,published,variants`); }
      catch (e) { if (page === 1) throw e; break; }
      if (!Array.isArray(l) || !l.length) break;
      l.forEach((p) => {
        const im = (p.images || []).slice().sort(byPos), c = coverOf(store, p.id, im, base);
        out.push({ id: String(p.id), name: tnDefault.pickLang(p.name), published: p.published !== false, count: im.length, thumb: c.sm, kind: c.kind,
          find: [...new Set((p.variants || []).map((v) => v.sku).filter(Boolean))].join(' ') });
      });
      if (l.length < 200) break;
    }
    return out.sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }

  async function detail(store, pid, { base }) {
    // Las portadas se leen de la base: la copia en memoria puede ser de antes del cambio
    const { rows: [row] } = await db.query('SELECT config FROM stores WHERE id=$1', [store.id]);
    const st = { ...store, config: (row && row.config) || {} };
    const p = await product(store, pid);
    const own = coversOf(st)[pid] || {};
    const { rows } = await db.query('SELECT id, kind, src, sm, created_at FROM photo_history WHERE store_id=$1 AND product_id=$2 ORDER BY id DESC LIMIT 12', [store.id, pid]);
    return {
      id: String(p.id), name: tnDefault.pickLang(p.name), url: p.canonical_url || '',
      cover: coverOf(st, pid, p.images, base), hidden: !!own.off,
      images: p.images.map((i) => ({ id: i.id, src: i.src, sm: small(i.src), width: i.width || null, height: i.height || null })),
      colors: colorsOf(p, (name) => {
        if (own.off || (own.own || []).includes(NB.slug(name))) return null;
        const f = NB.face(String(pid), base, name); return f ? f.src : null;
      }),
      history: rows
    };
  }

  // Cambia solo la portada de este producto, sin tocar el resto de la configuración
  async function setCover(store, pid, next) {
    await db.query(`UPDATE stores SET config = jsonb_set(CASE WHEN config ? 'photoCovers' THEN config ELSE config || '{"photoCovers":{}}'::jsonb END, ARRAY['photoCovers', $2::text], $3::jsonb) WHERE id=$1`,
      [store.id, String(pid), JSON.stringify(next)]);
  }
  const cover = async (store, pid) => {
    const { rows: [r] } = await db.query(`SELECT config->'photoCovers'->$2::text AS c FROM stores WHERE id=$1`, [store.id, String(pid)]);
    return (r && r.c) || {};
  };
  const remember = (store, pid, kind, src, sm) => db.query('INSERT INTO photo_history (store_id, product_id, kind, src, sm) VALUES ($1,$2,$3,$4,$5)', [store.id, pid, kind, src, sm || null]);

  // Copia de una foto de Tiendanube: al borrarla allá, su dirección deja de abrir
  async function backup(store, pid, img, ctx) {
    const r = await get(img.src);
    if (!r.ok) throw fail('No pude guardar una copia de la foto, así que no la toqué. Probá de nuevo.');
    let type = String(r.headers.get('content-type') || '').split(';')[0].trim();
    if (!/^image\//.test(type) || !ctx.types[type]) throw fail('No pude guardar una copia de la foto, así que no la toqué.');
    const url = ctx.saveMedia(Buffer.from(await r.arrayBuffer()), type, store.id);
    await remember(store, pid, 'foto', url);
    return url;
  }
  // Si otra parte de NubeBoost usa esa foto (ej. las categorías del inicio), pasa a usar la copia
  async function relink(store, img, url) {
    const name = stem(img.src); if (name.length < 9) return;
    const { rows: [r] } = await db.query('SELECT config FROM stores WHERE id=$1', [store.id]);
    const walk = (v, path, out) => {
      if (typeof v === 'string') { if (/^https?:\/\//.test(v) && stem(v) === name) out.push(path); } else if (v && typeof v === 'object') Object.keys(v).forEach((k) => walk(v[k], path.concat(k), out));
      return out;
    };
    for (const path of walk((r && r.config) || {}, [], [])) await db.query('UPDATE stores SET config = jsonb_set(config, $2::text[], $3::jsonb) WHERE id=$1', [store.id, path, JSON.stringify(url)]);
  }

  async function change(store, pid, b, ctx) {
    const mine = (u) => typeof u === 'string' && u.startsWith(ctx.base + '/media/') && !/["'\s<>]/.test(u);
    const need = (u) => { if (!mine(u)) throw fail('Primero subí la foto'); return u; };
    const find = (p, id) => { const i = p.images.find((x) => String(x.id) === String(id)); if (!i) throw fail('Esa foto ya no está. Actualizá la página.'); return i; };
    const op = b.op;

    if (op === 'cover') {
      const was = await cover(store, pid), next = { src: need(b.src), sm: need(b.sm) };
      if (was.own) next.own = was.own;
      if (was.src && was.src !== next.src) await remember(store, pid, 'portada', was.src, was.sm);
      await setCover(store, pid, next);
    } else if (op === 'cover-first' || op === 'cover-reset') {
      const was = await cover(store, pid), next = {};
      if (was.own) next.own = was.own;
      if (op === 'cover-first') next.off = true;
      if (was.src) await remember(store, pid, 'portada', was.src, was.sm);
      await setCover(store, pid, next);
    } else if (op === 'order') {
      const p = await product(store, pid), ids = (Array.isArray(b.ids) ? b.ids : []).map(Number);
      if (ids.length !== p.images.length || new Set(ids).size !== ids.length || !ids.every((id) => p.images.some((i) => i.id === id))) throw fail('Las fotos cambiaron mientras las ordenabas. Actualizá la página.');
      if (!(await orderPhotos(store, pid, ids, { tn }))) throw new Error('orden');
    } else if (op === 'add') {
      const p = await product(store, pid);
      const img = await tn.post(store, `/products/${pid}/images`, { src: need(b.src) });
      if (!img || !img.id) throw new Error('sin foto');
      if (b.first && p.images.length) await orderPhotos(store, pid, [img.id].concat(p.images.map((i) => i.id)), { tn });
    } else if (op === 'replace') {
      const p = await product(store, pid), old = find(p, b.imageId), src = need(b.src);
      const copy = await backup(store, pid, old, ctx);
      const r = await replacePhotos(store, pid, [{ from: String(old.src), src }], { tn });
      if (!r.after) throw new Error('no se reemplazó');
      await relink(store, old, copy);
    } else if (op === 'delete') {
      const p = await product(store, pid), old = find(p, b.imageId);
      if (p.images.length < 2) throw fail('Es la única foto del producto. Subí otra antes de borrarla.');
      if ((p.variants || []).some((v) => v.image_id === old.id)) throw fail('Un color usa esta foto. Elegile otra al color y después borrala.');
      const copy = await backup(store, pid, old, ctx);
      await tn.api(store, 'DELETE', `/products/${pid}/images/${old.id}`);
      await relink(store, old, copy);
    } else if (op === 'color') {
      const p = await product(store, pid), img = find(p, b.imageId);
      const c = colorsOf(p, () => null).find((x) => x.name === b.color);
      if (!c) throw fail('Ese color ya no existe en el producto');
      for (const v of c.variants) await tn.api(store, 'PUT', `/products/${pid}/variants/${v}`, { image_id: img.id });
      // Si NubeBoost traía una foto propia para ese color, deja de taparla
      const was = await cover(store, pid), k = NB.slug(c.name);
      if (!(was.own || []).includes(k)) await setCover(store, pid, { ...was, own: (was.own || []).concat(k) });
    } else throw fail('Cambio desconocido');
    return detail(store, pid, ctx);
  }
  return { list, detail, change };
}

let main = null; // la base se abre recién con el primer uso
const lazy = (k) => (...a) => { main = main || make(); return main[k](...a); };
module.exports = { list: lazy('list'), detail: lazy('detail'), change: lazy('change'), make, coverOf, stem };
