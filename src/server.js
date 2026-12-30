const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { query, migrate } = require('./db');
const tn = require('./tiendanube');
const jobs = require('./jobs');
const msg = require('./messaging');
const sf = require('./storefront');
const reviews = require('./reviews');
const bundles = require('./bundles');
const rr = require('./reviewRequests');
const flash = require('./flash');
const { salesSummary, todaySummary } = require('./sales');
const alerts = require('./alerts');
const { skinStats } = require('./skinStats');
const photos = require('./photos');
const photoPanel = require('./photoPanel');

const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.createHash('sha256').update('nb:' + (ADMIN_PASSWORD || '')).digest('hex');
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

function baseUrl(req) {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, '');
  if (process.env.RAILWAY_PUBLIC_DOMAIN) return `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`;
  return `${req.protocol}://${req.get('host')}`;
}

const app = express();
app.set('trust proxy', true);
app.disable('x-powered-by');

/* ------------------------------------------------------------------ */
/* Utilidades                                                          */
/* ------------------------------------------------------------------ */
function parseCookies(req) {
  const out = {};
  (req.headers.cookie || '').split(';').forEach((p) => {
    const i = p.indexOf('=');
    if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
  });
  return out;
}
function sign(value) { return crypto.createHmac('sha256', SESSION_SECRET).update(value).digest('hex'); }
function makeSession() {
  const exp = String(Date.now() + 30 * 86400000);
  return `${exp}.${sign(exp)}`;
}
function validSession(token) {
  if (!token) return false;
  const [exp, sig] = token.split('.');
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  const good = sign(exp);
  return sig.length === good.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good));
}
function requireAdmin(req, res, next) {
  if (validSession(parseCookies(req).nb_session)) return next();
  if (req.path.startsWith('/api/') || req.originalUrl.startsWith('/admin/api/')) return res.status(401).json({ error: 'No autorizado' });
  return res.redirect('/admin/login');
}

// Limitador simple en memoria
const buckets = new Map();
function rateLimit(limitPerMin) {
  return (req, res, next) => {
    const key = req.ip + ':' + req.path + ':' + limitPerMin;
    const now = Date.now();
    const b = buckets.get(key) || { n: 0, t: now };
    if (now - b.t > 60000) { b.n = 0; b.t = now; }
    b.n++;
    buckets.set(key, b);
    if (b.n > limitPerMin) return res.status(429).json({ error: 'Demasiadas solicitudes' });
    next();
  };
}
setInterval(() => { const now = Date.now(); for (const [k, b] of buckets) if (now - b.t > 120000) buckets.delete(k); }, 60000).unref();

function cors(req, res, next) {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, X-Import-Key');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
}

// Cache de tiendas para servir el widget rápido
const storeCache = new Map();
async function getStore(id, fresh) {
  if (!/^\d{1,15}$/.test(String(id))) return null;
  const c = storeCache.get(String(id));
  if (!fresh && c && Date.now() - c.t < 60000) return c.store;
  const { rows } = await query('SELECT * FROM stores WHERE id=$1', [id]);
  const store = rows[0] || null;
  storeCache.set(String(id), { store, t: Date.now() });
  return store;
}
function clean(v, max = 300) { return v == null ? null : String(v).trim().slice(0, max) || null; }

const asyncH = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/* ------------------------------------------------------------------ */
/* Webhooks (necesitan el body crudo para validar la firma)            */
/* ------------------------------------------------------------------ */
function verifyHmac(req) {
  const header = req.get('x-linkedstore-hmac-sha256');
  if (!header || !process.env.TN_CLIENT_SECRET) return false;
  const digest = crypto.createHmac('sha256', process.env.TN_CLIENT_SECRET).update(req.body).digest('hex');
  return header.length === digest.length && crypto.timingSafeEqual(Buffer.from(header), Buffer.from(digest));
}

app.post('/webhooks/:kind', express.raw({ type: '*/*', limit: '1mb' }), asyncH(async (req, res) => {
  if (!verifyHmac(req)) return res.status(401).send('firma inválida');
  let payload = {};
  try { payload = JSON.parse(req.body.toString('utf8')); } catch { return res.status(400).send('json'); }
  res.sendStatus(200); // Tiendanube exige respuesta en < 3 s: procesamos después

  setImmediate(async () => {
    try {
      const store = await getStore(payload.store_id, true);
      const kind = req.params.kind;
      if (kind === 'tiendanube') {
        if (!store) return;
        if (payload.event === 'product/updated') await jobs.processRestockForProduct(store, payload.id);
        else if (payload.event === 'order/created') { await jobs.handleOrderCreated(store, payload.id); await alerts.checkSales(store); }
        else if (payload.event === 'order/paid') await alerts.checkSales(store);
        else if (payload.event === 'app/uninstalled') {
          await query('UPDATE stores SET access_token=NULL, uninstalled_at=now() WHERE id=$1', [store.id]);
          storeCache.delete(String(store.id));
        }
      } else if (kind === 'store-redact') {
        await query('DELETE FROM stores WHERE id=$1', [payload.store_id]);
      } else if (kind === 'customers-redact') {
        const c = payload.customer || {};
        if (c.email) {
          await query('DELETE FROM leads WHERE store_id=$1 AND lower(email)=lower($2)', [payload.store_id, c.email]);
          await query('DELETE FROM restock_requests WHERE store_id=$1 AND lower(email)=lower($2)', [payload.store_id, c.email]);
          await query('UPDATE abandoned_carts SET email=NULL, phone=NULL, name=NULL WHERE store_id=$1 AND lower(email)=lower($2)', [payload.store_id, c.email]);
          await query('DELETE FROM review_requests WHERE store_id=$1 AND lower(email)=lower($2)', [payload.store_id, c.email]);
          await query('UPDATE reviews SET email=NULL WHERE store_id=$1 AND lower(email)=lower($2)', [payload.store_id, c.email]);
        }
      }
      // customers-data-request: los datos se pueden exportar desde el panel (CSV)
    } catch (e) { console.warn('webhook', req.params.kind, e.message); }
  });
}));

const smallJson = express.json({ limit: '200kb' });
// Las reseñas con fotos traen imágenes en el cuerpo: usan su propio límite más grande
const BIG_BODY = /\/reviews\/import$|\/media\/upload$|^\/api\/reviews\/submit$|^\/r\/[a-f0-9]{32}$|^\/api\/rr\/[a-f0-9]{32}$/;
app.use((req, res, next) => (BIG_BODY.test(req.path) ? next() : smallJson(req, res, next)));
const smallText = express.text({ type: 'text/plain', limit: '200kb' });
app.use((req, res, next) => (BIG_BODY.test(req.path) ? next() : smallText(req, res, next)));
const photoBody = express.text({ type: () => true, limit: '8mb' });

/* ------------------------------------------------------------------ */
/* Promos por cantidad: Tiendanube nos manda el carrito en cada cambio   */
/* ------------------------------------------------------------------ */
const bundleLog = [];
app.post('/discounts/callback', asyncH(async (req, res) => {
  const t0 = Date.now();
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const s = await getStore(body.store_id);
  if (!s || s.uninstalled_at || !s.access_token) return res.sendStatus(310); // tienda sin la app
  let out = null, error = null;
  try { out = await bundles.evaluate(s, body); } catch (e) { error = e.message; }
  bundleLog.unshift({ at: new Date().toISOString(), ms: Date.now() - t0, tier: body.execution_tier, items: (body.products || []).map((p) => `${p.product_id}x${p.quantity}`).join(' '), commands: out ? out.commands.map((c) => c.command + ':' + ((c.specs && c.specs.line_items) || c.line_items || []).length).join(' ') : 'nada', error });
  bundleLog.length = Math.min(bundleLog.length, 30);
  if (!out) return res.sendStatus(204);
  res.json(out);
}));

/* ------------------------------------------------------------------ */
/* Instalación (OAuth)                                                 */
/* ------------------------------------------------------------------ */
app.get('/install', (req, res) => {
  if (!process.env.TN_APP_ID) return res.status(500).send('Falta configurar TN_APP_ID');
  const state = crypto.randomBytes(16).toString('hex');
  res.set('Set-Cookie', `nb_state=${state}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`);
  res.redirect(tn.authorizeUrl(state));
});

app.get('/oauth/callback', asyncH(async (req, res) => {
  const { code, state } = req.query;
  if (!code) return res.status(400).send('Falta el código de autorización');
  const expected = parseCookies(req).nb_state;
  // Si la instalación empezó desde Tiendanube (sin pasar por /install) no hay cookie; se acepta igual.
  if (expected && state && expected !== state) return res.status(400).send('El estado no coincide. Volvé a intentar.');

  const { accessToken, scope, storeId } = await tn.exchangeCode(code);
  const temp = { id: storeId, access_token: accessToken };
  let info = {};
  try { info = (await tn.get(temp, '/store')) || {}; } catch (e) { console.warn('store info', e.message); }
  const name = tn.pickLang(info.name) || `Tienda ${storeId}`;
  const domain = (info.domains || []).find((d) => !/mitiendanube\.com$|nuvemshop\.com\.br$/i.test(d)) || info.original_domain || (info.domains && info.domains[0]) || null;

  await query(
    `INSERT INTO stores (id, name, domain, access_token, scope, installed_at, uninstalled_at)
     VALUES ($1,$2,$3,$4,$5,now(),NULL)
     ON CONFLICT (id) DO UPDATE SET name=$2, domain=COALESCE($3, stores.domain), access_token=$4, scope=$5, uninstalled_at=NULL`,
    [storeId, name, domain, accessToken, scope]
  );
  storeCache.delete(String(storeId));
  await tn.registerWebhooks({ id: storeId, access_token: accessToken }, baseUrl(req));
  if (process.env.TN_SCRIPT_ID) {
    try { await tn.post({ id: storeId, access_token: accessToken }, '/scripts', { script_id: Number(process.env.TN_SCRIPT_ID), query_params: '{}' }); }
    catch (e) { console.warn('script', e.message); }
  }
  res.set('Set-Cookie', 'nb_state=; Path=/; Max-Age=0');
  res.redirect(`/admin#/store/${storeId}`);
}));

/* ------------------------------------------------------------------ */
/* API pública (la usa el script en la tienda)                         */
/* ------------------------------------------------------------------ */
// skins.js y skins-tienda.js (diseño nuevo de la tienda) van antes: widget.js los usa al arrancar
const widgetSource = () => ['skins.js', 'skins-tienda.js', 'widget.js'].map((f) => fs.readFileSync(path.join(PUBLIC_DIR, f), 'utf8')).join('\n');
let widgetCache = { src: widgetSource(), t: Date.now() };

app.get('/w/:storeId.js', asyncH(async (req, res) => {
  const store = await getStore(req.params.storeId);
  res.type('application/javascript');
  if (!store) return res.status(404).send('/* tienda no encontrada */');
  if (process.env.NODE_ENV !== 'production' && Date.now() - widgetCache.t > 2000) widgetCache = { src: widgetSource(), t: Date.now() };
  const cfg = { ...(store.config || {}) };
  delete cfg.abandoned; // configuración solo del servidor
  delete cfg.reviewRequest;
  if (cfg.popup) {
    const { forwardWebhook, ...pub } = cfg.popup;
    cfg.popup = pub;
  }
  if (cfg.restock) {
    const { whatsappTemplate, emailSubject, emailBody, emailColor, ...pub } = cfg.restock;
    cfg.restock = pub;
  }
  // Tablas de talles por categoría: se resuelve aquí qué tabla le toca a cada producto
  const byCat = cfg.sizeChart && Array.isArray(cfg.sizeChart.byCategory) ? cfg.sizeChart.byCategory.filter((r) => r && r.category && r.chart) : [];
  if (byCat.length) {
    const pc = await Promise.race([sf.productCategories(store).catch(() => ({})), new Promise((r) => setTimeout(() => r(null), 1500))]);
    if (pc) {
      const map = {};
      Object.keys(pc).forEach((pid) => { const r = byCat.find((x) => pc[pid].indexOf(String(x.category)) > -1); if (r) map[pid] = r.chart; });
      cfg.sizeChart = { ...cfg.sizeChart, byProductCategory: map };
    }
  }
  const boot = `window.TW_SERVER=${JSON.stringify({ api: baseUrl(req), store: String(store.id) })};` +
    `window.TW_REMOTE_CONFIG=${JSON.stringify(cfg).replace(/</g, '\\u003c')};\n`;
  res.set('Cache-Control', 'public, max-age=120');
  res.send(boot + widgetCache.src);
}));

app.use('/api', cors);

const EVENT_TYPES = new Set(['pageview', 'popup_view', 'popup_close', 'sticky_add', 'whatsapp_click', 'size_chart_open', 'restock_view', 'countdown_click', 'add_to_cart', 'wishlist_add', 'reel_click', 'view360_open', 'launcher_click', 'scratch_reveal', 'size_missing', 'upsell_click', 'home_cat', 'flash_click', 'skin_view', 'size_filter']);

app.post('/api/e', rateLimit(240), asyncH(async (req, res) => {
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { return res.sendStatus(400); } }
  const store = await getStore(body && body.s);
  if (!store) return res.sendStatus(404);
  const visitor = clean(body.v, 64);
  const evs = (Array.isArray(body.ev) ? body.ev : []).slice(0, 20).filter((e) => e && EVENT_TYPES.has(e.t));
  for (const e of evs) {
    const meta = e.m && typeof e.m === 'object' ? JSON.stringify(e.m).slice(0, 1000) : null;
    await query('INSERT INTO events (store_id, type, visitor, meta) VALUES ($1,$2,$3,$4)', [store.id, e.t, visitor, meta]);
  }
  res.sendStatus(204);
}));

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

app.post('/api/scratch', rateLimit(20), asyncH(async (req, res) => {
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { return res.sendStatus(400); } }
  const store = await getStore(b && b.s);
  if (!store) return res.status(404).json({ error: 'tienda' });
  try { res.json(sf.scratchPrize(store, b)); } catch (e) { res.status(400).json({ error: e.message }); }
}));

app.post('/api/lead', rateLimit(10), asyncH(async (req, res) => {
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { return res.sendStatus(400); } }
  const store = await getStore(b && b.s);
  if (!store) return res.status(404).json({ error: 'tienda' });
  const email = clean(b.email, 200);
  if (!email || !EMAIL_RE.test(email)) return res.status(400).json({ error: 'Revisá el email' });
  try {
    res.json(await sf.handleLead(store, { ...b, email }));
  } catch (e) {
    console.warn('lead', store.id, e.message);
    res.status(400).json({ error: 'No pudimos procesar tu registro. Probá de nuevo.' });
  }
}));

app.post('/api/style', rateLimit(20), asyncH(async (req, res) => {
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { return res.sendStatus(400); } }
  const store = await getStore(b && b.s);
  if (!store || !b.style || typeof b.style !== 'object') return res.sendStatus(400);
  const hex = (v) => (/^#[0-9a-f]{6}$/i.test(v || '') ? v : null);
  const style = {
    font: clean(b.style.font, 200), text: hex(b.style.text), primary: hex(b.style.primary),
    origin: /^https:\/\/[a-z0-9.-]+$/i.test(b.style.origin || '') ? b.style.origin : (store.detected_style && store.detected_style.origin) || null,
    primaryText: hex(b.style.primaryText), radius: /^\d{1,2}(\.\d+)?px$/.test(b.style.radius || '') ? b.style.radius : null,
    at: new Date().toISOString()
  };
  await query('UPDATE stores SET detected_style=$2 WHERE id=$1', [store.id, JSON.stringify(style)]);
  res.sendStatus(204);
}));

app.get('/api/live', rateLimit(120), asyncH(async (req, res) => {
  const store = await getStore(req.query.s);
  if (!store) return res.sendStatus(404);
  res.set('Cache-Control', 'public, max-age=30');
  res.json({ n: await sf.liveViewers(store, req.query.p) });
}));

app.get('/api/recent-sales', rateLimit(60), asyncH(async (req, res) => {
  const store = await getStore(req.query.s);
  if (!store) return res.sendStatus(404);
  let list = [];
  try { list = await sf.recentSales(store); } catch (e) { console.warn('ventas', e.message); }
  res.set('Cache-Control', 'public, max-age=300');
  res.json(list);
}));

app.get('/api/products', rateLimit(60), asyncH(async (req, res) => {
  const store = await getStore(req.query.s);
  if (!store) return res.sendStatus(404);
  const ids = String(req.query.ids || '').split(',').map((x) => x.trim()).filter((x) => /^\d{1,15}$/.test(x));
  res.set('Cache-Control', 'public, max-age=600');
  res.json(await sf.products(store, ids));
}));

app.get('/api/upsell', rateLimit(60), asyncH(async (req, res) => {
  const store = await getStore(req.query.s);
  if (!store) return res.sendStatus(404);
  let list = [];
  try { list = await sf.upsell(store); } catch (e) { console.warn('upsell', e.message); }
  res.set('Cache-Control', 'public, max-age=600');
  res.json(list);
}));

// Ofertas relámpago de hoy (se eligen solas cada día)
app.get('/api/flash', rateLimit(120), asyncH(async (req, res) => {
  const store = await getStore(req.query.s);
  if (!store) return res.sendStatus(404);
  let out = { items: [] };
  try { out = await flash.publicDeals(store); } catch (e) { console.warn('flash', e.message); }
  res.set('Cache-Control', 'public, max-age=120');
  res.json(out);
}));

app.get('/api/product-tags', rateLimit(60), asyncH(async (req, res) => {
  const store = await getStore(req.query.s);
  if (!store) return res.sendStatus(404);
  let map = {};
  try { map = await sf.productTags(store); } catch (e) { console.warn('tags', e.message); }
  res.set('Cache-Control', 'public, max-age=1800');
  res.json(map);
}));

app.post('/api/restock', rateLimit(10), asyncH(async (req, res) => {
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { return res.sendStatus(400); } }
  const store = await getStore(b && b.s);
  if (!store) return res.status(404).json({ error: 'tienda' });
  const email = clean(b.email, 200);
  const phone = clean(b.phone, 40);
  if (email && !EMAIL_RE.test(email)) return res.status(400).json({ error: 'Revisá el email' });
  if (!email && !phone) return res.status(400).json({ error: 'Dejanos un email o WhatsApp' });
  if (phone && !msg.normalizePhone(phone, ((store.config || {}).restock || {}).defaultCountry || '54')) {
    return res.status(400).json({ error: 'Revisá el número de WhatsApp (con código de área)' });
  }
  const pid = Number(b.product_id), vid = Number(b.variant_id);
  if (!pid || !vid) return res.status(400).json({ error: 'producto' });
  try {
    await query(
      `INSERT INTO restock_requests (store_id, product_id, variant_id, product_name, variant_label, url, email, phone)
       VALUES ($1,$2,$3,$4,$5,$6,lower($7),$8)`,
      [store.id, pid, vid, clean(b.product_name, 200), clean(b.variant_label, 120), clean(b.url, 500), email, phone]
    );
  } catch (e) {
    if (e.code !== '23505') throw e; // ya estaba anotado: lo tomamos como éxito
  }
  res.json({ ok: true });
}));

app.get('/api/reviews', rateLimit(120), asyncH(async (req, res) => {
  const store = await getStore(req.query.s);
  if (!store) return res.sendStatus(404);
  res.set('Cache-Control', 'public, max-age=120');
  res.json(await reviews.productReviews(store, req.query.p, Number(req.query.page) || 1, Math.min(20, Number(req.query.per) || 6)));
}));

app.get('/api/reviews/summary', rateLimit(120), asyncH(async (req, res) => {
  const store = await getStore(req.query.s);
  if (!store) return res.sendStatus(404);
  res.set('Cache-Control', 'public, max-age=300');
  res.json(await reviews.summaries(store, String(req.query.ids || '').split(',')));
}));

// Fotos de reseñas: llegan como data URL (ya achicadas en el navegador)
function imageSaver(storeId, req) {
  return (d) => {
    const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(d || ''));
    if (!m) return null;
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length < 100 || buf.length > 2.5 * 1024 * 1024) return null;
    const isJpg = buf[0] === 0xff && buf[1] === 0xd8, isPng = buf[0] === 0x89 && buf[1] === 0x50, isWebp = buf.slice(8, 12).toString() === 'WEBP';
    const type = isJpg ? 'image/jpeg' : isPng ? 'image/png' : isWebp ? 'image/webp' : null;
    if (!type) return null;
    const name = mediaName(storeId, type);
    fs.writeFileSync(path.join(MEDIA_DIR, name), buf);
    return `${baseUrl(req)}/media/${name}`;
  };
}
function parseBody(req) {
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { return null; } }
  return b && typeof b === 'object' ? b : null;
}
function sendErr(res, e) {
  if (e.status === 400) return res.status(400).json({ error: e.message });
  throw e;
}

// Formulario "Escribir una opinión" de la página de producto
app.post('/api/reviews/submit', rateLimit(6), photoBody, asyncH(async (req, res) => {
  const b = parseBody(req);
  const store = b && await getStore(b.s);
  if (!store) return res.status(404).json({ error: 'tienda' });
  try { res.json(await rr.submitPublic(store, b, req.ip, imageSaver(store.id, req))); } catch (e) { sendErr(res, e); }
}));

// Formulario del pedido de reseña dentro de la tienda (lo abre el widget con ?opinar=TOKEN)
app.get('/api/rr/:token', rateLimit(60), asyncH(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const row = await rr.requestByToken(req.params.token);
  const store = row && await getStore(row.store_id);
  if (!row || !store || String(store.id) !== String(req.query.store)) return res.status(404).json({ error: 'Este link ya no está disponible' });
  res.json(rr.pageData(store, row, await rr.existingFor(row), req.query));
}));
app.post('/api/rr/:token', rateLimit(10), photoBody, asyncH(async (req, res) => {
  const b = parseBody(req);
  const row = await rr.requestByToken(req.params.token);
  const store = row && await getStore(row.store_id, true);
  if (!row || !store || !b || String(store.id) !== String(b.s)) return res.status(404).json({ error: 'Este link ya no está disponible' });
  try { res.json(await rr.submitFromOrder(store, row, b, imageSaver(store.id, req))); } catch (e) { sendErr(res, e); }
}));

// Link del email / WhatsApp de pedido de reseña (versión anterior, en el dominio de la app)
app.get('/r/:token', rateLimit(60), asyncH(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const row = await rr.requestByToken(req.params.token);
  const store = row && await getStore(row.store_id);
  if (!row || !store) return res.status(404).send(rr.expiredHtml(store));
  res.send(rr.pageHtml(store, row, await rr.existingFor(row), req.query));
}));
app.post('/r/:token', rateLimit(10), photoBody, asyncH(async (req, res) => {
  const b = parseBody(req);
  const row = await rr.requestByToken(req.params.token);
  const store = row && await getStore(row.store_id, true);
  if (!row || !store) return res.status(404).json({ error: 'Este link ya no está disponible' });
  if (!b) return res.status(400).json({ error: 'datos' });
  try { res.json(await rr.submitFromOrder(store, row, b, imageSaver(store.id, req))); } catch (e) { sendErr(res, e); }
}));

// El bot de WhatsApp pide el cupón de quien mandó la foto de su compra por el chat
app.post('/ext/photo-coupon', rateLimit(60), express.json({ limit: '10kb' }), asyncH(async (req, res) => {
  const key = Buffer.from(process.env.NUBEBOOST_LOG_KEY || ''), given = Buffer.from(String(req.get('x-log-key') || ''));
  if (!key.length || given.length !== key.length || !crypto.timingSafeEqual(given, key)) return res.sendStatus(401);
  try { res.json(await rr.chatPhotoCoupon(getStore, (req.body || {}).phone)); } catch (e) { sendErr(res, e); }
}));

// Importación puntual desde otra app (p. ej. Nuby). Solo funciona mientras exista IMPORT_KEY en el servidor.
app.post('/api/reviews/import', express.json({ limit: '5mb' }), asyncH(async (req, res) => {
  const key = process.env.IMPORT_KEY;
  const given = String(req.get('x-import-key') || '');
  if (!key || given.length !== key.length || !crypto.timingSafeEqual(Buffer.from(given), Buffer.from(key))) return res.sendStatus(401);
  const store = await getStore(req.body && req.body.s, true);
  if (!store || !Array.isArray(req.body.items)) return res.status(400).json({ error: 'datos' });
  res.json(await reviews.importReviews(store, req.body.items.slice(0, 5000), String(req.body.source || 'nuby').slice(0, 20)));
}));

/* ------------------------------------------------------------------ */
/* Panel de administración                                             */
/* ------------------------------------------------------------------ */
app.get('/', (req, res) => res.redirect('/admin'));
// App instalable: el service worker va en la raíz para poder abarcar /admin
app.get('/sw.js', (req, res) => res.set('Cache-Control', 'no-cache').sendFile(path.join(PUBLIC_DIR, 'sw.js')));
app.get('/health', (req, res) => res.json({ ok: true }));

app.get('/admin/login', (req, res) => res.sendFile(path.join(PUBLIC_DIR, 'login.html')));
app.post('/admin/login', express.urlencoded({ extended: false }), rateLimit(10), (req, res) => {
  const pass = (req.body && req.body.password) || '';
  if (!ADMIN_PASSWORD) return res.status(500).send('Configurá la variable ADMIN_PASSWORD');
  const a = crypto.createHash('sha256').update(pass).digest();
  const b = crypto.createHash('sha256').update(ADMIN_PASSWORD).digest();
  if (!crypto.timingSafeEqual(a, b)) return res.redirect('/admin/login?error=1');
  res.set('Set-Cookie', `nb_session=${makeSession()}; Path=/; HttpOnly; ${req.secure ? 'Secure; ' : ''}SameSite=Lax; Max-Age=${30 * 86400}`);
  res.redirect('/admin');
});
app.post('/admin/logout', (req, res) => {
  res.set('Set-Cookie', 'nb_session=; Path=/; Max-Age=0');
  res.redirect('/admin/login');
});

app.post('/admin/api/stores/:id/media/upload', requireAdmin, express.raw({ type: () => true, limit: '150mb' }), asyncH(async (req, res) => {
  const s = await getStore(req.params.id, true);
  if (!s) return res.status(404).json({ error: 'Tienda no encontrada' });
  const type = String(req.get('content-type') || '').split(';')[0].trim();
  if (!MEDIA_TYPES[type]) return res.status(400).json({ error: 'Solo videos (mp4, webm, mov) o imágenes' });
  if (!req.body || !req.body.length) return res.status(400).json({ error: 'Archivo vacío' });
  const name = mediaName(s.id, type);
  fs.writeFileSync(path.join(MEDIA_DIR, name), req.body);
  res.json({ url: `${baseUrl(req)}/media/${name}`, size: req.body.length });
}));

// El panel lee los valores por defecto de widget.js: se pide con la versión del arranque para que el navegador no use uno viejo
const BOOT_VERSION = Date.now().toString(36);
app.get('/admin', requireAdmin, (req, res) => {
  const html = fs.readFileSync(path.join(PUBLIC_DIR, 'admin.html'), 'utf8').replace('src="/static/widget.js"', `src="/static/widget.js?v=${BOOT_VERSION}"`).replace('src="/static/admin-photos.js"', `src="/static/admin-photos.js?v=${BOOT_VERSION}"`);
  res.set('Cache-Control', 'no-cache').type('html').send(html);
});
app.get('/admin/preview', requireAdmin, (req, res) => res.sendFile(path.join(PUBLIC_DIR, 'preview.html')));

const admin = express.Router();
admin.use(requireAdmin);

admin.get('/status', (req, res) => res.json({
  baseUrl: baseUrl(req),
  tiendanube: !!(process.env.TN_APP_ID && process.env.TN_CLIENT_SECRET),
  whatsapp: msg.whatsappConfigured(),
  email: msg.emailConfigured()
}));

admin.get('/stores', asyncH(async (req, res) => {
  const { rows } = await query('SELECT id, name, domain, installed_at, uninstalled_at, (access_token IS NOT NULL) AS connected FROM stores ORDER BY installed_at');
  res.json(rows);
}));

// Alta manual (para usar los widgets antes de conectar la app de Tiendanube)
admin.post('/stores', asyncH(async (req, res) => {
  const id = String(req.body.id || '').trim();
  if (!/^\d{1,15}$/.test(id)) return res.status(400).json({ error: 'El ID de tienda es un número (lo ves en Mi cuenta en el admin de Tiendanube)' });
  await query('INSERT INTO stores (id, name, domain) VALUES ($1,$2,$3) ON CONFLICT (id) DO NOTHING',
    [id, clean(req.body.name, 100) || `Tienda ${id}`, clean(req.body.domain, 200)]);
  res.json({ ok: true, id });
}));

async function storeParam(req, res) {
  const s = await getStore(req.params.id, true);
  if (!s) { res.status(404).json({ error: 'Tienda no encontrada' }); return null; }
  return s;
}

admin.get('/stores/:id/config', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  res.json({ store: { id: s.id, name: s.name, domain: s.domain, connected: !!s.access_token, scope: s.scope || '' }, config: s.config || {}, detectedStyle: s.detected_style || null });
}));

admin.put('/stores/:id/config', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  const cfg = req.body && req.body.config;
  if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) return res.status(400).json({ error: 'config inválida' });
  // Al activar carritos abandonados se guarda la fecha: nunca se contacta a carritos anteriores
  // Las portadas se cambian solo desde Fotos: un panel abierto de antes no las pisa
  if ((s.config || {}).photoCovers) cfg.photoCovers = s.config.photoCovers; else delete cfg.photoCovers;
  const prev = (s.config || {}).abandoned || {};
  if (cfg.abandoned && cfg.abandoned.enabled) {
    cfg.abandoned.enabledAt = prev.enabled && prev.enabledAt ? prev.enabledAt : new Date().toISOString();
  }
  // Igual para los recordatorios de pago pendiente: solo pedidos hechos después de activarlos
  const prevPP = prev.pendingPay || {};
  if (cfg.abandoned && cfg.abandoned.pendingPay && cfg.abandoned.pendingPay.enabled) {
    cfg.abandoned.pendingPay.enabledAt = prevPP.enabled && prevPP.enabledAt ? prevPP.enabledAt : new Date().toISOString();
  }
  // Pedidos de reseña: se guarda cuándo se activó (solo pedidos desde unos días antes)
  const prevRR = (s.config || {}).reviewRequest || {};
  if (cfg.reviewRequest && cfg.reviewRequest.enabled) {
    cfg.reviewRequest.enabledAt = prevRR.enabled && prevRR.enabledAt ? prevRR.enabledAt : new Date().toISOString();
  }
  // Para cobrar la promo por cantidad hace falta la promoción conectada en Tiendanube
  const wantsCartDiscount = (cfg.bundle && cfg.bundle.enabled && cfg.bundle.applyDiscount) || (cfg.flash && cfg.flash.enabled && cfg.flash.audience !== 'test' && cfg.flash.applyDiscount !== false);
  if (wantsCartDiscount && !s.bundle_promotion_id) {
    try { await bundles.connect(s, baseUrl(req)); }
    catch (e) { return res.status(400).json({ error: 'No pude conectar la promo con el carrito de Tiendanube: ' + e.message }); }
  }
  await query('UPDATE stores SET config=$2 WHERE id=$1', [s.id, JSON.stringify(cfg)]);
  storeCache.delete(String(s.id));
  msg.clearBlockCache(s.id);
  res.json({ ok: true, config: cfg });
}));

admin.get('/stores/:id/flash', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  if (flash.cfgOf(s).enabled && s.access_token) { try { await flash.ensureToday(s); } catch (e) { /* se muestra lo que haya */ } }
  res.json({ ...(await flash.adminView(s)), promotionId: s.bundle_promotion_id || null });
}));
admin.post('/stores/:id/flash/regenerate', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  if (!s.access_token) return res.status(400).json({ error: 'La tienda no está conectada con Tiendanube' });
  try { await flash.ensureToday(s, { force: true }); } catch (e) { return res.status(400).json({ error: 'No pude elegir las ofertas: ' + e.message }); }
  res.json({ ...(await flash.adminView(s)), promotionId: s.bundle_promotion_id || null });
}));

// Votación del canal de Instagram: qué prendas se pueden ofrecer y cuál ganó para un día
admin.get('/stores/:id/flash/vote-options', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  if (!s.access_token) return res.status(400).json({ error: 'La tienda no está conectada con Tiendanube' });
  res.json({ options: await flash.voteOptions(s) });
}));
admin.post('/stores/:id/flash/vote', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  const b = req.body || {};
  try { await flash.setVote(s, b.day, b.garment); }
  catch (e) { if (e.status === 400) return res.status(400).json({ error: e.message }); throw e; }
  res.json({ ok: true, votes: await flash.votes(s) });
}));

admin.get('/stores/:id/bundle', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  res.json({ promotionId: s.bundle_promotion_id || null, log: bundleLog.slice(0, 15) });
}));

admin.post('/stores/:id/bundle/connect', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  try { res.json({ ok: true, promotionId: await bundles.connect(s, baseUrl(req)) }); }
  catch (e) { res.status(400).json({ error: e.message }); }
  storeCache.delete(String(s.id));
}));

function range(req) {
  const to = req.query.to ? new Date(req.query.to + 'T23:59:59.999-03:00') : new Date();
  const from = req.query.from ? new Date(req.query.from + 'T00:00:00-03:00') : new Date(Date.now() - 29 * 86400000);
  return [isNaN(from) ? new Date(Date.now() - 29 * 86400000) : from, isNaN(to) ? new Date() : to];
}

// Mejores clientes y regalo de cupón personal
const vip = require('./vip');
admin.get('/stores/:id/top-customers', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  const months = Math.min(Math.max(Number(req.query.months) || 0, 0), 60);
  const r = await vip.topCustomers(s, months);
  res.json({ months, ordersScanned: r.ordersScanned, customers: r.list.length, top: r.list.slice(0, Math.min(Number(req.query.limit) || 100, 500)) });
}));
const campaignOf = (v) => String(v || '').replace(/[^a-z0-9_-]/gi, '').slice(0, 40);
admin.post('/stores/:id/vip-gift/prepare', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  const b = req.body || {}; const campaign = campaignOf(b.campaign); if (!campaign) return res.status(400).json({ error: 'Falta campaign' });
  try { res.json(await vip.prepare(s, { campaign, limit: Math.min(Number(b.limit) || 50, 300), percent: Number(b.percent) || 15, endDate: b.endDate, prefix: b.prefix || 'GRACIAS', months: Number(b.months) || 0, customers: Array.isArray(b.customers) ? b.customers : undefined })); }
  catch (e) { res.status(400).json({ error: e.message }); }
}));
admin.get('/stores/:id/vip-gift/:campaign', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  res.json(req.query.usage ? await vip.usage(s, campaignOf(req.params.campaign)) : { rows: await vip.list(s, campaignOf(req.params.campaign)) });
}));
admin.get('/stores/:id/vip-gift/:campaign/preview', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  const rows = await vip.list(s, campaignOf(req.params.campaign));
  const r = rows.find((x) => x.email === String(req.query.email || '').toLowerCase()) || rows[0];
  if (!r) return res.status(404).send('Sin cupones');
  res.type('html').send(vip.emailHtml(s, r, { theme: req.query.theme === 'navidad' ? 'navidad' : '' }));
}));
admin.post('/stores/:id/vip-gift/:campaign/send', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  const b = req.body || {};
  res.json(await vip.send(s, campaignOf(req.params.campaign), { email: b.email !== false, whatsapp: b.whatsapp !== false, only: Array.isArray(b.only) ? b.only.map((x) => String(x).toLowerCase()) : undefined, cfg: { theme: b.theme === 'navidad' ? 'navidad' : '' } }));
}));
// Programa el envío del regalo (lo manda el reloj de la app a esa hora)
admin.post('/stores/:id/vip-gift/:campaign/schedule', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  const b = req.body || {};
  try { res.json(b.cancel ? await vip.cancelSchedule(s, campaignOf(req.params.campaign)) : await vip.scheduleSend(s, campaignOf(req.params.campaign), { at: b.at, only: Array.isArray(b.only) ? b.only : undefined, email: b.email !== false, whatsapp: b.whatsapp !== false, theme: b.theme })); }
  catch (e) { res.status(400).json({ error: e.message }); }
}));
// Prueba: manda el mail de un cliente de la campaña a otra dirección
admin.post('/stores/:id/vip-gift/:campaign/test', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  const rows = await vip.list(s, campaignOf(req.params.campaign));
  if (!rows[0] || !req.body || !req.body.to) return res.status(400).json({ error: 'Falta destinatario o cupones' });
  const cfg = { theme: req.body.theme === 'navidad' ? 'navidad' : '' };
  const r0 = rows.find((x) => x.email === String(req.body.email || '').toLowerCase()) || rows[0];
  await require('./messaging').sendEmail(s.id, String(req.body.to), '[Prueba] ' + (cfg.theme ? 'Gracias por este año: te dejamos un regalo 🎁' : 'Te regalamos ' + Math.round(r0.percent) + '% OFF 💙'), vip.emailHtml(s, r0, cfg), 'vip_gift_test');
  res.json({ ok: true });
}));

admin.get('/stores/:id/today', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  res.json(await todaySummary(s));
}));

/* Avisos al celular */
admin.get('/push/key', asyncH(async (req, res) => res.json({ key: (await alerts.vapid()).publicKey })));
admin.post('/push/status', asyncH(async (req, res) => res.json(await alerts.status((req.body || {}).endpoint))));
admin.post('/push/unsubscribe', asyncH(async (req, res) => { await alerts.unsubscribe((req.body || {}).endpoint); res.json({ ok: true }); }));
admin.put('/push/prefs', asyncH(async (req, res) => {
  const r = await alerts.setPrefs((req.body || {}).endpoint, (req.body || {}).prefs);
  if (!r) return res.status(404).json({ error: 'Este celular no tiene los avisos activados' });
  res.json(r);
}));
admin.post('/push/test', asyncH(async (req, res) => {
  try { await alerts.sendTest((req.body || {}).endpoint); res.json({ ok: true }); }
  catch (e) { res.status(400).json({ error: e.message }); }
}));
admin.post('/stores/:id/push/subscribe', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  let r;
  try { r = await alerts.subscribe(s, (req.body || {}).subscription, (req.body || {}).prefs); }
  catch (e) { return res.status(400).json({ error: e.message }); }
  // Para que la venta avise al instante; si falla, igual se revisa cada 5 minutos
  if (s.access_token) tn.registerWebhooks(s, baseUrl(req)).catch((e) => console.warn('webhook order/paid', e.message));
  res.json(r);
}));

admin.get('/stores/:id/stats', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  const [from, to] = range(req);
  const p = [s.id, from, to];
  const TZ = 'America/Argentina/Buenos_Aires';
  const [ev, daily, leads, leadsDaily, carts, restock, topRestock] = await Promise.all([
    query(`SELECT type, count(*)::int AS n, count(DISTINCT visitor)::int AS u FROM events
           WHERE store_id=$1 AND created_at BETWEEN $2 AND $3 GROUP BY type`, p),
    query(`SELECT to_char(date_trunc('day', created_at AT TIME ZONE '${TZ}'), 'YYYY-MM-DD') AS d,
                  count(*) FILTER (WHERE type='pageview')::int AS pv,
                  count(DISTINCT visitor) FILTER (WHERE type='pageview')::int AS uv,
                  count(*) FILTER (WHERE type='popup_view')::int AS popup
           FROM events WHERE store_id=$1 AND created_at BETWEEN $2 AND $3 GROUP BY 1 ORDER BY 1`, p),
    query(`SELECT count(*)::int AS n FROM leads WHERE store_id=$1 AND created_at BETWEEN $2 AND $3`, p),
    query(`SELECT to_char(date_trunc('day', created_at AT TIME ZONE '${TZ}'), 'YYYY-MM-DD') AS d, count(*)::int AS n
           FROM leads WHERE store_id=$1 AND created_at BETWEEN $2 AND $3 GROUP BY 1`, p),
    query(`SELECT count(*) FILTER (WHERE status IN ('sent','recovered'))::int AS sent,
                  count(*) FILTER (WHERE status='recovered')::int AS recovered,
                  coalesce(sum(recovered_total) FILTER (WHERE status='recovered'),0)::float AS revenue,
                  count(*) FILTER (WHERE status='failed')::int AS failed
           FROM abandoned_carts WHERE store_id=$1 AND tn_created_at BETWEEN $2 AND $3`, p),
    query(`SELECT count(*)::int AS total, count(*) FILTER (WHERE notified_at IS NOT NULL)::int AS notified,
                  count(*) FILTER (WHERE notified_at IS NULL)::int AS pending
           FROM restock_requests WHERE store_id=$1 AND created_at BETWEEN $2 AND $3`, p),
    query(`SELECT product_name, variant_label, count(*)::int AS n FROM restock_requests
           WHERE store_id=$1 AND notified_at IS NULL GROUP BY 1,2 ORDER BY 3 DESC LIMIT 10`, [s.id])
  ]);
  const ab = await query(
    `SELECT v, sum(views)::int AS views, sum(leads)::int AS leads FROM (
       SELECT coalesce(meta->>'v','A') AS v, count(*) AS views, 0 AS leads FROM events
        WHERE store_id=$1 AND type='popup_view' AND created_at BETWEEN $2 AND $3 GROUP BY 1
       UNION ALL
       SELECT coalesce(variant,'A'), 0, count(*) FROM leads WHERE store_id=$1 AND created_at BETWEEN $2 AND $3 GROUP BY 1
     ) x GROUP BY v ORDER BY v`, p);
  const byType = Object.fromEntries(ev.rows.map((r) => [r.type, r]));
  const ld = Object.fromEntries(leadsDaily.rows.map((r) => [r.d, r.n]));
  // Serie diaria completa (incluye días sin datos)
  const days = [];
  const dmap = Object.fromEntries(daily.rows.map((r) => [r.d, r]));
  for (let t = new Date(from); t <= to; t = new Date(t.getTime() + 86400000)) {
    const d = new Date(t.getTime() - 3 * 3600000).toISOString().slice(0, 10);
    if (days.length && days[days.length - 1].d === d) continue;
    const r = dmap[d] || {};
    days.push({ d, pv: r.pv || 0, uv: r.uv || 0, popup: r.popup || 0, leads: ld[d] || 0 });
  }
  const popupViews = (byType.popup_view || {}).n || 0;
  // Para la conversión, las ventas se cuentan solo desde que la app mide visitas
  let sales = null, salesError = null;
  try {
    const first = (await query(`SELECT min(created_at) AS t FROM events WHERE store_id=$1 AND type='pageview'`, [s.id])).rows[0].t;
    const sFrom = first && new Date(first) > from ? new Date(first) : from;
    sales = await salesSummary(s, sFrom, to);
    sales.since = sFrom.toISOString();
  } catch (e) { salesError = e.message; }
  const visitors = (byType.pageview || {}).u || 0;
  if (sales) sales.conversion = visitors ? sales.paidOrders / visitors : 0;
  // Embudo: visitantes únicos en cada paso (desde que se mide el agregado al carrito)
  let funnel = null;
  try {
    const atcStart = (await query(`SELECT min(created_at) AS t FROM events WHERE store_id=$1 AND type='add_to_cart'`, [s.id])).rows[0].t;
    if (atcStart) {
      const fFrom = new Date(Math.max(new Date(atcStart).getTime(), from.getTime()));
      const f = (await query(`SELECT count(DISTINCT visitor) FILTER (WHERE type='pageview')::int AS visitors,
                 count(DISTINCT visitor) FILTER (WHERE type='pageview' AND meta ? 'product')::int AS product,
                 count(DISTINCT visitor) FILTER (WHERE type='add_to_cart')::int AS atc
               FROM events WHERE store_id=$1 AND created_at BETWEEN $2 AND $3`, [s.id, fFrom, to])).rows[0];
      const ck = (await query(`SELECT count(*)::int AS n FROM abandoned_carts WHERE store_id=$1 AND tn_created_at BETWEEN $2 AND $3`, [s.id, fFrom, to])).rows[0].n;
      const fs = await salesSummary(s, fFrom, to);
      funnel = { since: fFrom.toISOString(), visitors: f.visitors, product: f.product, atc: f.atc, checkout: ck + fs.orders, orders: fs.orders, paid: fs.paidOrders };
    }
  } catch (e) { funnel = { error: e.message }; }
  // Seguimiento de los cambios del 19/12: aviso de talle sin elegir, sugerencias del carrito y categorías del inicio.
  // "luego agregaron" = personas que, después de ese evento, agregaron algo al carrito en el período.
  let tweaks = null;
  try {
    const t = (await query(`WITH f AS (
        SELECT type, visitor, min(created_at) AS t FROM events
        WHERE store_id=$1 AND created_at BETWEEN $2 AND $3 AND type IN ('size_missing','upsell_click','home_cat') AND visitor IS NOT NULL
        GROUP BY 1,2)
      SELECT f.type, count(*)::int AS u,
             count(*) FILTER (WHERE EXISTS (SELECT 1 FROM events a WHERE a.store_id=$1 AND a.type='add_to_cart'
                AND a.visitor=f.visitor AND a.created_at > f.t AND a.created_at <= $3))::int AS added
      FROM f GROUP BY 1`, p)).rows;
    const cats = (await query(`SELECT meta->>'url' AS url, count(*)::int AS n FROM events
      WHERE store_id=$1 AND type='home_cat' AND created_at BETWEEN $2 AND $3 GROUP BY 1 ORDER BY 2 DESC LIMIT 10`, p)).rows;
    const tu = Object.fromEntries(t.map((r) => [r.type, r]));
    const pack = (k) => ({ n: (byType[k] || {}).n || 0, u: (tu[k] || {}).u || 0, added: (tu[k] || {}).added || 0 });
    tweaks = { sizeMissing: pack('size_missing'), upsell: pack('upsell_click'), homeCat: { ...pack('home_cat'), top: cats } };
  } catch (e) { tweaks = { error: e.message }; }
  res.json({
    sales, salesError, funnel, tweaks, skins: await skinStats(s.id, from, to).catch(() => null),
    visitors: (byType.pageview || {}).u || 0,
    pageviews: (byType.pageview || {}).n || 0,
    popupViews,
    leads: leads.rows[0].n,
    popupConversion: popupViews ? leads.rows[0].n / popupViews : 0,
    clicks: {
      sticky: (byType.sticky_add || {}).n || 0,
      whatsapp: (byType.whatsapp_click || {}).n || 0,
      sizeChart: (byType.size_chart_open || {}).n || 0,
      wishlist: (byType.wishlist_add || {}).n || 0,
      reels: (byType.reel_click || {}).n || 0,
      addToCart: (byType.add_to_cart || {}).n || 0
    },
    ab: ab.rows,
    carts: carts.rows[0],
    restock: restock.rows[0],
    topRestock: topRestock.rows,
    daily: days
  });
}));

admin.get('/stores/:id/leads', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  const { rows } = await query('SELECT email, name, phone, prize, code, page, created_at, variant, expires_at, coupon_error FROM leads WHERE store_id=$1 ORDER BY created_at DESC LIMIT 500', [s.id]);
  res.json(rows);
}));

admin.get('/stores/:id/leads.csv', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  const { rows } = await query('SELECT created_at, email, name, phone, prize, code, page FROM leads WHERE store_id=$1 ORDER BY created_at DESC', [s.id]);
  const esc = (v) => {
    let x = v == null ? '' : (v instanceof Date ? v.toISOString() : String(v));
    if (/^[=+\-@]/.test(x)) x = "'" + x; // evita inyección de fórmulas en Excel
    return '"' + x.replace(/"/g, '""') + '"';
  };
  const csv = ['fecha,email,nombre,telefono,premio,codigo,pagina', ...rows.map((r) => [r.created_at, r.email, r.name, r.phone, r.prize, r.code, r.page].map(esc).join(','))].join('\n');
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="leads-${s.id}.csv"`);
  res.send('\ufeff' + csv);
}));

admin.get('/stores/:id/restock', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  const { rows } = await query('SELECT * FROM restock_requests WHERE store_id=$1 ORDER BY created_at DESC LIMIT 300', [s.id]);
  res.json(rows);
}));

admin.get('/stores/:id/carts', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  const { rows } = await query(`SELECT id::text AS id, email, phone, name, total, url, products, tn_created_at, status, sent_at, sent_via, reminders, error, recovered_total, coupon_code, coupon_pct
                                FROM abandoned_carts WHERE store_id=$1 ORDER BY tn_created_at DESC NULLS LAST LIMIT 300`, [s.id]);
  res.json(rows);
}));

// Plantillas de WhatsApp: registrar y consultar estado
admin.post('/wa/templates', asyncH(async (req, res) => {
  const b = req.body || {};
  const name = String(b.name || '').toLowerCase();
  if (!/^[a-z0-9_]{1,512}$/.test(name)) return res.status(400).json({ error: 'Nombre inválido (minúsculas, números y _)' });
  const body = String(b.body || '');
  if (!body) return res.status(400).json({ error: 'Falta el texto' });
  const nVars = (body.match(/\{\{\d+\}\}/g) || []).length;
  const example = Array.isArray(b.example) ? b.example.map(String) : [];
  if (example.length !== nVars) return res.status(400).json({ error: `El texto tiene ${nVars} variables y mandaste ${example.length} ejemplos` });
  const def = { name, language: b.language || 'es_AR', category: b.category || 'UTILITY',
    components: [{ type: 'BODY', text: body, ...(nVars ? { example: { body_text: [example] } } : {}) }] };
  if (b.footer) def.components.push({ type: 'FOOTER', text: String(b.footer).slice(0, 60) });
  const waba = /^\d{5,25}$/.test(String(b.wabaId || '')) ? String(b.wabaId) : undefined;
  try { res.json(await msg.createTemplate(def, waba)); } catch (e) { res.status(400).json({ error: e.message }); }
}));
admin.get('/wa/templates/:name', asyncH(async (req, res) => {
  const waba = /^\d{5,25}$/.test(String(req.query.waba || '')) ? String(req.query.waba) : undefined;
  try { res.json(await msg.templateStatus(req.params.name, waba)); } catch (e) { res.status(400).json({ error: e.message }); }
}));

// Pedidos que hizo un cliente después de su carrito (para revisar la atribución)
admin.get('/stores/:id/carts/:cartId/orders', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  if (!/^\d{1,20}$/.test(req.params.cartId)) return res.status(400).json({ error: 'Carrito inválido' });
  const { rows } = await query('SELECT * FROM abandoned_carts WHERE store_id=$1 AND id=$2', [s.id, req.params.cartId]);
  if (!rows[0] || !rows[0].email) return res.json([]);
  const since = new Date(rows[0].tn_created_at).toISOString();
  const list = await tn.get(s, `/orders?created_at_min=${encodeURIComponent(since)}&q=${encodeURIComponent(rows[0].email)}&per_page=20&fields=id,number,contact_email,payment_status,status,total,created_at`);
  res.json(Array.isArray(list) ? list : []);
}));

// Uso de los cupones que genera la app (REGALO del raspá y ganá, VOLVE de carritos)
admin.get('/stores/:id/coupon-usage', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  const since = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.since || '')) ? req.query.since : new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const prefixes = String(req.query.prefix || 'REGALO,VOLVE').split(',').map((x) => x.trim().toUpperCase()).filter(Boolean);
  const out = [];
  for (let page = 1; page <= 10; page++) {
    let list;
    try { list = await tn.get(s, `/orders?created_at_min=${since}T00:00:00Z&per_page=200&page=${page}&fields=id,number,coupon,payment_status,status,total,created_at,contact_email`); }
    catch (e) { if (e.status === 404) break; throw e; }
    if (!Array.isArray(list) || !list.length) break;
    list.forEach((o) => (o.coupon || []).forEach((c) => {
      const code = String(c.code || '').toUpperCase();
      if (prefixes.some((p) => code.indexOf(p) === 0)) out.push({ number: o.number, code, payment_status: o.payment_status, status: o.status, total: Number(o.total), created_at: o.created_at });
    }));
    if (list.length < 200) break;
  }
  res.json(out);
}));

// Revisión de textos de productos: material del nombre que no aparece en la descripción
admin.get('/stores/:id/product-audit', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  const MATS = ['algodon', 'lycra', 'microfibra', 'micromodal', 'modal', 'viscosa', 'liocel', 'poliamida', 'nylon', 'encaje', 'saten', 'polar', 'franela'];
  const norm = (x) => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const out = [];
  for (let page = 1; page <= 10; page++) {
    let list;
    try { list = await tn.get(s, `/products?per_page=200&page=${page}&published=true&fields=id,name,description,canonical_url`); }
    catch (e) { if (e.status === 404) break; throw e; }
    if (!Array.isArray(list) || !list.length) break;
    list.forEach((p) => {
      const name = norm(tn.pickLang(p.name)), desc = norm(String(tn.pickLang(p.description) || '').replace(/<[^>]+>/g, ' '));
      const intro = desc.slice(0, 400);
      const inName = MATS.filter((m) => new RegExp('\\b' + m + '\\b').test(name));
      const inIntro = MATS.filter((m) => new RegExp('\\b' + m + '\\b').test(intro));
      const missing = inName.filter((m) => !new RegExp('\\b' + m + '\\b').test(desc));
      const other = inIntro.filter((m) => inName.indexOf(m) < 0);
      if (inName.length && (missing.length || (other.length && !inIntro.some((m) => inName.indexOf(m) > -1)))) {
        out.push({ id: p.id, name: tn.pickLang(p.name), url: p.canonical_url, nameSays: inName, descriptionSays: inIntro, missing });
      }
    });
    if (list.length < 200) break;
  }
  res.json(out);
}));

// Pedidos pendientes de pago
admin.get('/stores/:id/pending-orders', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  const { rows } = await query(`SELECT id::text AS id, number, email, phone, name, total, products, gateway, tn_created_at, status, sent_at, sent_via, reminders, error, paid_at
                                FROM pending_orders WHERE store_id=$1 ORDER BY tn_created_at DESC NULLS LAST LIMIT 300`, [s.id]);
  res.json(rows);
}));
admin.post('/stores/:id/pending-orders/preview', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  const b = req.body || {};
  const id = /^\d{1,20}$/.test(String(b.orderId || '')) ? String(b.orderId) : null;
  res.json(await jobs.previewPending(s, id, b.config && typeof b.config === 'object' ? b.config : null));
}));
admin.post('/stores/:id/pending-orders/:orderId/remind', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  if (!/^\d{1,20}$/.test(req.params.orderId)) return res.status(400).json({ error: 'Pedido inválido' });
  const only = ['whatsapp', 'email'].indexOf(req.body && req.body.channel) > -1 ? req.body.channel : null;
  try { res.json(await jobs.remindPendingNow(s, req.params.orderId, only)); }
  catch (e) { res.status(e.status || 400).json({ error: e.message }); }
}));

admin.post('/stores/:id/carts/preview', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  const b = req.body || {};
  const cartId = /^\d{1,20}$/.test(String(b.cartId || '')) ? String(b.cartId) : null;
  const override = b.config && typeof b.config === 'object' ? b.config : null; // cambios sin guardar del panel
  res.json(await jobs.previewFor(s, cartId, override));
}));

// Envío masivo en segundo plano: sigue aunque se cierre el panel
const bulkJobs = new Map(); // storeId -> trabajo
admin.post('/stores/:id/carts/remind-bulk-start', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  const cur = bulkJobs.get(String(s.id));
  if (cur && cur.running) return res.status(409).json({ error: 'Ya hay un envío en curso', job: cur.view() });
  const b = req.body || {};
  const ids = [...new Set((Array.isArray(b.ids) ? b.ids : []).map(String).filter((x) => /^\d{1,20}$/.test(x)))].slice(0, 1000);
  if (!ids.length) return res.status(400).json({ error: 'No elegiste carritos' });
  const only = ['whatsapp', 'email', 'both'].indexOf(b.channel) > -1 ? b.channel : 'both';
  const job = { running: true, total: ids.length, done: 0, ok: 0, bad: 0, errs: {}, channel: only, startedAt: new Date().toISOString(), finishedAt: null };
  job.view = () => ({ running: job.running, total: job.total, done: job.done, ok: job.ok, bad: job.bad, errs: job.errs, channel: job.channel, startedAt: job.startedAt, finishedAt: job.finishedAt });
  bulkJobs.set(String(s.id), job);
  (async () => {
    for (const id of ids) {
      try {
        const fresh = (await getStore(s.id)) || s;
        const r = await jobs.remindMany(fresh, [id], only);
        if (r[0] && r[0].ok) job.ok++; else { job.bad++; const e = (r[0] && r[0].error) || 'error'; job.errs[e] = (job.errs[e] || 0) + 1; }
      } catch (e) { job.bad++; job.errs[e.message] = (job.errs[e.message] || 0) + 1; }
      job.done++;
    }
    job.running = false; job.finishedAt = new Date().toISOString();
  })();
  res.json({ job: job.view() });
}));

admin.get('/stores/:id/carts/remind-bulk-status', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  const j = bulkJobs.get(String(s.id));
  res.json({ job: j ? j.view() : null });
}));

admin.post('/stores/:id/carts/remind-bulk', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  const b = req.body || {};
  const ids = (Array.isArray(b.ids) ? b.ids : []).map(String).filter((x) => /^\d{1,20}$/.test(x)).slice(0, 50);
  if (!ids.length) return res.status(400).json({ error: 'No elegiste carritos' });
  const only = ['whatsapp', 'email', 'both'].indexOf(b.channel) > -1 ? b.channel : 'both';
  res.json({ results: await jobs.remindMany(s, ids, only) });
}));

// Descartar carritos (o restaurarlos con undo)
admin.post('/stores/:id/carts/discard', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  const b = req.body || {};
  const ids = [...new Set((Array.isArray(b.ids) ? b.ids : []).map(String).filter((x) => /^\d{1,18}$/.test(x)))].slice(0, 1000);
  if (!ids.length) return res.status(400).json({ error: 'No elegiste carritos' });
  res.json({ changed: await jobs.discardCarts(s, ids, b.undo === true) });
}));

admin.post('/stores/:id/carts/:cartId/remind', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  if (!/^\d{1,20}$/.test(req.params.cartId)) return res.status(400).json({ error: 'Carrito inválido' });
  const only = ['whatsapp', 'email'].indexOf(req.body && req.body.channel) > -1 ? req.body.channel : null;
  try { res.json(await jobs.remindNow(s, req.params.cartId, only)); }
  catch (e) { res.status(e.status || 400).json({ error: e.message }); }
}));

admin.post('/stores/:id/run-jobs', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  if (!s.access_token) return res.status(400).json({ error: 'La tienda no está conectada con la app de Tiendanube' });
  const out = {};
  try { out.abandoned = await jobs.syncAbandoned(s); } catch (e) { out.abandonedError = e.message; }
  try { out.pendingPay = await jobs.syncPendingOrders(s); } catch (e) { out.pendingPayError = e.message; }
  try { out.recovery = await jobs.checkRecoveries(s, true); } catch (e) { out.recoveryError = e.message; }
  try { out.restockNotified = await jobs.restockSweep(s); } catch (e) { out.restockError = e.message; }
  try { out.reviewRequests = await rr.sync(s); } catch (e) { out.reviewRequestsError = e.message; }
  res.json(out);
}));

// Pedidos de reseña
admin.get('/stores/:id/review-requests', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  const { rows } = await query(`SELECT order_number, email, phone, name, status, sent_via, send_after, sent_at, reviewed_at, coupon_code, error
                                FROM review_requests WHERE store_id=$1 AND status <> 'test' ORDER BY coalesce(sent_at, send_after) DESC LIMIT 100`, [s.id]);
  res.json({ stats: await rr.stats(s), items: rows, email: msg.emailConfigured(), whatsapp: msg.whatsappConfigured() });
}));
admin.post('/stores/:id/review-requests/preview', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  res.json(await rr.preview({ ...s, config: { ...(s.config || {}), reviewRequest: (req.body || {}).config || (s.config || {}).reviewRequest } }));
}));
admin.post('/stores/:id/review-requests/test', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  try { res.json(await rr.sendTest(s, (req.body || {}).to, (req.body || {}).config)); } catch (e) { res.status(400).json({ error: e.message }); }
}));
admin.post('/stores/:id/review-requests/template', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  const cfg = rr.cfgOf(s);
  const name = String((req.body && req.body.name) || cfg.template.name || 'pedido_resena').toLowerCase();
  if (!/^[a-z0-9_]{1,100}$/.test(name)) return res.status(400).json({ error: 'Nombre inválido (minúsculas, números y _)' });
  const def = { name, language: cfg.template.language || 'es_AR', category: 'MARKETING',
    components: [{ type: 'BODY', text: rr.TEMPLATE_TEXT, example: { body_text: [['Lucía', s.name || 'Mi tienda', 'https://ejemplo.com/r/abc123', '10']] } }] };
  try { res.json(await msg.createTemplate(def)); } catch (e) { res.status(400).json({ error: e.message }); }
}));
admin.get('/stores/:id/review-requests/template', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  try { res.json(await msg.templateStatus(rr.cfgOf(s).template.name)); } catch (e) { res.status(400).json({ error: e.message }); }
}));

admin.post('/stores/:id/test-whatsapp', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  const to = msg.normalizePhone(req.body.phone, '54');
  if (!to) return res.status(400).json({ error: 'Número inválido' });
  const which = req.body.which === 'restock' ? ((s.config || {}).restock || {}).whatsappTemplate : ((s.config || {}).abandoned || {}).template;
  try {
    await msg.sendWhatsAppTemplate(s.id, to, which, { name: 'Prueba', url: tn.storeUrl(s) || 'https://example.com', product: 'Producto de prueba', variant: 'M', total: '10.000', store: s.name }, 'test');
    res.json({ ok: true, to });
  } catch (e) { res.status(400).json({ error: e.message }); }
}));

// Asocia el script de la app (creado en el portal de Partners) a la tienda: los widgets cargan sin tocar el tema
admin.get('/stores/:id/script', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  if (!s.access_token) return res.json({ connected: false, installed: false, scriptId: process.env.TN_SCRIPT_ID || null });
  let list = [];
  try { const r = await tn.get(s, '/scripts?per_page=50'); list = (r && (r.result || r)) || []; } catch (e) { return res.json({ connected: true, installed: false, error: e.message, scriptId: process.env.TN_SCRIPT_ID || null }); }
  const sid = String(process.env.TN_SCRIPT_ID || '');
  const found = Array.isArray(list) ? list.find((x) => sid && String(x.script_id || (x.script && x.script.id) || x.id) === sid) : null;
  res.json({ connected: true, installed: !!found, scriptId: sid || null, scripts: Array.isArray(list) ? list.length : 0 });
}));

admin.post('/stores/:id/script', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  if (!s.access_token) return res.status(400).json({ error: 'Conectá la tienda primero' });
  const sid = Number(process.env.TN_SCRIPT_ID || req.body.scriptId);
  if (!sid) return res.status(400).json({ error: 'Falta TN_SCRIPT_ID (el ID del script creado en el portal de Partners)' });
  try {
    const r = await tn.post(s, '/scripts', { script_id: sid, query_params: '{}' });
    res.json({ ok: true, script: r });
  } catch (e) { res.status(400).json({ error: e.message }); }
}));

admin.get('/stores/:id/reviews', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  const st = ['published', 'pending', 'rejected'].includes(req.query.status) ? req.query.status : null;
  const q = clean(req.query.q, 100);
  const page = Math.max(1, Number(req.query.page) || 1);
  const params = [s.id]; let where = 'store_id=$1';
  if (st) { params.push(st); where += ` AND status=$${params.length}`; }
  if (q) { params.push('%' + q + '%'); where += ` AND (author ILIKE $${params.length} OR body ILIKE $${params.length} OR product_name ILIKE $${params.length})`; }
  const [list, counts] = await Promise.all([
    query(`SELECT id, product_id, product_name, variant, author, email, rating, body, images, verified, status, source, reply, order_id, created_at FROM reviews WHERE ${where} ORDER BY created_at DESC LIMIT 50 OFFSET ${(page - 1) * 50}`, params),
    query(`SELECT status, count(*)::int AS n, round(avg(rating)::numeric,2)::float AS avg, count(*) FILTER (WHERE product_id IS NULL)::int AS unmatched FROM reviews WHERE store_id=$1 GROUP BY status`, [s.id])
  ]);
  res.json({ items: await rr.withCoupons(s, list.rows), counts: counts.rows });
}));

// Cupón por foto: generar el que faltó o reenviar el email
admin.post('/stores/:id/reviews/:rid/coupon', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  try { res.json(await rr.couponAction(s, req.params.rid, (req.body || {}).action)); } catch (e) { sendErr(res, e); }
}));

admin.patch('/stores/:id/reviews/:rid', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  const b = req.body || {};
  const sets = [], params = [s.id, req.params.rid];
  if (['published', 'pending', 'rejected'].includes(b.status)) { params.push(b.status); sets.push(`status=$${params.length}`); }
  if (typeof b.reply === 'string') { params.push(b.reply.slice(0, 2000) || null); sets.push(`reply=$${params.length}`); }
  if (b.product_id !== undefined && /^\d{1,15}$|^$/.test(String(b.product_id))) { params.push(b.product_id ? String(b.product_id) : null); sets.push(`product_id=$${params.length}`); }
  if (!sets.length) return res.status(400).json({ error: 'Nada para cambiar' });
  await query(`UPDATE reviews SET ${sets.join(', ')} WHERE store_id=$1 AND id=$2`, params);
  res.json({ ok: true });
}));

admin.delete('/stores/:id/reviews/:rid', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  await query('DELETE FROM reviews WHERE store_id=$1 AND id=$2', [s.id, req.params.rid]);
  res.json({ ok: true });
}));

admin.post('/stores/:id/reviews/rematch', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  if (!s.access_token) return res.status(400).json({ error: 'Conectá la tienda primero' });
  res.json(await reviews.rematch(s, !!req.body.dryRun));
}));

const productCache = new Map();
admin.get('/stores/:id/categories', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  res.json(await sf.categories(s));
}));

admin.get('/stores/:id/product-categories', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  res.json(await sf.productCategories(s));
}));

// Cambia fotos de un producto en Tiendanube (dryRun: solo muestra lo que haría)
admin.post('/stores/:id/product-photos', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  if (!s.access_token) return res.status(400).json({ error: 'La tienda no está conectada' });
  const b = req.body || {}, list = (x) => (Array.isArray(x) ? x : []), swaps = list(b.swaps), adds = list(b.adds), assign = list(b.assign);
  if (Array.isArray(b.order) && b.order.length && b.order.every(Number.isInteger) && /^\d+$/.test(String(b.productId || ''))) {
    try { return res.json({ ordered: await photos.orderPhotos(s, b.productId, b.order) }); }
    catch (e) { return res.status(502).json({ error: e.message }); }
  }
  if (!/^\d+$/.test(String(b.productId || '')) || !(swaps.length + adds.length) || swaps.length + adds.length > 30 ||
    !swaps.every((x) => x && String(x.from || '').length > 8 && /^https:\/\//.test(x.src || '')) ||
    !adds.every((x) => x && String(x.after || '').length > 8 && /^https:\/\//.test(x.src || '')) || !assign.every((x) => x && x.option && x.src)) return res.status(400).json({ error: 'Datos incompletos' });
  try { res.json(await photos.replacePhotos(s, b.productId, swaps, { dryRun: !!b.dryRun, adds, assign })); }
  catch (e) { res.status(502).json({ error: e.message }); }
}));

// Sección Fotos del panel: portada, galería y foto de cada color
const photoCtx = (req) => ({ base: baseUrl(req), saveMedia: (buf, type, sid) => { const name = mediaName(sid, type); fs.writeFileSync(path.join(MEDIA_DIR, name), buf); return `${baseUrl(req)}/media/${name}`; }, types: MEDIA_TYPES });
const photoRoute = (fn) => asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  if (!s.access_token) return res.status(400).json({ error: 'La tienda no está conectada con Tiendanube' });
  if (req.params.pid && !/^\d{1,15}$/.test(req.params.pid)) return res.status(400).json({ error: 'Producto inválido' });
  try { res.json(await fn(s, req)); }
  catch (e) {
    if (e.status === 401 || e.status === 403) return res.status(400).json({ error: 'Falta el permiso para editar productos. Reconectá la tienda en Instalación.' });
    console.error('fotos', e.message);
    res.status(e.user ? 400 : 502).json({ error: e.user ? e.message : 'Tiendanube no aceptó el cambio. Actualizá la página para ver cómo quedó y probá de nuevo.' });
  } finally { storeCache.delete(String(s.id)); }
});
admin.get('/stores/:id/photos', photoRoute((s, req) => photoPanel.list(s, photoCtx(req))));
admin.get('/stores/:id/photos/:pid', photoRoute((s, req) => photoPanel.detail(s, req.params.pid, photoCtx(req))));
admin.post('/stores/:id/photos/:pid', photoRoute((s, req) => photoPanel.change(s, req.params.pid, req.body || {}, photoCtx(req))));

admin.get('/stores/:id/products', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  if (!s.access_token) return res.json([]);
  const c = productCache.get(String(s.id));
  if (c && Date.now() - c.t < 10 * 60000) return res.json(c.v);
  const out = [];
  for (let page = 1; page <= 15; page++) {
    let list;
    try { list = await tn.get(s, `/products?per_page=200&page=${page}&fields=id,name`); } catch (e) { break; }
    if (!Array.isArray(list) || !list.length) break;
    list.forEach((p) => out.push({ id: p.id, name: tn.pickLang(p.name) }));
    if (list.length < 200) break;
  }
  out.sort((a, b) => a.name.localeCompare(b.name, 'es'));
  productCache.set(String(s.id), { v: out, t: Date.now() });
  res.json(out);
}));

admin.get('/stores/:id/reviews/unassigned', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  const { rows } = await query(`SELECT product_name AS name, count(*)::int AS n, round(avg(rating)::numeric,1)::float AS avg,
      (array_agg(body ORDER BY length(body) DESC))[1] AS sample
    FROM reviews WHERE store_id=$1 AND product_id IS NULL GROUP BY 1 ORDER BY 2 DESC`, [s.id]);
  res.json(rows);
}));

admin.post('/stores/:id/reviews/assign', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  const pid = String(req.body.product_id || '');
  if (!/^\d{1,15}$/.test(pid)) return res.status(400).json({ error: 'Elegí un producto' });
  const r = await query('UPDATE reviews SET product_id=$3 WHERE store_id=$1 AND product_id IS NULL AND product_name IS NOT DISTINCT FROM $2', [s.id, req.body.name == null ? null : String(req.body.name), pid]);
  res.json({ ok: true, updated: r.rowCount });
}));

admin.post('/stores/:id/reviews/import', express.json({ limit: '5mb' }), asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  if (!Array.isArray(req.body.items)) return res.status(400).json({ error: 'Falta la lista de reseñas' });
  res.json(await reviews.importReviews(s, req.body.items.slice(0, 5000), String(req.body.source || 'csv').slice(0, 20)));
}));

admin.get('/stores/:id/messages', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  const { rows } = await query('SELECT * FROM messages WHERE store_id=$1 ORDER BY created_at DESC LIMIT 100', [s.id]);
  res.json(rows);
}));

app.use('/admin/api', admin);

/* ------------------------------------------------------------------ */
/* Campañas de email y WhatsApp                                        */
/* ------------------------------------------------------------------ */
const camp = require('./campaigns');
const campId = (req, res) => { if (!/^\d{1,9}$/.test(req.params.cid)) { res.status(400).json({ error: 'Campaña inválida' }); return null; } return Number(req.params.cid); };
const campErr = (res, e) => res.status(e.status || 400).json({ error: e.message });
admin.get('/stores/:id/campaigns', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  res.json({ campaigns: await camp.list(s), email: msg.emailConfigured(), whatsapp: msg.whatsappConfigured() });
}));
admin.post('/stores/:id/campaigns', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  const b = req.body || {};
  if (b.copyOf) {
    const src = await camp.get(s, Number(b.copyOf));
    if (!src) return res.status(404).json({ error: 'No existe la campaña' });
    const data = JSON.parse(JSON.stringify(src.data || {})); delete data.error; if (data.wa) delete data.wa.template;
    return res.json(await camp.create(s, src.name + ' (copia)', data));
  }
  res.json(await camp.create(s, b.name, b.data || {}));
}));
// Diseño de los emails de campañas (logo y colores de la marca)
admin.get('/stores/:id/email-brand', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  let storeLogo = null;
  try { const st = await tn.get(s, '/store?fields=logo'); if (st && st.logo) storeLogo = String(st.logo).replace(/^\/\//, 'https://').replace(/^http:/, 'https:'); } catch (e) { /* sin logo */ }
  res.json({ brand: (s.config || {}).emailBrand || {}, effective: camp.brandOf(s), storeLogo });
}));
admin.put('/stores/:id/email-brand', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  const b = req.body || {}, hex = (v) => (/^#[0-9a-f]{6}$/i.test(v || '') ? v : '');
  const brand = { logo: /^https?:\/\//.test(b.logo || '') ? String(b.logo).slice(0, 500) : '', logoWidth: Math.min(Math.max(Number(b.logoWidth) || 150, 60), 280), color: hex(b.color), accent: hex(b.accent), bg: hex(b.bg) };
  const cfg = Object.assign({}, s.config || {}, { emailBrand: brand });
  await query('UPDATE stores SET config=$2 WHERE id=$1', [s.id, JSON.stringify(cfg)]);
  storeCache.delete(String(s.id));
  msg.clearBlockCache(s.id);
  res.json({ brand, effective: camp.brandOf(Object.assign({}, s, { config: cfg })) });
}));
admin.post('/stores/:id/campaigns/audience', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  try { res.json(await camp.audienceSummary(s, (req.body || {}).audience)); } catch (e) { campErr(res, e); }
}));
admin.post('/stores/:id/campaigns/preview', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  const c = { id: 0, name: (req.body || {}).name || 'campaña', data: (req.body || {}).data || {} };
  const r = { name: 'Ana', email: 'ana@ejemplo.com' };
  res.json({ subject: camp.emailSubject(c, r), html: camp.emailHtml(s, c, r, '#'), wa: camp.waPreviewText(c, r) });
}));
admin.get('/stores/:id/campaigns/:cid', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return; const id = campId(req, res); if (!id) return;
  const c = await camp.get(s, id); if (!c) return res.status(404).json({ error: 'No existe la campaña' });
  res.json({ campaign: c, results: await camp.results(s, id) });
}));
admin.put('/stores/:id/campaigns/:cid', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return; const id = campId(req, res); if (!id) return;
  try { res.json(await camp.update(s, id, (req.body || {}).name, (req.body || {}).data)); } catch (e) { campErr(res, e); }
}));
admin.delete('/stores/:id/campaigns/:cid', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return; const id = campId(req, res); if (!id) return;
  try { await camp.remove(s, id); res.json({ ok: true }); } catch (e) { campErr(res, e); }
}));
admin.post('/stores/:id/campaigns/:cid/wa-template', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return; const id = campId(req, res); if (!id) return;
  const c = await camp.get(s, id); if (!c) return res.status(404).json({ error: 'No existe la campaña' });
  try { res.json(await camp.submitWaTemplate(s, c)); } catch (e) { campErr(res, e); }
}));
admin.get('/stores/:id/campaigns/:cid/wa-template', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return; const id = campId(req, res); if (!id) return;
  const c = await camp.get(s, id); if (!c) return res.status(404).json({ error: 'No existe la campaña' });
  try { res.json(await camp.waTemplateStatus(s, c)); } catch (e) { campErr(res, e); }
}));
admin.post('/stores/:id/campaigns/:cid/test', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return; const id = campId(req, res); if (!id) return;
  const c = await camp.get(s, id); if (!c) return res.status(404).json({ error: 'No existe la campaña' });
  try { res.json({ sent: await camp.sendTest(s, c, req.body || {}) }); } catch (e) { campErr(res, e); }
}));
admin.post('/stores/:id/campaigns/:cid/send', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return; const id = campId(req, res); if (!id) return;
  try { res.json(await camp.schedule(s, id, (req.body || {}).sendAt || null, baseUrl(req))); } catch (e) { campErr(res, e); }
}));
admin.post('/stores/:id/campaigns/:cid/cancel', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return; const id = campId(req, res); if (!id) return;
  res.json(await camp.cancel(s, id));
}));
admin.post('/stores/:id/campaigns/:cid/resume', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return; const id = campId(req, res); if (!id) return;
  res.json(await camp.resume(s, id));
}));
admin.get('/stores/:id/campaigns/:cid/sales', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return; const id = campId(req, res); if (!id) return;
  const c = await camp.get(s, id); if (!c) return res.status(404).json({ error: 'No existe la campaña' });
  try { res.json(await camp.couponSales(s, c)); } catch (e) { campErr(res, e); }
}));
// Baja de emails de campañas (link al pie del email y botón "Desuscribirse" de Gmail)
const unsubPage = (ok) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Baja</title><div style="font-family:Arial,sans-serif;max-width:440px;margin:80px auto;padding:0 20px;text-align:center;color:#222"><h2>${ok ? 'Listo, no vas a recibir más emails de promociones' : 'El link no es válido'}</h2><p style="color:#666">${ok ? 'Si fue un error, escribinos y te volvemos a sumar.' : 'Probá de nuevo desde el último email que te llegó.'}</p></div>`;
app.get('/baja/:store/:token', rateLimit(30), asyncH(async (req, res) => {
  res.type('html').send(unsubPage(await camp.unsubscribe(req.params.store, req.query.e, req.params.token, req.query.c)));
}));
app.post('/baja/:store/:token', rateLimit(30), asyncH(async (req, res) => {
  const ok = await camp.unsubscribe(req.params.store, req.query.e, req.params.token, req.query.c);
  res.status(ok ? 200 : 400).type('html').send(unsubPage(ok));
}));

/* ------------------------------------------------------------------ */
/* Archivos multimedia (videos e imágenes de los widgets)              */
/* ------------------------------------------------------------------ */
const MEDIA_DIR = process.env.MEDIA_DIR || (fs.existsSync('/data') ? '/data/media' : path.join(__dirname, '..', 'media'));
fs.mkdirSync(MEDIA_DIR, { recursive: true });
const MEDIA_TYPES = { 'video/mp4': '.mp4', 'video/webm': '.webm', 'video/quicktime': '.mov', 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' };
const MAX_MEDIA = 150 * 1024 * 1024;
app.use('/media', (req, res, next) => { res.set('Access-Control-Allow-Origin', '*'); next(); }, express.static(MEDIA_DIR, { maxAge: '30d', immutable: true, index: false }));

function mediaName(storeId, type) { return `${storeId}-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}${MEDIA_TYPES[type]}`; }

admin.post('/stores/:id/media/import', asyncH(async (req, res) => {
  const s = await storeParam(req, res); if (!s) return;
  const url = String(req.body.url || '');
  if (!/^https:\/\//.test(url)) return res.status(400).json({ error: 'El link tiene que empezar con https://' });
  const r = await fetch(url);
  if (!r.ok) return res.status(400).json({ error: `No pude descargar el archivo (${r.status})` });
  const type = String(r.headers.get('content-type') || '').split(';')[0].trim() || (/\.mp4(\?|$)/i.test(url) ? 'video/mp4' : '');
  if (!MEDIA_TYPES[type]) return res.status(400).json({ error: 'Solo videos (mp4, webm, mov) o imágenes' });
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > MAX_MEDIA) return res.status(400).json({ error: 'El archivo pesa más de 150 MB' });
  const name = mediaName(s.id, type);
  fs.writeFileSync(path.join(MEDIA_DIR, name), buf);
  res.json({ url: `${baseUrl(req)}/media/${name}`, size: buf.length });
}));

app.use('/static', express.static(PUBLIC_DIR, { maxAge: '1h', index: false }));

app.use((err, req, res, next) => {
  console.error(err);
  if (res.headersSent) return;
  res.status(500).json({ error: 'Error interno', detail: process.env.NODE_ENV === 'production' ? undefined : err.message });
});

migrate().then(() => reviews.migrate()).then(() => rr.migrate()).then(() => camp.migrate()).then(() => flash.migrate()).then(() => alerts.migrate()).then(() => {
  app.listen(PORT, () => console.log(`NubeBoost escuchando en :${PORT}`));
  if (process.env.DISABLE_JOBS !== '1') { jobs.start(); camp.start(); alerts.start(); }
}).catch((e) => { console.error('Error de migración', e); process.exit(1); });
