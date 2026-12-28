/* NubeBoost: diseño nuevo de la tienda (encabezado, menú, pie, inicio y categorías). La ficha está en skins.js.
   El servidor lo pone después de skins.js y antes de widget.js. Todo el CSS cuelga de html.nb-tienda, .nb-home y .nb-cat:
   sin esas clases, la página queda como la arma el tema. Se prueba en test/skins-tienda.test.js. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./skins.js'));
  else if (root.NBSkins) factory(root.NBSkins);
})(typeof self !== 'undefined' ? self : this, function (NB) {
  'use strict';
  var X = null; // herramientas de widget.js: {C, $, $$, el, emit}

  /* ---------- funciones puras ---------- */
  function path(u) { u = String(u || '').replace(/^https?:\/\/[^/]+/i, '').replace(/[?#].*$/, '').replace(/\/+$/, '').toLowerCase(); return u || '/'; }
  NB.path = path;
  var SIZE = /^(pp|p|m|g|gg|xg|xxg|xxxg|eg|egg|u|único|unico|\d{2,3}[a-f]?|\d{2} ?(al|a|-|\/) ?\d{2}|(pp|p|m|g|gg|xg|xxg)\/(p|m|g|gg|xg|xxg|xxxg))$/i;
  // Talles con stock de un producto. La opción "talle" es la que tiene todos sus valores con forma de talle.
  NB.sizesInStock = function (variants) {
    var list = variants || [], idx = -1;
    for (var i = 0; i < 3 && idx < 0; i++) {
      var vals = list.map(function (v) { return v['option' + i]; });
      if (list.length && vals.every(function (x) { return x != null && SIZE.test(String(x).trim()); })) idx = i;
    }
    if (idx < 0) return [];
    var out = [];
    list.forEach(function (v) {
      var s = String(v['option' + idx]).trim().toUpperCase();
      if (v.available !== false && (v.stock == null || Number(v.stock) > 0) && out.indexOf(s) < 0) out.push(s);
    });
    return NB.sortSizes(out);
  };
  var SHORT = [[/^fajas modeladoras/i, 'Fajas'], [/^fajas con pierna/i, 'Con pierna'], [/^fajas postparto/i, 'Postparto'], [/^bodies/i, 'Bodies'], [/^guia de fajas/i, 'Guía de fajas'], [/^preguntas/i, 'Preguntas frecuentes']];
  var FIRST = ['Fajas', 'Con pierna', 'Postparto', 'Bodies'];
  // En Mujer las fajas van primero: es lo que más se busca
  function order(subs) { var w = function (c) { var i = FIRST.indexOf(c.t); return i < 0 ? 9 : i; }; return subs.map(function (c, i) { return [c, i]; }).sort(function (a, b) { return w(a[0]) - w(b[0]) || a[1] - b[1]; }).map(function (x) { return x[0]; }); }
  function short(t) { t = String(t || '').replace(/\s+/g, ' ').trim(); for (var i = 0; i < SHORT.length; i++) if (SHORT[i][0].test(t)) return SHORT[i][1]; return t; }
  // Menú nuevo a partir del menú que ya tiene el tema: si se agrega una categoría en Tiendanube, aparece sola.
  NB.menu = function (nav) {
    var kids = function (n, sel) { return [].slice.call(n.children).filter(function (c) { return c.matches(sel); }); };
    var link = function (li) { var a = kids(li, 'a')[0]; return a && { t: short(a.textContent), full: a.textContent.replace(/\s+/g, ' ').trim(), url: a.getAttribute('href'), p: path(a.getAttribute('href')) }; };
    var groups = [].slice.call(nav.querySelectorAll('.desktop-list-subitems > li')).map(function (li) {
      var g = link(li); if (!g) return null;
      g.subs = order([].slice.call(li.querySelectorAll('.list-subitems > li')).map(link).filter(Boolean)); return g;
    }).filter(Boolean);
    var by = function (p) { var r = null; groups.forEach(function (g) { if (g.p === p) r = g; g.subs.forEach(function (s) { if (s.p === p) r = s; }); }); return r; };
    var main = [], used = {};
    [['Mujer', '/damas'], ['Hombre', '/hombre'], ['Fajas', '/damas/fajas'], ['Pijamas', '/pijamas'], ['Medias', '/medias'], ['Ofertas', '/ofertas']].forEach(function (w) {
      var g = by(w[1]); if (!g) return;
      used[g.p] = 1;
      var subs = (g.subs || []).slice();
      if (w[1] === '/damas/fajas') { var d = by('/damas'); subs = d ? d.subs.filter(function (s) { return /faja|bodies|reductora/i.test(s.full); }) : []; }
      main.push({ t: w[0], url: g.url, p: g.p, subs: subs });
    });
    if (main.length < 3) throw new Error('no se reconoce el menú del tema');
    // Categorías nuevas del tema que no están en la lista fija (ej. Ropa deportiva)
    var more = groups.filter(function (g) { return !used[g.p]; });
    var extra = kids(nav, 'li').map(link).filter(function (l) { return l && l.p !== '/' && l.p !== '/productos'; });
    return { main: main, more: more, extra: extra, groups: groups };
  };
  // Reserva de turnos del showroom (sitio aparte)
  var TURNOS = NB.turnos = 'https://turnos.lupo.ar/';
  // Páginas de información del menú del tema: la guía a la vista y el resto dentro de Ayuda
  // Con el menú abierto, ¿el gesto movería la página de atrás? dy > 0: el dedo baja.
  // box es la lista del menú, o null si se tocó fuera de ella.
  NB.holds = function (box, dy) {
    if (!box) return true;
    return dy > 0 ? box.scrollTop <= 0 : box.scrollTop + box.clientHeight >= box.scrollHeight - 1;
  };
  NB.help = function (menu) {
    var ex = menu.extra.slice(), has = function (re) { return ex.some(function (e) { return re.test(e.p); }); };
    if (!has(/preguntas/)) ex.unshift({ t: 'Preguntas frecuentes', url: '/preguntas-frecuentes/', p: '/preguntas-frecuentes' });
    if (!has(/contacto/)) ex.push({ t: 'Contacto', url: '/contacto/', p: '/contacto' });
    var first = function (re) { return function (x, y) { return re.test(y.p) - re.test(x.p); }; };
    ex.sort(first(/guia-de-fajas/)).sort(first(/preguntas/));
    var guia = ex.filter(function (e) { return /guia-de-fajas/.test(e.p); })[0], faq = ex[0];
    ex.splice(1, 0, { t: 'Turnos showroom', url: TURNOS, p: TURNOS });
    return (guia ? [{ t: guia.t, url: guia.url, cls: 'gf' }] : []).concat([{ t: 'Ayuda', url: faq.url, subs: ex }]);
  };
  // Botones de arriba de la categoría: las categorías hermanas de la que se está viendo
  NB.chips = function (menu, pathname) {
    var p = path(pathname), hit = null;
    menu.groups.forEach(function (g) { if (g.subs.length && (g.p === p || g.subs.some(function (s) { return s.p === p; }))) hit = g; });
    if (!hit) return menu.main.concat(menu.more).map(function (g) { return { t: g.t, url: g.url, on: g.p === p }; });
    return [{ t: 'Todo', url: hit.url, on: hit.p === p }].concat(hit.subs.map(function (s) { return { t: s.t, url: s.url, on: s.p === p }; }));
  };

  /* ---------- guías de talles ---------- */
  // Las medidas salen del panel: de la tabla si está cargada y, si no, de las que usa "¿Qué talle soy?".
  // Acá va lo que el panel no tiene: título, cómo medir, columnas extra y consejos.
  // img: final del nombre de la imagen vieja que esta guía reemplaza. Si en el panel se carga otra imagen, se muestra esa.
  var CINT = 'La parte más angosta.', CAD = 'La parte más ancha.', BUS = 'La parte de mayor volumen.', MAYOR = 'Si tus medidas dan talles distintos, elegí el mayor.';
  var EQ = { P: '36-38', M: '40-42', G: '44-46', GG: '48-50', XG: '52-54', XXG: '56-58' };
  NB.GUIAS = {
    compresion: { t: 'Fajas y bermudas modeladoras', img: '898e2ccf', fig: 'mujer', how: { waist: CINT, hip: CAD }, main: 'hip', extra: { t: 'Equivale a', v: EQ },
      tips: ['La cadera es la medida más importante.', 'Las fajas tienen mayor compresión y pueden sentirse más ajustadas al principio.', 'Si estás entre dos talles, te recomendamos el mayor.'] },
    bombachas: { t: 'Bombachas', img: '7bc6f02b', fig: 'mujer', how: { waist: CINT, hip: CAD }, main: 'hip', extra: { t: 'Equivale a', v: EQ },
      tips: ['La cadera es la medida más importante.', 'Ejemplo: si tu cintura es M y tu cadera es G, elegí G.'] },
    corpinos: { t: 'Corpiños', fig: 'mujer', how: { bust: BUS + ' Sin apretar y sin corpiño con relleno.' }, main: 'bust', tips: ['Si estás entre dos talles, elegí el mayor.'] },
    'tops-mujer': { t: 'Tops, remeras y blusas', fig: 'mujer', how: { bust: BUS, waist: CINT }, tips: [MAYOR] },
    'calzas-bermudas': { t: 'Calzas, bermudas y shorts', fig: 'mujer', how: { waist: CINT, hip: CAD }, main: 'hip', tips: ['Si tus medidas dan talles distintos, elegí el de la cadera o el mayor.'] },
    'pijama-mujer': { t: 'Pijamas de mujer', img: '52fe83da', fig: 'mujer', how: { bust: BUS, waist: CINT, hip: CAD }, extra: { t: 'Pantalón', v: EQ }, tips: [MAYOR] },
    'pijama-hombre': { t: 'Pijamas de hombre', img: 'd32d6a2c', fig: 'hombre', how: { chest: 'La parte más ancha del pecho.', waist: 'El contorno de la cintura.', hip: CAD }, tips: [MAYOR] },
    boxers: { t: 'Ropa interior de hombre', img: '6af43786', fig: 'hombre', how: { waist: 'A la altura del ombligo.' }, main: 'waist', extra: { t: 'Equivale a', v: { P: '38-40', M: '42-44', G: '46-48', GG: '50-52', XG: '54-56', XXG: '58-60' } },
      tips: ['La ropa interior masculina tiene gran elasticidad.', 'Si estás entre dos talles, podés elegir el mayor para más comodidad.'] },
    medias: { t: 'Medias', img: 'df5c3652', fig: 'pie', how: { shoe: 'Usá tu número de siempre. Si dudás, medí el largo del pie, del talón a la punta.' }, main: 'shoe', extra: { t: 'Largo del pie', u: 'cm', v: { P: '21 a 23', M: '23 a 25', G: '25 a 27', GG: '27 a 29' } },
      tips: ['Si estás entre dos talles, elegí el mayor.', 'El ajuste puede variar según el modelo (deportivas, casuales, compresión).'] }
  };
  var FIG = {
    mujer: { d: 'M52 6v13c0 6-9 8-19 11-7 2-8 7-6 13l8 13c2 11 10 24 10 35 0 13-17 25-17 43 0 18 5 34 6 52h23l3-40 3 40h23c1-18 6-34 6-52 0-18-17-30-17-43 0-11 8-24 10-35l8-13c2-6 1-11-6-13-10-3-19-5-19-11V6', y: { bust: [57, 35, 85], waist: [92, 45, 75], hip: [133, 28, 92] } },
    hombre: { d: 'M50 6v13c0 6-11 8-22 11-8 2-9 8-7 14l9 15c0 13 7 24 8 37 0 13-5 22-5 36l3 54h21l3-42 3 42h21l3-54c0-14-5-23-5-36 1-13 8-24 8-37l9-15c2-6 1-12-7-14-11-3-22-5-22-11V6', y: { chest: [58, 30, 90], waist: [96, 38, 82], hip: [131, 33, 87] } },
    pie: { d: 'M50 180c-15 0-20-12-18-27 2-17 6-26 3-43-3-18-9-30-7-49C30 38 42 20 58 17c15-2 26 10 27 28 1 21-10 41-14 62-3 16 2 28 0 46-2 17-8 27-21 27z' }
  };
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function figura(fig, keys) {
    var F = FIG[fig], n = function (y, i) { return '<circle cx="110" cy="' + y + '" r="9.5" fill="#121212"/><text x="110" y="' + (y + 4) + '" text-anchor="middle" font-size="12" font-weight="600" fill="#fff">' + (i + 1) + '</text>'; };
    var marks = fig === 'pie' ? '<path d="M98 17h12M98 180h12M104 17v163" stroke="#121212" stroke-width="1.6" fill="none"/>' : keys.map(function (k, i) {
      var m = F.y[k]; if (!m) return '';
      return '<path d="M' + m[1] + ' ' + m[0] + 'q' + (m[2] - m[1]) / 2 + ' 9 ' + (m[2] - m[1]) + ' 0" stroke="#121212" stroke-width="2.2" fill="none"/><path d="M' + (m[2] + 3) + ' ' + m[0] + 'H100" stroke="#121212" stroke-width="1" stroke-dasharray="2 3"/>' + n(m[0], i);
    }).join('');
    return '<svg viewBox="16 0 106 192" aria-hidden="true"><path d="' + F.d + '" fill="#e9e9ee" stroke="#8a8a90" stroke-width="1.2" stroke-linejoin="round"/>' + marks + '</svg>';
  }
  // Tabla lista para dibujar: [{t, u, main}] y filas. null si no hay datos o si el panel tiene otra imagen
  NB.guideTable = function (key, chart) {
    var g = Object.prototype.hasOwnProperty.call(NB.GUIAS, key) ? NB.GUIAS[key] : null, fit = chart.fit, own = chart.columns && chart.columns.length && chart.rows && chart.rows.length;
    if (chart.image && !(g && g.img && String(chart.image).indexOf(g.img) > -1)) return null;
    if (own) return {
      cols: chart.columns.map(function (c) { var m = /^(.*?)\s*\(([^)]*)\)$/.exec(c), t = m ? m[1] : c; return { t: t, u: m ? m[2] : '', main: !!(g && g.main && fit && (fit.measures || []).some(function (x) { return x.k === g.main && x.l === t; })) }; }),
      rows: chart.rows
    };
    if (!g || !fit || !fit.sizes || !fit.measures) return null;
    var cols = [{ t: 'Talle', u: '' }].concat(fit.measures.map(function (m) { return { t: m.k === 'shoe' ? 'Calzado' : m.k === 'chest' ? 'Pecho' : m.l, u: m.unit == null ? 'cm' : m.unit, main: m.k === g.main }; }));
    if (g.extra) cols.push({ t: g.extra.t, u: g.extra.u || '' });
    return { cols: cols, rows: fit.sizes.map(function (z) {
      var r = [z.s].concat(fit.measures.map(function (m) { var x = z.r[m.k]; return x ? x[0] + ' a ' + x[1] : ''; }));
      if (g.extra) r.push(g.extra.v[String(z.s).split('/')[0].trim()] || '');
      return r;
    }) };
  };
  NB.guideHTML = function (key, chart, calc) {
    var T = NB.guideTable(key, chart); if (!T) return '';
    var g = NB.GUIAS[key] || {}, fit = chart.fit, ms = fit && fit.measures || [], how = g.how || {}, keys = ms.map(function (m) { return m.k; }).filter(function (k) { return how[k]; });
    var name = {}; ms.forEach(function (m) { name[m.k] = m.k === 'chest' ? 'Pecho' : m.l; });
    return '<h3>' + esc(g.t || chart.title || 'Tabla de talles') + '</h3>' +
      (keys.length ? '<div class="nb-g-how">' + figura(g.fig, keys) + '<div><h4>Cómo medir</h4><ol' + (g.fig === 'pie' ? ' class="u"' : '') + '>' + keys.map(function (k) { return '<li><b>' + esc(name[k]) + '</b>' + esc(how[k]) + '</li>'; }).join('') + '</ol>' + (g.fig === 'pie' ? '' : '<p>Usá un centímetro de costura, sin apretar.</p>') + '</div></div>' : '') +
      '<div class="nb-g-t"><table><thead><tr>' + T.cols.map(function (c) { return '<th scope="col"' + (c.main ? ' class="m"' : '') + '>' + esc(c.t) + (c.u ? ' <small>' + esc(c.u) + '</small>' : '') + '</th>'; }).join('') + '</tr></thead><tbody>' +
      T.rows.map(function (r) { return '<tr>' + r.map(function (v, i) { var m = T.cols[i] && T.cols[i].main ? ' class="m"' : ''; return i ? '<td' + m + '>' + esc(v) + '</td>' : '<th scope="row">' + esc(v) + '</th>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>' +
      (g.tips ? '<ul>' + g.tips.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' : chart.note ? '<p>' + esc(chart.note).replace(/\n/g, '<br>') + '</p>' : '') +
      (calc && fit && ms.length ? '<button type="button" class="tw-btn nb-g-calc">Calcular mi talle</button>' : '') +
      '<p class="f">Guía orientativa: la moldería y la elasticidad pueden variar entre artículos.</p>';
  };

  /* ---------- estilos ---------- */
  NB.cssTienda = function () {
    var T = 'html.nb-tienda ', H = 'html.nb-home ', K = 'html.nb-cat ', O = 'html.nb-otra ', D = '@media (min-width:768px){', M = '@media (max-width:767px){', P = T + '.js-item-product:not(.js-quickshop-container) ', R = T + ':is(.section-related-products,.section-featured-home) .js-item-product:not(.js-quickshop-container) ';
    var W = T + ':is(.tw-fs,.tw-sticky,.tw-launch,.tw-wa,.tw-toast,.tw-cd,.tw-ov,.tw-drawer,.tw-live,.tw-stock,.tw-wch,.tw-up)', V = T + '.tw-modal:not(.reel)', G = T + '.nb-guia ';
    var Q = T + '#modal-cart', Z = T + '#quickshop-modal', L = T + ':is(.js-product-table,.swiper-wrapper:has(>.js-item-product))', J = '.js-item-product:not(.js-quickshop-container)', ff = 'font-family:Barlow,Arial,sans-serif!important';
    return [
      'html.nb-tienda,' + T + 'body{background:#fff!important}',
      T + '.js-head-main,' + T + '.js-head-main *,' + T + '#nav-hamburger *,' + T + '.nb-foot *,' + T + '.tw-db *,' + P + '*{' + ff + '}',
      H + 'main,' + H + 'main *:not(svg),' + K + 'main,' + K + 'main *:not(svg){' + ff + '}',
      T + '.tw-db{background:#121212!important;font-size:14px;padding:8px 16px}' + T + '.tw-db-i{display:none}' + T + '.tw-db-b{color:#fff!important;letter-spacing:0;text-transform:lowercase}',
      T + ':is(.nb-nav,.nb-menu,.nb-foot,.nb-ben,.nb-tiles,.nb-chips,.nb-bar,.nb-hero) :is(a,button,summary):focus-visible{outline:3px solid #2f6fdb;outline-offset:2px}',
      /* widgets flotantes y ventanas de NubeBoost: Barlow, blanco y negro, esquinas de 4 px, sin sombras */
      T + '.tw-root{--tw-p:#121212!important;--tw-pt:#fff!important;--tw-a:#121212!important;--tw-r:4px!important}' + W + ',' + W + ' *{' + ff + '}' + W + '{color:#121212}',
      T + '.tw-fs{background:#fff!important;color:#121212!important;border-top:1px solid #dcdce2;box-shadow:none;padding:10px 16px}' + T + '.tw-fs.top{border-top:0;border-bottom:1px solid #dcdce2}' + T + '.tw-fs-t{font-size:15px;font-weight:500}' + T + '.tw-fs-track{height:4px;border-radius:0;background:#e9e9ee}' + T + '.tw-fs-fill{border-radius:0;background:#121212!important}',
      T + '.tw-sticky{border-top:1px solid #dcdce2;box-shadow:none;gap:14px}' + T + '.tw-sticky img{width:42px;height:56px;border-radius:0;background:#f3f2f2}' + T + '.tw-sticky-name{font-size:16px;font-weight:500}' + T + '.tw-sticky-price{font-size:16px;font-weight:700;opacity:1}',
      W + ' .tw-btn,' + W + '.tw-btn{border-radius:4px;font-weight:600;font-size:16px;min-height:48px}' + W + ' .tw-btn:not(.ghost){background:#121212;color:#fff}' + T + '.tw-code .tw-btn{min-height:40px;font-size:15px}',
      T + '.tw-launch{border-radius:4px;background:#121212;color:#fff;font-size:15px;font-weight:600;min-height:44px;padding:0 16px;box-shadow:none}' + T + '.tw-launch .tw-ico{width:20px;height:20px}',
      T + '.tw-wa a{width:52px;height:52px;background:#121212;box-shadow:none}' + T + '.tw-wa a svg{width:27px;height:27px}' + T + '.tw-wa-tip{border:1px solid #dcdce2;border-radius:4px;box-shadow:none;font-size:15px}',
      T + '.tw-toast{border:1px solid #dcdce2;border-radius:6px;box-shadow:none;font-size:15px;padding:10px 34px 10px 10px}' + T + '.tw-toast b{font-weight:600}' + T + '.tw-toast img{width:48px;height:64px;border-radius:0;background:#f3f2f2}' + T + '.tw-toast small{font-size:14px;opacity:1;color:#555}' + T + '.tw-toast-x{opacity:1}',
      T + '.tw-cd{background:#121212!important;color:#fff!important;font-size:15px}' + T + '.tw-cd-t span{border-radius:4px}',
      T + '.tw-live{border-radius:4px;background:#e9e9ee;color:#121212;font-size:15px;font-weight:500;padding:8px 12px}' + T + '.tw-live:has(.tw-ico) i{display:none}' + T + '.tw-stock{color:#121212;font-size:15px}' + T + '.tw-stock-bar{height:4px;border-radius:0;background:#e9e9ee}' + T + '.tw-stock-bar i{border-radius:0;background:#121212}',
      V + '{border-radius:6px;box-shadow:none;color:#121212}' + V + ' h3{font-size:26px!important;font-weight:500!important;color:#121212;margin-bottom:8px}' + V + ' p{font-size:16px;opacity:1;color:#555}' + V + '>.tw-x{display:flex;align-items:center;justify-content:center;width:44px;height:44px;top:12px;right:12px;padding:0;border:1px solid #dcdce2;border-radius:50%;background:#fff;color:#121212;opacity:1;z-index:2}' + V + ':not(.media) h3:first-child{padding:0 44px}',
      V + ' .tw-in,' + V + ' .tw-fit-in input{min-height:48px;border:1px solid #8a8a90;border-radius:4px;font-size:16px;color:#121212}' + V + ' .tw-err{color:#b3261e;font-size:15px}' + V + ' .tw-fine,' + V + ' .tw-exp{font-size:14px;opacity:1;color:#555}' + V + ' .tw-code{border:1px dashed #121212;font-weight:700}',
      V + ' .tw-gift{display:flex;justify-content:center;margin:4px 0 12px}' + V + ' .tw-scratch{border-radius:0;box-shadow:none}' + V + ' .tw-scratch-prize{background:#e9e9ee}' + V + ' .tw-scratch-prize b{color:#121212;font-weight:700}' + V + ' .tw-scratch-prize span{font-size:15px;opacity:1}',
      V + ' .tw-fit-warn{background:#e9e9ee;color:#121212;border-radius:4px;font-size:15px}' + V + ' .tw-fit-tip,' + V + ' .tw-fit-sub{font-size:15px;opacity:1;color:#555}' + V + ' .tw-rvf-stars button.on{color:#121212}' + V + ' .tw-rvf-add{border:1px dashed #8a8a90;border-radius:4px;min-height:44px;font-size:15px}' + V + ' .tw-rr-promo{border:0;border-radius:4px;background:#e9e9ee;font-size:16px}',
      T + '.tw-wch{text-shadow:none}' + T + '.tw-wch button{border-radius:4px;box-shadow:none;min-height:44px;font-size:15px;font-weight:600;color:#121212}',
      T + '.tw-up-c small{color:#121212}' + T + '.tw-drawer{box-shadow:none;border-left:1px solid #dcdce2}' + T + ':is(.tw-launch,.tw-wa a,.tw-toast-x,.tw-sticky .tw-btn,.tw-modal button):focus-visible{outline:3px solid #2f6fdb;outline-offset:2px}',
      T + '.tw-stars{color:#121212}' + T + '.tw-rv-bar i{height:4px;border-radius:0}' + T + '.tw-rv-bar i span{background:#121212}',
      T + '.tw-bd-ship{border-radius:4px;margin-left:0;font-size:12px;font-weight:600}' + T + '.tw-bd-tag{margin-right:6px}' + T + '.tw-wish-fab{border:1px solid #dcdce2;box-shadow:none}' + T + '.tw-heart{top:auto;bottom:8px;width:36px;height:36px;padding:0;background:#fff;box-shadow:none}' + T + '.tw-heart svg path{stroke:#121212;stroke-width:1.6}' + T + '.tw-heart.on svg path{fill:#121212}' + T + '.free-shipping-message svg{color:#121212!important;fill:#121212!important}',
      V + ':has(.tw-scratch){padding-top:68px}' + 'html.nb-ficha.nb-tienda .tw-wa-tip{display:none}', // en la ficha el cartelito tapaba el botón de compra
      /* guía de talles */
      V + '.wide h3:first-child{padding:0 52px 0 0}' + G + 'h3{margin:0 0 20px!important;line-height:1.2}' + G + '.nb-g-how{display:flex;gap:28px;align-items:center;background:#f3f2f2;padding:20px 24px;margin:0 0 20px}' + G + '.nb-g-how svg{flex:none;width:116px;height:auto}',
      G + 'h4{margin:0 0 12px;font-size:17px!important;font-weight:600!important;color:#121212}' + G + 'ol{list-style:none;margin:0;padding:0;counter-reset:g}' + G + 'ol li{position:relative;counter-increment:g;padding:0 0 0 34px;margin:0 0 12px;font-size:16px;line-height:1.4;color:#555}' + G + 'ol li b{display:block;font-weight:600;color:#121212}',
      G + 'ol li:before{content:counter(g);position:absolute;left:0;top:1px;width:22px;height:22px;border-radius:50%;background:#121212;color:#fff;font-size:14px;font-weight:600;line-height:22px;text-align:center}' + G + 'ol.u li{padding:0}' + G + 'ol.u li:before{display:none}' + G + '.nb-g-how p{margin:0;font-size:15px}',
      G + '.nb-g-t{overflow-x:auto}' + G + 'table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;color:#121212}' + G + ':is(th,td){padding:13px 8px;text-align:left;font-size:16px;font-weight:400;border-bottom:1px solid #dcdce2;white-space:nowrap}' + G + 'thead th{padding:8px;font-size:15px;font-weight:500;color:#555;border-bottom:1px solid #121212;vertical-align:bottom}' + G + 'thead small{font-size:13px;font-weight:400}',
      G + 'tbody th{font-size:17px;font-weight:700}' + G + 'td.m{font-weight:700}' + G + 'thead th.m{color:#121212;font-weight:700}' + G + ':is(th,td):first-child{padding-left:0}' + G + 'ul{margin:18px 0 0;padding:0 0 0 18px;font-size:16px;line-height:1.45;color:#121212}' + G + 'ul li{margin:0 0 6px;list-style:disc}' + G + '.nb-g-calc{width:100%;min-height:52px;margin:18px 0 0}' + G + 'p.f{margin:14px 0 0;font-size:14px}',
      M + G + '.nb-g-how{gap:16px;padding:16px}' + G + '.nb-g-how svg{width:92px}' + G + 'ol li{font-size:15px}' + G + ':is(th,td){padding:12px 5px;font-size:15px}' + G + 'thead th{padding:8px 5px;font-size:14px}' + G + 'thead small{display:block}}',
      /* encabezado */
      T + '.nav-desktop-container{display:none!important}',
      T + '.js-head-main{border-bottom:1px solid #dcdce2}',
      T + '.head-row{display:flex!important;align-items:center;gap:4px;padding:6px 8px!important;min-height:0;position:relative}',
      T + '.head-row .logo-container{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);margin:0;padding:0;width:auto}' + T + '.head-row .logo-img{width:auto!important;height:36px!important;max-height:none!important;max-width:none!important}',
      T + '.head-row .utilities-group>.js-search-container{order:1!important}' + T + '.head-row .utilities-group>.header-account{order:2!important}' + T + '.head-row .utilities-group>.header-cart{order:3!important}' + T + '.head-row .utilities-group{display:flex!important;align-items:center;gap:4px;margin-left:auto}',
      T + '.sticky-header-wrapper.is-fixed{top:var(--nb-db,0px)!important}' + T + '.nb-nav{display:none}' + T + '.nb-ico,' + T + '.head-row .menu-container button,' + T + '.head-row .header-cart button{width:44px;height:44px;border:0;background:none;color:#121212;display:flex;align-items:center;justify-content:center;padding:0;cursor:pointer;position:relative}',
      T + '.nb-ico svg,' + T + '.head-row .header-icon svg{width:24px;height:24px}' + T + '.head-row .header-cart .badge{position:absolute;top:-6px;right:-9px;background:#121212;color:#fff;min-width:18px;height:18px;border-radius:9px;font-size:12px;line-height:18px;padding:0 4px;text-align:center}',
      T + '.js-search-container{position:static!important;max-height:none!important;opacity:1!important;overflow:visible!important;width:auto!important;margin:0!important;padding:0!important}' + T + '.js-search-trigger{display:none!important}',
      T + '.js-search-expand-form{display:none!important}',
      T + '.nb-q-on .js-search-expand-form{display:block!important;position:absolute!important;left:0;right:0;top:100%;width:auto!important;max-width:none!important;background:#fff;padding:12px 20px;border-bottom:1px solid #dcdce2;z-index:30;opacity:1!important;visibility:visible!important;transform:none!important}',
      T + '.nb-q-on .search-form-wrap{max-width:720px;margin:0 auto}' + T + '.nb-q-on .search-input{height:48px;font-size:16px;border:1px solid #8a8a90;border-radius:4px;background:#fff;color:#121212}',
      D + T + '.head-row{padding:14px 40px!important;gap:32px}' + T + '.head-row .logo-container{position:static;transform:none}' + T + '.head-row .logo-img{height:46px!important}',
      T + '.head-row .menu-container{display:none!important}' + T + '.head-row .header-account{display:flex!important;width:44px;height:44px;align-items:center;justify-content:center}' + T + '.head-row .utilities-group{margin-left:0}',
      T + '.nb-nav{display:flex;flex:1;justify-content:center;gap:4px}' + T + '.nb-nav>div{position:relative}',
      T + '.nb-nav>div>a{display:block;padding:12px 16px;font-size:17px;font-weight:500;color:#121212;text-decoration:none;white-space:nowrap}' + T + '.nb-nav>div>a:hover,' + T + '.nb-nav>div:focus-within>a,' + T + '.nb-nav a[aria-current]{text-decoration:underline;text-underline-offset:6px;text-decoration-thickness:2px}',
      T + '.nb-sub{position:absolute;left:0;top:100%;min-width:240px;background:#fff;padding:10px 0;box-shadow:0 12px 28px rgba(0,0,0,.14);visibility:hidden;opacity:0;transition:opacity .12s,visibility .12s;z-index:40}' + T + '.nb-nav>div:hover .nb-sub,' + T + '.nb-nav>div:focus-within .nb-sub{visibility:visible;opacity:1}',
      T + '.nb-sub a{display:block;padding:10px 20px;font-size:16px;color:#121212;text-decoration:none}' + T + '.nb-sub a:hover{background:#f3f2f2}}',
      '@media (min-width:768px) and (max-width:1023px){' + T + '.head-row{gap:12px;padding:12px 20px!important}' + T + '.nb-nav>div>a{padding:12px 8px;font-size:16px}}',
      '@media (min-width:1024px) and (max-width:1279px){' + T + '.head-row{gap:16px}' + T + '.nb-nav>div>a{padding:12px 10px}}',
      '@media (min-width:768px) and (max-width:899px){' + T + '.nb-nav{gap:0}' + T + '.nb-nav>div>a{padding:12px 6px;font-size:15px}}',
      '@media (max-width:1199px){' + T + '.nb-nav .gf{display:none}}',
      T + '.nb-nav>div:last-child .nb-sub{left:auto;right:0}',
      /* menú del celular */
      T + '#nav-hamburger .nav-list>:not(.nb-menu),' + T + '#nav-hamburger .nav-secondary,' + T + '#nav-hamburger>.modal-footer{display:none!important}',
      T + '#nav-hamburger{top:0!important;bottom:0!important;height:auto!important;max-height:none!important;width:74%!important;max-width:360px;margin:0!important;border-radius:0!important;background:#fff!important;color:#121212;box-shadow:0 200px 0 #fff!important}' + T + '#nav-hamburger.modal-visible{left:0!important;right:auto!important;z-index:20002!important}' + T + '#nav-hamburger.modal-visible+.modal-overlay{z-index:20001!important}',
      T + '#nav-hamburger>.modal-header{flex:none;display:flex;justify-content:flex-start;align-items:center;min-height:0;height:auto;padding:16px 20px 8px!important;background:#fff!important;border:0!important}' + T + '#nav-hamburger>.modal-header .modal-close{position:static;display:flex;align-items:center;justify-content:center;width:44px;height:44px;margin:0;padding:0;border:1px solid #dcdce2!important;border-radius:50%;background:#fff}' + T + '#nav-hamburger>.modal-header svg{width:16px;height:16px;margin:0}',
      T + '#nav-hamburger>.modal-body{flex:1 1 auto;height:auto!important;min-height:0;padding:8px 20px 24px!important;background:#fff!important;overflow-y:auto;overscroll-behavior:contain}' + T.trim() + ':has(#nav-hamburger.modal-visible){overflow:hidden}' + T + '#nav-hamburger .nav-list{margin:0;padding:0;background:none}',
      T + '.nb-menu[data-l="1"] .nb-l2,' + T + '.nb-menu[data-l="2"] .nb-l1{display:none}',
      T + '.nb-menu .cta{display:flex;align-items:center;justify-content:center;height:48px;margin:0 0 20px;border:1px solid #121212;font-size:15px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:#121212;text-decoration:none}',
      T + '.nb-menu .it{display:flex;align-items:center;justify-content:space-between;width:100%;min-height:48px;margin:0;padding:0;border:0;background:none;text-align:left;font-size:18px;font-weight:500;color:#121212;text-decoration:none;cursor:pointer}' + T + '.nb-menu .it i{display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:50%;background:#e9e9ee}' + T + '.nb-menu .it i:after{content:"";width:7px;height:7px;margin-left:-3px;border:solid #121212;border-width:0 2px 2px 0;transform:rotate(-45deg)}',
      T + '.nb-menu .sm{min-height:44px;font-size:16px;font-weight:400;color:#555}' + T + '.nb-menu hr{height:1px;margin:16px 0 12px;border:0;background:#dcdce2;opacity:1}',
      T + '.nb-menu .bk{justify-content:flex-start;gap:12px;font-weight:400;color:#555}' + T + '.nb-menu .bk:before{content:"";width:9px;height:9px;margin-left:3px;border:solid #121212;border-width:0 0 2px 2px;transform:rotate(45deg)}' + T + '.nb-menu .all{font-weight:700}' + T + '.nb-menu .it:focus:not(:focus-visible){outline:none}',
      /* páginas de contenido: Guía de fajas (.lg), Mayorista (.lp), Preguntas y Devoluciones (.lupo-faq), Locales (.lloc) y Contacto */
      O + 'main,' + O + 'main *:not(svg):not(svg *){' + ff + '}' + O + 'main{background:#fff;color:#121212}',
      O + '.lg-title,' + O + '.lloc-title,' + O + '.page-header-title,' + O + '.lupo-faq h1,' + O + '.lp-titulo{font-size:44px!important;font-weight:600!important;line-height:1.12!important;letter-spacing:0!important;color:#121212!important}' + O + '.lg h2,' + O + '.lp-h2,' + O + '.lupo-faq h2{font-size:32px!important;font-weight:600!important;line-height:1.2!important;letter-spacing:0!important;color:#121212!important}',
      O + '.lg-eyebrow,' + O + '.lloc-eyebrow,' + O + '.lg-num,' + O + '.lp-etiqueta,' + O + '.lp-hero__marca,' + O + '.lupo-faq__eyebrow,' + O + '.lupo-faq__cabecera span,' + O + '.lupo-faq__cabecera>p,' + O + '.lupo-faq__ayuda-etiqueta{display:none!important}',
      O + '.lg p,' + O + '.lg li,' + O + '.lg-desc,' + O + '.lg-show-steps span,' + O + '.lloc-lead,' + O + '.lloc-dato,' + O + '.lp-bajada,' + O + '.lp-categoria p,' + O + '.lp-argumento p,' + O + '.lp-paso p,' + O + '.lp-pregunta p,' + O + '.lupo-faq__respuesta p,' + O + '.lupo-faq__hero p,' + O + '.lupo-faq__ayuda p,' + O + '.contact-intro,' + O + '.contact-info-item{font-size:17px!important;line-height:1.5!important;color:#555!important}' + O + '.lg p strong,' + O + '.lg li strong{color:#121212!important}',
      O + '.lg a:not(.lg-card):not(.lg-show-btn),' + O + '.lupo-faq__enlace,' + O + '.lupo-faq__enlace span,' + O + '.lloc-nota{color:#121212!important;text-decoration:underline;text-underline-offset:4px}',
      /* guía */
      O + '.lg-lead{max-width:680px;font-size:19px!important}' + O + '.lg-box,' + O + '.lg-tip{background:#f3f2f2!important;border:0!important;border-radius:0!important;padding:20px 24px!important}' + O + '.lg-sec{border-color:#dcdce2!important}',
      O + '.lg-chips a{border:1px solid #121212!important;border-radius:4px!important;font-size:16px!important;font-weight:500;text-decoration:none!important}' + O + '.lg .lg-chips.lg-chips a:is(:hover,:focus-visible,:active){background:#121212!important;color:#fff!important}',
      O + '.lg-card{border:0!important;border-radius:0!important;background:none!important}' + O + '.lg-card img{width:100%!important;height:auto!important;aspect-ratio:3/4!important;object-fit:cover!important;object-position:50% 15%;background:#f3f2f2!important;padding:0!important}' + O + '.lg-card-body{padding:14px 0 0!important}' + O + '.lg-role{font-size:14px!important;font-weight:400!important;letter-spacing:0!important;text-transform:none!important;color:#555!important}' + O + '.lg-card strong,' + O + '.lg-tip strong,' + O + '.lg-show-steps strong,' + O + '.lg h3{font-size:18px!important;font-weight:600!important;color:#121212!important}' + O + '.lg-card em{font-size:16px!important;font-weight:500!important;color:#121212!important;text-decoration:underline;text-underline-offset:4px}',
      O + '.lg-table{border:0!important;border-radius:0!important;border-top:1px solid #121212!important}' + O + '.lg-table th{font-size:14px!important;font-weight:600!important;letter-spacing:0!important;text-transform:none!important;color:#555!important}' + O + '.lg-table td{font-size:17px!important;color:#121212}',
      M + O + '.lg-table{overflow:visible!important}' + O + '.lg-table table{display:block;min-width:0!important;width:100%!important}' + O + '.lg-table thead{display:none}' + O + '.lg-table tbody,' + O + '.lg-table tr,' + O + '.lg-table td{display:block;width:100%!important;border:0!important}' + O + '.lg-table tr{padding:14px 0;border-bottom:1px solid #dcdce2!important}' + O + '.lg-table td{padding:2px 0!important}' + O + '.lg-table td:last-child{color:#555}}',
      O + '.lg-tip b{color:#121212!important;font-weight:600!important}' + O + '.lg-show{background:#f3f2f2!important;border-radius:0!important}' + O + '.lg-show-list li:before{background:#121212!important}' + O + '.lg-show-btn{border-radius:4px!important;font-size:17px!important}' + O + '.lg-show-steps li{border:0!important;border-radius:0!important}',
      /* mayorista */
      O + '.lp-raiz{color:#121212}' + O + '.lp-raiz .lp-hero .lp-titulo span{color:#121212!important}' + O + '.lp-hero__sello{border-radius:0!important;background:#fff!important}' + O + '.lp-hero__sello span,' + O + '.lp-hero__sello small,' + O + '.lp-hero__datos span{font-size:14px!important;letter-spacing:0!important;text-transform:none!important;color:#555!important}' + O + '.lp-hero__datos strong{font-size:20px!important;font-weight:600!important}' + O + '.lp-hero__datos,' + O + '.lp-hero__datos>div{border-color:#dcdce2!important}',
      O + '.lp-boton{background:#121212!important;border-color:#121212!important;color:#fff!important;border-radius:4px!important;font-size:17px!important;font-weight:600!important;letter-spacing:0!important;text-transform:none!important}' + O + '.lp-enlace-whatsapp{font-size:17px!important;font-weight:500!important}',
      O + '.lp-cinta{background:#e9e9ee!important}' + O + '.lp-cinta b{font-size:15px!important;font-weight:500!important;letter-spacing:0!important;color:#121212!important;text-transform:none!important}' + O + '.lp-cinta i{display:none!important}' + D + O + '.lp-cinta__pista{animation:none!important;transform:none!important;width:100%!important;justify-content:center}' + O + '.lp-cinta__grupo~.lp-cinta__grupo{display:none!important}}' + O + '.lp-cinta b{padding-right:28px}',
      O + '.lp-seccion{padding:64px 0!important}' + O + '.lp-seccion--oscuro{background:#f3f2f2!important;color:#121212!important}' + O + '.lp-seccion--bruma{background:#fff!important}' + O + '#lupoFormulario{background:#fff!important;border-top:1px solid #dcdce2}',
      O + '.lp-categoria{border:0!important;border-radius:0!important;background:none!important;box-shadow:none!important}' + O + '.lp-categoria__foto{border-radius:0!important}' + O + '.lp-categoria__pie{padding:14px 0 0!important}' + O + '.lp-raiz h3,' + O + '.lp-seccion h3{font-size:20px!important;font-weight:600!important;color:#121212!important}',
      O + '.lp-argumentos,' + O + '.lp-argumento{border-color:#c9c9d0!important}' + O + '.lp-paso{border-color:#121212!important}' + O + '.lp-paso__num{font-size:16px!important;letter-spacing:0!important;color:#555!important}',
      O + '.lp-testimonio{border:0!important;border-radius:0!important;background:#f3f2f2!important;box-shadow:none!important}' + O + '.lp-testimonio:before,' + O + '.lp-testimonio blockquote:before{color:#121212!important}' + O + '.lp-testimonio blockquote{font-size:17px!important;line-height:1.5!important;color:#121212!important}' + O + '.lp-testimonio figcaption{border-color:#dcdce2!important}' + O + '.lp-testimonio figcaption strong{font-size:16px!important}' + O + '.lp-testimonio figcaption span{font-size:14px!important;letter-spacing:0!important;color:#555!important}',
      O + '.lp-ficha{background:#fff!important;border:1px solid #dcdce2!important;border-radius:0!important;box-shadow:none!important;color:#121212!important}' + O + '.lp-ficha__tapa{display:none!important}' + O + '.lp-campo label{font-size:15px!important;letter-spacing:0!important;text-transform:none!important;color:#121212!important}' + O + '.lp-campo input,' + O + '.lp-campo select,' + O + '.lp-campo textarea,' + O + '.contact-form-container .form-control{background:#fff!important;color:#121212!important;border:1px solid #8a8a90!important;border-radius:4px!important;font-size:16px!important;min-height:48px}' + O + '.lp-campo select option{background:#fff;color:#121212}',
      O + '.lp-error{color:#9b1c1c!important;font-size:14px!important}' + O + '.lp-form-error{color:#9b1c1c!important;border-radius:4px!important;font-size:15px!important}' + O + '.lp-legal,' + O + '.lp-listo p{color:#555!important;font-size:14px!important}' + O + '.lp-listo__icono{background:#121212!important;color:#fff!important}',
      O + '.lp-directo__item{border:1px solid #dcdce2!important;border-radius:0!important;background:#fff!important}' + O + '.lp-directo__item span{font-size:14px!important;letter-spacing:0!important;text-transform:none!important;color:#555!important}' + O + '.lp-directo__item strong{color:#121212!important;font-size:18px!important}',
      O + '.lp-preguntas,' + O + '.lp-pregunta{border-color:#dcdce2!important;border-radius:0!important}' + O + '.lp-pregunta summary{font-size:18px!important;font-weight:500!important;color:#121212!important}' + O + '.lp-pregunta summary:after,' + O + '.lp-pregunta summary:before{color:#121212!important}',
      /* preguntas frecuentes y devoluciones */
      O + '.lupo-faq__hero{background:#f3f2f2!important;color:#121212!important;padding:56px 24px!important}' + O + '.lupo-faq__hero:before,' + O + '.lupo-faq__hero:after,' + O + '.lupo-faq__hero-inner:before,' + O + '.lupo-faq__hero-inner:after{display:none!important}' + O + '.lupo-faq__search{border:1px solid #8a8a90!important;border-radius:4px!important;box-shadow:none!important}' + O + '.lupo-faq__search input{font-size:16px!important}',
      O + '.lupo-faq__categorias button{min-height:44px;padding:0 18px!important;border:1px solid #121212!important;border-radius:4px!important;background:#fff!important;color:#121212!important;font-size:16px!important;font-weight:500!important}' + O + '.lupo-faq__categorias button.activo{background:#121212!important;color:#fff!important}',
      O + '.lupo-faq__contenido{padding:48px 0 64px!important}' + O + '.lupo-faq__numero{display:none!important}' + O + '.lupo-faq__lista,' + O + '.lupo-faq__item{border-color:#dcdce2!important}' + O + '.lupo-faq__pregunta{grid-template-columns:1fr auto!important;padding:18px 0!important}' + O + '.lupo-faq__pregunta-texto{font-size:18px!important;font-weight:500!important;color:#121212!important}' + O + '.lupo-faq__icono{border:0!important;color:#121212!important;background:none!important}' + O + '.lupo-faq__respuesta>div{padding-left:0!important}',
      O + '.lupo-faq__item:not(.abierto) .lupo-faq__respuesta>div{padding-top:0!important;padding-bottom:0!important}' + O + '.lupo-faq__medios span,' + O + '.lupo-faq__envios span{border-radius:0!important;border:0!important;background:#f3f2f2!important;font-size:14px!important;color:#121212!important}' + O + '.lupo-faq__destacado{border-radius:0!important;border-color:#121212!important;background:#f3f2f2!important;color:#121212!important;font-size:16px!important}' + O + '.lupo-faq__enlace,' + O + '.lupo-faq__enlace span{font-size:16px!important;font-weight:500!important}',
      O + '.lupo-faq__ayuda{background:#f3f2f2!important;border:0!important;border-radius:0!important;box-shadow:none!important;color:#121212!important}' + O + '.lupo-faq__ayuda:before,' + O + '.lupo-faq__ayuda:after{display:none!important}' + O + '.lupo-faq__ayuda h3{font-size:24px!important;color:#121212!important}' + O + '.lupo-faq__boton,' + O + '.lupo-faq__boton span{font-size:16px!important;color:#121212!important}' + O + '.lupo-faq__boton{border:1px solid #121212!important;border-radius:4px!important;background:#fff!important}' + O + '.lupo-faq__boton--principal,' + O + '.lupo-faq__boton--principal span{color:#fff!important}' + O + '.lupo-faq__boton--principal{background:#121212!important}' + O + '.lupo-faq__horario{border-color:#dcdce2!important}' + O + '.lupo-faq__horario *{color:#121212!important;font-size:15px!important}',
      /* locales y contacto */
      O + '.lloc-map-wrap,' + O + '.lloc-panel{border-radius:0!important;border-color:#dcdce2!important}' + O + '.lloc-label{font-size:15px!important;letter-spacing:0!important;text-transform:none!important;color:#121212!important}' + O + '.lloc-select{border-radius:4px!important;border-color:#8a8a90!important;font-size:16px!important;min-height:48px}' + O + '.lloc-nombre{font-size:18px!important;color:#121212!important}' + O + '.lloc-tipo{border-radius:0!important;letter-spacing:0!important;text-transform:none!important;background:#e9e9ee!important;color:#121212!important;font-size:14px!important;font-weight:500!important}' + O + '.lloc-btn{border-radius:4px!important;font-size:16px!important;min-height:44px}',
      O + '.contact-form-container label{font-size:15px;color:#121212}' + O + '.contact-form-container .btn{border-radius:4px!important;background:#121212!important;font-size:17px!important;font-weight:600}' + O + '.contact-info-item a{color:#121212!important}',
      M + O + '.lg-title,' + O + '.lloc-title,' + O + '.page-header-title,' + O + '.lupo-faq h1,' + O + '.lp-titulo{font-size:32px!important}' + O + '.lg h2,' + O + '.lp-h2,' + O + '.lupo-faq h2{font-size:26px!important}' + O + '.lp-seccion{padding:44px 0!important}' + O + '.lp-categorias{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:20px 10px!important}' + O + '.lp-categoria p{font-size:15px!important}' + O + '.lg{padding-top:36px!important}' + O + '.lp-argumento{border-right:0!important}}',
      /* tarjetas de producto */
      P.trim() + '{border:0!important;border-radius:0!important;box-shadow:none!important;background:none!important;padding:0!important}',
      P + '.product-item-image-container{background:#f3f2f2!important;border-radius:0!important;margin:0!important;padding:0!important}' + P + '.product-item-image{mix-blend-mode:multiply;border-radius:0!important}',
      // Productos similares y listas del inicio: tarjeta vertical y foto entera, como en Lupo Brasil
      R + '.product-item-image-container{height:auto!important;max-height:none!important;aspect-ratio:3/4!important}' + R + '.product-item-image-container>[style*="padding-bottom"]{padding-bottom:133.33%!important}' + R + '.js-product-item-image-link-private{position:absolute!important;inset:0;height:100%!important}' + R + '.product-item-image{transition:none!important;animation:none!important;inset:0!important;translate:none!important;transform:none!important;margin:0!important;width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;object-fit:contain!important}',
      // En el inicio la foto llena la tarjeta, como en las categorías (los packs anchos se ven enteros: photos())
      T + '.section-featured-home .js-item-product:not(.js-quickshop-container) .product-item-image-container .product-item-image{object-fit:cover!important}',
      P + '.product-item-slider-wrapper{width:100%!important}' + P + '.product-item-slider-slide{background:#f3f2f2;width:100%!important;flex:none!important;margin:0!important}' + P + '.product-item-information{padding:12px 0 0!important}' + P + '.product-item-colors-container{height:22px!important;min-height:0!important;margin:0 0 8px!important}' + P + '.product-item-colors-bullet{width:20px!important;height:20px!important;border-radius:0!important;border:1px solid #a5a5ab!important}',
      P + '.product-item-name{font-size:17px!important;line-height:1.3!important;font-weight:500!important;color:#121212!important;height:auto!important;min-height:2.6em!important;max-height:2.6em!important;margin:0 0 4px!important}',
      P + '.tw-rv-card{font-size:14px;color:#555;margin:0}' + P + '.tw-rv-card .tw-stars span:not(:first-child){display:none}' + P + '.tw-rv-card .tw-stars span{color:#121212!important}',
      P + '.product-item-price-container{padding-top:8px!important;margin-top:0!important;flex-wrap:nowrap!important;white-space:nowrap}' + P + '.product-item-price-container .js-price-display{font-size:21px!important;letter-spacing:0!important;color:#121212!important}' + P + '.product-item-price-compare{position:absolute!important;top:6px!important;line-height:1.2;font-size:15px!important;color:#5c5c5c!important}' + P + '.product-item-discount{font-size:15px!important;color:#121212!important}',
      P + '.product-item-installments,' + P + '.product-item-installments *{font-size:15px!important;color:#555!important;line-height:1.35!important}' + P + '.product-item-installments{margin:0!important;min-height:0!important;height:20px;line-height:20px!important;overflow:hidden;white-space:nowrap}',
      P + '.product-item-payment-discount{border:0!important;background:none!important;padding:0!important;margin:0!important;display:block!important;line-height:1.35!important}' + P + '.product-item-payment-discount[style*="none"]{display:none!important}',
      P + '.product-item-payment-discount span{font-size:15px!important;color:#121212!important}' + P + '.product-item-payment-discount .payment-discount-price-product{font-size:15px!important;color:#121212!important}' + P + '.product-item-payment-discount .js-payment-discount-name-product{font-size:0!important}' + P + '.js-payment-discount-name-product:after{content:"transferencia";font-size:15px}',
      P + '.product-item-stock-notice{font-size:14px!important;color:#9b1c1c!important}' + P + '.nb-sizes{font-size:14px;color:#555;margin-top:4px}',
      P + '.product-item-quick-shop-container{margin-top:14px!important}' + P + '.js-item-submit-container .btn{min-height:46px;display:flex!important;align-items:center;justify-content:center;background:#fff!important;color:#121212!important;border:1px solid #121212!important;border-radius:4px!important;font-size:16px!important;font-weight:600!important;text-transform:none!important}' + P + '.js-item-submit-container .btn:hover{background:#121212!important;color:#fff!important}' + P + '.js-item-submit-container .btn *{color:inherit!important;font-size:inherit!important}',
      P + '.tw-flb{border-radius:4px;background:#121212!important;font:600 14px Barlow,Arial,sans-serif;padding:6px 9px}' + P + '.product-labels .label{border-radius:4px!important;background:#fff;color:#121212}',
      M + P + '.product-item-payment-discount{min-height:42px}' + P + '.product-item-name{font-size:15px!important;min-height:3.9em!important;max-height:3.9em!important;-webkit-line-clamp:3!important}' + P + '.product-item-price-container .js-price-display{font-size:19px!important}' + P + ':is(.product-item-installments,.product-item-payment-discount) span,' + P + '.js-payment-discount-name-product:after{font-size:14px!important}' + P + '.product-item-payment-discount .js-payment-discount-name-product{font-size:0!important}}',
      T + '.product-item-colors-bullet[style*="#F8F7ED"]{background:#e6cdb8!important}' + /* todo alineado: si a una tarjeta le falta una línea que otras tienen (colores, cuotas, precio anterior), se deja el lugar */
      L + ':has(.product-item-colors-container) ' + J + ':not(:has(.product-item-colors-container)) .product-item-link{padding-top:30px}' + L + ':has(.product-item-installments) ' + J + ':not(:has(.product-item-installments)) .product-item-payment-discount{margin-top:20px!important}',
      L + ':has(.product-item-price-compare:not([style*="none"])) .product-item-price-container{padding-top:26px!important}' + P + '.tw-flc{height:20px;line-height:20px;margin:0!important;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:12px}' + L + ':has(.tw-flc) ' + J + ':not(:has(.tw-flc)) .product-item-price-container{margin-bottom:20px!important}' + P + '.nb-sizes{order:1}' + P + '.product-item-stock-notice{order:2}' + T + '.swiper-wrapper:has(>.js-item-product){align-items:stretch}' + T + '.swiper-wrapper>.js-item-product.swiper-slide{height:auto!important}',
      /* inicio */
      H + '.tw-hc,' + H + '.nb-gone{display:none!important}',
      H + 'main h2{letter-spacing:0!important}',
      H + '.nb-hero .section-full-width{padding:0!important;position:relative}' + H + '.nb-hero .media-grid,' + H + '.nb-hero .media-visual,' + H + '.nb-hero .image-block,' + H + '.nb-hero picture{display:block!important;width:100%!important;max-width:none!important;padding:0!important;margin:0!important}',
      H + '.nb-hero .heading-block{font-weight:600!important;color:#121212!important;margin:0!important;text-wrap:balance}' + H + '.nb-hero .group-content{gap:0!important}' + H + '.nb-hero .btn{background:#121212!important;color:#fff!important;border:0!important;border-radius:999px!important;font-size:17px!important;font-weight:600!important;text-transform:none!important;height:auto!important}',
      H + '.nb-ben{background:#e9e9ee;color:#121212;display:flex;flex-wrap:wrap;justify-content:space-between;gap:6px 32px;padding:14px 40px;font-size:16px;line-height:1.35}' + H + '.nb-ben button{border:0;background:none;padding:0;font:inherit;font-weight:700;color:inherit;cursor:pointer;text-decoration:underline;text-underline-offset:3px;position:relative}' + H + '.nb-ben button:after{content:"";position:absolute;inset:-12px -6px}' + H + '.nb-ben .nb-more{display:inline-flex;align-items:center;gap:7px;margin-left:14px;padding:5px 14px;background:#121212;color:#fff;border-radius:999px;font-size:15px;text-decoration:none;white-space:nowrap}' + H + '.nb-ben .nb-more svg{width:16px;height:16px;flex:none}' + H + '.nb-ben{align-items:center}',
      H + '.nb-tiles{padding:56px 0 0}' + H + '.nb-tiles h2,' + H + '.nb-h{margin:0 0 24px!important;font-size:32px!important;font-weight:500!important;line-height:1.2!important;color:#121212!important}' + H + '.nb-tiles h2{padding:0 40px}',
      H + '.nb-tiles .g{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}' + H + '.nb-tiles a{position:relative;display:block;overflow:hidden;color:#fff;text-decoration:none}' + H + '.nb-tiles img{display:block;width:100%;height:100%;object-fit:cover}',
      H + '.nb-tiles.fav a{aspect-ratio:.85}' + H + '.nb-tiles.fav .bts{position:absolute;left:0;right:0;bottom:28px;display:flex;justify-content:center;gap:10px;pointer-events:none}' + H + '.nb-tiles.fav .bts a{pointer-events:auto;aspect-ratio:auto;overflow:visible;white-space:nowrap;background:#121212;font-size:16px;font-weight:600;padding:14px 28px;border-radius:4px}' + H + '.nb-tiles.fav .bts a:hover{background:#333}' + H + '.nb-tiles.fav span{position:absolute;left:50%;bottom:28px;transform:translateX(-50%);white-space:nowrap;background:#121212;color:#fff;font-size:16px;font-weight:600;padding:14px 32px;border-radius:4px}' + H + '.nb-tiles.fav a:hover span{background:#333}',
      H + '.nb-tiles.cat a{aspect-ratio:1.5}' + H + '.nb-tiles.cat span{position:absolute;left:0;right:0;bottom:0;padding:72px 24px 20px;background:linear-gradient(to top,rgba(0,0,0,.72),rgba(0,0,0,0));font-size:24px;font-weight:500;text-align:center}',
      H + '.section-product-list>.section-featured-home{padding:72px 0 0!important}' + H + '.section-product-list .container{max-width:none!important;width:auto!important;padding:0 40px!important;margin:0!important}' + H + '.section-product-list .container>.d-flex{gap:0!important}',
      H + '.swiper-button-outside.swiper-button-prev{left:-38px!important}' + H + '.swiper-button-outside.swiper-button-next{right:-38px!important}' + H + '.nb-hrow{display:flex;justify-content:space-between;align-items:baseline;gap:16px;width:100%;margin-bottom:24px}' + H + '.nb-hrow .nb-h{margin:0!important}' + H + '.nb-hrow a{flex:none;font-size:16px;font-weight:500;color:#121212;text-decoration:underline;text-underline-offset:4px;padding:10px 0}',
      H + '.tw-reels{max-width:none;margin:0;padding:80px 40px 0}' + H + '.tw-reels .tw-reel-vid{border-radius:6px}' + H + '.tw-reel-prod img{display:none}' + H + '.tw-reel-name{font-size:16px;font-weight:500;line-height:1.3;min-height:2.6em}' + H + '.tw-reel-price{font-size:17px!important;margin:4px 0 2px!important}' + H + '.tw-reel-inst,' + H + '.tw-reel-tr{font-size:15px!important;line-height:1.35!important;color:#555!important;margin:0!important}' + H + '.tw-reel-buy{background:#fff!important;color:#121212!important;border:1px solid #121212;border-radius:4px!important;padding:12px!important;font-weight:600!important;font-size:16px!important}',
      H + '.tw-reels .nb-p{margin:-18px 0 24px;font-size:17px;color:#555}' + H + '.tw-reel-meta{padding-top:12px}',
      T + '.tw-fl{background:#e9e9ee!important;color:#121212!important;padding:48px 0 52px;margin:80px 0 0;--fl-a:#121212!important}' + T + '.tw-fl *{' + ff + '}' + T + '.tw-fl-in{max-width:none;padding:0 40px}' + T + '.tw-fl-h{padding:0 0 24px}' + T + '.tw-fl-t{font-size:32px;font-weight:500}' + T + '.tw-fl-t svg,' + T + '.tw-fl-go,' + T + '.tw-fl-s{display:none}',
      T + '.tw-fl-timer{font-size:17px;font-weight:400;gap:4px}' + T + '.tw-fl-timer b{background:none;padding:0;min-width:1.25em;font-size:17px;font-weight:700}' + T + '.tw-fl-row{padding:0;gap:24px;grid-auto-columns:minmax(200px,1fr)}' + T + '.tw-fl-c{border-radius:0;color:#121212}' + T + '.tw-fl-c img{aspect-ratio:3/4;background:#f3f2f2}' + T + '.tw-fl-p{top:12px;left:12px;border-radius:4px;font-size:15px;font-weight:600;padding:4px 10px}',
      T + '.tw-fl-b{padding:14px 16px 20px;gap:4px;display:grid;grid-template-columns:auto 1fr;align-items:baseline;column-gap:8px}' + T + '.tw-fl-n{grid-column:1/-1;font-size:16px;font-weight:500;line-height:1.3;min-height:2.6em}' + T + '.tw-fl-new{order:1;font-size:20px;font-weight:700;color:#121212}' + T + '.tw-fl-old{order:2;font-size:15px;color:#5c5c5c}' + T + '.tw-fl-low{order:3;grid-column:1/-1;font-size:14px;color:#9b1c1c}',
      'html.nb-cat .tw-fl{margin:32px 0 0;padding:32px 0}',
      D + H + '.js-header{position:relative;z-index:1000}' + 'html.nb-home.nb-over .sticky-header-wrapper:not(.is-fixed){position:absolute!important;left:0;right:0;top:0}html.nb-home.nb-over .sticky-header-wrapper:not(.is-fixed) .js-head-main:not(.nb-q-on){background:transparent!important;border-color:transparent}html.nb-home.nb-over .sticky-header-placeholder{height:0!important;display:none!important}',
      H + '.nb-hero .section-full-width{background:#c6b8af!important}' + H + '.nb-hero img{display:block;width:78%!important;margin-left:auto!important;height:600px!important;aspect-ratio:auto!important;object-fit:cover;object-position:50% 14%;-webkit-mask-image:linear-gradient(to right,transparent,#000 24%);mask-image:linear-gradient(to right,transparent,#000 24%)}' + H + '.nb-hero .media-content-group{position:absolute!important;left:40px;top:180px;width:470px!important;max-width:38%!important;height:auto!important;padding:0!important;background:none!important}' + H + '.nb-hero .group-block{padding:0!important;height:auto!important}',
      H + '.nb-hero .heading-block{font-size:52px!important;line-height:1.06!important;letter-spacing:-.5px}' + H + '.nb-hero .text-block{font-size:19px!important;line-height:1.4!important;color:#121212!important;max-width:400px;margin:16px 0 28px!important;text-wrap:balance}' + H + '.nb-hero .text-block *{font-size:inherit!important;color:inherit!important;margin:0!important}' + H + '.nb-hero .btn{padding:15px 36px!important}}',
      '@media (min-width:768px) and (max-width:1199px){' + H + '.nb-hero .heading-block{font-size:38px!important}' + H + '.nb-hero .media-content-group{top:130px;max-width:36%!important}' + H + '.nb-hero img{height:480px!important}}',
      M + H + '.nb-hero img{display:block;width:100%!important;height:auto!important;aspect-ratio:.9!important;object-fit:cover;object-position:52% 0}' + H + '.nb-hero .media-content-group{background:#e6dcd5!important;padding:0!important}' + H + '.nb-hero .group-block{padding:24px 20px 28px!important;height:auto!important}' + H + '.nb-hero .group-content{width:100%}' + H + '.nb-hero .heading-block{font-size:32px!important;line-height:1.1!important;margin:0 0 18px!important}' + H + '.nb-hero .text-block{display:none}' + H + '.nb-hero .btn{display:block!important;width:100%!important;text-align:center;padding:14px!important}',
      H + '.nb-ben{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px 16px;padding:18px 20px;font-size:15px;line-height:1.3}' + H + '.nb-ben b,' + H + '.nb-ben button{display:block}' + H + '.nb-ben{align-items:start}' + H + '.nb-ben .nb-more{display:inline-flex;margin:10px 0 0}' + H + '.nb-ben button:after{inset:-5px -6px}',
      H + '.nb-tiles{padding:40px 0 0}' + H + '.nb-tiles h2,' + H + '.nb-h{font-size:26px!important;margin:0 0 16px!important}' + H + '.nb-tiles h2{padding:0 20px}' + H + '.nb-tiles.fav .g{grid-template-columns:repeat(2,minmax(0,1fr))}' + H + '.nb-tiles.fav a{aspect-ratio:.75}' + H + '.nb-tiles.fav .g>a:first-child{grid-column:1/-1;aspect-ratio:1}' + H + '.nb-tiles.fav span{left:12px;bottom:12px;transform:none;padding:11px 16px;max-width:calc(100% - 24px);box-sizing:border-box;white-space:normal;line-height:1.25}' + H + '.nb-tiles.fav .g>a:first-child span{left:20px;bottom:20px;padding:12px 22px}' + H + '.nb-tiles.fav .bts{left:12px;right:12px;bottom:12px;flex-direction:column;align-items:flex-start;gap:6px}' + H + '.nb-tiles.fav .bts a{padding:11px 16px;min-width:112px;text-align:center}',
      H + '.nb-tiles.cat .g{grid-template-columns:1fr}' + H + '.nb-tiles.cat a{aspect-ratio:1.6}' + H + '.nb-tiles.cat span{padding:56px 20px 14px;font-size:22px;text-align:left}',
      H + '.section-product-list>.section-featured-home{padding:48px 0 0!important}' + H + '.section-product-list .container{padding:0 20px!important}' + H + '.nb-hrow{margin-bottom:16px}',
      H + '.tw-reels{padding:52px 20px 0}' + H + '.tw-reels .nb-p{margin:-10px 0 16px;font-size:16px}' + T + '.tw-fl{padding:32px 0 36px;margin:48px 0 0}' + T + '.tw-fl-in{padding:0 20px}' + T + '.tw-fl-h{padding:0 0 16px}' + T + '.tw-fl-t{font-size:26px}' + T + '.tw-fl-row{gap:14px;grid-auto-columns:47%}' + T + '.tw-fl-b{padding:10px 12px 14px;grid-template-columns:1fr;gap:2px}' + T + '.tw-fl-n{font-size:15px}' + T + '.tw-fl-new{font-size:18px}}',
      /* categoría */
      K + '.page-header{padding:0!important;margin:0!important}' + K + '.section-page-header{padding:0!important;margin:0!important}' + K + '.section-page-header+.ns-section{margin-top:0!important;padding-top:0!important}' + K + '.section-page-header .container,' + K + '.section-main-products-grid .container{max-width:none!important;width:auto!important;margin:0!important;padding:0 40px!important}' + K + '.section-page-header .container{padding-top:28px!important}',
      K + '.breadcrumbs{font-size:15px;color:#555}' + K + '.breadcrumbs *{color:#555!important}' + K + '.page-header-title-row{display:block!important}' + K + '.page-header-title-inner{display:block!important;text-align:center}' + K + '.page-header-title{margin:20px 0 6px!important;font-size:38px!important;line-height:1.15!important;font-weight:600!important;letter-spacing:0!important;color:#121212!important;text-align:center}' + K + '.page-header-count{display:none!important}' + K + '.page-header-description{margin:0 auto!important;max-width:680px;text-align:center;font-size:17px!important;line-height:1.4!important;color:#555!important;text-wrap:balance}',
      K + '.nb-chips{display:flex;flex-wrap:wrap;justify-content:center;gap:12px;padding:24px 40px 0}' + K + '.nb-chips a{flex:none;border:1px solid #121212;border-radius:6px;padding:11px 24px;font-size:16px;font-weight:500;line-height:1.4;background:#fff;color:#121212;text-decoration:none}' + K + '.nb-chips a:hover{background:#f3f2f2}' + K + '.nb-chips a[aria-current]{background:#121212;color:#fff}',
      K + '.products-grid{padding:44px 0 56px!important}' + K + '.filters-controls-content,' + K + '.product-list-sort-by,' + K + '.js-category-controls{display:none!important}' + K + '.section-main-products-grid .grid-md-auto-4{display:block!important}',
      K + '.nb-bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:0 0 24px;font-size:16px;color:#121212}' + K + '.nb-bar button,' + K + '.nb-bar select{height:44px!important;font-size:16px!important;font-weight:500;border:1px solid #8a8a90!important;border-radius:6px!important;background-color:#fff;color:#121212;cursor:pointer;margin:0!important}' + K + '.nb-bar .f{padding:0 18px}' + K + '.nb-bar select{width:auto;max-width:100%;padding:0 36px 0 12px!important;margin-left:auto!important;-webkit-appearance:none;appearance:none;background:#fff url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 12 12%27 fill=%27none%27 stroke=%27%23121212%27 stroke-width=%271.6%27%3E%3Cpath d=%27m2 4 4 4 4-4%27/%3E%3C/svg%3E") no-repeat right 12px center/12px!important}',
      K + '.nb-bar b{font-weight:600;margin:0 4px 0 20px}' + K + '.nb-bar .z{display:contents}' + K + '.nb-bar .z button{min-width:48px;padding:0 12px;border-color:#121212!important;font-weight:600}' + K + '.nb-bar .z button[aria-pressed=true]{background:#121212;color:#fff}' + K + '.nb-bar .n{margin-left:12px;color:#555}',
      '@media (min-width:768px){' + K + '#modal-filters{left:0!important;right:auto!important;top:0!important;bottom:0!important;width:400px!important;height:100%!important;max-height:none!important;margin:0!important;transform:none!important;border-radius:0!important;overflow:auto;background:#fff;z-index:20001!important;padding:8px 12px 24px}}',
      K + '.js-product-table{display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr))!important;gap:44px 20px!important}' + K + '.js-item-product.nb-no{display:none!important}' + K + '.js-item-product .product-item-image-container{height:auto!important;max-height:none!important;aspect-ratio:3/4!important}' + K + '.js-item-product .product-item-image-container>[style*="padding-bottom"]{padding-bottom:133.33%!important}' + K + '.js-item-product .js-product-item-image-link-private{position:absolute!important;inset:0;height:100%!important}' + K + '.js-item-product .product-item-slider-slide img{transition:none!important;animation:none!important;inset:0!important;translate:none!important;left:0!important;top:0!important;right:auto!important;bottom:auto!important;transform:none!important;margin:0!important;width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;object-fit:cover!important}',
      K + '.products-grid-search-heading{font-size:17px!important;font-weight:400!important;margin:0 0 20px!important;color:#555!important}',
      K + '.nb-empty{padding:24px 0;font-size:17px;text-align:center}' + K + '.nb-empty button{border:0;background:none;color:inherit;font:inherit;font-weight:600;text-decoration:underline;padding:12px 4px;cursor:pointer}',
      '@media (min-width:768px) and (max-width:1023px){' + K + '.js-product-table{grid-template-columns:repeat(3,minmax(0,1fr))!important}}',
      M + K + '.section-page-header .container,' + K + '.section-main-products-grid .container{padding:0 20px!important}' + K + '.section-page-header .container{padding-top:16px!important}' + K + '.page-header-title-inner,' + K + '.page-header-title,' + K + '.page-header-description{text-align:left}' + K + '.page-header-title{font-size:28px!important;margin:10px 0 4px!important}' + K + '.page-header-description{font-size:16px!important;margin:0!important}',
      K + '.nb-chips{flex-wrap:nowrap;justify-content:flex-start;gap:8px;overflow-x:auto;scrollbar-width:none;padding:16px 20px 0}' + K + '.nb-chips a{padding:10px 16px}' + K + '.products-grid{padding:20px 0 48px!important}',
      K + '.nb-bar{margin-bottom:14px}' + K + '.nb-bar b{margin:0 auto 0 0}' + K + '.nb-bar .z{display:flex;flex-wrap:wrap;gap:8px;order:-1;width:100%;align-items:center}' + K + '.nb-bar .z button{min-width:46px;padding:0 8px}' + K + '.nb-bar .n{order:9;width:100%;margin:0;font-size:15px}' + K + '.js-product-table{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:32px 14px!important}}',
      /* carrito: panel blanco suelto, como el de Lupo Brasil */
      Q + '{background:#fff!important;color:#121212;font-size:15px}' + Q + ',' + Q + ' *{' + ff + '}' + Q + '.modal-visible{z-index:20002!important}' + Q + '.modal-visible+.modal-overlay{z-index:20001!important}',
      D + Q + '{top:16px!important;bottom:16px!important;height:auto!important;max-height:none!important;width:458px!important}' + Q + '.modal-visible{right:16px!important}}',
      M + Q + '{top:8px!important;bottom:8px!important;height:auto!important;max-height:none!important;width:calc(100% - 16px)!important}' + Q + '.modal-visible{right:8px!important}}',
      Q + ' .modal-form{display:flex!important;flex-direction:column;height:100%}' + Q + ' .modal-header{flex:none;position:relative;display:flex;justify-content:center;align-items:center;background:none!important;border:0!important;padding:16px 20px 10px!important}' + Q + ' .modal-title{flex:1;margin:0 32px!important;text-align:center;font-size:22px!important;font-weight:500;line-height:1.3}' + Q + ' .modal-header .modal-close{position:absolute;right:8px;top:8px;width:44px;height:44px;margin:0;padding:12px;display:flex;align-items:center;justify-content:center}',
      Q + ' .modal-body{flex:1 1 auto;height:auto!important;min-height:0;padding:10px 20px 14px!important}',
      Q + ' .cart-item{column-gap:12px;margin:0 0 12px!important;padding:0 0 12px;border-bottom:1px solid #dcdce2;font-size:14px}' + Q + ' .cart-item-image-container{width:80px;height:107px;border:0!important;background:#f3f2f2}' + Q + ' .cart-item-image{object-fit:contain;mix-blend-mode:multiply}' + Q + ' .form-quantity{border-radius:0!important}' + Q + ' .cart-item-info-container{align-items:stretch}' + Q + ' .cart-item-product-info{align-items:start}',
      Q + ' .cart-item-name,' + Q + ' .cart-item-name a{font-size:15px!important;font-weight:600;line-height:1.3;color:#121212}' + Q + ' .cart-item-variant,' + Q + ' .cart-item-name small{display:block;font-size:14px!important;font-weight:400;color:#555;margin-top:2px}' + Q + ' .cart-item-totals-container{align-self:end;align-items:end}' + Q + ' .cart-item-subtotal{font-size:16px!important;font-weight:700}',
      Q + ' .cart-item-delete{margin:-10px -10px 0 0}' + Q + ' .cart-item-delete .btn,' + Q + ' .cart-item-delete-button{width:44px;height:44px;padding:0!important;border:0;font-size:0!important;text-decoration:none!important;background:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%23121212%27 stroke-width=%271.4%27%3E%3Cpath d=%27M4 6.5h16M9 6.5V4h6v2.5M6 6.5V21h12V6.5%27/%3E%3C/svg%3E") no-repeat center/22px!important}',
      Q + ' .tw-up{margin:18px 0;padding:0;border:0;border-radius:0;background:none}' + Q + ' .tw-up-t{font-size:16px;font-weight:600;color:#121212}' + Q + ' .tw-up-row{gap:10px}' + Q + ' .tw-up-c{border:0;border-radius:0;padding:0;color:#121212;font-size:14px;background:none}' + Q + ' .tw-up-c img{border-radius:0;background:#f3f2f2;mix-blend-mode:multiply}' + Q + ' .tw-up-n{min-height:35px}' + Q + ' .tw-up-c b{font-size:15px}' + Q + ' .tw-up-c small{font-size:12px;color:#1b6b3a}',
      Q + ' .input-append{display:flex;gap:0;margin:0}' + Q + ' .input-append .form-control{flex:1;height:44px;border:1px solid #a5a5ab!important;border-right:0!important;border-radius:0!important;background:#fff;color:#121212;font-size:16px;padding:0 14px}' + Q + ' .input-append .btn{position:static;flex:none;min-width:110px;height:44px;margin:0;padding:0 14px;border:0!important;border-radius:0!important;background:#121212!important;color:#fff!important;font-size:14px!important;font-weight:700;letter-spacing:.04em;text-transform:uppercase}' + Q + ' .input-append .btn *{color:#fff!important}',
      Q + ' .shipping-calculator .form-label,' + Q + ' .coupon-input .accordion-item-header{display:none!important}' + Q + ' .js-coupon-body{display:block!important;padding:0!important}' + Q + ' .coupon-input{border:0!important;margin:6px 0 14px!important;padding:0!important}' + Q + ' .cart-fulfillment-info{margin:0!important;padding-top:20px}' + Q + ' .js-shipping-calculator-head.with-form{height:72px!important;min-height:0!important}' + Q + ' .shipping-calculator{margin:0;padding:0}' + Q + ' .btn-link{color:#121212;font-size:14px}',
      Q + ' .cart-subtotals-container{padding:0!important}' + Q + ' .cart-totals-row{margin:0 0 5px!important;font-size:15px!important}' + Q + ' .cart-totals-secondary{font-size:14px!important;opacity:1;color:#555}' + Q + ' .cart-totals-promotions{color:#1b6b3a!important;padding:0}' + Q + ' .cart-totals-hint{opacity:1;color:#555}',
      Q + ' .nb-cfoot{flex:none;border-top:1px solid #e9e9ee;padding:12px 20px 18px;background:#fff}' + Q + ' .nb-cfoot .cart-totals-total{font-size:18px!important;font-weight:700;margin:0 0 2px!important}' + Q + ' .cart-totals-payment-info{margin:0;font-size:15px;color:#121212!important}' + Q + ' .cart-totals-payment-info *{color:#121212!important}' + Q + ' .payment-discount-price-cart{font-weight:700}',
      Q + ' .cart-summary-free-shipping-bar{margin:10px 0 12px!important;padding:0!important;border:0!important;background:none!important;gap:8px}' + Q + ' .progress-bar-header{order:2;justify-content:center}' + Q + ' .progress-bar-icon,' + Q + ' .bar-progress-active:after{display:none!important}' + Q + ' .progress-bar-title{color:#121212!important;font-size:13px!important;letter-spacing:.03em;text-transform:uppercase;text-align:center}' + Q + ' .js-ship-free-dif,' + Q + ' .bar-progress-success{font-weight:700}' + Q + ' .bar-progress{height:8px;border-radius:4px;background:#b9b9be}' + Q + ' .bar-progress-active{height:8px;border-radius:4px;background:#121212}',
      Q + ' .js-ajax-cart-submit .btn{min-height:54px;height:auto;margin:0;border:0!important;border-radius:0!important;background:#121212!important;color:#fff!important;font-size:16px!important;font-weight:700!important;text-transform:uppercase}' + Q + ' .cart-continue-shopping{margin:6px 0 0}' + Q + ' .cart-continue-shopping .btn{display:flex!important;align-items:center;justify-content:center;width:100%;min-height:50px;border:1px solid #121212!important;border-radius:0!important;background:#fff!important;color:#121212!important;font-size:16px!important;font-weight:600;text-decoration:none!important}',
      '@media (max-height:760px){' + Q + ' .cart-continue-shopping .btn{min-height:44px}' + Q + ' .js-ajax-cart-submit .btn{min-height:48px}' + Q + ' .nb-cfoot{padding:8px 20px 12px}}',
      P + '.product-item-colors-bullet-text{width:auto!important;border:0!important;padding:0!important;font-size:13px!important;line-height:20px!important;white-space:nowrap;color:#555!important}',
      T + '.notification-cart-container,' + T + '.notification-cart-container *{' + ff + '}' + T + '.notification-cart-container .notification{background:#fff!important;color:#121212!important}',
      /* compra rápida: mismas líneas rectas que la ficha */
      Z + ',' + Z + ' *{' + ff + '}' + Z + '.modal{border-radius:0!important;--qs-accent:#121212;--qs-soft:#fff;--qs-line:#e9e9ee;--qs-pill:transparent;--qs-pill-t:#121212}' + Z + ' .js-quickshop-image-padding{border-radius:0!important;background:#f3f2f2!important}' + Z + ' .quickshop-name{font-weight:500!important;font-size:24px!important;letter-spacing:0!important}' + Z + ' .quickshop-discount-container{padding:0!important;font-size:15px!important}',
      Z + ' .js-variant-button.btn-variant{border-radius:4px!important;border-color:#a5a5ab!important;height:44px!important;min-width:48px!important;font-size:15px!important}' + Z + ' .js-variant-button.btn-variant.selected{border-color:#121212!important}' + Z + ' .js-variant-button.btn-variant-color{width:44px!important;min-width:44px!important;border-radius:0!important}' + Z + ' .btn-variant-color .btn-variant-content{border-radius:0!important}' + Z + ' .product-detail-variants-group .form-label{color:#555!important;font-size:14px!important;text-transform:none!important;letter-spacing:0!important}' + Z + ' .product-detail-variants-group .form-label strong{font-size:14px!important}',
      Z + ' .quickshop-actions .js-addtocart,' + Z + ' .quickshop-actions .js-addtocart-placeholder{border-radius:0!important;background:#121212!important;border-color:#121212!important;color:#fff!important}' + Z + ' .form-quantity{border-radius:0!important}' + Z + ' .modal-close{background:#fff!important}',
      /* compra rápida en computadora: la foto llena todo el lado izquierdo */
      D + Z + ' .quickshop-image-container{position:relative;padding:0!important;border-right:0!important;min-height:560px;background:#f3f2f2!important}' + Z + ' .js-quickshop-image-padding{position:absolute!important;inset:0;width:100%!important;height:100%!important;max-width:none!important;padding:0!important}' + Z + ' .quickshop-image{position:absolute!important;inset:0;width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;aspect-ratio:auto!important;object-fit:cover!important;object-position:center top;mix-blend-mode:multiply}}',
      /* compra rápida en celular: foto de lado a lado, con el cierre encima */
      M + Z + ' .modal-header-close-only{position:absolute!important;top:0;right:0;left:auto;width:auto!important;z-index:5;padding:8px!important;margin:0!important;background:none!important;border:0!important}' + Z + ' .modal-close{position:static!important;width:44px;height:44px;display:flex!important;align-items:center;justify-content:center;border-radius:50%;margin:0!important;padding:0!important}' + Z + ' .modal-body{padding:0!important}' + Z + ' .quickshop-image-container{display:block!important;padding:0!important;border:0!important;background:#f3f2f2!important}' + Z + ' .js-quickshop-image-padding{position:relative!important;width:100%!important;max-width:none!important;height:auto!important;aspect-ratio:4/5;padding:0!important}' + Z + ' .quickshop-image{position:absolute!important;inset:0;width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;aspect-ratio:auto!important;object-fit:cover!important;object-position:center top;mix-blend-mode:multiply}' + Z + ' .quickshop-details{padding:16px 20px 20px!important}' + Z + ' .quickshop-name{font-size:20px!important;margin-right:40px!important}}',
      /* pie */
      T + '.lupo-footer{display:none!important}' + T + '.nb-foot{border-top:4px solid #121212;background:#fff;color:#121212;padding:48px 40px 32px;margin-top:80px;font-size:16px;line-height:1.4}html.nb-cat .nb-foot,html.nb-otra .nb-foot{margin-top:0}',
      T + '.nb-foot .g{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:32px}' + T + '.nb-foot h3{font-size:16px!important;font-weight:700!important;margin:0 0 8px!important;color:#121212!important}' + T + '.nb-foot .g a{display:block;padding:7px 0}' + T + '.nb-foot a{color:#121212;text-decoration:none}' + T + '.nb-foot a:hover{text-decoration:underline;text-underline-offset:3px}' + T + '.nb-foot p{margin:6px 0 0;font-size:16px}',
      T + '.nb-foot .pay{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:36px}' + T + '.nb-foot .pay img{height:25px;width:auto}' + T + '.nb-foot .l{display:flex;flex-wrap:wrap;gap:4px 20px;margin-top:24px;font-size:14px;color:#555}' + T + '.nb-foot .l a{color:#555;text-decoration:underline;text-underline-offset:3px;padding:6px 0}' + T + '.nb-foot .l span{padding:6px 0}',
      T + '.nb-foot .g a.tu{font-weight:600;text-decoration:underline;text-underline-offset:3px}.lg-show-btn.nb-turno{margin:0 12px 10px 0}.lg-show-btn.nb-turno2{background:#fff!important;color:#121212!important;border:1px solid #121212!important}.nb-foot .g .soc{display:flex;gap:4px;margin:8px 0 0 -10px}' + T + '.nb-foot .g .soc a{display:flex;align-items:center;justify-content:center;width:44px;height:44px;padding:0}' + T + '.nb-foot .soc svg{display:block;width:24px;height:24px}' + T + '.nb-foot .soc a:hover{opacity:.6}',
      M + T + '.nb-foot{padding:36px 20px 28px;margin-top:52px}' + T + '.nb-foot .g{grid-template-columns:repeat(2,minmax(0,1fr));gap:28px 20px}' + T + '.nb-foot .g>:last-child{grid-column:1/-1}}',
      '@media (prefers-reduced-motion:reduce){' + T + '.nb-sub{transition:none}}'
    ].join('\n');
  };
  NB.stylesTienda = function (doc) {
    NB.styles(doc);
    if (doc.getElementById('nb-tienda-css')) return;
    var s = doc.createElement('style'); s.id = 'nb-tienda-css'; s.textContent = NB.cssTienda(); doc.head.appendChild(s);
  };

  /* ---------- ayudas ---------- */
  function add(node, place, undo) { place(node); undo.push(function () { node.remove(); }); return node; }
  function mark(node, cls, undo) { if (!node) return; node.classList.add(cls); undo.push(function () { node.classList.remove(cls); }); }
  function a(t, url, attrs) { var o = { href: url, text: t }; Object.keys(attrs || {}).forEach(function (k) { o[k] = attrs[k]; }); return X.el('a', o); }
  // Fotos propias (/static/home/nombre-1600.webp): vienen en dos tamaños y el navegador elige según la pantalla
  NB.photo = function (src, api) {
    var own = /^(\/static\/home\/.+)-(\d+)\.webp$/.exec(src), th = /^(https:\/\/acdn[^ ]+\/media\/[^/]+)\/source\.\w+$/.exec(src);
    if (own) return { src: api + src, srcset: api + own[1] + '-800.webp 800w, ' + api + src + ' ' + own[2] + 'w' };
    if (th) return { src: th[1] + '/webp/1024.webp', srcset: th[1] + '/webp/640.webp 640w, ' + th[1] + '/webp/1024.webp 1024w' };
    return { src: src };
  };
  function img(src, sizes) {
    var o = NB.photo(src, X.api || ''); o.alt = ''; o.loading = 'lazy';
    if (o.srcset) o.sizes = sizes;
    return X.el('img', o);
  }
  var LUPA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M16.5 16.5 21 21"/></svg>';

  /* ---------- encabezado, menú y pie (todas las páginas) ---------- */
  NB.shell = function (tools, undo) {
    X = tools;
    var row = X.$('.head-row'), list = X.$('.js-nav-desktop-list'), here = path(location.pathname);
    if (!row || !list) throw new Error('el encabezado no tiene la estructura esperada');
    var menu = NB.menu(list), cur = function (p) { return p === here ? { 'aria-current': 'page' } : {}; };
    // computadora
    var nav = X.el('nav', { 'class': 'nb-nav', 'aria-label': 'Principal' });
    menu.main.forEach(function (g) {
      var box = X.el('div', {}, [a(g.t, g.url, cur(g.p))]);
      var subs = g.subs.concat(g.p === '/damas' || g.p === '/hombre' ? menu.more : []);
      if (subs.length) box.appendChild(X.el('div', { 'class': 'nb-sub' }, [a('Ver todo', g.url)].concat(subs.map(function (s) { return a(s.t, s.url); }))));
      nav.appendChild(box);
    });
    // Guía de fajas y Ayuda: en computadora solo estaban en el pie
    NB.help(menu).forEach(function (g) {
      var box = X.el('div', { 'class': g.cls || '' }, [a(g.t, g.url, cur(path(g.url)))]);
      if (g.subs) box.appendChild(X.el('div', { 'class': 'nb-sub' }, g.subs.map(function (s) { return a(s.t, s.url, cur(path(s.url))); })));
      nav.appendChild(box);
    });
    // Escape cierra el submenú abierto con el teclado
    nav.addEventListener('keydown', function (e) { if (e.key === 'Escape' && document.activeElement && nav.contains(document.activeElement)) document.activeElement.blur(); });
    add(nav, function (n) { row.insertBefore(n, X.$('.utilities-group', row)); }, undo);
    // buscador detrás de la lupa
    var sc = X.$('.js-search-container', row), head = X.$('.js-head-main');
    if (sc && head) {
      var b = X.el('button', { type: 'button', 'class': 'nb-ico', 'aria-label': 'Buscar', 'aria-expanded': 'false', html: LUPA });
      var open = function (on) { head.classList.toggle('nb-q-on', on); b.setAttribute('aria-expanded', on ? 'true' : 'false'); var i = X.$('.js-search-input', head); if (on && i) i.focus(); };
      var out = function (e) { if (head.classList.contains('nb-q-on') && !sc.contains(e.target)) open(false); };
      b.addEventListener('click', function () { open(!head.classList.contains('nb-q-on')); });
      sc.addEventListener('keydown', function (e) { if (e.key === 'Escape') { open(false); b.focus(); } });
      document.addEventListener('click', out);
      undo.push(function () { document.removeEventListener('click', out); head.classList.remove('nb-q-on'); });
      add(b, function (n) { sc.insertBefore(n, sc.firstChild); }, undo);
    }
    // celular
    var mob = X.$('#nav-hamburger .nav-list');
    if (mob) {
      // Dos niveles, como Lupo Brasil: la lista y, al tocar una flecha, sus categorías
      var m = X.el('div', { 'class': 'nb-menu', 'data-l': '1' }), l1 = X.el('div', { 'class': 'nb-l1' }), l2 = X.el('div', { 'class': 'nb-l2' }), body = X.$('#nav-hamburger>.modal-body'), last = null;
      var acc = X.$('#nav-hamburger .nav-panel-account-links a');
      var go = function (n) { m.setAttribute('data-l', n); if (body) body.scrollTop = 0; };
      var sub = function (g, btn) {
        l2.innerHTML = '';
        var back = X.el('button', { type: 'button', 'class': 'it bk', text: g.t, 'aria-label': 'Volver al menú', onclick: function () { go(1); if (last) last.focus(); } });
        l2.appendChild(back); l2.appendChild(a('Ver todo', g.url, { 'class': 'it all' }));
        g.subs.forEach(function (y) { l2.appendChild(a(y.t, y.url, { 'class': 'it' })); });
        last = btn; go(2); back.focus();
      };
      l1.appendChild(a(acc ? acc.textContent.trim() : 'Mi cuenta', acc ? acc.getAttribute('href') : '/account/login/', { 'class': 'cta' }));
      // En el celular no está el corazón flotante: a los favoritos se entra desde acá
      var fv = X.favs && X.favs();
      menu.main.concat(menu.more).forEach(function (g) {
        if (!g.subs || !g.subs.length) { l1.appendChild(a(g.t, g.url, { 'class': 'it' })); return; }
        var btn = X.el('button', { type: 'button', 'class': 'it', onclick: function () { sub(g, btn); } }, [document.createTextNode(g.t), X.el('i', { 'aria-hidden': 'true' })]); l1.appendChild(btn);
      });
      l1.appendChild(X.el('hr', {}));
      if (fv) l1.appendChild(X.el('button', { type: 'button', 'class': 'it sm nb-fav', text: fv.t, onclick: fv.open }));
      menu.extra.forEach(function (g) { l1.appendChild(a(g.t, g.url, { 'class': 'it sm' })); });
      l1.appendChild(a('Turnos showroom', TURNOS, { 'class': 'it sm' }));
      m.appendChild(l1); m.appendChild(l2);
      var reset = function (e) { if (e.target.closest && e.target.closest('.js-modal-open-private[data-target="#nav-hamburger"]')) go(1); };
      document.addEventListener('click', reset, true); undo.push(function () { document.removeEventListener('click', reset, true); });
      // El tema no frena la página de atrás, y en iPhone no alcanza con overflow:hidden
      var nav = X.$('#nav-hamburger'), y0 = 0;
      var ts = function (e) { y0 = e.touches[0].clientY; };
      var tm = function (e) {
        if (!nav.classList.contains('modal-visible') || e.touches.length > 1 || !e.cancelable) return;
        if (e.target.closest && e.target.closest('.tw-root')) return; // avisos propios encima del menú
        var y = e.touches[0].clientY, dy = y - y0; y0 = y;
        if (dy && NB.holds(body && body.contains(e.target) ? body : null, dy)) e.preventDefault();
      };
      document.addEventListener('touchstart', ts, { passive: true }); document.addEventListener('touchmove', tm, { passive: false });
      undo.push(function () { document.removeEventListener('touchstart', ts); document.removeEventListener('touchmove', tm); });
      add(m, function (n) { mob.appendChild(n); }, undo);
    }
    cart(undo); faces(undo); photos(undo);
    // El encabezado fijo va debajo de la barra de entrega, no tapado por ella
    var db = function () { var n = X.$('.tw-db'); document.documentElement.style.setProperty('--nb-db', (n ? n.offsetHeight : 0) + 'px'); };
    [0, 800, 3000].forEach(function (ms) { setTimeout(db, ms); }); addEventListener('resize', db);
    showroom(undo); footer(menu, undo);
    if (/^\/preguntas-frecuentes(\/|$)/.test(location.pathname) && X.$('main')) NB.support(X.$('main'), undo);
    return menu;
  };
  // Foto cuadrada de producto suelto (packs, medias) que el formato vertical cortaría a los costados.
  // d: píxeles RGBA de la foto reducida a s × s. Con modelo, el cuerpo llega al borde de abajo: esas se dejan como están
  NB.wide = function (d, s) {
    var side = 0, base = 0, cut = Math.round(s / 8), x, y;
    function off(x, y) { var a = (y * s + x) * 4, b = (s + 1) * 4; return Math.max(Math.abs(d[a] - d[b]), Math.abs(d[a + 1] - d[b + 1]), Math.abs(d[a + 2] - d[b + 2])) > 22; }
    for (y = 0; y < s; y++) for (x = 0; x < cut; x++) { if (off(x, y)) side++; if (off(s - 1 - x, y)) side++; }
    for (x = 0; x < s; x++) if (off(x, s - 2)) base++;
    return side > 8 && base === 0;
  };
  // Productos cuya primera foto no mostraba la cara o se veía borrosa: public/fotos/<id>.webp, 3:4
  var FACES = ' 198441344 198441668 198441961 198442636 198442872 198443505 198443955 198566910 198567719 198568650 198569039 198569282 198569415 198569537 198570255 198570771 198570962 198572061 198572245 198572494 198572683 198573060 198573498 198573932 198574732 198576969 198578274 198579284 198580147 204276887 204277916 211516503 211518587 211521058 211522005 239449810 239450057 240653393 240653732 244728221 301067669 302061344 302063225 302064435 302078009 302205065 302759111 303580067 344560142 345655885 345690458 345833082 346964938 353258979 353625410 379429878 379791108 380303829 ';
  // Colores con foto propia: public/fotos/<id>-<color>.webp
  var FACE_COLORS = {'198566910': 'blanco negro', '240653732': 'gris marino', '198570962': 'azul verde gris negro', '198578274': 'verde bordo', '198441961': 'azul gris', '198442636': 'negro gris', '198442872': 'negro blanco', '198441344': 'natural negro', '198443505': 'nude negro', '198569537': 'nude negro', '198573932': 'negro beige', '204276887': 'blanco natural', '303580067': 'natural negro', '380303829': 'blanco negro', '301067669': 'blanco beige negro', '302078009': 'blanco natural negro', '198580147': 'negro marron', '198572061': 'negro gris', '379429878': 'blanco marino negro', '346964938': 'negro blanco'};
  NB.slug = slug;
  function slug(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  // Portadas elegidas en el panel (Fotos): { id: { src, sm, off, own: ['negro'] } }. Mandan sobre las de public/fotos.
  // off: sin portada propia, queda la primera foto de Tiendanube. own: colores que usan la foto de su variante
  NB.covers = {};
  NB.ownCover = function (id) { var c = (NB.covers || {})[id]; return c && c.src ? c : null; };
  // color: opcional. Con color devuelve la foto de ese color, o null si no hay
  NB.face = function (id, api, color) {
    var cv = id && (NB.covers || {})[id] || null;
    if (cv && cv.off) return null;
    if (cv && color && (cv.own || []).indexOf(slug(color)) > -1) return null;
    if (cv && cv.src && !color) return { src: cv.src, srcset: cv.sm ? cv.sm + ' 480w, ' + cv.src + ' 1000w' : cv.src + ' 1000w' };
    if (!id || FACES.indexOf(' ' + id + ' ') < 0) return null;
    var c = color ? slug(color) : '';
    if (color && (!c || (' ' + (FACE_COLORS[id] || '') + ' ').indexOf(' ' + c + ' ') < 0)) return null;
    var u = (api || '') + '/static/fotos/' + id + (c ? '-' + c : '');
    return { src: u + '.webp?v=4', srcset: u + '-480.webp?v=4 480w, ' + u + '.webp?v=4 1000w' };
  };
  // Guía de fajas: cada tarjeta muestra a la modelo con esa prenda (id de producto con foto en public/fotos)
  var GUIA = { 'bombacha reductora': '198573498', 'short o bermuda': '198569039', 'faja con pierna': '198569415', 'faja vedetina o colaless': '198574732' };
  NB.page = function (tools, undo) {
    X = tools;
    X.$$('.lg-card').forEach(function (c) {
      var t = c.querySelector('strong'), im = c.querySelector('img'), o = t && im && NB.face(GUIA[t.textContent.trim().toLowerCase()], X.api || ''); if (!o) return;
      var src = im.getAttribute('src'), set = im.getAttribute('srcset');
      im.srcset = o.srcset; im.sizes = '(min-width:768px) 380px, 46vw'; im.src = o.src;
      undo.push(function () { if (set) im.srcset = set; else im.removeAttribute('srcset'); im.src = src; });
    });
  };
  function faces(undo) {
    var KEYS = ['src', 'srcset', 'data-src', 'data-srcset', 'sizes', 'data-sizes'];
    function run() {
      X.$$('.js-item-product:not(.js-quickshop-container)').forEach(function (c) {
        if (c.nbf) return; c.nbf = 1;
        var id = c.getAttribute('data-product-id'), o = NB.face(id, X.api || ''), im = o && c.querySelector('.product-item-image'); if (!im) return;
        var old = KEYS.map(function (k) { return im.getAttribute(k); });
        im.classList.remove('lazyload', 'lazyloading'); im.classList.add('lazyloaded');
        im.setAttribute('loading', 'lazy'); im.removeAttribute('data-sizes');
        im.setAttribute('sizes', matchMedia('(min-width:768px)').matches ? '25vw' : '50vw');
        ['srcset', 'data-srcset'].forEach(function (k) { im.setAttribute(k, o.srcset); }); ['src', 'data-src'].forEach(function (k) { im.setAttribute(k, o.src); });
        undo.push(function () { c.nbf = 0; KEYS.forEach(function (k, i) { if (old[i] == null) im.removeAttribute(k); else im.setAttribute(k, old[i]); }); if (!/\.(webp|jpe?g|png)/.test(old[0] || '') || /^data:/.test(old[0] || '')) im.classList.add('lazyload'); });
      });
    }
    run();
    var t, mo = new MutationObserver(function () { clearTimeout(t); t = setTimeout(run, 80); });
    mo.observe(document.body, { childList: true, subtree: true }); undo.unshift(function () { mo.disconnect(); });
  }
  function photos(undo) {
    var done = {};
    function paint(im, bg) {
      var box = im.closest('.product-item-image-container');
      im.style.setProperty('object-fit', 'contain', 'important');
      im.style.setProperty('object-position', 'center');
      // Fondo gris propio: la tarjeta toma ese color para que no se note dónde termina la foto
      if ((!box || Math.min(bg[0], bg[1], bg[2]) < 245)) { im.style.setProperty('mix-blend-mode', 'normal', 'important'); im.style.setProperty('background', 'rgb(' + bg.join(',') + ')', 'important'); }
    }
    function look(im) {
      var fl = im && im.closest && im.closest('.tw-fl-c'); // ofertas relámpago
      if (!fl && (!im || !im.classList || !(im.classList.contains('product-item-image') || im.classList.contains('quickshop-image')) || !im.closest('.js-item-product'))) return;
      var m = /^(https:\/\/[^ ]*mitiendanube\.com\/.+)-\d+-\d+\.(?:webp|jpe?g|png)/.exec(im.currentSrc || '');
      // La compra rápida usa siempre la misma imagen: al pasar a otro producto no quedan los ajustes del anterior
      if (!m) { if (im.nbk) { im.nbk = ''; ['object-fit', 'object-position', 'mix-blend-mode', 'background'].forEach(function (p) { im.style.removeProperty(p); }); } return; }
      var k = m[1]; if (im.nbk === k) return; im.nbk = k;
      ['object-fit', 'object-position', 'mix-blend-mode', 'background'].forEach(function (p) { im.style.removeProperty(p); });
      if (k in done) { if (done[k]) paint(im, done[k]); return; }
      var t = new Image(); t.crossOrigin = 'anonymous';
      t.onload = function () {
        try {
          var s = 64, c = document.createElement('canvas'), g; c.width = c.height = s; g = c.getContext('2d'); g.drawImage(t, 0, 0, s, s);
          var d = g.getImageData(0, 0, s, s).data, b = (s + 1) * 4;
          done[k] = NB.wide(d, s) ? [d[b], d[b + 1], d[b + 2]] : null;
          if (done[k] && im.nbk === k) paint(im, done[k]);
        } catch (e) { done[k] = null; }
      };
      t.src = k + '-50-0.webp?nb=1';
    }
    function onload(e) { look(e.target); }
    document.addEventListener('load', onload, true);
    X.$$('.js-item-product .product-item-image, .tw-fl-c img').forEach(function (i) { if (i.complete) look(i); });
    undo.push(function () { document.removeEventListener('load', onload, true); });
  }
  // Carrito: productos y datos arriba, con desplazamiento; total, envío gratis y botones siempre a la vista abajo
  function cart(undo) {
    var box = X.$('#modal-cart'), body = box && X.$('.modal-body', box), pay = box && X.$('.js-ajax-cart-submit', box); if (!body || !pay) return;
    var filled = pay.closest('.js-visible-on-cart-filled'), total = X.$('.js-cart-total-container', box), bar = X.$('.cart-summary-free-shipping-bar', box), title = X.$('.modal-title', box);
    if (!filled) return;
    var foot = X.el('div', { 'class': 'nb-cfoot js-visible-on-cart-filled' }); foot.style.display = filled.style.display; // el tema la muestra y la oculta por esa clase
    add(foot, function (n) { body.parentNode.insertBefore(n, body.nextSibling); }, undo);
    [total, bar, filled].forEach(function (n) {
      if (!n) return;
      var p = n.parentNode, nx = n.nextSibling; foot.appendChild(n);
      undo.push(function () { p.insertBefore(n, nx && nx.parentNode === p ? nx : null); });
    });
    var put = function (sel, t) { var i = X.$(sel, box), o = i && i.getAttribute('placeholder'); if (i) { i.setAttribute('placeholder', t); if (!i.getAttribute('aria-label')) i.setAttribute('aria-label', t); undo.push(function () { i.setAttribute('placeholder', o || ''); }); } };
    put('.js-shipping-input', 'Código postal'); put('.js-coupon-input', 'Código de descuento');
    if (title) { var tt = title.textContent; title.textContent = 'Carrito'; undo.push(function () { title.textContent = tt; }); }
  }
  // Lo que falta para el envío gratis según Tiendanube, que ya tiene en cuenta las promociones del carrito. null: no se sabe
  NB.shipLeft = function (msg) {
    if (!msg) return null;
    if (msg.classList.contains('success')) return 0;
    var d = msg.classList.contains('amount') && msg.querySelector('.js-ship-free-dif'), m = d && d.textContent.match(/[\d.]+(,\d+)?/);
    return m ? Number(m[0].replace(/\./g, '').replace(',', '.')) : null;
  };
  // Redes del pie: nombre, dirección y dibujo (simple-icons, CC0)
  var REDES = NB.REDES = [
    ['Instagram', 'https://www.instagram.com/lupoargentina/', 'M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077'],
    ['Facebook', 'https://www.facebook.com/lupoargentina/', 'M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z'],
    ['TikTok', 'https://www.tiktok.com/@lupoargentina', 'M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z']
  ];
  var WSP = 'M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z';
  // wa: enlace de WhatsApp del pie de la tienda; si no está, van solo las redes
  function redes(wa) {
    return X.el('div', { 'class': 'soc' }, (wa ? [['WhatsApp', wa, WSP]] : []).concat(REDES).map(function (r) {
      return X.el('a', { href: r[1], target: '_blank', rel: 'noopener', 'aria-label': r[0] + ' de Lupo Argentina', html: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="' + r[2] + '"/></svg>' });
    }));
  }
  // Showroom: lunes, martes, miércoles y viernes de 10 a 17 h, con o sin turno (el turno da prioridad).
  // Los textos de Tiendanube (pie, Locales, Guía de fajas) todavía dicen lunes a viernes, 9 a 16 y solo con cita previa
  NB.hours = function (t) {
    return t.replace(/\b9 a 16(?= ?h)/g, '10 a 17')
      .replace(/\bde lunes a viernes(?= de 10 a 17 ?h)/g, 'los lunes, martes, miércoles y viernes')
      .replace(/\b(l)unes a viernes(?= de 10 a 17 ?h)/gi, '$1unes, martes, miércoles y viernes')
      .replace(/^(\s*)solo con cita previa(?=\.?\s*$)/i, '$1Podés venir sin turno; con turno tenés prioridad')
      .replace(/\bsolo con cita previa/gi, 'con o sin turno');
  };
  // Locales y Guía de fajas: en la tarjeta, el globo y la sección del showroom, reservar online primero y el WhatsApp como segunda opción
  NB.turnoBtn = function (main) {
    [].slice.call(main.querySelectorAll('a.lloc-btn-primario,a.lg-show-btn')).forEach(function (w) {
      if (!/agendar/i.test(w.textContent) || w.parentNode.querySelector('.nb-turno')) return;
      var b = w.cloneNode(false); b.classList.add('nb-turno'); b.setAttribute('href', TURNOS); b.textContent = 'Reservar turno';
      w.classList.remove('lloc-btn-primario'); w.classList.add('nb-turno2'); w.parentNode.insertBefore(b, w);
    });
  };
  // Se puede venir sin turno, y el turno se pide por la web o por WhatsApp: los textos de la guía solo nombraban la cita por WhatsApp
  var DOS = [['Agendá una cita por WhatsApp y vení', 'Podés venir sin turno, y si reservás en la web o por WhatsApp tenés prioridad. Vení'], ['Agendá una cita por WhatsApp y te atendemos', 'Podés venir sin turno, y si reservás en la web o por WhatsApp tenés prioridad. Te atendemos'], ['Mandanos un WhatsApp con el día y horario que te queda bien.', 'Elegí día y horario en la web, o escribinos por WhatsApp.'], ['Te respondemos con la cita confirmada.', 'Te mandamos la confirmación por WhatsApp.']];
  NB.dosVias = function (t) {
    if (t.trim() === 'Escribinos') return t.replace('Escribinos', 'Pedí tu turno');
    DOS.forEach(function (d) { t = t.replace(d[0], d[1]); }); return t;
  };
  function showroom(undo) {
    var main = X.$('main'); if (!main || !/^\/(locales|guia-de-fajas)(\/|$)/.test(location.pathname)) return;
    var guia = /^\/guia/.test(location.pathname);
    var fix = function () {
      var w = document.createTreeWalker(main, 4), n, t;
      while ((n = w.nextNode())) { t = NB.hours(n.nodeValue); if (guia) t = NB.dosVias(t); if (t !== n.nodeValue) n.nodeValue = t; }
      NB.turnoBtn(main);
    };
    fix();
    // La lista y el globo del mapa se vuelven a dibujar al filtrar
    var o = new MutationObserver(fix); o.observe(main, { childList: true, subtree: true }); undo.push(function () { o.disconnect(); });
  }
  // Preguntas frecuentes: horario de atención por mensaje (no es el del showroom)
  NB.ATENCION = ['Asistente virtual: las 24 horas, todos los días', 'Equipo: lunes a viernes de 9 a 17 h'];
  NB.support = function (root, undo) {
    [].slice.call(root.querySelectorAll('p')).forEach(function (p) {
      var old = p.textContent; if (!/^\s*lunes a viernes de 9 a 16 ?hs?\.?\s*$/i.test(old)) return;
      p.textContent = NB.ATENCION[0]; p.appendChild(document.createElement('br')); p.appendChild(document.createTextNode(NB.ATENCION[1]));
      undo.push(function () { p.textContent = old; });
    });
  };
  function footer(menu, undo) {
    var old = X.$('.lupo-footer'); if (!old) return; // sin el pie de la tienda no se sabe dónde va: queda como está
    var col = function (t, kids) { return X.el('div', {}, [X.el('h3', { text: t })].concat(kids)); };
    var links = function (l) { return l.map(function (g) { return a(g.t, g.url); }); };
    var pick = function (re) { return X.$$('a', old).filter(function (n) { return re.test(n.getAttribute('href') || ''); })[0]; };
    var href = function (re, def) { var n = pick(re); return n ? n.getAttribute('href') : def; };
    var wa = pick(/wa\.me|whatsapp/), mail = pick(/^mailto:/), map = pick(/maps/);
    var contact = [];
    if (mail) contact.push(a(mail.getAttribute('href').replace(/^mailto:/, '').split('?')[0], mail.getAttribute('href')));
    if (map) { var mt = map.textContent.replace(/\s+/g, ' ').replace(/^\s*Showroom\s*/i, '').replace(/ (?=Villa Crespo)/, ', ').replace(/ (?=Lunes a )/, '. ').trim(); contact.push(a('Showroom: ' + NB.hours(mt), map.getAttribute('href'))); }
    contact.push(a('Reservá tu turno', TURNOS, { 'class': 'tu' }));
    contact.push(redes(wa && wa.getAttribute('href')));
    var f = X.el('div', { 'class': 'nb-foot', role: 'contentinfo' });
    f.appendChild(X.el('div', { 'class': 'g' }, [
      col('Comprar', links(menu.main).concat(links(menu.more))),
      col('Ayuda', [a('Preguntas frecuentes', '/preguntas-frecuentes/'), a('Cambios y devoluciones', href(/devolucion/, '/politica-de-devolucion')), a('Guía de fajas', '/guia-de-fajas/'), a('Contacto', '/contacto/')]),
      col('Lupo Argentina', links(menu.extra.filter(function (e) { return !/guia-de-fajas|preguntas/.test(e.p); })).concat([a('Instagram', href(/instagram/, 'https://www.instagram.com/lupoargentina/')), X.el('p', { text: 'Subí tu compra, etiquetanos y tenés 15% OFF en la próxima.' })])),
      col('Contacto', contact)
    ]));
    // Medios de pago y datos legales del pie de Tiendanube (la tienda lo tiene oculto)
    var th = X.$('footer .footer-secondary-info'), pay = th && th.querySelector('.footer-logos-wrapper');
    if (pay) {
      var p = X.el('div', { 'class': 'pay', 'aria-label': 'Medios de pago' });
      X.$$('img', pay).forEach(function (i) { var s = i.getAttribute('data-src') || i.getAttribute('src'); if (s && !/^data:/.test(s)) p.appendChild(X.el('img', { src: s, alt: (i.getAttribute('alt') || '').replace(/^ar_/, ''), loading: 'lazy', width: '40', height: '25' })); });
      f.appendChild(p);
    }
    var leg = [X.el('span', { text: '© ' + new Date().getFullYear() + ' Lupo Argentina' })];
    X.$$('a', old).forEach(function (n) { if (/privacidad|terminos/.test(n.getAttribute('href') || '')) leg.push(a(n.textContent.trim(), n.getAttribute('href'))); });
    var claim = th && th.querySelector('a[href*="defensadelconsumidor"]'), undoBuy = th && th.querySelector('a[href*="order_cancellation"]');
    if (claim) leg.push(a('Defensa del consumidor', claim.getAttribute('href')));
    leg.push(a('Botón de arrepentimiento', undoBuy ? undoBuy.getAttribute('href') : '/contacto/?order_cancellation_without_id=true'));
    f.appendChild(X.el('div', { 'class': 'l' }, leg));
    add(f, function (n) { old.parentNode.insertBefore(n, old); }, undo);
    // El bloque del tema que contiene el pie tiene márgenes propios
    var wrap = old.closest('.rich-text-section'); if (wrap) { var st = wrap.getAttribute('style'); wrap.style.padding = '0'; undo.push(function () { wrap.setAttribute('style', st || ''); }); }
  }

  /* ---------- inicio ---------- */
  function money(n) { return '$' + Number(n).toLocaleString('es-AR'); }
  NB.home = function (tools, undo) {
    X = tools;
    var main = X.$('main'), cfg = X.C.skinProduct || {}, sec = function (n) { while (n && n.parentNode !== main) n = n.parentNode; return n; };
    var hero = main && sec(X.$('[data-store="home-image-text-module"]', main)); if (!hero) throw new Error('el inicio no tiene el banner esperado');
    mark(hero, 'nb-hero', undo); mark(document.documentElement, 'nb-over', undo);
    var hi = X.$('img', hero); if (hi) { var sz = X.$$('source,img', hero).map(function (n) { return [n, n.getAttribute('sizes')]; }); sz.forEach(function (s) { s[0].setAttribute('sizes', '(min-width:768px) 100vw, 160vw'); }); undo.push(function () { sz.forEach(function (s) { if (s[1] == null) s[0].removeAttribute('sizes'); else s[0].setAttribute('sizes', s[1]); }); }); }
    // Texto más corto para que entre sobre la foto. Si en Tiendanube cambian el del banner, se respeta el de ellos.
    [['.heading-block', /^Fajas modeladoras, lencería y ropa interior Lupo original$/, 'Fajas, lencería y ropa interior Lupo original'], ['.text-block .text-content', /^Fajas sin costura, bodies modeladores/, 'Envíos a todo el país y cambios gratis por 30 días.']].forEach(function (x) {
      var n = X.$(x[0], hero), t = n && n.textContent; if (!n || !x[1].test(t.replace(/\s+/g, ' ').trim())) return;
      n.textContent = x[2]; undo.push(function () { n.textContent = t; });
    });
    // Bloques de hoy que el diseño nuevo reemplaza
    [sec(X.$('.section-divider', main)), sec(X.$('.section-icon-text', main))].concat(X.$$('[id="lupoCinta"],[id="lupoBeneficios"]', main).map(sec)).forEach(function (s) { mark(s, 'nb-gone', undo); });
    var links = function (s) { return X.$$('a', s).filter(function (l) { return l.querySelector('img'); }); };
    X.$$('.section-custom-container', main).forEach(function (s) { if (links(s).length >= 4 && !X.$('.js-item-product', s)) mark(s, 'nb-gone', undo); });

    // Beneficios en una sola franja
    var ship = X.C.freeShip || {}, ben = X.el('section', { 'class': 'nb-ben', 'aria-label': 'Beneficios' }), item = function (kids) { ben.appendChild(X.el('span', {}, kids)); };
    var strong = function (t) { return X.el('b', { text: t }); };
    if (cfg.coupon) {
      var cb = X.el('button', { type: 'button', text: cfg.coupon, 'aria-label': 'Copiar el cupón ' + cfg.coupon });
      cb.addEventListener('click', function () {
        var ok = function () { cb.textContent = '¡Copiado!'; setTimeout(function () { cb.textContent = cfg.coupon; }, 1800); };
        try { navigator.clipboard.writeText(cfg.coupon).then(ok, function () {}); } catch (e) {}
      });
      // El raspá se ofrece al lado del cupón, como premio: no se adelanta cuánto da. No sale si ya participó
      var more = cfg.couponMore && X.scratch && X.scratch(), mb = more && X.el('button', { type: 'button', 'class': 'nb-more', html: X.gift });
      if (mb) mb.appendChild(X.el('span', { text: cfg.couponMore }));
      if (mb) mb.addEventListener('click', more);
      item([(cfg.couponText || '15% OFF en tu primera compra') + ': ', cb].concat(mb ? [mb] : []));
    }
    if (ship.enabled && Number(ship.threshold) > 0) item(['Envío gratis ', strong('desde ' + money(ship.threshold))]);
    if (cfg.installments) item(['Hasta ', strong(cfg.installments)]);
    if (cfg.exchange) item(['Cambio gratis por ', strong(cfg.exchange)]);
    var tiles = function (cls, title, list) {
      var g = X.el('div', { 'class': 'g' });
      (list || []).forEach(function (c) {
        if (!c || !c.t || !c.url || !c.img) return;
        var im = img(c.img, cls === 'fav' ? '(min-width:768px) 34vw, 100vw' : '(min-width:768px) 34vw, 107vw'); if (c.pos) im.style.objectPosition = c.pos;
        var l = X.el('a', { href: c.url }, [im, X.el('span', { text: c.t })]);
        var track = function (n) { n.addEventListener('click', function () { X.emit('home_cat', { url: n.getAttribute('href') }); }); return n; };
        track(l);
        // Una foto con dos prendas lleva dos botones, cada uno a su categoría
        if (cls === 'fav' && c.t2 && c.url2) {
          l.removeChild(l.lastChild); l.setAttribute('aria-hidden', 'true'); l.tabIndex = -1;
          g.appendChild(X.el('div', { 'class': 'two', style: 'position:relative' }, [l, X.el('div', { 'class': 'bts' }, [track(a(c.t, c.url)), track(a(c.t2, c.url2))])]));
          return;
        }
        g.appendChild(l);
      });
      return g.children.length ? X.el('section', { 'class': 'nb-tiles ' + cls }, [X.el('h2', { text: title }), g]) : null;
    };
    var fav = tiles('fav', 'Favoritos Lupo', cfg.favs), cats = tiles('cat', 'Más categorías', cfg.cats);
    // Productos: título simple y "Ver más"
    var lists = X.$$('.section-product-list', main), feat = sec(X.$('[data-store="home-products-featured"]', main)) || lists[0], sale = sec(X.$('[data-store="home-products-sale"]', main)) || lists[1];
    [[feat, 'Productos destacados', '/productos/'], [sale, 'Liquidación', '/ofertas/']].forEach(function (x) {
      var old = x[0] && (X.$('[id="lupoDestacadosEncabezado"]', x[0]) || X.$('.heading-block', x[0])), box = old && old.closest('.group-block'); if (!box) return;
      mark(box, 'nb-gone', undo);
      add(X.el('div', { 'class': 'nb-hrow' }, [X.el('h2', { 'class': 'nb-h', text: x[1] }), a('Ver más', x[2], { 'aria-label': 'Ver más de ' + x[1].toLowerCase() })]), function (n) { box.parentNode.insertBefore(n, box); }, undo);
    });
    [ben, fav, cats].forEach(function (n) { if (n && n.children.length) add(n, function (m) { main.insertBefore(m, hero.nextSibling); }, undo); });
    var orig = X.$$(':scope > *', main).filter(function (n) { return n !== ben && n !== fav && n !== cats; });
    undo.unshift(function () { orig.forEach(function (n) { main.appendChild(n); }); });
    // Videos y ofertas relámpago llegan después: se acomodan cuando aparecen
    function arrange() {
      var reels = X.$('.tw-reels', main), fl = X.$('.tw-fl', main), want = [hero, ben, fav, feat, reels, fl, cats].filter(function (n) { return n && n.parentNode === main; });
      if (reels && !X.$('.nb-h', reels)) { reels.insertBefore(X.el('p', { 'class': 'nb-p', text: 'Las prendas en video, con su precio' }), reels.firstChild); reels.insertBefore(X.el('h2', { 'class': 'nb-h', text: 'Mirá cómo queda' }), reels.firstChild); }
      var now = [].slice.call(main.children).filter(function (n) { return want.indexOf(n) > -1; });
      if (want.every(function (n, i) { return now[i] === n; }) && main.children[0] === want[0]) return;
      for (var i = want.length - 1; i >= 0; i--) main.insertBefore(want[i], main.firstChild);
    }
    arrange();
    var mo = new MutationObserver(arrange); mo.observe(main, { childList: true }); undo.unshift(function () { mo.disconnect(); });
    sizesOnCards(main, undo, false);
    NB.fitLists(X.$$('.js-products-list-swiper', main), undo, window.ResizeObserver);
  };

  /* ---------- talles en las tarjetas ---------- */
  function cardSizes(card) {
    if (card.__nbS) return card.__nbS;
    var v = []; try { v = JSON.parse(card.getAttribute('data-variants') || '[]'); } catch (e) {}
    return (card.__nbS = NB.sizesInStock(v));
  }
  NB.cardSizes = cardSizes;
  // Las tarjetas cambian de ancho: el deslizador de fotos del tema tiene que volver a medir
  function measure(scope) { X.$$('.js-product-item-slider-container-private', scope).forEach(function (n) { try { if (n.swiper) n.swiper.update(); } catch (e) {} }); }
  // Carruseles de productos: el tema los mide una sola vez. Si el diseño ensancha la sección después, al avanzar queda un hueco al final
  NB.fitLists = function (lists, undo, RO) {
    var fit = function () { lists.forEach(function (n) { try { var s = n.swiper; if (s && n.clientWidth && Math.abs(n.clientWidth - s.size) > 2) s.update(); } catch (e) {} }); };
    if (RO) { var ro = new RO(fit); lists.forEach(function (n) { ro.observe(n); }); undo.unshift(function () { ro.disconnect(); }); }
    // Por si el tema arma el carrusel justo mientras cambia el ancho
    [300, 1500, 4000].forEach(function (ms) { setTimeout(fit, ms); });
  };
  function writeSizes(scope) {
    X.$$('.js-item-product', scope).forEach(function (c) {
      if (c.querySelector('.nb-sizes')) return;
      var s = cardSizes(c), at = c.querySelector('.product-item-link'); if (!at || !s.length) return;
      at.appendChild(X.el('div', { 'class': 'nb-sizes', text: (s.length > 1 ? 'Talles ' : 'Talle ') + s.join(' · ') }));
    });
  }
  function sizesOnCards(scope, undo, watch, then) {
    var run = function () { writeSizes(scope); if (then) then(); setTimeout(function () { measure(scope); }, 400); };
    [300, 1500, 4000].forEach(function (ms) { setTimeout(function () { measure(scope); }, ms); });
    run(); undo.push(function () { X.$$('.nb-sizes', scope).forEach(function (n) { n.remove(); }); });
    if (!watch) return;
    var t, mo = new MutationObserver(function (ms) { if (ms.some(function (m) { return [].some.call(m.addedNodes, function (n) { return n.nodeType === 1 && (n.matches('.js-item-product') || n.querySelector('.js-item-product')); }); })) { clearTimeout(t); t = setTimeout(run, 60); } });
    mo.observe(scope, { childList: true, subtree: true }); undo.unshift(function () { mo.disconnect(); });
  }

  /* ---------- categoría ---------- */
  // Muestra solo las tarjetas con el talle elegido en stock. Devuelve cuántas quedan a la vista.
  NB.filterSize = function (cards, size) {
    var n = 0;
    cards.forEach(function (c) { var hide = !!size && cardSizes(c).indexOf(size) < 0; c.classList.toggle('nb-no', hide); if (!hide) n++; });
    return n;
  };
  NB.category = function (tools, menu, undo) {
    X = tools;
    var grid = X.$('.section-main-products-grid .js-product-table') || X.$('.js-product-table'), box = grid && grid.closest('.container');
    if (!grid || !box) throw new Error('la categoría no tiene la estructura esperada');
    var scope = grid.closest('section') || box, title = X.$('.section-page-header'), size = '', sizes = [];
    // En una búsqueda no van los botones de categorías hermanas: llevarían a otra cosa
    if (title && menu && !/^\/search/.test(location.pathname)) {
      var ch = X.el('nav', { 'class': 'nb-chips', 'aria-label': 'Categorías' });
      NB.chips(menu, location.pathname).forEach(function (c) { ch.appendChild(a(c.t, c.url, c.on ? { 'aria-current': 'page' } : {})); });
      add(ch, function (n) { title.appendChild(n); }, undo);
      var on = ch.querySelector('[aria-current]'); if (on) ch.scrollLeft = Math.max(0, on.offsetLeft - 20);
    }
    var bar = X.el('div', { 'class': 'nb-bar' }), z = X.el('div', { 'class': 'z', role: 'group', 'aria-label': 'Filtrar por tu talle' }), count = X.el('span', { 'class': 'n', 'aria-live': 'polite' });
    var fb = X.$('.category-filter-button', scope);
    if (fb) bar.appendChild(X.el('button', { type: 'button', 'class': 'f', text: 'Filtros', onclick: function () { fb.click(); } }));
    bar.appendChild(z); bar.appendChild(count);
    var sort = X.$('.js-sort-by-private', scope);
    if (sort) { var sp = sort.parentNode, sn = sort.nextSibling; bar.insertBefore(sort, count.nextSibling); undo.push(function () { sp.insertBefore(sort, sn && sn.parentNode === sp ? sn : null); }); }
    var empty = X.el('div', { 'class': 'nb-empty nb-hide' }, ['No hay productos en ese talle en esta página. ', X.el('button', { type: 'button', text: 'Ver todos los talles', onclick: function () { pickSize(''); } })]);
    empty.style.display = 'none';
    add(bar, function (n) { box.insertBefore(n, box.firstChild); }, undo);
    add(empty, function (n) { var g = grid; g.parentNode.insertBefore(n, g); }, undo);
    undo.push(function () { X.$$('.nb-no', scope).forEach(function (n) { n.classList.remove('nb-no'); }); });

    var cards = function () { return X.$$('.js-item-product', X.$('.js-product-table', scope) || grid); };
    function pickSize(s) { size = s === size ? '' : s; draw(); refresh(); if (size) X.emit('size_filter', { size: size }); }
    function draw() {
      z.innerHTML = '';
      if (sizes.length < 2) return;
      z.appendChild(X.el('b', { text: 'Tu talle' }));
      sizes.forEach(function (s) { z.appendChild(X.el('button', { type: 'button', text: s, 'aria-pressed': s === size ? 'true' : 'false', 'data-s': s, onclick: function () { pickSize(s); var f = z.querySelector('[data-s="' + s + '"]'); if (f) f.focus(); } })); });
    }
    // Talles que se ofrecen: los que aparecen en al menos dos productos de la página, hasta 7
    function collect() {
      var n = {}, all = cards();
      all.forEach(function (c) { cardSizes(c).forEach(function (s) { n[s] = (n[s] || 0) + 1; }); });
      var list = Object.keys(n).filter(function (s) { return n[s] > 1 || s === size; }).sort(function (x, y) { return n[y] - n[x]; }).slice(0, 7);
      list = NB.sortSizes(list);
      if (list.join() !== sizes.join()) { sizes = list; draw(); }
    }
    function refresh() {
      collect();
      var n = NB.filterSize(cards(), size);
      count.textContent = size ? 'Mostrando ' + n + ' en talle ' + size : '';
      empty.style.display = size && !n && !loading ? '' : 'none';
      fill(n);
    }
    // Con un talle elegido pueden quedar pocas tarjetas: se piden más al tema (que las trae al bajar la página)
    var loading = false;
    function fill(n) {
      if (!size || loading || n >= 8 || !X.$('.js-load-more', scope)) return;
      var before = cards().length; loading = true;
      window.dispatchEvent(new Event('scroll'));
      setTimeout(function () { loading = false; if (cards().length > before) refresh(); else empty.style.display = size && !n ? '' : 'none'; }, 1800);
    }
    sizesOnCards(scope, undo, true, refresh);
  };
  return NB;
});
