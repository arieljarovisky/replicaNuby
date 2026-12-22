// Envío de WhatsApp (Cloud API de Meta) y email (SMTP)
const nodemailer = require('nodemailer');
const { query } = require('./db');

const WA_VERSION = process.env.WA_API_VERSION || 'v21.0';

/** Normaliza un teléfono a formato internacional sin "+" (ej. Argentina: 549 + área + número). */
function normalizePhone(raw, defaultCountry = '54') {
  if (!raw) return null;
  let d = String(raw).replace(/\D/g, '');
  if (!d) return null;
  if (d.startsWith('00')) d = d.slice(2);
  if (defaultCountry === '54') {
    if (d.startsWith('54')) {
      d = d.slice(2);
    }
    if (d.startsWith('9') && d.length === 11) d = d.slice(1);
    if (d.startsWith('0')) d = d.slice(1);
    // Quita el "15" de celulares escritos en formato local (área de 2 a 4 dígitos + 15 + número)
    if (d.length === 12) {
      for (const areaLen of [2, 3, 4]) {
        if (d.substr(areaLen, 2) === '15') { d = d.slice(0, areaLen) + d.slice(areaLen + 2); break; }
      }
    }
    if (d.length !== 10) return null;
    return '549' + d;
  }
  if (!d.startsWith(defaultCountry) && d.length <= 11) d = defaultCountry + d;
  return d.length >= 10 && d.length <= 15 ? d : null;
}

function fill(template, vars) {
  return String(template || '').replace(/\{(\w+)\}/g, (_, k) => (vars[k] != null ? String(vars[k]) : ''));
}

// Contactos a los que nunca se les manda nada (config.blockedContacts: emails y teléfonos), salvo las pruebas
const blockCache = new Map();
async function blockedList(storeId) {
  const c = blockCache.get(String(storeId));
  if (c && Date.now() - c.t < 60000) return c.v;
  let v = [];
  try {
    const { query } = require('./db');
    const { rows } = await query("SELECT config->'blockedContacts' AS b FROM stores WHERE id=$1", [storeId]);
    v = Array.isArray(rows[0] && rows[0].b) ? rows[0].b : [];
  } catch (e) { v = []; }
  blockCache.set(String(storeId), { t: Date.now(), v });
  return v;
}
function clearBlockCache(storeId) { blockCache.delete(String(storeId)); }
const digits = (x) => String(x || '').replace(/\D/g, '');
async function isBlocked(storeId, recipient, kind) {
  if (!storeId || /test/i.test(String(kind || ''))) return false;
  const list = await blockedList(storeId);
  if (!list.length) return false;
  const r = String(recipient || '').trim().toLowerCase();
  const rd = digits(r);
  return list.some((x) => {
    x = String(x || '').trim().toLowerCase();
    if (!x) return false;
    if (x.indexOf('@') > -1) return x === r;
    const xd = digits(x);
    return xd.length >= 8 && rd.length >= 8 && xd.slice(-10) === rd.slice(-10); // mismo número aunque cambie el prefijo (+54 9 …)
  });
}
function blockedError() { const e = new Error('Contacto bloqueado: no se le mandan mensajes'); e.blocked = true; return e; }

async function log(storeId, channel, recipient, kind, status, error) {
  try {
    await query('INSERT INTO messages (store_id, channel, recipient, kind, status, error) VALUES ($1,$2,$3,$4,$5,$6)',
      [storeId, channel, recipient, kind, status, error ? String(error).slice(0, 500) : null]);
  } catch (e) { console.warn('log message', e.message); }
}

function whatsappConfigured() {
  return !!(process.env.WA_TOKEN && process.env.WA_PHONE_NUMBER_ID);
}

/**
 * Envía una plantilla aprobada por Meta.
 * tpl = { name, language, params: ["{name}", "{url}"] }
 */
async function sendWhatsAppTemplate(storeId, to, tpl, vars, kind) {
  if (!whatsappConfigured()) throw new Error('WhatsApp no configurado (faltan WA_TOKEN / WA_PHONE_NUMBER_ID)');
  if (!tpl || !tpl.name) throw new Error('Falta el nombre de la plantilla de WhatsApp');
  if (await isBlocked(storeId, to, kind)) { await log(storeId, 'whatsapp', to, kind, 'blocked'); throw blockedError(); }
  const parameters = (tpl.params || []).map((p) => ({ type: 'text', text: fill(p, vars).slice(0, 1000) || '-' }));
  const body = {
    messaging_product: 'whatsapp',
    to,
    type: 'template',
    template: {
      name: tpl.name,
      language: { code: tpl.language || 'es_AR' },
      components: parameters.length ? [{ type: 'body', parameters }] : []
    }
  };
  const res = await fetch(`https://graph.facebook.com/${WA_VERSION}/${process.env.WA_PHONE_NUMBER_ID}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.WA_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (data.error && (data.error.error_user_msg || data.error.message)) || `HTTP ${res.status}`;
    await log(storeId, 'whatsapp', to, kind, 'failed', msg);
    throw new Error(msg);
  }
  await log(storeId, 'whatsapp', to, kind, 'sent');
  return data;
}

// Texto de una plantilla aprobada en Meta (para la vista previa). Se guarda 10 minutos.
const tplCache = new Map();
async function graphGet(path) {
  const res = await fetch(`https://graph.facebook.com/${WA_VERSION}/${path}`, { headers: { Authorization: `Bearer ${process.env.WA_TOKEN}` } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data.error && data.error.message) || `HTTP ${res.status}`);
  return data;
}
let wabaCache = null;
async function wabaId() {
  if (process.env.WA_WABA_ID) return process.env.WA_WABA_ID;
  if (wabaCache) return wabaCache;
  const tried = [];
  // 1) Permisos del token
  try {
    const d = await graphGet(`debug_token?input_token=${encodeURIComponent(process.env.WA_TOKEN)}`);
    const ids = [];
    ((d.data && d.data.granular_scopes) || []).forEach((x) => { if (/whatsapp/.test(x.scope)) (x.target_ids || []).forEach((i) => ids.push(i)); });
    if (ids.length) return (wabaCache = ids[0]);
    tried.push('token sin cuentas');
  } catch (e) { tried.push('token: ' + e.message); }
  // 2) Cuentas de WhatsApp de los negocios del token, buscando la que tiene nuestro número
  try {
    const b = await graphGet('me/businesses?fields=id&limit=20');
    for (const biz of b.data || []) {
      for (const edge of ['owned_whatsapp_business_accounts', 'client_whatsapp_business_accounts']) {
        let w; try { w = await graphGet(`${biz.id}/${edge}?fields=id&limit=50`); } catch (e) { continue; }
        for (const acc of w.data || []) {
          try {
            const ph = await graphGet(`${acc.id}/phone_numbers?fields=id&limit=50`);
            if ((ph.data || []).some((x) => String(x.id) === String(process.env.WA_PHONE_NUMBER_ID))) return (wabaCache = acc.id);
          } catch (e) { /* sigue */ }
        }
      }
    }
    tried.push('negocios sin la cuenta');
  } catch (e) { tried.push('negocios: ' + e.message); }
  throw new Error('No encontré la cuenta de WhatsApp Business (' + tried.join(' · ') + '). Cargá WA_WABA_ID en Railway.');
}
// Registra una plantilla nueva en Meta (queda en revisión hasta que la aprueben)
async function createTemplate(def, waba) {
  if (!whatsappConfigured()) throw new Error('WhatsApp no configurado');
  const id = waba || await wabaId();
  const res = await fetch(`https://graph.facebook.com/${WA_VERSION}/${id}/message_templates`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.WA_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(def)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data.error && (data.error.error_user_msg || data.error.message)) || `HTTP ${res.status}`);
  tplCache.clear();
  return data;
}
async function templateStatus(name, waba) {
  const id = waba || await wabaId();
  const d = await graphGet(`${id}/message_templates?name=${encodeURIComponent(name)}&fields=name,language,status,rejected_reason&limit=20`);
  return d.data || [];
}

async function getTemplate(name, language) {
  if (!whatsappConfigured()) throw new Error('WhatsApp no configurado');
  const key = `${name}|${language}`;
  const hit = tplCache.get(key);
  if (hit && hit.exp > Date.now()) return hit.v;
  const id = await wabaId();
  const d = await graphGet(`${id}/message_templates?name=${encodeURIComponent(name)}&fields=name,language,status,components&limit=20`);
  const list = d.data || [];
  const t = list.find((x) => x.name === name && x.language === language) || list.find((x) => x.name === name);
  if (!t) throw new Error(`No existe la plantilla "${name}" en Meta`);
  const v = { status: t.status, language: t.language, components: t.components || [] };
  tplCache.set(key, { v, exp: Date.now() + 10 * 60000 });
  return v;
}

// Deja el mensaje enviado en el chat del bot de WhatsApp (para verlo en el panel de conversaciones)
async function logToBot(phone, name, text, source) {
  const url = process.env.BOT_LOG_URL, key = process.env.NUBEBOOST_LOG_KEY;
  if (!url || !key) return false;
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-log-key': key }, body: JSON.stringify({ phone, name, body: text, source: source || 'nubeboost' }) });
    return res.ok;
  } catch (e) { console.warn('logToBot', e.message); return false; }
}

// Le pregunta al bot si ese teléfono mandó un comprobante (o cualquier foto/archivo) desde una fecha.
// Tira error si el bot no contesta: quien llama no debe mandar el recordatorio en ese caso.
async function paymentSignals(phone, sinceMs) {
  const url = process.env.BOT_LOG_URL, key = process.env.NUBEBOOST_LOG_KEY;
  if (!url || !key || !phone) return { receiptAt: null, fileAt: null };
  const res = await fetch(new URL('/ext/payment-signals', url), {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-log-key': key },
    body: JSON.stringify({ phone, since: new Date(sinceMs).toISOString() }), signal: AbortSignal.timeout(10000)
  });
  if (!res.ok) throw new Error('el bot respondió ' + res.status);
  const d = await res.json();
  return { receiptAt: d.receipt_at ? Date.parse(d.receipt_at) : null, fileAt: d.file_at ? Date.parse(d.file_at) : null };
}

let transporter = null;
function emailConfigured() {
  return !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}
function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
    });
  }
  return transporter;
}

async function sendEmail(storeId, to, subject, html, kind, extra) {
  if (!emailConfigured()) throw new Error('Email no configurado (faltan SMTP_HOST / SMTP_USER / SMTP_PASS)');
  if (await isBlocked(storeId, to, kind)) { await log(storeId, 'email', to, kind, 'blocked'); throw blockedError(); }
  try {
    await getTransporter().sendMail(Object.assign({ from: process.env.SMTP_FROM || process.env.SMTP_USER, to, subject, html }, extra || {}));
    await log(storeId, 'email', to, kind, 'sent');
  } catch (e) {
    await log(storeId, 'email', to, kind, 'failed', e.message);
    throw e;
  }
}

module.exports = { isBlocked, clearBlockCache, createTemplate, templateStatus, getTemplate, logToBot, paymentSignals, normalizePhone, fill, sendWhatsAppTemplate, sendEmail, whatsappConfigured, emailConfigured };
