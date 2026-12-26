/* NubeBoost: diseño nuevo de la tienda, página por página (ficha de producto).
   El servidor lo antepone a widget.js. Cada diseño se enciende con una clase en <html>: sin la clase, la página
   queda como la arma el tema. Las funciones puras se prueban en test/skins.test.js. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NBSkins = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var NB = {};

  /* ---------- quién ve qué ---------- */
  // La misma persona ve siempre la misma versión de cada página
  NB.arm = function (visitorId, key, split) {
    split = Number(split);
    if (!(split >= 0)) split = 100;
    if (split >= 100) return 'new';
    if (split <= 0) return 'old';
    var s = String(visitorId) + ':' + key, h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    h ^= h >>> 16; h = Math.imul(h, 2246822507); h ^= h >>> 13; // mezcla final: ids parecidos no caen juntos
    return (h >>> 0) % 100 < split ? 'new' : 'old';
  };
  // Enciende la clase y arma la página. Si algo falla, deshace lo hecho y vuelve al diseño del tema.
  NB.start = function (doc, cls, fn) {
    var undo = [], h = doc.documentElement;
    h.classList.add(cls);
    try { fn(undo); return true; } catch (e) {
      undo.reverse().forEach(function (u) { try { u(); } catch (x) {} });
      h.classList.remove(cls);
      if (typeof console !== 'undefined') console.warn('[nubeboost] diseño nuevo', e);
      return false;
    }
  };

  /* ---------- opciones con stock ---------- */
  function inStock(v) { return v.available !== false && (v.stock == null || Number(v.stock) > 0); }
  // Estado de cada valor de la opción idx, según lo elegido en las otras. free: mira solo esa opción (los colores
  // no se bloquean porque falte un talle).
  NB.optionState = function (variants, vals, idx, values, free) {
    return (values || []).map(function (value) {
      var fit = (variants || []).filter(function (v) {
        if (String(v['option' + idx]) !== String(value)) return false;
        return free || (vals || []).every(function (x, j) { var o = v['option' + j]; return j === idx || x === '' || x == null || o == null || String(o) === String(x); });
      });
      return { value: value, selected: String((vals || [])[idx]) === String(value), soldOut: !!(variants || []).length && !fit.some(inStock) };
    });
  };

  // Talles de menor a mayor: algunos productos los tienen cargados en otro orden. Si hay uno desconocido, no se toca.
  var SIZES = ['PP', 'P', 'M', 'G', 'GG', 'XG', 'XXG', 'XXXG', 'EG', 'EGG'];
  NB.sortSizes = function (values) {
    var pos = function (v) { return SIZES.indexOf(String(v).trim().toUpperCase()); };
    if (values.some(function (v) { return pos(v) < 0; })) {
      var nums = values.map(Number); if (nums.some(isNaN)) return values.slice();
      return values.slice().sort(function (a, b) { return a - b; });
    }
    return values.slice().sort(function (a, b) { return pos(a) - pos(b); });
  };

  /* ---------- descripción en desplegables ---------- */
  function plain(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim(); }
  var GROUPS = [
    ['Características', /^(caracteristicas|ideal para|beneficios)/],
    ['Composición y cuidados', /^(composicion|cuidados|material)/],
    ['Preguntas frecuentes', /^preguntas/],
    ['Más información', null]
  ];
  NB.accordion = function (desc) {
    var doc = desc.ownerDocument, box = desc;
    while (box.children.length === 1 && /^(DIV|SECTION|ARTICLE)$/.test(box.children[0].tagName) && plain(box.textContent) === plain(box.children[0].textContent)) box = box.children[0];
    var isH = function (n) { return n.nodeType === 1 && /^H[2-4]$/.test(n.tagName); };
    var nodes = [].slice.call(box.childNodes);
    if (!nodes.some(function (n) { return isH(n) && GROUPS.some(function (g) { return g[1] && g[1].test(plain(n.textContent)); }); })) return false;
    var parts = GROUPS.map(function () { return []; }), cur = 3;
    nodes.forEach(function (n) {
      if (isH(n)) { cur = 3; GROUPS.forEach(function (g, i) { if (g[1] && g[1].test(plain(n.textContent))) cur = i; }); }
      parts[cur].push(n);
    });
    var first = true;
    parts.forEach(function (list, i) {
      if (!list.some(function (n) { return plain(n.textContent); })) return;
      var d = doc.createElement('details'), s = doc.createElement('summary'), b = doc.createElement('div');
      d.className = 'nb-acc'; b.className = 'nb-acc-b'; s.textContent = GROUPS[i][0];
      if (first) { d.open = true; first = false; }
      list.forEach(function (n, k) {
        // El título que ya dice lo mismo que el desplegable no se repite a la vista (sigue en la página)
        if (isH(n) && k === list.findIndex(isH) && (i === 0 || i === 2)) n.classList.add('nb-dup');
        b.appendChild(n);
      });
      d.appendChild(s); d.appendChild(b); box.appendChild(d);
    });
    return true;
  };

  /* ================================================================== */
  /* Ficha de producto (solo navegador)                                  */
  /* ================================================================== */
  var X = null; // herramientas de widget.js: {C, $, $$, el, emit, LS, productId, form, button, barsHeight}
  var DESK = '(min-width: 768px)';
  var SWATCH = { natural: '#e6cdb8', nude: '#d9b59c' }; // el tema los pinta casi blancos
  var RULER = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M2 8h20v8H2zM6 8v4M10 8v3M14 8v4M18 8v3"/></svg>';
  var PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';

  NB.css = function () {
    var F = 'html.nb-ficha ', I = F + '.js-product-info ', D = '@media ' + DESK + '{', M = '@media (max-width:767px){';
    return [
      F + 'main,' + F + 'main *{font-family:Barlow,Arial,sans-serif!important}',
      F + 'main{background:#fff;color:#121212}',
      'html.nb-ficha,' + F + 'body{background:#fff!important}',
      F + '.product-columns{align-items:start}',
      /* fotos */
      F + '.js-product-images-thumbs{display:none!important}',
      F + '.product-slide-link,' + F + '.nb-vid{background:#f3f2f2;display:block;position:relative;overflow:hidden}',
      F + '.product-slide-link img{mix-blend-mode:multiply}',
      F + '.nb-face img{display:block;width:100%!important;max-width:none!important;height:auto;aspect-ratio:3/4;object-fit:cover}' + D + F + '.nb-face:not(.nb-main) img{aspect-ratio:100/117}}',
      F + '.nb-vid video,' + F + '.nb-vid img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}',
      F + '.nb-vid button{position:absolute;inset:0;width:100%;height:100%;border:0;padding:0;background:none;cursor:pointer}',
      F + '.nb-vid button span{position:absolute;left:16px;top:16px;width:44px;height:44px;border-radius:50%;background:#fff;color:#121212;display:flex;align-items:center;justify-content:center}.nb-vid button svg{width:20px;height:20px}',
      F + '.nb-photos{display:none;width:100%;min-height:48px;margin-top:10px;border:1px solid #121212;border-radius:4px;background:#fff;color:#121212;font-size:16px;font-weight:600;cursor:pointer}',
      D + F + '.nb-photos{display:block}' + F + '.swiper-slide.nb-more{display:none!important}}',
      D + F + '.js-product-images{position:static!important}' + F + '.js-product-slider{overflow:visible!important}',
      F + '.js-product-slider>.swiper-wrapper{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;transform:none!important;height:auto!important}',
      F + '.js-product-slider .swiper-slide{width:auto!important;margin:0!important;order:2}' + F + '.js-product-slider .swiper-slide.nb-main{order:1;grid-column:1/-1}',
      F + '.js-product-slider .swiper-slide:not(.nb-main) .product-slide-link{padding-bottom:117%!important}',
      // Los videos son verticales (reel): se ven enteros, a media columna, nunca estirados a todo el ancho
      F + '.nb-vid{padding-bottom:177.78%!important}' + F + '.js-product-slider .swiper-slide.nb-solo{grid-column:1/-1}' + F + '.nb-solo .nb-vid{width:min(50%,380px);padding-bottom:min(88.89%,675.6px)!important;margin:0 auto}',
      F + '.js-product-slider .swiper-slide.nb-pair .product-slide-link{height:100%!important;padding-bottom:0!important}' + F + '.js-product-slider .swiper-slide.nb-pair.nb-ent .product-slide-link img{object-fit:contain!important}',
      F + '.js-product-slider .swiper-slide:not(.nb-main) .product-slide-link img{object-fit:cover!important;width:100%!important;height:100%!important;max-width:none!important}',
      F + '.js-product-slider .swiper-slide.nb-odd{grid-column:1/-1}' + F + '.js-product-slider .swiper-slide.nb-odd .product-slide-link{padding-bottom:100%!important}',
      F + '.js-product-slider-pagination{display:none!important}' + F + '.js-product-info{position:sticky;top:var(--nb-top,24px)}}', F + '.js-product-info{gap:0!important;row-gap:0!important}',
      '.nb-reel{width:min(94vw,49.5vh);max-height:none!important}.nb-reel video{display:block}',
      M + F + '.js-product-slider .swiper-slide:has(.nb-vid){height:auto!important;align-self:stretch}' + F + '.nb-vid{height:100%;min-height:86vw}' + F + '.js-product-slider{overflow:hidden}}',
      /* datos y precio */
      F + '.breadcrumbs{font-size:14px;color:#555}' + F + '.product-sold-count{font-size:15px;color:#555;opacity:1}',
      F + '.product-name{font-size:32px!important;line-height:1.18!important;font-weight:600!important;color:#121212;margin:4px 0 8px!important;letter-spacing:0}',
      F + '.tw-rv-mini{font-size:16px;margin:0 0 10px}' + F + '.tw-rv-mini *{color:#121212}',
      F + '.product-price-display{font-size:32px!important;line-height:1.1!important;font-weight:700!important;color:#121212!important}',
      I + '.payment-discount-price-product-container{font-size:18px;color:#121212!important;margin-top:4px}' + I + '.payment-discount-price-product-container *{font-size:18px!important;color:#121212!important}' + I + '.payment-discount-price-product{font-weight:700!important}',
      I + '.payment-discount-price-product-container[data-off]:after{content:" (" attr(data-off) " OFF)";font-size:18px}' + F + '.nb-hide{display:none!important}',
      I + '.free-shipping-message,' + I + '.free-shipping-message *{color:#121212;font-size:16px}',
      F + '.product-price-without-taxes,' + F + '.product-price-without-taxes *{font-size:14px!important;color:#555!important}',
      F + '.js-product-payments-container,' + F + '.js-product-payments-container *{color:#121212!important;font-size:16px}' + F + '.js-product-payments-container{margin-top:6px}',
      /* color y talle */
      F + '.nb-pick{margin:22px 0 0;color:#121212}' + F + '.nb-pick-t{font-size:16px;margin:0 0 10px;color:#555}' + F + '.nb-pick-t b{color:#121212;font-weight:700}',
      F + '.nb-pick-r{display:flex;flex-wrap:wrap;gap:10px;margin:0 0 22px}' + F + '.nb-pick-r.c{gap:16px;padding-left:4px}',
      F + '.nb-pick button{font:600 17px Barlow,Arial,sans-serif;color:#121212;cursor:pointer}',
      F + '.nb-sw{width:44px;height:44px;border:0;border-radius:4px;box-shadow:0 0 0 1px #a5a5ab}' + F + '.nb-sw[aria-pressed=true]{box-shadow:0 0 0 2px #fff,0 0 0 4px #121212}',
      F + '.nb-op{min-width:60px;height:48px;padding:0 14px;border:1px solid #121212;border-radius:4px;background:#fff}' + F + '.nb-op[aria-pressed=true]{background:#121212!important;color:#fff!important}',
      F + '.nb-op:disabled{border:1px dashed #a5a5ab;color:#6b6b70!important;text-decoration:line-through;cursor:default}',
      F + '.nb-pick button:focus-visible{outline:3px solid #2f6fdb;outline-offset:3px}',
      F + '.nb-need .nb-op:not(:disabled){border-color:#b3261e;box-shadow:0 0 0 1px #b3261e}',
      F + '.nb-out{font-size:15px;margin:-12px 0 20px}' + F + '.nb-pick .nb-out button{border:0;background:none;padding:8px 4px;margin:-8px 0;font-size:15px;font-weight:600;text-decoration:underline;text-underline-offset:3px}',
      F + '.tw-size-tools{margin:-6px 0 6px;gap:10px}' + F + '.tw-size-tools .tw-link{font-size:16px;font-weight:500;padding:12px 10px;text-underline-offset:4px}',
      F + '.tw-fit-link{order:-1;border:0;border-radius:4px;background:#e9e9ee;min-height:46px;padding:0 18px;font-size:16px;gap:8px}' + F + '.tw-fit-link svg{width:22px;height:22px}' + F + '.tw-fit-link:hover{background:#dcdce3}',
      F + 'form.js-product-form .js-product-variants .btn-variant{min-width:52px;min-height:46px}',
      /* cantidad */
      F + '.tw-bundle{border:0;padding:0;gap:8px;margin:18px 0 0;background:none}',
      F + '.tw-bd-opt{border:1px solid #a5a5ab;border-radius:6px;padding:13px 16px;background:#fff}' + F + '.tw-bd-opt.on{background:#fff!important;border:2px solid #121212!important;padding:12px 15px}',
      F + '.tw-bd-radio{width:20px;height:20px;border-color:#6b6b70}' + F + '.tw-bd-opt.on .tw-bd-radio{border:6px solid #121212}',
      F + '.tw-bd-name{font-size:16px}' + F + '.tw-bd-sub{font-size:15px;font-weight:400;opacity:1}' + F + '.tw-bd-pct:not(.tw-bd-fl){background:#121212;color:#fff;font-size:12px}',
      F + '.tw-bd-flsub,' + F + '.tw-flp-t{color:#121212!important}' + F + '.tw-flp-mini{background:#e9e9ee!important;border:0!important;border-radius:6px!important;margin:14px 0 0!important}' + F + '.tw-flp-i,' + F + '.tw-bd-fl{background:#121212!important;color:#fff!important}' + F + '.tw-flp-n{font-size:14px}',
      F + '.tw-bd-tag,' + F + '.tw-bd-ship{background:#e9e9ee!important;color:#121212!important;border:0!important}',
      F + '.tw-bd-hdr,' + F + '.tw-bd-row[data-k="0"]{display:none!important}' + F + '.tw-bd-vars.one{display:none!important}',
      F + '.tw-bd-row{grid-template-columns:78px repeat(auto-fit,minmax(90px,1fr))!important}' + F + '.tw-bd-n{white-space:nowrap;font-weight:600;font-size:15px;opacity:1;color:#121212;width:auto;background:none}' + F + '.tw-bd-n:before{content:"Prenda "}' + F + '.tw-bd-row select{min-height:44px;font-size:16px;border-radius:4px;border-color:#8a8a90;color:#121212}',
      F + '.tw-bd-err{color:#b3261e;font-weight:600;font-size:15px}',
      F + '.product-actions{margin-top:14px}' + F + '.js-addtocart.btn{min-height:56px;height:auto;border-radius:4px!important;background:#121212;border-color:#121212;color:#fff;font-size:18px!important;font-weight:600!important;text-transform:none;letter-spacing:0;white-space:normal}',
      F + '.tw-wish-btn{border:0!important;box-shadow:none!important;background:none!important;color:#121212!important;font-weight:500;font-size:16px;min-height:44px}',
      F + '.tw-xchg{font-size:16px;text-align:left;opacity:1;margin-top:4px;text-wrap:balance}' + F + '.tw-restock-btn{border-radius:4px;min-height:48px}',
      F + '.product-shipping-wrapper{width:100%;max-width:none;border-top:1px solid #dcdce2;padding:18px 0 0;margin:18px 0 0}' + F + '.product-shipping-calculator{max-width:none;width:100%}',
      /* descripción */
      F + '.product-info-description{margin-top:0;padding:0;border:0}' + I + '.product-content{padding-bottom:20px;margin-bottom:0}' + F + '.nb-acc{border-top:1px solid #dcdce2}' + F + '.nb-acc:last-of-type{border-bottom:1px solid #dcdce2}',
      F + '.nb-acc summary{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:15px 0;min-height:44px;font-size:17px;font-weight:600;cursor:pointer;list-style:none;color:#121212}' + F + '.nb-acc summary::-webkit-details-marker{display:none}',
      F + '.nb-acc summary:after{content:"";flex:none;width:9px;height:9px;margin-right:5px;border:solid #121212;border-width:0 2px 2px 0;transform:rotate(45deg);transition:transform .15s}' + F + '.nb-acc[open] summary:after{transform:rotate(-135deg)}',
      F + '.nb-acc-b{padding:0 0 18px;font-size:16px;line-height:1.5}' + F + '.nb-acc-b p,' + F + '.nb-acc-b li{font-size:16px!important;line-height:1.5!important}' + F + '.nb-acc-b>:first-child{margin-top:0!important}' + F + '.nb-acc-b h3,' + F + '.nb-acc-b h4{font-size:16px!important;font-weight:700;margin:14px 0 6px!important}',
      F + '.nb-dup{position:absolute!important;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);margin:0!important}',
      F + '.nb-dup+*{margin-top:0!important}',
      /* opiniones y cierre, a todo el ancho */
      F + '.nb-below{margin-top:72px}' + F + '.nb-below .tw-rv{margin:0;padding:0}' + F + '.nb-below .tw-rv h4{font-size:32px;font-weight:500;line-height:1.2}',
      F + '.nb-below .tw-rv-sum{border:0;background:#f3f2f2;border-radius:6px}' + F + '.nb-below .tw-rv-item{border:0;border-top:1px solid #121212;border-radius:0;padding:14px 0 0;background:none}' + F + '.nb-below .tw-rv-body{font-size:17px}' + F + '.nb-below .tw-rv-date{margin-left:0;opacity:1;color:#555}' + F + '.nb-below .tw-rv-ver{color:#1b6b3a;font-size:13px}' + F + '.nb-below .tw-btn{border-radius:4px}',
      D + F + '.nb-below .tw-rv-list{grid-template-columns:repeat(3,minmax(0,1fr));gap:28px}}',
      F + '.nb-below .product-purchase-info{display:flex!important;flex-direction:row!important;flex-wrap:wrap;gap:16px 48px;margin-top:36px;width:100%}',
      M + F + '.product-name{font-size:26px!important}' + F + '.nb-below{margin-top:44px}' + F + '.nb-below .tw-rv h4{font-size:26px}}',
      '@media (prefers-reduced-motion:reduce){' + F + '.nb-acc summary:after{transition:none}}'
    ].join('\n');
  };

  NB.styles = function (doc) {
    if (doc.getElementById('nb-skin-css')) return;
    var l = doc.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600;700&display=swap';
    var s = doc.createElement('style'); s.id = 'nb-skin-css'; s.textContent = NB.css();
    doc.head.appendChild(l); doc.head.appendChild(s);
  };

  // Color y talle con botones para la primera prenda. widget.js lo llama cada vez que dibuja "Llevá 1/2/3".
  // api: {box, opts:[{name, values}], vals, sizeIdx, variants, total, set(idx, valor)}
  var pick = null, lastApi = null;
  NB.drop = function () { if (pick) pick.remove(); pick = lastApi = null; }; // si el diseño se cae, no deja botones sueltos
  NB.picker = function (tools, api) {
    X = tools; lastApi = api;
    var doc = api.box.ownerDocument, act = doc.activeElement;
    var focusKey = pick && act && pick.contains(act) ? act.getAttribute('data-k') : null;
    if (!pick) { pick = X.el('div', { 'class': 'nb-pick' }); api.box.parentNode.insertBefore(pick, api.box); }
    pick.innerHTML = '';
    if (api.box.querySelector('.tw-bd-vars')) api.box.querySelector('.tw-bd-vars').classList.toggle('one', api.box.querySelectorAll('.tw-bd-row[data-k]').length < 2);
    var order = api.opts.map(function (o, i) { return i; }).sort(function (a, b) { return (a === api.sizeIdx) - (b === api.sizeIdx); });
    order.forEach(function (i) {
      var o = api.opts[i], isColor = /color/i.test(o.name), isSize = i === api.sizeIdx, val = api.vals[i];
      var st = NB.optionState(api.variants, api.vals, i, isSize ? NB.sortSizes(o.values) : o.values, !isSize);
      var t = X.el('div', { 'class': 'nb-pick-t', id: 'nb-o' + i });
      t.appendChild(doc.createTextNode(o.name + ': ')); t.appendChild(X.el('b', { text: val || 'elegí el tuyo' }));
      var row = X.el('div', { 'class': 'nb-pick-r' + (isColor ? ' c' : ''), role: 'group', 'aria-labelledby': 'nb-o' + i });
      st.forEach(function (s) {
        var a = { type: 'button', 'data-k': i + ':' + s.value, 'aria-pressed': s.selected ? 'true' : 'false', 'class': isColor ? 'nb-sw' : 'nb-op' };
        if (isColor || s.soldOut) a['aria-label'] = s.value + (s.soldOut ? ', agotado' : '');
        if (isColor) a.title = s.value;
        var b = X.el('button', a);
        if (isColor) b.style.background = swatch(s.value); else b.textContent = s.value;
        // Un color agotado se puede mirar igual: así se llega al aviso de reposición
        if (s.soldOut && !isColor) b.disabled = true;
        b.addEventListener('click', function () { choose(i, s.value); });
        row.appendChild(b);
      });
      pick.appendChild(t);
      if (isSize || isColor || o.values.length > 1) pick.appendChild(row); // con un solo valor ("Liso") alcanza con el texto
      if (isSize) soldOut(st.filter(function (s) { return s.soldOut; }).map(function (s) { return s.value; }), i);
    });
    if (focusKey) { var f = X.$$('button', pick).filter(function (b) { return b.getAttribute('data-k') === focusKey; })[0]; if (f) f.focus(); }
    keepBuyable(); label(); mainPhoto();
  };
  NB.needSize = function () { if (pick) { pick.classList.add('nb-need'); pick.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' }); } };

  function swatch(name) {
    var fix = SWATCH[plain(name)]; if (fix) return fix;
    var b = X.$$('.js-variant-button', X.form()).filter(function (n) { return n.getAttribute('data-option') === name; })[0], c = b && b.querySelector('[style*="background"]');
    return (c && c.style.background) || '#e9e9ee';
  }
  function choose(i, value) {
    var a = lastApi, vals = a.vals.slice(); vals[i] = value;
    if (pick) pick.classList.remove('nb-need');
    // Si el talle elegido no está en el color nuevo, vuelve a quedar sin elegir
    if (i !== a.sizeIdx && a.sizeIdx > -1 && vals[a.sizeIdx]) {
      var s = NB.optionState(a.variants, vals, a.sizeIdx, [vals[a.sizeIdx]])[0];
      if (s.soldOut) { var sz = a.opts[a.sizeIdx].values, free = NB.optionState(a.variants, vals, a.sizeIdx, sz).filter(function (x) { return !x.soldOut; })[0]; vals[a.sizeIdx] = a.noDef || !free ? '' : free.value; }
    }
    a.set(vals);
  }
  function nativeSelects() { return X.$$(X.C.selectors.variantSelects, X.form()); }
  function setNative(i, value) { var s = nativeSelects()[i]; if (s && s.value !== value) { s.value = value; s.dispatchEvent(new Event('change', { bubbles: true })); } }
  // Mientras no eligió talle, el tema tiene uno puesto: si justo está agotado mostraría "Sin stock"
  function keepBuyable() {
    var a = lastApi; if (a.sizeIdx < 0 || a.vals[a.sizeIdx]) return;
    var s = nativeSelects()[a.sizeIdx], free = NB.optionState(a.variants, a.vals, a.sizeIdx, a.opts[a.sizeIdx].values).filter(function (x) { return !x.soldOut; });
    if (s && free.length && !free.some(function (x) { return x.value === s.value; })) setNative(a.sizeIdx, free[0].value);
  }
  function soldOut(list, i) {
    if (!list.length) return;
    var a = lastApi, color = a.opts.map(function (o, j) { return j !== i && a.vals[j] ? a.vals[j] : ''; }).filter(Boolean).join(' / ');
    var box = X.el('div', { 'class': 'nb-out' }), on = X.C.restock && X.C.restock.enabled;
    var link = function (s, text) { return X.el('button', { type: 'button', text: text, 'aria-label': 'Avisame cuando vuelva el talle ' + s, onclick: function () { notify(i, s); } }); };
    box.appendChild(document.createTextNode((list.length > 1 ? 'Agotados' : list[0] + ' agotado') + (color ? ' en ' + color : '') + (list.length > 1 ? ': ' : '. ')));
    if (list.length === 1) { if (on) box.appendChild(link(list[0], 'Avisame cuando vuelva')); }
    else if (on) { list.forEach(function (s, k) { if (k) box.appendChild(document.createTextNode(', ')); box.appendChild(link(s, s)); }); box.appendChild(document.createTextNode('. Tocá el talle y te avisamos cuando vuelva.')); }
    else box.appendChild(document.createTextNode(list.join(', ')));
    pick.appendChild(box);
  }
  // Abre el aviso de reposición del talle agotado sin cambiar lo que la persona tenía elegido
  function notify(i, size) {
    var s = nativeSelects()[i], b = X.$('.tw-restock-btn'); if (!s || !b) return;
    var before = s.value;
    setNative(i, size);
    setTimeout(function () { b.click(); setNative(i, before); }, 150);
  }
  // "Agregar al carrito · $ 70.476,00": el tema reescribe el botón cuando cambia la variante
  function label() {
    var b = X.button(); if (!b || !lastApi || b.disabled || b.classList.contains('disabled')) return;
    var base = b.getAttribute('data-add-to-cart-label') || 'Agregar al carrito', isIn = b.tagName === 'INPUT', now = (isIn ? b.value : b.textContent).trim();
    if (now !== base && now.indexOf(base + ' · ') !== 0) return;
    var want = base + ' · ' + lastApi.total;
    if (now !== want) { if (isIn) b.value = want; else b.textContent = want; }
  }
  function slides() { return X.$$('.js-product-slider > .swiper-wrapper > .swiper-slide'); }
  var allPhotos = false, moreBtn = null, firstPick = null; // firstPick: color con que abrió la ficha
  function mainPhoto() {
    var list = slides(); if (!list.length) return;
    var v = lastApi && lastApi.variants.filter(function (x) { return lastApi.opts.every(function (o, j) { return j === lastApi.sizeIdx || !lastApi.vals[j] || String(x['option' + j]) === String(lastApi.vals[j]); }); })[0];
    var face = list.filter(function (s) { return s.classList.contains('nb-face'); })[0], now = lastApi ? lastApi.vals.filter(function (x, j) { return j !== lastApi.sizeIdx; }).join('|') : '';
    if (lastApi && firstPick === null) firstPick = now;
    // La foto con cara abre la ficha; al elegir otro color manda la foto de ese color, la nítida si la hay
    // Una portada elegida en el panel abre la ficha aunque ese color tenga foto propia
    var opens = firstPick === null || now === firstPick;
    var pc = face && now && !(opens && NB.ownCover && NB.ownCover(X.productId())) && NB.face(X.productId(), X.api || '', now), pd = face && NB.face(X.productId(), X.api || ''), pf = pc || pd, fi = face && face.querySelector('img');
    if (fi && pf && fi.getAttribute('src') !== pf.src) { fi.srcset = pf.srcset; fi.src = pf.src; }
    var m = face && (pc || firstPick === null || now === firstPick) ? face : v && v.image && list.filter(function (s) { return s.getAttribute('data-image') === String(v.image); })[0] || list[0];
    list.forEach(function (s) { s.classList.toggle('nb-main', s === m); s.classList.remove('nb-odd', 'nb-pair', 'nb-solo', 'nb-ent'); });
    // La grande ocupa media pantalla: que el navegador no elija la versión chica
    var mi = m && m.querySelector('img'); if (mi && matchMedia(DESK).matches) mi.sizes = '960px';
    var vid = list.filter(function (s) { return s.querySelector('.nb-vid'); })[0];
    var rest = list.filter(function (s) { return s !== m && s !== vid; });
    // Con muchas fotos (una por color) la grilla muestra la principal y 4 más, y el resto con un botón
    var cut = rest.length > 6 && !allPhotos;
    rest.forEach(function (s, i) { s.classList.toggle('nb-more', cut && i > 3); });
    if (cut) rest = rest.slice(0, 4);
    if (moreBtn) { moreBtn.textContent = 'Ver las ' + (list.length - (vid ? 1 : 0)) + ' fotos'; moreBtn.classList.toggle('nb-hide', !cut); }
    var last = rest.length % 2 ? rest[rest.length - 1] : null; // sin huecos en la última fila
    if (vid) { vid.classList.add(last ? 'nb-pair' : 'nb-solo'); if (last) pair(last); } else if (last) last.classList.add('nb-odd');
  }
  // Foto al lado del video: las cuadradas de fondo blanco se ven enteras; las verticales llenan el alto
  function pair(s) {
    s.classList.add('nb-pair');
    var i = s.querySelector('img'); if (!i) return;
    var f = function () { if (s.classList.contains('nb-pair')) s.classList.toggle('nb-ent', i.naturalWidth > i.naturalHeight * .8); };
    if (i.naturalWidth > 1) f(); i.addEventListener('load', f, { once: true });
  }
  function gallery(undo) {
    var sl = X.$('.js-product-slider'), wrap = sl && sl.querySelector('.swiper-wrapper'); if (!wrap) return;
    var ph = NB.face && NB.face(X.productId(), X.api || '');
    if (ph && !wrap.querySelector('.nb-face')) {
      var fs = X.el('div', { 'class': 'swiper-slide slider-slide nb-face' }, [X.el('img', { src: ph.src, srcset: ph.srcset, sizes: matchMedia(DESK).matches ? '640px' : '92vw', alt: (X.$('h1') || {}).textContent || '' })]);
      wrap.insertBefore(fs, wrap.firstChild); undo.push(function () { fs.remove(); }); firstPick = null;
    }
    var rc = X.C.reels || {}, it = rc.enabled && (rc.items || []).filter(function (r) { return r && r.video && String(r.productId) === X.productId(); })[0];
    if (it && !wrap.querySelector('.nb-vid')) {
      var box = X.el('div', { 'class': 'nb-vid' }), b = X.el('button', { type: 'button', 'aria-label': 'Ver el video del producto' });
      if (it.poster) b.appendChild(X.el('img', { src: it.poster, alt: '', loading: 'lazy' }));
      b.appendChild(X.el('span', { html: PLAY })); box.appendChild(b);
      b.addEventListener('click', function () {
        var v = X.el('video', { src: it.video, controls: '', playsinline: '' });
        if (it.poster) v.poster = it.poster;
        // En el celular se abre a pantalla completa, como un reel
        if (!matchMedia(DESK).matches && X.modal) X.modal(X.el('div', { 'class': 'tw-reel-full nb-reel' }, [v]), { cls: 'reel', ovCls: 'tw-ov-reel', onClose: function () { v.pause(); v.removeAttribute('src'); } });
        else { box.innerHTML = ''; box.appendChild(v); }
        var p = v.play(); if (p && p.catch) p.catch(function () {});
        X.emit('reel_click', { product: X.productId(), from: 'ficha' });
      });
      var s = X.el('div', { 'class': 'swiper-slide slider-slide' }, [box]);
      wrap.appendChild(s); undo.push(function () { s.remove(); });
    }
    var mq = matchMedia(DESK), tries = 0;
    function fit() {
      var sw = sl.swiper;
      if (!sw) { if (tries++ < 20) setTimeout(fit, 250); return; }
      sw.allowTouchMove = !mq.matches;
      sw.params.slidesPerView = mq.matches ? 1 : 1.08; sw.params.spaceBetween = mq.matches ? 0 : 6;
      sw.update();
    }
    moreBtn = X.el('button', { type: 'button', 'class': 'nb-photos nb-hide', onclick: function () { allPhotos = true; mainPhoto(); } });
    sl.parentNode.insertBefore(moreBtn, sl.nextSibling); undo.push(function () { moreBtn.remove(); moreBtn = null; });
    loadPhotos(); fit(); if (mq.addEventListener) mq.addEventListener('change', fit);
    mainPhoto();
  }
  // Las fotos que no son la primera esperan a que se deslice la galería: en la grilla se ven todas, así que se cargan
  function loadPhotos() {
    slides().forEach(function (s) {
      var im = s.querySelector('img[data-srcset],img[data-src]'); if (!im) return;
      if (im.getAttribute('data-srcset')) im.srcset = im.getAttribute('data-srcset');
      if (im.getAttribute('data-src')) im.src = im.getAttribute('data-src');
      im.sizes = matchMedia(DESK).matches ? '380px' : '92vw';
      im.classList.remove('lazyload', 'lazyloading', 'swiper-lazy'); im.classList.add('lazyloaded');
      X.$$('.placeholder', s).forEach(function (p) { p.classList.add('nb-hide'); });
    });
  }
  // "$59.904,60 con transferencia (15% OFF)" en una línea, en lugar de repetir el descuento más abajo
  function transferOff(undo) {
    var line = X.$('.js-product-info .js-product-discount-container'), price = X.$('.js-product-info .js-payment-discount-price-product-container');
    var m = line && line.textContent.match(/(\d{1,2})\s?%/);
    if (!m || !price || !price.offsetHeight) return;
    price.setAttribute('data-off', m[1] + '%'); line.classList.add('nb-hide');
    undo.push(function () { price.removeAttribute('data-off'); line.classList.remove('nb-hide'); });
  }
  // La columna de compra acompaña al bajar. Si es más alta que la pantalla, se pega cuando se ve su final.
  function stickyInfo() {
    var info = X.$('.js-product-info'); if (!info) return;
    function fit() {
      var top = X.headerBottom() + 16, room = innerHeight - X.barsHeight() - 16, h = info.offsetHeight;
      info.style.setProperty('--nb-top', Math.round(h <= room - top ? top : room - h) + 'px');
    }
    fit(); addEventListener('resize', fit);
    if ('ResizeObserver' in window) new ResizeObserver(fit).observe(info); else setTimeout(fit, 1500);
  }
  NB.product = function (tools, undo) {
    X = tools;
    undo.push(NB.drop);
    var cols = X.$('.product-columns'), form = X.form();
    if (!cols || !form) throw new Error('la ficha no tiene la estructura esperada');
    var move = function (node, place) {
      var p = node.parentNode, n = node.nextSibling;
      undo.push(function () { p.insertBefore(node, n && n.parentNode === p ? n : null); }); place(node);
    };
    gallery(undo);
    var tool = X.$('.tw-size-tools');
    if (tool && pick) move(tool, function (n) { pick.parentNode.insertBefore(n, pick.nextSibling); });
    var fb = tool && tool.querySelector('.tw-fit-link');
    if (fb) { var old = fb.innerHTML; fb.innerHTML = RULER + '<span>¿Qué talle soy?</span>'; undo.push(function () { fb.innerHTML = old; }); }
    var d = X.$$('.js-product-description').filter(function (n) { return !n.closest(X.C.selectors.card); })[0];
    if (d) { var html = d.innerHTML; undo.push(function () { d.innerHTML = html; }); NB.accordion(d); }
    var below = X.el('div', { 'class': 'nb-below' });
    cols.parentNode.insertBefore(below, cols.nextSibling); undo.push(function () { below.remove(); });
    var rv = X.$('.tw-rv'), info = X.$('.js-product-info .product-purchase-info');
    // Las opiniones llegan del servidor después: se bajan cuando aparecen
    if (rv) move(rv, function (n) { below.appendChild(n); });
    else {
      var mo = new MutationObserver(function () { var n = X.$('.js-product-info .tw-rv'); if (n) { mo.disconnect(); below.insertBefore(n, below.firstChild); } });
      mo.observe(X.$('.js-product-info'), { childList: true, subtree: true }); undo.push(function () { mo.disconnect(); });
    }
    transferOff(undo);
    if (info) move(info, function (n) { below.appendChild(n); });
    stickyInfo();
    if (lastApi) { label(); var iv = setInterval(label, 500); undo.push(function () { clearInterval(iv); }); }
  };
  return NB;
});
