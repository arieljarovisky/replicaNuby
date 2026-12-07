// Reseñas de productos: importación, moderación y API pública para los widgets
const { query } = require('./db');
const tn = require('./tiendanube');

async function migrate() {
  await query(`
    CREATE TABLE IF NOT EXISTS reviews (
      id BIGSERIAL PRIMARY KEY,
      store_id BIGINT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
      product_id BIGINT,
      product_name TEXT,
      variant TEXT,
      author TEXT,
      email TEXT,
      rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
      body TEXT,
      images JSONB NOT NULL DEFAULT '[]'::jsonb,
      verified BOOLEAN NOT NULL DEFAULT false,
      status TEXT NOT NULL DEFAULT 'published',
      source TEXT NOT NULL DEFAULT 'manual',
      source_key TEXT,
      reply TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS reviews_product ON reviews (store_id, product_id, status);
    CREATE UNIQUE INDEX IF NOT EXISTS reviews_source_key ON reviews (store_id, source_key) WHERE source_key IS NOT NULL;
  `);
}

/** "Hace 3 semanas" → fecha aproximada */
function relativeToDate(txt, now = Date.now()) {
  const t = String(txt || '').toLowerCase();
  if (/hoy/.test(t)) return new Date(now);
  if (/ayer/.test(t)) return new Date(now - 86400000);
  const m = t.match(/hace\s+(un|una|\d+)\s+(minuto|hora|d[ií]a|semana|mes|año|ano)/);
  if (!m) return new Date(now);
  const n = /un/.test(m[1]) ? 1 : Number(m[1]);
  const unit = { minuto: 60000, hora: 3600000, dia: 86400000, 'día': 86400000, semana: 7 * 86400000, mes: 30 * 86400000, 'año': 365 * 86400000, ano: 365 * 86400000 }[m[2]];
  return new Date(now - n * unit);
}

function norm(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

/** "Faja Lupo X (GG, Marrón)" → { name: 'Faja Lupo X', variant: 'GG, Marrón' } */
function splitVariant(product) {
  const m = String(product || '').match(/^(.*?)\s*\(([^()]*)\)\s*$/);
  return m ? { name: m[1].trim(), variant: m[2].trim() } : { name: String(product || '').trim(), variant: '' };
}

async function productIndex(store) {
  const byName = new Map();
  for (let page = 1; page <= 15; page++) {
    let list;
    try { list = await tn.get(store, `/products?per_page=200&page=${page}&fields=id,name`); } catch (e) { break; }
    if (!Array.isArray(list) || !list.length) break;
    list.forEach((p) => {
      const names = typeof p.name === 'object' ? Object.values(p.name) : [p.name];
      names.forEach((n) => { if (n) byName.set(norm(n), p.id); });
    });
    if (list.length < 200) break;
  }
  return byName;
}

/** Importa reseñas (por ejemplo, las leídas del panel de Nuby). Idempotente gracias a source_key. */
async function importReviews(store, items, source = 'nuby') {
  const index = store.access_token ? await productIndex(store) : new Map();
  let inserted = 0, matched = 0, skipped = 0;
  const unmatched = new Set();
  for (const it of items) {
    const rating = Math.round(Number(it.rating));
    if (!(rating >= 1 && rating <= 5)) { skipped++; continue; }
    const { name, variant } = splitVariant(it.product);
    let pid = index.get(norm(name)) || null;
    if (!pid && name) {
      // coincidencia aproximada: el nombre guardado contiene al buscado o viceversa
      const n = norm(name);
      for (const [k, v] of index) { if (k && (k.includes(n) || n.includes(k))) { pid = v; break; } }
    }
    if (pid) matched++; else if (name) unmatched.add(name);
    const status = /rechaz/i.test(it.status || '') ? 'rejected' : /pend/i.test(it.status || '') ? 'pending' : 'published';
    const created = it.date ? new Date(it.date) : relativeToDate(it.when);
    const key = it.ref ? source + ':' + String(it.ref).slice(0, 60) : source + ':' + norm(it.name) + '|' + norm(it.text).slice(0, 120) + '|' + norm(it.product);
    const images = (Array.isArray(it.images) ? it.images : []).filter((u) => /^https:\/\//.test(u)).slice(0, 6);
    const r = await query(
      `INSERT INTO reviews (store_id, product_id, product_name, variant, author, rating, body, images, verified, status, source, source_key, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
       ON CONFLICT (store_id, source_key) WHERE source_key IS NOT NULL DO NOTHING`,
      [store.id, pid, name || null, variant || null, String(it.name || 'Cliente').slice(0, 120), rating,
        String(it.text || '').slice(0, 4000), JSON.stringify(images), !!it.verified, status, source, key, isNaN(created) ? new Date() : created]
    );
    inserted += r.rowCount;
  }
  return { received: items.length, inserted, matched, skipped, unmatched: [...unmatched].slice(0, 50) };
}

function publicAuthor(a) {
  const parts = String(a || 'Cliente').trim().split(/\s+/);
  return parts[0] + (parts[1] ? ' ' + parts[1][0].toUpperCase() + '.' : '');
}

async function productReviews(store, productId, page = 1, perPage = 6) {
  const pid = String(productId);
  if (!/^\d{1,15}$/.test(pid)) return { count: 0, avg: 0, dist: [0, 0, 0, 0, 0], items: [] };
  const [agg, list] = await Promise.all([
    query(`SELECT count(*)::int AS n, coalesce(avg(rating),0)::float AS avg,
             count(*) FILTER (WHERE rating=1)::int r1, count(*) FILTER (WHERE rating=2)::int r2, count(*) FILTER (WHERE rating=3)::int r3,
             count(*) FILTER (WHERE rating=4)::int r4, count(*) FILTER (WHERE rating=5)::int r5
           FROM reviews WHERE store_id=$1 AND product_id=$2 AND status='published'`, [store.id, pid]),
    query(`SELECT author, rating, body, images, verified, variant, reply, created_at FROM reviews
           WHERE store_id=$1 AND product_id=$2 AND status='published'
           ORDER BY (jsonb_array_length(images) > 0) DESC, created_at DESC LIMIT $3 OFFSET $4`,
      [store.id, pid, perPage, (Math.max(1, page) - 1) * perPage])
  ]);
  const a = agg.rows[0];
  return {
    count: a.n, avg: Math.round(a.avg * 10) / 10, dist: [a.r1, a.r2, a.r3, a.r4, a.r5],
    items: list.rows.map((r) => ({ ...r, author: publicAuthor(r.author) }))
  };
}

async function summaries(store, ids) {
  const clean = ids.filter((x) => /^\d{1,15}$/.test(x)).slice(0, 60);
  if (!clean.length) return {};
  const { rows } = await query(
    `SELECT product_id::text AS id, count(*)::int AS n, round(avg(rating)::numeric, 1)::float AS avg
     FROM reviews WHERE store_id=$1 AND status='published' AND product_id = ANY($2::bigint[]) GROUP BY product_id`,
    [store.id, clean]);
  return Object.fromEntries(rows.map((r) => [r.id, { n: r.n, avg: r.avg }]));
}

module.exports = { migrate, importReviews, productReviews, summaries, relativeToDate, splitVariant };
