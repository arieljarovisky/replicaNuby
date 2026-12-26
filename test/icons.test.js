const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'public', 'widget.js'), 'utf8');
const PICTO = /[\u{1F000}-\u{1FAFF}\u26A1\u2764]/u;

function run(config, cart) {
  const dom = new JSDOM('<body><header></header><main><span class="js-price-display">$ 100</span><form class="js-product-form"><input type="submit" class="js-addtocart" value="Agregar"></form></main></body>', { url: 'https://lupo.ar/productos/x/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.matchMedia = () => ({ matches: false, addEventListener() {} });
  w.LS = { product: { id: 1, name: 'Faja' }, variants: [{ id: 1, stock: 2 }] };
  w.TW_PREVIEW = true; w.TW_PREVIEW_CART = cart;
  w.TW_REMOTE_CONFIG = config;
  w.eval(SRC);
  return new Promise((r) => w.document.readyState === 'loading' ? w.document.addEventListener('DOMContentLoaded', () => r(dom)) : r(dom));
}
const text = (dom) => { const b = dom.window.document.body.cloneNode(true); b.querySelectorAll('style,script').forEach((n) => n.remove()); return b.textContent; };

test('los emojis de los textos salen como SVG en todos los widgets de la ficha', async () => {
  const dom = await run({ freeShip: { enabled: true, threshold: 100000 }, bundle: { enabled: true, scope: 'all' }, sizeChart: { defaultChart: 'a', charts: { a: { title: 'A', columns: ['T'], rows: [['P']] } } } }, 60000);
  const d = dom.window.document;
  assert.ok(!PICTO.test(text(dom)), text(dom).match(PICTO));
  assert.ok(d.querySelector('.tw-fs-t .tw-ico'));
  assert.match(d.querySelector('.tw-fs-t').textContent, /¡Estás a \$\s40\.000 de tener envío gratis!/);
  assert.ok(d.querySelector('.tw-stock .tw-ico') && d.querySelector('.tw-live .tw-ico') && d.querySelector('.tw-link .tw-ico') && d.querySelector('.tw-cd .tw-ico'));
  dom.window.close();
});
test('un emoji sin ícono no se muestra, y el texto del panel no puede meter HTML', async () => {
  const dom = await run({ freeShip: { enabled: true, threshold: 100000, text: '🦄 Hola ❤️ <img src=x> ★ {amount}' } }, 60000);
  const t = dom.window.document.querySelector('.tw-fs-t');
  assert.match(t.textContent, /^Hola\s+<img src=x> ★ \$\s40\.000$/);
  assert.equal(t.querySelectorAll('img').length, 0);
  assert.equal(t.querySelectorAll('.tw-ico').length, 1);
  dom.window.close();
});
