/*!
 * NubeBoost widgets v2 — widgets propios para Tiendanube
 * Popups (ruleta, raspa y gana, cupón) con cupones únicos · A/B · Countdown · Barra de compra
 * Stock bajo · Avisame cuando vuelva · Visitantes en vivo · Compras recientes · Tabla de talles
 * Pestañas · Tags · Favoritos · Antes/después · Carrusel de media · 360° · Reels · WhatsApp
 */
(function () {
  'use strict';

  /* ================================================================== */
  /* Configuración por defecto                                           */
  /* ================================================================== */
  var DEFAULTS = {
    style: {
      mode: 'auto',               // 'auto' = copia tipografía y botones de la tienda | 'custom'
      primary: '#111111',
      primaryText: '#ffffff',
      accent: '#e63946',
      radius: '12px',
      font: 'inherit'
    },
    selectors: {
      productForm: 'form.js-product-form, form[data-store^="product-form"]',
      addToCart: '.js-addtocart:not(.js-addtocart-placeholder), [data-store^="product-buy-button"], [type="submit"]',
      productName: '.js-product-name, h1',
      productPrice: '.js-price-display',
      productDescription: '.js-product-description, .product-description, [data-store^="product-description"]',
      variantSelects: '.js-variation-option, select[name^="variation"]',
      card: '.js-item-product',
      cardImage: '.product-item-image-container, .js-product-item-image-container-private, .item-image',
      cardName: '.js-item-name, .item-name',
      cardPrice: '.js-price-display',
      cardComparePrice: '.js-compare-price-display',
      cardLink: 'a.product-item-link, a'
    },

    countdown: {
      enabled: true, mode: 'evergreen', endDate: '', minutes: 30,
      text: '🔥 Oferta por tiempo limitado — termina en {timer}',
      expiredText: '', position: 'top', background: '#111111', color: '#ffffff', dismissible: true, link: ''
    },

    stickyCart: { enabled: true, buttonText: 'Agregar al carrito', showOnMobile: true, showOnDesktop: true },

    popup: {
      enabled: true,
      mode: 'scratch',               // 'scratch' | 'wheel' | 'coupon'
      trigger: 'delay', delaySeconds: 8, scrollPercent: 50, showEveryDays: 3,
      title: '¡Raspá y ganá!',
      subtitle: 'Dejanos tu email y descubrí tu descuento.',
      buttonText: 'Quiero participar',
      askName: false, askPhone: false,
      privacyText: 'Te enviaremos novedades. Podés darte de baja cuando quieras.',
      image: '',
      launcher: true, launcherText: '¡Raspá y ganá!',
      cardHint: '', cardHintButton: 'Raspá y ganá',
      prizes: [
        { label: '10% OFF', type: 'percentage', value: 10, weight: 50, color: '#e63946', code: '' },
        { label: '15% OFF', type: 'percentage', value: 15, weight: 25, color: '#1d3557', code: '' },
        { label: 'Envío gratis', type: 'shipping', value: 0, weight: 15, color: '#2a9d8f', code: '' },
        { label: '20% OFF', type: 'percentage', value: 20, weight: 10, color: '#f4a261', code: '' }
      ],
      coupon: { auto: true, prefix: 'REGALO', days: 7, minPrice: 0, firstPurchase: false, combine: false },
      ab: { enabled: false, split: 50, mode: 'wheel', title: '¡Girá la ruleta!', subtitle: 'Probá suerte y llevate un descuento.', buttonText: 'Girar' }
    },

    lowStock: { enabled: true, threshold: 5, text: '⚡ ¡Últimas {stock} unidades!', textOne: '⚡ ¡Queda solo 1 unidad!' },

    liveViewers: { enabled: true, min: 3, text: '🔥 {n} personas están viendo este producto' },

    recentSales: { enabled: true, firstDelaySeconds: 12, intervalSeconds: 25, displaySeconds: 6, maxPerVisit: 4, position: 'left' },

    restock: {
      enabled: true, buttonText: '🔔 Avisame cuando vuelva', title: 'Te avisamos cuando vuelva',
      subtitle: 'Dejanos tus datos y te escribimos apenas haya stock de {product}.',
      channels: 'both', submitText: 'Avisarme', successText: '¡Listo! Te vamos a avisar apenas vuelva.'
    },

    sizeChart: {
      enabled: true, linkText: '📏 Ver tabla de talles', defaultChart: '',
      byProductId: {}, byKeyword: [],
      charts: {}
    },

    tabs: {
      enabled: false, includeDescription: true, descriptionTitle: 'Descripción',
      items: [
        { title: 'Envíos', content: 'Enviamos a todo el país. Despachamos en 24 hs hábiles.' },
        { title: 'Cambios y devoluciones', content: 'Tenés 30 días para cambiar tu producto.' }
      ]
    },

    badges: {
      enabled: false, autoDiscount: true, discountText: '-{pct}%', discountBg: '#e63946', discountColor: '#ffffff',
      rules: [ { text: 'Nuevo', match: 'keyword', value: 'nuevo', bg: '#111111', color: '#ffffff' } ]
    },

    wishlist: { enabled: false, onCards: true, onProduct: true, buttonText: 'Agregar a favoritos', title: 'Mis favoritos', position: 'right' },

    reviews: { enabled: false, title: 'Opiniones de clientes', underTitle: true, onCards: true, perPage: 6, allowWrite: true, writeText: 'Escribir una opinión',
      emptyText: 'Todavía no hay opiniones de este producto. ¡Contanos qué te pareció!', thanksText: '¡Gracias! Vamos a publicar tu opinión cuando la revisemos.' },

    beforeAfter: { enabled: false, title: 'Antes y después', items: [] },   // {match, value, before, after}
    media: { enabled: false, title: 'Mirá cómo queda', items: [] },        // {match, value, urls}
    view360: { enabled: false, buttonText: '🔄 Ver en 360°', items: [] },  // {match, value, urls}
    reels: {
      enabled: false, title: '', position: 'beforeFooter', anchor: '', items: [], // {productId, video}
      cardWidth: 240, mobileWidth: 60, arrows: true, autoplay: false, autoplaySeconds: 4, loop: true,
      buttonText: 'Comprar', buttonBg: '#4f95cf', buttonColor: '#ffffff', showThumb: true,
      installmentsText: 'Hasta 6 cuotas sin interés', installmentsColor: '#3d8bd1',
      transferDiscount: 15, transferText: 'con transferencia', transferColor: '#e53935'
    },

    bundle: {
      enabled: false, scope: 'products', value: '', products: [], // {productId}
      title: '', defaultQty: 1, selectedBg: '#a3d7ff', selectedBorder: '#000000', badgeBg: '#000000', badgeColor: '#ffffff',
      tiers: [
        { qty: 1, pct: 0, label: 'Lleva 1', sub: '', tag: '' },
        { qty: 2, pct: 10, label: 'Lleva 2', sub: 'Ahorrá 10%', tag: 'MÁS VENDIDO' },
        { qty: 3, pct: 15, label: 'Lleva 3', sub: 'Ahorrá 15%', tag: '' }
      ],
      applyDiscount: false, discountText: 'Promo por cantidad'
    },

    convBoost: {
      enabled: false, descHeadings: true, hideWishFab: true, waCompact: true, compactHeader: true, compactCookie: true, shipTag: true,
      shipTagText: '+ envío gratis',
      cookieOnScroll: false, hideLauncherOnSticky: false, noDefaultSize: false, sizePlaceholder: 'Elegí',
      cartUpsell: false, upsellTitle: 'Te faltan {amount} para el envío gratis. Sumá:', homeCats: [],
      tightHome: true, smallHeadings: true, liftCookie: true, textFixes: []
    },

    flash: {
      enabled: false, title: 'Ofertas relámpago', subtitle: 'Precios que cambian todos los días',
      timerText: 'Terminan en', position: 'top', anchor: '', buttonText: 'Ver oferta', pages: ['/ofertas/'],
      onProduct: true, productText: 'Oferta relámpago', cartNote: 'El descuento se aplica solo en el carrito',
      onCards: true, cardText: '⚡ −{pct}%', lowStock: 10, lowStockText: 'Quedan {stock}',
      bg: '#2b201d', color: '#ffffff', accent: '#ff7a45',
      // Solo los usa el servidor (cómo elige y cobra); están acá para que el panel muestre los valores por defecto
      count: 4, minPct: 10, maxPct: 25, hook: true, hookPct: 10, minStock: 6, cooldownDays: 5, minPrice: 0, skipOnSale: true, exclude: [],
      applyDiscount: true, discountText: 'Oferta relámpago'
    },

    // Diseño nuevo de toda la tienda (public/skins.js y skins-tienda.js). Publicado para todos el 25/12/2026. split: % de visitas que lo ven al publicarlo
    skinProduct: {
      enabled: true, audience: 'all', split: 100,
      couponText: '15% OFF en tu primera compra', coupon: 'BIENVENIDOALUPO', couponMore: 'Raspá y ganá', installments: '6 cuotas sin interés', exchange: '30 días',
      // Fotos en public/home, armadas desde los originales de la sesión. pos: qué parte se ve al recortarla
      favs: [
        { t: 'Comprar fajas', url: '/damas/fajas/', img: '/static/home/fajas-1600.webp', pos: '50% 10%' },
        { t: 'Bombachas y corpiños', url: '/search/?q=bombacha+corpi%C3%B1o', img: '/static/home/bombachas-1500.webp', pos: '50% 20%' },
        { t: 'Hombre', url: '/hombre/', img: '/static/home/hombre-boxer-1600.webp', pos: '50% 0' }],
      cats: [
        { t: 'Corpiños', url: '/damas/corpinos/', img: '/static/home/corpinos-1600.webp', pos: '' },
        { t: 'Fajas con pierna', url: '/damas/fajas-con-pierna-y-bermudas/', img: '/static/home/con-pierna-1600.webp', pos: '' },
        { t: 'Bodies modeladores', url: '/damas/bodies-modeladores/', img: '/static/home/bodies-1600.webp', pos: '' }]
    },

    deliveryBar: {
      enabled: false, mode: 'auto', cutoffHour: 13, saturday: false, holidays: [],
      countdownText: 'Comprá dentro de', countdownEnd: 'y te llega', laterText: 'Comprá ahora y te llega',
      fixedText: 'Comprá hoy y te llega', fixedHighlight: '', fixedEnd: '',
      bg: '#000000', color: '#ffffff', accent: '#29abe2', replaceTheme: true
    },

    quickshop: { enabled: false, accent: '#2b201d', soft: '#f7f3f0', line: '#efebe7', pill: '#eaf4fb', pillText: '#2a6f9e' },

    freeShip: {
      enabled: false, threshold: 100000, position: 'bottom',
      text: '¡Estás a {amount} de tener envío gratis! 🚚',
      successText: '¡Genial! Tenés envío gratis 🎉',
      emptyText: '🚚 Envío gratis en compras desde {threshold}',
      bg: '#ffffff', color: '#3a332d', barColor: '#4a9fd8', successColor: '#2e9e5b'
    },

    whatsapp: {
      enabled: true, phone: '', message: '¡Hola! Tengo una consulta.',
      productMessage: '¡Hola! Quiero consultar por {product}: {url}', position: 'right', tooltip: '¿Necesitás ayuda?', bottomOffset: 20
    }
  };

  // El panel carga este archivo solo para leer los valores por defecto
  if (window.TW_EXPORT_DEFAULTS) { window.NB_DEFAULTS = DEFAULTS; return; }
  if (window.__TW_LOADED) return;
  window.__TW_LOADED = true;

  /* ================================================================== */
  /* Utilidades                                                          */
  /* ================================================================== */
  function isObj(v) { return v && typeof v === 'object' && !Array.isArray(v); }
  function merge(base, over) {
    var out = {};
    Object.keys(base).forEach(function (k) { out[k] = base[k]; });
    Object.keys(over || {}).forEach(function (k) {
      if (over[k] === undefined || over[k] === null) return;
      out[k] = isObj(base[k]) && isObj(over[k]) ? merge(base[k], over[k]) : over[k];
    });
    return out;
  }
  // Compatibilidad con la configuración v1 (colors → style)
  var REMOTE = window.TW_REMOTE_CONFIG || {};
  if (REMOTE.colors && !REMOTE.style) REMOTE.style = merge({ mode: 'custom' }, REMOTE.colors);
  var C = merge(merge(DEFAULTS, REMOTE), window.TW_CONFIG || {});
  var SERVER = window.TW_SERVER || null;
  var PREVIEW = !!window.TW_PREVIEW;
  var S = C.selectors;

  // Modo prueba: los widgets en "Solo yo" se ven únicamente en navegadores que abrieron ?nb_test=1
  var TESTER = false;
  try {
    var qm = location.search.match(/[?&]nb_test=([^&]*)/);
    if (qm) {
      if (qm[1] === '0') localStorage.removeItem('tw_tester');
      else {
        localStorage.setItem('tw_tester', '1');
        if (qm[1] === 'reset') Object.keys(localStorage).forEach(function (k) { if (k.indexOf('tw_') === 0 && k !== 'tw_tester' && k !== 'tw_vid') localStorage.removeItem(k); });
      }
    }
    TESTER = localStorage.getItem('tw_tester') === '1';
  } catch (e) {}
  Object.keys(C).forEach(function (k) {
    var w = C[k];
    if (isObj(w) && w.enabled && w.audience === 'test' && !TESTER && !PREVIEW) w.enabled = false;
  });

  function $(sel, root) { try { return (root || document).querySelector(sel); } catch (e) { return null; } }
  function $$(sel, root) { try { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); } catch (e) { return []; } }
  function el(tag, attrs, children) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') setText(n, attrs[k]);
      else if (k === 'html') n.innerHTML = attrs[k];
      else if (k.indexOf('on') === 0) n.addEventListener(k.slice(2), attrs[k]);
      else n.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) {
      if (!c) return;
      if (typeof c !== 'string') n.appendChild(c);
      else if (hasEmoji(c)) n.appendChild(setText(document.createElement('span'), c));
      else n.appendChild(document.createTextNode(c));
    });
    return n;
  }
  var store = {
    get: function (k) { try { return JSON.parse(localStorage.getItem('tw_' + k)); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem('tw_' + k, JSON.stringify(v)); } catch (e) {} }
  };
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  /* ---------- íconos ---------- */
  // Los textos del panel pueden traer emojis: en la tienda se dibujan como SVG de línea, del color del texto.
  // Un emoji sin ícono equivalente no se muestra. ★ ✓ ✕ → son signos de texto y quedan como están.
  var ICON = {
    truck: '<path d="M4.5 16.5H2v-11h12v11M8.5 16.5h7M14 9.5h4.2l3.3 3.4v3.6h-2"/><circle cx="6.5" cy="16.5" r="2"/><circle cx="17.5" cy="16.5" r="2"/>',
    gift: '<path d="M3 8h18v4H3zM4.5 12v9h15v-9M12 8v13M12 8C9 8 6.8 6.9 6.8 5.1 6.8 3.9 7.7 3 8.9 3 10.9 3 12 5.5 12 8zM12 8c3 0 5.2-1.1 5.2-2.9C17.2 3.9 16.3 3 15.1 3 13.1 3 12 5.5 12 8z"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="m8 12.3 2.8 2.8L16 9.5"/>',
    bolt: '<path d="M13 2.5 4.5 13.5H11l-1 8 8.5-11H12z"/>',
    flame: '<path d="M12 3c.6 3.2 5.5 5.3 5.5 10.5a5.5 5.5 0 0 1-11 0c0-2 .9-3.4 2-4.5.2 1.5.9 2.4 1.8 2.7C10 8.5 10.3 5.3 12 3z"/>',
    bell: '<path d="M6 10a6 6 0 0 1 12 0c0 5 2 6.5 2 6.5H4S6 15 6 10zM10 19.5a2.2 2.2 0 0 0 4 0"/>',
    ruler: '<path d="M2 8h20v8H2zM6 8v4M10 8v3M14 8v4M18 8v3"/>',
    swap: '<path d="M4 11a8 8 0 0 1 14-4.5L20.5 9M20.5 4v5h-5M20 13a8 8 0 0 1-14 4.5L3.5 15M3.5 20v-5h5"/>',
    camera: '<path d="M3 7.5h4L8.5 5h7L17 7.5h4v12H3z"/><circle cx="12" cy="13" r="3.5"/>',
    heart: '<path d="M12 20.5S3 15.4 3 9.3A4.8 4.8 0 0 1 12 7a4.8 4.8 0 0 1 9 2.3c0 6.1-9 11.2-9 11.2z"/>',
    tag: '<path d="M3 3.5h8.5l9 9-8 8-9.5-9z"/><circle cx="7.5" cy="8" r="1.2"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5.3l3.5 2"/>',
    star: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z"/>',
    pin: '<path d="M12 21s-7-6.3-7-11.5a7 7 0 0 1 14 0C19 14.7 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    chat: '<path d="M3 4.5h18v12H11l-5 4v-4H3z"/>',
    lock: '<path d="M5 10.5h14v10H5zM8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
    card: '<path d="M2.5 5.5h19v13h-19zM2.5 10h19M6 15h4"/>',
    bag: '<path d="M4.5 8h15l1 13h-17zM8.5 10.5V7a3.5 3.5 0 0 1 7 0v3.5"/>',
    eye: '<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    box: '<path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5zM3.5 7.5 12 12l8.5-4.5M12 12v9"/>'
  };
  var EMOJI = { '🚚': 'truck', '🚛': 'truck', '🎁': 'gift', '🎉': 'check', '🥳': 'check', '✅': 'check', '⚡': 'bolt', '🔥': 'flame', '🔔': 'bell', '📏': 'ruler', '📐': 'ruler', '🔄': 'swap', '🔁': 'swap',
    '📷': 'camera', '📸': 'camera', '💛': 'heart', '❤': 'heart', '🖤': 'heart', '💙': 'heart', '💚': 'heart', '💜': 'heart', '🤍': 'heart', '🏷': 'tag', '💸': 'tag', '⏰': 'clock', '⏳': 'clock', '⏱': 'clock',
    '⭐': 'star', '🌟': 'star', '✨': 'star', '📍': 'pin', '💬': 'chat', '🔒': 'lock', '💳': 'card', '🛒': 'bag', '🛍': 'bag', '👀': 'eye', '📦': 'box' };
  // Emojis enteros (con variantes y uniones), sin los signos de texto
  var EMO = '(?:[\\uD83C-\\uD83E][\\uDC00-\\uDFFF]|[\\u231A\\u231B\\u23E9-\\u23F3\\u2600-\\u2604\\u2607-\\u26FF\\u2702-\\u2712\\u2728\\u274C\\u2753-\\u2757\\u2763\\u2764\\u2B50])[\\uFE0E\\uFE0F\\u200D]*';
  function hasEmoji(t) { return new RegExp(EMO).test(String(t == null ? '' : t)); }
  function ico(name) { return '<svg class="tw-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[name] + '</svg>'; }
  // Recibe HTML ya escapado
  function icoHTML(html) {
    if (!hasEmoji(html)) return html;
    return html.replace(new RegExp(EMO + '\\s?', 'g'), function (m) {
      var k = EMOJI[m.replace(/[\uFE0E\uFE0F\u200D\s]/g, '')];
      return k ? ico(k) + (/\s$/.test(m) ? ' ' : '') : '';
    }).trim();
  }
  function escI(t) { return icoHTML(esc(t)); }
  function setText(n, t) {
    if (hasEmoji(t) && !/^(OPTION|STYLE|SCRIPT|TEXTAREA)$/.test(n.tagName)) n.innerHTML = escI(t); else n.textContent = t;
    return n;
  }
  function nl2br(s) { return esc(s).replace(/\n/g, '<br>'); }
  function isMobile() { return window.matchMedia('(max-width: 767px)').matches; }
  function isHome() { return location.pathname === '/' || location.pathname === ''; }
  function safeUrl(u) { u = String(u || '').trim(); return /^https?:\/\//i.test(u) || u.charAt(0) === '/' ? u : ''; }
  function debounce(fn, ms) { var t; return function () { clearTimeout(t); t = setTimeout(fn, ms); }; }

  /* ---------- métricas ---------- */
  var TRACKED = { pageview: 1, popup_view: 1, popup_close: 1, sticky_add: 1, whatsapp_click: 1, size_chart_open: 1, restock_view: 1, add_to_cart: 1, wishlist_add: 1, reel_click: 1, view360_open: 1, launcher_click: 1, scratch_reveal: 1 , size_missing: 1, upsell_click: 1, home_cat: 1, flash_click: 1, skin_view: 1, size_filter: 1};
  var queue = [];
  function visitorId() {
    var v = null;
    try { v = localStorage.getItem('tw_vid'); } catch (e) {}
    if (!v) { v = Date.now().toString(36) + Math.random().toString(36).slice(2, 10); try { localStorage.setItem('tw_vid', v); } catch (e) {} }
    return v;
  }
  function flush() {
    if (!SERVER || PREVIEW || !queue.length) return;
    var body = JSON.stringify({ s: SERVER.store, v: visitorId(), ev: queue.splice(0, 20) });
    var url = SERVER.api + '/api/e', ok = false;
    try { ok = navigator.sendBeacon && navigator.sendBeacon(url, new Blob([body], { type: 'text/plain' })); } catch (e) {}
    if (!ok) { try { fetch(url, { method: 'POST', body: body, keepalive: true, headers: { 'Content-Type': 'text/plain' } }); } catch (e) {} }
  }
  function track(type, meta) {
    if (!TRACKED[type]) return;
    queue.push(meta ? { t: type, m: meta } : { t: type });
    if (queue.length >= 10) flush();
  }
  setInterval(flush, 4000);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(); });
  window.addEventListener('pagehide', flush);
  function emit(name, detail) {
    track(name, detail && Object.keys(detail).length ? detail : null);
    try { document.dispatchEvent(new CustomEvent('tw:' + name, { detail: detail })); } catch (e) {}
  }
  function postJSON(path, data) {
    if (!SERVER || PREVIEW) return Promise.reject(new Error('sin servidor'));
    var payload = { s: SERVER.store };
    Object.keys(data).forEach(function (k) { payload[k] = data[k]; });
    return fetch(SERVER.api + path, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || 'Error'); return j; }); });
  }
  function getJSON(path) {
    if (!SERVER || PREVIEW) return Promise.reject(new Error('sin servidor'));
    return fetch(SERVER.api + path + (path.indexOf('?') > -1 ? '&' : '?') + 's=' + encodeURIComponent(SERVER.store), { credentials: 'omit' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  }

  /* ---------- datos de la página ---------- */
  function LS() { return window.LS || {}; }
  // El formulario principal del producto (los temas repiten formularios ocultos dentro de cada tarjeta)
  function mainForm() {
    return $$(S.productForm).filter(function (f) { return !f.closest(S.card); })[0] || null;
  }
  function isProductPage() { var ls = LS(); return !!(ls.product && ls.product.id) || !!mainForm(); }
  function mainAddToCart() {
    var f = mainForm();
    return f ? $(S.addToCart, f) : null;
  }
  function productName() {
    var ls = LS();
    if (ls.product && ls.product.name) return String(ls.product.name);
    var h = $$(S.productName).filter(function (n) { return !n.closest(S.card); })[0];
    return h ? h.textContent.trim() : document.title;
  }
  function productId() { var ls = LS(); return ls.product && ls.product.id ? String(ls.product.id) : ''; }
  function productTags() {
    var t = (LS().product || {}).tags;
    if (!t) return [];
    if (typeof t === 'string') t = t.split(',');
    return t.map(function (x) { return String(x).trim().toLowerCase(); }).filter(Boolean);
  }
  function productImage() {
    var m = $('meta[property="og:image"]');
    if (m && m.content) return m.content;
    var img = $$('img').filter(function (i) { return !i.closest(S.card) && i.naturalWidth > 200; })[0];
    return img ? (img.currentSrc || img.src) : '';
  }
  function mainPrice() {
    var p = $$(S.productPrice).filter(function (n) { return !n.closest(S.card); })[0];
    return p ? p.textContent.trim() : '';
  }
  function currentVariant() {
    var vs = LS().variants;
    if (!Array.isArray(vs) || !vs.length) return null;
    if (vs.length === 1) return vs[0];
    var f = mainForm();
    var selects = f ? $$(S.variantSelects, f) : [];
    if (!selects.length) return null;
    var chosen = selects.map(function (s) { return s.value; });
    for (var i = 0; i < vs.length; i++) {
      var v = vs[i], ok = true;
      for (var j = 0; j < chosen.length; j++) {
        var opt = v['option' + j];
        if (opt != null && String(opt) !== String(chosen[j])) { ok = false; break; }
      }
      if (ok) return v;
    }
    return null;
  }
  function variantLabel(v) {
    var parts = [];
    for (var j = 0; j < 3; j++) if (v && v['option' + j] != null && v['option' + j] !== '') parts.push(v['option' + j]);
    return parts.join(' / ');
  }
  function onVariantChange(fn) {
    document.addEventListener('change', function (e) {
      if (e.target && e.target.matches && e.target.matches(S.variantSelects) && !e.target.closest(S.card)) setTimeout(fn, 60);
    });
    document.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('.js-insta-variant, [data-option], .js-variation-btn') && !e.target.closest(S.card)) setTimeout(fn, 120);
    });
  }
  // ¿Aplica una regla {match, value} al producto actual o a una tarjeta?
  function matches(rule, ctx) {
    var v = String(rule.value || '').toLowerCase().trim();
    switch (rule.match) {
      case 'all': return true;
      case 'ids': return v.split(/[\s,]+/).indexOf(String(ctx.id)) > -1;
      case 'tag': return (ctx.tags || []).indexOf(v) > -1;
      case 'keyword': return !!v && String(ctx.name || '').toLowerCase().indexOf(v) > -1;
      default: return false;
    }
  }
  function currentCtx() { return { id: productId(), name: productName(), tags: productTags() }; }

  /* ================================================================== */
  /* Estilo: copia la tienda o usa el personalizado                      */
  /* ================================================================== */
  function rgbToHex(c) {
    var m = String(c).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/);
    if (!m) return null;
    if (m[4] !== undefined && Number(m[4]) < 0.5) return null;
    return '#' + [m[1], m[2], m[3]].map(function (x) { return ('0' + Number(x).toString(16)).slice(-2); }).join('');
  }
  function detectStyle() {
    var out = {};
    try {
      var b = getComputedStyle(document.body);
      out.font = b.fontFamily;
      out.text = rgbToHex(b.color);
      var btn = mainAddToCart() || $('.js-addtocart') || $('.btn-primary') || $('button[type="submit"]');
      if (btn) {
        var s = getComputedStyle(btn);
        var bg = rgbToHex(s.backgroundColor);
        if (bg) { out.primary = bg; out.primaryText = rgbToHex(s.color) || '#ffffff'; }
        var r = parseFloat(s.borderRadius);
        if (!isNaN(r)) out.radius = Math.min(r, 28) + 'px';
      }
    } catch (e) {}
    return out;
  }
  var STYLE = (function () {
    var st = C.style;
    if (st.mode !== 'auto') return st;
    var d = detectStyle();
    if (SERVER && !PREVIEW && d.primary) {
      var last = store.get('style_sent');
      if (!last || Date.now() - last > 86400000) {
        store.set('style_sent', Date.now());
        d.origin = location.origin;
        postJSON('/api/style', { style: d }).catch(function () {});
      }
    }
    return merge(st, { font: d.font || 'inherit', primary: d.primary || st.primary, primaryText: d.primaryText || st.primaryText, radius: d.radius || st.radius });
  })();

  /* ================================================================== */
  /* CSS                                                                 */
  /* ================================================================== */
  function injectCSS() {
    var css = [
      '.tw-root{--tw-p:' + STYLE.primary + ';--tw-pt:' + STYLE.primaryText + ';--tw-a:' + STYLE.accent + ';--tw-r:' + STYLE.radius + ';font-family:' + STYLE.font + ';color:#1d1d1f;box-sizing:border-box;line-height:1.4}',
      '.tw-root *,.tw-root *:before,.tw-root *:after{box-sizing:border-box}',
      '.tw-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;border:0;border-radius:var(--tw-r);background:var(--tw-p);color:var(--tw-pt);font:inherit;font-weight:700;padding:13px 20px;cursor:pointer;transition:opacity .15s,transform .15s;text-decoration:none;line-height:1.2}',
      '.tw-btn:hover{opacity:.9}.tw-btn:active{transform:scale(.98)}.tw-btn[disabled]{opacity:.55;cursor:default}',
      '.tw-btn.ghost{background:transparent;color:inherit;border:1.5px solid currentColor}',
      '.tw-ico{display:inline-block;width:1.35em;height:1.35em;flex:none;vertical-align:-.32em}',
      '.tw-gift .tw-ico,.tw-rvf-done>.tw-ico{width:48px;height:48px;stroke-width:1.2;vertical-align:top}',
      /* countdown */
      '.tw-cd{position:fixed;left:0;right:0;z-index:99990;display:flex;align-items:center;justify-content:center;gap:12px;padding:10px 44px;font-size:14px;font-weight:500;text-align:center}',
      '.tw-cd.top{top:0}.tw-cd.bottom{bottom:0}.tw-cd a{color:inherit;text-decoration:none}',
      '.tw-cd-t{display:inline-flex;gap:4px;font-variant-numeric:tabular-nums;font-weight:700}.tw-cd-t span{background:rgba(255,255,255,.18);border-radius:6px;padding:2px 6px;min-width:28px}',
      '.tw-x{position:absolute;right:12px;top:50%;transform:translateY(-50%);background:none;border:0;color:inherit;font-size:22px;line-height:1;cursor:pointer;opacity:.6;padding:4px}.tw-x:hover{opacity:1}',
      /* sticky */
      '.tw-sticky{position:fixed;left:0;right:0;bottom:0;z-index:99980;background:#fff;box-shadow:0 -4px 20px rgba(0,0,0,.08);padding:10px 16px;display:flex;align-items:center;gap:12px;transform:translateY(110%);transition:transform .25s ease}',
      '.tw-sticky.on{transform:none}.tw-sticky img{width:44px;height:44px;object-fit:cover;border-radius:8px}.tw-sticky-info{flex:1;min-width:0}',
      '.tw-sticky-name{font-weight:600;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tw-sticky-price{font-size:13px;opacity:.75}',
      '@media(min-width:768px){.tw-sticky{padding:12px max(24px,calc((100vw - 1100px)/2))}}',
      /* modal */
      '.tw-ov{position:fixed;inset:0;z-index:99995;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;padding:16px;opacity:0;transition:opacity .2s}.tw-ov.on{opacity:1}',
      '.tw-modal{position:relative;background:#fff;border-radius:calc(var(--tw-r) + 6px);width:100%;max-width:430px;max-height:calc(100vh - 32px);overflow:auto;padding:28px 24px 24px;box-shadow:0 20px 60px rgba(0,0,0,.25);transform:translateY(12px);transition:transform .2s;text-align:center}',
      '.tw-ov.on .tw-modal{transform:none}.tw-modal .tw-x{top:14px;transform:none;color:#333}',
      '.tw-modal.wide{max-width:600px;text-align:left}.tw-modal.media{max-width:720px;padding:16px}',
      '.tw-modal h3{margin:0 0 6px;font-size:23px;line-height:1.2;color:#111;font-family:inherit}.tw-modal p{margin:0 0 16px;font-size:14px;opacity:.8}',
      '.tw-hero{width:calc(100% + 48px);margin:-28px -24px 18px;max-height:180px;object-fit:cover;border-radius:calc(var(--tw-r) + 6px) calc(var(--tw-r) + 6px) 0 0;display:block}',
      '.tw-in{width:100%;padding:12px 14px;border:1px solid #d0d0d5;border-radius:var(--tw-r);font:inherit;font-size:15px;margin-bottom:10px;background:#fff;color:#111}',
      '.tw-in:focus{outline:2px solid var(--tw-p);outline-offset:1px;border-color:transparent}',
      '.tw-err{color:var(--tw-a);font-size:13px;margin:-4px 0 8px;min-height:1em}',
      '.tw-fine{font-size:11px;opacity:.6;margin-top:10px}',
      '.tw-code{display:flex;align-items:center;justify-content:space-between;gap:8px;border:2px dashed var(--tw-p);border-radius:var(--tw-r);padding:10px 12px;margin:10px 0 4px;font-weight:800;font-size:19px;letter-spacing:1px;color:#111}',
      '.tw-code .tw-btn{font-size:12px;padding:7px 12px;letter-spacing:0}',
      '.tw-exp{font-size:12px;opacity:.65;margin-bottom:12px}',
      /* wheel */
      '.tw-wheel-wrap{position:relative;width:250px;height:250px;margin:0 auto 18px}',
      '.tw-wheel{width:100%;height:100%;border-radius:50%;transition:transform 4.5s cubic-bezier(.17,.67,.12,.99);box-shadow:0 0 0 6px var(--tw-p)}',
      '.tw-pin{position:absolute;top:-10px;left:50%;transform:translateX(-50%);width:0;height:0;border-left:14px solid transparent;border-right:14px solid transparent;border-top:24px solid var(--tw-a);filter:drop-shadow(0 2px 2px rgba(0,0,0,.3));z-index:2}',
      '.tw-hub{position:absolute;top:50%;left:50%;width:36px;height:36px;margin:-18px 0 0 -18px;border-radius:50%;background:#fff;box-shadow:0 0 0 4px var(--tw-p)}',
      /* scratch */
      '.tw-scratch{position:relative;width:280px;height:150px;margin:6px auto 16px;border-radius:calc(var(--tw-r) + 4px);overflow:hidden;box-shadow:0 6px 24px rgba(0,0,0,.15);user-select:none}',
      '.tw-scratch-cover{background:linear-gradient(135deg,#cfcfcf,#9e9e9e 50%,#d6d6d6)}',
      /* Con el carrito u otra ventana del tema abierta, lo flotante de la app se esconde para no tapar "Iniciar compra" */
      'body.modal-show .tw-fs,body.modal-show .tw-wa,body.modal-show .tw-launch,body.modal-show .tw-toast,body.modal-show .tw-sticky,body.modal-show .tw-wish-fab{opacity:0!important;visibility:hidden!important;pointer-events:none!important;transition:opacity .15s}',
      '.tw-db{position:fixed;top:0;left:0;right:0;z-index:1001;width:100%;padding:10px 16px;box-sizing:border-box;display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap;text-align:center;font-family:inherit;font-size:15px;line-height:1.4}',
      '.tw-db-i{width:20px;height:20px;flex-shrink:0;color:var(--db-accent)}',
      '.tw-db-b{color:var(--db-accent);letter-spacing:.06em;font-variant-numeric:tabular-nums;white-space:nowrap;font-weight:700}',
      '@media (max-width:768px){.tw-db{padding:8px 10px;gap:6px;font-size:12.5px}.tw-db-i{width:17px;height:17px}}',
      '.tw-fs{position:fixed;left:0;right:0;z-index:99990;padding:8px 14px 9px;box-shadow:0 -2px 12px rgba(0,0,0,.08);font-family:inherit;text-align:center}',
      '.tw-fs.bottom{bottom:0}.tw-fs.top{top:0;box-shadow:0 2px 12px rgba(0,0,0,.08)}',
      '.tw-fs-t{font-size:14px;font-weight:600;line-height:1.3}',
      '.tw-fs-track{max-width:520px;height:6px;margin:6px auto 0;background:rgba(0,0,0,.09);border-radius:99px;overflow:hidden}',
      '.tw-fs-fill{height:100%;width:0;border-radius:99px;transition:width .5s ease,background .3s}',
      'html.tw-fs-on body{padding-bottom:var(--tw-fs-h,52px)}html.tw-fs-on-top body{padding-top:var(--tw-fs-h,52px)}',
      'html.tw-fs-on .tw-wa,html.tw-fs-on .tw-launch,html.tw-fs-on .tw-toast{margin-bottom:var(--tw-fs-h,52px)}html.tw-fs-on .tw-sticky{bottom:var(--tw-fs-h,52px)}',
      '@media (max-width:640px){.tw-fs-t{font-size:13px}}',
      '.tw-bundle{margin:14px 0;border:1px solid #e5e7eb;border-radius:10px;padding:6px;display:flex;flex-direction:column;gap:6px;background:#fff;font-family:inherit;color:#09090b}',
      '.tw-bd-title{font-weight:700;font-size:15px;padding:6px 8px 2px}',
      '.tw-bd-opt{border:1px solid #e5e7eb;border-radius:10px;padding:12px 14px;cursor:pointer;background:#fff;transition:background .15s,border-color .15s;outline:none}',
      '.tw-bd-opt:focus-visible{box-shadow:0 0 0 2px var(--bd-border)}',
      '.tw-bd-opt.on{background:var(--bd-bg);border-color:var(--bd-border);cursor:default}',
      '.tw-bd-head{display:flex;align-items:center;gap:12px}',
      '.tw-bd-radio{width:16px;height:16px;border-radius:50%;border:1.6px solid #c9c4d4;flex:none;background:#fff;box-sizing:border-box}',
      '.tw-bd-opt.on .tw-bd-radio{border:5px solid #111}',
      '.tw-bd-info{flex:1;min-width:0}',
      '.tw-bd-name{font-weight:700;font-size:15px;display:flex;align-items:center;gap:6px;color:#1f1f1f}',
      '.tw-bd-pct{background:var(--bd-badge);color:var(--bd-badge-c);font-size:10px;font-weight:700;border-radius:4px;padding:2px 6px;line-height:1.4}',
      '.tw-bd-sub{font-size:12px;font-weight:600;opacity:.7;margin-top:2px}',
      '.tw-bd-pct.tw-bd-fl{background:' + ((C.flash && C.flash.accent) || '#ff7a45') + ';color:#fff}',
      '.tw-bd-flsub{color:' + ((C.flash && C.flash.accent) || '#ff7a45') + ';opacity:1}',
      '.tw-flp.tw-flp-mini{padding:8px 12px;margin:0 0 10px;gap:10px}',
      '.tw-flp-mini .tw-flp-i{width:28px;height:28px}.tw-flp-mini .tw-flp-i svg{width:15px;height:15px}',
      '.tw-size-tools{display:flex;flex-wrap:wrap;align-items:center;gap:10px 18px;margin:12px 0 14px}',
      '.tw-size-tools .tw-link{margin:0!important}',
      '.tw-fit-link{display:inline-flex;align-items:center;gap:6px;margin:0;padding:7px 14px;border:1px solid currentColor;border-radius:999px;background:transparent;color:inherit;font:inherit;font-size:14px;font-weight:600;line-height:1.2;cursor:pointer}',
      '.tw-fit-link:hover{background:rgba(0,0,0,.05)}',
      '.tw-flash{animation:twFlash 1.6s ease}@keyframes twFlash{0%,100%{box-shadow:0 0 0 0 rgba(41,171,226,0)}30%{box-shadow:0 0 0 4px rgba(41,171,226,.55)}}',
      '.tw-xchg{margin:10px 0 0;font-size:13px;text-align:center;opacity:.8}',
      '.tw-fit h3{margin:0 0 4px}.tw-fit-sub{margin:0 0 14px;font-size:14px;opacity:.75}',
      '.tw-fit-f{display:block;margin:0 0 12px;font-size:14px;font-weight:600}.tw-fit-f small{font-weight:400;opacity:.65}',
      '.tw-fit-in{display:flex;align-items:center;gap:8px;margin-top:6px}.tw-fit-in input{flex:1;font-size:16px;padding:10px 12px;border:1px solid #ccc;border-radius:10px;min-width:0}.tw-fit-in em{font-style:normal;opacity:.6}',
      '.tw-fit .tw-btn{width:100%;margin-top:6px}',
      '.tw-fit-ok{display:flex;align-items:baseline;justify-content:center;gap:10px;margin:16px 0 8px}.tw-fit-ok b{font-size:34px}',
      '.tw-fit-warn{background:#fff4e5;color:#8a4b00;border-radius:10px;padding:8px 10px;font-size:13px}.tw-fit-tip{font-size:13px;opacity:.75;text-align:center}',
      '.tw-bd-ship{display:inline-block;margin:4px 0 0 6px;padding:2px 8px;border-radius:999px;background:#e8f6ee;color:#137a3d;font-size:11px;font-weight:700}',
      '.tw-bd-tag{display:inline-block;margin-top:5px;background:rgba(223,132,58,.13);color:#df843a;font-size:10px;font-weight:700;border-radius:4px;padding:2px 6px;letter-spacing:.02em}',
      '.tw-bd-price{text-align:right;white-space:nowrap;line-height:1.35}',
      '.tw-bd-price s{display:block;font-size:12px;opacity:.55}',
      '.tw-bd-price strong{font-size:15px;font-weight:700}',
      '.tw-bd-vars{margin-top:12px;display:grid;gap:7px;cursor:default}',
      '.tw-bd-row{display:grid;gap:8px;align-items:center}',
      '.tw-bd-row select{width:100%;min-width:0;height:34px;padding:0 8px;border:1px solid #d4d4d8;border-radius:6px;background:#fff;color:#111;font:inherit;font-size:13px;cursor:pointer}',
      '.tw-bd-hdr{font-size:11px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;opacity:.65}',
      '.tw-bd-n{font-size:12px;font-weight:600;opacity:.7;text-align:center}',
      '.tw-bd-err{color:#c62828;font-size:13px;padding:0 8px}',
      '.tw-bd-err:empty{display:none}',
      '.tw-bd-opt select.tw-bd-empty{color:#8a8580}',
      '.tw-bd-opt select.tw-bd-need{border-color:#c62828!important;box-shadow:0 0 0 2px rgba(198,40,40,.18)}',
      '.tw-bd-fit{display:inline;border:0;background:none;padding:0;margin-left:4px;font:inherit;font-weight:700;color:inherit;text-decoration:underline;cursor:pointer}',
      '.tw-up{margin:14px 0;padding:12px;border:1px solid #e8e4df;border-radius:12px;background:#fbfaf8;font-family:inherit}',
      '.tw-up-t{font-weight:700;font-size:14px;margin-bottom:10px;color:#2b201d}',
      '.tw-up-row{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}',
      '.tw-up-c{display:flex;flex-direction:column;gap:4px;text-decoration:none;color:#2b201d;background:#fff;border:1px solid #eee;border-radius:10px;padding:6px;font-size:12px;line-height:1.25}',
      '.tw-up-c img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:6px;background:#f3f1ee}',
      '.tw-up-n{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-height:30px}',
      '.tw-up-c b{font-size:13px}',
      '.tw-up-c small{color:#2e7d4f;font-weight:600;font-size:11px}',
      '.tw-hc{display:flex;gap:14px;overflow-x:auto;padding:12px 16px 10px;scrollbar-width:none;-webkit-overflow-scrolling:touch;background:transparent}',
      '.tw-hc::-webkit-scrollbar{display:none}',
      /* ofertas relámpago */
      '.tw-fl{background:var(--fl-bg);color:var(--fl-c);padding:18px 0 16px;margin:0 0 8px}',
      '.tw-fl-in{max-width:1200px;margin:0 auto}',
      '.tw-fl-h{display:flex;align-items:center;justify-content:space-between;gap:10px 16px;flex-wrap:wrap;padding:0 16px 12px}',
      '.tw-fl-t{display:flex;align-items:center;gap:8px;font-size:20px;font-weight:800;letter-spacing:-.01em;line-height:1.15;margin:0;color:inherit}',
      '.tw-fl-t svg{width:22px;height:22px;fill:var(--fl-a);flex:none}',
      '.tw-fl-s{font-size:13px;opacity:.75;margin-top:2px}',
      '.tw-fl-timer{display:flex;align-items:center;gap:6px;font-size:13px;font-weight:600}',
      '.tw-fl-timer b{display:inline-block;min-width:30px;text-align:center;background:rgba(127,127,127,.16);background:color-mix(in srgb,var(--fl-c) 12%,transparent);border-radius:6px;padding:4px 5px;font-variant-numeric:tabular-nums;font-size:15px}',
      '.tw-fl-row{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(150px,1fr);gap:10px;overflow-x:auto;padding:0 16px 4px;scroll-snap-type:x mandatory;scrollbar-width:none;-webkit-overflow-scrolling:touch}',
      '.tw-fl-row::-webkit-scrollbar{display:none}',
      '@media (max-width:767px){.tw-fl-row{grid-auto-columns:44%}.tw-fl-t{font-size:18px}}',
      '.tw-fl-c{scroll-snap-align:start;display:flex;flex-direction:column;background:#fff;color:#2b201d;border-radius:12px;overflow:hidden;text-decoration:none;position:relative}',
      '.tw-fl-i{position:relative;display:block}',
      '.tw-fl-c img{width:100%;aspect-ratio:1;object-fit:cover;display:block;background:#f3f1ee}',
      '.tw-fl-p{position:absolute;top:8px;left:8px;background:var(--fl-a);color:#fff;font-weight:800;font-size:13px;border-radius:999px;padding:3px 9px}',
      '.tw-fl-b{padding:8px 10px 10px;display:flex;flex-direction:column;gap:3px;flex:1}',
      '.tw-fl-n{font-size:13px;line-height:1.25;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-height:32px}',
      '.tw-fl-old{font-size:12px;color:#8a7f78;text-decoration:line-through}',
      '.tw-fl-new{font-size:17px;font-weight:800;color:#2b201d}',
      '.tw-fl-low{font-size:11px;font-weight:700;color:#c2410c}',
      '.tw-fl-go{margin-top:auto;padding-top:6px;font-size:12px;font-weight:700;color:var(--fl-a)}',
      '.tw-flp{display:flex;gap:12px;align-items:center;border:1.5px solid var(--fl-a);background:#fff8f4;border-radius:12px;padding:10px 12px;margin:10px 0 14px;color:#2b201d}',
      '.tw-flp-i{flex:none;width:38px;height:38px;border-radius:50%;background:var(--fl-a);display:flex;align-items:center;justify-content:center}',
      '.tw-flp-i svg{width:20px;height:20px;fill:#fff}',
      '.tw-flp-t{font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:.04em;color:var(--fl-a)}',
      '.tw-flp-pr{font-size:15px;margin:1px 0}',
      '.tw-flp-pr b{font-size:19px}',
      '.tw-flp-pr s{color:#8a7f78;font-size:13px;margin-left:6px}',
      '.tw-flp-n{font-size:12px;color:#6b605a}',
      '.tw-flp-n span{font-variant-numeric:tabular-nums;font-weight:700;color:#2b201d}',
      '.tw-flc{font-size:12px;line-height:1.3;color:var(--fl-a);font-weight:600;margin:2px 0 4px}.tw-flc b{font-size:14px;font-weight:800}',
      '.tw-wch{margin-top:12px;display:flex;flex-direction:column;gap:8px;font-family:inherit;font-size:13px;font-weight:700;line-height:1.35;color:#fff;text-shadow:0 1px 6px rgba(0,0,0,.55)}.tw-wch button{display:inline-flex;align-items:center;gap:8px;align-self:flex-start;border:0;border-radius:999px;background:#fff;color:#111;font-family:inherit;font-size:13px;font-weight:700;line-height:1;padding:10px 16px;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.18);text-shadow:none}',
      '.tw-flb{position:absolute;bottom:8px;left:8px;z-index:3;background:var(--fl-a);color:#fff;font:800 12px/1 system-ui,sans-serif;border-radius:999px;padding:5px 8px;pointer-events:none}',
      '.tw-hc a{flex:0 0 auto;width:68px;display:flex;flex-direction:column;align-items:center;gap:6px;text-decoration:none;color:#2b201d;font-size:12px;font-weight:600;text-align:center;line-height:1.15}',
      '.tw-hc-i{width:62px;height:62px;border-radius:50%;overflow:hidden;background:#fff;display:grid;place-items:center;font-size:22px;border:2px solid #fff;box-shadow:0 0 0 1px #e8e4df}',
      '.tw-hc-i img{width:100%;height:100%;object-fit:cover;object-position:top}',
      '@media (min-width:769px){.tw-hc{justify-content:center;gap:28px;padding:16px}.tw-hc a{width:84px;font-size:13px}.tw-hc-i{width:76px;height:76px}}',
      '.tw-bd-busy{opacity:.6;pointer-events:none}',
      '.tw-scratch-prize{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:linear-gradient(135deg,#fff7e6,#ffe0b2);color:#111}',
      '.tw-scratch-prize b{font-size:30px;line-height:1.1;color:var(--tw-a)}.tw-scratch-prize span{font-size:13px;opacity:.7;margin-top:4px}',
      '.tw-scratch canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:grab;transition:opacity .5s}',
      '.tw-scratch-preview{background:linear-gradient(135deg,#d9d9d9,#a6a6a6 50%,#e0e0e0);display:flex;align-items:center;justify-content:center;font-weight:800;color:#555;font-size:18px;letter-spacing:.5px}',
      '.tw-gift{font-size:54px;line-height:1;margin-bottom:10px}',
      /* launcher */
      '.tw-launch{position:fixed;left:16px;bottom:16px;z-index:99960;border:0;border-radius:999px;background:var(--tw-p);color:var(--tw-pt);font:inherit;font-weight:700;font-size:13px;padding:10px 16px;box-shadow:0 6px 18px rgba(0,0,0,.18);cursor:pointer;display:flex;gap:8px;align-items:center;transition:bottom .25s}',
      /* stock / viewers */
      '.tw-stock{display:flex;align-items:center;gap:8px;margin:10px 0;font-size:14px;font-weight:600;color:var(--tw-a)}',
      '.tw-stock-bar{flex:1;max-width:160px;height:6px;border-radius:3px;background:rgba(0,0,0,.08);overflow:hidden}.tw-stock-bar i{display:block;height:100%;background:var(--tw-a);border-radius:3px}',
      '.tw-live{display:inline-flex;align-items:center;gap:8px;margin:8px 0;padding:6px 12px;border-radius:999px;background:#fff1f0;color:#b42318;font-size:13px;font-weight:600}',
      // El anillo late con transform/opacity (los resuelve la placa de video). Con box-shadow animado
      // el navegador repintaba la página entera en cada cuadro y el scroll se trababa.
      '.tw-live i{position:relative;width:8px;height:8px;border-radius:50%;background:#ef4444}.tw-live i:after{content:"";position:absolute;inset:0;border-radius:50%;background:rgba(239,68,68,.6);animation:twp 1.4s infinite;will-change:transform,opacity}@keyframes twp{0%{transform:scale(1);opacity:1}100%{transform:scale(3.5);opacity:0}}@media (prefers-reduced-motion:reduce){.tw-live i:after{animation:none}}',
      /* size chart / tables */
      '.tw-link{display:inline-block;margin:8px 0;background:none;border:0;padding:0;font:inherit;font-size:14px;text-decoration:underline;cursor:pointer;color:inherit}',
      '.tw-tbl{width:100%;border-collapse:collapse;font-size:14px}.tw-tbl th,.tw-tbl td{padding:10px 8px;text-align:center;border-bottom:1px solid #eee}',
      '.tw-tbl th{background:var(--tw-p);color:var(--tw-pt);font-weight:600}.tw-tbl tr:nth-child(even) td{background:rgba(0,0,0,.025)}',
      '.tw-modal img.tw-full{max-width:100%;height:auto;display:block;margin:0 auto}',
      /* tabs */
      '.tw-tabs{margin:20px 0;border:1px solid rgba(0,0,0,.1);border-radius:var(--tw-r);overflow:hidden;background:#fff}',
      '.tw-tabs-h{display:flex;overflow-x:auto;border-bottom:1px solid rgba(0,0,0,.1)}',
      '.tw-tabs-h button{flex:1 0 auto;background:none;border:0;padding:13px 16px;font:inherit;font-size:14px;font-weight:600;cursor:pointer;color:inherit;opacity:.55;border-bottom:2px solid transparent;margin-bottom:-1px}',
      '.tw-tabs-h button.on{opacity:1;border-bottom-color:var(--tw-p)}',
      '.tw-tabs-b{padding:16px;font-size:14px;line-height:1.6}.tw-tabs-b>div{display:none}.tw-tabs-b>div.on{display:block}',
      /* badges */
      '.tw-badges{position:absolute;top:8px;left:8px;z-index:3;display:flex;flex-direction:column;gap:4px;pointer-events:none}',
      '.tw-badge{display:inline-block;padding:4px 9px;border-radius:calc(var(--tw-r) / 2);font-size:11px;font-weight:700;letter-spacing:.3px;line-height:1.2;width:max-content}',
      '.tw-badges-inline{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 8px;position:static}',
      /* wishlist */
      '.tw-heart{position:absolute;top:8px;right:8px;z-index:4;width:34px;height:34px;border-radius:50%;border:0;background:rgba(255,255,255,.92);display:flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.12);transition:transform .15s}',
      '.tw-heart:after{content:"";position:absolute;inset:-5px}.tw-heart:focus-visible{outline:3px solid #2f6fdb;outline-offset:2px}.tw-heart:active{transform:scale(.88)}.tw-heart svg{width:18px;height:18px}',
      '.tw-heart svg path,.tw-wish-btn svg path{fill:none;stroke:#222;stroke-width:2}.tw-heart.on svg path,.tw-wish-btn.on svg path{fill:var(--tw-a);stroke:var(--tw-a)}',
      '.tw-wish-btn{margin-top:10px;width:100%;background:#fff;color:#222;border:1.5px solid rgba(0,0,0,.15)}.tw-wish-btn svg{width:18px;height:18px}',
      '.tw-wish-fab{position:fixed;top:50%;z-index:99965;width:46px;height:46px;border-radius:50%;border:0;background:#fff;box-shadow:0 4px 16px rgba(0,0,0,.18);cursor:pointer;display:flex;align-items:center;justify-content:center}',
      '.tw-wish-fab.right{right:14px}.tw-wish-fab.left{left:14px}.tw-wish-fab svg{width:22px;height:22px}.tw-wish-fab svg path{fill:var(--tw-a);stroke:var(--tw-a)}',
      '.tw-wish-fab b{position:absolute;top:-4px;right:-4px;background:var(--tw-p);color:var(--tw-pt);font-size:11px;min-width:19px;height:19px;border-radius:10px;display:flex;align-items:center;justify-content:center;padding:0 5px}',
      '.tw-drawer{position:fixed;top:0;bottom:0;right:0;width:min(380px,92vw);background:#fff;z-index:99996;box-shadow:-10px 0 40px rgba(0,0,0,.15);transform:translateX(105%);transition:transform .25s;display:flex;flex-direction:column}',
      '.tw-drawer.on{transform:none}.tw-drawer h3{margin:0;padding:20px;font-size:18px;border-bottom:1px solid #eee}',
      '.tw-drawer-list{flex:1;overflow:auto;padding:8px 20px}.tw-drawer .tw-x{top:30px}',
      '.tw-wi{display:flex;gap:12px;align-items:center;padding:12px 0;border-bottom:1px solid #f0f0f0}.tw-wi img{width:64px;height:64px;object-fit:cover;border-radius:8px;background:#f4f4f4}',
      '.tw-wi a{color:inherit;text-decoration:none;font-weight:600;font-size:14px;display:block}.tw-wi small{opacity:.7}.tw-wi button{margin-left:auto;background:none;border:0;cursor:pointer;font-size:18px;opacity:.5}',
      /* before/after */
      '.tw-ba-wrap{margin:24px 0}.tw-ba-wrap h4,.tw-media h4,.tw-reels h4{margin:0 0 12px;font-size:18px;font-family:inherit}',
      '.tw-ba{position:relative;overflow:hidden;border-radius:var(--tw-r);user-select:none;touch-action:pan-y;max-width:560px}',
      '.tw-ba img{display:block;width:100%;height:auto;pointer-events:none}.tw-ba .tw-ba-after{position:absolute;inset:0;overflow:hidden;width:50%}',
      '.tw-ba .tw-ba-after img{width:auto;height:100%;max-width:none}',
      '.tw-ba-h{position:absolute;top:0;bottom:0;left:50%;width:3px;margin-left:-1.5px;background:#fff;cursor:ew-resize}',
      '.tw-ba-h:after{content:"⇆";position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:38px;height:38px;border-radius:50%;background:#fff;display:flex;align-items:center;justify-content:center;font-size:18px;box-shadow:0 2px 10px rgba(0,0,0,.25)}',
      '.tw-ba-l{position:absolute;bottom:10px;padding:3px 8px;border-radius:6px;background:rgba(0,0,0,.55);color:#fff;font-size:12px}',
      /* media / reels */
      '.tw-media{margin:24px 0}.tw-strip{display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;padding-bottom:6px}',
      '.tw-strip>*{flex:0 0 auto;scroll-snap-align:start}',
      '.tw-media-item{width:220px;height:300px;border-radius:var(--tw-r);overflow:hidden;background:#f2f2f2}.tw-media-item img,.tw-media-item video{width:100%;height:100%;object-fit:cover;display:block}',
      '.tw-reels{max-width:1440px;margin:32px auto;padding:0 16px;color:inherit}',
      '.tw-reels .tw-strip{gap:20px;padding-bottom:10px}',
      '.tw-reel{width:var(--tw-reel-w,240px);display:flex;flex-direction:column}@media(max-width:767px){.tw-reel{width:var(--tw-reel-mw,60vw)}}',
      '.tw-reels-box{position:relative}.tw-reels .tw-strip{scroll-behavior:smooth;scrollbar-width:none}.tw-reels .tw-strip::-webkit-scrollbar{display:none}',
      '.tw-reel-nav{position:absolute;top:calc(var(--tw-reel-h,213px) - 22px);width:44px;height:44px;border-radius:50%;border:0;background:#fff;color:#111;box-shadow:0 2px 10px rgba(0,0,0,.25);display:flex;align-items:center;justify-content:center;cursor:pointer;z-index:2;padding:0;transition:opacity .2s}',
      '.tw-reel-nav.p{left:-6px}.tw-reel-nav.n{right:-6px}.tw-reel-nav[disabled]{opacity:0;pointer-events:none}.tw-reel-nav svg{width:20px;height:20px}',
      '@media(max-width:767px){.tw-reel-nav{width:36px;height:36px}.tw-reel-nav.p{left:2px}.tw-reel-nav.n{right:2px}}',
      '.tw-reel-vid{position:relative;aspect-ratio:9/16;border-radius:16px;overflow:hidden;background:#111}',
      '.tw-reel-vid video{width:100%;height:100%;object-fit:cover;display:block}',
      '.tw-reel-ctl{position:absolute;bottom:14px;width:36px;height:36px;border-radius:50%;border:0;background:rgba(0,0,0,.55);color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0}',
      '.tw-reel-ctl.l{left:14px}.tw-reel-ctl.r{right:14px}.tw-reel-ctl svg{width:18px;height:18px}',
      '.tw-reel-meta{padding:14px 2px 0;display:flex;flex-direction:column;flex:1}',
      '.tw-reel-prod{display:flex;gap:10px;align-items:flex-start;text-decoration:none;color:inherit}',
      '.tw-reel-prod img{width:38px;height:48px;object-fit:cover;border-radius:4px;flex:none;background:#f2f2f2}',
      '.tw-reel-name{font-size:16px;line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}',
      '.tw-reel-price{font-size:22px;font-weight:700;margin:12px 0 8px;color:#111}',
      '.tw-reel-inst,.tw-reel-tr{font-size:16px;line-height:1.4}.tw-reel-tr{margin-top:4px}',
      '.tw-reel-buy{display:block;text-align:center;margin-top:auto;padding:14px;border-radius:10px;font-weight:700;font-size:16px;text-decoration:none;margin-top:14px}',
      '.tw-reel-buy:hover{opacity:.9}',
      '.tw-reel-full{position:relative;max-height:88vh;aspect-ratio:9/16;margin:0 auto}.tw-reel-full video{width:100%;height:100%;object-fit:contain;background:#000;border-radius:12px}',
      '.tw-ov-reel{background:rgba(0,0,0,.85)}',
      '.tw-modal.reel{background:transparent;box-shadow:none;padding:0;width:auto;max-width:none;max-height:none;overflow:visible;border-radius:0}',
      '.tw-modal.reel .tw-x{position:fixed;top:14px;right:18px;z-index:3;width:42px;height:42px;padding:0;border-radius:50%;background:rgba(255,255,255,.14);color:#fff;opacity:1;font-size:30px}',
      '.tw-rx{--rv-w:min(340px,calc((80vh - 74px) * 9 / 16),calc(100vw - 150px));display:flex;align-items:center;gap:20px}',
      '.tw-rx-track{width:var(--rv-w);display:flex;align-items:flex-start;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;overscroll-behavior:contain}',
      '.tw-rx-track::-webkit-scrollbar{display:none}',
      '.tw-rx-slide{flex:0 0 100%;min-width:0;max-width:100%;scroll-snap-align:center;scroll-snap-stop:always;display:flex;flex-direction:column;gap:10px}',
      '.tw-rx-vid{position:relative;width:100%;height:calc(var(--rv-w) * 16 / 9);flex:none;border-radius:14px;overflow:hidden;background:#000;cursor:pointer}',
      '.tw-rx-vid video{position:absolute;inset:0;width:100%!important;height:100%!important;max-width:none;object-fit:cover;display:block}',
      '.tw-rx-snd{position:absolute;right:10px;bottom:10px;width:38px;height:38px;border-radius:50%;border:0;background:rgba(0,0,0,.5);color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0}.tw-rx-snd svg{width:19px;height:19px}',
      '.tw-rx-info{display:flex;align-items:center;gap:8px;background:#fff;border-radius:12px;padding:8px;min-width:0}',
      '.tw-rx-info img{width:40px;height:40px;object-fit:cover;border-radius:6px;flex:none}',
      '.tw-rx-txt{flex:1;min-width:0;display:flex;flex-direction:column;color:#111;text-decoration:none;font-size:13px;line-height:1.3}',
      '.tw-rx-name{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:12px}.tw-rx-txt b{font-size:14px;margin-top:2px}',
      '.tw-rx-buy{flex:none;padding:9px 12px;border-radius:8px;font-weight:700;font-size:13px;text-decoration:none}',
      '.tw-rx-nav{flex:none;width:46px;height:46px;border-radius:50%;border:0;background:rgba(255,255,255,.92);color:#111;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0}.tw-rx-nav svg{width:22px;height:22px}',
      '.tw-rx.one .tw-rx-nav{visibility:hidden}',
      '@media (max-width:640px){.tw-rx{--rv-w:min(calc(100vw - 48px),calc((84vh - 74px) * 9 / 16));gap:0}.tw-rx-nav{display:none}.tw-modal.reel .tw-x{top:10px;right:10px;background:rgba(0,0,0,.45)}.tw-ov-reel{padding:12px}}',
      /* 360 */
      '.tw-360{position:relative;user-select:none;cursor:grab;touch-action:pan-y}.tw-360 img{width:100%;height:auto;display:block;pointer-events:none}',
      '.tw-360-hint{position:absolute;bottom:10px;left:50%;transform:translateX(-50%);background:rgba(0,0,0,.6);color:#fff;font-size:12px;padding:4px 10px;border-radius:999px}',
      /* reviews */
      '.tw-stars{display:inline-flex;gap:1px;color:#f5b301;font-size:15px;letter-spacing:1px;line-height:1}.tw-stars .off{color:#d9d9d9}',
      '.tw-rv-mini{display:inline-flex;align-items:center;gap:6px;margin:4px 0 8px;font-size:13px;cursor:pointer;background:none;border:0;padding:0;font-family:inherit;color:inherit}',
      '.tw-rv-card{display:flex;align-items:center;gap:4px;font-size:12px;margin-top:4px}.tw-rv-card.tw-rv-none{visibility:hidden}.js-item-product .product-item-installments{min-height:14px}.js-item-product .product-item-colors-container{min-height:30px;box-sizing:border-box}.tw-rv-card .tw-stars{font-size:12px}',
      '.tw-rv{margin:32px 0;padding-top:8px}.tw-rv h4{margin:0;font-size:20px;font-family:inherit}',
      '.tw-rv-top{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:16px}.tw-rv-write{padding:9px 16px;font-size:14px}.tw-rv-empty{opacity:.7;margin:0}',
      '.tw-rvf h3{margin:0 0 4px;font-size:20px}.tw-rvf-prod{margin:0 0 10px;opacity:.65;font-size:14px}.tw-rvf textarea{resize:vertical;min-height:90px}',
      '.tw-rvf{text-align:center}.tw-rvf .tw-in{text-align:left}.tw-rvf-stars{display:flex;gap:4px;justify-content:center}.tw-rvf-stars button{background:none;border:0;padding:0;font-size:34px;line-height:1;color:#d6d6da;cursor:pointer}.tw-rvf-stars button.on{color:#f5b301}',
      '.tw-rvf-lbl{font-size:13px;min-height:18px;margin:2px 0 10px;opacity:.7}.tw-rvf-ph{display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:center;margin:0 0 14px}',
      '.tw-rvf-th{position:relative}.tw-rvf-th img{width:56px!important;height:56px!important;max-width:none!important;border-radius:8px;object-fit:cover;display:block}.tw-rvf-th button{position:absolute;top:-6px;right:-6px;width:20px;height:20px;border-radius:50%;border:0;background:#222;color:#fff;font-size:13px;line-height:20px;padding:0;cursor:pointer}',
      '.tw-rr-modal{max-width:560px;text-align:left}.tw-rr h3{margin:0 0 6px;font-size:22px;text-align:center}.tw-rr-sub{margin:0 0 14px;opacity:.7;font-size:14px;text-align:center}',
      '.tw-rr-promo{background:#fff7e0;border:1px solid #f5d77a;border-radius:var(--tw-r);padding:12px 14px;margin:0 0 14px;font-size:14px;line-height:1.4}',
      '.tw-rr-card{border:1px solid rgba(0,0,0,.08);border-radius:var(--tw-r);padding:14px;margin:0 0 12px}.tw-rr-card .tw-rvf-stars{justify-content:flex-start}.tw-rr-card .tw-rvf-ph{justify-content:flex-start;margin:0}.tw-rr-card .tw-in{margin-bottom:8px}',
      '.tw-rr-prod{display:flex;gap:12px;align-items:center;margin-bottom:8px}.tw-rr-prod img{width:56px!important;height:56px!important;max-width:none!important;border-radius:8px;object-fit:cover;flex:none;background:#eee}.tw-rr-prod b{display:block;font-size:15px}.tw-rr-prod small{opacity:.65}',
      '.tw-rr-lbl{display:block;font-size:13px;opacity:.7;margin-bottom:6px}.tw-rr-note{display:block;font-size:12px;opacity:.6}.tw-rr .tw-rvf-done h3{font-size:22px;margin:8px 0 0}.tw-rr .tw-rvf-done p{opacity:.7}',
      '.tw-rr-code{display:block;width:max-content;margin:10px auto;border:2px dashed #222;border-radius:10px;padding:10px 20px;font-size:22px;font-weight:bold;letter-spacing:2px;background:#fff;cursor:pointer}',
      '.tw-rvf-add{display:inline-flex;align-items:center;gap:6px;font-size:13px;border:1.5px dashed #c8c8cd;border-radius:8px;padding:9px 12px;cursor:pointer}.tw-rvf-done{text-align:center;font-size:44px;padding:20px 0}.tw-rvf-done p{font-size:16px;margin:10px 0 0}',
      '.tw-rv-sum{display:flex;gap:28px;flex-wrap:wrap;align-items:center;padding:18px;border:1px solid rgba(0,0,0,.08);border-radius:var(--tw-r);background:#fff;margin-bottom:16px}',
      '.tw-rv-avg{text-align:center}.tw-rv-avg b{display:block;font-size:40px;line-height:1}.tw-rv-avg small{opacity:.65}',
      '.tw-rv-bars{flex:1;min-width:200px}.tw-rv-bar{display:flex;align-items:center;gap:8px;font-size:12px;margin:3px 0}',
      '.tw-rv-bar i{flex:1;height:7px;border-radius:4px;background:rgba(0,0,0,.07);overflow:hidden}.tw-rv-bar i span{display:block;height:100%;background:#f5b301}',
      '.tw-rv-list{display:grid;gap:12px}.tw-rv-item{padding:16px;border:1px solid rgba(0,0,0,.08);border-radius:var(--tw-r);background:#fff}',
      '.tw-rv-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px}.tw-rv-head b{font-size:14px}',
      '.tw-rv-ver{font-size:11px;color:#15803d;font-weight:600}.tw-rv-date{margin-left:auto;font-size:12px;opacity:.55}',
      '.tw-rv-var{font-size:12px;opacity:.6;margin-bottom:6px}.tw-rv-body{font-size:14px;line-height:1.55;white-space:pre-line}',
      '.tw-rv-imgs{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}.tw-rv-imgs img{width:72px;height:72px;object-fit:cover;border-radius:8px;cursor:zoom-in}',
      '.tw-rv-reply{margin-top:10px;padding:10px 12px;border-left:3px solid var(--tw-p);background:rgba(0,0,0,.03);font-size:13px;border-radius:0 8px 8px 0}',
      '.tw-rv-more{margin:14px auto 0;display:flex}',
      /* whatsapp */
      '.tw-wa{position:fixed;z-index:99970;display:flex;align-items:center;gap:10px;transition:bottom .25s}.tw-wa.right{right:20px;flex-direction:row-reverse}.tw-wa.left{left:20px}',
      '.tw-wa a{width:56px;height:56px;border-radius:50%;background:#25d366;display:flex;align-items:center;justify-content:center;box-shadow:0 6px 18px rgba(0,0,0,.2);transition:transform .15s}.tw-wa a:hover{transform:scale(1.07)}',
      '.tw-wa-tip{background:#fff;font-size:13px;padding:8px 12px;border-radius:10px;box-shadow:0 4px 14px rgba(0,0,0,.12);white-space:nowrap}@media(max-width:767px){.tw-wa-tip{display:none}}',
      /* toast */
      '.tw-toast{position:fixed;bottom:20px;z-index:99975;display:flex;gap:12px;align-items:center;background:#fff;border-radius:var(--tw-r);box-shadow:0 8px 28px rgba(0,0,0,.15);padding:10px 30px 10px 10px;max-width:330px;font-size:13px;line-height:1.35;opacity:0;transform:translateY(16px);transition:opacity .3s,transform .3s;text-decoration:none;color:#1d1d1f}',
      '.tw-toast.on{opacity:1;transform:none}a.tw-toast{cursor:pointer}a.tw-toast:hover{box-shadow:0 10px 32px rgba(0,0,0,.22)}.tw-toast.left{left:20px}.tw-toast.right{right:20px}.tw-toast img{width:52px;height:52px;object-fit:cover;border-radius:8px;flex:none}.tw-toast small{display:block;opacity:.6;margin-top:2px}',
      '.tw-toast-x{position:absolute;top:4px;right:4px;width:24px;height:24px;padding:0;border:0;border-radius:50%;background:none;color:#1d1d1f;font-size:18px;line-height:24px;text-align:center;cursor:pointer;opacity:.45}.tw-toast-x:hover{opacity:1;background:rgba(0,0,0,.06)}',
      '@media(max-width:767px){.tw-toast{left:10px!important;right:10px!important;max-width:none}}'
    ].join('');
    document.head.appendChild(el('style', { id: 'tw-css', text: css }));
  }
  function root(node) { node.classList.add('tw-root'); document.body.appendChild(node); return node; }
  function heartSVG() { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.3C.9 8.3 3.1 4.5 6.8 4.5c2.1 0 3.6 1.2 5.2 3 1.6-1.8 3.1-3 5.2-3 3.7 0 5.9 3.8 4.4 7.2C19.5 16.4 12 21 12 21z"/></svg>'; }

  function openModal(content, opts) {
    opts = opts || {};
    var modal = el('div', { 'class': 'tw-modal' + (opts.cls ? ' ' + opts.cls : ''), role: 'dialog', 'aria-modal': 'true' });
    var ov = root(el('div', { 'class': 'tw-ov' + (opts.ovCls ? ' ' + opts.ovCls : '') }, [modal]));
    var closed = false;
    function close() {
      if (closed) return; closed = true;
      ov.classList.remove('on');
      document.removeEventListener('keydown', onKey);
      setTimeout(function () { ov.remove(); }, 200);
      if (opts.onClose) opts.onClose();
    }
    function onKey(e) { if (e.key === 'Escape') close(); }
    modal.appendChild(el('button', { 'class': 'tw-x', 'aria-label': 'Cerrar', text: '×', onclick: close }));
    modal.appendChild(content);
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    document.addEventListener('keydown', onKey);
    requestAnimationFrame(function () { ov.classList.add('on'); });
    return { close: close, modal: modal };
  }

  var bottomStack = { sticky: 0, countdown: 0 };
  function relayoutBottom() {
    var off = bottomStack.sticky + bottomStack.countdown;
    var wa = $('.tw-wa'); if (wa) wa.style.bottom = (C.whatsapp.bottomOffset + off) + 'px';
    var la = $('.tw-launch'); if (la) la.style.bottom = (16 + off) + 'px';
    $$('.tw-toast').forEach(function (t) {
      var base = 20 + off;
      t.style.bottom = base + 'px';
      // Si el botón del Raspá o el de WhatsApp quedan debajo, la notificación de compras se ubica arriba de ellos
      try {
        var tr = t.getBoundingClientRect(), mb = parseFloat(getComputedStyle(t).marginBottom) || 0, need = base;
        [$('.tw-launch'), $('.tw-wa')].forEach(function (o) {
          if (!o) return;
          var r = o.getBoundingClientRect();
          if (!r.width || !r.height || r.right <= tr.left || r.left >= tr.right) return;
          need = Math.max(need, window.innerHeight - r.top + 10 - mb);
        });
        if (need > base) t.style.bottom = Math.round(need) + 'px';
      } catch (e) {}
    });
  }

  /* ================================================================== */
  /* 1. Countdown                                                        */
  /* ================================================================== */
  function countdown() {
    var cfg = C.countdown;
    if (!cfg.enabled || (!PREVIEW && store.get('cd_closed') === cfg.text)) return;
    var end;
    if (cfg.mode === 'fixed') end = new Date(cfg.endDate).getTime();
    else {
      var saved = PREVIEW ? null : store.get('cd_end');
      if (!saved || saved.minutes !== cfg.minutes || saved.end < Date.now() - 86400000) {
        saved = { end: Date.now() + cfg.minutes * 60000, minutes: cfg.minutes };
        if (!PREVIEW) store.set('cd_end', saved);
      }
      end = saved.end;
    }
    if (isNaN(end) || (end <= Date.now() && !cfg.expiredText)) return;
    var parts = String(cfg.text).split('{timer}');
    var timer = el('span', { 'class': 'tw-cd-t' });
    var link = safeUrl(cfg.link);
    var inner = el(link ? 'a' : 'span', link ? { href: link } : {}, [parts[0] || '', parts.length > 1 ? timer : null, parts[1] || '']);
    var bar = root(el('div', { 'class': 'tw-cd ' + cfg.position, role: 'status' }, [inner]));
    bar.style.background = cfg.background; bar.style.color = cfg.color;
    var prop = cfg.position === 'top' ? 'paddingTop' : 'paddingBottom';
    var orig = parseFloat(getComputedStyle(document.body)[prop]) || 0;
    function fit() {
      var h = bar.offsetHeight;
      document.body.style[prop] = (orig + h) + 'px';
      if (cfg.position === 'bottom') { bottomStack.countdown = h; relayoutBottom(); }
    }
    function remove() { bar.remove(); document.body.style[prop] = orig + 'px'; bottomStack.countdown = 0; relayoutBottom(); clearInterval(iv); }
    if (cfg.dismissible) bar.appendChild(el('button', { 'class': 'tw-x', 'aria-label': 'Cerrar', text: '×', onclick: function () { store.set('cd_closed', cfg.text); remove(); } }));
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    function tick() {
      var left = Math.max(0, end - Date.now());
      if (!left) { if (cfg.expiredText) { setText(inner, cfg.expiredText); clearInterval(iv); } else remove(); return; }
      var s = Math.floor(left / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
      timer.innerHTML = (d > 0 ? [d + 'd', pad(h), pad(m), pad(sec)] : [pad(h), pad(m), pad(sec)]).map(function (x) { return '<span>' + x + '</span>'; }).join(':');
    }
    var iv = setInterval(tick, 1000);
    tick(); fit();
    window.addEventListener('resize', fit);
  }

  /* ================================================================== */
  /* 2. Barra fija de compra                                             */
  /* ================================================================== */
  function stickyCart() {
    var cfg = C.stickyCart;
    if (!cfg.enabled || !isProductPage()) return;
    if (isMobile() ? !cfg.showOnMobile : !cfg.showOnDesktop) return;
    var original = mainAddToCart();
    if (!original || !('IntersectionObserver' in window)) return;
    var priceEl = el('div', { 'class': 'tw-sticky-price' });
    var img = productImage();
    var btn = el('button', { 'class': 'tw-btn', type: 'button', text: cfg.buttonText, onclick: function () {
      var o = mainAddToCart(); if (!o) return;
      if (o.disabled || o.classList.contains('disabled')) { o.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
      o.click(); emit('sticky_add', { product: productId() });
    } });
    var bar = root(el('div', { 'class': 'tw-sticky' }, [
      img ? el('img', { src: img, alt: '' }) : null,
      el('div', { 'class': 'tw-sticky-info' }, [el('div', { 'class': 'tw-sticky-name', text: productName() }), priceEl]), btn
    ]));
    function sync() {
      priceEl.textContent = mainPrice();
      var o = mainAddToCart();
      var dis = o && (o.disabled || o.classList.contains('disabled'));
      setText(btn, dis ? String(o.value || o.textContent || 'Sin stock').trim() : cfg.buttonText);
    }
    sync(); onVariantChange(sync);
    new IntersectionObserver(function (en) {
      var hidden = PREVIEW ? true : (!en[0].isIntersecting && en[0].boundingClientRect.top < 0);
      bar.classList.toggle('on', hidden);
      document.documentElement.classList.toggle('tw-sticky-on', hidden);
      bottomStack.sticky = hidden ? bar.offsetHeight : 0; relayoutBottom();
    }).observe(original);
  }

  /* ================================================================== */
  /* 3. Popup: raspa y gana, ruleta o cupón, con A/B                     */
  /* ================================================================== */
  function abVariant() {
    var ab = C.popup.ab;
    if (!ab || !ab.enabled) return 'A';
    var v = store.get('ab');
    if (v !== 'A' && v !== 'B') { v = Math.random() * 100 < (100 - Number(ab.split || 50)) ? 'A' : 'B'; store.set('ab', v); }
    return v;
  }
  function popupCfg(variant) {
    var p = C.popup;
    if (variant !== 'B') return p;
    var ab = p.ab || {};
    return merge(p, { mode: ab.mode || p.mode, title: ab.title || p.title, subtitle: ab.subtitle || p.subtitle, buttonText: ab.buttonText || p.buttonText });
  }
  function pickPrize(prizes) {
    var total = prizes.reduce(function (a, p) { return a + (Number(p.weight) || 0); }, 0);
    var r = Math.random() * total;
    for (var i = 0; i < prizes.length; i++) { r -= Number(prizes[i].weight) || 0; if (r < 0) return i; }
    return prizes.length - 1;
  }
  function wheelSVG(prizes) {
    var n = prizes.length, R = 125, cx = 125, cy = 125, a = 2 * Math.PI / n;
    var svg = '<svg viewBox="0 0 250 250" class="tw-wheel" xmlns="http://www.w3.org/2000/svg">';
    prizes.forEach(function (p, i) {
      var s = i * a - a / 2 - Math.PI / 2, e = s + a;
      svg += '<path d="M' + cx + ',' + cy + ' L' + (cx + R * Math.cos(s)) + ',' + (cy + R * Math.sin(s)) + ' A' + R + ',' + R + ' 0 ' + (a > Math.PI ? 1 : 0) + ',1 ' + (cx + R * Math.cos(e)) + ',' + (cy + R * Math.sin(e)) + ' Z" fill="' + esc(p.color || (i % 2 ? '#444' : '#888')) + '" stroke="#fff" stroke-width="2"/>';
      svg += '<text x="' + cx + '" y="' + (cy - R + 30) + '" transform="rotate(' + (i * a * 180 / Math.PI) + ' ' + cx + ' ' + cy + ')" fill="#fff" font-size="' + (String(p.label).length > 12 ? 10 : 13) + '" font-weight="700" text-anchor="middle" font-family="inherit">' + esc(p.label) + '</text>';
    });
    return svg + '</svg>';
  }
  function codeBox(code) {
    var b = el('div', { 'class': 'tw-code' }, [el('span', { text: code })]);
    b.appendChild(el('button', { 'class': 'tw-btn', type: 'button', text: 'Copiar', onclick: function (e) {
      var t = e.currentTarget, done = function () { t.textContent = '¡Copiado!'; };
      if (navigator.clipboard) navigator.clipboard.writeText(code).then(done, done); else done();
    } }));
    return b;
  }
  // Pide el premio al servidor (crea un cupón único) o lo resuelve localmente
  function requestPrize(data, cfg) {
    var prizes = cfg.prizes || [];
    function local() {
      var idx = cfg.mode === 'coupon' ? 0 : pickPrize(prizes);
      var p = prizes[idx] || {};
      return { index: idx, label: p.label || '', code: p.code || (cfg.mode === 'coupon' ? 'BIENVENIDA' : 'PREMIO10'), none: p.type === 'none', expires: null };
    }
    if (!SERVER || PREVIEW) return new Promise(function (r) { setTimeout(function () { var x = local(); if (data.pre) { x.index = data.pre.index; x.label = data.pre.label; x.none = data.pre.none; } r(x); }, 400); });
    return postJSON('/api/lead', data);
  }
  // Raspá primero: pedimos el premio al abrir (o reusamos el que ya rasparon)
  // Aclaración del premio (ej. "+5% EXTRA" → "20% OFF en tu primera compra"), cargada en el premio
  function noteOf(r) {
    if (!r) return '';
    if (r.note) return String(r.note);
    var list = (C.popup && C.popup.prizes) || [], p = list[r.index];
    return p && p.label === r.label && p.note ? String(p.note) : '';
  }
  function getScratch(cfg, variant, prizes) {
    var saved = store.get('scr');
    // Si cambiaron los premios desde que la raspó, se descarta y se pide de nuevo
    var cur = saved && prizes[saved.index];
    if (saved && saved.label != null && !PREVIEW && cur && cur.label === saved.label) return Promise.resolve(saved);
    if (!SERVER || PREVIEW) {
      var i = pickPrize(prizes), p = prizes[i] || {};
      return Promise.resolve({ index: i, label: p.label || '', note: p.note || '', none: p.type === 'none', token: '' });
    }
    return postJSON('/api/scratch', { variant: variant }).then(function (r) { store.set('scr', r); return r; });
  }
  function scratchCard(prizeHTML, onReveal) {
    // El premio arranca oculto y la tarjeta ya es plateada: así no se ve ni un instante antes de que la capa para raspar esté dibujada
    var prizeEl = el('div', { 'class': 'tw-scratch-prize', html: prizeHTML, style: 'visibility:hidden' });
    var wrap = el('div', { 'class': 'tw-scratch tw-scratch-cover' }, [prizeEl]);
    var cv = el('canvas');
    wrap.appendChild(cv);
    var done = false;
    setTimeout(function () {
      var w = wrap.offsetWidth, h = wrap.offsetHeight, dpr = window.devicePixelRatio || 1;
      cv.width = w * dpr; cv.height = h * dpr;
      var ctx = cv.getContext('2d', { willReadFrequently: true });
      ctx.scale(dpr, dpr);
      var g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#cfcfcf'); g.addColorStop(.5, '#9e9e9e'); g.addColorStop(1, '#d6d6d6');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#121212'; ctx.font = '600 18px ' + (getComputedStyle(wrap).fontFamily || 'sans-serif'); ctx.textAlign = 'center';
      ctx.fillText('Raspá acá', w / 2, h / 2 + 6);
      prizeEl.style.visibility = '';
      ctx.globalCompositeOperation = 'destination-out';
      var drawing = false, moves = 0, last = null;
      function pos(e) { var r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
      function scratch(p) {
        ctx.beginPath(); ctx.lineCap = 'round'; ctx.lineWidth = 34;
        if (last) { ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke(); }
        ctx.beginPath(); ctx.arc(p.x, p.y, 17, 0, Math.PI * 2); ctx.fill();
        last = p;
        if (++moves % 8 === 0) check();
      }
      function check() {
        if (done) return;
        var d = ctx.getImageData(0, 0, cv.width, cv.height).data, clear = 0, total = 0;
        for (var i = 3; i < d.length; i += 64) { total++; if (d[i] === 0) clear++; }
        if (clear / total > 0.45) { done = true; cv.style.opacity = '0'; setTimeout(function () { cv.remove(); }, 500); onReveal(); }
      }
      cv.addEventListener('pointerdown', function (e) { drawing = true; last = null; cv.setPointerCapture(e.pointerId); scratch(pos(e)); });
      cv.addEventListener('pointermove', function (e) { if (drawing) scratch(pos(e)); });
      cv.addEventListener('pointerup', function () { drawing = false; last = null; check(); });
    }, 30);
    return wrap;
  }

  var popupOpen = false;
  function showLauncher() {
    var cfg = C.popup;
    if (!cfg.launcher || $('.tw-launch') || store.get('pop_done')) return;
    var b = root(el('button', { 'class': 'tw-launch', type: 'button', html: ico('gift') + '<span>' + escI(cfg.launcherText) + '</span>' }));
    b.onclick = function () { emit('launcher_click', null); b.remove(); openPopup(); };
    relayoutBottom();
  }

  // Invitación al raspá junto al cupón de bienvenida que el tema muestra en el inicio
  // (ej. "¿Querés 20%? Dejá tu mail y sumá 5% más"). Al tocarla se abre el raspá.
  function welcomeHint() {
    var cfg = C.popup;
    if (!cfg.enabled || !cfg.cardHint || store.get('pop_done')) return;
    if (!welcomeHint.again) { welcomeHint.again = 1; setTimeout(welcomeHint, 2500); } // el bloque del tema puede aparecer más tarde
    $$('.js-copiar-cupon[data-cupon], [data-cupon]').forEach(function (btn) {
      var box = btn.parentElement;
      if (!box || $('.tw-wch', box)) return;
      var d = el('div', { 'class': 'tw-wch tw-root' });
      d.innerHTML = '<span>' + esc(cfg.cardHint) + '</span><button type="button">' + ico('gift') + '<span>' + escI(cfg.cardHintButton || 'Raspá y ganá') + '</span></button>';
      $('button', d).addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); emit('launcher_click', { from: 'welcome_card' }); openPopup(); });
      insertAfter(d, btn);
    });
  }
  function openPopup() {
    if (popupOpen) return;
    popupOpen = true;
    var variant = abVariant();
    var cfg = popupCfg(variant);
    var prizes = (cfg.prizes || []).filter(function (p) { return p && p.label; });
    var mode = cfg.mode === 'wheel' && prizes.length < 2 ? 'coupon' : cfg.mode;
    if (!PREVIEW) store.set('pop_seen', Date.now());
    emit('popup_view', { v: variant, mode: mode });

    var body = el('div');
    var img = safeUrl(cfg.image);
    if (img) body.appendChild(el('img', { 'class': 'tw-hero', src: img, alt: '' }));
    var wheelWrap = null, stage = el('div');
    if (mode === 'wheel') {
      wheelWrap = el('div', { 'class': 'tw-wheel-wrap', html: '<div class="tw-pin"></div>' + wheelSVG(prizes) + '<div class="tw-hub"></div>' });
      stage.appendChild(wheelWrap);
    } else if (mode === 'scratch') {
      stage.appendChild(el('div', { 'class': 'tw-scratch tw-scratch-cover' }));
    } else if (!img) {
      stage.appendChild(el('div', { 'class': 'tw-gift', html: ico('gift') }));
    }
    body.appendChild(stage);
    var title = el('h3', { text: cfg.title }), sub = el('p', { text: cfg.subtitle });
    body.appendChild(title); body.appendChild(sub);

    var form = el('form', { novalidate: 'novalidate' });
    var nameIn = cfg.askName ? el('input', { 'class': 'tw-in', type: 'text', placeholder: 'Tu nombre', autocomplete: 'given-name' }) : null;
    var emailIn = el('input', { 'class': 'tw-in', type: 'email', placeholder: 'Tu email', autocomplete: 'email' });
    var phoneIn = cfg.askPhone ? el('input', { 'class': 'tw-in', type: 'tel', placeholder: 'Tu WhatsApp (opcional)', autocomplete: 'tel' }) : null;
    var err = el('div', { 'class': 'tw-err', 'aria-live': 'polite' });
    var submit = el('button', { 'class': 'tw-btn', type: 'submit', text: cfg.buttonText, style: 'width:100%' });
    [nameIn, emailIn, phoneIn, err, submit, el('div', { 'class': 'tw-fine', text: cfg.privacyText })].forEach(function (n) { if (n) form.appendChild(n); });
    body.appendChild(form);

    var finished = false;
    var m = openModal(body, { onClose: function () {
      popupOpen = false;
      if (!finished) { emit('popup_close', { v: variant }); showLauncher(); }
    } });

    var pre = null; // premio ya raspado (modo raspadita)
    if (mode === 'scratch') {
      form.style.display = 'none';
      sub.textContent = 'Pasá el dedo o el mouse por la tarjeta para descubrir tu premio.';
      var afterReveal = function () {
        if (pre.none) {
          title.textContent = '¡Casi!';
          sub.textContent = 'Esta vez no hubo premio. Dejanos tu email y te avisamos de nuestras promos.';
          submit.textContent = 'Quiero recibir promos';
        } else {
          title.textContent = '¡Ganaste ' + pre.label + '!';
          sub.textContent = (noteOf(pre) ? noteOf(pre) + '. ' : '') + 'Dejanos tu email para recibir tu código y usarlo en tu compra.';
          submit.textContent = 'Quiero mi descuento';
        }
        form.style.display = '';
        setTimeout(function () { try { emailIn.focus({ preventScroll: true }); } catch (e) {} }, 200);
      };
      getScratch(cfg, variant, prizes).then(function (r) {
        pre = r;
        var html = r.none ? '<b>¡Casi!</b><span>Seguí participando</span>' : '<b>' + esc(r.label) + '</b><span>' + esc(noteOf(r) || '¡Es tuyo!') + '</span>';
        stage.innerHTML = '';
        if (r.revealed) { // ya la había raspado: se muestra descubierta
          stage.appendChild(el('div', { 'class': 'tw-scratch' }, [el('div', { 'class': 'tw-scratch-prize', html: html })]));
          afterReveal();
        } else {
          stage.appendChild(scratchCard(html, function () {
            emit('scratch_reveal', null);
            if (!PREVIEW) { r.revealed = true; store.set('scr', r); }
            afterReveal();
          }));
        }
      }).catch(function () {
        // sin conexión con el servidor: volvemos al flujo de dejar el email primero
        mode = 'coupon'; pre = null; stage.innerHTML = '';
        setText(sub, cfg.subtitle); form.style.display = '';
      });
    } else {
      setTimeout(function () { try { emailIn.focus({ preventScroll: true }); } catch (e) {} }, 250);
    }

    function showResult(res) {
      finished = true;
      if (!PREVIEW) store.set('pop_done', true);
      var l = $('.tw-launch'); if (l) l.remove();
      if (res.repeat && pre && res.label !== pre.label) {
        title.textContent = 'Este email ya participó';
        sub.textContent = res.code ? 'Tu premio es ' + res.label + '. Usá este código al finalizar tu compra:' : 'Ya tenías tu premio asignado.';
        if (res.code) body.appendChild(codeBox(res.code));
      } else if (res.none && mode === 'scratch') {
        title.textContent = '¡Listo!';
        sub.textContent = 'Te vamos a avisar de nuestras promos y novedades.';
      } else if (res.none) {
        title.textContent = '¡Casi!';
        sub.textContent = 'Esta vez no hubo premio, pero vas a recibir nuestras novedades y descuentos.';
      } else if (!res.code) {
        title.textContent = res.label ? '¡Ganaste ' + res.label + '!' : '¡Gracias!';
        sub.textContent = 'En breve te enviamos tu código de descuento por email.';
      } else {
        title.textContent = mode === 'coupon' ? '¡Listo! Acá está tu descuento' : '¡Ganaste ' + res.label + '!';
        sub.textContent = (noteOf(res) ? noteOf(res) + '. ' : '') + 'Usá este código al finalizar tu compra:';
        body.appendChild(codeBox(res.code));
        if (C.skinProduct.coupon) body.appendChild(el('div', { 'class': 'tw-exp', text: 'Usalo en lugar de ' + C.skinProduct.coupon + ': va un solo cupón por compra' }));
        if (res.expires) body.appendChild(el('div', { 'class': 'tw-exp', text: 'Válido hasta el ' + new Date(res.expires).toLocaleDateString('es-AR') + ' · un solo uso' }));
      }
      body.appendChild(el('button', { 'class': 'tw-btn', type: 'button', text: 'Seguir comprando', style: 'width:100%;margin-top:8px', onclick: m.close }));
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var email = emailIn.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { err.textContent = 'Revisá el email.'; emailIn.focus(); return; }
      err.textContent = '';
      submit.disabled = true; submit.textContent = 'Un momento…';
      requestPrize({
        email: email, name: nameIn ? nameIn.value.trim() : '', phone: phoneIn ? phoneIn.value.trim() : '',
        variant: variant, mode: mode, page: location.href.split('?')[0], token: pre ? pre.token : '', pre: PREVIEW ? pre : undefined
      }, merge(cfg, { mode: mode, prizes: prizes })).then(function (res) {
        emit('lead', { v: variant });
        form.remove();
        if (!PREVIEW) store.set('scr', null);
        if (mode === 'scratch') { showResult(res); return; }
        if (mode === 'wheel' && res.index != null && wheelWrap) {
          var n = prizes.length, seg = 360 / n;
          var deg = 360 * 6 - res.index * seg + (Math.random() - 0.5) * seg * 0.6;
          wheelWrap.querySelector('.tw-wheel').style.transform = 'rotate(' + deg + 'deg)';
          title.textContent = 'Girando…'; sub.textContent = '';
          setTimeout(function () { showResult(res); }, 4700);
        } else if (mode === 'scratch') {
          stage.innerHTML = '';
          var html = res.none || !res.code ? '<b>¡Casi!</b><span>Seguí participando</span>' : '<b>' + esc(res.label) + '</b><span>' + esc(noteOf(res) || '¡Es tuyo!') + '</span>';
          stage.appendChild(scratchCard(html, function () { emit('scratch_reveal', null); showResult(res); }));
          title.textContent = 'Raspá la tarjeta'; sub.textContent = 'Pasá el dedo o el mouse para descubrir tu premio.';
        } else {
          showResult(res);
        }
      }).catch(function (x) {
        submit.disabled = false; setText(submit, cfg.buttonText);
        err.textContent = x.message && x.message !== 'Error' ? x.message : 'No pudimos procesar tu registro. Probá de nuevo.';
      });
    });
  }

  function popup() {
    var cfg = C.popup;
    if (!cfg.enabled) return;
    if (PREVIEW) { if (window.TW_PREVIEW_OPEN === 'popup') setTimeout(openPopup, 300); return; }
    if (store.get('pop_done')) return;
    var last = store.get('pop_seen');
    if (last && Date.now() - last < cfg.showEveryDays * 86400000) { setTimeout(showLauncher, 1500); return; }
    var shown = false;
    function show() { if (shown) return; shown = true; openPopup(); }
    // En la ficha de producto nunca se abre solo (interrumpe la elección de talle): queda el botón flotante
    // y, en computadora, se ofrece al intentar salir
    if (cfg.gentleOnProduct !== false && isProductPage()) {
      setTimeout(showLauncher, 1500);
      if (!isMobile()) document.addEventListener('mouseout', function (e) { if (!e.relatedTarget && e.clientY <= 0) show(); });
      return;
    }
    if (cfg.trigger === 'exit' && !isMobile()) {
      document.addEventListener('mouseout', function (e) { if (!e.relatedTarget && e.clientY <= 0) show(); });
      setTimeout(show, 45000);
    } else if (cfg.trigger === 'scroll') {
      window.addEventListener('scroll', function onS() {
        var h = document.documentElement;
        if ((h.scrollTop + window.innerHeight) / h.scrollHeight * 100 >= cfg.scrollPercent) { window.removeEventListener('scroll', onS); show(); }
      }, { passive: true });
    } else setTimeout(show, Number(cfg.delaySeconds || 0) * 1000);
  }

  /* ================================================================== */
  /* 4. Stock bajo, visitantes en vivo y avisos de reposición            */
  /* ================================================================== */
  function infoAnchor() { return mainAddToCart() || mainForm(); }
  function insertBefore(node, ref) { if (ref && ref.parentNode) ref.parentNode.insertBefore(node, ref); }
  function insertAfter(node, ref) { if (ref && ref.parentNode) ref.parentNode.insertBefore(node, ref.nextSibling); }

  function lowStock() {
    var cfg = C.lowStock;
    if (!cfg.enabled || !isProductPage()) return;
    var form = mainForm(); if (!form) return;
    var box = el('div', { 'class': 'tw-stock tw-root', 'aria-live': 'polite', style: 'display:none' });
    insertBefore(box, form);
    function update() {
      var v = currentVariant(), stock = v ? v.stock : null;
      if (stock == null || stock <= 0 || stock > cfg.threshold) { box.style.display = 'none'; return; }
      box.innerHTML = '<span>' + escI(stock == 1 ? cfg.textOne : String(cfg.text).replace('{stock}', stock)) + '</span><span class="tw-stock-bar"><i style="width:' + Math.max(8, Math.round(stock / cfg.threshold * 100)) + '%"></i></span>';
      box.style.display = 'flex';
    }
    update(); onVariantChange(update);
  }

  function liveViewers() {
    var cfg = C.liveViewers;
    if (!cfg.enabled || !isProductPage()) return;
    var form = mainForm(); if (!form) return;
    function render(n) {
      if (!n || n < cfg.min) return;
      insertBefore(el('div', { 'class': 'tw-live tw-root', html: '<i></i><span>' + escI(String(cfg.text).replace('{n}', n)) + '</span>' }), form);
    }
    if (PREVIEW) return render(Math.max(cfg.min, 7));
    if (!productId()) return;
    getJSON('/api/live?p=' + encodeURIComponent(productId())).then(function (r) { render(r.n); }).catch(function () {});
  }

  function restock() {
    var cfg = C.restock;
    if (!cfg.enabled || !isProductPage()) return;
    var anchor = infoAnchor(); if (!anchor) return;
    var btn = el('button', { 'class': 'tw-btn tw-restock-btn tw-root', type: 'button', text: cfg.buttonText, style: 'display:none;width:100%;margin-top:10px' });
    insertAfter(btn, anchor);
    var current = null, lastSeen = null;
    function update() {
      var v = currentVariant(); current = v;
      var out = v && v.stock != null && Number(v.stock) <= 0;
      btn.style.display = out ? '' : 'none';
      if (out && lastSeen !== v.id) { lastSeen = v.id; emit('restock_view', null); }
    }
    btn.addEventListener('click', function () {
      var v = current; if (!v) return;
      var label = variantLabel(v), pname = productName();
      var body = el('div');
      body.appendChild(el('div', { 'class': 'tw-gift', html: ico('bell') }));
      body.appendChild(el('h3', { text: cfg.title }));
      var p = el('p', { text: String(cfg.subtitle).replace('{product}', pname + (label ? ' (' + label + ')' : '')) });
      body.appendChild(p);
      var form = el('form', { novalidate: 'novalidate' });
      var emailIn = cfg.channels !== 'whatsapp' ? el('input', { 'class': 'tw-in', type: 'email', placeholder: 'Tu email', autocomplete: 'email' }) : null;
      var phoneIn = cfg.channels !== 'email' ? el('input', { 'class': 'tw-in', type: 'tel', placeholder: 'Tu WhatsApp (ej. 11 2345 6789)', autocomplete: 'tel' }) : null;
      var err = el('div', { 'class': 'tw-err', 'aria-live': 'polite' });
      var submit = el('button', { 'class': 'tw-btn', type: 'submit', text: cfg.submitText, style: 'width:100%' });
      [emailIn, phoneIn, err, submit].forEach(function (n) { if (n) form.appendChild(n); });
      body.appendChild(form);
      var m = openModal(body);
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var email = emailIn ? emailIn.value.trim() : '', phone = phoneIn ? phoneIn.value.trim() : '';
        if (!email && !phone) { err.textContent = 'Completá al menos un dato.'; return; }
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { err.textContent = 'Revisá el email.'; return; }
        submit.disabled = true;
        var done = function () { form.remove(); setText(p, cfg.successText); body.appendChild(el('button', { 'class': 'tw-btn', type: 'button', text: 'Cerrar', style: 'width:100%', onclick: m.close })); };
        if (PREVIEW) return done();
        postJSON('/api/restock', { product_id: productId(), variant_id: v.id, product_name: pname, variant_label: label, url: location.href.split('?')[0], email: email || null, phone: phone || null })
          .then(done).catch(function (x) { submit.disabled = false; err.textContent = x.message || 'No pudimos guardar tus datos.'; });
      });
    });
    update(); onVariantChange(update);
  }

  /* ================================================================== */
  /* 5. Compras recientes (pedidos reales)                               */
  /* ================================================================== */
  function recentSales() {
    var cfg = C.recentSales;
    if (!cfg.enabled) return;
    var src = PREVIEW ? Promise.resolve([{ name: 'Lucía', city: 'Rosario', product: 'Producto de ejemplo', minutesAgo: 14, image: '' }]) : getJSON('/api/recent-sales');
    src.then(function (items) {
      if (!Array.isArray(items) || !items.length) return;
      var i = 0, count = 0, timer = null;
      function closed() { try { return sessionStorage.getItem('tw_rs_closed') === '1'; } catch (e) { return false; } }
      if (closed()) return;
      function ago(min) { return min < 60 ? 'hace ' + Math.max(1, Math.round(min)) + ' min' : min < 1440 ? 'hace ' + Math.round(min / 60) + ' h' : 'hace ' + Math.round(min / 1440) + ' días'; }
      function next() {
        if (count >= cfg.maxPerVisit || closed()) return;
        var it = items[i++ % items.length]; count++;
        var url = safeUrl(it.url);
        var t = root(el(url ? 'a' : 'div', url ? { 'class': 'tw-toast ' + cfg.position, href: url } : { 'class': 'tw-toast ' + cfg.position }));
        t.innerHTML = (safeUrl(it.image) ? '<img src="' + esc(it.image) + '" alt="">' : '') +
          '<div><b>' + esc(it.name || 'Alguien') + '</b>' + (it.city ? ' de ' + esc(it.city) : '') + ' compró <b>' + esc(it.product || '') + '</b><small>' + ago(it.minutesAgo || 0) + '</small></div>';
        function hide() { t.classList.remove('on'); setTimeout(function () { t.remove(); }, 400); }
        var x = el('button', { 'class': 'tw-toast-x', type: 'button', 'aria-label': 'Cerrar', text: '×' });
        x.addEventListener('click', function (e) {
          e.preventDefault(); e.stopPropagation();
          try { sessionStorage.setItem('tw_rs_closed', '1'); } catch (err) {}
          clearTimeout(timer); hide();
          emit('recent_sale_close', {});
        });
        t.appendChild(x);
        if (url) t.addEventListener('click', function () { emit('recent_sale_click', { product: it.productId || '' }); });
        relayoutBottom();
        requestAnimationFrame(function () { t.classList.add('on'); });
        setTimeout(hide, cfg.displaySeconds * 1000);
        timer = setTimeout(next, cfg.intervalSeconds * 1000);
      }
      setTimeout(next, PREVIEW ? 800 : cfg.firstDelaySeconds * 1000);
    }).catch(function () {});
  }

  /* ================================================================== */
  /* 6. Tabla de talles                                                  */
  /* ================================================================== */
  function sizeChart() {
    var cfg = C.sizeChart;
    if (!cfg.enabled || !isProductPage()) return;
    var key = (cfg.byProductId || {})[productId()];
    if (!key) {
      var name = productName().toLowerCase();
      (cfg.byKeyword || []).some(function (k) { if (k.match && name.indexOf(String(k.match).toLowerCase()) > -1) { key = k.chart; return true; } });
    }
    if (!key) key = (cfg.byProductCategory || {})[productId()];
    key = key || cfg.defaultChart;
    var chart = key && (cfg.charts || {})[key];
    if (!chart) return;
    var anchor = mainForm(); if (!anchor) return;
    // Fila de herramientas de talle: "Ver tabla de talles" y "¿Qué talle soy?" con su espacio
    var tools = el('div', { 'class': 'tw-size-tools tw-root' });
    insertBefore(tools, anchor);
    tools.appendChild(el('button', { 'class': 'tw-link', type: 'button', text: cfg.linkText, onclick: function () {
      emit('size_chart_open', { chart: key });
      // Diseño nuevo: guía dibujada (skins-tienda.js). Si no hay datos para armarla, sigue la tabla o imagen del panel
      var guide = document.documentElement.classList.contains('nb-tienda') && window.NBSkins.guideHTML ? window.NBSkins.guideHTML(key, chart, cfg.fitFinder !== false) : '';
      if (guide) {
        var gm = openModal(el('div', { 'class': 'nb-guia', html: guide }), { cls: 'wide' }), go = $('.nb-g-calc', gm.modal);
        if (go) go.onclick = function () { gm.close(); openFit(chart.fit, key); };
        return;
      }
      var html = '<h3>' + esc(chart.title || 'Tabla de talles') + '</h3>';
      if (safeUrl(chart.image)) html += '<img class="tw-full" src="' + esc(chart.image) + '" alt="Tabla de talles">';
      if (chart.columns && chart.columns.length && chart.rows && chart.rows.length) {
        html += '<div style="overflow-x:auto;margin-top:12px"><table class="tw-tbl"><thead><tr>' + chart.columns.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') +
          '</tr></thead><tbody>' + chart.rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + esc(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
      }
      if (chart.note) html += '<p style="margin-top:12px">' + nl2br(chart.note) + '</p>';
      openModal(el('div', { html: html }), { cls: 'wide' });
    } }));

    // "¿Qué talle soy?": calcula el talle con las medidas de la tabla y lo elige en el producto
    var fit = chart.fit;
    if (cfg.fitFinder !== false && fit && fit.measures && fit.measures.length && fit.sizes && fit.sizes.length) {
      tools.appendChild(el('button', { 'class': 'tw-fit-link', type: 'button', text: cfg.fitText || '📏 ¿Qué talle soy? Calculalo con tus medidas', onclick: function () { openFit(fit, key); } }));
      fitOpener = function () { openFit(fit, key); };
    }
    // Aviso de cambio de talle gratis debajo del botón de compra
    var btn = mainAddToCart();
    if (cfg.exchangeNote && btn && !$('.tw-xchg')) {
      var holder = btn.closest('.js-product-buy-container, .product-buy-container, .form-row, .row') || btn.parentNode;
      insertAfter(el('div', { 'class': 'tw-xchg tw-root', text: cfg.exchangeNote }), holder);
    }
  }

  var fitOpener = null;
  function normSize(x) { return String(x || '').toUpperCase().replace(/\s+/g, '').replace(/^TALLE/, ''); }
  // Elige el talle en los selectores del producto (los de la promo por cantidad o los del tema)
  function sizeAlias(size) { return String(size.s).split('/').map(normSize).concat((size.aka || []).map(normSize)).concat([normSize(size.s)]); }
  // Variantes del producto con ese talle, y cuáles tienen stock
  function sizeVariants(size) {
    var alias = sizeAlias(size), vs = (LS().variants || []).filter(function (v) {
      return [v.option0, v.option1, v.option2].some(function (o) { return o != null && alias.indexOf(normSize(o)) > -1; });
    });
    var avail = vs.filter(function (v) { return v.available !== false && (v.stock == null || Number(v.stock) > 0); });
    return { all: vs, avail: avail };
  }
  function clean(t) { return String(t || '').replace(/\(sin stock\)/i, '').trim().toLowerCase(); }
  // Elige el talle (y, si hace falta, un color con stock) en los selectores del producto
  function chooseSize(size) {
    var alias = sizeAlias(size), sv = sizeVariants(size);
    // Solo el producto principal: la promo por cantidad y el formulario de compra (no los productos relacionados)
    var f = mainForm();
    var selects = $$('.tw-bd-opt.on select').concat(f ? $$(S.variantSelects, f).filter(function (x) { return !x.closest('.tw-bd'); }) : []);
    var current = selects.map(function (sel) { return clean(sel.value); });
    // Preferimos un variante con stock que mantenga el color que ya eligió
    var pick = sv.avail.filter(function (v) { return [v.option0, v.option1, v.option2].some(function (o) { return o && current.indexOf(clean(o)) > -1 && alias.indexOf(normSize(o)) < 0; }); })[0] || sv.avail[0] || null;
    var want = pick ? [pick.option0, pick.option1, pick.option2].filter(function (o) { return o != null; }).map(clean) : [];
    var done = false;
    selects.forEach(function (sel) {
      var opts = [].slice.call(sel.options);
      var opt = opts.filter(function (o) { return alias.indexOf(normSize(o.value)) > -1 || alias.indexOf(normSize(clean(o.textContent))) > -1; })[0];
      if (opt) { done = true; }
      else if (want.length) opt = opts.filter(function (o) { return want.indexOf(clean(o.value)) > -1 || want.indexOf(clean(o.textContent)) > -1; })[0];
      if (opt && sel.value !== opt.value) { sel.value = opt.value; sel.dispatchEvent(new Event('change', { bubbles: true })); }
    });
    if (!done && f) $$('.js-variant-button, [data-option]', f).some(function (b) {
      if (alias.indexOf(normSize(b.getAttribute('data-option'))) > -1 || alias.indexOf(normSize(b.textContent)) > -1) { b.click(); done = true; return true; }
    });
    return done;
  }
  function openFit(fit, key) {
    var box = el('div', { 'class': 'tw-fit' });
    box.innerHTML = '<h3>¿Qué talle soy?</h3><p class="tw-fit-sub">' + esc(fit.how || 'Medite con un centímetro, sin apretar.') + '</p>' +
      fit.measures.map(function (m) { return '<label class="tw-fit-f"><span>' + esc(m.l) + (m.hint ? ' <small>' + esc(m.hint) + '</small>' : '') + '</span><span class="tw-fit-in"><input type="number" inputmode="decimal" min="1" step="0.5" data-k="' + esc(m.k) + '" placeholder="' + esc(m.ph || '') + '"><em>' + esc(m.unit || 'cm') + '</em></span></label>'; }).join('') +
      '<button type="button" class="tw-btn tw-fit-go">Calcular mi talle</button><div class="tw-fit-res" aria-live="polite"></div>';
    var res = $('.tw-fit-res', box);
    $('.tw-fit-go', box).onclick = function () {
      var vals = {}, any = false;
      $$('input', box).forEach(function (i) { var v = parseFloat(String(i.value).replace(',', '.')); if (v > 0) { vals[i.getAttribute('data-k')] = v; any = true; } });
      if (!any) { res.innerHTML = '<p class="tw-fit-warn">Completá al menos una medida.</p>'; return; }
      // Para cada medida, el talle que le corresponde; si dan distintos, el mayor (así lo indican las tablas)
      var idx = -1, outLow = false, outHigh = false;
      Object.keys(vals).forEach(function (k) {
        var v = vals[k], i = -1;
        fit.sizes.forEach(function (sz, j) { var r = sz.r[k]; if (r && v >= r[0] - 0.5 && v <= r[1] + 0.5 && i < 0) i = j; });
        if (i < 0) {
          var first = fit.sizes[0].r[k], last = fit.sizes[fit.sizes.length - 1].r[k];
          if (first && v < first[0]) { i = 0; outLow = true; }
          else if (last && v > last[1]) { i = fit.sizes.length - 1; outHigh = true; }
          else fit.sizes.forEach(function (sz, j) { var r = sz.r[k]; if (r && v > r[1]) i = j + 1; });
        }
        idx = Math.max(idx, Math.min(i, fit.sizes.length - 1));
      });
      var size = fit.sizes[idx], sv = sizeVariants(size);
      var noStock = sv.all.length > 0 && sv.avail.length === 0, missing = (LS().variants || []).length > 0 && sv.all.length === 0;
      emit('fit_finder', { chart: key, size: size.s, stock: noStock ? 0 : 1 });
      res.innerHTML = '<div class="tw-fit-ok"><span>Tu talle es</span><b>' + esc(size.s) + '</b></div>' +
        (outHigh ? '<p class="tw-fit-warn">Tus medidas superan la tabla: te recomendamos consultarnos por WhatsApp antes de comprar.</p>' : outLow ? '<p class="tw-fit-warn">Tus medidas están por debajo de la tabla: es el talle más chico que tenemos.</p>' : '') +
        (noStock ? '<p class="tw-fit-warn">Ahora no tenemos talle ' + esc(size.s) + ' de este producto. Elegilo y te avisamos cuando vuelva.</p>' : '') +
        (missing ? '<p class="tw-fit-warn">Este producto no viene en talle ' + esc(size.s) + '. Escribinos por WhatsApp y te ayudamos a elegir.</p>' : '') +
        (fit.tip ? '<p class="tw-fit-tip">' + esc(fit.tip) + '</p>' : '') +
        (missing ? '' : '<button type="button" class="tw-btn tw-fit-pick">' + (noStock ? 'Elegir talle ' + esc(size.s) + ' y pedir aviso' : 'Elegir talle ' + esc(size.s)) + '</button>');
      if ($('.tw-fit-pick', res)) $('.tw-fit-pick', res).onclick = function () {
        if (!chooseSize(size)) { res.insertAdjacentHTML('beforeend', '<p class="tw-fit-tip">Elegí el talle <b>' + esc(size.s) + '</b> en las opciones del producto.</p>'); return; }
        m.close();
        // Llevamos al cliente a las opciones, con el talle ya elegido
        var target = $('.tw-bd') || $('form.js-product-form');
        if (target) { target.scrollIntoView({ behavior: 'smooth', block: 'center' }); target.classList.add('tw-flash'); setTimeout(function () { target.classList.remove('tw-flash'); }, 1600); }
      };
    };
    var m = openModal(box);
    emit('fit_open', { chart: key });
  }

  /* ================================================================== */
  /* 7. Pestañas                                                         */
  /* ================================================================== */
  function tabs() {
    var cfg = C.tabs;
    if (!cfg.enabled || !isProductPage()) return;
    var items = (cfg.items || []).filter(function (t) { return t && t.title; }).map(function (t) { return { title: t.title, node: el('div', { html: nl2br(t.content || '') }) }; });
    var desc = $$(S.productDescription).filter(function (n) { return !n.closest(S.card); })[0];
    if (cfg.includeDescription && desc) items.unshift({ title: cfg.descriptionTitle || 'Descripción', node: desc, isDesc: true });
    if (!items.length) return;
    var head = el('div', { 'class': 'tw-tabs-h', role: 'tablist' }), bodyEl = el('div', { 'class': 'tw-tabs-b' });
    var wrap = el('div', { 'class': 'tw-tabs tw-root' }, [head, bodyEl]);
    var anchor = desc || mainForm();
    if (!anchor) return;
    if (desc) insertBefore(wrap, desc); else insertAfter(wrap, anchor);
    items.forEach(function (it, i) {
      var panel = el('div', { role: 'tabpanel' });
      panel.appendChild(it.node);
      bodyEl.appendChild(panel);
      var b = el('button', { type: 'button', role: 'tab', text: it.title, onclick: function () {
        $$('button', head).forEach(function (x) { x.classList.remove('on'); }); $$(':scope > div', bodyEl).forEach(function (x) { x.classList.remove('on'); });
        b.classList.add('on'); panel.classList.add('on');
      } });
      head.appendChild(b);
      if (i === 0) { b.classList.add('on'); panel.classList.add('on'); }
    });
  }

  /* ================================================================== */
  /* 8. Tags sobre los productos                                         */
  /* ================================================================== */
  var productTagsMap = null;
  function badgeHTML(text, bg, color) { return '<span class="tw-badge" style="background:' + esc(bg) + ';color:' + esc(color) + '">' + esc(text) + '</span>'; }
  function badgesFor(ctx, priceTxt, compareTxt) {
    var cfg = C.badges, out = [];
    if (cfg.autoDiscount && compareTxt && priceTxt) {
      var num = function (s) { return Number(String(s).replace(/[^\d,]/g, '').replace(',', '.')); };
      var p = num(priceTxt), c = num(compareTxt);
      if (c > p && p > 0) { var pct = Math.round((1 - p / c) * 100); if (pct >= 1) out.push(badgeHTML(String(cfg.discountText).replace('{pct}', pct), cfg.discountBg, cfg.discountColor)); }
    }
    (cfg.rules || []).forEach(function (r) { if (r && r.text && matches(r, ctx)) out.push(badgeHTML(r.text, r.bg || '#111', r.color || '#fff')); });
    return out;
  }
  function cardItem(card, id, name) {
    var link = $(S.cardLink, card), price = $(S.cardPrice, card), src = '';
    $$('img', card).some(function (i) { var u = i.currentSrc || i.src || ''; if (!u || /^data:/.test(u)) u = i.getAttribute('data-src') || ''; src = u; return !!u; });
    return { id: id, name: name, url: link ? link.getAttribute('href') : '', img: src, price: price ? price.textContent.trim() : '' };
  }
  function decorateCards() {
    var cfgB = C.badges, cfgW = C.wishlist;
    $$(S.card).forEach(function (card) {
      if (card.__tw) return; card.__tw = true;
      var id = card.getAttribute('data-product-id') || '';
      var imgBox = $(S.cardImage, card) || card;
      if (getComputedStyle(imgBox).position === 'static') imgBox.style.position = 'relative';
      var nameEl = $(S.cardName, card), name = nameEl ? nameEl.textContent.trim() : '';
      if (cfgB.enabled) {
        var ctx = { id: id, name: name, tags: (productTagsMap && productTagsMap[id]) || [] };
        var priceEl = $(S.cardPrice, card), cmpEl = $(S.cardComparePrice, card);
        var cmpVisible = cmpEl && cmpEl.offsetParent !== null && cmpEl.textContent.trim();
        var list = badgesFor(ctx, priceEl && priceEl.textContent, cmpVisible ? cmpEl.textContent : '');
        if (list.length) imgBox.appendChild(el('div', { 'class': 'tw-badges tw-root', html: list.join('') }));
      }
      if (cfgW.enabled && cfgW.onCards && id) {
        // Los carruseles copian tarjetas con el corazón adentro, pero sin su acción
        $$('.tw-heart', card).forEach(function (x) { x.remove(); });
        // La foto y el precio se leen al tocar: al cargar la página todavía pueden no ser los definitivos
        imgBox.appendChild(heartBtn(id, name, function () { return cardItem(card, id, name); }));
      }
    });
  }
  function badges() {
    var cfg = C.badges;
    // Los corazones de las tarjetas no dependen de que las etiquetas estén activadas
    if (!cfg.enabled && !(C.wishlist.enabled && C.wishlist.onCards)) return;
    if (cfg.enabled && isProductPage()) {
      var cmp = $$('#compare_price_display, ' + S.cardComparePrice).filter(function (n) { return !n.closest(S.card) && n.offsetParent !== null && n.textContent.trim(); })[0];
      var list = badgesFor(currentCtx(), mainPrice(), cmp ? cmp.textContent : '');
      var h1 = $$(S.productName).filter(function (n) { return !n.closest(S.card); })[0];
      if (list.length && h1) insertBefore(el('div', { 'class': 'tw-badges tw-badges-inline tw-root', html: list.join('') }), h1);
    }
    var needsTags = cfg.enabled && (cfg.rules || []).some(function (r) { return r.match === 'tag'; });
    var start = function () { decorateCards(); observeCards(); };
    if (needsTags && SERVER && !PREVIEW) getJSON('/api/product-tags').then(function (m) { productTagsMap = m || {}; start(); }).catch(start);
    else start();
  }
  var observing = false;
  function observeCards() {
    if (observing || !('MutationObserver' in window)) return; observing = true;
    new MutationObserver(debounce(decorateCards, 250)).observe(document.body, { childList: true, subtree: true });
  }

  /* ================================================================== */
  /* 9. Favoritos                                                        */
  /* ================================================================== */
  function wishList() { return store.get('wish') || []; }
  function wishHas(id) { return wishList().some(function (w) { return String(w.id) === String(id); }); }
  function wishToggle(item) {
    var list = wishList(), i = -1;
    list.forEach(function (w, j) { if (String(w.id) === String(item.id)) i = j; });
    if (i > -1) list.splice(i, 1); else { list.unshift(item); emit('wishlist_add', { product: item.id }); }
    store.set('wish', list.slice(0, 60));
    wishRender();
  }
  function heartBtn(id, name, item) {
    var h = el('button', { 'class': 'tw-heart tw-root', type: 'button', 'data-id': id, 'data-n': name, html: heartSVG() });
    h.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); wishToggle(item()); });
    heartState(h, wishHas(id));
    return h;
  }
  function heartState(h, on) {
    h.classList.toggle('on', on);
    h.setAttribute('aria-pressed', on ? 'true' : 'false');
    h.setAttribute('aria-label', (on ? 'Quitar de favoritos: ' : 'Agregar a favoritos: ') + (h.getAttribute('data-n') || 'producto'));
  }
  var drawer = null;
  function wishRender() {
    var list = wishList();
    $$('.tw-heart').forEach(function (h) {
      heartState(h, wishHas(h.getAttribute('data-id')));
    });
    var wb = $('.tw-wish-btn'); if (wb) wb.classList.toggle('on', wishHas(productId()));
    var fab = $('.tw-wish-fab');
    if (fab) { var cnt = $('b', fab); cnt.textContent = list.length; cnt.style.display = list.length ? 'flex' : 'none'; }
    if (drawer) {
      var box = $('.tw-drawer-list', drawer);
      box.innerHTML = list.length ? '' : '<p style="opacity:.6;padding:20px 0">Todavía no guardaste productos.</p>';
      list.forEach(function (w) {
        var url = safeUrl(w.url) || '#';
        var row = el('div', { 'class': 'tw-wi', html: (safeUrl(w.img) ? '<img src="' + esc(w.img) + '" alt="">' : '<img alt="">') + '<div><a href="' + esc(url) + '">' + esc(w.name) + '</a><small>' + esc(w.price || '') + '</small></div>' });
        row.appendChild(el('button', { type: 'button', 'aria-label': 'Quitar', text: '✕', onclick: function () { wishToggle(w); } }));
        box.appendChild(row);
      });
    }
  }
  function wishOpen() { if (drawer) { wishRender(); drawer.classList.add('on'); } }
  function wishlist() {
    var cfg = C.wishlist;
    if (!cfg.enabled) return;
    if (cfg.onProduct && isProductPage() && productId()) {
      var anchor = infoAnchor();
      if (anchor) {
        var item = { id: productId(), name: productName(), url: location.pathname, img: productImage(), price: mainPrice() };
        var b = el('button', { 'class': 'tw-btn tw-wish-btn tw-root', type: 'button', html: heartSVG() + '<span>' + esc(cfg.buttonText) + '</span>' });
        b.onclick = function () { item.price = mainPrice(); wishToggle(item); };
        insertAfter(b, anchor);
      }
    }
    var fab = root(el('button', { 'class': 'tw-wish-fab ' + cfg.position, type: 'button', 'aria-label': 'Ver favoritos', html: heartSVG() + '<b>0</b>' }));
    drawer = root(el('div', { 'class': 'tw-drawer', role: 'dialog', 'aria-label': cfg.title, html: '<h3>' + esc(cfg.title) + '</h3><div class="tw-drawer-list"></div>' }));
    drawer.appendChild(el('button', { 'class': 'tw-x', 'aria-label': 'Cerrar', text: '×', onclick: function () { drawer.classList.remove('on'); } }));
    fab.onclick = wishOpen;
    wishRender();
  }

  /* ================================================================== */
  /* 10. Antes y después · Carrusel de media · 360°                       */
  /* ================================================================== */
  function itemsFor(list) { var ctx = currentCtx(); return (list || []).filter(function (it) { return it && matches(it, ctx); }); }
  function linesOf(v) { return (Array.isArray(v) ? v : String(v || '').split(/\n|,(?=\s*https?:)/)).map(function (s) { return safeUrl(s); }).filter(Boolean); }
  function sectionAnchor() { return $$(S.productDescription).filter(function (n) { return !n.closest(S.card); })[0] || $('.tw-tabs') || mainForm(); }

  function beforeAfter() {
    var cfg = C.beforeAfter;
    if (!cfg.enabled || !isProductPage()) return;
    var it = itemsFor(cfg.items)[0];
    if (!it || !safeUrl(it.before) || !safeUrl(it.after)) return;
    var after = el('div', { 'class': 'tw-ba-after', html: '<img src="' + esc(it.after) + '" alt="Después">' });
    var handle = el('div', { 'class': 'tw-ba-h' });
    var box = el('div', { 'class': 'tw-ba', html: '<img src="' + esc(it.before) + '" alt="Antes"><span class="tw-ba-l" style="right:10px">Antes</span>' }, []);
    box.appendChild(after); after.appendChild(el('span', { 'class': 'tw-ba-l', style: 'left:10px', text: 'Después' })); box.appendChild(handle);
    var wrap = el('div', { 'class': 'tw-ba-wrap tw-root' }, [cfg.title ? el('h4', { text: cfg.title }) : null, box]);
    var anchor = sectionAnchor(); if (!anchor) return;
    insertAfter(wrap, anchor.closest('.tw-tabs') || anchor);
    function size() { var w = box.offsetWidth; $('img', after).style.width = w + 'px'; }
    function set(x) { var r = box.getBoundingClientRect(); var p = Math.max(0, Math.min(1, (x - r.left) / r.width)); after.style.width = p * 100 + '%'; handle.style.left = p * 100 + '%'; }
    var drag = false;
    box.addEventListener('pointerdown', function (e) { drag = true; box.setPointerCapture(e.pointerId); set(e.clientX); });
    box.addEventListener('pointermove', function (e) { if (drag) set(e.clientX); });
    box.addEventListener('pointerup', function () { drag = false; });
    window.addEventListener('resize', size); setTimeout(size, 50); $('img', box).addEventListener('load', size);
  }

  function mediaCarousel() {
    var cfg = C.media;
    if (!cfg.enabled || !isProductPage()) return;
    var urls = [];
    itemsFor(cfg.items).forEach(function (it) { urls = urls.concat(linesOf(it.urls)); });
    if (!urls.length) return;
    var strip = el('div', { 'class': 'tw-strip' });
    urls.forEach(function (u) {
      var isVid = /\.(mp4|webm|mov)(\?|$)/i.test(u);
      strip.appendChild(el('div', { 'class': 'tw-media-item', html: isVid ? '<video src="' + esc(u) + '" muted loop playsinline autoplay preload="metadata"></video>' : '<img src="' + esc(u) + '" alt="" loading="lazy">' }));
    });
    var wrap = el('div', { 'class': 'tw-media tw-root' }, [cfg.title ? el('h4', { text: cfg.title }) : null, strip]);
    var anchor = sectionAnchor(); if (!anchor) return;
    insertAfter(wrap, $('.tw-ba-wrap') || anchor.closest('.tw-tabs') || anchor);
  }

  function view360() {
    var cfg = C.view360;
    if (!cfg.enabled || !isProductPage()) return;
    var it = itemsFor(cfg.items)[0];
    var frames = it ? linesOf(it.urls) : [];
    if (frames.length < 2) return;
    var anchor = mainForm(); if (!anchor) return;
    insertBefore(el('button', { 'class': 'tw-btn ghost tw-root', type: 'button', text: cfg.buttonText, style: 'margin:8px 0', onclick: function () {
      emit('view360_open', null);
      frames.forEach(function (f) { var i = new Image(); i.src = f; });
      var img = el('img', { src: frames[0], alt: 'Vista 360°' });
      var box = el('div', { 'class': 'tw-360' }, [img, el('span', { 'class': 'tw-360-hint', text: '⇆ Arrastrá para girar' })]);
      openModal(box, { cls: 'media' });
      var idx = 0, startX = null, startIdx = 0, step = Math.max(4, 300 / frames.length);
      box.addEventListener('pointerdown', function (e) { startX = e.clientX; startIdx = idx; box.setPointerCapture(e.pointerId); });
      box.addEventListener('pointermove', function (e) {
        if (startX == null) return;
        var d = Math.round((e.clientX - startX) / step);
        idx = ((startIdx - d) % frames.length + frames.length) % frames.length;
        img.src = frames[idx];
      });
      box.addEventListener('pointerup', function () { startX = null; });
    } }), anchor);
  }

  /* ================================================================== */
  /* 11. Carrusel de reels en el home                                    */
  /* ================================================================== */
  // % por transferencia que cobra la tienda, leído de los productos de la página: si cambia en Tiendanube, cambia solo.
  // Si la página no lo trae, vale el del panel (0 = no mostrar).
  function storeTransferPct(fallback) {
    if (!(Number(fallback) > 0)) return 0;
    var nodes = $$('[data-variants]');
    for (var i = 0; i < nodes.length; i++) {
      var v; try { v = JSON.parse(nodes[i].getAttribute('data-variants'))[0]; } catch (e) { continue; }
      var full = v && Number(v.price_number), txt = v && v.price_with_payment_discount_short;
      var off = txt ? Number(String(txt).replace(/[^\d,]/g, '').replace(',', '.')) : 0;
      if (full > 0 && off > 0 && off <= full) return Math.round((1 - off / full) * 100);
    }
    return Number(fallback);
  }
  function reels() {
    var cfg = C.reels;
    var transferPct = storeTransferPct(cfg.transferDiscount);
    if (!cfg.enabled || !(isHome() || PREVIEW && window.TW_PREVIEW_PAGE === 'home')) return;
    var items = (cfg.items || []).filter(function (it) { return it && safeUrl(it.video); });
    if (!items.length) return;
    var ids = items.map(function (it) { return it.productId; }).filter(Boolean).join(',');
    var load = PREVIEW || !ids ? Promise.resolve({}) : getJSON('/api/products?ids=' + encodeURIComponent(ids)).catch(function () { return {}; });
    load.then(function (products) {
      var strip = el('div', { 'class': 'tw-strip' });
      var ICON_MUTED = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="m23 9-6 6M17 9l6 6"/></svg>';
      var ICON_SOUND = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/></svg>';
      var ICON_FULL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/></svg>';
      function fmt(n) { return '$ ' + Number(n).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
      // Visor en grande: un slide con todos los videos (flechas, deslizar con el dedo o teclado)
      function openViewer(start) {
        $$('.tw-reels video').forEach(function (v) { v.muted = true; });
        $$('.tw-reels .tw-reel-ctl.r').forEach(function (b) { b.innerHTML = ICON_MUTED; });
        var cfgR = C.reels, soundOn = true, cur = -1;
        var ARW = function (d) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="' + (d < 0 ? 'm15 18-6-6 6-6' : 'm9 18 6-6-6-6') + '"/></svg>'; };
        var track = el('div', { 'class': 'tw-rx-track' });
        function play(v) { var pr = v.play(); if (pr && pr.catch) pr.catch(function () { v.muted = true; v.play().catch(function () {}); }); }
        var slides = items.map(function (it) {
          var p = products[it.productId] || (PREVIEW ? { name: 'Producto de ejemplo', price: '$ 24.990', priceValue: 24990, url: '#', image: '' } : null);
          var sl = el('div', { 'class': 'tw-rx-slide' });
          var vw = el('div', { 'class': 'tw-rx-vid', html: '<video src="' + esc(it.video) + '"' + (safeUrl(it.poster) ? ' poster="' + esc(it.poster) + '"' : '') + ' loop playsinline preload="metadata"></video>' });
          var v = $('video', vw);
          var snd = el('button', { 'class': 'tw-rx-snd', type: 'button', 'aria-label': 'Sonido', html: ICON_SOUND });
          snd.onclick = function (e) {
            e.stopPropagation(); soundOn = !soundOn;
            slides.forEach(function (x) { x.snd.innerHTML = soundOn ? ICON_SOUND : ICON_MUTED; });
            v.muted = !soundOn; if (soundOn) play(v);
          };
          vw.onclick = function () { if (v.paused) play(v); else v.pause(); };
          vw.appendChild(snd);
          sl.appendChild(vw);
          if (p) {
            var url = safeUrl(p.url) || '#';
            var info = el('div', { 'class': 'tw-rx-info' });
            info.innerHTML = (cfgR.showThumb && safeUrl(p.image) ? '<img src="' + esc(p.image) + '" alt="">' : '') +
              '<a class="tw-rx-txt" href="' + esc(url) + '"><span class="tw-rx-name">' + esc(p.name) + '</span><b>' + (p.priceValue ? fmt(p.priceValue) : esc(p.price || '')) + '</b></a>';
            var buy = el('a', { 'class': 'tw-rx-buy', href: url, text: cfgR.buttonText, style: 'background:' + cfgR.buttonBg + ';color:' + cfgR.buttonColor });
            buy.addEventListener('click', function () { emit('reel_click', { product: it.productId }); });
            info.appendChild(buy);
            sl.appendChild(info);
          }
          track.appendChild(sl);
          return { s: sl, v: v, snd: snd };
        });
        var many = slides.length > 1;
        var prev = el('button', { 'class': 'tw-rx-nav', type: 'button', 'aria-label': 'Video anterior', html: ARW(-1) });
        var next = el('button', { 'class': 'tw-rx-nav', type: 'button', 'aria-label': 'Video siguiente', html: ARW(1) });
        var wrapV = el('div', { 'class': 'tw-rx' + (many ? '' : ' one') }, [prev, track, next]);
        function activate(i) {
          if (i === cur) return; cur = i;
          slides.forEach(function (x, j) {
            if (j === i) { x.v.muted = !soundOn; play(x.v); }
            else { x.v.pause(); try { x.v.currentTime = 0; } catch (e) {} }
          });
        }
        function goTo(i, smooth) {
          i = (i + slides.length) % slides.length; // al final vuelve al primero
          track.scrollTo({ left: slides[i].s.offsetLeft - track.offsetLeft, behavior: smooth ? 'smooth' : 'auto' });
          activate(i);
        }
        prev.onclick = function () { goTo(cur - 1, true); };
        next.onclick = function () { goTo(cur + 1, true); };
        var t;
        track.addEventListener('scroll', function () {
          clearTimeout(t);
          t = setTimeout(function () { activate(Math.max(0, Math.min(slides.length - 1, Math.round(track.scrollLeft / track.clientWidth)))); }, 90);
        }, { passive: true });
        function onKey(e) { if (e.key === 'ArrowRight') goTo(cur + 1, true); else if (e.key === 'ArrowLeft') goTo(cur - 1, true); }
        document.addEventListener('keydown', onKey);
        openModal(wrapV, { cls: 'reel', ovCls: 'tw-ov-reel', onClose: function () {
          document.removeEventListener('keydown', onKey);
          slides.forEach(function (x) { x.v.pause(); });
        } });
        requestAnimationFrame(function () { goTo(start < 0 ? 0 : start, false); });
        emit('reel_open', { product: (items[start] || {}).productId });
      }
      function buildCard(it) {
        var p = products[it.productId] || (PREVIEW ? { name: 'Producto de ejemplo', price: '$ 24.990', priceValue: 24990, url: '#', image: '' } : null);
        var card = el('div', { 'class': 'tw-reel' });
        // Portada (primer cuadro) para que nunca se vea negro; el video se carga recién al acercarse a la pantalla
        var vbox = el('div', { 'class': 'tw-reel-vid', html: '<video data-src="' + esc(it.video) + '"' + (safeUrl(it.poster) ? ' poster="' + esc(it.poster) + '"' : '') + ' muted loop playsinline preload="none"></video>' });
        if (safeUrl(it.poster)) vbox.style.background = '#111 url("' + esc(it.poster) + '") center/cover no-repeat';
        var video = $('video', vbox);
        var snd = el('button', { 'class': 'tw-reel-ctl r', type: 'button', 'aria-label': 'Activar sonido', html: ICON_MUTED });
        snd.onclick = function () {
          var on = video.muted;
          $$('.tw-reels video').forEach(function (v) { v.muted = true; });
          $$('.tw-reels .tw-reel-ctl.r').forEach(function (b) { b.innerHTML = ICON_MUTED; });
          video.muted = !on; snd.innerHTML = on ? ICON_SOUND : ICON_MUTED;
          if (on) { var pr = video.play(); if (pr && pr.catch) pr.catch(function () {}); }
        };
        var full = el('button', { 'class': 'tw-reel-ctl l', type: 'button', 'aria-label': 'Ver en grande', html: ICON_FULL });
        full.onclick = function () { openViewer(items.indexOf(it)); };
        vbox.appendChild(full); vbox.appendChild(snd);
        card.appendChild(vbox);
        if (p) {
          var cfgR = C.reels, url = safeUrl(p.url) || '#';
          var meta = el('div', { 'class': 'tw-reel-meta' });
          meta.innerHTML = '<a class="tw-reel-prod" href="' + esc(url) + '">' + (cfgR.showThumb && safeUrl(p.image) ? '<img src="' + esc(p.image) + '" alt="" loading="lazy">' : '') + '<span class="tw-reel-name">' + esc(p.name) + '</span></a>' +
            '<div class="tw-reel-price">' + (p.priceValue ? fmt(p.priceValue) : esc(p.price || '')) + '</div>' +
            (cfgR.installmentsText ? '<div class="tw-reel-inst" style="color:' + esc(cfgR.installmentsColor) + '">' + esc(cfgR.installmentsText) + '</div>' : '') +
            (transferPct > 0 && p.priceValue ? '<div class="tw-reel-tr" style="color:' + esc(cfgR.transferColor) + '">' + fmt(p.priceValue * (1 - transferPct / 100)) + ' ' + esc(cfgR.transferText) + '</div>' : '');
          var buy = el('a', { 'class': 'tw-reel-buy', href: url, text: cfgR.buttonText, style: 'background:' + cfgR.buttonBg + ';color:' + cfgR.buttonColor });
          buy.addEventListener('click', function () { emit('reel_click', { product: it.productId }); });
          meta.appendChild(buy);
          card.appendChild(meta);
        }
        return card;
      }
      // Scroll infinito: tres copias de los videos; al acercarse a un borde se salta en silencio a la copia del medio
      var loop = cfg.loop !== false && items.length > 1;
      for (var cpy = 0; cpy < (loop ? 3 : 1); cpy++) items.forEach(function (it) { strip.appendChild(buildCard(it)); });
      var box = el('div', { 'class': 'tw-reels-box' }, [strip]);
      var wrap = el('section', { 'class': 'tw-reels tw-root' }, [cfg.title ? el('h4', { text: cfg.title }) : null, box]);
      var cw = Math.min(600, Math.max(120, Number(cfg.cardWidth) || 240));
      var mw = Math.min(95, Math.max(30, Number(cfg.mobileWidth) || 60));
      wrap.style.setProperty('--tw-reel-w', cw + 'px');
      wrap.style.setProperty('--tw-reel-mw', mw + 'vw');
      function cardW() { var c = strip.firstChild; return c ? c.getBoundingClientRect().width : cw; }
      function step() { return cardW() + (parseFloat(getComputedStyle(strip).columnGap) || 20); }
      function atEnd() { return strip.scrollLeft + strip.clientWidth >= strip.scrollWidth - 4; }
      function go(dir) {
        if (loop) strip.scrollBy({ left: dir * step() });
        else if (dir > 0 && atEnd()) strip.scrollTo({ left: 0 });
        else if (dir < 0 && strip.scrollLeft <= 4) strip.scrollTo({ left: strip.scrollWidth });
        else strip.scrollBy({ left: dir * step() });
      }
      if (cfg.arrows) {
        var ARROW = function (d) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="' + (d < 0 ? 'm15 18-6-6 6-6' : 'm9 18 6-6-6-6') + '"/></svg>'; };
        var prev = el('button', { 'class': 'tw-reel-nav p', type: 'button', 'aria-label': 'Anterior', html: ARROW(-1) });
        var next = el('button', { 'class': 'tw-reel-nav n', type: 'button', 'aria-label': 'Siguiente', html: ARROW(1) });
        prev.onclick = function () { go(-1); restart(); }; next.onclick = function () { go(1); restart(); };
        box.appendChild(prev); box.appendChild(next);
        var sync = function () {
          var fits = strip.scrollWidth <= strip.clientWidth + 4;
          prev.disabled = fits || (!loop && !cfg.autoplay && strip.scrollLeft <= 4);
          next.disabled = fits || (!loop && !cfg.autoplay && atEnd());
          wrap.style.setProperty('--tw-reel-h', (cardW() * 16 / 9 / 2) + 'px');
        };
        strip.addEventListener('scroll', sync, { passive: true });
        window.addEventListener('resize', sync);
        setTimeout(sync, 0);
      }
      if (loop) {
        var setW = function () { return strip.scrollWidth / 3; };
        var jump = function (x) { strip.style.scrollBehavior = 'auto'; strip.style.scrollSnapType = 'none'; strip.scrollLeft = x; requestAnimationFrame(function () { strip.style.scrollBehavior = ''; strip.style.scrollSnapType = ''; }); };
        var fixT;
        strip.addEventListener('scroll', function () {
          clearTimeout(fixT);
          fixT = setTimeout(function () {
            var w = setW(); if (!w) return;
            if (strip.scrollLeft < w * 0.5) jump(strip.scrollLeft + w);
            else if (strip.scrollLeft > w * 1.5) jump(strip.scrollLeft - w);
          }, 120);
        }, { passive: true });
        var toMiddle = function () { jump(setW()); };
        setTimeout(toMiddle, 50); window.addEventListener('load', toMiddle); window.addEventListener('resize', debounce(toMiddle, 250));
      }
      var timer = null, paused = false;
      function restart() {
        if (!cfg.autoplay) return;
        clearInterval(timer);
        var secs = Math.max(2, Number(cfg.autoplaySeconds) || 4);
        timer = setInterval(function () { if (!paused && !document.hidden && strip.scrollWidth > strip.clientWidth + 4) go(1); }, secs * 1000);
      }
      if (cfg.autoplay) {
        box.addEventListener('mouseenter', function () { paused = true; });
        box.addEventListener('mouseleave', function () { paused = false; });
        strip.addEventListener('touchstart', function () { paused = true; }, { passive: true });
        strip.addEventListener('touchend', function () { setTimeout(function () { paused = false; restart(); }, 2000); }, { passive: true });
        restart();
      }
      var anchor = cfg.anchor ? $(cfg.anchor) : null;
      if (anchor && cfg.position === 'before') insertBefore(wrap, anchor);
      else if (anchor) insertAfter(wrap, anchor);
      else if (cfg.position === 'top') { var main = $('main') || document.body; main.insertBefore(wrap, main.firstChild); }
      else { var footer = $('footer'); if (footer) insertBefore(wrap, footer); else document.body.appendChild(wrap); }
      function load(v) { if (!v.getAttribute('src') && v.getAttribute('data-src')) { v.src = v.getAttribute('data-src'); v.preload = 'auto'; } }
      if ('IntersectionObserver' in window) {
        // Empieza a bajar el video una tarjeta y media antes de que aparezca
        var near = new IntersectionObserver(function (en) { en.forEach(function (x) { if (x.isIntersecting) { load(x.target); near.unobserve(x.target); } }); }, { root: strip, rootMargin: '0px 60%' });
        var io = new IntersectionObserver(function (en) { en.forEach(function (x) { var v = x.target; if (x.isIntersecting) { load(v); var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); } else v.pause(); }); }, { threshold: 0.5 });
        // Espera a que el carrusel se ubique en la copia del medio antes de decidir qué cargar
        setTimeout(function () { $$('video', wrap).forEach(function (v) { near.observe(v); io.observe(v); }); }, 250);
      } else $$('video', wrap).forEach(load);
    });
  }

  /* ================================================================== */
  /* 11b. Reseñas                                                        */
  /* ================================================================== */
  function starsHTML(r) {
    var full = Math.round(Number(r) || 0), out = '';
    for (var i = 1; i <= 5; i++) out += '<span class="' + (i <= full ? '' : 'off') + '">★</span>';
    return '<span class="tw-stars" aria-label="' + (Math.round(Number(r) * 10) / 10) + ' de 5 estrellas">' + out + '</span>';
  }
  function ago(d) {
    var days = Math.max(0, Math.round((Date.now() - new Date(d)) / 86400000));
    if (days < 1) return 'hoy'; if (days < 2) return 'ayer'; if (days < 30) return 'hace ' + days + ' días';
    if (days < 365) { var m = Math.round(days / 30); return 'hace ' + m + (m === 1 ? ' mes' : ' meses'); }
    var y = Math.round(days / 365); return 'hace ' + y + (y === 1 ? ' año' : ' años');
  }
  var demoReviews = { count: 3, avg: 4.7, dist: [0, 0, 0, 1, 2], items: [
    { author: 'Lucía M.', rating: 5, body: 'Excelente calidad, el talle es perfecto.', verified: true, variant: 'M, Negro', images: [], created_at: new Date(Date.now() - 5 * 86400000) },
    { author: 'Carla G.', rating: 5, body: 'Muy cómoda, la uso todos los días.', verified: true, variant: 'L, Natural', images: [], created_at: new Date(Date.now() - 40 * 86400000), reply: '¡Gracias Carla!' },
    { author: 'Paula R.', rating: 4, body: 'Linda, pero pediría un talle más.', verified: false, variant: '', images: [], created_at: new Date(Date.now() - 90 * 86400000) }
  ] };
  function reviewsWidget() {
    var cfg = C.reviews;
    if (!cfg.enabled) return;
    if (cfg.onCards && (SERVER || PREVIEW)) {
      var cardsDone = {};
      var decorate = function () {
        var ids = $$(S.card).map(function (c) { return c.getAttribute('data-product-id'); }).filter(function (id) { return id && !cardsDone[id]; });
        ids = ids.filter(function (v, i, a) { return a.indexOf(v) === i; }).slice(0, 60);
        if (!ids.length) return;
        ids.forEach(function (id) { cardsDone[id] = true; });
        var src = PREVIEW ? Promise.resolve(ids.reduce(function (m, id) { m[id] = { n: 12, avg: 4.8 }; return m; }, {})) : getJSON('/api/reviews/summary?ids=' + ids.join(','));
        src.then(function (map) {
          $$(S.card).forEach(function (card) {
            var id = card.getAttribute('data-product-id'), sm = map && map[id];
            if (card.__twrv || ids.indexOf(id) === -1) return;
            card.__twrv = true;
            var nameEl = $(S.cardName, card);
            if (!nameEl) return;
            // Sin opiniones: mismo alto pero invisible, para que precios y botones queden parejos en todas las tarjetas
            if (sm && sm.n) insertAfter(el('div', { 'class': 'tw-rv-card tw-root', html: starsHTML(sm.avg) + '<span>(' + sm.n + ')</span>' }), nameEl);
            else insertAfter(el('div', { 'class': 'tw-rv-card tw-rv-none tw-root', 'aria-hidden': 'true', html: starsHTML(5) + '<span>(0)</span>' }), nameEl);
          });
        }).catch(function () {});
      };
      decorate();
      if ('MutationObserver' in window) new MutationObserver(debounce(decorate, 400)).observe(document.body, { childList: true, subtree: true });
    }
    if (!isProductPage() || !(productId() || PREVIEW)) return;
    var page = 1, data = null;
    var wrap = el('section', { 'class': 'tw-rv tw-root', id: 'tw-reviews' });
    var list = el('div', { 'class': 'tw-rv-list' });
    var more = el('button', { 'class': 'tw-btn ghost tw-rv-more', type: 'button', text: 'Ver más opiniones' });
    function itemHTML(r) {
      var imgs = (r.images || []).filter(function (u) { return safeUrl(u); });
      return '<div class="tw-rv-head">' + starsHTML(r.rating) + '<b>' + esc(r.author) + '</b>' + (r.verified ? '<span class="tw-rv-ver">✓ Compra verificada</span>' : '') + '<span class="tw-rv-date">' + ago(r.created_at) + '</span></div>' +
        (r.variant ? '<div class="tw-rv-var">' + esc(r.variant) + '</div>' : '') + '<div class="tw-rv-body">' + esc(r.body || '') + '</div>' +
        (imgs.length ? '<div class="tw-rv-imgs">' + imgs.map(function (u) { return '<img src="' + esc(u) + '" alt="Foto de la reseña" loading="lazy">'; }).join('') + '</div>' : '') +
        (r.reply ? '<div class="tw-rv-reply"><b>Respuesta de la tienda:</b> ' + esc(r.reply) + '</div>' : '');
    }
    function render(d, append) {
      if (!append) {
        wrap.innerHTML = '';
        var head = el('div', { 'class': 'tw-rv-top' });
        if (cfg.title) head.appendChild(el('h4', { text: cfg.title }));
        if (cfg.allowWrite) head.appendChild(el('button', { 'class': 'tw-btn ghost tw-rv-write', type: 'button', text: cfg.writeText || 'Escribir una opinión', onclick: writeReview }));
        wrap.appendChild(head);
        var total = d.count || 0;
        if (!total) { wrap.appendChild(el('p', { 'class': 'tw-rv-empty', text: cfg.emptyText || 'Todavía no hay opiniones de este producto. ¡Contanos qué te pareció!' })); return; }
        var bars = [5, 4, 3, 2, 1].map(function (n) { var c = d.dist[n - 1] || 0; return '<div class="tw-rv-bar"><span>' + n + '★</span><i><span style="width:' + (total ? Math.round(c / total * 100) : 0) + '%"></span></i><span>' + c + '</span></div>'; }).join('');
        wrap.appendChild(el('div', { 'class': 'tw-rv-sum', html: '<div class="tw-rv-avg"><b>' + d.avg.toLocaleString('es-AR') + '</b>' + starsHTML(d.avg) + '<br><small>' + total + (total === 1 ? ' opinión' : ' opiniones') + '</small></div><div class="tw-rv-bars">' + bars + '</div>' }));
        wrap.appendChild(list);
        list.innerHTML = '';
      }
      d.items.forEach(function (r) { list.appendChild(el('div', { 'class': 'tw-rv-item', html: itemHTML(r) })); });
      $$('.tw-rv-imgs img', list).forEach(function (im) { im.onclick = function () { openModal(el('img', { src: im.src, 'class': 'tw-full', alt: '' }), { cls: 'media' }); }; });
      var shown = list.children.length;
      if (shown < d.count && !PREVIEW) { if (!more.parentNode) wrap.appendChild(more); } else if (more.parentNode) more.remove();
    }
    more.onclick = function () {
      more.disabled = true; page++;
      getJSON('/api/reviews?p=' + productId() + '&page=' + page + '&per=' + cfg.perPage).then(function (d) { more.disabled = false; render(d, true); }).catch(function () { more.disabled = false; });
    };
    function writeReview() {
      var rating = 0, images = [];
      var box = el('div', { 'class': 'tw-rvf' });
      box.appendChild(el('h3', { text: cfg.writeText || 'Escribir una opinión' }));
      box.appendChild(el('p', { 'class': 'tw-rvf-prod', text: productName() }));
      var stars = el('div', { 'class': 'tw-rvf-stars', role: 'radiogroup', 'aria-label': 'Calificación' });
      var labels = ['', 'No me gustó', 'Podría ser mejor', 'Está bien', 'Me gustó', '¡Me encantó!'];
      var lbl = el('div', { 'class': 'tw-rvf-lbl' });
      function paint() { $$('button', stars).forEach(function (b, i) { b.classList.toggle('on', i < rating); b.setAttribute('aria-checked', String(i + 1 === rating)); }); lbl.textContent = labels[rating] || ''; }
      [1, 2, 3, 4, 5].forEach(function (n) { stars.appendChild(el('button', { type: 'button', role: 'radio', 'aria-label': n + ' estrellas', text: '★', onclick: function () { rating = n; paint(); } })); });
      var nameIn = el('input', { 'class': 'tw-in', type: 'text', placeholder: 'Tu nombre', maxlength: '60', autocomplete: 'name' });
      var emailIn = el('input', { 'class': 'tw-in', type: 'email', placeholder: 'Tu email (opcional, no se publica)', autocomplete: 'email' });
      var bodyIn = el('textarea', { 'class': 'tw-in', rows: '4', maxlength: '2000', placeholder: '¿Qué te gustó? ¿Cómo te quedó el talle?' });
      var trap = el('input', { type: 'text', name: 'website', tabindex: '-1', autocomplete: 'off', style: 'position:absolute;left:-9999px;opacity:0;height:0', 'aria-hidden': 'true' });
      var photos = el('div', { 'class': 'tw-rvf-ph' });
      var file = el('input', { type: 'file', accept: 'image/*', multiple: 'multiple', style: 'display:none' });
      var add = el('label', { 'class': 'tw-rvf-add' }, ['📷 Agregar fotos', file]);
      function drawPh() {
        photos.innerHTML = '';
        images.forEach(function (d, ix) { photos.appendChild(el('div', { 'class': 'tw-rvf-th' }, [el('img', { src: d, alt: '' }), el('button', { type: 'button', 'aria-label': 'Quitar', text: '×', onclick: function () { images.splice(ix, 1); drawPh(); } })])); });
        if (images.length < 3) photos.appendChild(add);
      }
      file.onchange = function () {
        [].slice.call(file.files, 0, 3 - images.length).forEach(function (f) {
          var r = new FileReader();
          r.onload = function () { var im = new Image(); im.onload = function () { var sc = Math.min(1, 1200 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * sc); c.height = Math.round(im.height * sc); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); if (images.length < 3) { images.push(c.toDataURL('image/jpeg', 0.82)); drawPh(); } }; im.src = r.result; };
          r.readAsDataURL(f);
        });
        file.value = '';
      };
      drawPh();
      var err = el('div', { 'class': 'tw-err' });
      var send = el('button', { 'class': 'tw-btn', type: 'button', text: 'Enviar opinión', style: 'width:100%' });
      [stars, lbl, nameIn, emailIn, bodyIn, trap, photos, send, err].forEach(function (n) { box.appendChild(n); });
      var m = openModal(box, { cls: 'tw-rvf-modal' });
      send.onclick = function () {
        err.textContent = '';
        if (!rating) { err.textContent = 'Elegí de 1 a 5 estrellas.'; return; }
        if (nameIn.value.trim().length < 2) { err.textContent = 'Escribí tu nombre.'; nameIn.focus(); return; }
        if (bodyIn.value.trim().length < 5) { err.textContent = 'Contanos un poco más en tu opinión.'; bodyIn.focus(); return; }
        if (PREVIEW) { box.innerHTML = '<div class="tw-rvf-done">' + ico('check') + '<p>' + escI(cfg.thanksText) + '</p></div>'; return; }
        send.disabled = true; send.textContent = 'Enviando…';
        postJSON('/api/reviews/submit', { product_id: productId(), product_name: productName(), rating: rating, name: nameIn.value, email: emailIn.value, body: bodyIn.value, images: images, website: trap.value })
          .then(function () { emit('review_submit', { rating: rating }); box.innerHTML = '<div class="tw-rvf-done">' + ico('check') + '<p>' + escI(cfg.thanksText) + '</p></div>'; })
          .catch(function (e) { err.textContent = e.message; send.disabled = false; send.textContent = 'Enviar opinión'; });
      };
      return m;
    }
    var load = PREVIEW ? Promise.resolve(demoReviews) : getJSON('/api/reviews?p=' + productId() + '&per=' + cfg.perPage);
    load.then(function (d) {
      data = d;
      if (!d.count && !cfg.allowWrite) return;
      var anchor = sectionAnchor(); if (!anchor) return;
      insertAfter(wrap, $('.tw-media') || $('.tw-ba-wrap') || anchor.closest('.tw-tabs') || anchor);
      render(d);
      if (cfg.underTitle && d.count) {
        var h1 = $$(S.productName).filter(function (n) { return !n.closest(S.card); })[0];
        if (h1) insertAfter(el('button', { 'class': 'tw-rv-mini tw-root', type: 'button', html: starsHTML(d.avg) + '<span>' + d.avg.toLocaleString('es-AR') + ' (' + d.count + ' opiniones)</span>', onclick: function () { wrap.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }), h1);
      }
    }).catch(function () {});
  }


  /* ================================================================== */
  /* Pedido de reseña: el link del email/WhatsApp abre la tienda con     */
  /* ?opinar=TOKEN y acá se muestra el formulario encima                 */
  /* ================================================================== */
  function reviewLink() {
    var q = {};
    location.search.replace(/^\?/, '').split('&').forEach(function (kv) { var i = kv.indexOf('='); if (i > 0) q[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1)); });
    var token = q.opinar;
    if (!/^[a-f0-9]{32}$/.test(token || '') || !SERVER) return;
    if (C.popup) C.popup.enabled = false; // que no se superponga el popup de bienvenida
    var labels = ['', 'No me gustó', 'Podría ser mejor', 'Está bien', 'Me gustó', '¡Me encantó!'];
    function resize(file, cb) {
      var r = new FileReader();
      r.onload = function () { var im = new Image(); im.onload = function () { var sc = Math.min(1, 1200 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * sc); c.height = Math.round(im.height * sc); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); cb(c.toDataURL('image/jpeg', 0.82)); }; im.onerror = function () { cb(null); }; im.src = r.result; };
      r.readAsDataURL(file);
    }
    function url(path) { return SERVER.api + '/api/rr/' + token + path; }
    fetch(url('?store=' + encodeURIComponent(SERVER.store) + (q.p ? '&p=' + encodeURIComponent(q.p) : '') + (q.s ? '&s=' + encodeURIComponent(q.s) : '')), { credentials: 'omit' })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Error'); return j; }); })
      .then(function (D) {
        var box = el('div', { 'class': 'tw-rr' });
        box.appendChild(el('h3', { text: '¿Qué te pareció tu compra?' }));
        box.appendChild(el('p', { 'class': 'tw-rr-sub', text: 'Tu opinión ayuda a otras personas a elegir. Solo se publican tu nombre y la inicial de tu apellido.' }));
        if (D.pct) box.appendChild(el('div', { 'class': 'tw-rr-promo', html: ico('camera') + ' <b>Subí una foto de tu producto y te regalamos un ' + esc(D.pct) + '% OFF</b> para tu próxima compra.' }));
        var state = D.products.map(function (p) { return { p: p, rating: p.rating || 0, images: [] }; });
        state.forEach(function (st) {
          var p = st.p, card = el('div', { 'class': 'tw-rr-card', 'data-pid': String(p.id) });
          var img = p.image ? el('img', { src: p.image, alt: '' }) : null;
          if (img) img.onerror = function () { img.style.visibility = 'hidden'; };
          card.appendChild(el('div', { 'class': 'tw-rr-prod' }, [img, el('div', {}, [el('b', { text: p.name }), p.variant ? el('small', { text: p.variant }) : null])]));
          var stars = el('div', { 'class': 'tw-rvf-stars', role: 'radiogroup', 'aria-label': 'Calificación' }), lbl = el('div', { 'class': 'tw-rvf-lbl' });
          function paint() { $$('button', stars).forEach(function (b, i) { b.classList.toggle('on', i < st.rating); b.setAttribute('aria-checked', String(i + 1 === st.rating)); }); lbl.textContent = labels[st.rating] || ''; }
          [1, 2, 3, 4, 5].forEach(function (n) { stars.appendChild(el('button', { type: 'button', role: 'radio', 'aria-label': n + ' estrellas', text: '★', onclick: function () { st.rating = n; paint(); } })); });
          st.ta = el('textarea', { 'class': 'tw-in', rows: '3', maxlength: '2000', placeholder: '¿Qué te gustó? ¿Cómo te quedó el talle? (opcional)' });
          st.ta.value = p.body || '';
          var ph = el('div', { 'class': 'tw-rvf-ph' }), file = el('input', { type: 'file', accept: 'image/*', multiple: 'multiple', style: 'display:none' });
          var add = el('label', { 'class': 'tw-rvf-add' }, ['📷 Agregar fotos', file]);
          function drawPh() {
            ph.innerHTML = '';
            st.images.forEach(function (d, ix) { ph.appendChild(el('div', { 'class': 'tw-rvf-th' }, [el('img', { src: d, alt: '' }), el('button', { type: 'button', 'aria-label': 'Quitar', text: '×', onclick: function () { st.images.splice(ix, 1); drawPh(); } })])); });
            if (st.images.length < 3) ph.appendChild(add);
          }
          file.onchange = function () { [].slice.call(file.files, 0, 3 - st.images.length).forEach(function (f) { resize(f, function (d) { if (d && st.images.length < 3) { st.images.push(d); drawPh(); } }); }); file.value = ''; };
          drawPh(); paint();
          [stars, lbl, st.ta, ph].forEach(function (n) { card.appendChild(n); });
          box.appendChild(card);
        });
        var nameIn = el('input', { 'class': 'tw-in', type: 'text', placeholder: 'Tu nombre', maxlength: '60', autocomplete: 'name' });
        nameIn.value = D.author || '';
        box.appendChild(el('div', { 'class': 'tw-rr-card' }, [el('label', { 'class': 'tw-rr-lbl', text: 'Tu nombre' }), nameIn, el('small', { 'class': 'tw-rr-note', text: 'Se publica como "Nombre A.". Tu email no se muestra.' })]));
        var err = el('div', { 'class': 'tw-err' }), send = el('button', { 'class': 'tw-btn', type: 'button', text: 'Enviar mi opinión', style: 'width:100%' });
        box.appendChild(send); box.appendChild(err);
        var m = openModal(box, { cls: 'tw-rr-modal' });
        send.onclick = function () {
          err.textContent = '';
          var items = state.filter(function (x) { return x.rating; }).map(function (x) { return { product_id: x.p.id, rating: x.rating, body: x.ta.value, images: x.images }; });
          if (!items.length) { err.textContent = 'Tocá las estrellas para calificar al menos un producto.'; return; }
          if (nameIn.value.trim().length < 2) { err.textContent = 'Escribí tu nombre.'; nameIn.focus(); return; }
          send.disabled = true; send.textContent = 'Enviando…';
          fetch(url(''), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ s: SERVER.store, name: nameIn.value, items: items }) })
            .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || 'No se pudo enviar'); return j; }); })
            .then(function (j) {
              emit('review_submit', { source: 'link', photos: items.some(function (x) { return x.images.length; }) });
              var c = j.coupon;
              box.innerHTML = '<div class="tw-rvf-done">' + ico('check') + '<h3>¡Gracias por tu opinión!</h3><p>La vamos a publicar en la tienda en breve.</p></div>';
              if (c) {
                var code = el('div', { 'class': 'tw-rr-code', title: 'Copiar', text: c.code, onclick: function () { if (navigator.clipboard) navigator.clipboard.writeText(c.code); code.textContent = '¡Copiado!'; setTimeout(function () { code.textContent = c.code; }, 1200); } });
                box.appendChild(el('div', { 'class': 'tw-rr-promo', style: 'text-align:center' }, [el('b', { text: '¡Gracias por tu foto! Tu ' + c.pct + '% OFF:' }), code,
                  el('small', { 'class': 'tw-rr-note', text: 'Un solo uso' + (c.expires ? ' · vence el ' + new Date(c.expires).toLocaleDateString('es-AR') : '') + '. También te lo mandamos por email.' })]));
                if (c.url) box.appendChild(el('a', { 'class': 'tw-btn', href: c.url, text: 'Usar mi descuento', style: 'width:100%' }));
              } else {
                if (j.couponError) box.appendChild(el('p', { 'class': 'tw-err', text: j.couponError }));
                box.appendChild(el('button', { 'class': 'tw-btn', type: 'button', text: 'Seguir mirando la tienda', style: 'width:100%', onclick: m.close }));
              }
            })
            .catch(function (e) { err.textContent = e.message; send.disabled = false; send.textContent = 'Enviar mi opinión'; });
        };
        if (D.focus) { var f = $('.tw-rr-card[data-pid="' + D.focus + '"]', box); if (f) setTimeout(function () { f.scrollIntoView({ block: 'center' }); }, 250); }
      })
      .catch(function (e) {
        openModal(el('div', { 'class': 'tw-rr' }, [el('h3', { text: 'Este link ya no está disponible' }), el('p', { 'class': 'tw-rr-sub', text: 'Podés dejar tu opinión desde la página del producto.' })]));
      });
  }

  /* ================================================================== */
  /* 12. WhatsApp                                                        */
  /* ================================================================== */
  function whatsapp() {
    var cfg = C.whatsapp;
    if (!cfg.enabled || !cfg.phone) return;
    function href() {
      var msg = isProductPage() ? String(cfg.productMessage).replace('{product}', productName()).replace('{url}', location.href.split('?')[0]) : cfg.message;
      return 'https://wa.me/' + String(cfg.phone).replace(/\D/g, '') + '?text=' + encodeURIComponent(msg);
    }
    var a = el('a', { href: href(), target: '_blank', rel: 'noopener', 'aria-label': 'Escribinos por WhatsApp',
      html: '<svg width="30" height="30" viewBox="0 0 32 32" fill="#fff" aria-hidden="true"><path d="M16 3C8.8 3 3 8.7 3 15.8c0 2.5.7 4.9 2 7L3 29l6.4-2c2 1.1 4.3 1.7 6.6 1.7 7.2 0 13-5.7 13-12.8S23.2 3 16 3zm0 23.4c-2.1 0-4.1-.6-5.8-1.7l-.4-.2-3.8 1.2 1.2-3.7-.3-.4c-1.2-1.8-1.8-3.8-1.8-5.9C5.1 10 10 5.2 16 5.2S26.9 10 26.9 15.8 22 26.4 16 26.4zm6-7.9c-.3-.2-1.9-.9-2.2-1-.3-.1-.5-.2-.7.2-.2.3-.8 1-1 1.2-.2.2-.4.2-.7.1-.3-.2-1.4-.5-2.6-1.6-1-.9-1.6-1.9-1.8-2.2-.2-.3 0-.5.1-.7l.5-.6c.2-.2.2-.3.3-.6.1-.2 0-.4 0-.6l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4-.3.3-1.2 1.1-1.2 2.7s1.2 3.1 1.4 3.4c.2.2 2.4 3.6 5.7 5 .8.3 1.4.5 1.9.7.8.3 1.5.2 2.1.1.6-.1 1.9-.8 2.2-1.5.3-.7.3-1.4.2-1.5-.1-.2-.3-.3-.6-.4z"/></svg>',
      onclick: function () { a.href = href(); emit('whatsapp_click', null); } });
    var wrap = root(el('div', { 'class': 'tw-wa ' + cfg.position }, [a, cfg.tooltip ? el('span', { 'class': 'tw-wa-tip', text: cfg.tooltip }) : null]));
    wrap.style.bottom = cfg.bottomOffset + 'px';
    // Ocultamos otros botones flotantes de WhatsApp (el del tema u otra app) para que no queden dos
    function hideOthers() {
      $$('a[href*="wa.me"], a[href*="whatsapp.com"], [class*="whatsapp" i], [id*="whatsapp" i]').forEach(function (n) {
        if (n.closest('.tw-root')) return;
        for (var f = n, i = 0; f && f !== document.body && i < 8; f = f.parentElement, i++) {
          if (getComputedStyle(f).position === 'fixed') { f.style.setProperty('display', 'none', 'important'); f.setAttribute('data-tw-hidden-wa', ''); return; }
        }
      });
    }
    hideOthers();
    var hideT = null;
    try {
      new MutationObserver(function () { if (!hideT) hideT = setTimeout(function () { hideT = null; hideOthers(); }, 300); })
        .observe(document.body, { childList: true, subtree: true });
    } catch (e) {}
    if (cfg.position === C.recentSales.position) C.recentSales.position = cfg.position === 'right' ? 'left' : 'right';
    if (cfg.position === 'left' && C.popup.launcher) { var st = el('style', { text: '.tw-launch{left:auto;right:16px}' }); document.head.appendChild(st); }
  }

  // Cuenta cada pedido real de "agregar al carrito" a la tienda (el tema lo hace por AJAX, sin "submit"):
  // página de producto, compra rápida, promos por cantidad, barra fija…
  function trackAddToCart() {
    if (window.__twAtcHook) return;
    window.__twAtcHook = true;
    var last = 0;
    function hit(url, method, body) {
      if (!/\/comprar\/?(\?|$)/.test(String(url || '')) || String(method || 'GET').toUpperCase() !== 'POST') return;
      if (Date.now() - last < 1500) return; // un clic puede mandar varios pedidos (ej. promo por cantidad)
      last = Date.now();
      var pid = '';
      try { var m = String(body || '').match(/(?:^|&)add_to_cart=(\d+)/); pid = m ? m[1] : ''; } catch (e) {}
      track('add_to_cart', { product: pid || (isProductPage() ? productId() : '') });
    }
    try {
      var open = XMLHttpRequest.prototype.open, send = XMLHttpRequest.prototype.send;
      XMLHttpRequest.prototype.open = function (m, u) { this.__tw = [m, u]; return open.apply(this, arguments); };
      XMLHttpRequest.prototype.send = function (b) { try { if (this.__tw) hit(this.__tw[1], this.__tw[0], typeof b === 'string' ? b : ''); } catch (e) {} return send.apply(this, arguments); };
    } catch (e) {}
    try {
      if (window.fetch) {
        var f = window.fetch;
        window.fetch = function (u, o) { try { hit(typeof u === 'string' ? u : u && u.url, (o && o.method) || (u && u.method), o && typeof o.body === 'string' ? o.body : (o && o.body instanceof URLSearchParams ? o.body.toString() : '')); } catch (e) {} return f.apply(this, arguments); };
      }
    } catch (e) {}
    document.addEventListener('submit', function (e) { var a = e.target && e.target.getAttribute && e.target.getAttribute('action'); if (a && /\/comprar/.test(a)) hit(a, 'POST', ''); }, true);
  }


  /* ================================================================== */
  /* Promos por cantidad: "Lleva 2 · Ahorrá 10%"                         */
  /* ================================================================== */
  // Diseño nuevo de la ficha: decide qué versión ve esta persona. "Solo yo" ve siempre la nueva y no cuenta en la prueba.
  var SKIN = false;
  var SKIN_TOOLS = {
    modal: openModal, gift: ico('gift'),
    // Abre "Mis favoritos"; null si está apagado
    favs: function () { return C.wishlist.enabled ? { t: C.wishlist.title || 'Mis favoritos', open: wishOpen } : null; },
    // Abre el raspá desde el cupón de bienvenida; null si está apagado o ya participó
    scratch: function () {
      if (!C.popup.enabled || store.get('pop_done')) return null;
      return function (e) {
        if (store.get('pop_done')) { e.currentTarget.textContent = 'Ya participaste: mirá tu email'; return; }
        emit('launcher_click', { from: 'welcome_card' }); var l = $('.tw-launch'); if (l) l.remove(); openPopup();
      };
    },
    C: C, api: SERVER ? SERVER.api : '', $: $, $$: $$, el: el, emit: function (n, d) { emit(n, d); }, form: function () { return mainForm(); }, button: function () { return mainAddToCart(); }, productId: function () { return productId(); },
    headerBottom: function () { var h = $('.js-head-main'), d = $('.tw-db'); return document.documentElement.classList.contains('nb-tienda') && h ? h.offsetHeight + (d ? d.offsetHeight : 0) : stuckHeader(); },
    barsHeight: function () { var h = 0; $$('.tw-fs.bottom, .tw-sticky.on').forEach(function (e) { var r = e.getBoundingClientRect(); if (r.height && getComputedStyle(e).display !== 'none') h = Math.max(h, innerHeight - r.top); }); return h; }
  };
  function stuckHeader() {
    var b = 0;
    $$('.js-head-main, header, .tw-db').forEach(function (e) { var st = getComputedStyle(e); if (st.position === 'fixed' || st.position === 'sticky') { var r = e.getBoundingClientRect(); if (r.top <= 2) b = Math.max(b, r.bottom); } });
    return b;
  }
  function skinOff() { SKIN = false; document.documentElement.classList.remove('nb-ficha'); try { window.NBSkins.drop(); } catch (e) {} }
  // Un solo interruptor para toda la tienda: la misma persona ve todo nuevo o todo actual, en todas las páginas
  function skinStart() {
    var cfg = C.skinProduct, NB = window.NBSkins, html = document.documentElement;
    if (!NB || !NB.shell || !cfg || !cfg.enabled || /\/checkout\//.test(location.pathname)) return;
    var ficha = isProductPage() && !!$('.product-columns');
    var test = cfg.audience === 'test' || PREVIEW;
    var arm = test ? 'new' : NB.arm(visitorId(), 'product', cfg.split);
    if (!test && Number(cfg.split) < 100) {
      // Una vez por visita alcanza para saber qué versión ve cada persona; en la ficha se anota cada producto
      var seen = false; try { seen = sessionStorage.getItem('tw_skin') === arm; sessionStorage.setItem('tw_skin', arm); } catch (e) {}
      if (!seen) track('skin_view', { skin: 'store', arm: arm });
      if (ficha) track('skin_view', { skin: 'product', arm: arm, product: productId() });
    }
    if (arm !== 'new') return;
    NB.covers = C.photoCovers || {};
    NB.stylesTienda(document);
    if (ficha) { html.classList.add('nb-ficha'); SKIN = true; }
    var menu = null;
    NB.start(document, 'nb-tienda', function (undo) { menu = NB.shell(SKIN_TOOLS, undo); });
    if (isHome()) NB.start(document, 'nb-home', function (undo) { NB.home(SKIN_TOOLS, undo); });
    else if (!ficha && $('.js-product-table')) NB.start(document, 'nb-cat', function (undo) { NB.category(SKIN_TOOLS, menu, undo); });
    else if (!ficha) NB.start(document, 'nb-otra', function (undo) { NB.page(SKIN_TOOLS, undo); });
  }
  function skinFinish() {
    if (SKIN && !window.NBSkins.start(document, 'nb-ficha', function (undo) { window.NBSkins.product(SKIN_TOOLS, undo); })) skinOff();
  }
  function bundleApplies(cfg, ctx) {
    if (cfg.scope === 'all' || PREVIEW) return true; // en la vista previa del panel se muestra siempre
    if (cfg.scope === 'products') return (cfg.products || []).some(function (p) { return String(p && typeof p === 'object' ? p.productId : p) === String(ctx.id); });
    return matches({ match: cfg.scope, value: cfg.value }, ctx);
  }
  function bundle() {
    var cfg = C.bundle;
    if (!cfg.enabled || !isProductPage()) return;
    if (!bundleApplies(cfg, currentCtx())) return;
    var form = mainForm(), btn = mainAddToCart();
    if (!form || !btn) return;
    var tiers = (cfg.tiers || []).map(function (t) {
      return { qty: Math.max(1, Math.floor(Number(t.qty) || 1)), pct: Math.max(0, Math.min(90, Number(t.pct) || 0)), label: t.label || ('Lleva ' + t.qty), sub: t.sub || '', tag: t.tag || '' };
    }).sort(function (a, b) { return a.qty - b.qty; });
    if (tiers.length < 2) return;

    var selects = $$(S.variantSelects, form);
    var qtyInput = $('input[name="quantity"]', form);
    var variants = Array.isArray(LS().variants) ? LS().variants : [];

    // Nombre y valores de cada opción (Talle, Color…)
    var opts = selects.map(function (sel, i) {
      var g = sel.closest('.form-group, .js-product-variants-group'), lab = g && $('label', g);
      if (!lab && sel.previousElementSibling && sel.previousElementSibling.tagName === 'LABEL') lab = sel.previousElementSibling;
      var name = lab ? lab.textContent.split(':')[0].replace(/[*]/g, '').trim() : '';
      return { name: name || ('Opción ' + (i + 1)), values: $$('option', sel).map(function (o) { return o.value; }).filter(function (v) { return v !== ''; }) };
    });

    // Ocultamos los selectores y la cantidad del tema: ahora se eligen en el widget
    var anchor = null;
    function hide(n) {
      if (!n || n === form || n.contains(btn) || n.hasAttribute('data-tw-hidden')) return null;
      n.setAttribute('data-tw-hidden', ''); n.style.display = 'none'; return n;
    }
    var vwrap = selects.length ? selects[0].closest('.js-product-variants') : null;
    if (vwrap && form.contains(vwrap) && !vwrap.contains(btn)) anchor = hide(vwrap);
    else selects.forEach(function (sel) {
      var g = sel.closest('.form-group');
      var h = hide(g && form.contains(g) ? g : sel);
      if (!g && sel.previousElementSibling && sel.previousElementSibling.tagName === 'LABEL') hide(sel.previousElementSibling);
      if (!anchor) anchor = h;
    });
    if (qtyInput) {
      var qg = qtyInput.closest('.js-quantity') || qtyInput.closest('.form-quantity, .quantity, .form-group');
      var qh = hide(qg && form.contains(qg) ? qg : qtyInput);
      if (!anchor) anchor = qh;
      // Subimos ocultando los contenedores que quedaron vacíos, hasta la fila del botón
      var qn = qh;
      while (qn && qn.parentElement && qn.parentElement !== form && !qn.parentElement.contains(btn)) {
        var par = qn.parentElement;
        var still = [].some.call(par.children, function (c) { return !c.hasAttribute('data-tw-hidden') && getComputedStyle(c).display !== 'none'; });
        if (still || !hide(par)) break;
        qn = par;
      }
      // Si el tema arma cantidad + botón en columnas, el botón pasa a ocupar todo el ancho
      var qp = qn && qn.parentElement;
      if (qp && getComputedStyle(qp).display.indexOf('grid') > -1) qp.style.gridTemplateColumns = '1fr';
    }

    function findVariant(vals) {
      if (!variants.length) return null;
      if (!vals.length) return variants[0];
      for (var i = 0; i < variants.length; i++) {
        var v = variants[i], ok = true;
        for (var j = 0; j < vals.length; j++) { var o = v['option' + j]; if (o != null && String(o) !== String(vals[j])) { ok = false; break; } }
        if (ok) return v;
      }
      return null;
    }
    function basePrice() {
      var t = (mainPrice() || '').replace(/[^\d,.]/g, '');
      if (/,\d{1,2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.'); else t = t.replace(/[.,]/g, '');
      return Number(t) || 0;
    }
    function unitPrice(vals) {
      var v = findVariant(vals), n = v && Number(v.price_number);
      return n > 0 ? n : basePrice();
    }
    function money(n) { return '$ ' + Number(n).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

    // Estado: qué opción eligió y el talle/color de cada unidad
    var first = selects.map(function (x) { return x.value || (opts[selects.indexOf(x)].values[0] || ''); });
    // Con "Mejoras de conversión": el talle arranca sin elegir, para que nadie compre un talle por descuido
    var cbc = C.convBoost || {}, sizeIdx = -1;
    opts.forEach(function (o, i) { if (sizeIdx < 0 && /talle|tamaño|size/i.test(o.name)) sizeIdx = i; });
    var noDef = !!(cbc.enabled && cbc.noDefaultSize && sizeIdx > -1 && opts[sizeIdx].values.length > 1 && !PREVIEW);
    if (noDef) first[sizeIdx] = '';
    var units = [];
    var maxQty = tiers[tiers.length - 1].qty;
    for (var u = 0; u < maxQty; u++) units.push(first.slice());
    var sel = 0;
    tiers.forEach(function (t, i) { if (t.qty === Number(cfg.defaultQty)) sel = i; });

    var box = el('div', { 'class': 'tw-bundle tw-root', role: 'radiogroup' });
    box.style.setProperty('--bd-bg', cfg.selectedBg || '#a3d7ff');
    box.style.setProperty('--bd-border', cfg.selectedBorder || '#000');
    box.style.setProperty('--bd-badge', cfg.badgeBg || '#000');
    box.style.setProperty('--bd-badge-c', cfg.badgeColor || '#fff');
    if (anchor) insertBefore(box, anchor); else insertBefore(box, btn.closest('.js-addtocart-container, .form-row, div') || btn);
    var err = el('div', { 'class': 'tw-bd-err', role: 'alert' });

    function syncNative(vals) {
      selects.forEach(function (x, i) {
        if (vals[i] != null && vals[i] !== '' && x.value !== vals[i]) { x.value = vals[i]; x.dispatchEvent(new Event('change', { bubbles: true })); }
      });
    }
    function setQty(n) {
      if (!qtyInput) return;
      qtyInput.value = n;
      qtyInput.dispatchEvent(new Event('input', { bubbles: true }));
      qtyInput.dispatchEvent(new Event('change', { bubbles: true }));
    }

    // Con la opción de "Mejoras de conversión": avisar cuando la cantidad ya llega al envío gratis
    function shipFree(final) {
      var cb = C.convBoost, th = Number(C.freeShip && C.freeShip.threshold) || 0;
      return cb && cb.enabled && cb.shipTag && th > 0 && final >= th;
    }
    function render() {
      box.innerHTML = '';
      if (cfg.title) box.appendChild(el('div', { 'class': 'tw-bd-title', text: cfg.title }));
      tiers.forEach(function (t, i) {
        var on = i === sel, total = 0;
        for (var k = 0; k < t.qty; k++) total += unitPrice(on ? units[k] : units[0]);
        // Con oferta relámpago, cada opción lleva el mayor de los dos descuentos (igual que en el carrito)
        var fl = FLASH_PCT > 0 && FLASH_PCT >= t.pct, ep = Math.max(t.pct, FLASH_PCT);
        var final = total * (1 - ep / 100);
        var opt = el('div', { 'class': 'tw-bd-opt' + (on ? ' on' : ''), role: 'radio', 'aria-checked': on ? 'true' : 'false', tabindex: '0' });
        opt.innerHTML = '<div class="tw-bd-head"><span class="tw-bd-radio"></span><div class="tw-bd-info">' +
          '<div class="tw-bd-name">' + escI(t.label) + (ep ? ' <b class="tw-bd-pct' + (fl ? ' tw-bd-fl' : '') + '">' + (fl ? ico('bolt') : '') + ep + '%</b>' : '') + '</div>' +
          (fl ? '<div class="tw-bd-sub tw-bd-flsub">' + esc(C.flash.productText || 'Oferta relámpago') + (t.qty > 1 ? ' en las ' + t.qty : '') + '</div>' : t.sub ? '<div class="tw-bd-sub">' + escI(t.sub) + '</div>' : '') +
          (t.tag ? '<span class="tw-bd-tag">' + escI(t.tag) + '</span>' : '') +
          (shipFree(final) ? '<span class="tw-bd-ship">' + ico('truck') + ' ' + escI(C.convBoost.shipTagText || '+ envío gratis') + '</span>' : '') + '</div>' +
          '<div class="tw-bd-price">' + (ep ? '<s>' + money(total) + '</s>' : '') + '<strong>' + money(final) + '</strong></div></div>';
        if (on && opts.length) {
          var vars = el('div', { 'class': 'tw-bd-vars' });
          var cols = (t.qty > 1 ? '18px ' : '') + opts.map(function () { return '1fr'; }).join(' ');
          var hdr = el('div', { 'class': 'tw-bd-row tw-bd-hdr', style: 'grid-template-columns:' + cols });
          hdr.innerHTML = (t.qty > 1 ? '<span>#</span>' : '') + opts.map(function (o) { return '<span>' + esc(o.name) + '</span>'; }).join('');
          vars.appendChild(hdr);
          for (var k2 = 0; k2 < t.qty; k2++) {
            (function (k) {
              var row = el('div', { 'class': 'tw-bd-row', 'data-k': k, style: 'grid-template-columns:' + cols });
              if (t.qty > 1) row.appendChild(el('span', { 'class': 'tw-bd-n', text: String(k + 1) }));
              opts.forEach(function (o, j) {
                var s2 = el('select', { 'aria-label': o.name + (t.qty > 1 ? ' ' + (k + 1) : '') });
                if (noDef && j === sizeIdx) {
                  var ph = el('option', { value: '', text: cbc.sizePlaceholder || 'Elegí' });
                  if (units[k][j] === '') { ph.selected = true; s2.classList.add('tw-bd-empty'); }
                  s2.appendChild(ph);
                }
                o.values.forEach(function (val) {
                  var test = units[k].slice(); test[j] = val;
                  var v = findVariant(test), out = v && v.stock != null && Number(v.stock) <= 0;
                  var op = el('option', { value: val, text: val + (out ? ' (sin stock)' : '') });
                  if (val === units[k][j]) op.selected = true;
                  s2.appendChild(op);
                });
                s2.addEventListener('change', function () {
                  units[k][j] = s2.value; err.textContent = '';
                  if (k === 0) syncNative(units[0]);
                  render();
                });
                row.appendChild(s2);
              });
              vars.appendChild(row);
            })(k2);
          }
          vars.addEventListener('click', function (e) { e.stopPropagation(); });
          opt.appendChild(vars);
        }
        function pick() { if (sel === i) return; sel = i; err.textContent = ''; render(); emit('bundle_pick', { qty: t.qty }); }
        opt.addEventListener('click', pick);
        opt.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
        box.appendChild(opt);
      });
      box.appendChild(err);
      if (SKIN) try { window.NBSkins.picker(SKIN_TOOLS, skinApi()); } catch (e) { if (window.console) console.warn('[nubeboost] ficha', e); skinOff(); }
    }
    // Lo que necesita el diseño nuevo para mostrar color y talle de la primera prenda con botones
    function skinApi() {
      var t = tiers[sel], sum = 0;
      for (var k = 0; k < t.qty; k++) sum += unitPrice(units[k]);
      return { box: box, opts: opts, vals: units[0].slice(), sizeIdx: sizeIdx, noDef: noDef, variants: variants, total: money(sum * (1 - Math.max(t.pct, FLASH_PCT) / 100)).replace('$ ', '$').replace(/,00$/, ''),
        set: function (vals) { units[0] = vals.slice(); err.textContent = ''; syncNative(units[0]); render(); } };
    }
    render();
    bundleRerender = render;
    syncNative(units[0]);

    // Agrupa las unidades por variante: [{vals, n, v}]
    function groups() {
      var t = tiers[sel], out = [], idx = {};
      for (var k = 0; k < t.qty; k++) {
        var vals = opts.length ? units[k] : [], key = vals.join('|');
        if (idx[key] == null) { idx[key] = out.length; out.push({ vals: vals, n: 0, v: findVariant(vals) }); }
        out[idx[key]].n++;
      }
      return out;
    }
    function validate(gs) {
      if (noDef && gs.some(function (g) { return g.vals[sizeIdx] === ''; })) return 'SIZE';
      for (var i = 0; i < gs.length; i++) {
        var g = gs[i], label = g.vals.join(' / ');
        if (variants.length && !g.v) return 'La combinación ' + label + ' no está disponible.';
        if (g.v && g.v.stock != null && Number(g.v.stock) < g.n) {
          return Number(g.v.stock) <= 0 ? 'No hay stock de ' + label + '. Elegí otra opción.' : Number(g.v.stock) === 1 ? 'De ' + label + ' queda solo 1 unidad.' : 'De ' + label + ' quedan solo ' + g.v.stock + ' unidades.';
        }
      }
      return '';
    }
    function addGroup(g) {
      var fd = new FormData(form);
      fd.set('add_to_cart', productId() || fd.get('add_to_cart'));
      selects.forEach(function (x, i) { if (x.name) fd.set(x.name, g.vals[i]); });
      fd.set('quantity', String(g.n));
      fd.set('add_to_cart_enhanced', '1');
      var body = new URLSearchParams();
      fd.forEach(function (v, k) { if (typeof v === 'string') body.append(k, v); });
      return fetch(form.getAttribute('action') || '/comprar/', {
        method: 'POST', body: body, credentials: 'same-origin',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'X-Requested-With': 'XMLHttpRequest' }
      }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); });
    }

    // Interceptamos "Agregar al carrito" (también lo usa la barra de acción)
    var bypass = false, busy = false;
    function onBuy(e) {
      if (bypass) return;
      var b = e.type === 'submit' ? e.target : (e.target.closest && e.target.closest(S.addToCart));
      if (!b || (e.type === 'click' && b !== btn && !(form.contains(b) && b.type === 'submit'))) return;
      if (e.type === 'submit' && b !== form) return;
      var gs = groups(), msg = validate(gs);
      if (msg === 'SIZE') {
        e.preventDefault(); e.stopImmediatePropagation();
        err.innerHTML = 'Elegí tu talle para agregarlo al carrito.' + (fitOpener ? ' <button type="button" class="tw-bd-fit">¿No sabés tu talle? Calculalo</button>' : '');
        var fb = $('.tw-bd-fit', err); if (fb) fb.onclick = function () { fitOpener && fitOpener(); };
        if (SKIN && units[0][sizeIdx] === '') window.NBSkins.needSize(); else box.scrollIntoView({ behavior: 'smooth', block: 'center' });
        $$('.tw-bd-opt.on select.tw-bd-empty', box).forEach(function (x) { x.classList.add('tw-bd-need'); });
        emit('size_missing', { product: productId() });
        return;
      }
      if (msg) { e.preventDefault(); e.stopImmediatePropagation(); err.textContent = msg; return; }
      err.textContent = '';
      var last = gs[gs.length - 1];
      syncNative(last.vals); setQty(last.n);
      emit('bundle_add', { qty: tiers[sel].qty });
      if (gs.length === 1) return; // un solo talle/color: lo agrega el tema como siempre
      // Varios talles/colores: agregamos los primeros y el último lo agrega el tema (así abre su carrito)
      e.preventDefault(); e.stopImmediatePropagation();
      if (busy) return; busy = true;
      box.classList.add('tw-bd-busy');
      var chain = PREVIEW ? Promise.resolve() : gs.slice(0, -1).reduce(function (p, g) { return p.then(function () { return addGroup(g); }); }, Promise.resolve());
      chain.then(function () {
        syncNative(last.vals); setQty(last.n);
        bypass = true;
        try { btn.click(); } finally { bypass = false; }
      }).catch(function () {
        err.textContent = 'No pudimos agregar todos los productos. Probá de nuevo.';
      }).then(function () {
        busy = false; box.classList.remove('tw-bd-busy');
        setTimeout(function () { syncNative(units[0]); setQty(1); }, 1500);
      });
    }
    document.addEventListener('click', onBuy, true);
    form.addEventListener('submit', onBuy, true);
  }


  /* ================================================================== */
  /* Barra de envío gratis (fija, en toda la tienda)                     */
  /* ================================================================== */
  // Subtotal del carrito (Tiendanube lo da en centavos y lo actualiza al agregar productos)
  function cartSubtotal() {
    if (PREVIEW) return Number(window.TW_PREVIEW_CART || 60000);
    var e = document.querySelector('.js-ajax-cart-total[data-priceraw], .js-cart-subtotal[data-priceraw]');
    var raw = e ? Number(String(e.getAttribute('data-priceraw')).replace(/[^\d.]/g, '')) : NaN;
    if (!isFinite(raw)) raw = Number(LS().cart && LS().cart.subtotal);
    return isFinite(raw) ? raw / 100 : 0;
  }
  // Con el diseño nuevo, lo que falta sale del cálculo de Tiendanube: descuenta las promos y coincide con el carrito
  function shipSubtotal(goal) {
    var sub = cartSubtotal();
    if (sub <= 0 || !document.documentElement.classList.contains('nb-tienda')) return sub;
    var left = window.NBSkins.shipLeft($('#modal-cart .js-ship-free-rest-message'));
    return left == null ? sub : Math.max(1, Math.round((goal - left) * 100) / 100);
  }
  function money0(n) { return '$ ' + Number(n).toLocaleString('es-AR', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); }

  /* ================================================================== */
  /* Carrito: productos para llegar al envío gratis                      */
  /* ================================================================== */
  function cartUpsell() {
    var cb = C.convBoost, goal = Number(C.freeShip && C.freeShip.threshold) || 0;
    if (!cb.enabled || !cb.cartUpsell || goal <= 0 || /\/checkout\//.test(location.pathname) || PREVIEW) return;
    var items = null, loading = false, last = null;
    function load() {
      if (items || loading) return; loading = true;
      getJSON('/api/upsell').then(function (r) { items = Array.isArray(r) ? r : []; last = null; render(); }).catch(function () { items = []; });
    }
    function inCart(list) {
      var t = $$('.js-cart-item').map(function (n) { return n.textContent.toLowerCase(); }).join(' ');
      return list.filter(function (p) { return t.indexOf(String(p.name).toLowerCase().slice(0, 28)) < 0; });
    }
    function render() {
      var lists = $$('.js-ajax-cart-list');
      if (!lists.length) return;
      var sub = shipSubtotal(goal), left = Math.round((goal - sub) * 100) / 100;
      var key = sub + '|' + lists.length + '|' + $$('.tw-up').length;
      if (key === last) return; last = key;
      $$('.tw-up').forEach(function (n) { n.remove(); });
      if (sub <= 0 || left <= 0) return;
      if (!items) { load(); return; }
      // Solo complementos baratos (hasta el 40% del monto del envío gratis): medias, bombachas, bóxers…
      var cap = goal * (Number(cb.upsellMaxShare) || 0.4);
      var pool = inCart(items).filter(function (p) { return p.priceValue > 0 && p.priceValue <= cap; });
      var above = pool.filter(function (p) { return p.priceValue >= left; }).sort(function (a, b) { return a.priceValue - b.priceValue; });
      var below = pool.filter(function (p) { return p.priceValue < left; }).sort(function (a, b) { return b.priceValue - a.priceValue; });
      var pick = above.slice(0, 3).concat(below).slice(0, 3);
      if (!pick.length) return;
      lists.forEach(function (list) {
        var box = el('div', { 'class': 'tw-up tw-root' });
        box.innerHTML = '<div class="tw-up-t">' + escI(String(cb.upsellTitle || '').replace('{amount}', money0(Math.ceil(left)))) + '</div><div class="tw-up-row">' +
          pick.map(function (p) {
            return '<a class="tw-up-c" href="' + esc(safeUrl(p.url)) + '" data-id="' + esc(p.id) + '">' + (safeUrl(p.image) ? '<img src="' + esc(String(p.image).replace(/-1024-1024(\.\w+)$/, '-240-0$1')) + '" alt="" loading="lazy">' : '') +
              '<span class="tw-up-n">' + esc(p.name) + '</span><b>' + esc(p.price) + '</b>' + (p.priceValue >= left ? '<small>' + ico('truck') + ' Con esto llegás</small>' : '') + '</a>';
          }).join('') + '</div>';
        $$('.tw-up-c', box).forEach(function (a) { a.addEventListener('click', function () { emit('upsell_click', { product: a.getAttribute('data-id') }); }); });
        insertAfter(box, list);
      });
    }
    render();
    try { new MutationObserver(debounce(render, 300)).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-priceraw'] }); } catch (e) {}
    setInterval(render, 2500);
  }

  /* ================================================================== */
  /* Inicio: accesos a las categorías arriba de todo                     */
  /* ================================================================== */
  function homeCats() {
    var cb = C.convBoost, cats = (cb.homeCats || []).filter(function (c) { return c && c.t && safeUrl(c.url); });
    if (!cb.enabled || !cats.length || !isHome() || $('.tw-hc')) return;
    var hdr = $('.js-header, header'); if (!hdr) return;
    var after = hdr.nextElementSibling && /announcement/.test(hdr.nextElementSibling.className) ? hdr.nextElementSibling : hdr;
    var box = el('nav', { 'class': 'tw-hc tw-root', 'aria-label': 'Categorías' });
    box.innerHTML = cats.map(function (c) {
      return '<a href="' + esc(safeUrl(c.url)) + '"><span class="tw-hc-i">' + (safeUrl(c.img) ? '<img src="' + esc(c.img) + '" alt="" loading="eager">' : esc(c.icon || '')) + '</span><span class="tw-hc-t">' + esc(c.t) + '</span></a>';
    }).join('');
    $$('a', box).forEach(function (a) { a.addEventListener('click', function () { emit('home_cat', { url: a.getAttribute('href') }); }); });
    insertAfter(box, after);
  }

  /* ================================================================== */
  /* Ofertas relámpago (las elige el servidor cada día)                  */
  /* ================================================================== */
  var FLASH_PCT = 0, bundleRerender = null; // oferta relámpago del producto que se está viendo
  var BOLT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 4 14h6l-1 8 9-12h-6z"/></svg>';
  function flashDemo() {
    var end = new Date(); end.setHours(23, 59, 59, 0);
    var img = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#e9e3dd"/></svg>');
    return { endsAt: end.toISOString(), items: [
      { id: 'd1', name: 'Faja modeladora con pierna', url: '#', image: img, pct: 10, price: '$67.163', flash: '$60.447', stock: 40 },
      { id: 'd2', name: 'Bombacha reductora tipo short', url: '#', image: img, pct: 25, price: '$29.699', flash: '$22.274', stock: 7 },
      { id: 'd3', name: 'Corpiño sin aro bretel fino', url: '#', image: img, pct: 20, price: '$22.999', flash: '$18.399', stock: 18 },
      { id: 'd4', name: 'Bóxer microfibra sin costuras', url: '#', image: img, pct: 15, price: '$14.500', flash: '$12.325', stock: 25 }
    ] };
  }
  function hms(ms) {
    ms = Math.max(0, ms); var s = Math.floor(ms / 1000);
    return [Math.floor(s / 3600), Math.floor(s % 3600 / 60), s % 60].map(function (n) { return (n < 10 ? '0' : '') + n; });
  }
  function flashVars(node, cfg) {
    node.style.setProperty('--fl-bg', cfg.bg || '#2b201d');
    node.style.setProperty('--fl-c', cfg.color || '#fff');
    node.style.setProperty('--fl-a', cfg.accent || '#ff7a45');
  }
  function flash() {
    var cfg = C.flash;
    if (!cfg.enabled || /\/checkout\//.test(location.pathname)) return;
    var load = PREVIEW ? Promise.resolve(flashDemo()) : getJSON('/api/flash');
    load.then(function (d) {
      var items = (d && d.items || []).filter(function (it) { return it && it.id; });
      if (!items.length) return;
      var end = Date.parse(d.endsAt) || 0;
      var ticks = [];
      function tick() {
        var left = end - Date.now();
        if (left <= 0) { $$('.tw-fl,.tw-flp,.tw-flb').forEach(function (n) { n.remove(); }); clearInterval(iv); return; }
        var t = hms(left); ticks.forEach(function (fn) { fn(t); });
      }
      var iv = setInterval(tick, 1000);
      var byId = {}; items.forEach(function (it) { byId[String(it.id)] = it; });
      try { flashSection(cfg, items, ticks); } catch (e) {}
      try { if (cfg.onProduct) flashProduct(cfg, byId, ticks); } catch (e) {}
      try { if (cfg.onCards) flashCards(cfg, byId); } catch (e) {}
      tick();
    }).catch(function () {});
  }
  function flashSection(cfg, items, ticks) {
    // Otras páginas donde va arriba de todo (ej. la categoría Ofertas), además del inicio
    var norm = function (x) { x = String(x || '').trim(); try { x = new URL(x, location.origin).pathname; } catch (e) {} return x.replace(/\/+$/, '').toLowerCase() || '/'; };
    var onPage = (cfg.pages || []).some(function (x) { return x && norm(x) === norm(location.pathname); });
    if (!(isHome() || onPage || PREVIEW && window.TW_PREVIEW_PAGE === 'home') || $('.tw-fl')) return;
    var box = el('section', { 'class': 'tw-fl tw-root', 'aria-label': cfg.title });
    flashVars(box, cfg);
    box.innerHTML = '<div class="tw-fl-in"><div class="tw-fl-h"><div><h2 class="tw-fl-t">' + BOLT + escI(cfg.title) + '</h2>' +
      (cfg.subtitle ? '<div class="tw-fl-s">' + esc(cfg.subtitle) + '</div>' : '') + '</div>' +
      '<div class="tw-fl-timer">' + esc(cfg.timerText) + ' <b>00</b>:<b>00</b>:<b>00</b></div></div><div class="tw-fl-row">' +
      items.map(function (it) {
        var low = it.stock != null && it.stock > 0 && it.stock <= (Number(cfg.lowStock) || 0);
        // Con el diseño nuevo, la misma foto con cara que muestran las otras listas
        var f = document.documentElement.classList.contains('nb-tienda') && window.NBSkins && window.NBSkins.face(String(it.id), SERVER ? SERVER.api : '');
        return '<a class="tw-fl-c" href="' + esc(safeUrl(it.url) || '#') + '" data-id="' + esc(it.id) + '">' +
          '<span class="tw-fl-i">' + (f ? '<img src="' + esc(f.src) + '" srcset="' + esc(f.srcset) + '" sizes="(min-width:768px) 25vw, 47vw" alt="" loading="lazy">' : safeUrl(it.image) || /^data:image\/svg/.test(it.image || '') ? '<img src="' + esc(String(it.image).replace(/-1024-1024(\.\w+)$/, '-480-0$1')) + '" alt="" loading="lazy">' : '') +
          '</span><span class="tw-fl-p">−' + esc(it.pct) + '%</span><span class="tw-fl-b"><span class="tw-fl-n">' + esc(it.name) + '</span>' +
          '<span class="tw-fl-old">' + esc(it.price) + '</span><span class="tw-fl-new">' + esc(it.flash) + '</span>' +
          (low ? '<span class="tw-fl-low">' + esc(String(cfg.lowStockText).replace('{stock}', it.stock)) + '</span>' : '') +
          (cfg.buttonText ? '<span class="tw-fl-go">' + esc(cfg.buttonText) + ' →</span>' : '') + '</span></a>';
      }).join('') + '</div></div>';
    var bs = $$('.tw-fl-timer b', box);
    ticks.push(function (t) { bs.forEach(function (b, i) { b.textContent = t[i]; }); });
    if (C.wishlist.enabled && C.wishlist.onCards) $$('.tw-fl-c', box).forEach(function (a, i) {
      var it = items[i];
      // El precio de lista: el de la oferta vence a la medianoche
      $('.tw-fl-i', a).appendChild(heartBtn(String(it.id), it.name, function () { var im = $('img', a); return { id: String(it.id), name: it.name, url: it.url, img: im ? im.currentSrc || im.src : '', price: it.price }; }));
    });
    $$('.tw-fl-c', box).forEach(function (a) { a.addEventListener('click', function () { emit('flash_click', { product: a.getAttribute('data-id'), from: 'home' }); }); });
    if (onPage && !isHome()) {
      var ph = $('.section-page-header'), grid = $('.section-main-products-grid') || ($('.js-product-table') && $('.js-product-table').closest('section'));
      if (ph && ph.offsetHeight) insertAfter(box, ph); else if (grid) insertBefore(box, grid); else { var h1 = $('h1'); if (h1) insertAfter(box, h1.closest('section') || h1); }
      return;
    }
    // Bloques del inicio del tema (sin contar los de NubeBoost ni los vacíos)
    var blocks = $$('main > section, main > div, .js-home-sections-container > *').filter(function (n) { return !n.classList.contains('tw-root') && n.offsetHeight > 20; });
    var list = $('.section-product-list, [data-store^="home-products"], .js-products-list-slider');
    if (list) list = list.closest('main > *') || list;
    var pos = cfg.position || 'top';
    var anchor = pos === 'custom' && cfg.anchor ? $(cfg.anchor) : null;
    if (pos === 'custom' && !anchor) pos = 'beforeProducts';
    if (anchor) { insertBefore(box, anchor); return; }
    if (pos === 'afterIntro' && blocks[0]) { insertAfter(box, blocks[0]); return; }
    if (pos === 'beforeProducts' && list) { insertBefore(box, list); return; }
    if (pos === 'afterProducts' && list) { insertAfter(box, list); return; }
    if (pos === 'beforeFooter') { var f = $('footer, .js-footer'); if (f) { insertBefore(box, f); return; } }
    if (pos !== 'top' && pos !== 'beforeFooter') { // no encontró el lugar: probamos en el orden lógico
      if (list) { insertBefore(box, list); return; }
      if (blocks[0]) { insertAfter(box, blocks[0]); return; }
    }
    var after = $('.tw-hc');
    if (!after) { var hdr = $('.js-header, header'); after = hdr && hdr.nextElementSibling && /announcement/.test(hdr.nextElementSibling.className) ? hdr.nextElementSibling : hdr; }
    if (after) insertAfter(box, after); else document.body.insertBefore(box, document.body.firstChild);
    // La fila de categorías puede aparecer después: la sección queda debajo de ella
    if (!$('.tw-hc') && pos === 'top') setTimeout(function () { var hc = $('.tw-hc'); if (hc && box.previousElementSibling !== hc) insertAfter(box, hc); }, 600);
  }
  function flashProduct(cfg, byId, ticks) {
    var it = PREVIEW && window.TW_PREVIEW_PAGE !== 'home' ? flashDemo().items[1] : isProductPage() ? byId[productId()] : null;
    if (!it || $('.tw-flp')) return;
    FLASH_PCT = Number(it.pct) || 0;
    var bd = $('.tw-bundle');
    if (bd && bundleRerender) {
      // Con "Lleva 1/2/3" los precios con la oferta ya están en las opciones: arriba va solo el aviso con el reloj
      bundleRerender();
      var mini = el('div', { 'class': 'tw-flp tw-flp-mini tw-root' });
      flashVars(mini, cfg);
      mini.innerHTML = '<span class="tw-flp-i">' + BOLT + '</span><div><div class="tw-flp-t">' + esc(cfg.productText) + ' −' + esc(it.pct) + '%</div>' +
        '<div class="tw-flp-n">' + esc(cfg.timerText) + ' <span>00:00:00</span>' + (cfg.cartNote ? ' · ' + esc(cfg.cartNote) : '') + '</div></div>';
      var sp2 = $('.tw-flp-n span', mini);
      ticks.push(function (t) { sp2.textContent = t.join(':'); });
      insertBefore(mini, bd);
      return;
    }
    var anchor = infoAnchor(); if (!anchor) return;
    var box = el('div', { 'class': 'tw-flp tw-root' });
    flashVars(box, cfg);
    box.innerHTML = '<span class="tw-flp-i">' + BOLT + '</span><div><div class="tw-flp-t">' + esc(cfg.productText) + ' −' + esc(it.pct) + '%</div>' +
      '<div class="tw-flp-pr"><b>' + esc(it.flash) + '</b><s>' + esc(it.price) + '</s></div>' +
      '<div class="tw-flp-n">' + esc(cfg.timerText) + ' <span>00:00:00</span>' + (cfg.cartNote ? ' · ' + esc(cfg.cartNote) : '') + '</div></div>';
    var sp = $('.tw-flp-n span', box);
    ticks.push(function (t) { sp.textContent = t.join(':'); });
    insertBefore(box, anchor);
  }
  function flashCards(cfg, byId) {
    function run() {
      $$(S.card).forEach(function (card) {
        var id = card.getAttribute('data-product-id') || '';
        var it = byId[id]; if (!it || card.__twfl) return; card.__twfl = true;
        var imgBox = $(S.cardImage, card) || card;
        if (getComputedStyle(imgBox).position === 'static') imgBox.style.position = 'relative';
        var b = el('span', { 'class': 'tw-flb tw-root', text: String(cfg.cardText).replace('{pct}', it.pct) });
        flashVars(b, cfg); imgBox.appendChild(b);
        // Precio con la oferta debajo del precio del tema (el del tema sigue siendo el de lista)
        var pe = $(S.cardPrice, card);
        if (pe && it.flash) {
          var pc = pe.closest('.item-price-container, .product-item-price-container, .price-container') || pe;
          var line = el('div', { 'class': 'tw-flc tw-root', html: ico('bolt') + ' <b>' + esc(it.flash) + '</b> ' + esc(cfg.cardPriceText || 'con oferta relámpago') });
          flashVars(line, cfg); insertAfter(line, pc);
        }
        card.addEventListener('click', function () { emit('flash_click', { product: id, from: 'card' }); }, true);
      });
    }
    run();
    if ('MutationObserver' in window) new MutationObserver(debounce(run, 300)).observe(document.body, { childList: true, subtree: true });
  }

  function freeShip() {
    var cfg = C.freeShip;
    if (!cfg.enabled || /\/checkout\//.test(location.pathname)) return;
    var goal = Number(cfg.threshold) || 0;
    if (goal <= 0) return;
    function money(n) { return '$ ' + Number(n).toLocaleString('es-AR', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); }
    // Subtotal del carrito (Tiendanube lo da en centavos y lo actualiza al agregar productos)
    var subtotal = function () { return shipSubtotal(goal); };
    var bar = el('div', { 'class': 'tw-fs tw-root ' + (cfg.position === 'top' ? 'top' : 'bottom'), role: 'status', 'aria-live': 'polite' });
    bar.style.background = cfg.bg; bar.style.color = cfg.color;
    var txt = el('div', { 'class': 'tw-fs-t' });
    var track = el('div', { 'class': 'tw-fs-track' }), fill = el('div', { 'class': 'tw-fs-fill' });
    track.appendChild(fill);
    bar.appendChild(txt); bar.appendChild(track);
    root(bar);
    document.documentElement.classList.add(cfg.position === 'top' ? 'tw-fs-on-top' : 'tw-fs-on');
    var last = null;
    function render() {
      var sub = subtotal();
      if (sub === last) return; last = sub;
      var left = Math.max(0, goal - sub), pct = Math.min(100, sub / goal * 100);
      var vars = { amount: money(left), threshold: money(goal), total: money(sub) };
      var t = sub <= 0 ? cfg.emptyText : left <= 0 ? cfg.successText : cfg.text;
      setText(txt, String(t || '').replace(/\{(\w+)\}/g, function (_, k) { return vars[k] != null ? vars[k] : ''; }));
      track.style.display = sub <= 0 ? 'none' : '';
      fill.style.width = pct + '%';
      fill.style.background = left <= 0 ? cfg.successColor : cfg.barColor;
      bar.classList.toggle('done', left <= 0 && sub > 0);
      // Los demás widgets de abajo se apoyan justo arriba de la barra, mida lo que mida
      document.documentElement.style.setProperty('--tw-fs-h', bar.offsetHeight + 'px');
    }
    render();
    // Se actualiza cuando el tema cambia el total del carrito
    try {
      new MutationObserver(function () { render(); }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-priceraw'] });
    } catch (e) {}
    setInterval(render, 2000);
  }


  /* ================================================================== */
  /* Compra rápida del tema: diseño más prolijo (solo estilos)           */
  /* ================================================================== */
  function quickshop() {
    var cfg = C.quickshop;
    if (!cfg.enabled) return;
    var Q = '#quickshop-modal';
    var rules = [
      Q + '.modal{max-width:880px;border-radius:20px;overflow:hidden;box-shadow:0 24px 70px rgba(0,0,0,.25)}',
      Q + ' .modal-body{padding:0}',
      Q + ' .quickshop-image-container{background:#fff;display:flex;align-items:center;justify-content:center;padding:28px;border-right:1px solid var(--qs-line)}',
      Q + ' .js-quickshop-image-padding{width:100%;max-width:380px;padding:0;background:none;border-radius:14px;overflow:hidden}',
      Q + ' .quickshop-image{width:100%;height:auto;aspect-ratio:1/1;object-fit:contain}',
      Q + ' .quickshop-details{padding:34px 32px 30px}',
      Q + ' .quickshop-name{font-size:21px;line-height:1.25;font-weight:700;margin:0 44px 10px 0;letter-spacing:-.01em}',
      Q + ' .quickshop-price-container{margin-bottom:18px;padding-bottom:18px;border-bottom:1px solid var(--qs-line)}',
      Q + ' .quickshop-price-row{margin-bottom:6px}',
      Q + ' .quickshop-price{font-size:26px;font-weight:700}',
      Q + ' .quickshop-discount-container{display:inline-flex;align-items:center;gap:4px;margin:2px 0 0;padding:5px 10px;border:0;border-radius:999px;background:var(--qs-pill);color:var(--qs-pill-t);font-size:13px}',
      Q + ' .quickshop-discount-container *{color:inherit}',
      Q + ' .js-product-variants{margin-bottom:6px}',
      Q + ' .product-detail-variants-group{margin-bottom:16px}',
      Q + ' .product-detail-variants-group .form-label{font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:#8a817a;margin-bottom:8px}',
      Q + ' .product-detail-variants-group .form-label strong{color:var(--qs-accent);text-transform:none;letter-spacing:0;font-size:13px;margin-left:2px}',
      Q + ' .js-variant-button.btn-variant{min-width:42px;height:38px;padding:0 14px;margin:0 6px 6px 0;border:1px solid #ddd6d0;border-radius:999px;background:#fff;color:var(--qs-accent);font-size:13px;font-weight:500;box-shadow:none;display:inline-flex;align-items:center;justify-content:center;transition:border-color .15s,background .15s}',
      Q + ' .js-variant-button.btn-variant:hover{border-color:var(--qs-accent)}',
      Q + ' .js-variant-button.btn-variant.selected,' + Q + ' .js-variant-button.btn-variant.selected:hover{border:2px solid var(--qs-accent);background:var(--qs-soft);color:var(--qs-accent);padding:0 13px}',
      Q + ' .js-color-variants-container .js-variant-button.btn-variant-color,' + Q + ' .js-variant-button.btn-variant-color{width:38px;min-width:38px;padding:3px;border-radius:50%}',
      Q + ' .js-color-variants-container .js-variant-button.btn-variant-color.selected,' + Q + ' .js-variant-button.btn-variant-color.selected{border:2px solid var(--qs-accent);background:#fff;padding:2px}',
      Q + ' .btn-variant-color .btn-variant-content{width:100%;height:100%;border-radius:50%;border:1px solid rgba(0,0,0,.12)}',
      Q + ' .quickshop-actions{margin-top:14px;gap:10px;align-items:stretch}',
      Q + ' .quickshop-actions .js-addtocart{height:50px;border-radius:12px;font-size:15px;font-weight:700}',
      Q + ' .form-quantity{height:50px;border-radius:12px}',
      Q + ' .modal-header{top:14px;right:14px}',
      Q + ' .modal-close{width:36px;height:36px;border-radius:50%;background:#f4f1ee;border:0}',
      Q + ' .modal-close svg{width:16px;height:16px}'
    ];
    var mobile = [
      Q + '.modal{border-radius:20px 20px 0 0}',
      Q + ' .quickshop-image-container{padding:16px;border-right:0;border-bottom:1px solid var(--qs-line)}',
      Q + ' .js-quickshop-image-padding{max-width:220px}',
      Q + ' .quickshop-details{padding:20px 18px 22px}',
      Q + ' .quickshop-name{font-size:18px}',
      Q + ' .quickshop-price{font-size:22px}'
    ];
    // !important: el tema y sus estilos propios le ganan si no
    function imp(r) {
      var i = r.indexOf('{'), body = r.slice(i + 1, r.lastIndexOf('}'));
      return r.slice(0, i) + '{' + body.split(';').filter(Boolean).map(function (d) { return d + ' !important'; }).join(';') + '}';
    }
    var css = ':root{--qs-accent:' + cfg.accent + ';--qs-soft:' + cfg.soft + ';--qs-line:' + cfg.line + ';--qs-pill:' + cfg.pill + ';--qs-pill-t:' + cfg.pillText + '}' +
      rules.map(imp).join('') + '@media (max-width:767px){' + mobile.map(imp).join('') + '}';
    var st = document.createElement('style');
    st.id = 'tw-quickshop-css';
    st.textContent = css;
    document.head.appendChild(st);
  }


  /* ================================================================== */
  /* Barra de entrega: "Comprá dentro de 02:15:30 y te llega HOY"        */
  /* ================================================================== */
  function deliveryBar() {
    var cfg = C.deliveryBar;
    if (!cfg.enabled) return;
    if (/\/checkout\//.test(location.pathname)) return;
    var ZONA = 'America/Argentina/Buenos_Aires';
    var DIAS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    var NOMBRES = { Sun: 'EL DOMINGO', Mon: 'EL LUNES', Tue: 'EL MARTES', Wed: 'EL MIÉRCOLES', Thu: 'EL JUEVES', Fri: 'EL VIERNES', Sat: 'EL SÁBADO' };
    var corte = Math.max(0, Math.min(23, Number(cfg.cutoffHour) || 0));
    // Días sin entregas: "dd/mm/aaaa" → "aaaa-mm-dd"
    var feriados = (Array.isArray(cfg.holidays) ? cfg.holidays : String(cfg.holidays || '').split(/[,\n]/)).map(function (x) {
      var m = String(x).trim().match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
      return m ? m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2) : '';
    }).filter(Boolean);

    // La barra vieja del tema (bloque de código) se oculta para que no haya dos
    if (cfg.replaceTheme !== false) {
      var hideOld = document.createElement('style');
      hideOld.textContent = '#lupoEnvio{display:none!important}';
      document.head.appendChild(hideOld);
    }

    var bar = el('div', { 'class': 'tw-db tw-root', role: 'status' });
    bar.style.background = cfg.bg; bar.style.color = cfg.color; bar.style.setProperty('--db-accent', cfg.accent);
    bar.innerHTML = '<svg class="tw-db-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 3h13v13H1z"/><path d="M14 8h4l3 3v5h-7V8z"/><circle cx="5.5" cy="18.5" r="2"/><circle cx="17.5" cy="18.5" r="2"/></svg>' +
      '<span class="tw-db-a"></span><strong class="tw-db-b"></strong><span class="tw-db-c"></span>';
    var A = $('.tw-db-a', bar), B = $('.tw-db-b', bar), Cc = $('.tw-db-c', bar);
    document.body.insertBefore(bar, document.body.firstChild);

    function partes(fecha) {
      var o = {};
      new Intl.DateTimeFormat('en-US', { timeZone: ZONA, hour12: false, weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
        .formatToParts(fecha).forEach(function (x) { o[x.type] = x.value; });
      return o;
    }
    function infoDia(base, salto) {
      var d = new Date(Date.UTC(base.y, base.m - 1, base.d + salto, 12));
      return { semana: DIAS[d.getUTCDay()], clave: d.toISOString().slice(0, 10) };
    }
    function habil(info) {
      return info.semana !== 'Sun' && (cfg.saturday || info.semana !== 'Sat') && feriados.indexOf(info.clave) === -1;
    }
    function dd(n) { return n < 10 ? '0' + n : '' + n; }

    function render() {
      if (cfg.mode === 'fixed') {
        A.textContent = cfg.fixedText || ''; B.textContent = cfg.fixedHighlight || ''; Cc.textContent = cfg.fixedEnd || '';
        Cc.style.display = cfg.fixedEnd ? '' : 'none';
        return;
      }
      var p = partes(new Date());
      var hoy = { y: +p.year, m: +p.month, d: +p.day };
      var seg = corte * 3600 - ((+p.hour % 24) * 3600 + (+p.minute) * 60 + (+p.second));
      var hoyHabil = habil(infoDia(hoy, 0));
      var salto = hoyHabil && seg > 0 ? 0 : 1;
      while (salto < 60 && !habil(infoDia(hoy, salto))) salto++;
      if (salto === 0 || (salto === 1 && hoyHabil)) {
        var s2 = seg + salto * 86400;
        A.textContent = cfg.countdownText;
        B.textContent = dd(Math.floor(s2 / 3600)) + ':' + dd(Math.floor((s2 % 3600) / 60)) + ':' + dd(s2 % 60);
        Cc.textContent = cfg.countdownEnd + ' ' + (salto === 0 ? 'HOY' : 'MAÑANA');
        Cc.style.display = '';
        return;
      }
      // Fin de semana, feriados o días sin entregas
      A.textContent = cfg.laterText; B.textContent = NOMBRES[infoDia(hoy, salto).semana]; Cc.textContent = ''; Cc.style.display = 'none';
    }

    // Espacio arriba: corre la página y los encabezados fijos del tema debajo de la barra
    var alto = 0, padCss = null, movidos = [];
    var SEL = 'header,nav,[class*="head"],[class*="Head"],[id*="head"],[class*="nav"],[class*="Nav"],[class*="sticky"],[class*="fixed"],[class*="topbar"],[class*="top-bar"]';
    function califica(e) {
      if (e === bar || bar.contains(e) || e.contains(bar) || e === document.body || e === document.documentElement) return false;
      if (e.closest && e.closest('.tw-root, .modal, .modal-overlay, [class*="modal"], [role="dialog"], [aria-modal="true"]')) return false;
      var st = getComputedStyle(e);
      if (st.position !== 'sticky' && st.position !== 'fixed') return false;
      if (e.getBoundingClientRect().width < innerWidth * 0.6) return false;
      if (e.getAttribute('data-tw-db') === '1') return true;
      var t = parseFloat(st.top);
      return !isNaN(t) && t <= 2;
    }
    function ajustar() {
      var h = bar.offsetHeight;
      if (h !== alto) {
        alto = h;
        // Regla con !important: el script viejo del tema pisa el estilo en línea del body
        if (!padCss) { padCss = document.createElement('style'); document.head.appendChild(padCss); }
        padCss.textContent = 'body{padding-top:' + alto + 'px!important}html{scroll-padding-top:' + alto + 'px}[data-lupo-movido]{top:' + alto + 'px!important}';
      }
      var lista = [].slice.call(document.querySelectorAll(SEL));
      if (document.elementsFromPoint) [1, alto + 1].forEach(function (y) { [].push.apply(lista, document.elementsFromPoint(Math.floor(innerWidth / 2), y) || []); });
      var vig = [];
      lista.forEach(function (e) {
        if (vig.indexOf(e) > -1 || !califica(e)) return;
        if (e.style.top !== alto + 'px') e.style.setProperty('top', alto + 'px', 'important');
        e.setAttribute('data-tw-db', '1'); vig.push(e);
      });
      movidos.forEach(function (e) { if (vig.indexOf(e) === -1) { e.style.removeProperty('top'); e.removeAttribute('data-tw-db'); } });
      movidos = vig;
    }
    var pend = false;
    function programar() { if (pend) return; pend = true; requestAnimationFrame(function () { pend = false; ajustar(); }); }
    render(); ajustar();
    setInterval(render, 1000);
    addEventListener('resize', programar); addEventListener('scroll', programar, { passive: true });
    setTimeout(ajustar, 600); setTimeout(ajustar, 2000);
    try { new MutationObserver(programar).observe(document.body, { childList: true, subtree: false, attributes: true, attributeFilter: ['class', 'style'] }); } catch (e) {}
  }


  /* ================================================================== */
  /* Galería del producto: que las barras fijas de abajo no tapen fotos  */
  /* ================================================================== */
  function galleryFit() {
    if (!isProductPage()) return;
    var gal = $('.js-product-images');
    if (!gal) return;
    function bottomBars() {
      var h = 0;
      ['.tw-fs', '.tw-sticky'].forEach(function (sel) {
        var e = $(sel);
        if (!e) return;
        var st = getComputedStyle(e);
        if (st.display === 'none' || st.visibility === 'hidden' || st.position !== 'fixed') return;
        var r = e.getBoundingClientRect();
        if (r.height && r.top < innerHeight && r.bottom > innerHeight - 200) h = Math.max(h, innerHeight - r.top);
      });
      return h;
    }
    function headerBottom() {
      var b = 0;
      $$('.js-head-main, header, .tw-db').forEach(function (e) {
        var st = getComputedStyle(e);
        if (st.position === 'fixed' || st.position === 'sticky') { var r = e.getBoundingClientRect(); if (r.top <= 2) b = Math.max(b, r.bottom); }
      });
      return b;
    }
    var orig = null;
    function fit() {
      if (getComputedStyle(gal).position !== 'sticky') return;
      if (orig == null) orig = gal.style.top || '';
      var top = headerBottom(), room = innerHeight - top - bottomBars() - 8, h = gal.offsetHeight;
      // Si entra, queda pegada debajo del encabezado; si no entra, se pega cuando su borde de abajo llega arriba de las barras
      gal.style.setProperty('top', Math.round(h <= room ? top : innerHeight - bottomBars() - 8 - h) + 'px', 'important');
    }
    var pend = false;
    function soon() { if (pend) return; pend = true; requestAnimationFrame(function () { pend = false; fit(); }); }
    fit(); setTimeout(fit, 800); setTimeout(fit, 2500);
    addEventListener('resize', soon); addEventListener('scroll', soon, { passive: true });
    try { new MutationObserver(soon).observe(gal, { childList: true, subtree: true }); } catch (e) {}
  }


  /* ================================================================== */
  /* Mejoras de conversión: prolijidad en el celular                     */
  /* ================================================================== */
  // Las barras fijas de abajo (envío gratis, barra de compra) tapaban el aviso de cookies del tema y su botón
  // "Entendido": el aviso sube por encima de ellas, y el botón del raspá por encima del aviso.
  function liftBottom() {
    var vh = innerHeight, top = vh;
    $$('.tw-fs.bottom, .tw-sticky').forEach(function (n) {
      if (getComputedStyle(n).display === 'none') return;
      var r = n.getBoundingClientRect();
      if (r.height && r.top < vh && r.bottom > vh - 2 && r.width > innerWidth * 0.6) top = Math.min(top, r.top);
    });
    var bars = Math.max(0, Math.round(vh - top));
    var ck = $('.js-notification-cookie-private.notification-fixed-bottom, .js-notification-cookie-private');
    var ckOn = ck && getComputedStyle(ck).display !== 'none' && getComputedStyle(ck).visibility !== 'hidden' && ck.offsetHeight > 0;
    if (ckOn && getComputedStyle(ck).position === 'fixed') {
      var want = (bars + 8) + 'px';
      if (ck.style.bottom !== want) ck.style.setProperty('bottom', want, 'important');
    }
    var la = $('.tw-launch');
    if (la) {
      if (ckOn) {
        var cr = ck.getBoundingClientRect(), lr = la.getBoundingClientRect();
        if (lr.left < cr.right && lr.right > cr.left) { la.style.bottom = Math.round(vh - cr.top + 8) + 'px'; la.__twLift = true; }
      } else if (la.__twLift) { la.__twLift = false; relayoutBottom(); }
    }
  }
  // Corrige textos del tema (ej. un monto de envío gratis viejo). Solo cambia el texto si el bloque que lo
  // rodea habla de lo indicado en "near" (ej. "envío"), y nunca dentro de precios ni de los widgets propios.
  function fixTexts(rules) {
    rules = (rules || []).filter(function (r) { return r && r.from && r.to != null; });
    if (!rules.length) return;
    var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), n, todo = [];
    while ((n = w.nextNode())) {
      var t = n.nodeValue;
      if (!t || t.length > 400) continue;
      rules.forEach(function (r) { if (t.indexOf(r.from) > -1) todo.push([n, r]); });
    }
    todo.forEach(function (x) {
      var node = x[0], r = x[1], p = node.parentElement;
      if (!p || p.closest('script,style,textarea,input,.tw-root,.js-price-display,[class*="price"],.js-item-product,form')) return;
      if (r.near) {
        var b = p, ok = false, near = String(r.near).toLowerCase();
        for (var i = 0; i < 4 && b && !ok; i++, b = b.parentElement) {
          var tx = (b.textContent || '').toLowerCase();
          if (tx.length < 400 && tx.indexOf(near) > -1) ok = true;
        }
        if (!ok) return;
      }
      node.nodeValue = node.nodeValue.split(r.from).join(r.to);
    });
  }
  function convBoost() {
    var cfg = C.convBoost;
    if (!cfg.enabled) return;
    var css = [];
    // Títulos de la descripción del producto en tamaño de lectura (el tema los muestra como carteles)
    if (cfg.descHeadings) css.push(
      '.user-content.product-description-content h1,.user-content.product-description-content h2{font-size:22px!important;line-height:1.3!important;margin:22px 0 10px!important}',
      '.user-content.product-description-content h3,.user-content.product-description-content h4{font-size:18px!important;line-height:1.3!important;margin:20px 0 8px!important}',
      '@media (max-width:768px){.user-content.product-description-content h1,.user-content.product-description-content h2{font-size:19px!important}.user-content.product-description-content h3,.user-content.product-description-content h4{font-size:16px!important}}');
    if (cfg.hideWishFab) css.push('@media (max-width:768px){.tw-wish-fab{display:none!important}}');
    if (cfg.waCompact) css.push('@media (max-width:768px){.tw-wa a{width:46px!important;height:46px!important}.tw-wa a svg{width:24px!important;height:24px!important}.tw-wa .tw-wa-tip{display:none!important}.tw-wa.right{right:12px!important}}');
    if (cfg.compactCookie) css.push('@media (max-width:768px){.js-notification-cookie-private{padding:6px 10px!important;font-size:11px!important;line-height:1.3!important;align-items:center;gap:8px}.js-notification-cookie-private:not([style*="none"]){display:flex!important}.js-notification-cookie-private .notification-accept-btn{padding:4px 10px!important;font-size:11px!important;margin:0!important;white-space:nowrap}}');
    if (cfg.hideLauncherOnSticky) css.push('@media (max-width:768px){html.tw-sticky-on .tw-launch{display:none!important}}');
    if (cfg.compactHeader) css.push('@media (max-width:768px){.tw-hdr-compact .js-search-container{max-height:0!important;overflow:hidden!important;margin:0!important;padding:0!important;opacity:0;transition:max-height .2s,opacity .2s}.js-search-container{transition:max-height .2s,opacity .2s;max-height:80px}}');
    // Inicio: menos espacio vacío debajo del banner (la línea divisoria del tema deja ~250 px en blanco)
    if (cfg.tightHome && isHome()) css.push(
      '.section-divider .divider-section{padding-top:12px!important;padding-bottom:12px!important}',
      '.section-divider + .ns-section > :first-child{padding-top:24px!important}.section-divider + .ns-section .code-block > div:first-child{padding-top:0!important}',
      '@media (max-width:768px){.section-image-with-text .section-full-width{padding-bottom:24px!important}}');
    // Ficha: "Productos similares" y otros títulos de bloque del tema en un tamaño acorde a la página
    if (cfg.smallHeadings && isProductPage()) css.push('.heading-block.h2{font-size:32px!important;line-height:1.15!important}@media (max-width:768px){.heading-block.h2{font-size:24px!important}}');
    var st = document.createElement('style'); st.textContent = css.join('\n'); document.head.appendChild(st);
    if (cfg.liftCookie) setInterval(liftBottom, 700);
    if ((cfg.textFixes || []).length) { fixTexts(cfg.textFixes); new MutationObserver(debounce(function () { fixTexts(cfg.textFixes); }, 400)).observe(document.body, { childList: true, subtree: true }); }
    // Si la descripción arranca repitiendo el nombre del producto como título, se oculta ese título
    if (cfg.dupTitle !== false && isProductPage()) {
      var norm = function (x) { return String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); };
      var pn = norm(productName());
      $$('.user-content.product-description-content').forEach(function (d) {
        var h = $('h1, h2, h3', d);
        if (!h || !pn) return;
        var ht = norm(h.textContent), words = pn.split(' ').filter(function (w) { return w.length > 2; });
        var same = words.filter(function (w) { return ht.indexOf(w) > -1; }).length;
        // Primer título del texto que comparte casi todas las palabras con el nombre
        if (words.length && same / words.length >= 0.7 && !h.previousElementSibling) h.style.display = 'none';
      });
    }
    // El aviso de cookies dice "al navegar aceptás": al empezar a navegar (bajar la página) se cierra solo
    if (cfg.cookieOnScroll) {
      var ck = function () {
        if (scrollY < 150) return;
        removeEventListener('scroll', ck);
        var bar = $('.js-notification-cookie-private');
        var ok = bar && $('.js-acknowledge-cookies, .notification-accept-btn, button, a', bar);
        if (ok && getComputedStyle(bar).display !== 'none' && getComputedStyle(bar).visibility !== 'hidden') ok.click();
      };
      addEventListener('scroll', ck, { passive: true });
    }
    if (cfg.compactHeader) {
      // Se esconde el buscador al bajar y vuelve al subir. Pide 40 px en una dirección para no reaccionar
      // al pequeño salto que hace el navegador cuando la fila se esconde.
      var ref = scrollY, on = false;
      addEventListener('scroll', function () {
        if (innerWidth > 768) return;
        var y = scrollY;
        if (y < 80) { if (on) { on = false; document.documentElement.classList.remove('tw-hdr-compact'); } ref = y; return; }
        if (on) { if (y > ref) ref = y; else if (ref - y > 40) { on = false; ref = y; document.documentElement.classList.remove('tw-hdr-compact'); } }
        else { if (y < ref) ref = y; else if (y - ref > 40) { on = true; ref = y; document.documentElement.classList.add('tw-hdr-compact'); } }
      }, { passive: true });
    }
  }

  /* ================================================================== */
  /* Arranque                                                            */
  /* ================================================================== */
  function testerBadge() {
    if (!TESTER || PREVIEW) return;
    var b = root(el('div', { style: 'position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:99999;background:#1c1b19;color:#d7ff5a;font:600 12px system-ui,sans-serif;padding:6px 12px;border-radius:999px;box-shadow:0 4px 14px rgba(0,0,0,.25);display:flex;gap:10px;align-items:center;white-space:nowrap' }));
    if (innerWidth < 768) { b.style.top = '2px'; b.style.padding = '5px 12px'; b.style.fontSize = '11px'; } // que no tape el logo
    b.innerHTML = 'Modo prueba NubeBoost <a href="?nb_test=reset" style="color:#fff">Reiniciar</a><a href="?nb_test=0" style="color:#fff">Salir</a>';
  }

  function init() {
    injectCSS();
    testerBadge();
    if (!PREVIEW) track('pageview', isProductPage() ? { product: productId() } : null);
    try { sessionStorage.setItem('tw_pv', String(Number(sessionStorage.getItem('tw_pv') || 0) + 1)); } catch (e) {}
    [skinStart, reviewLink, countdown, deliveryBar, convBoost, freeShip, quickshop, whatsapp, stickyCart, galleryFit, liveViewers, bundle, lowStock, restock, wishlist, sizeChart, view360, tabs, badges, beforeAfter, mediaCarousel, reviewsWidget, reels, trackAddToCart, popup, recentSales, cartUpsell, homeCats, flash, welcomeHint, skinFinish].forEach(function (fn) {
      try { fn(); } catch (e) { if (window.console) console.warn('[nubeboost]', fn.name, e); }
    });
    // El CSS personalizado de la tienda esconde la página hasta esta clase, así no se llega a ver el diseño del tema (con tope de 4 s)
    document.documentElement.classList.add('nb-listo');
    relayoutBottom();
  }

  window.TiendaWidgets = {
    config: C, style: STYLE,
    showPopup: function () { openPopup(); },
    reset: function () { ['cd_end', 'cd_closed', 'pop_seen', 'pop_done', 'ab', 'style_sent', 'scr'].forEach(function (k) { try { localStorage.removeItem('tw_' + k); } catch (e) {} }); }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
