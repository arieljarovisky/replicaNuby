// Reseñas escritas por clientes: formulario de la tienda y pedido por email después de la compra
const crypto = require('crypto');
const { query } = require('./db');
const tn = require('./tiendanube');
const msg = require('./messaging');

const escH = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clean = (v, max) => (v == null ? '' : String(v).replace(/\s+/g, ' ').trim().slice(0, max));
const cleanBody = (v, max) => (v == null ? '' : String(v).replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, max));
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const DEFAULTS = {
  enabled: false,
  delayDays: 7,
  autoPublish: 'none',          // 'none' | 'verified4' (verificadas de 4 y 5 estrellas) | 'verified'
  subject: '{name}, ¿qué te pareció tu compra?',
  title: '¿Qué te pareció tu compra?',
  text: 'Hola {name}, gracias por comprar en {store}. Nos ayudaría mucho que nos cuentes qué te pareció. Te lleva un minuto.',
  button: 'Dejar mi opinión',
  color: '',
  email: true,
  whatsapp: true,
  defaultCountry: '54',
  template: { name: 'pedido_resena', language: 'es_AR', params: ['{name}', '{store}', '{url}', '{discount}'] },
  photoCoupon: { enabled: true, pct: 10, days: 30, prefix: 'FOTO', combine: true }
};
const TEMPLATE_TEXT = 'Hola {{1}}! Gracias por comprar en {{2}} 💛\n\n¿Nos contás qué te pareció? Te lleva un minuto: {{3}}\n\n📸 Si subís una foto de tu producto, te regalamos un {{4}}% OFF para tu próxima compra.';
function cfgOf(store) {
  const c = ((store.config || {}).reviewRequest) || {};
  return { ...DEFAULTS, ...c, template: { ...DEFAULTS.template, ...(c.template || {}) }, photoCoupon: { ...DEFAULTS.photoCoupon, ...(c.photoCoupon || {}) } };
}
function photoPct(cfg) { const pc = cfg.photoCoupon || {}; const n = Number(pc.pct); return pc.enabled && n > 0 && n < 100 ? n : 0; }

async function migrate() {
  await query(`
    CREATE TABLE IF NOT EXISTS review_requests (
      id BIGSERIAL PRIMARY KEY,
      store_id BIGINT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
      order_id BIGINT NOT NULL,
      order_number TEXT,
      email TEXT,
      name TEXT,
      products JSONB NOT NULL DEFAULT '[]'::jsonb,
      token TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'pending',
      send_after TIMESTAMPTZ,
      sent_at TIMESTAMPTZ,
      reviewed_at TIMESTAMPTZ,
      error TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE (store_id, order_id)
    );
    CREATE INDEX IF NOT EXISTS review_requests_due ON review_requests (store_id, status, send_after);
    ALTER TABLE reviews ADD COLUMN IF NOT EXISTS order_id BIGINT;
    ALTER TABLE reviews ADD COLUMN IF NOT EXISTS ip TEXT;
    ALTER TABLE review_requests ADD COLUMN IF NOT EXISTS phone TEXT;
    ALTER TABLE review_requests ADD COLUMN IF NOT EXISTS sent_via TEXT;
    ALTER TABLE review_requests ADD COLUMN IF NOT EXISTS coupon_code TEXT;
    ALTER TABLE review_requests ADD COLUMN IF NOT EXISTS coupon_expires TEXT;
    ALTER TABLE review_requests ADD COLUMN IF NOT EXISTS coupon_pct NUMERIC;
  `);
}

function publicBase() {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, '');
  if (process.env.RAILWAY_PUBLIC_DOMAIN) return `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`;
  return `http://localhost:${process.env.PORT || 3000}`;
}
function firstName(n) { return clean(n, 80).split(' ')[0] || ''; }
function storeColor(store, cfg) {
  // Un color muy claro dejaría ilegible el texto blanco del botón
  const ok = (v) => {
    if (!/^#[0-9a-f]{6}$/i.test(v || '')) return false;
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(v.substr(i, 2), 16));
    return (0.299 * r + 0.587 * g + 0.114 * b) < 186;
  };
  if (ok(cfg.color)) return cfg.color;
  const st = (store.config || {}).style || {};
  if (st.mode === 'custom' && ok(st.primary)) return st.primary;
  const d = store.detected_style || {};
  return ok(d.primary) ? d.primary : '#222222';
}
function storeUrl(store) {
  const d = store.detected_style && store.detected_style.origin;
  return d || tn.storeUrl(store) || '';
}
// El link abre la tienda (dominio propio) y el widget muestra el formulario encima. Sin dominio: página propia de la app.
function linkFor(store, row, pid, s) {
  const extra = pid ? `&p=${pid}${s ? '&s=' + s : ''}` : '';
  const home = tn.storeUrl(store);
  if (home) return `${home}/?opinar=${row.token}${extra}`;
  return `${publicBase()}/r/${row.token}${extra.replace(/^&/, '?')}`;
}

/** Productos de un pedido, sin repetir (un mismo producto en dos talles se opina una vez). */
function orderProducts(o) {
  const seen = new Set(), out = [];
  (o.products || []).forEach((p) => {
    const id = Number(p.product_id);
    if (!id || seen.has(id)) return;
    seen.add(id);
    const full = tn.pickLang(p.name);
    const m = String(full).match(/^(.*?)\s*\(([^()]*)\)\s*$/);
    const img = p.image && (p.image.src || p.image);
    out.push({ id, name: m ? m[1].trim() : full, variant: m ? m[2].trim() : (Array.isArray(p.variant_values) ? p.variant_values.join(', ') : ''), image: typeof img === 'string' ? img.replace(/^\/\//, 'https://') : '' });
  });
  return out.slice(0, 10);
}

/* ------------------------------------------------------------------ */
/* Email                                                               */
/* ------------------------------------------------------------------ */
function vars(store, row, cfg) { return { name: firstName(row.name) || 'hola', store: store.name || '', order: row.order_number || '', url: linkFor(store, row), discount: photoPct(cfg || cfgOf(store)) || '' }; }

function emailHtml(store, cfg, row) {
  const v = vars(store, row, cfg);
  const color = storeColor(store, cfg);
  const link = (pid, s) => linkFor(store, row, pid, s);
  const pct = photoPct(cfg);
  const intro = escH(msg.fill(cfg.text, v)).replace(/\n/g, '<br>');
  const items = (row.products || []).slice(0, 6).map((p) => `
    <tr><td style="padding:12px 0;width:72px;vertical-align:top">${/^https:/.test(p.image || '') ? `<a href="${escH(link(p.id))}"><img src="${escH(p.image)}" width="64" height="64" style="border-radius:8px;object-fit:cover;display:block" alt=""></a>` : ''}</td>
    <td style="padding:12px 0 12px 12px;vertical-align:top">
      <div style="font-size:14px;font-weight:bold;margin-bottom:6px">${escH(p.name)}</div>
      <div style="font-size:30px;line-height:1;letter-spacing:2px">${[1, 2, 3, 4, 5].map((s) => `<a href="${escH(link(p.id, s))}" style="color:#f5b301;text-decoration:none" title="${s} estrella${s > 1 ? 's' : ''}">★</a>`).join('')}</div>
      <div style="font-size:12px;color:#888;margin-top:2px">Tocá las estrellas para calificar</div></td></tr>`).join('');
  return `<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:28px;color:#222">
    <h2 style="margin:0 0 10px">${escH(msg.fill(cfg.title, v))}</h2>
    <p style="font-size:15px;line-height:1.5;margin:0 0 14px">${intro}</p>
    <table style="width:100%;border-collapse:collapse;border-top:1px solid #eee;border-bottom:1px solid #eee">${items}</table>
    ${pct ? `<div style="margin:20px 0 0;text-align:center;background:#f6f6f6;border-radius:12px;padding:16px;font-size:15px">📸 <b>Subí una foto de tu producto y te regalamos un ${pct}% OFF</b> para tu próxima compra.</div>` : ''}
    <p style="text-align:center;margin:26px 0"><a href="${escH(link())}" style="background:${color};color:#fff;padding:14px 26px;border-radius:8px;text-decoration:none;font-weight:bold;font-size:15px">${escH(cfg.button)}</a></p>
    <p style="font-size:12px;color:#888;text-align:center">${escH(store.name || '')}${row.order_number ? ' · Pedido #' + escH(row.order_number) : ''}</p></div>`;
}

function channels(cfg) { return { email: cfg.email !== false && msg.emailConfigured(), whatsapp: cfg.whatsapp !== false && msg.whatsappConfigured() }; }
function waText(cfg, v) {
  const params = (cfg.template.params || []).map((p) => msg.fill(p, v));
  return TEMPLATE_TEXT.replace(/\{\{(\d+)\}\}/g, (_, n) => (params[Number(n) - 1] != null ? params[Number(n) - 1] : ''));
}
/** Manda por los canales disponibles. Devuelve { via, errors }. */
async function sendRequest(store, cfg, row, only) {
  const v = vars(store, row, cfg);
  const ch = only ? { email: only.email, whatsapp: only.whatsapp } : channels(cfg);
  const via = [], errors = [];
  const to = msg.normalizePhone(row.phone, cfg.defaultCountry || '54');
  if (ch.whatsapp && to) {
    try {
      await msg.sendWhatsAppTemplate(store.id, to, cfg.template, v, 'review_request');
      via.push('whatsapp');
      msg.logToBot(to, row.name || '', waText(cfg, v), 'pedido_resena').catch(() => {});
    } catch (e) { errors.push('WhatsApp: ' + e.message); }
  }
  if (ch.email && row.email) {
    try { await msg.sendEmail(store.id, row.email, msg.fill(cfg.subject, v), emailHtml(store, cfg, row), 'review_request'); via.push('email'); }
    catch (e) { errors.push('Email: ' + e.message); }
  }
  return { via, errors };
}

/* ------------------------------------------------------------------ */
/* Tarea periódica: anotar pedidos pagados y mandar los que ya toca      */
/* ------------------------------------------------------------------ */
async function sync(store) {
  const cfg = cfgOf(store);
  if (!cfg.enabled || !store.access_token) return { found: 0, sent: 0 };
  const delay = Math.min(60, Math.max(1, Number(cfg.delayDays) || 7));
  const enabledAt = cfg.enabledAt ? Date.parse(cfg.enabledAt) : Date.now();
  // Al activarlo se incluyen los pedidos de los últimos N días (los que ya "tocaban"); nunca más viejos
  let sinceMs = Math.max(enabledAt - delay * 86400000, Date.now() - (delay + 30) * 86400000);
  // Opcional: pedir opinión también a compradores anteriores (hasta 120 días atrás)
  const back = Math.min(120, Math.max(0, Number(cfg.backfillDays) || 0));
  if (back) sinceMs = Math.min(sinceMs, Date.now() - back * 86400000);
  const since = new Date(sinceMs).toISOString();
  let found = 0;
  for (let page = 1; page <= 5; page++) {
    let list;
    try { list = await tn.get(store, `/orders?payment_status=paid&created_at_min=${encodeURIComponent(since)}&per_page=100&page=${page}&fields=id,number,status,contact_email,contact_name,customer,products,paid_at,created_at`); }
    catch (e) { if (e.status === 404) break; throw e; }
    if (!Array.isArray(list) || !list.length) break;
    for (const o of list) {
      if (String(o.status || '').toLowerCase() === 'cancelled') continue;
      const email = String(o.contact_email || (o.customer && o.customer.email) || '').toLowerCase().trim();
      const phone = clean(o.contact_phone || (o.customer && o.customer.phone), 40);
      const reachable = EMAIL_RE.test(email) || !!msg.normalizePhone(phone, cfg.defaultCountry || '54');
      const products = orderProducts(o);
      const base = Date.parse(o.paid_at || o.created_at) || Date.now();
      const r = await query(
        `INSERT INTO review_requests (store_id, order_id, order_number, email, phone, name, products, token, status, error, send_after)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT (store_id, order_id) DO NOTHING`,
        [store.id, o.id, o.number != null ? String(o.number) : null, EMAIL_RE.test(email) ? email : null, phone || null,
          clean(o.contact_name || (o.customer && o.customer.name), 120) || null,
          JSON.stringify(products), crypto.randomBytes(16).toString('hex'),
          reachable && products.length ? 'pending' : 'skipped', reachable ? (products.length ? null : 'sin productos') : 'sin email ni teléfono',
          new Date(base + delay * 86400000)]);
      found += r.rowCount;
    }
    if (list.length < 100) break;
  }
  const ch = channels(cfg);
  if (!ch.email && !ch.whatsapp) return { found, sent: 0 };
  // Solo se envía en horario razonable para el cliente (9 a 21 h de Argentina)
  const hourAR = Number(new Date().toLocaleString('en-US', { timeZone: 'America/Argentina/Buenos_Aires', hour: 'numeric', hour12: false })) % 24;
  if (hourAR < 9 || hourAR >= 21) return { found, sent: 0, waiting: 'fuera de horario' };
  const { rows } = await query(`SELECT * FROM review_requests WHERE store_id=$1 AND status='pending' AND send_after <= now() ORDER BY send_after LIMIT 40`, [store.id]);
  let sent = 0;
  for (const row of rows) {
    // Un cliente con varias compras seguidas recibe un solo pedido de reseña por mes
    const recent = await query(`SELECT 1 FROM review_requests WHERE store_id=$1 AND id<>$4 AND status IN ('sent','reviewed') AND sent_at > now() - interval '30 days'
                                AND ((email IS NOT NULL AND lower(email)=lower($2)) OR (phone IS NOT NULL AND regexp_replace(phone,'\D','','g')=regexp_replace(coalesce($3,''),'\D','','g') AND $3 IS NOT NULL)) LIMIT 1`,
      [store.id, row.email, row.phone, row.id]);
    if (recent.rows.length) { await query(`UPDATE review_requests SET status='skipped', error='ya se le pidió una reseña este mes' WHERE id=$1`, [row.id]); continue; }
    const r = await sendRequest(store, cfg, row);
    const err = r.errors.length ? r.errors.join(' · ').slice(0, 300) : null;
    if (r.via.length) {
      await query(`UPDATE review_requests SET status='sent', sent_at=now(), sent_via=$2, error=$3 WHERE id=$1`, [row.id, r.via.join(','), err]);
      sent++;
    } else {
      await query(`UPDATE review_requests SET status='failed', error=$2 WHERE id=$1`, [row.id, err || 'sin email ni WhatsApp para enviar']);
    }
  }
  return { found, sent };
}

/** Email de prueba con el último pedido pagado (o productos de ejemplo). El link funciona, pero lo que se envíe queda pendiente y marcado como prueba. */
async function sendTest(store, to, cfgOverride) {
  const cfg = cfgOf({ config: { reviewRequest: { ...(((store.config || {}).reviewRequest) || {}), ...(cfgOverride || {}) } } });
  to = String(to || '').trim();
  const isEmail = EMAIL_RE.test(to);
  const phone = isEmail ? null : msg.normalizePhone(to, cfg.defaultCountry || '54');
  if (!isEmail && !phone) throw new Error('Escribí un email o un WhatsApp con código de área');
  if (isEmail && !msg.emailConfigured()) throw new Error('El email no está configurado (SMTP)');
  if (phone && !msg.whatsappConfigured()) throw new Error('WhatsApp no está configurado');
  const row = await testRow(store);
  row.email = isEmail ? to : null; row.phone = phone;
  const r = await sendRequest(store, cfg, row, { email: isEmail, whatsapp: !!phone });
  if (!r.via.length) throw new Error(r.errors.join(' · ') || 'No se pudo enviar');
  return { to, via: r.via };
}
async function testRow(store) {
  let products = [], number = null, name = 'Cliente';
  try {
    const list = await tn.get(store, '/orders?payment_status=paid&per_page=1&fields=id,number,contact_name,products');
    if (Array.isArray(list) && list[0]) { products = orderProducts(list[0]); number = list[0].number; name = list[0].contact_name || name; }
  } catch (e) { /* sin pedidos */ }
  if (!products.length) products = [{ id: 0, name: 'Producto de ejemplo', variant: '', image: '' }];
  const token = crypto.randomBytes(16).toString('hex');
  await query(`INSERT INTO review_requests (store_id, order_id, order_number, email, name, products, token, status, sent_at)
               VALUES ($1,$2,$3,NULL,$4,$5,$6,'test',now())`, [store.id, -Date.now(), number != null ? String(number) : null, name, JSON.stringify(products), token]);
  return { token, products, order_number: number != null ? String(number) : null, name };
}
async function preview(store, cfgOverride) {
  const cfg = { ...cfgOf(store), ...(cfgOverride || {}) };
  let products = [], number = '1234', name = 'Lucía';
  try {
    const list = await tn.get(store, '/orders?payment_status=paid&per_page=1&fields=id,number,contact_name,products');
    if (Array.isArray(list) && list[0]) { products = orderProducts(list[0]); number = String(list[0].number); name = list[0].contact_name || name; }
  } catch (e) { /* ejemplo */ }
  if (!products.length) products = [{ id: 0, name: 'Producto de ejemplo', image: '' }];
  const row = { token: 'ejemplo', products, order_number: number, name };
  const v = vars(store, row, cfg);
  return { subject: msg.fill(cfg.subject, v), html: emailHtml(store, cfg, row), whatsapp: waText(cfg, v), template: cfg.template.name };
}

async function stats(store) {
  const { rows } = await query(`SELECT status, count(*)::int AS n FROM review_requests WHERE store_id=$1 AND status <> 'test' GROUP BY status`, [store.id]);
  const out = { pending: 0, sent: 0, reviewed: 0, skipped: 0, failed: 0 };
  rows.forEach((r) => { out[r.status] = r.n; });
  const next = await query(`SELECT min(send_after) AS t FROM review_requests WHERE store_id=$1 AND status='pending'`, [store.id]);
  out.nextAt = next.rows[0].t;
  return out;
}

/* ------------------------------------------------------------------ */
/* Guardado de reseñas                                                 */
/* ------------------------------------------------------------------ */
function statusFor(cfg, verified, rating) {
  if (!verified) return 'pending';
  if (cfg.autoPublish === 'verified') return 'published';
  if (cfg.autoPublish === 'verified4' && rating >= 4) return 'published';
  return 'pending';
}
function readImages(list, saveImage) {
  return (Array.isArray(list) ? list : []).slice(0, 3).map((d) => saveImage(d)).filter(Boolean);
}

/** Formulario de la página de producto (cualquier visitante). Queda pendiente de aprobación. */
async function submitPublic(store, b, ip, saveImage) {
  if (b.website) return { ok: true }; // trampa para bots
  const pid = Number(b.product_id);
  const rating = Math.round(Number(b.rating));
  const author = clean(b.name, 60);
  const body = cleanBody(b.body, 2000);
  const email = clean(b.email, 200).toLowerCase();
  if (!pid || !Number.isSafeInteger(pid)) throw httpErr('producto');
  if (!(rating >= 1 && rating <= 5)) throw httpErr('Elegí de 1 a 5 estrellas');
  if (author.length < 2) throw httpErr('Escribí tu nombre');
  if (body.length < 5) throw httpErr('Contanos un poco más en tu opinión');
  if (email && !EMAIL_RE.test(email)) throw httpErr('Revisá el email');
  const dup = await query(`SELECT 1 FROM reviews WHERE store_id=$1 AND product_id=$2 AND source='web' AND created_at > now() - interval '1 day'
                           AND ((ip IS NOT NULL AND ip=$3) OR ($4 <> '' AND lower(email)=$4)) LIMIT 1`, [store.id, pid, ip || null, email]);
  if (dup.rows.length) throw httpErr('Ya recibimos tu opinión sobre este producto. ¡Gracias!');
  const images = readImages(b.images, saveImage);
  await query(`INSERT INTO reviews (store_id, product_id, product_name, variant, author, email, rating, body, images, verified, status, source, ip)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,false,'pending','web',$10)`,
    [store.id, pid, clean(b.product_name, 200) || null, clean(b.variant, 120) || null, author, email || null, rating, body, JSON.stringify(images), ip || null]);
  return { ok: true, status: 'pending' };
}

async function requestByToken(token) {
  if (!/^[a-f0-9]{32}$/.test(String(token || ''))) return null;
  const { rows } = await query(`SELECT * FROM review_requests WHERE token=$1 AND coalesce(sent_at, created_at) > now() - interval '120 days'`, [token]);
  return rows[0] || null;
}

/** Reseñas desde el link del email: compra verificada, una por producto del pedido (se pueden corregir). */
async function submitFromOrder(store, row, b, saveImage) {
  const cfg = cfgOf(store);
  const author = clean(b.name, 60);
  if (author.length < 2) throw httpErr('Escribí tu nombre');
  const items = Array.isArray(b.items) ? b.items : [];
  const valid = new Map((row.products || []).map((p) => [Number(p.id), p]));
  const isTest = row.status === 'test';
  let saved = 0, imgBudget = 6;
  for (const it of items.slice(0, 10)) {
    const p = valid.get(Number(it.product_id));
    const rating = Math.round(Number(it.rating));
    if (!p || !(rating >= 1 && rating <= 5)) continue;
    const imgs = imgBudget > 0 ? readImages((it.images || []).slice(0, Math.min(3, imgBudget)), saveImage) : [];
    imgBudget -= imgs.length;
    const status = isTest ? 'pending' : statusFor(cfg, true, rating);
    await query(
      `INSERT INTO reviews (store_id, product_id, product_name, variant, author, email, rating, body, images, verified, status, source, source_key, order_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
       ON CONFLICT (store_id, source_key) WHERE source_key IS NOT NULL DO UPDATE SET
         author=EXCLUDED.author, rating=EXCLUDED.rating, body=EXCLUDED.body,
         images=CASE WHEN jsonb_array_length(EXCLUDED.images) > 0 THEN EXCLUDED.images ELSE reviews.images END,
         status=CASE WHEN reviews.status='rejected' THEN 'rejected' ELSE EXCLUDED.status END`,
      [store.id, p.id || null, p.name || null, p.variant || null, author, row.email, rating, cleanBody(it.body, 2000), JSON.stringify(imgs),
        !isTest, status, isTest ? 'test' : 'email', (isTest ? 'test:' + row.token : 'order:' + row.order_id) + ':' + p.id, row.order_id > 0 ? row.order_id : null]);
    saved++;
  }
  if (!saved) throw httpErr('Calificá al menos un producto con las estrellas');
  await query(`UPDATE review_requests SET status=CASE WHEN status='test' THEN 'test' ELSE 'reviewed' END, reviewed_at=now() WHERE id=$1`, [row.id]);
  let coupon = null, couponError = null;
  const withPhotos = 6 - imgBudget > 0 || (await query(`SELECT 1 FROM reviews WHERE store_id=$1 AND source_key LIKE $2 AND jsonb_array_length(images) > 0 LIMIT 1`,
    [store.id, (isTest ? 'test:' + row.token : 'order:' + row.order_id) + ':%'])).rows.length > 0;
  if (withPhotos && photoPct(cfg)) {
    try { coupon = await photoCoupon(store, cfg, row); } catch (e) { couponError = e.message; console.warn('cupón por foto', store.id, e.message); }
  }
  return { ok: true, saved, coupon, couponError: couponError ? 'No pudimos generar tu cupón ahora. Escribinos y te lo mandamos.' : null };
}

/** Un cupón por pedido por subir fotos: se crea una sola vez y se reusa si vuelve a enviar. */
async function photoCoupon(store, cfg, row) {
  const saved = await savedCoupon(store, cfg, row.id);
  if (saved) return saved;
  const coupon = await createPhotoCoupon(store, cfg, row);
  if (row.email && msg.emailConfigured()) sendCouponEmail(store, cfg, row, coupon).catch(() => {});
  return coupon;
}
function couponOut(store, code, pct, expires) {
  const b = tn.storeUrl(store);
  return { code, pct, expires, url: b ? `${b}/discount/${encodeURIComponent(code)}?redirect_to=%2F` : '' };
}
async function savedCoupon(store, cfg, id) {
  const r = (await query('SELECT coupon_code, coupon_expires, coupon_pct FROM review_requests WHERE id=$1', [id])).rows[0];
  return r && r.coupon_code ? couponOut(store, r.coupon_code, Number(r.coupon_pct) || photoPct(cfg) || DEFAULTS.photoCoupon.pct, r.coupon_expires) : null;
}
async function createPhotoCoupon(store, cfg, row) {
  const sf = require('./storefront');
  const pc = cfg.photoCoupon || {}, pct = photoPct(cfg);
  const c = await sf.createCoupon(store, { type: 'percentage', value: pct }, { prefix: pc.prefix || 'FOTO', days: Number(pc.days) || 30, combine: pc.combine !== false });
  await query('UPDATE review_requests SET coupon_code=$2, coupon_expires=$3, coupon_pct=$4 WHERE id=$1', [row.id, c.code, c.expires, pct]);
  return couponOut(store, c.code, pct, c.expires);
}
const couponDate = (v) => new Date(v).toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' });
function sendCouponEmail(store, cfg, row, c) {
  const html = `<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:28px;color:#222;text-align:center">
      <h2 style="margin:0 0 10px">¡Gracias por tu foto! 📸</h2><p style="font-size:15px">Acá tenés tu <b>${c.pct}% OFF</b> para la próxima compra en ${escH(store.name || 'la tienda')}:</p>
      <div style="display:inline-block;border:2px dashed #222;border-radius:10px;padding:10px 20px;font-size:22px;font-weight:bold;letter-spacing:2px;margin:10px 0">${escH(c.code)}</div>
      <p style="font-size:12px;color:#777">Válido hasta el ${escH(couponDate(c.expires))} · un solo uso</p>
      ${c.url ? `<p style="margin:24px 0"><a href="${escH(c.url)}" style="background:${storeColor(store, cfg)};color:#fff;padding:14px 26px;border-radius:8px;text-decoration:none;font-weight:bold">Usar mi descuento</a></p>` : ''}</div>`;
  return msg.sendEmail(store.id, row.email, `Tu ${c.pct}% OFF por compartir tu foto`, html, 'review_photo_coupon');
}

/**
 * La persona mandó la foto por el chat de WhatsApp en vez de subirla por el link: el bot pide su cupón con el teléfono.
 * Es el mismo cupón del pedido (uno solo, aunque mande más fotos o después suba una por el link).
 */
const chatCouponJobs = new Map();
async function chatPhotoCoupon(getStore, phone) {
  const tail = String(phone || '').replace(/\D/g, '').slice(-10);
  if (tail.length < 10) throw httpErr('Falta el teléfono');
  const { rows } = await query(`SELECT * FROM review_requests WHERE status IN ('sent','reviewed') AND phone IS NOT NULL AND sent_at > now() - interval '120 days' ORDER BY sent_at DESC`);
  const row = rows.find((r) => String(msg.normalizePhone(r.phone) || '').slice(-10) === tail);
  const store = row && await getStore(row.store_id, true);
  if (!store) return { ok: false, reason: 'sin_pedido' };
  const cfg = cfgOf(store);
  const saved = await savedCoupon(store, cfg, row.id);
  if (saved) return { ok: true, existed: true, coupon: saved };
  if (!photoPct(cfg)) return { ok: false, reason: 'apagado' };
  // Dos fotos seguidas no tienen que crear dos cupones
  const running = chatCouponJobs.get(row.id);
  if (running) return { ok: true, existed: true, coupon: await running };
  const job = createPhotoCoupon(store, cfg, row);
  chatCouponJobs.set(row.id, job);
  try { return { ok: true, existed: false, coupon: await job }; } finally { chatCouponJobs.delete(row.id); }
}

/** Mensaje para copiar y pegar a mano en WhatsApp. */
function couponText(store, name, c) {
  const n = firstName(name);
  return `¡Hola${n ? ' ' + n : ''}! Gracias por tu opinión y por la foto 💛\n\nTe regalamos un ${c.pct}% OFF para tu próxima compra en ${store.name || 'la tienda'}. Tu cupón es *${c.code}*, vale hasta el ${couponDate(c.expires)} y es de un solo uso.` +
    (c.url ? `\n\nEntrando desde este link se aplica solo: ${c.url}` : '');
}

/** Agrega a las reseñas del panel el cupón por foto de su pedido y si el email salió. */
async function withCoupons(store, items) {
  const cfg = cfgOf(store);
  const orders = [...new Set(items.filter((r) => r.order_id).map((r) => String(r.order_id)))];
  if (!orders.length) return items;
  const { rows } = await query(
    `SELECT q.order_id::text AS order_id, q.phone, q.name, q.email, q.coupon_code, q.coupon_expires, q.coupon_pct, m.status AS mail_status, m.created_at AS mail_at,
            EXISTS (SELECT 1 FROM reviews v WHERE v.store_id=q.store_id AND v.order_id=q.order_id AND jsonb_array_length(v.images) > 0) AS has_photo
     FROM review_requests q
     LEFT JOIN LATERAL (SELECT status, created_at FROM messages WHERE store_id=q.store_id AND kind='review_photo_coupon' AND lower(recipient)=lower(q.email) ORDER BY id DESC LIMIT 1) m ON true
     WHERE q.store_id=$1 AND q.order_id = ANY($2::bigint[])`, [store.id, orders]);
  const by = Object.fromEntries(rows.map((r) => [r.order_id, r]));
  return items.map((it) => {
    const r = it.order_id && by[String(it.order_id)];
    if (!r) return it;
    if (!r.coupon_code) return r.has_photo && photoPct(cfg) ? { ...it, coupon: { missing: true } } : it;
    const c = couponOut(store, r.coupon_code, Number(r.coupon_pct) || photoPct(cfg) || DEFAULTS.photoCoupon.pct, r.coupon_expires);
    return { ...it, coupon: { ...c, expired: new Date(c.expires) < new Date(), text: couponText(store, it.author || r.name, c), phone: r.phone ? msg.normalizePhone(r.phone, cfg.defaultCountry || '54') : null, email: r.email || null, mailStatus: r.mail_status || null, mailAt: r.mail_at || null } };
  });
}

/** Desde el panel: genera el cupón que faltó o vuelve a mandar el email. */
async function couponAction(store, reviewId, action) {
  if (!/^\d{1,15}$/.test(String(reviewId))) throw httpErr('Reseña inválida');
  const cfg = cfgOf(store);
  const row = (await query(`SELECT q.*, EXISTS (SELECT 1 FROM reviews v WHERE v.store_id=q.store_id AND v.order_id=q.order_id AND jsonb_array_length(v.images) > 0) AS has_photo
                            FROM reviews r JOIN review_requests q ON q.store_id=r.store_id AND q.order_id=r.order_id WHERE r.store_id=$1 AND r.id=$2`, [store.id, reviewId])).rows[0];
  if (!row) throw httpErr('Esta reseña no vino de un pedido');
  let c = await savedCoupon(store, cfg, row.id);
  if (action === 'create') {
    if (c) return { ok: true };
    if (!row.has_photo) throw httpErr('El cupón es solo para reseñas con foto');
    if (!photoPct(cfg)) throw httpErr('El cupón por foto está apagado');
    await createPhotoCoupon(store, cfg, row);
    return { ok: true };
  }
  if (action !== 'email') throw httpErr('Acción inválida');
  if (!c) throw httpErr('Todavía no hay cupón para este pedido');
  if (new Date(c.expires) < new Date()) throw httpErr('El cupón ya venció');
  if (!row.email) throw httpErr('El pedido no tiene email');
  try { await sendCouponEmail(store, cfg, row, c); } catch (e) { throw httpErr('No se pudo enviar: ' + e.message); }
  return { ok: true };
}

function httpErr(m) { const e = new Error(m); e.status = 400; return e; }

/* ------------------------------------------------------------------ */
/* Página del link del email                                           */
/* ------------------------------------------------------------------ */
async function existingFor(row) {
  if (row.order_id <= 0) return {};
  const { rows } = await query(`SELECT product_id::text AS id, rating, body, author FROM reviews WHERE store_id=$1 AND order_id=$2`, [row.store_id, row.order_id]);
  return Object.fromEntries(rows.map((r) => [r.id, r]));
}

/** Datos para armar el formulario (en la tienda, desde el widget). */
function pageData(store, row, existing, q) {
  const cfg = cfgOf(store);
  const prefill = { p: Number(q.p) || 0, s: Math.max(0, Math.min(5, Math.round(Number(q.s) || 0))) };
  const products = (row.products || []).map((p) => {
    const ex = existing[String(p.id)] || {};
    return { id: p.id, name: p.name, variant: p.variant || '', image: /^https:/.test(p.image || '') ? p.image : '', rating: p.id === prefill.p && prefill.s ? prefill.s : (ex.rating || 0), body: ex.body || '' };
  });
  const author = Object.values(existing)[0] ? Object.values(existing)[0].author : (row.name || '');
  return { products, author, focus: prefill.p, pct: photoPct(cfg) };
}

function pageHtml(store, row, existing, q) {
  const cfg = cfgOf(store);
  const color = storeColor(store, cfg);
  const font = (store.detected_style && store.detected_style.font) || '';
  const prefill = { p: Number(q.p) || 0, s: Math.max(0, Math.min(5, Math.round(Number(q.s) || 0))) };
  const products = (row.products || []).map((p) => {
    const ex = existing[String(p.id)] || {};
    return { id: p.id, name: p.name, variant: p.variant || '', image: /^https:/.test(p.image || '') ? p.image : '', rating: p.id === prefill.p && prefill.s ? prefill.s : (ex.rating || 0), body: ex.body || '' };
  });
  const author = Object.values(existing)[0] ? Object.values(existing)[0].author : (row.name || '');
  const data = JSON.stringify({ token: row.token, products, author, focus: prefill.p, home: storeUrl(store), pct: photoPct(cfg) }).replace(/</g, '\\u003c');
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>Tu opinión · ${escH(store.name || '')}</title>
<style>
:root{--p:${color}}*{box-sizing:border-box}body{margin:0;background:#f6f6f7;color:#1d1d1f;font-family:${font ? escH(font) + ',' : ''}-apple-system,Segoe UI,Roboto,Arial,sans-serif;line-height:1.45}
.wrap{max-width:620px;margin:0 auto;padding:28px 16px 60px}h1{font-size:24px;margin:0 0 6px}.sub{color:#666;margin:0 0 22px}
.card{background:#fff;border-radius:14px;padding:18px;margin-bottom:14px;box-shadow:0 1px 3px rgba(0,0,0,.06)}
.prod{display:flex;gap:14px;align-items:center;margin-bottom:10px}.prod img{width:64px;height:64px;border-radius:10px;object-fit:cover;flex:none;background:#eee}
.prod b{display:block}.prod small{color:#777}
.stars{display:flex;gap:4px;margin:6px 0 10px}.stars button{background:none;border:0;padding:0;font-size:34px;line-height:1;color:#d6d6da;cursor:pointer}.stars button.on{color:#f5b301}
.lbl{font-size:13px;color:#555;min-height:18px;margin:-4px 0 8px}
textarea,input[type=text]{width:100%;padding:12px 14px;border:1px solid #d0d0d5;border-radius:10px;font:inherit;font-size:15px;background:#fff}
textarea{min-height:90px;resize:vertical}textarea:focus,input:focus{outline:2px solid var(--p);outline-offset:1px;border-color:transparent}
.photos{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;align-items:center}.photos .th{position:relative}.photos .th img{width:58px;height:58px;border-radius:8px;object-fit:cover;display:block}
.photos .th button{position:absolute;top:-6px;right:-6px;width:20px;height:20px;border-radius:50%;border:0;background:#222;color:#fff;font-size:13px;line-height:20px;padding:0;cursor:pointer}
.add{display:inline-flex;align-items:center;gap:6px;font-size:13px;color:#444;border:1.5px dashed #c8c8cd;border-radius:8px;padding:9px 12px;cursor:pointer}.add input{display:none}
.btn{display:block;width:100%;border:0;border-radius:10px;background:var(--p);color:#fff;font:inherit;font-weight:700;font-size:16px;padding:15px;cursor:pointer}.btn[disabled]{opacity:.55}
.err{color:#b42318;font-size:14px;margin:10px 0 0;min-height:20px}.done{text-align:center;padding:40px 18px}.done .big{font-size:48px}
.note{font-size:12px;color:#888;margin-top:6px}
.promo{background:#fff7e0;border:1px solid #f5d77a;border-radius:12px;padding:12px 14px;margin:0 0 16px;font-size:15px}
.code{display:inline-block;border:2px dashed #222;border-radius:10px;padding:10px 20px;font-size:22px;font-weight:bold;letter-spacing:2px;margin:8px 0;background:#fff;cursor:pointer}
</style></head><body><div class="wrap" id="app"></div>
<script>
var D=${data};
var LABELS=['','No me gustó','Podría ser mejor','Está bien','Me gustó','¡Me encantó!'];
var app=document.getElementById('app');
function h(t,a,c){var n=document.createElement(t);for(var k in a||{}){if(k==='text')n.textContent=a[k];else if(k.indexOf('on')===0)n.addEventListener(k.slice(2),a[k]);else n.setAttribute(k,a[k]);}(c||[]).forEach(function(x){if(x)n.appendChild(typeof x==='string'?document.createTextNode(x):x)});return n}
function resize(file,cb){var r=new FileReader();r.onload=function(){var im=new Image();im.onload=function(){var m=1200,w=im.width,hh=im.height,s=Math.min(1,m/Math.max(w,hh));var c=document.createElement('canvas');c.width=Math.round(w*s);c.height=Math.round(hh*s);c.getContext('2d').drawImage(im,0,0,c.width,c.height);cb(c.toDataURL('image/jpeg',.82))};im.onerror=function(){cb(null)};im.src=r.result};r.readAsDataURL(file)}
app.appendChild(h('h1',{text:'¿Qué te pareció tu compra?'}));
app.appendChild(h('p',{'class':'sub',text:'Tu opinión ayuda a otras personas a elegir. Solo se publican tu nombre y la inicial de tu apellido.'}));
if(D.pct)app.appendChild(h('div',{'class':'promo'},['📸 ',h('b',{text:'Subí una foto de tu producto y te regalamos un '+D.pct+'% OFF'}),' para tu próxima compra.']));
var state=D.products.map(function(p){return{p:p,rating:p.rating,images:[]}});
state.forEach(function(st){
  var p=st.p,card=h('div',{'class':'card',id:'p'+p.id});
  card.appendChild(h('div',{'class':'prod'},[p.image?h('img',{src:p.image,alt:'',onerror:function(){this.style.visibility='hidden'}}):null,h('div',{},[h('b',{text:p.name}),p.variant?h('small',{text:p.variant}):null])]));
  var stars=h('div',{'class':'stars',role:'radiogroup','aria-label':'Calificación'}),lbl=h('div',{'class':'lbl'});
  function paint(){[].forEach.call(stars.children,function(b,i){b.className=i<st.rating?'on':'';b.setAttribute('aria-checked',i+1===st.rating)});lbl.textContent=LABELS[st.rating]||''}
  for(var i=1;i<=5;i++)(function(n){stars.appendChild(h('button',{type:'button',role:'radio','aria-label':n+' estrellas',text:'★',onclick:function(){st.rating=n;paint()}}))})(i);
  card.appendChild(stars);card.appendChild(lbl);
  st.ta=h('textarea',{placeholder:'¿Qué te gustó? ¿Cómo te quedó el talle? (opcional)',maxlength:'2000'});st.ta.value=p.body||'';card.appendChild(st.ta);
  var ph=h('div',{'class':'photos'}),inp=h('input',{type:'file',accept:'image/*',multiple:'multiple'});
  var add=h('label',{'class':'add'},['📷 Agregar fotos',inp]);
  function drawPh(){ph.innerHTML='';st.images.forEach(function(d,ix){ph.appendChild(h('div',{'class':'th'},[h('img',{src:d,alt:''}),h('button',{type:'button','aria-label':'Quitar',text:'×',onclick:function(){st.images.splice(ix,1);drawPh()}})]))});if(st.images.length<3)ph.appendChild(add)}
  inp.onchange=function(){[].slice.call(inp.files,0,3-st.images.length).forEach(function(f){resize(f,function(d){if(d&&st.images.length<3){st.images.push(d);drawPh()}})});inp.value=''};
  drawPh();card.appendChild(ph);paint();app.appendChild(card);
});
var nameIn=h('input',{type:'text',placeholder:'Tu nombre',maxlength:'60',autocomplete:'name'});nameIn.value=D.author||'';
app.appendChild(h('div',{'class':'card'},[h('div',{'class':'lbl',text:'Tu nombre'}),nameIn,h('div',{'class':'note',text:'Se publica como "'+'Nombre A."'+'. Tu email no se muestra.'})]));
var err=h('div',{'class':'err'}),btn=h('button',{'class':'btn',type:'button',text:'Enviar mi opinión'});
app.appendChild(btn);app.appendChild(err);
btn.onclick=function(){
  err.textContent='';
  var items=state.filter(function(s){return s.rating}).map(function(s){return{product_id:s.p.id,rating:s.rating,body:s.ta.value,images:s.images}});
  if(!items.length){err.textContent='Tocá las estrellas para calificar al menos un producto.';return}
  if(nameIn.value.trim().length<2){err.textContent='Escribí tu nombre.';nameIn.focus();return}
  btn.disabled=true;btn.textContent='Enviando…';
  fetch(location.pathname,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({name:nameIn.value,items:items})})
  .then(function(r){return r.json().catch(function(){return{}}).then(function(j){if(!r.ok)throw new Error(j.error||'No se pudo enviar');return j})})
  .then(function(j){app.innerHTML='';var c=j.coupon,box=h('div',{'class':'card done'},[h('div',{'class':'big',text:'💛'}),h('h1',{text:'¡Gracias por tu opinión!'}),h('p',{'class':'sub',text:'La vamos a publicar en la tienda en breve.'})]);
    if(c){var code=h('div',{'class':'code',title:'Copiar',text:c.code,onclick:function(){if(navigator.clipboard)navigator.clipboard.writeText(c.code);code.textContent='¡Copiado!';setTimeout(function(){code.textContent=c.code},1200)}});
      box.appendChild(h('div',{'class':'promo',style:'text-align:center'},[h('div',{},[h('b',{text:'¡Gracias por tu foto! Tu '+c.pct+'% OFF:'})]),code,h('div',{'class':'note',text:'Un solo uso'+(c.expires?' · vence el '+new Date(c.expires).toLocaleDateString('es-AR'):'')+'. También te lo mandamos por email.'})]));
      if(c.url)box.appendChild(h('a',{'class':'btn',href:c.url,text:'Usar mi descuento',style:'text-decoration:none'}));}
    else{if(j.couponError)box.appendChild(h('p',{'class':'err',text:j.couponError}));if(D.home)box.appendChild(h('a',{'class':'btn',href:D.home,text:'Volver a la tienda',style:'text-decoration:none'}));}
    app.appendChild(box)})
  .catch(function(e){err.textContent=e.message;btn.disabled=false;btn.textContent='Enviar mi opinión'});
};
if(D.focus){var f=document.getElementById('p'+D.focus);if(f)setTimeout(function(){f.scrollIntoView({block:'center'});var st=state.filter(function(s){return s.p.id===D.focus})[0];if(st&&st.rating)st.ta.focus()},50)}
</script></body></html>`;
}

function expiredHtml(store) {
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Link vencido</title></head>
<body style="font-family:Arial,sans-serif;text-align:center;padding:60px 20px;color:#333"><h1 style="font-size:22px">Este link ya no está disponible</h1>
<p>Podés dejar tu opinión desde la página del producto${store ? ' en ' + escH(store.name || 'la tienda') : ''}.</p></body></html>`;
}

module.exports = { withCoupons, couponAction, chatPhotoCoupon, pageData, TEMPLATE_TEXT, photoPct, DEFAULTS, cfgOf, migrate, sync, sendTest, preview, stats, submitPublic, submitFromOrder, requestByToken, existingFor, pageHtml, expiredHtml, statusFor };
