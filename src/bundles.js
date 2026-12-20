// Promos por cantidad ("Llevá 2 y ahorrá 10%").
// El widget muestra las opciones en la página de producto; el descuento lo cobra Tiendanube en el carrito
// usando la API de descuentos: Tiendanube nos manda el carrito en cada cambio y respondemos qué descontar.
const tn = require('./tiendanube');
const sf = require('./storefront');
const { query } = require('./db');

// Tienen que coincidir con los valores por defecto de public/widget.js
const DEFAULT_TIERS = [
  { qty: 1, pct: 0, label: 'Lleva 1', sub: '', tag: '' },
  { qty: 2, pct: 10, label: 'Lleva 2', sub: 'Ahorrá 10%', tag: 'MÁS VENDIDO' },
  { qty: 3, pct: 15, label: 'Lleva 3', sub: 'Ahorrá 15%', tag: '' }
];

function cfgOf(store) {
  return Object.assign({ enabled: false, scope: 'products', value: '', products: [], tiers: DEFAULT_TIERS, applyDiscount: false, discountText: 'Promo por cantidad' },
    (store.config || {}).bundle || {});
}

function tiersOf(cfg) {
  return (Array.isArray(cfg.tiers) ? cfg.tiers : [])
    .map((t) => ({ qty: Math.floor(Number(t.qty)), pct: Number(t.pct) }))
    .filter((t) => t.qty >= 2 && t.pct > 0 && t.pct < 100)
    .sort((a, b) => a.qty - b.qty);
}

function bestTier(tiers, qty) {
  let best = null;
  for (const t of tiers) if (qty >= t.qty) best = t;
  return best;
}

// Devuelve una función que dice si un producto entra en la promo
async function scopeTest(store, cfg) {
  const v = String(cfg.value || '').toLowerCase().trim();
  switch (cfg.scope) {
    case 'all': return () => true;
    case 'tag': {
      const tags = await sf.productTags(store);
      return (id) => (tags[id] || []).indexOf(v) > -1;
    }
    case 'keyword': {
      const names = await sf.productNames(store);
      return (id) => !!v && String(names[id] || '').toLowerCase().indexOf(v) > -1;
    }
    default: {
      const set = new Set((cfg.products || []).map((p) => String(p && typeof p === 'object' ? p.productId : p)).filter(Boolean));
      return (id) => set.has(String(id));
    }
  }
}

// Qué líneas del carrito tienen hoy nuestra promo aplicada
function linesWithPromo(body, promotionId) {
  const list = Array.isArray(body.promotions) ? body.promotions : body.promotions ? [body.promotions] : [];
  const out = new Set();
  list.forEach((p) => { if (p && String(p.id) === String(promotionId)) (p.line_items || []).forEach((l) => out.add(String(l))); });
  return out;
}

// Calcula los comandos para Tiendanube. null = no hay nada que hacer (respondemos 204)
// Usa una sola promoción para la promo por cantidad y las ofertas relámpago: cada línea lleva un solo
// descuento, el mayor de los dos, así nunca se suman entre sí.
async function evaluate(store, body) {
  const pid = store.bundle_promotion_id;
  if (!pid) return null;
  if (body.execution_tier && body.execution_tier !== 'line_item') return null;
  const cfg = cfgOf(store);
  const current = linesWithPromo(body, pid);
  const products = Array.isArray(body.products) ? body.products : [];
  const tiers = tiersOf(cfg);
  const apply = [];

  // % de oferta relámpago de hoy por producto
  const flash = require('./flash');
  let flashMap = {};
  if (flash.charging(store)) { try { flashMap = await flash.todayMap(store); } catch (e) { flashMap = {}; } }

  const bundleOn = cfg.enabled && cfg.applyDiscount && tiers.length;
  const inScope = bundleOn ? await scopeTest(store, cfg) : () => false;
  // Se suman todas las unidades del mismo producto, aunque sean de distinto talle o color
  const totals = {};
  products.forEach((p) => { if (inScope(p.product_id)) totals[p.product_id] = (totals[p.product_id] || 0) + (Number(p.quantity) || 0); });
  let usedFlash = false, usedBundle = false;
  products.forEach((p) => {
    const t = totals[p.product_id] != null ? bestTier(tiers, totals[p.product_id]) : null;
    const b = t ? t.pct : 0;
    const f = Number(flashMap[String(p.product_id)]) || 0;
    const pct = Math.max(b, f);
    if (pct > 0 && pct < 100) {
      if (f >= b) usedFlash = true; else usedBundle = true;
      apply.push({ line_item: String(p.id), discount_specs: { type: 'percentage', amount: pct.toFixed(2) } });
    }
  });

  const applied = new Set(apply.map((a) => a.line_item));
  // Solo líneas que siguen en el carrito: un comando inválido hace que Tiendanube borre todos los descuentos
  const inCart = new Set(products.map((p) => String(p.id)));
  const remove = [...current].filter((l) => !applied.has(l) && inCart.has(l));
  const commands = [];
  if (apply.length) {
    const fText = String(flash.cfgOf(store).discountText || 'Oferta relámpago');
    const bText = String(cfg.discountText || 'Promo por cantidad');
    const text = usedFlash && usedBundle ? fText + ' y ' + bText.toLowerCase() : usedFlash ? fText : bText;
    commands.push({ command: 'create_or_update_discount', specs: {
      promotion_id: pid, currency: body.currency || 'ARS',
      display_text: { 'es-ar': text.slice(0, 80) },
      line_items: apply
    } });
  }
  if (remove.length) commands.push({ command: 'remove_discount', scope: 'line_item', promotion_id: pid, line_items: remove });
  return commands.length ? { commands } : null;
}

// Registra el callback y crea la promoción en Tiendanube (una sola vez por tienda)
async function connect(store, baseUrl) {
  await tn.api(store, 'PUT', '/discounts/callbacks', { url: `${baseUrl}/discounts/callback` });
  let pid = store.bundle_promotion_id;
  if (pid) {
    const r = await tn.get(store, '/promotions');
    const list = (r && (r.data || r)) || [];
    if (!Array.isArray(list) || !list.some((p) => String(p.id) === String(pid))) pid = null;
  }
  if (!pid) {
    const r = await tn.post(store, '/promotions', {
      name: 'Promo por cantidad',
      description: 'Descuento al llevar más unidades del mismo producto',
      allocation_type: 'line_item',
      active: true,
      combines_with_quantity_discounts: true,
      combines_with_free_shipping: true,
      combines_with_cart_amount_discounts: true,
      combines_with_price_discounts: true,
      combines_with_app_discounts: false, // nunca se suma con otra app (ej. Nuby) → no hay doble descuento
      translations: [{ lang: 'es-ar', name: 'Promo por cantidad', description: 'Descuento al llevar más unidades del mismo producto' }]
    });
    pid = r && ((r.data && r.data.id) || r.id);
    if (!pid) throw new Error('Tiendanube no devolvió el id de la promoción');
    await query('UPDATE stores SET bundle_promotion_id=$2 WHERE id=$1', [store.id, String(pid)]);
  }
  return String(pid);
}

module.exports = { evaluate, connect, cfgOf, DEFAULT_TIERS };
