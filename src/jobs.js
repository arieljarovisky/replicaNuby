// Tareas en segundo plano: carritos abandonados, avisos de reposición, atribución de ventas
const { query } = require('./db');
const tn = require('./tiendanube');
const msg = require('./messaging');
const sf = require('./storefront');

function cfgOf(store) { return store.config || {}; }

/* ------------------------------------------------------------------ */
/* Controles antes de cualquier recordatorio automático                */
/* ------------------------------------------------------------------ */
const HOUR = 3600000;
// Horario de los envíos automáticos (hora de Argentina). Lo que cae afuera queda pendiente y sale cuando abre.
function inSendWindow(cfg, now = Date.now()) {
  if (cfg.quietHours === false) return true;
  const num = (v, def) => (v == null || v === '' || !Number.isFinite(Number(v)) ? def : Number(v));
  const from = num(cfg.sendFrom, 9), to = num(cfg.sendTo, 21);
  const h = new Date(now - 3 * HOUR).getUTCHours();
  return from <= to ? h >= from && h < to : h >= from || h < to;
}
// Pedidos de la tienda desde una fecha. Si Tiendanube falla, tira error: ante la duda no se manda.
async function ordersSince(store, sinceMs) {
  const out = [];
  for (let page = 1; page <= 10; page++) {
    const list = await tn.get(store, `/orders?created_at_min=${encodeURIComponent(new Date(sinceMs).toISOString())}&per_page=200&page=${page}&fields=id,number,contact_email,contact_phone,customer,payment_status,status,created_at`);
    if (!Array.isArray(list) || !list.length) break;
    out.push(...list);
    if (list.length < 200) break;
  }
  return out;
}
// Mismo cliente: por email o por teléfono (mucha gente cambia o escribe mal uno de los dos)
function sameCustomer(o, row, country) {
  const c = o.customer || {}, low = (x) => String(x || '').trim().toLowerCase();
  if (row.email && [o.contact_email, c.email].some((e) => low(e) === low(row.email))) return true;
  const ph = msg.normalizePhone(row.phone, country);
  return !!ph && [o.contact_phone, c.phone].some((p) => msg.normalizePhone(p, country) === ph);
}
const ms = (d) => new Date(d).getTime();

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
  if (!rows.length || !inSendWindow(cfg)) return { fetched, sent: 0, waiting: rows.length };
  // Se mira también el día anterior al carrito: si acaba de comprar, no se le ofrece un descuento para "terminar" la compra
  const orders = await ordersSince(store, ms(rows[0].tn_created_at) - 24 * HOUR);
  let sent = 0;
  const ch = channelsOf(cfg);
  for (const cart of rows) {
    const to = msg.normalizePhone(cart.phone, cfg.defaultCountry || '54');
    if ((to && await msg.isBlocked(store.id, to, 'abandoned_cart')) || (cart.email && await msg.isBlocked(store.id, cart.email, 'abandoned_cart'))) {
      await query(`UPDATE abandoned_carts SET status='skipped', error='contacto bloqueado' WHERE store_id=$1 AND id=$2`, [store.id, cart.id]);
      continue;
    }
    if (!(ch.whatsapp && to) && !(ch.email && cart.email)) {
      await query(`UPDATE abandoned_carts SET status='skipped', error='sin teléfono ni email' WHERE store_id=$1 AND id=$2`, [store.id, cart.id]);
      continue;
    }
    // ¿Ya compró? (pedido con el mismo email o teléfono, desde 24 h antes del carrito)
    const from = ms(cart.tn_created_at) - 24 * HOUR;
    const after = orders.filter((o) => o.status !== 'cancelled' && ms(o.created_at) >= from && sameCustomer(o, cart, cfg.defaultCountry || '54'));
    if (after.some(isPaid)) {
      await query(`UPDATE abandoned_carts SET status='skipped', error='ya compró' WHERE store_id=$1 AND id=$2`, [store.id, cart.id]);
      continue;
    }
    // Hizo un pedido pero no lo pagó: no le recordamos el carrito viejo, le llega el recordatorio de pago pendiente
    const unpaid = after.find((o) => String(o.payment_status || '').toLowerCase() === 'pending');
    if (unpaid && (cfg.pendingPay || {}).enabled) {
      await query(`UPDATE abandoned_carts SET status='skipped', error=$3 WHERE store_id=$1 AND id=$2`,
        [store.id, cart.id, 'tiene el pedido #' + (unpaid.number || unpaid.id) + ' pendiente de pago (se le recuerda el pago)']);
      continue;
    }
    // ¿Mandó un comprobante al WhatsApp? Si el bot no contesta, se deja para la próxima revisión
    let sig;
    try { sig = await msg.paymentSignals(to, from); } catch (e) { console.warn('comprobante', store.id, e.message); continue; }
    if (sig.receiptAt) {
      await query(`UPDATE abandoned_carts SET status='skipped', error='mandó un comprobante por WhatsApp' WHERE store_id=$1 AND id=$2`, [store.id, cart.id]);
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
  const c = await sf.createCoupon(store, { type: 'percentage', value: t.pct }, { prefix: cfg.couponPrefix || 'VOLVE', days: cfg.couponDays || 3, combine: cfg.couponCombine !== false });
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
  if (!cart) cart = (await query(`SELECT * FROM abandoned_carts WHERE store_id=$1 AND status NOT IN ('recovered','discarded') ORDER BY tn_created_at DESC NULLS LAST LIMIT 1`, [store.id])).rows[0];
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
  if (cart.status === 'discarded') throw new Error('Este carrito está descartado. Restauralo para mandarle un mensaje.');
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

// Descartar: no se le escribe más y sale de la lista. Se guarda el estado anterior para poder restaurarlo
async function discardCarts(store, ids, undo) {
  const { rowCount } = undo
    ? await query(`UPDATE abandoned_carts SET status=coalesce(prev_status,'skipped'), prev_status=NULL
                   WHERE store_id=$1 AND id=ANY($2::bigint[]) AND status='discarded'`, [store.id, ids])
    : await query(`UPDATE abandoned_carts SET prev_status=status, status='discarded'
                   WHERE store_id=$1 AND id=ANY($2::bigint[]) AND status NOT IN ('recovered','discarded')`, [store.id, ids]);
  return rowCount;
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

// Pedidos del mismo cliente hechos después del carrito
async function ordersAfterCart(store, cart) {
  if (!cart.email) return [];
  try {
    const since = new Date(cart.tn_created_at).toISOString();
    const orders = await tn.get(store, `/orders?created_at_min=${encodeURIComponent(since)}&q=${encodeURIComponent(cart.email)}&per_page=50&fields=id,number,contact_email,customer,payment_status,status`);
    return (Array.isArray(orders) ? orders : []).filter((o) => {
      const em = (o.contact_email || (o.customer && o.customer.email) || '').toLowerCase();
      return em && em === cart.email.toLowerCase() && o.status !== 'cancelled';
    });
  } catch { return []; }
}
const isPaid = (o) => ['paid', 'authorized'].indexOf(String(o.payment_status || '').toLowerCase()) > -1;
// "Ya compró" solo si el pedido está pagado
async function alreadyBought(store, cart) {
  return (await ordersAfterCart(store, cart)).some(isPaid);
}

/* ------------------------------------------------------------------ */
/* Pedidos pendientes de pago                                          */
/* ------------------------------------------------------------------ */
const PP_DEFAULT_TPL = { name: 'pago_pendiente', language: 'es_AR', params: ['{name}', '{number}', '{total}', '{url}'] };
function ppCfg(store, override) {
  const a = (override || cfgOf(store).abandoned || {});
  return Object.assign({ enabled: false, delayHours: 3, maxAgeHours: 72, whatsapp: true, email: true }, a.pendingPay || {}, { defaultCountry: a.defaultCountry });
}
// Página del pedido para el cliente (ahí están los datos para transferir o el botón para pagar)
function orderUrl(store, o) {
  const base = tn.storeUrl(store);
  return base && o.token ? `${base}/checkout/v3/success/${o.id}/${o.token}` : base || '';
}
function ppVars(store, o) {
  return {
    name: (function (n) { n = String(n || '').trim().split(/\s+/)[0] || ''; return n ? n.charAt(0).toLocaleUpperCase('es') + n.slice(1).toLocaleLowerCase('es') : 'Hola'; })(o.name),
    number: o.number ? String(o.number) : String(o.id),
    total: moneyAR(o.total),
    url: orderUrl(store, o),
    product: (o.products || [])[0] ? o.products[0].name : '',
    gateway: o.gateway || '',
    store: store.name || ''
  };
}
function ppEmail(store, o, cfg, vars) {
  const items = (o.products || []).slice(0, 8).map((p) => `
    <tr><td style="padding:8px 0;width:64px">${/^https?:|^\/\//.test(p.image || '') ? `<img src="${escH(String(p.image).replace(/^\/\//, 'https://'))}" width="56" height="56" style="border-radius:8px;object-fit:cover;display:block" alt="">` : ''}</td>
    <td style="padding:8px 10px;font-size:14px">${escH(p.name)}${p.quantity > 1 ? ` <span style="color:#888">×${p.quantity}</span>` : ''}</td>
    <td style="padding:8px 0;font-size:14px;text-align:right;white-space:nowrap">${moneyAR(Number(p.price) * (Number(p.quantity) || 1))}</td></tr>`).join('');
  const intro = escH(msg.fill(cfg.emailText || 'Hola {name}, recibimos tu pedido #{number} pero todavía no registramos el pago. Te lo guardamos: completalo para que podamos prepararlo y enviártelo.', vars)).replace(/\n/g, '<br>');
  return `<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:28px;color:#222">
    <h2 style="margin:0 0 10px">${escH(msg.fill(cfg.emailTitle || 'Tu pedido #{number} está esperando el pago', vars))}</h2>
    <p style="font-size:15px;line-height:1.5;margin:0 0 18px">${intro}</p>
    <table style="width:100%;border-collapse:collapse;border-top:1px solid #eee;border-bottom:1px solid #eee">${items}</table>
    ${o.total ? `<p style="text-align:right;font-size:16px;margin:12px 0 0"><b>Total: ${moneyAR(o.total)}</b></p>` : ''}
    ${vars.gateway ? `<p style="font-size:13px;color:#666;margin:6px 0 0;text-align:right">Medio de pago elegido: ${escH(vars.gateway)}</p>` : ''}
    ${vars.url ? `<p style="text-align:center;margin:26px 0 8px"><a href="${escH(vars.url)}" style="display:inline-block;background:#222;color:#fff;padding:14px 26px;border-radius:8px;text-decoration:none;font-weight:bold;font-size:15px">${escH(cfg.emailButton || 'Ver cómo pagar mi pedido')}</a></p>
    <p style="font-size:12px;color:#888;text-align:center;margin:0 0 20px">Ahí vas a encontrar los datos para transferir o el botón para pagar.</p>` : ''}
    <p style="font-size:13px;color:#555;text-align:center">${escH(msg.fill(cfg.emailFooter || 'Si ya pagaste, ignorá este mensaje. Si tenés alguna duda, respondé este correo.', vars))}</p>
    <p style="font-size:12px;color:#888;text-align:center">${escH(store.name || '')}</p></div>`;
}
function ppTpl(cfg) { return cfg.template && cfg.template.name ? cfg.template : PP_DEFAULT_TPL; }

async function fetchOrder(store, id) {
  return tn.get(store, `/orders/${id}?fields=id,number,token,payment_status,status,contact_email,contact_name,contact_phone,customer,total,products,gateway_name,payment_details,created_at`);
}
function orderRow(o) {
  const c = o.customer || {};
  return {
    id: o.id, number: o.number != null ? String(o.number) : null, token: o.token || null,
    email: o.contact_email || c.email || null, phone: o.contact_phone || c.phone || null, name: o.contact_name || c.name || null,
    total: Number(o.total) || null, gateway: o.gateway_name || (o.payment_details && o.payment_details.method) || null,
    products: (o.products || []).map((p) => ({ name: tn.pickLang(p.name), quantity: p.quantity, price: p.price, image: p.image && (p.image.src || p.image) })),
    created_at: o.created_at || null
  };
}

async function syncPendingOrders(store, override) {
  const cfg = ppCfg(store, override);
  if (!store.access_token || !cfg.enabled) return { fetched: 0, sent: 0 };
  const maxAge = Math.max(6, Number(cfg.maxAgeHours) || 72);
  const since = new Date(Math.max(Date.now() - maxAge * 3600000, cfg.enabledAt ? Date.parse(cfg.enabledAt) : Date.now())).toISOString();
  let list = [];
  try { list = await tn.get(store, `/orders?payment_status=pending&status=open&created_at_min=${encodeURIComponent(since)}&per_page=100&fields=id,number,token,payment_status,status,contact_email,contact_name,contact_phone,customer,total,products,gateway_name,payment_details,created_at`); }
  catch (e) { if (e.status !== 404) throw e; }
  for (const o of (Array.isArray(list) ? list : [])) {
    const r = orderRow(o);
    await query(`INSERT INTO pending_orders (id, store_id, number, token, email, phone, name, total, products, gateway, tn_created_at)
                 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
                 ON CONFLICT (store_id, id) DO UPDATE SET token=EXCLUDED.token, total=EXCLUDED.total, products=EXCLUDED.products, gateway=EXCLUDED.gateway,
                   email=COALESCE(EXCLUDED.email, pending_orders.email), phone=COALESCE(EXCLUDED.phone, pending_orders.phone), name=COALESCE(EXCLUDED.name, pending_orders.name)`,
      [r.id, store.id, r.number, r.token, r.email, r.phone, r.name, r.total, JSON.stringify(r.products), r.gateway, r.created_at]);
  }
  const delay = Math.max(0.25, Number(cfg.delayHours) || 3);
  const { rows } = await query(`SELECT * FROM pending_orders WHERE store_id=$1 AND status='pending'
      AND tn_created_at <= now() - ($2 || ' minutes')::interval AND tn_created_at >= $3 ORDER BY tn_created_at LIMIT 30`,
    [store.id, String(Math.round(delay * 60)), since]);
  const fetchedN = Array.isArray(list) ? list.length : 0;
  if (!rows.length || !inSendWindow(override || cfgOf(store).abandoned || {})) return { fetched: fetchedN, sent: 0, waiting: rows.length };
  const orders = await ordersSince(store, ms(rows[0].tn_created_at));
  let sent = 0;
  for (const row of rows) {
    const bto = msg.normalizePhone(row.phone, cfg.defaultCountry || '54');
    if ((bto && await msg.isBlocked(store.id, bto, 'pending_payment')) || (row.email && await msg.isBlocked(store.id, row.email, 'pending_payment'))) {
      await query(`UPDATE pending_orders SET status='skipped', error='contacto bloqueado' WHERE store_id=$1 AND id=$2`, [store.id, row.id]);
      continue;
    }
    // Volvió a comprar después: este pedido quedó reemplazado y no se le reclama
    const newer = orders.find((o) => String(o.id) !== String(row.id) && o.status !== 'cancelled' && ms(o.created_at) > ms(row.tn_created_at) && sameCustomer(o, row, cfg.defaultCountry || '54'));
    if (newer) {
      await query(`UPDATE pending_orders SET status='skipped', error=$3 WHERE store_id=$1 AND id=$2`, [store.id, row.id, 'hizo otro pedido después (#' + (newer.number || newer.id) + ')']);
      continue;
    }
    // Tiendanube deja la transferencia como "pendiente" hasta que alguien la marca pagada: el comprobante se le consulta al bot
    const created = ms(row.tn_created_at);
    let sig;
    try { sig = await msg.paymentSignals(bto, created - HOUR); } catch (e) { console.warn('comprobante', store.id, e.message); continue; }
    if (sig.receiptAt || (sig.fileAt && sig.fileAt >= created)) {
      await query(`UPDATE pending_orders SET status='skipped', error=$3 WHERE store_id=$1 AND id=$2`,
        [store.id, row.id, sig.receiptAt ? 'mandó un comprobante por WhatsApp: falta verificar el pago' : 'mandó una foto o archivo por WhatsApp después del pedido: puede ser el comprobante']);
      continue;
    }
    const r = await sendPendingReminder(store, row, cfg, channelsOf(cfg));
    if (r.ok) sent++;
  }
  return { fetched: fetchedN, sent };
}

// Antes de escribir se vuelve a consultar el pedido: si ya se pagó o se canceló, no se manda nada
async function sendPendingReminder(store, row, cfg, ch) {
  let o;
  try { o = await fetchOrder(store, row.id); } catch (e) { o = null; }
  if (o) {
    if (isPaid(o)) { await query(`UPDATE pending_orders SET status='paid', paid_at=now(), error=NULL WHERE store_id=$1 AND id=$2`, [store.id, row.id]); return { ok: false, error: 'El pedido ya está pagado' }; }
    if (o.status === 'cancelled' || String(o.payment_status).toLowerCase() !== 'pending') {
      await query(`UPDATE pending_orders SET status='skipped', error=$3 WHERE store_id=$1 AND id=$2`, [store.id, row.id, 'pedido ' + (o.status === 'cancelled' ? 'cancelado' : o.payment_status)]);
      return { ok: false, error: 'El pedido ya no está pendiente de pago' };
    }
    Object.assign(row, orderRow(o));
  }
  const vars = ppVars(store, row);
  const via = [], errors = [];
  const to = msg.normalizePhone(row.phone, cfg.defaultCountry || '54');
  if (ch.whatsapp) {
    if (!to) errors.push('WhatsApp: sin teléfono válido');
    else {
      const tpl = ppTpl(cfg);
      try {
        await msg.sendWhatsAppTemplate(store.id, to, tpl, vars, 'pending_payment');
        via.push('whatsapp');
        msg.logToBot(to, row.name || '', waText(tpl, vars), 'pago_pendiente').catch(() => {});
      } catch (e) { errors.push('WhatsApp: ' + e.message); }
    }
  }
  if (ch.email) {
    if (!row.email) errors.push('Email: sin email');
    else {
      try { await msg.sendEmail(store.id, row.email, msg.fill(cfg.emailSubject || 'Tu pedido #{number} está esperando el pago', vars), ppEmail(store, row, cfg, vars), 'pending_payment'); via.push('email'); }
      catch (e) { errors.push('Email: ' + e.message); }
    }
  }
  const err = errors.length ? errors.join(' · ').slice(0, 300) : null;
  if (via.length) await query(`UPDATE pending_orders SET status='sent', sent_at=now(), sent_via=$3, error=$4, reminders=reminders+1 WHERE store_id=$1 AND id=$2`, [store.id, row.id, via.join(','), err]);
  else await query(`UPDATE pending_orders SET status=CASE WHEN status='sent' THEN status ELSE 'failed' END, error=$3 WHERE store_id=$1 AND id=$2`, [store.id, row.id, err || 'sin canales para enviar']);
  return { ok: via.length > 0, via, error: err };
}

// Envío manual desde el panel: sirve para cualquier pedido pendiente, aunque sea anterior a la activación
async function remindPendingNow(store, orderId, only) {
  const cfg = ppCfg(store);
  let { rows } = await query('SELECT * FROM pending_orders WHERE store_id=$1 AND id=$2', [store.id, orderId]);
  if (!rows[0]) {
    const o = await fetchOrder(store, orderId);
    if (!o) throw Object.assign(new Error('Pedido no encontrado'), { status: 404 });
    const r = orderRow(o);
    await query(`INSERT INTO pending_orders (id, store_id, number, token, email, phone, name, total, products, gateway, tn_created_at)
                 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT DO NOTHING`,
      [r.id, store.id, r.number, r.token, r.email, r.phone, r.name, r.total, JSON.stringify(r.products), r.gateway, r.created_at]);
    rows = (await query('SELECT * FROM pending_orders WHERE store_id=$1 AND id=$2', [store.id, orderId])).rows;
  }
  const ch = channelsOf(cfg, only);
  const r = await sendPendingReminder(store, rows[0], cfg, ch);
  if (!r.ok) throw new Error(r.error || 'No se pudo enviar');
  return r;
}

async function previewPending(store, orderId, override) {
  const cfg = ppCfg(store, override);
  let row = null;
  if (orderId) row = (await query('SELECT * FROM pending_orders WHERE store_id=$1 AND id=$2', [store.id, orderId])).rows[0];
  if (!row) row = (await query("SELECT * FROM pending_orders WHERE store_id=$1 ORDER BY tn_created_at DESC LIMIT 1", [store.id])).rows[0];
  if (!row) row = { id: 0, number: '1234', name: 'María', total: 45000, email: 'cliente@ejemplo.com', phone: '', gateway: 'Transferencia / Depósito', products: [{ name: 'Producto de ejemplo', quantity: 1, price: 45000 }], token: 'x' };
  const vars = ppVars(store, row), tpl = ppTpl(cfg);
  return {
    order: { id: String(row.id), number: row.number, name: row.name, total: row.total },
    email: { to: row.email, subject: msg.fill(cfg.emailSubject || 'Tu pedido #{number} está esperando el pago', vars), html: ppEmail(store, row, cfg, vars) },
    whatsapp: { to: msg.normalizePhone(row.phone, cfg.defaultCountry || '54'), template: tpl.name, params: (tpl.params || []).map((p) => msg.fill(p, vars)), text: waText(tpl, vars) }
  };
}

/* Recuperación: cada hora se revisa si los clientes contactados pagaron un pedido después del recordatorio.
   No depende del aviso (webhook) de Tiendanube y solo cuenta pedidos pagados. */
const lastRecovery = new Map();
async function checkRecoveries(store, force) {
  const key = String(store.id), now = Date.now();
  if (!force && lastRecovery.get(key) && now - lastRecovery.get(key) < 3600000) return null;
  lastRecovery.set(key, now);
  let recovered = 0, paid = 0;
  const { rows } = await query(`SELECT * FROM abandoned_carts WHERE store_id=$1 AND status='sent' AND email IS NOT NULL
                                 AND sent_at > now() - interval '10 days' ORDER BY sent_at DESC LIMIT 200`, [store.id]);
  for (const cart of rows) {
    try {
      const since = new Date(cart.sent_at).toISOString();
      const orders = await tn.get(store, `/orders?created_at_min=${encodeURIComponent(since)}&q=${encodeURIComponent(cart.email)}&per_page=20&fields=id,contact_email,customer,payment_status,status,total`);
      const o = (Array.isArray(orders) ? orders : []).find((x) => {
        const em = (x.contact_email || (x.customer && x.customer.email) || '').toLowerCase();
        return em === cart.email.toLowerCase() && isPaid(x) && x.status !== 'cancelled';
      });
      if (o) {
        await query(`UPDATE abandoned_carts SET status='recovered', recovered_order_id=$3, recovered_total=$4, recovered_at=now() WHERE store_id=$1 AND id=$2`,
          [store.id, cart.id, o.id, Number(o.total) || null]);
        recovered++;
      }
    } catch (e) { /* sigue con el próximo */ }
  }
  // Pagos pendientes a los que les escribimos: ¿pagaron?
  const pend = (await query(`SELECT id FROM pending_orders WHERE store_id=$1 AND status='sent' AND sent_at > now() - interval '10 days' LIMIT 100`, [store.id])).rows;
  for (const r of pend) {
    try {
      const o = await tn.get(store, `/orders/${r.id}?fields=id,payment_status,status`);
      if (o && isPaid(o)) { await query(`UPDATE pending_orders SET status='paid', paid_at=now() WHERE store_id=$1 AND id=$2`, [store.id, r.id]); paid++; }
    } catch (e) { /* sigue */ }
  }
  return { checked: rows.length, recovered, pendingPaid: paid };
}

/* Atribución: un pedido nuevo que coincide con un carrito al que le escribimos */
async function handleOrderCreated(store, orderId) {
  const order = await tn.get(store, `/orders/${orderId}`);
  if (!order) return;
  const email = (order.contact_email || (order.customer && order.customer.email) || '').toLowerCase();
  const phone = msg.normalizePhone(order.contact_phone || (order.customer && order.customer.phone), '54');
  const total = Number(order.total) || null;
  if (!email && !phone) return;
  if (!isPaid(order)) return; // se cuenta cuando esté pagado (lo toma la revisión de cada hora)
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
      try { await syncPendingOrders(s); } catch (e) { console.warn('pending-pay', s.id, e.message); }
      try { await checkRecoveries(s); } catch (e) { console.warn('recovery', s.id, e.message); }
      try { await restockSweep(s); } catch (e) { console.warn('restock', s.id, e.message); }
      try { await require('./reviewRequests').sync(s); } catch (e) { console.warn('review-requests', s.id, e.message); }
      // Ofertas relámpago: a la medianoche (Argentina) se eligen las del día nuevo
      try { const f = require('./flash'); if (f.cfgOf(s).enabled) await f.ensureToday(s); } catch (e) { console.warn('flash', s.id, e.message); }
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

module.exports = { inSendWindow, ordersAfterCart, isPaid, start, tick, checkRecoveries, syncAbandoned, syncPendingOrders, remindPendingNow, previewPending, remindNow, discardCarts, remindMany, previewFor, handleOrderCreated, processRestockForProduct, restockSweep };
