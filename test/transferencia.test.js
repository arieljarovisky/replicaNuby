const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '../public/widget.js'), 'utf8');
const body = src.match(/function storeTransferPct\(fallback\) \{[\s\S]*?\n  \}/)[0];
const pct = (variants, fallback) => new Function('$$', body + '; return storeTransferPct;')(() => variants.map((v) => ({ getAttribute: () => typeof v === 'string' ? v : JSON.stringify([v]) })))(fallback);
const v = (n, s) => ({ price_number: n, price_with_payment_discount_short: s });
test('el % por transferencia de los reels sale de la tienda', () => {
  assert.equal(pct([v(55999, '$47.599,15')], 15), 15);
  assert.equal(pct([v(55999, '$50.399,10')], 15), 10);
  assert.equal(pct([v(31999, '$31.999,00')], 15), 0);
});
test('si la página no lo trae vale el del panel, y 0 lo apaga', () => {
  assert.equal(pct([], 15), 15);
  assert.equal(pct(['roto', v(100, null)], 10), 10);
  assert.equal(pct([v(55999, '$47.599,15')], 0), 0);
});
