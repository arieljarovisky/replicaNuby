const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'public', 'widget.js'), 'utf8');
const card = (id, name) => `<div class="js-item-product" data-product-id="${id}"><div class="product-item-image-container"><a href="/productos/${id}/"><img src="data:image/gif;base64,R0lGOD"></a></div><div class="js-item-name">${name}</div><span class="js-price-display">$ 100</span></div>`;

const open = [];
test.afterEach(() => { while (open.length) open.pop().window.close(); });
function run(config) {
  const dom = new JSDOM('<body><main id="g">' + card(1, 'Faja') + card(2, 'Body') + '</main></body>', { url: 'https://lupo.ar/damas/', runScripts: 'outside-only', pretendToBeVisual: true });
  open.push(dom);
  const w = dom.window;
  w.matchMedia = () => ({ matches: false, addEventListener() {} });
  w.TW_PREVIEW = true; w.TW_REMOTE_CONFIG = config;
  w.eval(SRC);
  return new Promise((r) => w.document.readyState === 'loading' ? w.document.addEventListener('DOMContentLoaded', () => r(dom)) : r(dom));
}
const on = (extra) => ({ badges: { enabled: false }, wishlist: Object.assign({ enabled: true, onCards: true }, extra) });

test('favoritos: el corazón sale en cada tarjeta aunque las etiquetas estén apagadas', async () => {
  const dom = await run(on()), d = dom.window.document;
  assert.equal(d.querySelectorAll('.js-item-product .tw-heart').length, 2);
  assert.equal(d.querySelectorAll('.tw-badges').length, 0);
});
test('favoritos: apagado en las tarjetas, no dibuja corazones', async () => {
  const dom = await run(on({ onCards: false }));
  assert.equal(dom.window.document.querySelectorAll('.tw-heart').length, 0);
});
test('favoritos: tocar el corazón guarda y volver a tocarlo saca, y lo anuncia', async () => {
  const dom = await run(on()), d = dom.window.document, h = d.querySelector('.tw-heart');
  assert.equal(h.getAttribute('aria-pressed'), 'false');
  h.click();
  assert.equal(h.getAttribute('aria-pressed'), 'true');
  assert.equal(h.getAttribute('aria-label'), 'Quitar de favoritos: Faja');
  assert.equal(d.querySelector('.tw-wish-fab b').textContent, '1');
  assert.equal(d.querySelectorAll('.tw-heart')[1].getAttribute('aria-pressed'), 'false');
  h.click();
  assert.equal(h.getAttribute('aria-pressed'), 'false');
  assert.equal(d.querySelector('.tw-wish-fab b').textContent, '0');
});
test('favoritos: guarda la foto que se ve al tocar, no la de carga', async () => {
  const dom = await run(on()), d = dom.window.document;
  d.querySelector('.js-item-product img').src = 'https://lupo.ar/faja.webp';
  d.querySelector('.tw-heart').click();
  assert.equal(d.querySelector('.tw-wi img').getAttribute('src'), 'https://lupo.ar/faja.webp');
});
test('favoritos: las tarjetas que se cargan después, o copiadas por el carrusel, tienen un solo corazón que funciona', async () => {
  const dom = await run(on()), d = dom.window.document, g = d.getElementById('g');
  g.insertAdjacentHTML('beforeend', card(3, 'Medias'));
  g.appendChild(d.querySelector('.js-item-product').cloneNode(true));
  await new Promise((r) => setTimeout(r, 400));
  const cards = [...d.querySelectorAll('.js-item-product')];
  assert.deepEqual(cards.map((c) => c.querySelectorAll('.tw-heart').length), [1, 1, 1, 1]);
  cards[3].querySelector('.tw-heart').click();
  assert.equal(cards[0].querySelector('.tw-heart').getAttribute('aria-pressed'), 'true');
});
async function relampago(extra) {
  const dom = new JSDOM('<html class="nb-tienda"><body><main><section>x</section></main></body></html>', { url: 'https://lupo.ar/', runScripts: 'outside-only', pretendToBeVisual: true });
  open.push(dom);
  const w = dom.window;
  w.matchMedia = () => ({ matches: false, addEventListener() {} });
  w.NBSkins = { face: (id) => id === 'd1' ? { src: 'https://x/d1.webp', srcset: 'https://x/d1-480.webp 480w' } : null };
  w.TW_PREVIEW = true; w.TW_PREVIEW_PAGE = 'home';
  w.TW_REMOTE_CONFIG = Object.assign({ flash: { enabled: true }, wishlist: { enabled: true, onCards: true } }, extra);
  w.eval(SRC);
  await new Promise((r) => setTimeout(r, 100));
  return w.document;
}
test('ofertas relámpago: cada tarjeta tiene su corazón, y guarda el precio de lista porque la oferta termina', async () => {
  const d = await relampago(), hs = d.querySelectorAll('.tw-fl-c .tw-heart');
  assert.equal(hs.length, 4);
  hs[0].click();
  assert.equal(hs[0].getAttribute('aria-pressed'), 'true');
  assert.equal(hs[1].getAttribute('aria-pressed'), 'false');
  assert.equal(d.querySelector('.tw-wi small').textContent, '$67.163');
});
test('ofertas relámpago: sin corazón si está apagado en las tarjetas', async () => {
  const d = await relampago({ wishlist: { enabled: true, onCards: false } });
  assert.equal(d.querySelectorAll('.tw-fl-c').length, 4);
  assert.equal(d.querySelectorAll('.tw-heart').length, 0);
});
test('ofertas relámpago: usa la misma foto con cara que el resto de la tienda', async () => {
  const im = [...(await relampago()).querySelectorAll('.tw-fl-c img')];
  assert.equal(im[0].getAttribute('src'), 'https://x/d1.webp');
  assert.match(im[1].getAttribute('src'), /^data:image/);
});
