// API pública que usan los widgets en la tienda: premios y cupones, datos en vivo, productos
const crypto = require('crypto');
const { query } = require('./db');
const tn = require('./tiendanube');
const msg = require('./messaging');

// Deben coincidir con los valores por defecto de public/widget.js
const DEFAULT_PRIZES = [
  { label: '10% OFF', type: 'percentage', value: 10, weight: 50 },
  { label: '15% OFF', type: 'percentage', value: 15, weight: 25 },
  { label: 'Envío gratis', type: 'shipping', value: 0, weight: 15 },
  { label: '20% OFF', type: 'percentage', value: 20, weight: 10 }
];
const DEFAULT_MODE = 'scratch';

function popupCfg(store) { return ((store.config || {}).popup) || {}; }

function pickIndex(prizes) {
  const total = prizes.reduce((a, p) => a + (Number(p.weight) || 0), 0);
  if (total <= 0) return 0;
  let r = crypto.randomInt(0, 1000000) / 1000000 * total;
  for (let i = 0; i < prizes.length; i++) { r -= Number(prizes[i].weight) || 0; if (r < 0) return i; }
  return prizes.length - 1;
}

function arDate(offsetDays = 0) {
  const d = new Date(Date.now() - 3 * 3600000 + offsetDays * 86400000);
  return d.toISOString().slice(0, 10);
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function randomCode(prefix) {
  let s = '';
  for (let i = 0; i < 6; i++) s += CODE_CHARS[crypto.randomInt(0, CODE_CHARS.length)];
  return prefix + s;
}

/** Crea un cupón único de un solo uso en Tiendanube para un premio. */
async function createCoupon(store, prize, cc = {}) {
  const prefix = String(cc.prefix || 'REGALO').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12) || 'REGALO';
  const type = ['percentage', 'absolute', 'shipping'].includes(prize.type) ? prize.type : 'percentage';
  const value = Number(prize.value) || 0;
  if (type !== 'shipping' && value <= 0) throw new Error('El premio no tiene valor');
  if (type === 'percentage' && value > 100) throw new Error('Porcentaje inválido');
  const days = Math.min(365, Math.max(1, Number(cc.days) || 7));
  const endDate = arDate(days);
  for (let attempt = 0; attempt < 3; attempt++) {
    const code = randomCode(prefix);
    const body = {
      code, type, max_uses: 1,
      start_date: arDate(0), end_date: endDate,
      first_consumer_purchase: !!cc.firstPurchase,
      combines_with_other_discounts: !!cc.combine,
      includes_shipping: false
    };
    if (type !== 'shipping') body.value = value.toFixed(2);
    if (Number(cc.minPrice) > 0) body.min_price = Number(cc.minPrice);
    try {
      const res = await tn.post(store, '/coupons', body);
      return { code, id: res && res.id, expires: endDate + 'T23:59:59-03:00' };
    } catch (e) {
      if (e.status === 422 && /code/i.test(e.message) && attempt < 2) continue;
      throw e;
    }
  }
  throw new Error('No se pudo crear el cupón');
}

function couponEmail(store, label, code, expires, note) {
  const name = String(store.name || '').replace(/[<>]/g, '');
  const domain = tn.storeUrl(store);
  const exp = expires ? new Date(expires).toLocaleDateString('es-AR') : '';
  return `<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:28px;color:#222;text-align:center">
    <h2 style="margin:0 0 8px">¡Ganaste ${String(label).replace(/[<>]/g, '')}!</h2>
    ${note ? `<p style="font-size:16px;font-weight:bold;margin:0 0 10px">${String(note).replace(/[<>]/g, '')}</p>` : ''}
    <p style="font-size:15px;margin:0 0 18px">Usá este código al finalizar tu compra${exp ? ` antes del ${exp}` : ''}:</p>
    <div style="display:inline-block;border:2px dashed #222;border-radius:10px;padding:12px 22px;font-size:22px;font-weight:bold;letter-spacing:2px">${code}</div>
    ${domain ? `<p style="margin:24px 0"><a href="${domain}" style="background:#222;color:#fff;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:bold">Ir a la tienda</a></p>` : ''}
    <p style="font-size:12px;color:#888">${name} · Cupón de un solo uso</p></div>`;
}

/**
 * Registra el lead, decide el premio en el servidor y genera el cupón.
 * Un email solo puede participar una vez: si repite, recibe el mismo premio.
 */
// Raspá primero: el premio se decide acá y viaja firmado hasta que dejan el email
const PRIZE_SECRET = process.env.SESSION_SECRET || crypto.createHash('sha256').update('nb:' + (process.env.ADMIN_PASSWORD || '')).digest('hex');
const tokSig = (base) => crypto.createHmac('sha256', PRIZE_SECRET).update('prize:' + base).digest('hex').slice(0, 32);
function prizeToken(storeId, variant, index) {
  const base = `${storeId}.${variant}.${index}.${Date.now() + 7 * 86400000}`;
  return `${base}.${tokSig(base)}`;
}
function readPrizeToken(store, t) {
  const parts = String(t || '').split('.');
  if (parts.length !== 5) return null;
  const base = parts.slice(0, 4).join('.'), sig = parts[4];
  const good = tokSig(base);
  if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return null;
  if (parts[0] !== String(store.id) || Number(parts[3]) < Date.now()) return null;
  return { variant: parts[1] === 'B' ? 'B' : 'A', index: Number(parts[2]) };
}
function popupSetup(store, wantVariant) {
  const cfg = popupCfg(store);
  const variant = wantVariant === 'B' && cfg.ab && cfg.ab.enabled ? 'B' : 'A';
  let mode = variant === 'B' ? (cfg.ab.mode || cfg.mode || DEFAULT_MODE) : (cfg.mode || DEFAULT_MODE);
  const prizes = (Array.isArray(cfg.prizes) ? cfg.prizes : DEFAULT_PRIZES).filter((p) => p && p.label);
  if (mode === 'wheel' && prizes.length < 2) mode = 'coupon';
  return { cfg, variant, mode, prizes };
}
function scratchPrize(store, b) {
  const { variant, prizes } = popupSetup(store, b && b.variant);
  if (!prizes.length) throw new Error('No hay premios configurados');
  const index = pickIndex(prizes);
  return { index, label: prizes[index].label, note: prizes[index].note || '', none: prizes[index].type === 'none', token: prizeToken(store.id, variant, index) };
}

async function handleLead(store, b) {
  const email = String(b.email || '').trim().toLowerCase().slice(0, 200);
  const prev = await query('SELECT * FROM leads WHERE store_id=$1 AND email=$2', [store.id, email]);
  if (prev.rows[0] && prev.rows[0].prize_index != null) {
    const r = prev.rows[0];
    return { index: r.prize_index, label: r.prize, code: r.code, expires: r.expires_at, none: !r.code && r.prize_none, repeat: true };
  }

  const tok = readPrizeToken(store, b.token); // premio que ya rasparon antes de dejar el email
  const { cfg, variant, mode, prizes } = popupSetup(store, tok ? tok.variant : b.variant);
  if (!prizes.length) throw new Error('No hay premios configurados');
  const index = tok && tok.index >= 0 && tok.index < prizes.length ? tok.index : mode === 'coupon' ? 0 : pickIndex(prizes);
  const prize = prizes[index];
  const none = prize.type === 'none';

  let code = null, couponId = null, expires = null, couponError = null;
  if (!none) {
    const cc = cfg.coupon || {};
    if (cc.auto !== false && store.access_token) {
      try { const c = await createCoupon(store, prize, cc); code = c.code; couponId = c.id; expires = c.expires; }
      catch (e) { couponError = e.message; console.warn('cupón', store.id, e.message); }
    }
    if (!code && prize.code) code = String(prize.code).trim().slice(0, 60) || null;
  }

  const clean = (v, n) => (v == null ? null : String(v).trim().slice(0, n) || null);
  await query(
    `INSERT INTO leads (store_id, email, name, phone, prize, code, page, variant, mode, prize_index, prize_none, coupon_id, expires_at, coupon_error)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
     ON CONFLICT (store_id, email) DO UPDATE SET prize=EXCLUDED.prize, code=EXCLUDED.code, variant=EXCLUDED.variant, mode=EXCLUDED.mode,
       prize_index=EXCLUDED.prize_index, prize_none=EXCLUDED.prize_none, coupon_id=EXCLUDED.coupon_id, expires_at=EXCLUDED.expires_at,
       coupon_error=EXCLUDED.coupon_error, name=COALESCE(EXCLUDED.name, leads.name), phone=COALESCE(EXCLUDED.phone, leads.phone)`,
    [store.id, email, clean(b.name, 100), clean(b.phone, 40), prize.label, code, clean(b.page, 500), variant, mode, index, none, couponId, expires, couponError]
  );

  if (code && msg.emailConfigured()) {
    msg.sendEmail(store.id, email, `Tu código de ${prize.note || prize.label}`, couponEmail(store, prize.label, code, expires, prize.note), 'coupon').catch(() => {});
  }
  const hook = cfg.forwardWebhook;
  if (hook && /^https:\/\//.test(hook)) {
    fetch(hook, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, name: b.name || '', phone: b.phone || '', prize: prize.label, code, store: store.id, date: new Date().toISOString() }) }).catch(() => {});
  }
  return { index, label: prize.label, note: prize.note || '', code, expires, none };
}

/* ---------- caches simples en memoria ---------- */
const caches = new Map();
async function cached(key, ttlMs, fn) {
  const c = caches.get(key);
  if (c && Date.now() - c.t < ttlMs) return c.v;
  const v = await fn();
  caches.set(key, { v, t: Date.now() });
  return v;
}
setInterval(() => { const now = Date.now(); for (const [k, c] of caches) if (now - c.t > 3 * 3600000) caches.delete(k); }, 600000).unref();

async function liveViewers(store, productId) {
  if (!/^\d{1,15}$/.test(String(productId))) return 0;
  return cached(`live:${store.id}:${productId}`, 30000, async () => {
    const { rows } = await query(
      `SELECT count(DISTINCT visitor)::int AS n FROM events
       WHERE store_id=$1 AND type='pageview' AND meta->>'product'=$2 AND created_at > now() - interval '10 minutes'`,
      [store.id, String(productId)]);
    return rows[0].n;
  });
}

function money(n) {
  const v = Number(n);
  if (!isFinite(v) || v <= 0) return '';
  return '$' + v.toLocaleString('es-AR', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
}

async function recentSales(store) {
  if (!store.access_token) return [];
  return cached(`sales:${store.id}`, 10 * 60000, async () => {
    const since = new Date(Date.now() - 72 * 3600000).toISOString();
    const orders = await tn.get(store, `/orders?per_page=30&payment_status=paid&created_at_min=${encodeURIComponent(since)}&fields=id,created_at,customer,contact_name,shipping_address,billing_city,products`);
    return (Array.isArray(orders) ? orders : []).map((o) => {
      const p = (o.products || [])[0] || {};
      const full = (o.customer && o.customer.name) || o.contact_name || '';
      return {
        name: String(full).trim().split(/\s+/)[0] || 'Alguien',
        city: (o.shipping_address && (o.shipping_address.city || o.shipping_address.province)) || o.billing_city || '',
        product: tn.pickLang(p.name),
        image: (p.image && (p.image.src || p.image)) || '',
        productId: p.product_id ? String(p.product_id) : '',
        created_at: o.created_at
      };
    }).filter((x) => x.product).slice(0, 15);
  }).then(async (list) => {
    // Link al producto para que el aviso lleve a la página del producto al tocarlo
    let info = {};
    const ids = [...new Set(list.map((x) => x.productId).filter(Boolean))];
    try { if (ids.length) info = await products(store, ids); } catch (e) {}
    return list.map((x) => ({ ...x, url: (info[x.productId] && info[x.productId].url) || '', minutesAgo: Math.max(1, Math.round((Date.now() - new Date(x.created_at)) / 60000)) }));
  });
}

async function products(store, ids) {
  if (!store.access_token) return {};
  const out = {};
  for (const id of ids.slice(0, 15)) {
    try {
      out[id] = await cached(`prod:${store.id}:${id}`, 30 * 60000, async () => {
        const p = await tn.get(store, `/products/${id}`);
        if (!p) return null;
        const v = (p.variants || [])[0] || {};
        const price = Number(v.promotional_price) || Number(v.price);
        const cmp = Number(v.compare_at_price) || (v.promotional_price ? Number(v.price) : 0);
        return {
          name: tn.pickLang(p.name), price: money(price), priceValue: price || 0, compare: cmp > price ? money(cmp) : '',
          image: (p.images && p.images[0] && p.images[0].src) || '',
          url: p.canonical_url || (tn.storeUrl(store) ? `${tn.storeUrl(store)}/productos/${tn.pickLang(p.handle)}/` : '')
        };
      });
    } catch (e) { out[id] = null; }
  }
  return out;
}

async function productTags(store) {
  if (!store.access_token) return {};
  return cached(`tags:${store.id}`, 60 * 60000, async () => {
    const map = {};
    for (let page = 1; page <= 10; page++) {
      let list;
      try { list = await tn.get(store, `/products?per_page=200&page=${page}&fields=id,tags`); } catch (e) { break; }
      if (!Array.isArray(list) || !list.length) break;
      list.forEach((p) => {
        const t = String(p.tags || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
        if (t.length) map[p.id] = t;
      });
      if (list.length < 200) break;
    }
    return map;
  });
}

async function productNames(store) {
  if (!store.access_token) return {};
  return cached(`names:${store.id}`, 60 * 60000, async () => {
    const map = {};
    for (let page = 1; page <= 10; page++) {
      let list;
      try { list = await tn.get(store, `/products?per_page=200&page=${page}&fields=id,name`); } catch (e) { break; }
      if (!Array.isArray(list) || !list.length) break;
      list.forEach((p) => { map[p.id] = tn.pickLang(p.name); });
      if (list.length < 200) break;
    }
    return map;
  });
}

// Categorías de cada producto: { productId: [categoryId, …] }
async function productCategories(store) {
  if (!store.access_token) return {};
  return cached(`pcats:${store.id}`, 60 * 60000, async () => {
    const map = {};
    for (let page = 1; page <= 10; page++) {
      let list;
      try { list = await tn.get(store, `/products?per_page=200&page=${page}&fields=id,categories`); } catch (e) { break; }
      if (!Array.isArray(list) || !list.length) break;
      list.forEach((p) => { map[p.id] = (p.categories || []).map((c) => String(c.id)); });
      if (list.length < 200) break;
    }
    return map;
  });
}

// Lista de categorías con su ruta completa ("Damas > Bombachas")
async function categories(store) {
  if (!store.access_token) return [];
  return cached(`cats:${store.id}`, 60 * 60000, async () => {
    const all = [];
    for (let page = 1; page <= 5; page++) {
      let list;
      try { list = await tn.get(store, `/categories?per_page=200&page=${page}&fields=id,name,parent`); } catch (e) { break; }
      if (!Array.isArray(list) || !list.length) break;
      all.push(...list);
      if (list.length < 200) break;
    }
    const byId = {}; all.forEach((c) => { byId[c.id] = c; });
    const path = (c, d = 0) => (c.parent && byId[c.parent] && d < 5 ? path(byId[c.parent], d + 1) + ' > ' : '') + tn.pickLang(c.name);
    return all.map((c) => ({ id: String(c.id), name: path(c) })).sort((a, b) => a.name.localeCompare(b.name, 'es'));
  });
}

// Productos para completar el envío gratis: publicados, con stock y por debajo del monto
async function upsell(store) {
  if (!store.access_token) return [];
  const goal = Number((((store.config || {}).freeShip) || {}).threshold) || 0;
  return cached(`upsell:${store.id}`, 30 * 60000, async () => {
    const out = [];
    for (let page = 1; page <= 10; page++) {
      let list;
      try { list = await tn.get(store, `/products?per_page=200&page=${page}&published=true&fields=id,name,handle,canonical_url,images,variants,published`); } catch (e) { break; }
      if (!Array.isArray(list) || !list.length) break;
      list.forEach((p) => {
        if (p.published === false) return;
        const vs = (p.variants || []).filter((v) => v.stock == null || Number(v.stock) > 0);
        if (!vs.length) return;
        const prices = vs.map((v) => Number(v.promotional_price) || Number(v.price)).filter((n) => n > 0);
        if (!prices.length) return;
        const price = Math.min(...prices);
        if (goal && price >= goal) return;
        out.push({
          id: String(p.id), name: tn.pickLang(p.name), price: money(price), priceValue: price,
          image: (p.images && p.images[0] && p.images[0].src) || '',
          url: p.canonical_url || (tn.storeUrl(store) ? `${tn.storeUrl(store)}/productos/${tn.pickLang(p.handle)}/` : '')
        });
      });
      if (list.length < 200) break;
    }
    return out;
  });
}

module.exports = { upsell, handleLead, scratchPrize, createCoupon, liveViewers, recentSales, products, productTags, productNames, productCategories, categories, DEFAULT_PRIZES };
