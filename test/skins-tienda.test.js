const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const S = require('../public/skins-tienda.js');
const V = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'variantes-47183.json'), 'utf8'));
const nav = () => new JSDOM(fs.readFileSync(path.join(__dirname, 'fixtures', 'menu.html'), 'utf8')).window.document.querySelector('ul');

test('sizesInStock: solo talles con stock, ordenados y sin repetir', () => {
  assert.deepEqual(S.sizesInStock(V), ['P', 'M', 'G', 'GG']);
  assert.deepEqual(S.sizesInStock([{ option0: 'Negro', option1: 'GG', stock: 2 }, { option0: 'Negro', option1: 'G', stock: 0 }, { option0: 'Natural', option1: 'P', stock: null }]), ['P', 'GG']);
  assert.deepEqual(S.sizesInStock([{ option0: 'P', stock: 3, available: false }]), []);
});
test('sizesInStock: sin talles o sin variantes no inventa', () => {
  assert.deepEqual(S.sizesInStock([]), []);
  assert.deepEqual(S.sizesInStock([{ option0: 'Negro', stock: 1 }, { option0: 'Blanco', stock: 1 }]), []);
  assert.deepEqual(S.sizesInStock([{ option0: null, stock: 1 }]), []);
});
test('menu: sale del menú del tema', () => {
  const m = S.menu(nav());
  assert.deepEqual(m.main.map((x) => x.t), ['Mujer', 'Hombre', 'Fajas', 'Pijamas', 'Medias', 'Ofertas']);
  assert.equal(m.main[0].subs.length, 8);
  assert.equal(m.main[0].subs[0].t, 'Fajas');
  assert.deepEqual(m.main[2].subs.map((x) => x.t), ['Fajas', 'Con pierna', 'Postparto', 'Bodies', 'Bombachas reductoras']);
  assert.deepEqual(m.more.map((x) => x.t), ['Ropa Deportiva']);
  assert.deepEqual(m.extra.map((x) => x.t), ['Mayorista', 'Preguntas frecuentes', 'Guía de fajas', 'Locales']);
});
test('menu: si no reconoce el menú, falla para volver al diseño del tema', () => {
  assert.throws(() => S.menu(new JSDOM('<ul><li><a href="/">Inicio</a></li></ul>').window.document.querySelector('ul')));
});
test('chips: hermanas de la categoría abierta, con la actual marcada', () => {
  const c = S.chips(S.menu(nav()), '/damas/fajas/');
  assert.deepEqual(c.slice(0, 5).map((x) => x.t), ['Todo', 'Fajas', 'Con pierna', 'Postparto', 'Bodies']);
  assert.deepEqual(c.filter((x) => x.on).map((x) => x.t), ['Fajas']);
  assert.ok(S.chips(S.menu(nav()), '/pijamas/').some((x) => x.t === 'Pijamas' && x.on));
});
test('filterSize: oculta lo que no tiene ese talle, también en tarjetas nuevas', () => {
  const doc = new JSDOM('<div id="g"></div>').window.document, g = doc.getElementById('g');
  const add = (sizes) => { const d = doc.createElement('div'); d.setAttribute('data-variants', JSON.stringify(sizes.map((s) => ({ option0: s, stock: 1 })))); g.appendChild(d); return d; };
  const a = add(['P', 'M']), b = add(['G']);
  assert.equal(S.filterSize([a, b], 'M'), 1);
  assert.ok(b.classList.contains('nb-no'));
  const c = add(['P']);
  assert.equal(S.filterSize([a, b, c], 'M'), 1);
  assert.ok(c.classList.contains('nb-no'));
  assert.equal(S.filterSize([a, b, c], ''), 3);
});

test('photo: las fotos propias salen en dos tamaños y las de afuera quedan como están', () => {
  assert.deepEqual(S.photo('/static/home/fajas-1600.webp', 'https://x'), { src: 'https://x/static/home/fajas-1600.webp', srcset: 'https://x/static/home/fajas-800.webp 800w, https://x/static/home/fajas-1600.webp 1600w' });
  assert.deepEqual(S.photo('https://otro.com/a.jpg', 'https://x'), { src: 'https://otro.com/a.jpg' });
});
test('las fotos del inicio existen en los dos tamaños', () => {
  const w = fs.readFileSync(path.join(__dirname, '..', 'public', 'widget.js'), 'utf8');
  const l = [...w.matchAll(/'\/static\/(home\/[a-z-]+)-(\d+)\.webp'/g)];
  assert.equal(l.length, 6);
  l.forEach((m) => [m[2], '800'].forEach((n) => assert.ok(fs.existsSync(path.join(__dirname, '..', 'public', m[1] + '-' + n + '.webp')), m[1] + n)));
});

test('shipLeft: usa lo que falta según Tiendanube', () => {
  const m = (cls, t) => new JSDOM('<div class="' + cls + '"><span class="js-ship-free-dif">' + t + '</span></div>').window.document.querySelector('div');
  assert.equal(S.shipLeft(m('amount', '$23.653,93')), 23653.93);
  assert.equal(S.shipLeft(m('success', '')), 0);
  assert.equal(S.shipLeft(m('condition', '')), null);
  assert.equal(S.shipLeft(null), null);
});

test('wide: marca el producto suelto que se cortaría, no la foto con modelo', () => {
  const s = 64, foto = (x0, x1, y0, y1) => { const d = new Uint8ClampedArray(s * s * 4).fill(240); for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) d.fill(20, (y * s + x) * 4, (y * s + x) * 4 + 3); return d; };
  assert.equal(S.wide(foto(2, 62, 20, 45), s), true, 'pack ancho');
  assert.equal(S.wide(foto(14, 50, 20, 45), s), false, 'producto angosto');
  assert.equal(S.wide(foto(2, 62, 10, 64), s), false, 'modelo hasta el borde de abajo');
});

test('face: cada foto de la carpeta está en la lista, en los dos tamaños, y cada color declarado existe', () => {
  const fs = require('node:fs'), P = require('node:path'), dir = P.join(__dirname, '../public/fotos/');
  const all = fs.readdirSync(dir), base = all.filter((f) => !/-480/.test(f)).map((f) => f.replace('.webp', ''));
  assert.ok(base.length > 40);
  base.forEach((f) => assert.ok(all.includes(f + '-480.webp'), f));
  base.filter((f) => !f.includes('-')).forEach((id) => assert.ok(S.face(id, ''), id));
  base.filter((f) => f.includes('-')).forEach((f) => { const [id, ...c] = f.split('-'); assert.ok(S.face(id, '', c.join('-')).src.includes(f + '.webp'), f); });
  assert.ok(S.face('198578274', '', 'Bordó').src.includes('198578274-bordo.webp'));
  assert.equal(S.face('198566910', '', 'Fucsia'), null);
  assert.equal(S.face('1', ''), null);
  assert.equal(S.face('', ''), null);
});

test('la app avisa que terminó (nb-listo) aunque el diseño nuevo esté apagado', () => {
  const w = require('node:fs').readFileSync(require('node:path').join(__dirname, '../public/widget.js'), 'utf8');
  const init = w.slice(w.indexOf('function init() {'), w.indexOf('window.TiendaWidgets ='));
  assert.ok(init.indexOf("classList.add('nb-listo')") > init.indexOf('skinFinish].forEach'));
});

test('guía de fajas: las tarjetas usan productos que tienen foto con cara', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../public/skins-tienda.js'), 'utf8');
  const ids = src.match(/var GUIA = \{([^}]+)\}/)[1].match(/\d{6,}/g);
  assert.equal(ids.length, 4);
  ids.forEach((id) => assert.ok(S.face(id, ''), id));
});

test('help: guía a la vista, y Ayuda con preguntas frecuentes primero y contacto', () => {
  const h = S.help(S.menu(nav())), ay = h[h.length - 1];
  assert.equal(ay.t, 'Ayuda');
  assert.match(ay.subs[0].url, /preguntas-frecuentes/);
  assert.ok(ay.subs.some((x) => /contacto/.test(x.url)));
  assert.equal(new Set(ay.subs.map((x) => x.url)).size, ay.subs.length);
});
test('guías: usan las medidas de la calculadora y respetan lo cargado en el panel', () => {
  const fit = { measures: [{ k: 'waist', l: 'Cintura' }, { k: 'hip', l: 'Cadera' }], sizes: [{ s: 'P', r: { waist: [60, 67], hip: [84, 89] } }, { s: 'GG / EG', r: { waist: [84, 91], hip: [106, 113] } }] };
  const t = S.guideTable('compresion', { fit, image: 'https://x/a-898e2ccf.png', rows: [], columns: [] });
  assert.deepEqual(t.cols.map((c) => c.t), ['Talle', 'Cintura', 'Cadera', 'Equivale a']);
  assert.deepEqual(t.rows, [['P', '60 a 67', '84 a 89', '36-38'], ['GG / EG', '84 a 91', '106 a 113', '48-50']]);
  // otra imagen cargada en el panel, o una tabla sin datos: queda como siempre
  assert.equal(S.guideHTML('compresion', { fit, image: 'https://x/nueva.png' }, true), '');
  assert.equal(S.guideHTML('otra', { title: 'X' }, true), '');
  // tabla escrita en el panel
  const own = S.guideTable('corpinos', { fit: { measures: [{ k: 'bust', l: 'Busto' }], sizes: [] }, columns: ['Talle', 'Busto (cm)'], rows: [['P', '1 a 2']] });
  assert.deepEqual(own.cols[1], { t: 'Busto', u: 'cm', main: true });
  assert.ok(!S.guideHTML('otra', { title: '<b>', columns: ['T'], rows: [['<img>']] }, false).match(/<img|<h3><b>/));
});
test('fitLists: el carrusel de productos vuelve a medir si la sección cambia de ancho', () => {
  const doc = new JSDOM('<main><div class="js-products-list-swiper"></div></main>').window.document, n = doc.querySelector('.js-products-list-swiper');
  let w = 1248, calls = 0, cb, off = 0; const undo = [];
  Object.defineProperty(n, 'clientWidth', { get: () => w });
  class RO { constructor(f) { cb = f; } observe() {} disconnect() { off++; } }
  S.fitLists([n], undo, RO);
  cb(); // el tema todavía no armó el carrusel: no falla
  n.swiper = { size: 1248, update() { calls++; this.size = w; } };
  cb(); assert.equal(calls, 0);
  w = 1782; cb(); assert.equal(calls, 1); assert.equal(n.swiper.size, 1782);
  cb(); assert.equal(calls, 1);
  undo.forEach((f) => f()); assert.equal(off, 1);
});
test('pie: redes con la cuenta de Lupo Argentina y su ícono', () => {
  assert.deepEqual(S.REDES.map((r) => r[1]), ['https://www.instagram.com/lupoargentina/', 'https://www.facebook.com/lupoargentina/', 'https://www.tiktok.com/@lupoargentina']);
  S.REDES.forEach((r) => assert.match(r[2], /^[Mm][\d.]/));
});
test('horario del showroom: 10 a 17 h, sin jueves, con o sin turno', () => {
  const pie = 'Lunes, martes, miércoles y viernes de 10 a 17 h, con o sin turno';
  assert.equal(S.hours('Lunes a viernes de 9 a 16 h, solo con cita previa'), pie);
  assert.equal(S.hours(pie), pie);
  assert.equal(S.hours('lunes a viernes de 10 a 17 h'), 'lunes, martes, miércoles y viernes de 10 a 17 h');
  assert.equal(S.hours('Villa Crespo (CABA), de lunes a viernes de 9 a 16 h.'), 'Villa Crespo (CABA), los lunes, martes, miércoles y viernes de 10 a 17 h.');
  assert.equal(S.hours('Solo con cita previa'), 'Podés venir sin turno; con turno tenés prioridad');
  assert.equal(S.hours('Equipo: lunes a viernes de 9 a 17 h'), 'Equipo: lunes a viernes de 9 a 17 h');
  assert.equal(S.hours('talles 9 a 16'), 'talles 9 a 16');
});
test('turnos: botón en la tarjeta del showroom, una sola vez y no en los otros locales', () => {
  const d = new JSDOM('<main><div><a class="lloc-btn lloc-btn-primario" href="https://wa.me/1" target="_blank">Agendar por WhatsApp</a></div><div><a class="lloc-btn lloc-btn-primario" href="https://wa.me/2">WhatsApp</a></div></main>').window.document;
  S.turnoBtn(d.querySelector('main')); S.turnoBtn(d.querySelector('main'));
  assert.deepEqual([...d.querySelectorAll('a')].map((x) => x.textContent), ['Reservar turno', 'Agendar por WhatsApp', 'WhatsApp']);
  assert.equal(d.querySelector('.nb-turno').href, 'https://turnos.lupo.ar/');
  assert.equal(d.querySelectorAll('.lloc-btn-primario').length, 2);
});
test('preguntas frecuentes: asistente las 24 horas y equipo de 9 a 17', () => {
  const d = new JSDOM('<main><p>Otra cosa</p><p>Lunes a viernes de 9 a 16 h</p></main>').window.document;
  const undo = []; global.document = d;
  try { S.support(d.querySelector('main'), undo); } finally { delete global.document; }
  const p = d.querySelectorAll('p');
  assert.equal(p[0].textContent, 'Otra cosa');
  assert.equal(p[1].innerHTML, S.ATENCION.join('<br>'));
  undo.forEach((f) => f());
  assert.equal(p[1].textContent, 'Lunes a viernes de 9 a 16 h');
});
test('turnos: la guía dice que se puede venir sin turno, sin repetir el cambio', () => {
  const t = S.dosVias('Agendá una cita por WhatsApp y te atendemos en nuestro showroom.');
  assert.equal(t, 'Podés venir sin turno, y si reservás en la web o por WhatsApp tenés prioridad. Te atendemos en nuestro showroom.');
  assert.equal(S.dosVias(t), t);
  assert.equal(S.dosVias('Escribinos'), 'Pedí tu turno');
});
test('productos similares: tarjeta vertical y foto entera, sin recorte', () => {
  const css = S.cssTienda(), r = 'html.nb-tienda :is(.section-related-products,.section-featured-home) .js-item-product:not(.js-quickshop-container) ';
  const rule = (sel) => { const i = css.indexOf(r + sel + '{'); return i < 0 ? '' : css.slice(i, css.indexOf('}', i)); };
  assert.match(rule('.product-item-image-container'), /aspect-ratio:3\/4!important/);
  assert.match(rule('.product-item-image'), /object-fit:contain!important/);
});

test('menú de celular: el gesto no pasa a la página de atrás', () => {
  const box = (scrollTop, scrollHeight) => ({ scrollTop, scrollHeight, clientHeight: 600 });
  assert.equal(S.holds(null, -10), true);
  assert.equal(S.holds(box(0, 600), -10), true);
  assert.equal(S.holds(box(0, 600), 10), true);
  assert.equal(S.holds(box(0, 900), -10), false);
  assert.equal(S.holds(box(0, 900), 10), true);
  assert.equal(S.holds(box(300, 900), -10), true);
  assert.equal(S.holds(box(300, 900), 10), false);
});

test('inicio: la foto de las listas llena la tarjeta vertical', () => {
  const css = S.cssTienda(), sel = 'html.nb-tienda .section-featured-home .js-item-product:not(.js-quickshop-container) .product-item-image-container .product-item-image{object-fit:cover!important}';
  assert.ok(css.includes(sel)); assert.ok(css.indexOf(sel) > css.indexOf('object-fit:contain!important'));
});
test('compra rápida: en computadora la foto llena todo el lado izquierdo', () => {
  const css = S.cssTienda(), z = 'html.nb-tienda #quickshop-modal ';
  const i = css.indexOf('@media (min-width:768px){' + z + '.quickshop-image-container{');
  assert.ok(i > 0);
  const block = css.slice(i, css.indexOf('}}', i));
  assert.match(block, /\.quickshop-image-container\{[^}]*padding:0!important/);
  assert.match(block, /\.quickshop-image\{[^}]*height:100%!important[^}]*object-fit:cover!important/);
});
test('compra rápida: en celular la foto va de lado a lado', () => {
  const css = S.cssTienda(), i = css.indexOf('@media (max-width:767px){html.nb-tienda #quickshop-modal ');
  assert.ok(i > 0);
  const block = css.slice(i, css.indexOf('}}', i));
  assert.match(block, /\.js-quickshop-image-padding\{[^}]*width:100%!important;max-width:none!important[^}]*aspect-ratio:4\/5/);
  assert.match(block, /\.quickshop-image\{[^}]*object-fit:cover!important/);
});
test('ofertas relámpago: la foto es vertical, como en las otras listas', () => {
  assert.match(S.cssTienda(), /html\.nb-tienda \.tw-fl-c img\{aspect-ratio:3\/4/);
});
