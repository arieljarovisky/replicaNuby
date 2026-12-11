// Tareas en segundo plano: carritos abandonados, avisos de reposición, atribución de ventas
const { query } = require('./db');
const tn = require('./tiendanube');
const msg = require('./messaging');
const sf = require('./storefront');

function cfgOf(store) { return store.config || {}; }

/* ------------------------------------------------------------------ */
/* Carritos abandonados                                                */
/* ------------------------------------------------------------------ */
async function syncAbandoned(store) {
  const cfg = cfgOf(store).abandoned || {};
  // Los carritos se traen siempre (para poder mandar recordatorios a mano); el envío automático solo si está activado
  if (!store.access_token) return { fetched: 0, sent: 0 };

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

  if (!cfg.enabled) return { fetched, sent: 0 };

  // 2) Enviar recordatorios a los que cumplen la demora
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
  const ch = channelsOf(cfg);
  for (const cart of rows) {
    const to = msg.normalizePhone(cart.phone, cfg.defaultCountry || '54');
    if (!(ch.whatsapp && to) && !(ch.email && cart.email)) {
      await query(`UPDATE abandoned_carts SET status='skipped', error='sin teléfono ni email' WHERE store_id=$1 AND id=$2`, [store.id, cart.id]);
      continue;
    }
    // ¿Ya compró? (pedido con el mismo email después del carrito)
    if (await alreadyBought(store, cart)) {
      await query(`UPDATE abandoned_carts SET status='skipped', error='ya compró' WHERE store_id=$1 AND id=$2`, [store.id, cart.id]);
      continue;
    }
    const r = await sendReminder(store, cart, cfg, ch);
    if (r.ok) sent++;
  }
  return { fetched, sent };
}

function channelsOf(cfg, only) {
  if (only === 'whatsapp') return { whatsapp: true, email: false };
  if (only === 'email') return { whatsapp: false, email: true };
  if (only === 'both') return { whatsapp: true, email: true };
  return { whatsapp: cfg.whatsapp !== false && msg.whatsappConfigured(), email: cfg.email !== false && msg.emailConfigured() };
}

const escH = (v) => String(v == null ? '' : v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function moneyAR(n) { const v = Number(n); return isFinite(v) && v > 0 ? '$' + v.toLocaleString('es-AR', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }) : ''; }

function cartEmail(store, cart, cfg, vars, coupon) {
  const name = escH(store.name || '');
  const intro = escH(msg.fill(cfg.emailText || 'Hola {name}, dejaste estos productos en tu carrito. Terminá tu compra antes de que se agoten.', vars)).replace(/\n/g, '<br>');
  const items = (cart.products || []).slice(0, 6).map((p) => `
    <tr><td style="padding:8px 0;width:64px">${/^https?:|^\/\//.test(p.image || '') ? `<img src="${escH(String(p.image).replace(/^\/\//, 'https://'))}" width="56" height="56" style="border-radius:8px;object-fit:cover;display:block" alt="">` : ''}</td>
    <td style="padding:8px 10px;font-size:14px">${escH(p.name)}${p.quantity > 1 ? ` <span style="color:#888">×${p.quantity}</span>` : ''}</td>
    <td style="padding:8px 0;font-size:14px;text-align:right;white-space:nowrap">${moneyAR(Number(p.price) * (Number(p.quantity) || 1))}</td></tr>`).join('');
  const code = coupon ? coupon.code : '';
  return `<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:28px;color:#222">
    <h2 style="margin:0 0 10px">${escH(msg.fill(cfg.emailTitle || '¿Te olvidaste algo?', vars))}</h2>
    <p style="font-size:15px;line-height:1.5;margin:0 0 18px">${intro}</p>
    <table style="width:100%;border-collapse:collapse;border-top:1px solid #eee;border-bottom:1px solid #eee">${items}</table>
    ${cart.total ? `<p style="text-align:right;font-size:16px;margin:12px 0 0"><b>Total: ${moneyAR(cart.total)}</b></p>` : ''}
    ${code ? `<div style="margin:22px 0 0;text-align:center;background:#f6f6f6;border-radius:12px;padding:18px">
      <p style="font-size:16px;margin:0 0 10px">${coupon.pct ? `Te regalamos un <b>${coupon.pct}% OFF</b> para terminar tu compra` : 'Usá este código y llevátelo con descuento'}</p>
      <div style="display:inline-block;border:2px dashed #222;border-radius:10px;padding:10px 20px;font-size:20px;font-weight:bold;letter-spacing:2px;background:#fff">${escH(code)}</div>
      ${vars.expires ? `<p style="font-size:12px;color:#777;margin:10px 0 0">Válido hasta el ${escH(vars.expires)} · un solo uso</p>` : ''}</div>` : ''}
    ${vars.url ? `<p style="text-align:center;margin:26px 0"><a href="${escH(vars.url)}" style="background:#222;color:#fff;padding:14px 26px;border-radius:8px;text-decoration:none;font-weight:bold;font-size:15px">${escH(cfg.emailButton || 'Terminar mi compra')}</a></p>` : ''}
    <p style="font-size:12px;color:#888;text-align:center">${name}</p></div>`;
}

// Descuento según el monto del carrito: la escala más alta que alcance
function tierFor(cfg, total) {
  const tiers = (Array.isArray(cfg.discountTiers) ? cfg.discountTiers : [])
    .map((t) => ({ min: Number(t.min) || 0, pct: Number(t.pct) || 0 }))
    .filter((t) => t.pct > 0 && t.pct < 100).sort((a, b) => a.min - b.min);
  let best = null;
  for (const t of tiers) if ((Number(total) || 0) >= t.min) best = t;
  return best;
}

// Cupón único por carrito (se crea una sola vez y se reusa si se reenvía)
async function couponFor(store, cart, cfg) {
  if (!cfg.autoCoupon) return cfg.couponCode ? { code: String(cfg.couponCode).trim(), pct: null, expires: null } : null;
  if (cart.coupon_code) return { code: cart.coupon_code, pct: cart.coupon_pct != null ? Number(cart.coupon_pct) : null, expires: cart.coupon_expires };
  const t = tierFor(cfg, cart.total);
  if (!t) return null;
  const c = await sf.createCoupon(store, { type: 'percentage', value: t.pct }, { prefix: cfg.couponPrefix || 'VOLVE', days: cfg.couponDays || 3 });
  await query('UPDATE abandoned_carts SET coupon_code=$3, coupon_pct=$4, coupon_expires=$5 WHERE store_id=$1 AND id=$2', [store.id, cart.id, c.code, t.pct, c.expires]);
  return { code: c.code, pct: t.pct, expires: c.expires };
}

// Con cupón se usa la plantilla que lo incluye (si está cargada); si no, la común
function waTemplateFor(cfg, coupon) {
  const base = cfg.template || { name: 'carrito_abandonado', language: 'es_AR', params: ['{name}', '{url}'] };
  const ct = cfg.couponTemplate;
  return coupon && coupon.code && ct && ct.name ? ct : base;
}
function waText(tpl, vars) {
  const params = (tpl.params || []).map((p) => msg.fill(p, vars));
  if (tpl.previewText) return String(tpl.previewText).replace(/\{\{(\d+)\}\}/g, (_, n) => params[Number(n) - 1] != null ? params[Number(n) - 1] : '');
  return `[Plantilla ${tpl.name}] ` + params.join(' · ');
}

// Link que abre el carrito con el cupón ya aplicado (función de Tiendanube: /discount/CODIGO?redirect_to=...)
function couponLink(store, cart, coupon) {
  const base = tn.storeUrl(store);
  if (!coupon || !coupon.code || !base) return cart.url || base;
  let to = '/';
  try { const u = new URL(cart.url); to = u.pathname + u.search; } catch (e) { /* sin link del carrito: va al inicio */ }
  return `${base}/discount/${encodeURIComponent(coupon.code)}?redirect_to=${encodeURIComponent(to)}`;
}

function reminderVars(store, cart, cfg, coupon) {
  const products = cart.products || [];
  const withCoupon = coupon && coupon.code && !coupon.sample && cfg.couponInLink !== false;
  return {
    cartUrl: cart.url || '',
    name: (function (n) { n = String(n || '').trim().split(/\s+/)[0] || ''; return n ? n.charAt(0).toLocaleUpperCase('es') + n.slice(1).toLocaleLowerCase('es') : 'Hola'; })(cart.name),
    url: withCoupon ? couponLink(store, cart, coupon) : (coupon && coupon.sample && cfg.couponInLink !== false ? couponLink(store, cart, coupon) : cart.url || ''),
    product: products[0] ? products[0].name : '',
    total: cart.total != null ? Number(cart.total).toLocaleString('es-AR') : '',
    store: store.name || '',
    code: coupon ? coupon.code : '',
    discount: coupon && coupon.pct ? coupon.pct + '%' : '',
    expires: coupon && coupon.expires ? new Date(coupon.expires).toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' }) : ''
  };
}

// Vista previa: arma el email y el WhatsApp tal cual saldrían, sin crear cupones ni enviar nada
async function previewReminder(store, cart, cfg) {
  let coupon = null;
  if (cfg.autoCoupon) {
    if (cart.coupon_code) coupon = { code: cart.coupon_code, pct: cart.coupon_pct != null ? Number(cart.coupon_pct) : null, expires: cart.coupon_expires, real: true };
    else {
      const t = tierFor(cfg, cart.total);
      if (t) coupon = { code: String(cfg.couponPrefix || 'VOLVE').toUpperCase() + 'XXXXXX', pct: t.pct, expires: new Date(Date.now() + (Number(cfg.couponDays) || 3) * 86400000), sample: true };
    }
  } else if (cfg.couponCode) coupon = { code: String(cfg.couponCode).trim(), pct: null, expires: null };
  const vars = reminderVars(store, cart, cfg, coupon);
  const tpl = waTemplateFor(cfg, coupon);
  const params = (tpl.params || []).map((p) => msg.fill(p, vars));
  const wa = { to: msg.normalizePhone(cart.phone, cfg.defaultCountry || '54'), template: tpl.name, params, text: null, status: null, error: null };
  try {
    const t = await msg.getTemplate(tpl.name, tpl.language || 'es_AR');
    wa.status = t.status;
    const fillT = (txt) => String(txt || '').replace(/\{\{(\d+)\}\}/g, (_, n) => params[Number(n) - 1] != null ? params[Number(n) - 1] : `{{${n}}}`);
    const body = t.components.find((c) => c.type === 'BODY');
    const header = t.components.find((c) => c.type === 'HEADER' && c.format === 'TEXT');
    const footer = t.components.find((c) => c.type === 'FOOTER');
    wa.text = (header ? '*' + fillT(header.text) + '*\n' : '') + fillT(body && body.text);
    wa.footer = footer ? footer.text : '';
    wa.buttons = ((t.components.find((c) => c.type === 'BUTTONS') || {}).buttons || []).map((b) => b.text);
  } catch (e) {
    // Sin permiso para leer la plantilla en Meta: usamos el texto que está cargado en el panel
    if (tpl.previewText) {
      wa.text = String(tpl.previewText).replace(/\{\{(\d+)\}\}/g, (_, n) => params[Number(n) - 1] != null ? params[Number(n) - 1] : `{{${n}}}`);
      wa.footer = store.name || '';
      wa.fromPanel = true;
    } else wa.error = e.message;
  }
  return {
    cart: { id: cart.id, name: cart.name, total: cart.total },
    coupon,
    email: { to: cart.email || null, subject: msg.fill(cfg.emailSubject || '¿Te olvidaste algo en tu carrito, {name}?', vars), html: cartEmail(store, cart, cfg, vars, coupon) },
    whatsapp: wa
  };
}

async function previewFor(store, cartId, cfgOverride) {
  const cfg = Object.assign({}, cfgOf(store).abandoned || {}, cfgOverride || {});
  let cart = null;
  if (cartId) cart = (await query('SELECT * FROM abandoned_carts WHERE store_id=$1 AND id=$2', [store.id, cartId])).rows[0];
  if (!cart) cart = (await query(`SELECT * FROM abandoned_carts WHERE store_id=$1 AND status<>'recovered' ORDER BY tn_created_at DESC NULLS LAST LIMIT 1`, [store.id])).rows[0];
  if (!cart) cart = { id: 0, name: 'Laura Gómez', email: 'cliente@ejemplo.com', phone: '1155555555', total: 61075.8, url: tn.storeUrl(store), products: [{ name: 'Producto de ejemplo', quantity: 2, price: 30537.9, image: '' }] };
  return previewReminder(store, cart, cfg);
}

// Manda el recordatorio por los canales indicados y deja registrado el resultado
async function sendReminder(store, cart, cfg, ch) {
  let coupon = null, couponErr = null;
  try { coupon = await couponFor(store, cart, cfg); } catch (e) { couponErr = 'Cupón: ' + e.message; }
  const vars = reminderVars(store, cart, cfg, coupon);
  const via = [], errors = couponErr ? [couponErr] : [];
  const to = msg.normalizePhone(cart.phone, cfg.defaultCountry || '54');
  if (ch.whatsapp) {
    if (!to) errors.push('WhatsApp: sin teléfono válido');
    else {
      let tpl = waTemplateFor(cfg, coupon);
      const base = cfg.template || { name: 'carrito_abandonado', language: 'es_AR', params: ['{name}', '{url}'] };
      try {
        try { await msg.sendWhatsAppTemplate(store.id, to, tpl, vars, 'abandoned_cart'); }
        catch (e) {
          if (tpl === base) throw e;
          // La plantilla con cupón falló (ej. todavía no aprobada): mandamos la común
          errors.push('WhatsApp con cupón: ' + e.message + ' (se mandó la plantilla común)');
          tpl = base;
          await msg.sendWhatsAppTemplate(store.id, to, tpl, vars, 'abandoned_cart');
        }
        via.push('whatsapp');
        msg.logToBot(to, cart.name || '', waText(tpl, vars), 'carrito_abandonado').catch(() => {});
      } catch (e) { errors.push('WhatsApp: ' + e.message); }
    }
  }
  if (ch.email) {
    if (!cart.email) errors.push('Email: sin email');
    else {
      try { await msg.sendEmail(store.id, cart.email, msg.fill(cfg.emailSubject || '¿Te olvidaste algo en tu carrito, {name}?', vars), cartEmail(store, cart, cfg, vars, coupon), 'abandoned_cart'); via.push('email'); }
      catch (e) { errors.push('Email: ' + e.message); }
    }
  }
  const err = errors.length ? errors.join(' · ').slice(0, 300) : null;
  if (via.length) {
    await query(`UPDATE abandoned_carts SET status=CASE WHEN status='recovered' THEN status ELSE 'sent' END, sent_at=now(), error=$3,
                 sent_via=$4, reminders=reminders+1 WHERE store_id=$1 AND id=$2`, [store.id, cart.id, err, via.join(',')]);
  } else {
    await query(`UPDATE abandoned_carts SET status=CASE WHEN status IN ('sent','recovered') THEN status ELSE 'failed' END, error=$3
                 WHERE store_id=$1 AND id=$2`, [store.id, cart.id, err || 'sin canales para enviar']);
  }
  return { ok: via.length > 0, via, error: err };
}

// Envío manual desde el panel (no importa la demora ni la antigüedad del carrito)
async function remindNow(store, cartId, only) {
  const cfg = cfgOf(store).abandoned || {};
  const { rows } = await query('SELECT * FROM abandoned_carts WHERE store_id=$1 AND id=$2', [store.id, cartId]);
  const cart = rows[0];
  if (!cart) throw Object.assign(new Error('Carrito no encontrado'), { status: 404 });
  if (cart.status === 'recovered') throw new Error('Este carrito ya se recuperó: el cliente compró.');
  if (await alreadyBought(store, cart)) {
    await query(`UPDATE abandoned_carts SET status='skipped', error='ya compró' WHERE store_id=$1 AND id=$2`, [store.id, cart.id]);
    throw new Error('Este cliente ya compró después de dejar el carrito.');
  }
  const ch = channelsOf(cfg, only);
  // Con "ambos", si al cliente le falta el teléfono o el email se manda por el canal que sí tiene
  if (only === 'both') { ch.whatsapp = !!msg.normalizePhone(cart.phone, cfg.defaultCountry || '54'); ch.email = !!cart.email; }
  const r = await sendReminder(store, cart, cfg, ch);
  if (!r.ok) throw new Error(r.error || 'No se pudo enviar');
  return r;
}

// Envío masivo: uno por uno, para no saturar WhatsApp ni el correo
async function remindMany(store, ids, only) {
  const results = [];
  for (const id of ids) {
    try { const r = await remindNow(store, id, only); results.push({ id, ok: true, via: r.via, error: r.error }); }
    catch (e) { results.push({ id, ok: false, error: e.message }); }
  }
  return results;
}

async function alreadyBought(store, cart) {
  if (!cart.email) return false;
  try {
    const since = new Date(cart.tn_created_at).toISOString();
    const orders = await tn.get(store, `/orders?created_at_min=${encodeURIComponent(since)}&q=${encodeURIComponent(cart.email)}&per_page=50&fields=id,contact_email,customer,payment_status,status`);
    // Solo cuenta como "ya compró" si el pedido está pagado: un pedido pendiente de pago igual recibe el recordatorio
    return Array.isArray(orders) && orders.some((o) => {
      const em = (o.contact_email || (o.customer && o.customer.email) || '').toLowerCase();
      const paid = ['paid', 'authorized'].indexOf(String(o.payment_status || '').toLowerCase()) > -1 && o.status !== 'cancelled';
      return em && em === cart.email.toLowerCase() && paid;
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
      url: r.url || tn.storeUrl(store),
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

module.exports = { start, tick, syncAbandoned, remindNow, remindMany, previewFor, handleOrderCreated, processRestockForProduct, restockSweep };
