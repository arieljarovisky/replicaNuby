const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const S = require('../public/skins.js');
const fx = (f) => fs.readFileSync(path.join(__dirname, 'fixtures', f), 'utf8');
const V = JSON.parse(fx('variantes-47183.json'));
const words = (n) => n.textContent.replace(/\s+/g, ' ').trim();

test('arm: reparte siempre igual a la misma persona', () => {
  assert.equal(S.arm('v1', 'product', 100), 'new');
  assert.equal(S.arm('v1', 'product', 0), 'old');
  assert.equal(S.arm('v1', 'product', 50), S.arm('v1', 'product', 50));
  let n = 0; for (let i = 0; i < 10000; i++) if (S.arm('mb' + i.toString(36) + 'x', 'product', 50) === 'new') n++;
  assert.ok(n >= 4800 && n <= 5200, 'nuevas: ' + n);
});

test('start: si algo falla, la página vuelve a como estaba', () => {
  const doc = new JSDOM('<p>a</p>').window.document;
  const w = console.warn; console.warn = () => {};
  const ok = S.start(doc, 'nb-ficha', (undo) => { doc.body.innerHTML = '<p>b</p>'; undo.push(() => { doc.body.innerHTML = '<p>a</p>'; }); throw new Error('x'); });
  console.warn = w;
  assert.equal(ok, false);
  assert.equal(doc.documentElement.classList.contains('nb-ficha'), false);
  assert.equal(doc.body.innerHTML, '<p>a</p>');
  assert.equal(S.start(doc, 'nb-ficha', () => {}), true);
  assert.equal(doc.documentElement.classList.contains('nb-ficha'), true);
});

test('optionState: talles agotados según el color', () => {
  const st = (vals, i) => S.optionState(V, vals, i, ['P', 'M', 'G', 'GG']);
  assert.deepEqual(st(['', 'Natural'], 0).filter((x) => x.soldOut).map((x) => x.value), ['GG']);
  assert.deepEqual(st(['M', 'Negro'], 0).filter((x) => x.soldOut), []);
  assert.deepEqual(st(['M', 'Negro'], 0).filter((x) => x.selected).map((x) => x.value), ['M']);
});

test('optionState: el color no se bloquea aunque falte el talle elegido', () => {
  const c = S.optionState(V, ['GG', 'Negro'], 1, ['Natural', 'Negro'], true);
  assert.deepEqual(c.map((x) => x.soldOut), [false, false]);
});

test('optionState: una sola opción, sin variantes y todo agotado', () => {
  const uno = [{ option0: 'P', stock: 3 }, { option0: 'M', stock: 0 }, { option0: 'G', stock: null }];
  assert.deepEqual(S.optionState(uno, [''], 0, ['P', 'M', 'G']).map((x) => x.soldOut), [false, true, false]);
  assert.deepEqual(S.optionState([], [], 0, []), []);
  assert.ok(S.optionState(uno.map((v) => ({ ...v, stock: 0 })), [''], 0, ['P', 'M', 'G']).every((x) => x.soldOut));
});

test('accordion: agrupa la descripción y conserva todo el texto', () => {
  const doc = new JSDOM('<main>' + fx('descripcion-47183.html') + '</main>').window.document;
  const d = doc.querySelector('.js-product-description');
  const antes = [...d.querySelectorAll('h3,p,li')].map(words);
  assert.equal(S.accordion(d), true);
  const det = [...d.querySelectorAll('details')];
  assert.deepEqual(det.map((x) => words(x.querySelector('summary'))), ['Características', 'Composición y cuidados', 'Preguntas frecuentes', 'Más información']);
  assert.deepEqual(det.map((x) => x.open), [true, false, false, false]);
  const despues = words(d);
  antes.forEach((t) => assert.ok(despues.includes(t), 'falta: ' + t));
  assert.match(words(det[0]), /Uso diario bajo vestidos/);
  assert.match(words(det[1]), /Poliamida 86%/);
  assert.match(words(det[1]), /No planchar/);
  assert.match(words(det[3]), /brinda compresión suave/);
});

test('accordion: sin títulos no toca nada', () => {
  const doc = new JSDOM('<div id="d"><p>Medias de algodón.</p><p>Pack x3.</p></div>').window.document;
  const d = doc.getElementById('d'), antes = d.innerHTML;
  assert.equal(S.accordion(d), false);
  assert.equal(d.innerHTML, antes);
});

test('sortSizes: ordena los talles y deja igual lo que no conoce', () => {
  assert.deepEqual(S.sortSizes(['M', 'P', 'GG', 'G', 'XG']), ['P', 'M', 'G', 'GG', 'XG']);
  assert.deepEqual(S.sortSizes(['95', '85', '100']), ['85', '95', '100']);
  assert.deepEqual(S.sortSizes(['Único', 'P']), ['Único', 'P']);
});
