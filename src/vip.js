// Regalo para los mejores clientes: cupón personal de un solo uso, enviado por email y WhatsApp
const crypto = require('crypto');
const { query } = require('./db');
const tn = require('./tiendanube');
const msg = require('./messaging');

const escH = (v) => String(v == null ? '' : v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const firstName = (n) => { const f = String(n || '').trim().split(/\s+/)[0] || ''; return f ? f.charAt(0).toUpperCase() + f.slice(1).toLowerCase() : ''; };
const fmtDate = (ymd) => { const [y, m, d] = String(ymd).split('-'); return `${d}/${m}`; };
const isPaid = (o) => ['paid', 'authorized'].indexOf(String(o.payment_status || '').toLowerCase()) > -1 && o.status !== 'cancelled';

let ready = null;
function ensureTable() {
  if (!ready) ready = query(`CREATE TABLE IF NOT EXISTS vip_gifts (
      store_id BIGINT NOT NULL, campaign TEXT NOT NULL, email TEXT NOT NULL,
      name TEXT, phone TEXT, rank INT, total NUMERIC, orders INT,
      code TEXT, coupon_id BIGINT, percent NUMERIC, end_date TEXT,
      email_sent_at TIMESTAMPTZ, wa_sent_at TIMESTAMPTZ, error TEXT, used_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY (store_id, campaign, email));
    ALTER TABLE vip_gifts ADD COLUMN IF NOT EXISTS send_at TIMESTAMPTZ;
    ALTER TABLE vip_gifts ADD COLUMN IF NOT EXISTS send_opts JSONB;`);
  return ready;
}

const orderCache = new Map();
async function paidOrders(store, months) {
  const key = store.id + '|' + months;
  const hit = orderCache.get(key);
  if (hit && hit.exp > Date.now()) return hit.v;
  const orders = [];
  const min = months ? '&created_at_min=' + encodeURIComponent(new Date(Date.now() - months * 30.44 * 864e5).toISOString()) : '';
  for (let page = 1; page <= 40; page++) {
    let list;
    try { list = await tn.get(store, `/orders?per_page=200&page=${page}${min}&fields=id,number,payment_status,status,total,created_at,contact_email,contact_name,contact_phone,customer,coupon`); }
    catch (e) { if (e.status === 404) break; throw e; }
    if (!Array.isArray(list) || !list.length) break;
    orders.push(...list);
    if (list.length < 200) break;
  }
  orderCache.set(key, { v: orders, exp: Date.now() + 15 * 60000 });
  return orders;
}

async function topCustomers(store, months = 0) {
  const orders = await paidOrders(store, months);
  const by = new Map();
  for (const o of orders.filter(isPaid)) {
    const c = o.customer || {};
    const email = String(o.contact_email || c.email || '').trim().toLowerCase();
    if (!email) continue;
    const r = by.get(email) || { email, name: o.contact_name || c.name || '', phone: o.contact_phone || c.phone || '', orders: 0, total: 0, first: o.created_at, last: o.created_at };
    r.orders++; r.total += Number(o.total) || 0;
    if (o.created_at < r.first) r.first = o.created_at;
    if (o.created_at > r.last) { r.last = o.created_at; r.name = o.contact_name || r.name; r.phone = o.contact_phone || r.phone; }
    by.set(email, r);
  }
  return { ordersScanned: orders.length, list: [...by.values()].sort((a, b) => b.total - a.total || b.orders - a.orders) };
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
async function createCoupon(store, prefix, percent, endDate) {
  const today = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
  for (let attempt = 0; attempt < 3; attempt++) {
    let s = ''; for (let i = 0; i < 5; i++) s += CODE_CHARS[crypto.randomInt(0, CODE_CHARS.length)];
    const code = prefix + s;
    try {
      const res = await tn.post(store, '/coupons', { code, type: 'percentage', value: Number(percent).toFixed(2), max_uses: 1, start_date: today, end_date: endDate, combines_with_other_discounts: false, includes_shipping: false });
      return { code, id: res && res.id };
    } catch (e) { if (e.status === 422 && /code/i.test(e.message) && attempt < 2) continue; throw e; }
  }
}

// Crea los cupones de la campaña (no repite clientes que ya tienen el suyo)
// customers (opcional): lista elegida a mano [{ email, name, phone, total, orders }]; si no, los que más gastaron
async function prepare(store, { campaign, limit = 50, percent = 15, endDate, prefix = 'GRACIAS', months = 0, customers }) {
  await ensureTable();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(endDate || ''))) throw new Error('Falta la fecha de vencimiento (AAAA-MM-DD)');
  if (!(percent > 0 && percent <= 100)) throw new Error('Porcentaje inválido');
  const pre = String(prefix).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) + String(Math.round(percent));
  let top;
  if (Array.isArray(customers) && customers.length) {
    const seen = new Set();
    top = customers.map((c) => ({ email: String(c.email || '').trim().toLowerCase(), name: String(c.name || '').slice(0, 120), phone: String(c.phone || '').replace(/[^\d+]/g, '').slice(0, 20), total: Number(c.total) || 0, orders: Number(c.orders) || 0 }))
      .filter((c) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c.email) && !seen.has(c.email) && seen.add(c.email)).slice(0, 300);
  } else top = (await topCustomers(store, months)).list.slice(0, limit);
  const created = [], errors = [];
  for (let i = 0; i < top.length; i++) {
    const c = top[i];
    const ex = (await query('SELECT code FROM vip_gifts WHERE store_id=$1 AND campaign=$2 AND email=$3', [store.id, campaign, c.email])).rows[0];
    if (ex && ex.code) {
      // Ya tenía su cupón: se conserva el código y se actualizan sus datos y su puesto
      await query(`UPDATE vip_gifts SET name=COALESCE(NULLIF($4,''),name), phone=COALESCE(NULLIF($5,''),phone), rank=$6, total=$7, orders=$8 WHERE store_id=$1 AND campaign=$2 AND email=$3`,
        [store.id, campaign, c.email, c.name, c.phone, i + 1, c.total, c.orders]);
      continue;
    }
    try {
      const cp = await createCoupon(store, pre, percent, endDate);
      await query(`INSERT INTO vip_gifts (store_id, campaign, email, name, phone, rank, total, orders, code, coupon_id, percent, end_date)
                   VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
                   ON CONFLICT (store_id, campaign, email) DO UPDATE SET code=EXCLUDED.code, coupon_id=EXCLUDED.coupon_id`,
        [store.id, campaign, c.email, c.name, c.phone, i + 1, c.total, c.orders, cp.code, cp.id, percent, endDate]);
      created.push(cp.code);
    } catch (e) { errors.push(c.email + ': ' + e.message); }
  }
  return { created: created.length, errors, rows: await list_(store, campaign) };
}

async function list_(store, campaign) {
  await ensureTable();
  return (await query('SELECT * FROM vip_gifts WHERE store_id=$1 AND campaign=$2 ORDER BY rank', [store.id, campaign])).rows;
}

function vars(store, r) {
  return { name: firstName(r.name) || 'Hola', percent: Math.round(Number(r.percent)) + '%', code: r.code, until: fmtDate(r.end_date), url: tn.storeUrl(store) || '' };
}

// Diseño navideño (el mismo de Campañas): agradecimiento por el año + cupón personal
function xmasEmailHtml(store, r, cfg = {}) {
  const v = vars(store, r);
  const c = { id: 0, name: 'regalo-mejores-clientes', data: { email: {
    theme: 'navidad',
    title: cfg.title || '¡Gracias por elegirnos este año!',
    text: cfg.text || `Hola ${v.name === 'Hola' ? '' : v.name},\n\nEste año fuiste de las personas que más nos eligieron, y queremos agradecértelo de corazón. Por eso te preparamos un regalo de Navidad: ${v.percent} OFF en toda la tienda, con un código que es solo tuyo.\n\nUsalo para los regalos de las fiestas o para darte un gusto. ¡Gracias por acompañarnos!`,
    coupon: v.code, couponPct: Math.round(Number(r.percent)),
    couponText: `Código personal de un solo uso, vale hasta el ${v.until}. Ingresalo en el carrito, donde dice "Cupón de descuento". No se suma a otras promociones.`,
    button: 'Elegir mi regalo', url: v.url
  } } };
  return require('./campaigns').emailHtml(store, c, { name: r.name }, null);
}
function emailHtml(store, r, cfg = {}) {
  if (cfg.theme === 'navidad') return xmasEmailHtml(store, r, cfg);
  const v = vars(store, r);
  const sname = escH(store.name || 'Lupo');
  return `<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:30px 26px;color:#222;text-align:center">
    <p style="font-size:13px;letter-spacing:2px;color:#888;margin:0 0 10px">UN REGALO PARA VOS</p>
    <h2 style="margin:0 0 14px;font-size:24px">¡Gracias, ${escH(v.name)}! 💙</h2>
    <p style="font-size:15px;line-height:1.55;margin:0 0 22px">${escH(cfg.text || 'Sos de las personas que más nos eligieron y queremos agradecértelo. Te regalamos un descuento en toda la tienda, con un código que es solo tuyo.')}</p>
    <div style="font-size:42px;font-weight:bold;margin:0 0 6px">${escH(v.percent)} OFF</div>
    <p style="font-size:14px;color:#555;margin:0 0 16px">en toda la tienda, hasta el ${escH(v.until)}</p>
    <div style="display:inline-block;border:2px dashed #222;border-radius:10px;padding:12px 24px;font-size:22px;font-weight:bold;letter-spacing:2px">${escH(v.code)}</div>
    <p style="font-size:13px;color:#666;margin:10px 0 0">Ingresalo en el carrito, donde dice "Cupón de descuento".</p>
    ${v.url ? `<p style="margin:26px 0"><a href="${escH(v.url)}" style="background:#222;color:#fff;padding:14px 28px;border-radius:8px;text-decoration:none;font-weight:bold;font-size:15px">Elegir mi regalo</a></p>` : ''}
    <p style="font-size:12px;color:#888;margin:18px 0 0">Código personal de un solo uso. No se combina con otras promociones.<br>${sname}</p></div>`;
}

const TPL = { name: 'regalo_mejores_clientes', language: 'es_AR', params: ['{name}', '{percent}', '{code}', '{until}'] };

async function send(store, campaign, { email = true, whatsapp = true, only, cfg = {} } = {}) {
  const rows = (await list_(store, campaign)).filter((r) => r.code && (!only || only.includes(r.email)));
  const out = { email: 0, whatsapp: 0, errors: [] };
  for (const r of rows) {
    const v = vars(store, r);
    const errs = [];
    if (email && !r.email_sent_at) {
      try { await msg.sendEmail(store.id, r.email, cfg.subject || (cfg.theme === 'navidad' ? `${v.name === 'Hola' ? 'Gracias' : v.name + ', gracias'} por este año: te dejamos un regalo 🎁` : `${v.name}, te regalamos ${v.percent} OFF 💙`), emailHtml(store, r, cfg), 'vip_gift'); out.email++; await query('UPDATE vip_gifts SET email_sent_at=now() WHERE store_id=$1 AND campaign=$2 AND email=$3', [store.id, campaign, r.email]); }
      catch (e) { errs.push('Email: ' + e.message); }
    }
    if (whatsapp && !r.wa_sent_at) {
      const to = msg.normalizePhone(r.phone, '54');
      if (!to) errs.push('WhatsApp: sin teléfono válido');
      else {
        try {
          await msg.sendWhatsAppTemplate(store.id, to, cfg.template || TPL, v, 'vip_gift'); out.whatsapp++;
          await query('UPDATE vip_gifts SET wa_sent_at=now() WHERE store_id=$1 AND campaign=$2 AND email=$3', [store.id, campaign, r.email]);
          msg.logToBot(to, r.name || '', `Regalo mejores clientes: ${v.percent} OFF, código ${v.code}, vence ${v.until}`, 'regalo_mejores_clientes').catch(() => {});
        } catch (e) { errs.push('WhatsApp: ' + e.message); }
      }
    }
    if (errs.length) { out.errors.push(r.email + ' → ' + errs.join(' · ')); await query('UPDATE vip_gifts SET error=$4 WHERE store_id=$1 AND campaign=$2 AND email=$3', [store.id, campaign, r.email, errs.join(' · ').slice(0, 300)]); }
  }
  return out;
}

// Envío programado: marca a quiénes y cuándo; el reloj de la app lo manda a la hora
async function scheduleSend(store, campaign, { at, only, email = true, whatsapp = true, theme = '' }) {
  await ensureTable();
  const when = new Date(at);
  if (isNaN(when)) throw new Error('Fecha y hora inválidas');
  const emails = Array.isArray(only) ? only.map((x) => String(x).toLowerCase()) : null;
  const r = await query(`UPDATE vip_gifts SET send_at=$3, send_opts=$4 WHERE store_id=$1 AND campaign=$2 AND code IS NOT NULL
      AND ($5::text[] IS NULL OR email = ANY($5)) RETURNING email`,
    [store.id, campaign, when.toISOString(), JSON.stringify({ email: !!email, whatsapp: !!whatsapp, theme: theme === 'navidad' ? 'navidad' : '' }), emails]);
  return { scheduled: r.rowCount, at: when.toISOString() };
}
async function cancelSchedule(store, campaign) {
  await ensureTable();
  const r = await query('UPDATE vip_gifts SET send_at=NULL WHERE store_id=$1 AND campaign=$2 AND send_at IS NOT NULL', [store.id, campaign]);
  return { cancelled: r.rowCount };
}
let sending = false;
async function sendDue() {
  if (sending) return; sending = true;
  try {
    await ensureTable();
    const due = (await query(`SELECT store_id, campaign, send_opts, array_agg(email) AS emails FROM vip_gifts
        WHERE send_at IS NOT NULL AND send_at <= now() GROUP BY store_id, campaign, send_opts`)).rows;
    for (const d of due) {
      // Se saca de la cola antes de mandar: cada persona recibe un solo intento automático
      await query('UPDATE vip_gifts SET send_at=NULL WHERE store_id=$1 AND campaign=$2 AND email = ANY($3)', [d.store_id, d.campaign, d.emails]);
      const store = (await query('SELECT * FROM stores WHERE id=$1', [d.store_id])).rows[0];
      if (!store) continue;
      const o = d.send_opts || {};
      const out = await send(store, d.campaign, { email: o.email !== false, whatsapp: o.whatsapp !== false, only: d.emails, cfg: { theme: o.theme || '' } });
      console.log('Regalo programado enviado', d.store_id, d.campaign, JSON.stringify({ email: out.email, whatsapp: out.whatsapp, errores: out.errors.length }));
    }
  } finally { sending = false; }
}

// Qué cupones ya se usaron en pedidos pagados
async function usage(store, campaign) {
  const rows = await list_(store, campaign);
  if (!rows.length) return { rows, used: 0, revenue: 0 };
  const from = new Date(Math.min(...rows.map((r) => new Date(r.created_at).getTime())));
  const orders = [];
  for (let page = 1; page <= 10; page++) {
    let l; try { l = await tn.get(store, `/orders?per_page=200&page=${page}&created_at_min=${encodeURIComponent(from.toISOString())}&fields=id,number,payment_status,status,total,coupon,created_at`); } catch (e) { break; }
    if (!Array.isArray(l) || !l.length) break; orders.push(...l); if (l.length < 200) break;
  }
  const codes = new Map(rows.map((r) => [String(r.code).toUpperCase(), r]));
  let used = 0, revenue = 0; const usedBy = {};
  for (const o of orders.filter(isPaid)) for (const c of o.coupon || []) { const r = codes.get(String(c.code || '').toUpperCase()); if (r) { used++; revenue += Number(o.total) || 0; usedBy[r.email] = { order: o.number, total: Number(o.total) }; } }
  return { rows: rows.map((r) => ({ ...r, usedOrder: usedBy[r.email] || null })), used, revenue };
}

module.exports = { topCustomers, prepare, list: list_, send, emailHtml, usage, TPL, scheduleSend, cancelSchedule, sendDue };
