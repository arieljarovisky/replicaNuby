// Ofertas relámpago: cada día (hora de Argentina) se eligen solos unos productos con descuento.
// El descuento lo cobra Tiendanube en el carrito con la misma promoción de "Promo por cantidad" (ver bundles.js).
const { query } = require('./db');
const tn = require('./tiendanube');

const DEFAULTS = {
  enabled: false, audience: 'test', count: 4, minPct: 10, maxPct: 25, hookPct: 10, hook: true,
  minStock: 6, minSizeShare: 0.5, cooldownDays: 5, minPrice: 0, skipOnSale: true,
  exclude: [], applyDiscount: true, discountText: 'Oferta relámpago'
};
function cfgOf(store) {
  const c = Object.assign({}, DEFAULTS, ((store.config || {}).flash) || {});
  c.count = Math.min(8, Math.max(1, Math.floor(Number(c.count) || 4)));
  c.minPct = Math.min(70, Math.max(1, Number(c.minPct) || 10));
  c.maxPct = Math.min(70, Math.max(c.minPct, Number(c.maxPct) || c.minPct));
  c.hookPct = Math.min(70, Math.max(1, Number(c.hookPct) || c.minPct));
  return c;
}
// El descuento se cobra solo cuando la sección está publicada para todos (en "Solo yo" no se cobra a nadie)
// % que rige ahora: si se cambian los topes en el panel, se aplican enseguida a las ofertas del día
function effectivePct(cfg, row) {
  const stored = Number(row.pct) || 0;
  if (row.role === 'gancho') return Math.min(cfg.hookPct, cfg.maxPct);
  return Math.max(cfg.minPct, Math.min(cfg.maxPct, stored));
}
// Prendas que se pueden votar en el canal de Instagram. Se reconocen por el nombre del producto y sus categorías.
const plain = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const GARMENTS = [
  { key: 'corpinos', label: 'Corpiños', re: /corpin/ },
  { key: 'bombachas', label: 'Bombachas', re: /bombacha|colaless|vedetina/ },
  { key: 'fajas', label: 'Fajas', re: /\bfajas?\b/ },
  { key: 'boxers', label: 'Bóxers', re: /\bboxers?\b/ },
  { key: 'medias', label: 'Medias', re: /^(medias?|soquetes?)\b/, not: /panty/ }, // en esta tienda las pantys no son medias
  { key: 'pijamas', label: 'Pijamas', re: /pijama/ },
  { key: 'deportivo', label: 'Ropa deportiva', re: /deportiv/ }
];
function isGarment(p, key) {
  const g = GARMENTS.find((x) => x.key === key);
  if (!g) return false;
  const texts = [p.name].concat(p.categoryNames || []).map(plain);
  return !(g.not && g.not.test(texts[0])) && texts.some((t) => g.re.test(t));
}
function charging(store) { const c = cfgOf(store); return !!(c.enabled && c.audience !== 'test' && c.applyDiscount !== false); }

const arDay = (ms = Date.now()) => new Date(ms - 3 * 3600000).toISOString().slice(0, 10);
// Fin del día en Argentina: 23:59:59 -03
const endOfDay = (day) => new Date(day + 'T23:59:59-03:00').toISOString();

async function migrate() {
  await query(`
    CREATE TABLE IF NOT EXISTS flash_deals (
      store_id BIGINT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
      day DATE NOT NULL,
      product_id BIGINT NOT NULL,
      position INT NOT NULL DEFAULT 0,
      pct NUMERIC NOT NULL,
      role TEXT,
      reason TEXT,
      score NUMERIC,
      price NUMERIC,
      name TEXT,
      stats JSONB,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY (store_id, day, product_id)
    );
    -- Prenda más votada en el canal de Instagram: entra primero en las ofertas de ese día
    CREATE TABLE IF NOT EXISTS flash_votes (
      store_id BIGINT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
      day DATE NOT NULL,
      garment TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY (store_id, day)
    );
  `);
}

/* ---------------- datos ---------------- */
async function allProducts(store) {
  const out = [];
  for (let page = 1; page <= 10; page++) {
    let list;
    try { list = await tn.get(store, `/products?per_page=200&page=${page}&published=true&fields=id,name,handle,canonical_url,images,variants,categories,published`); }
    catch (e) { if (e.status === 404) break; throw e; }
    if (!Array.isArray(list) || !list.length) break;
    out.push(...list.filter((p) => p.published !== false));
    if (list.length < 200) break;
  }
  return out;
}

// Pedidos pagados de los últimos `days` días
async function paidOrders(store, days) {
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const out = [];
  for (let page = 1; page <= 10; page++) {
    let list;
    try { list = await tn.get(store, `/orders?per_page=200&page=${page}&payment_status=paid&created_at_min=${encodeURIComponent(since)}&fields=id,created_at,products,status`); }
    catch (e) { if (e.status === 404) break; throw e; }
    if (!Array.isArray(list) || !list.length) break;
    out.push(...list.filter((o) => o.status !== 'cancelled'));
    if (list.length < 200) break;
  }
  return out;
}

// Vistas y agregados al carrito por producto (personas distintas)
async function interest(store, days) {
  const { rows } = await query(
    `SELECT meta->>'product' AS id,
            count(DISTINCT visitor) FILTER (WHERE type='pageview')::int AS views,
            count(DISTINCT visitor) FILTER (WHERE type='add_to_cart')::int AS adds
       FROM events
      WHERE store_id=$1 AND type IN ('pageview','add_to_cart') AND created_at > now() - ($2 || ' days')::interval
        AND coalesce(meta->>'product','') <> ''
      GROUP BY 1`, [store.id, String(days)]);
  const map = {};
  rows.forEach((r) => { map[r.id] = { views: r.views, adds: r.adds }; });
  return map;
}

function productInfo(store, p) {
  const vs = p.variants || [];
  const tracked = vs.filter((v) => v.stock != null);
  const inStock = vs.filter((v) => v.stock == null || Number(v.stock) > 0);
  const stock = tracked.length === vs.length && vs.length ? tracked.reduce((a, v) => a + Math.max(0, Number(v.stock) || 0), 0) : null; // null = stock infinito
  const prices = inStock.map((v) => Number(v.price) || 0).filter((n) => n > 0);
  const onSale = vs.some((v) => Number(v.promotional_price) > 0 && Number(v.promotional_price) < Number(v.price));
  return {
    id: String(p.id), name: tn.pickLang(p.name), stock, variants: vs.length, variantsInStock: inStock.length,
    price: prices.length ? Math.min(...prices) : 0, onSale,
    category: (p.categories || [])[0] ? String(p.categories[0].id) : '',
    categoryName: (p.categories || [])[0] ? tn.pickLang(p.categories[0].name) : '',
    categoryNames: (p.categories || []).map((c) => tn.pickLang(c.name)),
    image: (p.images && p.images[0] && p.images[0].src) || '',
    url: p.canonical_url || (tn.storeUrl(store) ? `${tn.storeUrl(store)}/productos/${tn.pickLang(p.handle)}/` : '')
  };
}

/* ---------------- selección ---------------- */
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const round5 = (x) => Math.round(x / 5) * 5;
// Número estable entre 0 y 1 para un producto y un día (rota el desempate sin ser azar puro)
function jitter(day, id) { let h = 2166136261; const s = day + ':' + id; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; }

/**
 * Elige las ofertas de un día. Pura (sin base de datos ni API) para poder probarla.
 * products: productInfo[], sales: {id: unidades 30 días}, seen: {id: {views, adds}},
 * past: [{day, product_id, units}] ofertas anteriores con lo que vendieron ese día
 * vote: prenda más votada (clave de GARMENTS); ocupa hasta la mitad de los lugares, con las mismas condiciones que el resto
 */
function pick({ day, cfg, products, sales, seen, past, vote }) {
  const exclude = new Set((cfg.exclude || []).map((x) => String(x && typeof x === 'object' ? x.productId : x)).filter(Boolean));
  const lastShown = {}, history = {};
  (past || []).forEach((d) => {
    const id = String(d.product_id);
    if (!lastShown[id] || d.day > lastShown[id]) lastShown[id] = d.day;
    (history[id] = history[id] || []).push(d);
  });
  const daysSince = (id) => lastShown[id] ? Math.round((Date.parse(day) - Date.parse(lastShown[id])) / 86400000) : 999;

  const totViews = Object.values(seen).reduce((a, s) => a + s.views, 0);
  const totAdds = Object.values(seen).reduce((a, s) => a + s.adds, 0);
  const storeRate = totViews ? totAdds / totViews : 0.06;
  const maxSales = Math.max(1, ...Object.values(sales));

  const skipped = [];
  const pool = [];
  for (const p of products) {
    const why = !p.price ? 'sin precio'
      : exclude.has(p.id) ? 'excluido'
      : cfg.skipOnSale && p.onSale ? 'ya tiene precio promocional'
      : Number(cfg.minPrice) > 0 && p.price < Number(cfg.minPrice) ? 'precio bajo'
      : p.stock != null && p.stock < cfg.minStock ? 'poco stock'
      : p.variants > 1 && p.variantsInStock / p.variants < cfg.minSizeShare ? 'faltan talles'
      : '';
    if (why) { skipped.push({ id: p.id, name: p.name, why }); continue; }
    // Descanso: no se descarta, queda de reserva por si no alcanzan los demás (así nunca hay un día vacío)
    const resting = daysSince(p.id) <= cfg.cooldownDays;

    const units = sales[p.id] || 0;
    const s = seen[p.id] || { views: 0, adds: 0 };
    const perDay = units / 30;
    // Días que dura el stock al ritmo actual (stock infinito = no hay que liquidar)
    const cover = p.stock == null ? 0 : p.stock / Math.max(perDay, 1 / 30);
    const overstock = p.stock == null ? 0 : clamp(Math.log(Math.max(cover, 1) / 30) / Math.log(24)); // 30 días = 0 · 2 años = 1
    // La miran pero no la agregan: el precio puede ser la traba
    const rate = s.views ? s.adds / s.views : 0;
    const gap = s.views >= 8 ? clamp(1 - rate / Math.max(storeRate, 0.01)) * clamp(s.views / 40) : 0;
    const popularity = units / maxSales;
    // Aprende de ofertas anteriores: vendió durante la oferta → suma; salió 2+ veces sin vender → resta
    const h = history[p.id] || [];
    const soldInDeals = h.reduce((a, d) => a + (Number(d.units) || 0), 0);
    const learn = h.length ? (soldInDeals > 0 ? 0.15 : h.length >= 2 ? -0.3 : -0.1) : 0.05;
    const score = 0.45 * overstock + 0.35 * gap + 0.12 * jitter(day, p.id) + learn + (p.stock != null && p.stock >= 30 ? 0.05 : 0);
    pool.push({ p, resting, rest: daysSince(p.id), units, views: s.views, adds: s.adds, rate, cover, overstock, gap, popularity, score, soldInDeals, timesShown: h.length });
  }

  const picks = [];
  const usedCat = new Set();
  const catKey = (x) => x.p.category || x.p.name.split(/\s+/)[0].toLowerCase();
  const take = (x, role, pct, reason) => { picks.push({ ...x, role, pct, reason }); usedCat.add(catKey(x)); };
  const pushPct = (x) => clamp(round5(cfg.minPct + (cfg.maxPct - cfg.minPct) * Math.pow(Math.max(x.overstock, x.gap), 1.5)), cfg.minPct, cfg.maxPct);

  // 0) La prenda más votada en el canal: primero los descansados; si no hay, los que descansaron más
  if (vote) {
    const label = (GARMENTS.find((g) => g.key === vote) || {}).label;
    pool.filter((x) => isGarment(x.p, vote))
      .sort((a, b) => a.resting - b.resting || (a.resting ? b.rest - a.rest : 0) || b.score - a.score)
      .slice(0, Math.ceil(cfg.count / 2))
      .forEach((x) => take(x, 'votada', pushPct(x), `Ganó la votación del canal (${label})`));
  }

  // 1) Gancho: uno de los más vendidos con un descuento chico, para que la sección atraiga clics
  if (cfg.hook && cfg.count >= 3) {
    const hook = pool.filter((x) => x.units >= 2 && !x.resting && !picks.some((y) => y.p.id === x.p.id)).sort((a, b) => b.units - a.units || b.score - a.score)[0];
    if (hook) take(hook, 'gancho', round5(cfg.hookPct) || cfg.hookPct, `Gancho: de los más vendidos (${hook.units} u. en 30 días)`);
  }
  // 2) El resto: los que más necesitan el empujón, uno por categoría
  const rest = pool.filter((x) => !picks.some((y) => y.p.id === x.p.id)).sort((a, b) => b.score - a.score);
  const fresh = rest.filter((x) => !x.resting);
  const reserve = rest.filter((x) => x.resting).sort((a, b) => b.rest - a.rest || b.score - a.score); // los que descansaron más
  // 1º sin repetir categoría · 2º repitiendo categoría · 3º si no alcanza, los que están descansando
  for (const [list, pass] of [[fresh, true], [fresh, false], [reserve, false]]) {
    for (const x of list) {
      if (picks.length >= cfg.count) break;
      if (picks.some((y) => y.p.id === x.p.id)) continue;
      if (pass && usedCat.has(catKey(x))) continue;
      const pct = pushPct(x);
      const reasons = [];
      if (x.overstock >= 0.35) reasons.push(x.units ? `stock para ${Math.round(x.cover)} días al ritmo actual (${x.p.stock} u., ${x.units} vendidas en 30 días)` : `${x.p.stock} u. en stock y sin ventas en 30 días`);
      if (x.gap >= 0.25) reasons.push(`la miraron ${x.views} personas y solo ${x.adds} la agregaron`);
      if (x.soldInDeals) reasons.push(`en ofertas anteriores vendió ${x.soldInDeals} u.`);
      if (!reasons.length) reasons.push(x.timesShown ? 'rotación' : 'nunca estuvo en oferta');
      if (x.resting) reasons.push(`repite (estuvo hace ${x.rest} días): no había otros que cumplan las condiciones`);
      take(x, 'empuje', pct, reasons.join(' · '));
    }
  }
  const votable = {}; // cuántos productos de cada prenda cumplen las condiciones
  GARMENTS.forEach((g) => { votable[g.key] = pool.filter((x) => isGarment(x.p, g.key)).length; });
  return { picks, skipped, storeRate, votable };
}

// Datos para elegir las ofertas de un día
async function loadInputs(store, day) {
  const [raw, orders, seen, pastRows] = await Promise.all([
    allProducts(store), paidOrders(store, 30), interest(store, 14),
    query(`SELECT day::text AS day, product_id::text AS product_id FROM flash_deals WHERE store_id=$1 AND day < $2 AND day >= $2::date - 60`, [store.id, day]).then((r) => r.rows)
  ]);
  const products = raw.map((p) => productInfo(store, p));
  const sales = {};
  const byDay = {}; // unidades por día y producto, para saber cómo le fue a cada oferta anterior
  orders.forEach((o) => {
    const d = arDay(Date.parse(o.created_at));
    (o.products || []).forEach((l) => {
      const id = String(l.product_id); const q = Number(l.quantity) || 0;
      sales[id] = (sales[id] || 0) + q;
      byDay[d + ':' + id] = (byDay[d + ':' + id] || 0) + q;
    });
  });
  const past = pastRows.map((r) => ({ ...r, units: byDay[r.day + ':' + r.product_id] || 0 }));
  return { products, sales, seen, past };
}

/* ---------------- votación del canal ---------------- */
const addDays = (day, n) => new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);
async function votes(store) {
  const { rows } = await query('SELECT day::text AS day, garment FROM flash_votes WHERE store_id=$1 AND day >= $2 ORDER BY day', [store.id, arDay()]);
  return rows.map((r) => ({ ...r, label: (GARMENTS.find((g) => g.key === r.garment) || {}).label || r.garment }));
}
// Prendas para poner en la encuesta: solo sirven las que tienen productos que puedan entrar mañana
async function voteOptions(store) {
  const day = addDays(arDay(), 1);
  const { votable } = pick({ day, cfg: cfgOf(store), ...(await loadInputs(store, day)) });
  return GARMENTS.map((g) => ({ key: g.key, label: g.label, products: votable[g.key] }));
}
// Guarda la ganadora para un día que todavía no empezó (las ofertas de hoy no se tocan). garment vacío = borrar
async function setVote(store, day, garment) {
  const today = arDay();
  day = day || addDays(today, 1);
  const bad = (m) => Object.assign(new Error(m), { status: 400 });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || isNaN(Date.parse(day)) || addDays(day, 0) !== day) throw bad('Fecha inválida');
  if (day <= today || day > addDays(today, 14)) throw bad('Elegí un día entre mañana y dentro de 14 días');
  if (!garment) { await query('DELETE FROM flash_votes WHERE store_id=$1 AND day=$2', [store.id, day]); return; }
  if (!GARMENTS.some((g) => g.key === garment)) throw bad('Prenda inválida');
  await query(`INSERT INTO flash_votes (store_id, day, garment) VALUES ($1,$2,$3)
               ON CONFLICT (store_id, day) DO UPDATE SET garment=$3, created_at=now()`, [store.id, day, garment]);
}

/* ---------------- generación diaria ---------------- */
const inflight = new Map();
async function ensureToday(store, { force = false } = {}) {
  const day = arDay();
  const key = store.id + ':' + day;
  if (!force) {
    const { rows } = await query('SELECT 1 FROM flash_deals WHERE store_id=$1 AND day=$2 LIMIT 1', [store.id, day]);
    if (rows.length) return { day, created: false };
  }
  if (inflight.has(key)) return inflight.get(key);
  const job = (async () => {
    const cfg = cfgOf(store);
    const [inputs, voted] = await Promise.all([
      loadInputs(store, day),
      query('SELECT garment FROM flash_votes WHERE store_id=$1 AND day=$2', [store.id, day]).then((r) => (r.rows[0] || {}).garment)
    ]);
    const { products } = inputs;
    const { picks, skipped } = pick({ day, cfg, ...inputs, vote: voted });
    await query('DELETE FROM flash_deals WHERE store_id=$1 AND day=$2', [store.id, day]);
    let pos = 0;
    for (const x of picks) {
      await query(
        `INSERT INTO flash_deals (store_id, day, product_id, position, pct, role, reason, score, price, name, stats)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [store.id, day, x.p.id, pos++, x.pct, x.role, x.reason, Math.round(x.score * 1000) / 1000, x.p.price, x.p.name,
          JSON.stringify({ stock: x.p.stock, units30: x.units, views14: x.views, adds14: x.adds, cover: Math.round(x.cover), category: x.p.categoryName })]);
    }
    lastRun.set(String(store.id), { at: new Date().toISOString(), day, picked: picks.length, candidates: products.length, skipped: skipped.slice(0, 80) });
    cache.delete(String(store.id));
    return { day, created: true, picked: picks.length };
  })();
  inflight.set(key, job);
  try { return await job; } finally { inflight.delete(key); }
}
const lastRun = new Map();

// Ofertas de hoy: { productId: pct } (cache corto; lo usa el carrito en cada cambio)
const cache = new Map();
async function todayMap(store) {
  const day = arDay();
  const c = cache.get(String(store.id));
  const k = JSON.stringify([cfgOf(store).minPct, cfgOf(store).maxPct, cfgOf(store).hookPct]);
  if (c && c.day === day && c.key === k && Date.now() - c.t < 60000) return c.map;
  const { rows } = await query('SELECT product_id::text AS id, pct, role FROM flash_deals WHERE store_id=$1 AND day=$2', [store.id, day]);
  const cfg = cfgOf(store);
  const map = {};
  rows.forEach((r) => { map[r.id] = effectivePct(cfg, r); });
  cache.set(String(store.id), { day, t: Date.now(), map, key: JSON.stringify([cfg.minPct, cfg.maxPct, cfg.hookPct]) });
  return map;
}

function money(n) { const v = Number(n); return isFinite(v) && v > 0 ? '$' + v.toLocaleString('es-AR', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }) : ''; }

// Lo que ve la tienda: productos de hoy con precio, precio de oferta y stock actual
const pubCache = new Map();
async function publicDeals(store) {
  const cfg = cfgOf(store);
  if (!cfg.enabled || !store.access_token) return { items: [] };
  const day = arDay();
  const c = pubCache.get(String(store.id));
  const ck = JSON.stringify(cfg);
  if (c && c.day === day && c.ck === ck && Date.now() - c.t < 5 * 60000) return c.v;
  try { await ensureToday(store); } catch (e) { console.warn('flash generar', store.id, e.message); }
  const { rows } = await query('SELECT * FROM flash_deals WHERE store_id=$1 AND day=$2 ORDER BY position', [store.id, day]);
  const items = [];
  for (const r of rows) {
    let p = null;
    try { p = await tn.get(store, `/products/${r.product_id}?fields=id,name,handle,canonical_url,images,variants,published`); } catch (e) { /* se usa lo guardado */ }
    const info = p ? productInfo(store, p) : null;
    if (p && (p.published === false || !info.variantsInStock)) continue; // se agotó o se despublicó: sale de la sección
    const price = (info && info.price) || Number(r.price);
    const pct = effectivePct(cfg, r);
    const flash = Math.round(price * (1 - pct / 100) * 100) / 100;
    items.push({
      id: String(r.product_id), name: (info && info.name) || r.name, url: (info && info.url) || '', image: (info && info.image) || '',
      pct, price: money(price), priceValue: price, flash: money(flash), flashValue: flash,
      stock: info ? info.stock : null, role: r.role
    });
  }
  const v = { day, endsAt: endOfDay(day), items };
  pubCache.set(String(store.id), { day, t: Date.now(), v, ck });
  return v;
}

// Panel: hoy con motivos, e historial con cómo le fue a cada oferta
async function adminView(store) {
  const day = arDay();
  const { rows } = await query(`SELECT day::text AS day, product_id::text AS product_id, position, pct, role, reason, score, price, name, stats, created_at
                                  FROM flash_deals WHERE store_id=$1 AND day >= $2::date - 14 ORDER BY day DESC, position`, [store.id, day]);
  let byDay = {}, avg = {};
  if (rows.some((r) => r.day !== day) && store.access_token) {
    try {
      const orders = await paidOrders(store, 16);
      orders.forEach((o) => {
        const d = arDay(Date.parse(o.created_at));
        (o.products || []).forEach((l) => {
          const k = d + ':' + l.product_id;
          const e = byDay[k] = byDay[k] || { units: 0, revenue: 0 };
          e.units += Number(l.quantity) || 0; e.revenue += (Number(l.price) || 0) * (Number(l.quantity) || 0);
        });
      });
    } catch (e) { /* sin resultados */ }
  }
  const out = rows.map((r) => {
    const s = r.stats || {};
    const res = byDay[r.day + ':' + r.product_id] || { units: 0, revenue: 0 };
    return { ...r, pct: effectivePct(cfgOf(store), r), price: Number(r.price), stats: s, units: res.units, revenue: res.revenue, avgPerDay: s.units30 != null ? Math.round(s.units30 / 30 * 10) / 10 : null };
  });
  return { day, endsAt: endOfDay(day), charging: charging(store), votes: await votes(store), garments: GARMENTS.map((g) => ({ key: g.key, label: g.label })), today: out.filter((r) => r.day === day), history: out.filter((r) => r.day !== day), lastRun: lastRun.get(String(store.id)) || null };
}

module.exports = { GARMENTS, isGarment, votes, voteOptions, setVote, DEFAULTS, cfgOf, charging, migrate, pick, ensureToday, todayMap, publicDeals, adminView, arDay };
