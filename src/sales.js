// Ventas y resumen del día: los usan el panel y los avisos al celular
const { query } = require('./db');
const tn = require('./tiendanube');

// Ventas del período desde Tiendanube (cacheado 10 min): pedidos, facturación y pedidos con cupones de la app
const salesCache = new Map();
async function salesSummary(store, from, to, ttlMs = 10 * 60000) {
  const key = `${ttlMs}|${store.id}|${from.toISOString().slice(0, 13)}|${to.toISOString().slice(0, 13)}`;
  const hit = salesCache.get(key);
  if (hit && hit.exp > Date.now()) return hit.v;
  const orders = [];
  for (let page = 1; page <= 15; page++) {
    let list;
    try { list = await tn.get(store, `/orders?created_at_min=${encodeURIComponent(from.toISOString())}&created_at_max=${encodeURIComponent(to.toISOString())}&per_page=200&page=${page}&fields=id,number,coupon,payment_status,status,total,created_at`); }
    catch (e) { if (e.status === 404) break; throw e; }
    if (!Array.isArray(list) || !list.length) break;
    orders.push(...list);
    if (list.length < 200) break;
  }
  const paid = (o) => ['paid', 'authorized'].indexOf(String(o.payment_status || '').toLowerCase()) > -1 && o.status !== 'cancelled';
  const valid = orders.filter((o) => o.status !== 'cancelled');
  const withPrefix = (pre) => {
    const l = valid.filter((o) => (o.coupon || []).some((c) => String(c.code || '').toUpperCase().indexOf(pre) === 0));
    const pl = l.filter(paid);
    return { orders: l.length, paid: pl.length, revenue: pl.reduce((a, o) => a + (Number(o.total) || 0), 0), pending: l.filter((o) => !paid(o)).reduce((a, o) => a + (Number(o.total) || 0), 0) };
  };
  const paidList = valid.filter(paid);
  const revenue = paidList.reduce((a, o) => a + (Number(o.total) || 0), 0);
  const v = {
    orders: valid.length, paidOrders: paidList.length, revenue, avgTicket: paidList.length ? revenue / paidList.length : 0,
    pendingOrders: valid.filter((o) => String(o.payment_status).toLowerCase() === 'pending').length,
    scratch: withPrefix('REGALO'), cartCoupon: withPrefix('VOLVE')
  };
  salesCache.set(key, { v, exp: Date.now() + ttlMs });
  return v;
}

const AR = 3 * 3600000; // Argentina: UTC-3 todo el año
function arDate(ms) { return new Date(ms - AR).toISOString().slice(0, 10); }
function arMoment(ms, hour) { return Date.parse(arDate(ms) + 'T00:00:00-03:00') + hour * 3600000; }

async function dayTo(store, from, to) {
  const visitors = (await query(`SELECT count(DISTINCT visitor)::int AS n FROM events
    WHERE store_id=$1 AND type='pageview' AND created_at BETWEEN $2 AND $3`, [store.id, from, to])).rows[0].n;
  const s = await salesSummary(store, from, to, 60000);
  return { revenue: s.revenue, paidOrders: s.paidOrders, pendingOrders: s.pendingOrders, visitors, conversion: visitors ? s.paidOrders / visitors : 0 };
}

// Hoy, ayer hasta la misma hora y carritos de las últimas 48 h que todavía se pueden recuperar
async function todaySummary(store, now = Date.now()) {
  const start = arMoment(now, 0), DAY = 86400000;
  const carts = (await query(`SELECT count(*)::int AS n, coalesce(sum(total),0)::float AS total FROM abandoned_carts
    WHERE store_id=$1 AND status IN ('pending','sent') AND (email IS NOT NULL OR phone IS NOT NULL)
      AND tn_created_at BETWEEN $2 AND $3`, [store.id, new Date(now - 2 * DAY), new Date(now)])).rows[0];
  let today = null, yesterday = null, error = null;
  if (store.access_token) {
    try {
      today = await dayTo(store, new Date(start), new Date(now));
      yesterday = await dayTo(store, new Date(start - DAY), new Date(now - DAY));
    } catch (e) { error = e.message; }
  } else error = 'La tienda no está conectada con Tiendanube';
  return { at: new Date(now).toISOString(), today, yesterday, carts, error };
}

module.exports = { salesSummary, todaySummary, arDate, arMoment };
