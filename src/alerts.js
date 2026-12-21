// Avisos al celular (Web Push): venta pagada, carrito de monto alto y resumen del día
const webpush = require('web-push');
const { query } = require('./db');
const tn = require('./tiendanube');
const jobs = require('./jobs');
const { todaySummary, arDate, arMoment } = require('./sales');

const HOUR = 3600000;
const DEFAULTS = { sales: true, carts: true, cartMin: 80000, daily: true, dailyHour: 21 };
const SALES_WINDOW = 12 * HOUR; // una venta más vieja que esto ya no se avisa
const CART_WAIT = HOUR;
const CART_WINDOW = 24 * HOUR;

async function migrate() {
  await query(`
    CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY, value JSONB NOT NULL);
    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id SERIAL PRIMARY KEY,
      store_id BIGINT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
      endpoint TEXT NOT NULL UNIQUE,
      keys JSONB NOT NULL,
      prefs JSONB NOT NULL,
      since JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS push_log (
      sub_id INT NOT NULL REFERENCES push_subscriptions(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      ref TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY (sub_id, kind, ref)
    );`);
}

let keys = null;
async function vapid() {
  if (keys) return keys;
  await query(`INSERT INTO app_settings (key, value) VALUES ('vapid', $1) ON CONFLICT (key) DO NOTHING`, [JSON.stringify(webpush.generateVAPIDKeys())]);
  keys = (await query(`SELECT value FROM app_settings WHERE key='vapid'`)).rows[0].value;
  return keys;
}
function subject() {
  const u = process.env.PUBLIC_URL || (process.env.RAILWAY_PUBLIC_DOMAIN && `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`);
  return /^https:/.test(u || '') ? u : 'https://lupo.ar';
}

function cleanPrefs(p, base = DEFAULTS) {
  p = p && typeof p === 'object' ? p : {};
  const bool = (k) => (typeof p[k] === 'boolean' ? p[k] : base[k]);
  const num = (k, lo, hi) => { const v = p[k] == null || p[k] === '' ? NaN : Number(p[k]); return Number.isFinite(v) ? Math.round(Math.min(hi, Math.max(lo, v))) : base[k]; };
  return { sales: bool('sales'), carts: bool('carts'), cartMin: num('cartMin', 0, 1e8), daily: bool('daily'), dailyHour: num('dailyHour', 18, 23) };
}

/* ---------- altas y preferencias (una por celular) ---------- */
async function find(endpoint) {
  return (await query('SELECT * FROM push_subscriptions WHERE endpoint=$1', [String(endpoint || '')])).rows[0] || null;
}
async function status(endpoint) {
  const s = await find(endpoint);
  return s ? { on: true, prefs: cleanPrefs(s.prefs), storeId: String(s.store_id) } : { on: false, prefs: DEFAULTS };
}
async function subscribe(store, sub, prefs) {
  const k = sub && sub.keys;
  if (!sub || !/^https:\/\//.test(sub.endpoint || '') || !k || !k.p256dh || !k.auth) throw new Error('El celular no devolvió una suscripción válida');
  const now = Date.now();
  await query(`INSERT INTO push_subscriptions (store_id, endpoint, keys, prefs, since) VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (endpoint) DO UPDATE SET store_id=$1, keys=$3, prefs=$4, since=$5`,
    [store.id, sub.endpoint, JSON.stringify({ p256dh: k.p256dh, auth: k.auth }), JSON.stringify(cleanPrefs(prefs)), JSON.stringify({ sales: now, carts: now, daily: now })]);
  return status(sub.endpoint);
}
async function setPrefs(endpoint, prefs) {
  const s = await find(endpoint);
  if (!s) return null;
  const old = cleanPrefs(s.prefs), next = cleanPrefs(prefs, old), since = { ...s.since }, now = Date.now();
  // Al prender algo, o cambiarle el monto o la hora, cuenta desde ahora: no llegan avisos atrasados
  if (next.sales && !old.sales) since.sales = now;
  if (next.carts && (!old.carts || next.cartMin !== old.cartMin)) since.carts = now;
  if (next.daily && (!old.daily || next.dailyHour !== old.dailyHour)) since.daily = now;
  await query('UPDATE push_subscriptions SET prefs=$2, since=$3 WHERE id=$1', [s.id, JSON.stringify(next), JSON.stringify(since)]);
  return { on: true, prefs: next, storeId: String(s.store_id) };
}
async function unsubscribe(endpoint) { await query('DELETE FROM push_subscriptions WHERE endpoint=$1', [String(endpoint || '')]); }

/* ---------- envío ---------- */
let sender = (sub, payload, opts) => webpush.sendNotification(sub, payload, opts);
async function push(sub, msg) {
  const k = await vapid();
  try {
    await sender({ endpoint: sub.endpoint, keys: sub.keys }, JSON.stringify(msg),
      { TTL: 12 * 3600, urgency: 'high', timeout: 15000, vapidDetails: { subject: subject(), publicKey: k.publicKey, privateKey: k.privateKey } });
  } catch (e) {
    if (e.statusCode === 404 || e.statusCode === 410) {
      await query('DELETE FROM push_subscriptions WHERE id=$1', [sub.id]);
      throw new Error('Este celular dio de baja los avisos. Volvé a activarlos.');
    }
    throw new Error('No se pudo enviar el aviso' + (e.statusCode ? ` (${e.statusCode})` : ''));
  }
}
// Se reserva antes de mandar: el mismo aviso nunca sale dos veces; si falla, se libera para reintentar
async function once(sub, kind, ref, msg) {
  const r = await query(`INSERT INTO push_log (sub_id, kind, ref) SELECT id, $2, $3 FROM push_subscriptions WHERE id=$1
                         ON CONFLICT DO NOTHING RETURNING ref`, [sub.id, kind, String(ref)]);
  if (!r.rowCount) return false;
  if (!msg) return false; // solo dejar anotado que no corresponde avisar
  try { await push(sub, msg); return true; }
  catch (e) {
    await query('DELETE FROM push_log WHERE sub_id=$1 AND kind=$2 AND ref=$3', [sub.id, kind, String(ref)]);
    console.warn('aviso', kind, ref, e.message);
    return false;
  }
}
async function sendTest(endpoint) {
  const s = await find(endpoint);
  if (!s) throw new Error('Este celular no tiene los avisos activados');
  await push(s, { title: 'Los avisos funcionan ✓', body: 'Así te va a llegar cada venta.', url: '/admin#/app', tag: 'test' });
}

const money = (v) => '$' + Math.round(Number(v) || 0).toLocaleString('es-AR');
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const units = (list) => (list || []).reduce((a, p) => a + (Number(p.quantity) || 1), 0);

async function subsOf(store, pref) {
  const { rows } = await query('SELECT * FROM push_subscriptions WHERE store_id=$1', [store.id]);
  return rows.map((s) => ({ ...s, prefs: cleanPrefs(s.prefs) })).filter((s) => s.prefs[pref]);
}

/* ---------- los tres avisos ---------- */
async function checkSales(store, now = Date.now()) {
  if (!store || !store.access_token) return 0;
  const subs = await subsOf(store, 'sales');
  if (!subs.length) return 0;
  const since = new Date(now - SALES_WINDOW).toISOString();
  let n = 0;
  for (let page = 1; page <= 5; page++) {
    const list = await tn.get(store, `/orders?updated_at_min=${encodeURIComponent(since)}&per_page=100&page=${page}&fields=id,number,total,payment_status,status,paid_at,created_at,products`);
    if (!Array.isArray(list) || !list.length) break;
    for (const o of list) {
      if (!jobs.isPaid(o) || o.status === 'cancelled') continue;
      const at = Date.parse(o.paid_at || o.created_at);
      if (!(at >= now - SALES_WINDOW)) continue;
      const u = units(o.products);
      const msg = { title: `Venta pagada: ${money(o.total)}`, body: `Pedido #${o.number || o.id}` + (u ? ` · ${plural(u, 'producto', 'productos')}` : ''), url: '/admin#/dashboard', tag: 'sale-' + o.id };
      for (const s of subs) if (at >= Number(s.since.sales) && await once(s, 'sale', o.id, msg)) n++;
    }
    if (list.length < 100) break;
  }
  return n;
}

async function checkCarts(store, now = Date.now()) {
  if (!store || !store.access_token) return 0;
  const subs = await subsOf(store, 'carts');
  if (!subs.length) return 0;
  const { rows } = await query(`SELECT * FROM abandoned_carts WHERE store_id=$1 AND status IN ('pending','sent')
      AND total >= $2 AND (email IS NOT NULL OR phone IS NOT NULL) AND tn_created_at BETWEEN $3 AND $4 ORDER BY tn_created_at`,
    [store.id, Math.min(...subs.map((s) => s.prefs.cartMin)), new Date(now - CART_WINDOW), new Date(now - CART_WAIT)]);
  let n = 0;
  for (const c of rows) {
    const to = [];
    for (const s of subs) {
      if (Number(c.total) < s.prefs.cartMin || c.tn_created_at.getTime() < Number(s.since.carts)) continue;
      const seen = await query(`SELECT 1 FROM push_log WHERE sub_id=$1 AND kind='cart' AND ref=$2`, [s.id, String(c.id)]);
      if (!seen.rowCount) to.push(s);
    }
    if (!to.length) continue;
    const ordered = (await jobs.ordersAfterCart(store, c)).length > 0; // ya hizo el pedido: no es un carrito perdido
    const u = units(c.products);
    const msg = ordered ? null : { title: `Carrito abandonado: ${money(c.total)}`, body: (u ? plural(u, 'producto', 'productos') + '. ' : '') + 'Tocá para verlo en Carritos.', url: '/admin#/carts', tag: 'cart-' + c.id };
    for (const s of to) if (await once(s, 'cart', c.id, msg)) n++;
  }
  return n;
}

async function checkDaily(store, now = Date.now()) {
  if (!store || !store.access_token) return 0;
  const subs = (await subsOf(store, 'daily')).filter((s) => { const at = arMoment(now, s.prefs.dailyHour); return now >= at && Number(s.since.daily) < at; });
  const day = arDate(now), due = [];
  for (const s of subs) if (!(await query(`SELECT 1 FROM push_log WHERE sub_id=$1 AND kind='daily' AND ref=$2`, [s.id, day])).rowCount) due.push(s);
  if (!due.length) return 0;
  const t = await todaySummary(store, now);
  if (!t.today) throw new Error(t.error || 'sin datos del día');
  const d = t.today, conv = (Math.round(d.conversion * 1000) / 10).toLocaleString('es-AR');
  const msg = {
    title: d.paidOrders ? `Hoy: ${money(d.revenue)} en ${plural(d.paidOrders, 'venta', 'ventas')}` : 'Hoy todavía no hubo ventas pagadas',
    body: `${plural(d.visitors, 'visitante', 'visitantes')}, conversión ${conv}%.` + (t.carts.n ? ` ${plural(t.carts.n, 'carrito', 'carritos')} para recuperar por ${money(t.carts.total)}.` : ''),
    url: '/admin#/dashboard', tag: 'daily-' + day
  };
  let n = 0;
  for (const s of due) if (await once(s, 'daily', day, msg)) n++;
  return n;
}

let running = false;
async function tick() {
  if (running) return;
  running = true;
  try {
    const { rows } = await query(`SELECT * FROM stores WHERE access_token IS NOT NULL AND uninstalled_at IS NULL
      AND id IN (SELECT store_id FROM push_subscriptions)`);
    for (const s of rows) {
      for (const [name, fn] of [['ventas', checkSales], ['carritos', checkCarts], ['resumen', checkDaily]]) {
        try { await fn(s); } catch (e) { console.warn('avisos', name, s.id, e.message); }
      }
    }
    await query(`DELETE FROM push_log WHERE created_at < now() - interval '30 days'`);
  } catch (e) { console.warn('avisos', e.message); } finally { running = false; }
}
function start() { setTimeout(tick, 30000); setInterval(tick, 5 * 60000); }

module.exports = { migrate, vapid, status, subscribe, setPrefs, unsubscribe, sendTest, checkSales, checkCarts, checkDaily, cleanPrefs, start, tick, DEFAULTS, _setSender(f) { sender = f; } };
