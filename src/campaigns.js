// Campañas de email y WhatsApp: público, envío en segundo plano, programación, bajas y resultados
const crypto = require('crypto');
const { query } = require('./db');
const tn = require('./tiendanube');
const msg = require('./messaging');
const vip = require('./vip');

const SECRET = process.env.SESSION_SECRET || crypto.createHash('sha256').update('nb:' + (process.env.ADMIN_PASSWORD || '')).digest('hex');
const escH = (v) => String(v == null ? '' : v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const firstName = (n) => { const f = String(n || '').trim().split(/\s+/)[0] || ''; return f ? f.charAt(0).toUpperCase() + f.slice(1).toLowerCase() : ''; };
const isPaid = (o) => ['paid', 'authorized'].indexOf(String(o.payment_status || '').toLowerCase()) > -1 && o.status !== 'cancelled';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function migrate() {
  await query(`
    CREATE TABLE IF NOT EXISTS campaigns (
      id SERIAL PRIMARY KEY,
      store_id BIGINT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft',
      data JSONB NOT NULL DEFAULT '{}'::jsonb,
      base_url TEXT,
      send_at TIMESTAMPTZ,
      started_at TIMESTAMPTZ,
      finished_at TIMESTAMPTZ,
      total INT NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS campaign_recipients (
      campaign_id INT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
      key TEXT NOT NULL,
      email TEXT, phone TEXT, name TEXT,
      email_status TEXT, wa_status TEXT, error TEXT, sent_at TIMESTAMPTZ,
      PRIMARY KEY (campaign_id, key)
    );
    CREATE TABLE IF NOT EXISTS campaign_unsubs (
      store_id BIGINT NOT NULL, email TEXT NOT NULL, campaign_id INT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY (store_id, email)
    );`);
}

/* ---------------- Público ---------------- */
// a = { buyers: { on, mode: 'all'|'recent'|'inactive', days, minOrders }, leads: { on }, carts: { on } }
async function buildAudience(store, a) {
  a = a || {};
  const by = new Map();
  const add = (src, r) => {
    const email = String(r.email || '').trim().toLowerCase();
    const phone = msg.normalizePhone(r.phone, '54');
    if (!email && !phone) return;
    const key = email || 'tel:' + phone;
    const cur = by.get(key) || (phone && !email ? null : null);
    if (cur) { if (!cur.phone && phone) cur.phone = phone; if (!cur.name && r.name) cur.name = r.name; cur.src.add(src); return; }
    by.set(key, { key, email: email || null, phone: phone || null, name: r.name || '', src: new Set([src]) });
  };
  let ordersScanned = 0;
  if (a.buyers && a.buyers.on) {
    const r = await vip.topCustomers(store, 0);
    ordersScanned = r.ordersScanned;
    const days = Math.max(Number(a.buyers.days) || 0, 0), cut = Date.now() - days * 864e5;
    const minOrders = Math.max(Number(a.buyers.minOrders) || 1, 1);
    r.list.forEach((c) => {
      const last = new Date(c.last).getTime();
      if (a.buyers.mode === 'recent' && days && last < cut) return;
      if (a.buyers.mode === 'inactive' && days && last >= cut) return;
      if (c.orders < minOrders) return;
      add('buyers', c);
    });
  }
  if (a.leads && a.leads.on) {
    (await query('SELECT email, name, phone FROM leads WHERE store_id=$1', [store.id])).rows.forEach((r) => add('leads', r));
  }
  if (a.carts && a.carts.on) {
    (await query(`SELECT email, name, phone FROM abandoned_carts WHERE store_id=$1 AND status NOT IN ('recovered','discarded') AND coalesce(error,'') <> 'ya compró'`, [store.id])).rows.forEach((r) => add('carts', r));
  }
  // Unifica teléfonos repetidos entre contactos con y sin email
  const withPhone = new Map();
  for (const r of by.values()) if (r.email && r.phone) withPhone.set(r.phone, r);
  for (const [k, r] of by) if (!r.email && withPhone.has(r.phone)) by.delete(k);
  const unsubs = new Set((await query('SELECT email FROM campaign_unsubs WHERE store_id=$1', [store.id])).rows.map((r) => r.email));
  const list = [];
  let removed = 0;
  for (const r of by.values()) {
    if (r.email && unsubs.has(r.email)) { r.email = null; if (!r.phone) { removed++; continue; } }
    list.push({ key: r.key, email: r.email, phone: r.phone, name: r.name, src: [...r.src] });
  }
  return { list, unsubscribed: removed, ordersScanned };
}

async function audienceSummary(store, a) {
  const { list, unsubscribed } = await buildAudience(store, a);
  return {
    total: list.length,
    email: list.filter((r) => r.email).length,
    whatsapp: list.filter((r) => r.phone).length,
    both: list.filter((r) => r.email && r.phone).length,
    unsubscribed,
    sample: list.slice(0, 6).map((r) => r.name || r.email || ('+' + r.phone))
  };
}

/* ---------------- Mensajes ---------------- */
function unsubToken(storeId, email) { return crypto.createHmac('sha256', SECRET).update(storeId + ':' + email).digest('hex').slice(0, 24); }
function unsubUrl(base, storeId, email, cid) { return `${base}/baja/${storeId}/${unsubToken(storeId, email)}?e=${encodeURIComponent(email)}&c=${cid || ''}`; }
function withUtm(url, slug) {
  if (!/^https?:\/\//.test(url || '')) return url;
  try { const u = new URL(url); u.searchParams.set('utm_source', 'nubeboost'); u.searchParams.set('utm_medium', 'email'); u.searchParams.set('utm_campaign', slug); return u.toString(); } catch (e) { return url; }
}
function slugOf(c) { return String(c.name || 'campana').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'campana'; }

// Diseño de marca para los emails: logo, color de botones y acento (Panel → Campañas → Diseño de tus emails)
const hexOk = (v) => /^#[0-9a-f]{6}$/i.test(v || '');
function brandOf(store) {
  const b = ((store && store.config) || {}).emailBrand || {};
  const d = (store && store.detected_style) || {};
  return {
    logo: /^https?:\/\//.test(b.logo || '') ? b.logo : '',
    logoWidth: Math.min(Math.max(Number(b.logoWidth) || 150, 60), 280),
    color: hexOk(b.color) ? b.color : hexOk(d.primary) ? d.primary : '#111111',
    accent: hexOk(b.accent) ? b.accent : '',
    bg: hexOk(b.bg) ? b.bg : '#f4f3ef',
    font: String(d.font || '').replace(/["<>;]/g, '').slice(0, 120)
  };
}
function emailHtml(store, c, r, unsub) {
  const e = (c.data && c.data.email) || {};
  if (e.theme === 'navidad') return xmasHtml(store, c, r, unsub);
  const B = brandOf(store);
  const name = firstName(r && r.name) || '';
  const fillN = (t) => String(t || '').replace(/\{name\}/g, name || '').replace(/\s+([,!.?])/g, '$1').replace(/^[,\s]+/, '');
  const color = hexOk(e.color) && e.color.toLowerCase() !== '#222222' ? e.color : B.color;
  const home = tn.storeUrl(store) || '';
  const url = withUtm(e.url || home, slugOf(c));
  const font = (B.font ? B.font + ',' : '') + 'Helvetica,Arial,sans-serif';
  const left = e.align === 'left';
  const paras = fillN(e.text).split(/\n{2,}/).map((p) => `<p style="font-size:16px;line-height:1.6;margin:0 0 14px;color:#333">${escH(p).replace(/\n/g, '<br>')}</p>`).join('');
  const logo = B.logo
    ? `<a href="${escH(withUtm(home, slugOf(c)) || '#')}" style="text-decoration:none"><img src="${escH(B.logo)}" alt="${escH(store.name || '')}" width="${B.logoWidth}" style="display:inline-block;width:${B.logoWidth}px;max-width:70%;height:auto;border:0"></a>`
    : `<span style="font-size:22px;font-weight:bold;letter-spacing:3px;color:#111">${escH(String(store.name || '').split('|')[0].trim().toUpperCase())}</span>`;
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:${B.bg}"><div style="font-family:${escH(font)};max-width:600px;margin:0 auto;padding:24px 12px">
  <div style="background:#fff;border-radius:14px;overflow:hidden;color:#222">
    ${B.accent ? `<div style="height:5px;background:${B.accent};line-height:5px;font-size:0">&nbsp;</div>` : ''}
    <div style="padding:26px 24px 20px;text-align:center;border-bottom:1px solid #eee">${logo}</div>
    ${e.image ? `${url ? `<a href="${escH(url)}">` : ''}<img src="${escH(e.image)}" alt="" style="display:block;width:100%;height:auto;border:0">${url ? '</a>' : ''}` : ''}
    <div style="padding:32px 30px 34px;text-align:${left ? 'left' : 'center'}">
      ${e.title ? `<h1 style="font-size:28px;line-height:1.2;margin:0 0 18px;color:#111;letter-spacing:-.3px">${escH(fillN(e.title))}</h1>` : ''}
      ${paras}
      ${e.coupon ? `<div style="margin:24px 0 6px"><div style="display:inline-block;border:2px dashed ${B.accent || color};border-radius:10px;padding:12px 26px;font-size:22px;font-weight:bold;letter-spacing:3px;color:#111">${escH(String(e.coupon).toUpperCase())}</div>
        <p style="font-size:13px;color:#777;margin:8px 0 0">${escH(e.couponText || 'Ingresalo en el carrito, donde dice "Cupón de descuento".')}</p></div>` : ''}
      ${url && e.button ? `<p style="margin:28px 0 0"><a href="${escH(url)}" style="display:inline-block;background:${color};color:#fff;padding:15px 34px;border-radius:8px;text-decoration:none;font-weight:bold;font-size:15px;letter-spacing:.3px">${escH(e.button)}</a></p>` : ''}
    </div>
  </div>
  <p style="font-size:12px;color:#888;text-align:center;line-height:1.6;margin:18px 0 0">${home ? `<a href="${escH(home)}" style="color:#555;font-weight:bold;text-decoration:none">${escH(home.replace(/^https?:\/\//, ''))}</a><br>` : ''}${escH(store.name || '')}${unsub ? `<br>Recibís este email porque compraste o te suscribiste en nuestra tienda. <a href="${escH(unsub)}" style="color:#888">No quiero recibir más emails</a>` : ''}</p>
</div></body></html>`;
}
// Diseño navideño: franja de bastón de caramelo, portada roja con copos, cupón como tarjeta de regalo
function xmasHtml(store, c, r, unsub) {
  const e = (c.data && c.data.email) || {};
  const B = brandOf(store);
  const name = firstName(r && r.name) || '';
  const fillN = (t) => String(t || '').replace(/\{name\}/g, name || '').replace(/\s+([,!.?])/g, '$1').replace(/^[,\s]+/, '');
  const RED = '#b3121f', GREEN = '#14532d', GOLD = '#c9a227';
  const btn = hexOk(e.color) && e.color.toLowerCase() !== '#222222' ? e.color : RED;
  const home = tn.storeUrl(store) || '';
  const url = withUtm(e.url || home, slugOf(c));
  const font = (B.font ? B.font + ',' : '') + 'Helvetica,Arial,sans-serif';
  const paras = fillN(e.text).split(/\n{2,}/).map((p) => `<p style="font-size:16px;line-height:1.65;margin:0 0 14px;color:#3a3a3a">${escH(p).replace(/\n/g, '<br>')}</p>`).join('');
  const logo = B.logo
    ? `<a href="${escH(withUtm(home, slugOf(c)) || '#')}" style="text-decoration:none"><img src="${escH(B.logo)}" alt="${escH(store.name || '')}" width="${B.logoWidth}" style="display:inline-block;width:${B.logoWidth}px;max-width:70%;height:auto;border:0"></a>`
    : `<span style="font-size:22px;font-weight:bold;letter-spacing:3px;color:#111">${escH(String(store.name || '').split('|')[0].trim().toUpperCase())}</span>`;
  const stripe = `<div style="height:12px;line-height:12px;font-size:0;background-color:${RED};background-image:repeating-linear-gradient(135deg,${RED} 0,${RED} 10px,#ffffff 10px,#ffffff 20px)">&nbsp;</div>`;
  const pct = Number(e.couponPct) || 0;
  const coupon = e.coupon ? `
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:26px auto 8px;border-collapse:separate">
        <tr><td align="center" style="padding:0 0 0">
          <span style="display:inline-block;background:${RED};color:#fff;font-size:12px;font-weight:bold;letter-spacing:2px;padding:7px 16px;border-radius:20px 20px 0 0">🎀 TU REGALO</span>
        </td></tr>
        <tr><td align="center" style="background:#fff8ea;border:2px dashed ${GOLD};border-radius:14px;padding:18px 34px 16px">
          ${pct ? `<div style="font-size:15px;font-weight:bold;color:${GREEN};letter-spacing:1px;margin:0 0 6px">${pct}% OFF</div>` : ''}
          <div style="font-size:26px;font-weight:bold;letter-spacing:4px;color:${RED};font-family:'Courier New',monospace">${escH(String(e.coupon).toUpperCase())}</div>
        </td></tr>
      </table>
      <p style="font-size:13px;color:#777;margin:6px 0 0">${escH(e.couponText || 'Ingresalo en el carrito, donde dice "Cupón de descuento".')}</p>` : '';
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:${GREEN}"><div style="background:${GREEN};font-family:${escH(font)};padding:22px 12px 26px">
  <div style="max-width:600px;margin:0 auto">
  <p style="text-align:center;color:#a7c4b0;font-size:16px;letter-spacing:10px;margin:0 0 14px">❄ ✦ ❄ ✦ ❄</p>
  <div style="background:#fff;border-radius:16px;overflow:hidden;color:#222">
    ${stripe}
    <div style="padding:24px 24px 18px;text-align:center">${logo}</div>
    <div style="background:${RED};padding:30px 26px 32px;text-align:center">
      <div style="color:#f3c9cd;font-size:15px;letter-spacing:8px;margin:0 0 10px">❄ ✦ ❄ ✦ ❄</div>
      <div style="font-size:52px;line-height:1;margin:0 0 12px">🎁</div>
      ${e.title ? `<h1 style="font-size:30px;line-height:1.2;margin:0;color:#fff;letter-spacing:-.3px">${escH(fillN(e.title))}</h1>` : ''}
      <div style="color:#f6dc8a;font-size:13px;font-weight:bold;letter-spacing:3px;margin:14px 0 0">🎄 FELICES FIESTAS 🎄</div>
    </div>
    ${e.image ? `${url ? `<a href="${escH(url)}">` : ''}<img src="${escH(e.image)}" alt="" style="display:block;width:100%;height:auto;border:0">${url ? '</a>' : ''}` : ''}
    <div style="padding:30px 30px 34px;text-align:center">
      ${paras}
      ${coupon}
      ${url && e.button ? `<p style="margin:28px 0 0"><a href="${escH(url)}" style="display:inline-block;background:${btn};color:#fff;padding:16px 36px;border-radius:30px;text-decoration:none;font-weight:bold;font-size:16px;letter-spacing:.3px">${escH(e.button)}</a></p>` : ''}
      <p style="margin:30px 0 0;font-size:22px;letter-spacing:6px">🎄⭐🎄</p>
      <p style="margin:6px 0 0;color:${GREEN};font-size:14px;font-weight:bold">¡Gracias por acompañarnos este año!</p>
    </div>
    ${stripe}
  </div>
  <p style="font-size:12px;color:#a7c4b0;text-align:center;line-height:1.6;margin:18px 0 0">${home ? `<a href="${escH(home)}" style="color:#ffffff;font-weight:bold;text-decoration:none">${escH(home.replace(/^https?:\/\//, ''))}</a><br>` : ''}${escH(store.name || '')}${unsub ? `<br>Recibís este email porque compraste o te suscribiste en nuestra tienda. <a href="${escH(unsub)}" style="color:#a7c4b0">No quiero recibir más emails</a>` : ''}</p>
  </div>
</div></body></html>`;
}

/* ---------------- Campaña de Navidad lista para revisar ---------------- */
// Cupón compartido (lo pueden usar todos) en Tiendanube. Si el código ya existe, se usa el que está.
async function createSharedCoupon(store, { code, percent, endDate }) {
  const today = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
  try {
    const res = await tn.post(store, '/coupons', { code, type: 'percentage', value: Number(percent).toFixed(2), start_date: today, end_date: endDate, combines_with_other_discounts: false, includes_shipping: false });
    return { id: res && res.id, created: true };
  } catch (e) {
    if (e.status === 422 && /code|c[oó]digo|exist|taken/i.test(e.message || '')) return { created: false, existed: true };
    throw e;
  }
}
const XMAS = { seed: 'xmas2026', code: 'NAVIDAD15', percent: 15, endDate: '2026-12-24' };
async function seedChristmas() {
  if (new Date() > new Date(XMAS.endDate + 'T23:59:59-03:00')) return;
  const stores = (await query('SELECT * FROM stores WHERE access_token IS NOT NULL AND uninstalled_at IS NULL')).rows;
  for (const store of stores) {
    const had = (await query(`SELECT 1 FROM campaigns WHERE store_id=$1 AND data->>'seed'=$2`, [store.id, XMAS.seed])).rows[0];
    if (had) continue;
    const url = tn.storeUrl(store) || '';
    const data = {
      seed: XMAS.seed,
      audience: { buyers: { on: true, mode: 'all', days: 90, minOrders: 1 }, leads: { on: true }, carts: { on: false } },
      channels: { email: true, whatsapp: false },
      email: {
        theme: 'navidad',
        subject: '{name}, te dejamos un regalo de Navidad 🎁',
        title: 'Un regalo de Navidad para vos',
        text: 'Hola {name},\n\nGracias por elegirnos este año. Para estas fiestas te preparamos un regalo: 15% OFF en toda la tienda con tu cupón.\n\nAprovechalo para los regalos de Navidad o para darte un gusto. Y si tu compra supera los $90.000, el envío es gratis.',
        coupon: XMAS.code, couponPct: XMAS.percent,
        couponText: 'Ingresalo en el carrito, donde dice "Cupón de descuento". Vale hasta el 24 de diciembre.',
        button: 'Elegir mi regalo', url, color: '', image: ''
      },
      wa: { mode: 'new', text: '¡Hola {name}! 🎄 Para estas fiestas te dejamos un regalo: *15% OFF* en toda la tienda con el cupón *NAVIDAD15*. Vale hasta el 24 de diciembre. 🎁', button: 'Elegir mi regalo', url, footer: '' }
    };
    try {
      const cp = await createSharedCoupon(store, XMAS);
      data.email.couponNote = cp.created ? 'Cupón creado en Tiendanube' : 'El cupón ya existía en Tiendanube';
    } catch (e) {
      data.email.couponNote = 'No se pudo crear el cupón en Tiendanube (' + (e.status || 'error') + ')';
      console.warn('cupón navidad', store.id, e.message);
    }
    await create(store, '🎁 Regalo de Navidad', data);
    console.log('Campaña de Navidad creada (borrador) para', store.id);
  }
}

function emailSubject(c, r) { return String(((c.data || {}).email || {}).subject || '').replace(/\{name\}/g, firstName(r && r.name) || '').replace(/\s+([,!.?])/g, '$1').replace(/^[,\s]+/, '').trim(); }

// WhatsApp: el texto de la campaña se registra en Meta como plantilla de marketing ({name} → {{1}})
function waTemplateDef(c) {
  const w = (c.data && c.data.wa) || {};
  const text = String(w.text || '').trim();
  const hasName = /\{name\}/.test(text);
  const body = text.replace(/\{name\}/g, '{{1}}');
  const comps = [{ type: 'BODY', text: body, ...(hasName ? { example: { body_text: [['Ana']] } } : {}) }];
  if (w.footer) comps.push({ type: 'FOOTER', text: String(w.footer).slice(0, 60) });
  if (w.button && /^https:\/\//.test(w.url || '')) comps.push({ type: 'BUTTONS', buttons: [{ type: 'URL', text: String(w.button).slice(0, 25), url: w.url }] });
  return { hasName, def: { language: 'es_AR', category: 'MARKETING', components: comps } };
}
function waSignature(c) { return crypto.createHash('sha1').update(JSON.stringify(waTemplateDef(c).def)).digest('hex').slice(0, 10); }
function waTpl(c) {
  const w = (c.data && c.data.wa) || {};
  if (w.mode === 'existing') return { name: w.tplName, language: w.tplLanguage || 'es_AR', params: Array.isArray(w.tplParams) ? w.tplParams : [] };
  const t = w.template || {};
  return { name: t.name, language: 'es_AR', params: waTemplateDef(c).hasName ? ['{name}'] : [] };
}
async function submitWaTemplate(store, c) {
  const w = (c.data && c.data.wa) || {};
  if (!String(w.text || '').trim()) throw new Error('Escribí el texto del WhatsApp');
  if (/^\s*\{name\}|\{name\}\s*[.!?]?\s*$/.test(w.text)) throw new Error('Meta no acepta que el mensaje empiece o termine con {name}. Agregá texto antes o después.');
  const sig = waSignature(c);
  const name = ('campana_' + c.id + '_' + sig).slice(0, 60);
  const { def } = waTemplateDef(c);
  let res;
  try { res = await msg.createTemplate(Object.assign({ name }, def)); }
  catch (e) { if (!/already exists|ya existe/i.test(e.message)) throw e; res = { status: 'PENDING' }; }
  const data = Object.assign({}, c.data, { wa: Object.assign({}, w, { template: { name, sig, status: res.status || 'PENDING', submittedAt: new Date().toISOString(), src: { text: w.text || '', footer: w.footer || '', button: w.button || '', url: w.url || '' } } }) });
  await query('UPDATE campaigns SET data=$2, updated_at=now() WHERE id=$1', [c.id, data]);
  return data.wa.template;
}
async function waTemplateStatus(store, c) {
  const w = (c.data && c.data.wa) || {};
  const name = w.mode === 'existing' ? w.tplName : (w.template && w.template.name);
  if (!name) return { status: 'NONE' };
  const outdated = w.mode !== 'existing' && w.template.sig !== waSignature(c);
  const list = await msg.templateStatus(name);
  const t = list[0];
  const status = t ? t.status : 'NOT_FOUND';
  if (w.mode !== 'existing' && w.template.status !== status) {
    const data = Object.assign({}, c.data, { wa: Object.assign({}, w, { template: Object.assign({}, w.template, { status }) }) });
    await query('UPDATE campaigns SET data=$2 WHERE id=$1', [c.id, data]);
  }
  return { name, status, reason: t && t.rejected_reason && t.rejected_reason !== 'NONE' ? t.rejected_reason : null, outdated };
}
function waPreviewText(c, r) {
  const w = (c.data && c.data.wa) || {};
  return String(w.text || '').replace(/\{name\}/g, firstName(r && r.name) || 'Ana');
}

/* ---------------- CRUD ---------------- */
async function list(store) {
  return (await query(`SELECT c.id, c.name, c.status, c.send_at, c.started_at, c.finished_at, c.total, c.created_at, c.data->'channels' AS channels,
      count(r.*) FILTER (WHERE r.email_status='sent')::int AS email_sent,
      count(r.*) FILTER (WHERE r.wa_status='sent')::int AS wa_sent,
      count(r.*) FILTER (WHERE r.email_status='failed' OR r.wa_status='failed')::int AS failed,
      count(r.*) FILTER (WHERE r.sent_at IS NOT NULL OR r.email_status IS NOT NULL OR r.wa_status IS NOT NULL)::int AS done
    FROM campaigns c LEFT JOIN campaign_recipients r ON r.campaign_id=c.id
    WHERE c.store_id=$1 GROUP BY c.id ORDER BY c.created_at DESC LIMIT 200`, [store.id])).rows;
}
async function get(store, id) {
  return (await query('SELECT * FROM campaigns WHERE store_id=$1 AND id=$2', [store.id, id])).rows[0] || null;
}
async function create(store, name, data) {
  return (await query('INSERT INTO campaigns (store_id, name, data) VALUES ($1,$2,$3) RETURNING *', [store.id, String(name || 'Campaña sin nombre').slice(0, 120), data || {}])).rows[0];
}
async function update(store, id, name, data) {
  const c = await get(store, id);
  if (!c) throw Object.assign(new Error('No existe la campaña'), { status: 404 });
  if (['sending', 'sent'].indexOf(c.status) > -1) throw new Error('La campaña ya se envió y no se puede cambiar. Duplicala para mandar otra.');
  // Se conserva la plantilla de WhatsApp ya enviada a Meta
  const keepTpl = c.data && c.data.wa && c.data.wa.template;
  if (keepTpl && data && data.wa && !data.wa.template) data.wa.template = keepTpl;
  return (await query('UPDATE campaigns SET name=$3, data=$4, updated_at=now() WHERE store_id=$1 AND id=$2 RETURNING *', [store.id, id, String(name || c.name).slice(0, 120), data || c.data])).rows[0];
}
async function remove(store, id) {
  const c = await get(store, id);
  if (c && c.status === 'sending') throw new Error('Pará el envío antes de borrarla');
  await query('DELETE FROM campaigns WHERE store_id=$1 AND id=$2', [store.id, id]);
}

/* ---------------- Envío ---------------- */
function checkReady(c) {
  const d = c.data || {}, ch = d.channels || {};
  if (!ch.email && !ch.whatsapp) throw new Error('Elegí por dónde mandar la campaña (email o WhatsApp)');
  if (ch.email) {
    if (!msg.emailConfigured()) throw new Error('El email no está configurado (faltan SMTP_HOST / SMTP_USER / SMTP_PASS en Railway)');
    if (!emailSubject(c, {}) || !String((d.email || {}).text || '').trim()) throw new Error('Al email le falta el asunto o el texto');
  }
  if (ch.whatsapp) {
    if (!msg.whatsappConfigured()) throw new Error('WhatsApp no está configurado (faltan WA_TOKEN / WA_PHONE_NUMBER_ID en Railway)');
    const w = d.wa || {};
    if (w.mode === 'existing') { if (!w.tplName) throw new Error('Escribí el nombre de la plantilla de WhatsApp'); }
    else {
      if (!w.template || !w.template.name) throw new Error('Primero mandá el mensaje de WhatsApp a aprobar en Meta');
      if (w.template.sig !== waSignature(c)) throw new Error('Cambiaste el texto del WhatsApp después de mandarlo a Meta: mandalo a aprobar de nuevo');
    }
  }
}

async function schedule(store, id, sendAt, base) {
  const c = await get(store, id);
  if (!c) throw Object.assign(new Error('No existe la campaña'), { status: 404 });
  if (['sending', 'sent'].indexOf(c.status) > -1) throw new Error('La campaña ya se envió');
  checkReady(c);
  if (c.data.channels.whatsapp && c.data.wa.mode !== 'existing') {
    const st = await waTemplateStatus(store, c);
    if (!sendAt && st.status !== 'APPROVED') throw new Error('Meta todavía no aprobó el mensaje de WhatsApp (estado: ' + st.status + '). Podés programarla para más tarde.');
  }
  const when = sendAt ? new Date(sendAt) : new Date();
  if (isNaN(when)) throw new Error('Fecha inválida');
  await query(`UPDATE campaigns SET status='scheduled', send_at=$3, base_url=$4, updated_at=now() WHERE store_id=$1 AND id=$2`, [store.id, id, when.toISOString(), base]);
  if (when.getTime() <= Date.now() + 5000) setImmediate(() => tick().catch((e) => console.warn('campañas', e.message)));
  return get(store, id);
}
async function cancel(store, id) {
  await query(`UPDATE campaigns SET status=CASE WHEN status='sending' THEN 'stopped' ELSE 'draft' END, send_at=NULL, updated_at=now() WHERE store_id=$1 AND id=$2 AND status IN ('scheduled','sending')`, [store.id, id]);
  return get(store, id);
}
async function resume(store, id) {
  await query(`UPDATE campaigns SET status='sending', updated_at=now() WHERE store_id=$1 AND id=$2 AND status='stopped'`, [store.id, id]);
  setImmediate(() => tick().catch(() => {}));
  return get(store, id);
}

const running = new Set();
async function run(campaignId) {
  if (running.has(campaignId)) return;
  running.add(campaignId);
  try {
    let c = (await query('SELECT * FROM campaigns WHERE id=$1', [campaignId])).rows[0];
    if (!c) return;
    const store = (await query('SELECT * FROM stores WHERE id=$1', [c.store_id])).rows[0];
    if (!store) return;
    if (c.status === 'scheduled') {
      // Se arma la lista una sola vez: si se reinicia el servidor, sigue desde donde quedó
      try { checkReady(c); } catch (e) { await query(`UPDATE campaigns SET status='failed', data=jsonb_set(data,'{error}',to_jsonb($2::text)) WHERE id=$1`, [c.id, e.message]); return; }
      if (c.data.channels.whatsapp && c.data.wa.mode !== 'existing') {
        let st = null; try { st = await waTemplateStatus(store, c); } catch (e) { /* reintenta luego */ }
        if (!st || st.status !== 'APPROVED') {
          if (st && st.status === 'REJECTED') await query(`UPDATE campaigns SET status='failed', data=jsonb_set(data,'{error}',to_jsonb($2::text)) WHERE id=$1`, [c.id, 'Meta rechazó el mensaje de WhatsApp' + (st.reason ? ': ' + st.reason : '')]);
          return; // espera la aprobación
        }
      }
      const { list: people } = await buildAudience(store, c.data.audience);
      const ch = c.data.channels;
      const targets = people.filter((p) => (ch.email && p.email) || (ch.whatsapp && p.phone));
      for (let i = 0; i < targets.length; i += 500) {
        const part = targets.slice(i, i + 500);
        await query(`INSERT INTO campaign_recipients (campaign_id, key, email, phone, name)
          SELECT $1, x.key, x.email, x.phone, x.name FROM jsonb_to_recordset($2::jsonb) AS x(key text, email text, phone text, name text) ON CONFLICT DO NOTHING`, [c.id, JSON.stringify(part)]);
      }
      await query(`UPDATE campaigns SET status='sending', started_at=now(), total=$2 WHERE id=$1`, [c.id, targets.length]);
      c = (await query('SELECT * FROM campaigns WHERE id=$1', [campaignId])).rows[0];
    }
    if (c.status !== 'sending') return;
    const ch = c.data.channels || {};
    const tpl = ch.whatsapp ? waTpl(c) : null;
    const base = c.base_url || '';
    const delay = Math.max(Number(process.env.CAMPAIGN_DELAY_MS) || 350, 0);
    for (;;) {
      const batch = (await query(`SELECT * FROM campaign_recipients WHERE campaign_id=$1 AND sent_at IS NULL ORDER BY key LIMIT 50`, [c.id])).rows;
      if (!batch.length) break;
      for (const r of batch) {
        const st = (await query('SELECT status FROM campaigns WHERE id=$1', [c.id])).rows[0];
        if (!st || st.status !== 'sending') return;
        let emailStatus = r.email_status, waStatus = r.wa_status;
        const errs = [];
        if (ch.email && r.email && !emailStatus) {
          const unsub = (await query('SELECT 1 FROM campaign_unsubs WHERE store_id=$1 AND email=$2', [store.id, r.email])).rows[0];
          if (unsub) emailStatus = 'unsubscribed';
          else {
            const u = unsubUrl(base, store.id, r.email, c.id);
            try {
              await msg.sendEmail(store.id, r.email, emailSubject(c, r), emailHtml(store, c, r, u), 'campaign_' + c.id, { headers: { 'List-Unsubscribe': `<${u}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } });
              emailStatus = 'sent';
            } catch (e) { emailStatus = 'failed'; errs.push('Email: ' + e.message); }
          }
        }
        if (ch.whatsapp && r.phone && !waStatus) {
          try { await msg.sendWhatsAppTemplate(store.id, r.phone, tpl, { name: firstName(r.name) || 'Hola' }, 'campaign_' + c.id); waStatus = 'sent'; msg.logToBot(r.phone, r.name || '', 'Campaña "' + c.name + '": ' + waPreviewText(c, r), 'campana').catch(() => {}); }
          catch (e) { waStatus = 'failed'; errs.push('WhatsApp: ' + e.message); }
        }
        await query(`UPDATE campaign_recipients SET email_status=$3, wa_status=$4, error=$5, sent_at=now() WHERE campaign_id=$1 AND key=$2`,
          [c.id, r.key, emailStatus, waStatus, errs.length ? errs.join(' · ').slice(0, 300) : null]);
        if (delay) await sleep(delay);
      }
    }
    await query(`UPDATE campaigns SET status='sent', finished_at=now() WHERE id=$1 AND status='sending'`, [c.id]);
  } catch (e) {
    console.warn('campaña', campaignId, e.message);
  } finally { running.delete(campaignId); }
}

async function tick() {
  const due = (await query(`SELECT id FROM campaigns WHERE (status='scheduled' AND send_at <= now()) OR status='sending'`)).rows;
  for (const d of due) if (!running.has(d.id)) run(d.id);
}
function start() {
  setTimeout(() => tick().catch(() => {}), 5000);
  setTimeout(() => seedChristmas().catch((e) => console.warn('navidad', e.message)), 8000);
  setInterval(() => tick().catch((e) => console.warn('campañas', e.message)), 60000);
  setInterval(() => vip.sendDue().catch((e) => console.warn('regalo programado', e.message)), 60000);
}

/* ---------------- Resultados ---------------- */
async function results(store, id) {
  const c = await get(store, id);
  if (!c) return null;
  const s = (await query(`SELECT count(*)::int AS total,
      count(*) FILTER (WHERE sent_at IS NOT NULL)::int AS done,
      count(*) FILTER (WHERE email_status='sent')::int AS email_sent,
      count(*) FILTER (WHERE wa_status='sent')::int AS wa_sent,
      count(*) FILTER (WHERE email_status='failed' OR wa_status='failed')::int AS failed
    FROM campaign_recipients WHERE campaign_id=$1`, [id])).rows[0];
  const unsubs = (await query('SELECT count(*)::int AS n FROM campaign_unsubs WHERE store_id=$1 AND campaign_id=$2', [store.id, id])).rows[0].n;
  const errs = (await query(`SELECT error, count(*)::int AS n FROM campaign_recipients WHERE campaign_id=$1 AND error IS NOT NULL GROUP BY error ORDER BY n DESC LIMIT 5`, [id])).rows;
  return { stats: s, unsubs, errors: errs };
}
// Ventas con el cupón de la campaña desde que se empezó a enviar
async function couponSales(store, c) {
  const code = String(((c.data || {}).email || {}).coupon || (c.data || {}).coupon || '').trim().toUpperCase();
  if (!code || !c.started_at) return null;
  const orders = [];
  for (let page = 1; page <= 10; page++) {
    let l; try { l = await tn.get(store, `/orders?per_page=200&page=${page}&created_at_min=${encodeURIComponent(new Date(c.started_at).toISOString())}&fields=id,payment_status,status,total,coupon`); } catch (e) { break; }
    if (!Array.isArray(l) || !l.length) break; orders.push(...l); if (l.length < 200) break;
  }
  let n = 0, revenue = 0;
  for (const o of orders.filter(isPaid)) if ((o.coupon || []).some((x) => String(x.code || '').toUpperCase() === code)) { n++; revenue += Number(o.total) || 0; }
  return { code, orders: n, revenue };
}

async function unsubscribe(storeId, email, token, cid) {
  email = String(email || '').trim().toLowerCase();
  if (!email || token !== unsubToken(storeId, email)) return false;
  await query('INSERT INTO campaign_unsubs (store_id, email, campaign_id) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [storeId, email, /^\d+$/.test(String(cid || '')) ? Number(cid) : null]);
  return true;
}

async function sendTest(store, c, { email, phone }) {
  const out = [];
  const fake = { name: 'Ana', email: email || 'prueba@ejemplo.com' };
  if (email) {
    await msg.sendEmail(store.id, email, '[Prueba] ' + emailSubject(c, fake), emailHtml(store, c, fake, null), 'campaign_test');
    out.push('email a ' + email);
  }
  if (phone) {
    const to = msg.normalizePhone(phone, '54');
    if (!to) throw new Error('El teléfono no es válido');
    await msg.sendWhatsAppTemplate(store.id, to, waTpl(c), { name: 'Ana' }, 'campaign_test');
    out.push('WhatsApp a +' + to);
  }
  if (!out.length) throw new Error('Poné un email o un teléfono para la prueba');
  return out;
}

module.exports = { brandOf, migrate, start, tick, buildAudience, audienceSummary, emailHtml, emailSubject, waPreviewText, waSignature, submitWaTemplate, waTemplateStatus,
  list, get, create, update, remove, schedule, cancel, resume, results, couponSales, unsubscribe, sendTest, checkReady, seedChristmas, createSharedCoupon };
