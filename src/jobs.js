// Tareas en segundo plano: carritos abandonados, avisos de reposición, atribución de ventas
const { query } = require('./db');
const tn = require('./tiendanube');
const msg = require('./messaging');

function cfgOf(store) { return store.config || {}; }

/* ------------------------------------------------------------------ */
/* Carritos abandonados                                                */
/* ------------------------------------------------------------------ */
async function syncAbandoned(store) {
  const cfg = cfgOf(store).abandoned || {};
  if (!cfg.enabled || !store.access_token) return { fetched: 0, sent: 0 };

  // 1) Traer checkouts abandonados recientes y guardarlos (idempotente)
  let fetched = 0;
  for (let page = 1; page <= 5; page++) {
    let list;
    try { list = await tn.get(store, `/checkouts?per_page=100&page=${page}`); }
    catch (e) { if (e.status === 404) break; throw e; }
    if (!Array.isArray(list) || !list.length) break;
    for (const c of list) {
      fetched++;
      await query(
        `INSERT INTO abandoned_carts (id, store_id, email, phone, name, total, currency, url, products, tn_created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         ON CONFLICT (store_id, id) DO UPDATE SET
           email = COALESCE(EXCLUDED.email, abandoned_carts.email),
           phone = COALESCE(EXCLUDED.phone, abandoned_carts.phone),
           name = COALESCE(EXCLUDED.name, abandoned_carts.name),
           total = EXCLUDED.total, url = EXCLUDED.url, products = EXCLUDED.products`,
        [c.id, store.id, c.contact_email || null, c.contact_phone || null, c.contact_name || null,
          Number(c.total) || null, c.currency || null, c.abandoned_checkout_url || null,
          JSON.stringify((c.products || []).map((p) => ({ name: tn.pickLang(p.name), quantity: p.quantity, price: p.price, image: p.image && (p.image.src || p.image) }))),
          c.created_at || null]
      );
    }
    if (list.length < 100) break;
  }

  // 2) Enviar mensajes a los que cumplen la demora
  const delay = Number(cfg.delayMinutes || 60);
  const maxAge = Number(cfg.maxAgeHours || 48);
  const since = cfg.enabledAt || new Date().toISOString();
  // Los carritos anteriores a la activación no se contactan nunca
  await query(`UPDATE abandoned_carts SET status='skipped', error='anterior a la activación'
               WHERE store_id=$1 AND status='pending' AND tn_created_at < $2`, [store.id, since]);
  await query(`UPDATE abandoned_carts SET status='skipped', error='demasiado antiguo'
               WHERE store_id=$1 AND status='pending' AND tn_created_at < now() - ($2 || ' hours')::interval`, [store.id, String(maxAge)]);

  const { rows } = await query(
    `SELECT * FROM abandoned_carts WHERE store_id=$1 AND status='pending'
       AND tn_created_at <= now() - ($2 || ' minutes')::interval ORDER BY tn_created_at LIMIT 50`,
    [store.id, String(delay)]
  );
  let sent = 0;
  for (const cart of rows) {
    const to = msg.normalizePhone(cart.phone, cfg.defaultCountry || '54');
    if (!to) {
      await query(`UPDATE abandoned_carts SET status='skipped', error='sin teléfono válido' WHERE store_id=$1 AND id=$2`, [store.id, cart.id]);
      continue;
    }
    // ¿Ya compró? (pedido con el mismo email/teléfono después del carrito)
    if (await alreadyBought(store, cart)) {
      await query(`UPDATE abandoned_carts SET status='skipped', error='ya compró' WHERE store_id=$1 AND id=$2`, [store.id, cart.id]);
      continue;
    }
    const products = cart.products || [];
    const vars = {
      name: (cart.name || '').split(' ')[0] || 'Hola',
      url: cart.url || '',
      product: products[0] ? products[0].name : '',
      total: cart.total != null ? Number(cart.total).toLocaleString('es-AR') : '',
      store: store.name || ''
    };
    try {
      await msg.sendWhatsAppTemplate(store.id, to, cfg.template, vars, 'abandoned_cart');
      await query(`UPDATE abandoned_carts SET status='sent', sent_at=now(), error=NULL WHERE store_id=$1 AND id=$2`, [store.id, cart.id]);
      sent++;
    } catch (e) {
      await query(`UPDATE abandoned_carts SET status='failed', error=$3 WHERE store_id=$1 AND id=$2`, [store.id, cart.id, e.message.slice(0, 300)]);
    }
  }
  return { fetched, sent };
}

async function alreadyBought(store, cart) {
  if (!cart.email) return false;
  try {
    const since = new Date(cart.tn_created_at).toISOString();
    const orders = await tn.get(store, `/orders?created_at_min=${encodeURIComponent(since)}&per_page=50&fields=id,contact_email,customer`);
    return Array.isArray(orders) && orders.some((o) => {
      const em = (o.contact_email || (o.customer && o.customer.email) || '').toLowerCase();
      return em && em === cart.email.toLowerCase();
    });
  } catch { return false; }
}

/* Atribución: un pedido nuevo que coincide con un carrito al que le escribimos */
async function handleOrderCreated(store, orderId) {
  const order = await tn.get(store, `/orders/${orderId}`);
  if (!order) return;
  const email = (order.contact_email || (order.customer && order.customer.email) || '').toLowerCase();
  const phone = msg.normalizePhone(order.contact_phone || (order.customer && order.customer.phone), '54');
  const total = Number(order.total) || null;
  if (!email && !phone) return;
  const { rows } = await query(
    `SELECT id, email, phone FROM abandoned_carts WHERE store_id=$1 AND status='sent'
       AND sent_at > now() - interval '7 days' ORDER BY sent_at DESC`, [store.id]);
  const match = rows.find((r) =>
    (email && r.email && r.email.toLowerCase() === email) ||
    (phone && r.phone && msg.normalizePhone(r.phone, '54') === phone));
  if (!match) return;
  await query(`UPDATE abandoned_carts SET status='recovered', recovered_order_id=$3, recovered_total=$4, recovered_at=now()
               WHERE store_id=$1 AND id=$2`, [store.id, match.id, order.id, total]);
}

/* ------------------------------------------------------------------ */
/* Avisos de reposición                                                */
/* ------------------------------------------------------------------ */
async function processRestockForProduct(store, productId) {
  const { rows: pending } = await query(
    'SELECT * FROM restock_requests WHERE store_id=$1 AND product_id=$2 AND notified_at IS NULL', [store.id, productId]);
  if (!pending.length) return 0;
  const variants = await tn.get(store, `/products/${productId}/variants`);
  if (!Array.isArray(variants)) return 0;
  const inStock = new Set(variants.filter((v) => v.stock == null || Number(v.stock) > 0).map((v) => String(v.id)));
  const cfg = cfgOf(store).restock || {};
  let notified = 0;

  for (const r of pending) {
    if (!inStock.has(String(r.variant_id))) continue;
    const vars = {
      product: r.product_name || 'el producto',
      variant: r.variant_label || '',
      url: r.url || (store.domain ? `https://${store.domain}` : ''),
      store: store.name || ''
    };
    const results = [];
    if (r.email && msg.emailConfigured()) {
      try {
        await msg.sendEmail(store.id, r.email,
          msg.fill(cfg.emailSubject || '¡{product} volvió a estar disponible!', vars),
          emailHtml(store, cfg, vars), 'restock');
        results.push('email ok');
      } catch (e) { results.push('email error: ' + e.message); }
    }
    if (r.phone && msg.whatsappConfigured() && cfg.whatsappTemplate && cfg.whatsappTemplate.name) {
      const to = msg.normalizePhone(r.phone, cfg.defaultCountry || '54');
      if (to) {
        try { await msg.sendWhatsAppTemplate(store.id, to, cfg.whatsappTemplate, vars, 'restock'); results.push('whatsapp ok'); }
        catch (e) { results.push('whatsapp error: ' + e.message); }
      }
    }
    if (!results.length) results.push('sin canal configurado');
    // Se marca como notificado solo si al menos un canal funcionó
    if (results.some((x) => x.endsWith('ok'))) {
      await query('UPDATE restock_requests SET notified_at=now(), result=$2 WHERE id=$1', [r.id, results.join('; ')]);
      notified++;
    } else {
      await query('UPDATE restock_requests SET result=$2 WHERE id=$1', [r.id, results.join('; ')]);
    }
  }
  return notified;
}

function emailHtml(store, cfg, vars) {
  const body = msg.fill(cfg.emailBody || 'Hola! {product} {variant} ya tiene stock de nuevo. Como hay pocas unidades, te avisamos primero.', vars)
    .replace(/[<>]/g, '');
  const color = (cfg.emailColor || '#111111').replace(/[^#0-9a-fA-F]/g, '');
  return `<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#222">
    <h2 style="margin:0 0 12px">${msg.fill('¡Volvió {product}!', vars).replace(/[<>]/g, '')}</h2>
    <p style="font-size:15px;line-height:1.5">${body}</p>
    <p style="margin:24px 0"><a href="${encodeURI(vars.url)}" style="background:${color};color:#fff;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:bold">Comprar ahora</a></p>
    <p style="font-size:12px;color:#888">${(store.name || '').replace(/[<>]/g, '')}</p></div>`;
}

async function restockSweep(store) {
  const { rows } = await query(
    'SELECT DISTINCT product_id FROM restock_requests WHERE store_id=$1 AND notified_at IS NULL LIMIT 100', [store.id]);
  let n = 0;
  for (const r of rows) {
    try { n += await processRestockForProduct(store, r.product_id); }
    catch (e) { console.warn('restock sweep', store.id, r.product_id, e.message); }
  }
  return n;
}

/* ------------------------------------------------------------------ */
/* Programador                                                         */
/* ------------------------------------------------------------------ */
let running = false;
async function tick() {
  if (running) return;
  running = true;
  try {
    const { rows: stores } = await query('SELECT * FROM stores WHERE access_token IS NOT NULL AND uninstalled_at IS NULL');
    for (const s of stores) {
      try { await syncAbandoned(s); } catch (e) { console.warn('abandoned', s.id, e.message); }
      try { await restockSweep(s); } catch (e) { console.warn('restock', s.id, e.message); }
    }
    // Limpieza: eventos de más de 13 meses
    await query("DELETE FROM events WHERE created_at < now() - interval '13 months'");
  } finally { running = false; }
}

function start() {
  const minutes = Number(process.env.JOB_INTERVAL_MINUTES || 10);
  setTimeout(tick, 15000);
  setInterval(tick, minutes * 60000);
}

module.exports = { start, tick, syncAbandoned, handleOrderCreated, processRestockForProduct, restockSweep };
