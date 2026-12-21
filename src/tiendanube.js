// Cliente mínimo de la API de Tiendanube
const API_VERSION = process.env.TN_API_VERSION || '2025-03';
const USER_AGENT = process.env.TN_USER_AGENT || `NubeBoost (${process.env.CONTACT_EMAIL || 'admin@example.com'})`;

function authorizeUrl(state) {
  return `https://www.tiendanube.com/apps/${process.env.TN_APP_ID}/authorize?state=${encodeURIComponent(state)}`;
}

async function exchangeCode(code) {
  const res = await fetch('https://www.tiendanube.com/apps/authorize/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: process.env.TN_APP_ID,
      client_secret: process.env.TN_CLIENT_SECRET,
      grant_type: 'authorization_code',
      code
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw new Error('No se pudo obtener el token: ' + JSON.stringify(data));
  }
  return { accessToken: data.access_token, scope: data.scope, storeId: String(data.user_id || data.store_id) };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(store, method, path, body, attempt = 0) {
  const res = await fetch(`https://api.tiendanube.com/${API_VERSION}/${store.id}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${store.access_token}`,
      'User-Agent': USER_AGENT,
      'Content-Type': 'application/json'
    },
    body: body ? JSON.stringify(body) : undefined
  });
  if (res.status === 429 && attempt < 4) {
    const wait = Number(res.headers.get('x-rate-limit-reset')) || 1500;
    await sleep(Math.min(wait, 10000));
    return api(store, method, path, body, attempt + 1);
  }
  if (res.status === 404 && method === 'GET') return null;
  const text = await res.text();
  let data;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    const err = new Error(`Tiendanube ${method} ${path} → ${res.status}: ${text.slice(0, 300)}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

const get = (store, path) => api(store, 'GET', path);
const post = (store, path, body) => api(store, 'POST', path, body);

function pickLang(v) {
  if (v == null) return '';
  if (typeof v === 'string') return v;
  return v.es || v.pt || v.en || Object.values(v)[0] || '';
}

async function registerWebhooks(store, baseUrl) {
  const url = `${baseUrl}/webhooks/tiendanube`;
  const wanted = ['product/updated', 'order/created', 'order/paid', 'app/uninstalled'];
  let existing = [];
  try { existing = (await get(store, '/webhooks')) || []; } catch (e) { console.warn('webhooks list', e.message); }
  for (const event of wanted) {
    if (existing.some((w) => w.event === event && w.url === url)) continue;
    try { await post(store, '/webhooks', { event, url }); }
    catch (e) { console.warn('webhook', event, e.message); }
  }
}

// Dirección pública de la tienda: el dominio propio (ej. lupo.ar), no el interno de Tiendanube
function storeUrl(store) {
  const d = String((store && store.domain) || '');
  const own = d && !/mitiendanube\.com$|nuvemshop\.com\.br$|tiendanube\.com$/i.test(d);
  if (own) return `https://${d}`;
  const o = store && store.detected_style && store.detected_style.origin;
  if (o && /^https:\/\//.test(o)) return o.replace(/\/$/, '');
  return d ? `https://${d}` : '';
}

module.exports = { storeUrl, authorizeUrl, exchangeCode, api, get, post, pickLang, registerWebhooks };
