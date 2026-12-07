/*!
 * Tienda Widgets v1.0 — widgets propios para Tiendanube
 * Countdown · Barra sticky de carrito · Popup de email (cupón o ruleta)
 * Stock bajo · Compras recientes (datos reales) · Tabla de talles · WhatsApp
 *
 * Uso: definí window.TW_CONFIG antes de cargar este archivo (ver README).
 * Todo lo que no configures toma el valor por defecto de DEFAULTS.
 */
(function () {
  'use strict';
  if (window.__TW_LOADED) return;
  window.__TW_LOADED = true;

  /* ------------------------------------------------------------------ */
  /* Configuración por defecto                                           */
  /* ------------------------------------------------------------------ */
  var DEFAULTS = {
    colors: {
      primary: '#111111',
      primaryText: '#ffffff',
      accent: '#e63946',
      background: '#ffffff',
      text: '#1d1d1f',
      radius: '12px',
      font: 'inherit'
    },
    // Selectores del tema. Los valores por defecto sirven para la mayoría de
    // los temas oficiales de Tiendanube; si algo no aparece, ajustalos acá.
    selectors: {
      productForm: 'form.js-product-form, form[data-store^="product-form"]',
      addToCart: '.js-addtocart:not(.js-addtocart-placeholder), [data-store^="product-buy-button"], form.js-product-form [type="submit"]',
      productName: '.js-product-name, h1[data-store^="product-name"], h1',
      productPrice: '.js-price-display, [data-store^="product-price"]',
      variantSelects: '.js-variation-option, select[name^="variation"]'
    },

    countdown: {
      enabled: true,
      mode: 'evergreen',            // 'fixed' (fecha fija) | 'evergreen' (por visitante)
      endDate: '2026-12-31T23:59:59-03:00', // para mode 'fixed'
      minutes: 30,                  // para mode 'evergreen'
      text: '🔥 Envío gratis en compras superiores a $50.000 — termina en {timer}',
      expiredText: '',              // vacío = ocultar la barra al terminar
      position: 'top',              // 'top' | 'bottom'
      background: '#111111',
      color: '#ffffff',
      dismissible: true,
      link: ''                      // URL opcional al hacer clic
    },

    stickyCart: {
      enabled: true,
      buttonText: 'Agregar al carrito',
      showOnMobile: true,
      showOnDesktop: true
    },

    popup: {
      enabled: true,
      mode: 'wheel',                // 'coupon' | 'wheel'
      trigger: 'delay',             // 'delay' | 'exit' | 'scroll'
      delaySeconds: 8,
      scrollPercent: 50,
      showEveryDays: 7,             // no volver a mostrar durante N días
      title: '¡Girá y ganá!',
      subtitle: 'Dejanos tu email y probá suerte con un descuento.',
      couponCode: 'BIENVENIDA10',   // para mode 'coupon'
      couponText: 'Tu código de 10% OFF:',
      buttonText: 'Quiero mi descuento',
      askName: false,
      privacyText: 'Te enviaremos novedades. Podés darte de baja cuando quieras.',
      // Cada premio debe existir como cupón en Tiendanube > Descuentos > Cupones.
      // weight = probabilidad relativa. code vacío = sin premio.
      prizes: [
        { label: '10% OFF', code: 'RULETA10', weight: 40, color: '#e63946' },
        { label: 'Seguí intentando', code: '', weight: 20, color: '#adb5bd' },
        { label: '15% OFF', code: 'RULETA15', weight: 20, color: '#1d3557' },
        { label: 'Envío gratis', code: 'ENVIOGRATIS', weight: 15, color: '#2a9d8f' },
        { label: 'Seguí intentando', code: '', weight: 3, color: '#ced4da' },
        { label: '25% OFF', code: 'RULETA25', weight: 2, color: '#f4a261' }
      ],
      // Adónde mandar los leads. Recomendado: un Google Apps Script que
      // escriba en una planilla (ver README). Vacío = solo evento 'tw:lead'.
      webhookUrl: ''
    },

    restock: {
      enabled: true,
      buttonText: '🔔 Avisame cuando vuelva',
      title: 'Te avisamos cuando vuelva',
      subtitle: 'Dejanos tus datos y te escribimos apenas haya stock de {product}.',
      channels: 'both',             // 'email' | 'whatsapp' | 'both'
      submitText: 'Avisarme',
      successText: '¡Listo! Te vamos a avisar apenas vuelva.'
    },

    lowStock: {
      enabled: true,
      threshold: 5,
      text: '⚡ ¡Últimas {stock} unidades!',
      textOne: '⚡ ¡Queda solo 1 unidad!'
    },

    // Compras recientes: solo con datos reales. Necesita un endpoint que
    // devuelva JSON: [{ "name": "Lucía", "city": "Rosario", "product": "Remera Oversize",
    // "url": "/productos/remera/", "image": "https://...", "minutesAgo": 12 }]
    recentSales: {
      enabled: false,
      feedUrl: '',
      firstDelaySeconds: 10,
      intervalSeconds: 25,
      displaySeconds: 6,
      maxPerVisit: 5,
      position: 'left'
    },

    sizeChart: {
      enabled: true,
      linkText: '📏 Ver tabla de talles',
      // Qué tabla usar: primero por ID de producto, después por palabra en el nombre.
      byProductId: { /* "123456": "pantalones" */ },
      byKeyword: [
        { match: 'remera', chart: 'remeras' },
        { match: 'buzo', chart: 'remeras' },
        { match: 'pantal', chart: 'pantalones' },
        { match: 'jean', chart: 'pantalones' }
      ],
      defaultChart: '',             // vacío = no mostrar si no coincide nada
      charts: {
        remeras: {
          title: 'Remeras y buzos',
          columns: ['Talle', 'Pecho (cm)', 'Largo (cm)'],
          rows: [['S', '96', '68'], ['M', '102', '70'], ['L', '108', '72'], ['XL', '114', '74']],
          note: 'Medidas de la prenda en plano. Tolerancia ±2 cm.'
        },
        pantalones: {
          title: 'Pantalones',
          columns: ['Talle', 'Cintura (cm)', 'Cadera (cm)', 'Largo (cm)'],
          rows: [['38', '76', '96', '102'], ['40', '80', '100', '103'], ['42', '84', '104', '104'], ['44', '88', '108', '105']],
          note: ''
        }
      }
    },

    whatsapp: {
      enabled: true,
      phone: '5491100000000',       // con código de país, sin + ni espacios
      message: '¡Hola! Tengo una consulta.',
      productMessage: '¡Hola! Quiero consultar por {product}: {url}',
      position: 'right',            // 'right' | 'left'
      tooltip: '¿Necesitás ayuda?',
      bottomOffset: 20
    }
  };

  /* ------------------------------------------------------------------ */
  /* Utilidades                                                          */
  /* ------------------------------------------------------------------ */
  function isObj(v) { return v && typeof v === 'object' && !Array.isArray(v); }
  function merge(base, over) {
    var out = {};
    Object.keys(base).forEach(function (k) { out[k] = base[k]; });
    Object.keys(over || {}).forEach(function (k) {
      out[k] = isObj(base[k]) && isObj(over[k]) ? merge(base[k], over[k]) : over[k];
    });
    return out;
  }
  // Prioridad: valores por defecto < panel de administración < TW_CONFIG pegado en la plantilla
  var C = merge(merge(DEFAULTS, window.TW_REMOTE_CONFIG || {}), window.TW_CONFIG || {});
  var SERVER = window.TW_SERVER || null;

  function $(sel, root) { try { return (root || document).querySelector(sel); } catch (e) { return null; } }
  function $$(sel, root) { try { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); } catch (e) { return []; } }

  function el(tag, attrs, children) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') n.textContent = attrs[k];
      else if (k === 'html') n.innerHTML = attrs[k];
      else if (k.indexOf('on') === 0) n.addEventListener(k.slice(2), attrs[k]);
      else n.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }

  var store = {
    get: function (k) { try { return JSON.parse(localStorage.getItem('tw_' + k)); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem('tw_' + k, JSON.stringify(v)); } catch (e) {} }
  };

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* Métricas: se envían en lote al servidor */
  var TRACKED = { popup_view: 1, popup_close: 1, sticky_add: 1, whatsapp_click: 1, size_chart_open: 1, restock_view: 1, countdown_click: 1, add_to_cart: 1, pageview: 1 };
  var queue = [];
  function visitorId() {
    var v = null;
    try { v = localStorage.getItem('tw_vid'); } catch (e) {}
    if (!v) {
      v = Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
      try { localStorage.setItem('tw_vid', v); } catch (e) {}
    }
    return v;
  }
  function flush() {
    if (!SERVER || !queue.length) return;
    var body = JSON.stringify({ s: SERVER.store, v: visitorId(), ev: queue.splice(0, 20) });
    var url = SERVER.api + '/api/e';
    var ok = false;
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
    if (!SERVER) return Promise.reject(new Error('sin servidor'));
    var payload = { s: SERVER.store };
    Object.keys(data).forEach(function (k) { payload[k] = data[k]; });
    return fetch(SERVER.api + path, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || 'Error'); return j; }); });
  }

  function LS() { return window.LS || {}; }
  function isProductPage() {
    var ls = LS();
    if (ls.product && ls.product.id) return true;
    return !!$(C.selectors.productForm);
  }
  function productName() {
    var ls = LS();
    if (ls.product && ls.product.name) return String(ls.product.name);
    var h = $(C.selectors.productName);
    return h ? h.textContent.trim() : document.title;
  }
  function productId() {
    var ls = LS();
    return ls.product && ls.product.id ? String(ls.product.id) : '';
  }
  function isMobile() { return window.matchMedia('(max-width: 767px)').matches; }

  /* ------------------------------------------------------------------ */
  /* Estilos                                                             */
  /* ------------------------------------------------------------------ */
  function injectCSS() {
    var c = C.colors;
    var css = '' +
      '.tw-root{--tw-p:' + c.primary + ';--tw-pt:' + c.primaryText + ';--tw-a:' + c.accent + ';--tw-bg:' + c.background + ';--tw-t:' + c.text + ';--tw-r:' + c.radius + ';font-family:' + c.font + ';color:var(--tw-t);box-sizing:border-box}' +
      '.tw-root *,.tw-root *:before,.tw-root *:after{box-sizing:border-box}' +
      '.tw-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;border:0;border-radius:var(--tw-r);background:var(--tw-p);color:var(--tw-pt);font:inherit;font-weight:600;padding:12px 20px;cursor:pointer;transition:opacity .15s,transform .15s}' +
      '.tw-btn:hover{opacity:.9}.tw-btn:active{transform:scale(.98)}.tw-btn[disabled]{opacity:.5;cursor:default}' +
      /* countdown */
      '.tw-cd{position:fixed;left:0;right:0;z-index:99990;display:flex;align-items:center;justify-content:center;gap:12px;padding:10px 44px;font-size:14px;font-weight:500;text-align:center;line-height:1.3}' +
      '.tw-cd.top{top:0}.tw-cd.bottom{bottom:0}.tw-cd a{color:inherit;text-decoration:none}' +
      '.tw-cd-t{display:inline-flex;gap:4px;font-variant-numeric:tabular-nums;font-weight:700}' +
      '.tw-cd-t span{background:rgba(255,255,255,.18);border-radius:6px;padding:2px 6px;min-width:28px}' +
      '.tw-x{position:absolute;right:12px;top:50%;transform:translateY(-50%);background:none;border:0;color:inherit;font-size:20px;line-height:1;cursor:pointer;opacity:.7;padding:4px}' +
      '.tw-x:hover{opacity:1}' +
      /* sticky */
      '.tw-sticky{position:fixed;left:0;right:0;bottom:0;z-index:99980;background:var(--tw-bg);box-shadow:0 -4px 20px rgba(0,0,0,.08);padding:10px 16px;display:flex;align-items:center;gap:12px;transform:translateY(110%);transition:transform .25s ease}' +
      '.tw-sticky.on{transform:none}.tw-sticky-info{flex:1;min-width:0}' +
      '.tw-sticky-name{font-weight:600;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.tw-sticky-price{font-size:13px;opacity:.75}' +
      '@media(min-width:768px){.tw-sticky{padding:12px max(24px,calc((100vw - 1100px)/2))}}' +
      /* modal */
      '.tw-ov{position:fixed;inset:0;z-index:99995;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;padding:16px;opacity:0;transition:opacity .2s}' +
      '.tw-ov.on{opacity:1}' +
      '.tw-modal{position:relative;background:var(--tw-bg);border-radius:calc(var(--tw-r) + 4px);width:100%;max-width:440px;max-height:calc(100vh - 32px);overflow:auto;padding:28px 24px 24px;box-shadow:0 20px 60px rgba(0,0,0,.25);transform:translateY(12px);transition:transform .2s}' +
      '.tw-ov.on .tw-modal{transform:none}.tw-modal .tw-x{top:18px;transform:none;color:var(--tw-t)}' +
      '.tw-modal h3{margin:0 0 6px;font-size:22px;line-height:1.2;color:var(--tw-t)}.tw-modal p{margin:0 0 16px;font-size:14px;opacity:.8}' +
      '.tw-in{width:100%;padding:12px 14px;border:1px solid #d0d0d5;border-radius:var(--tw-r);font:inherit;font-size:15px;margin-bottom:10px;background:#fff;color:#111}' +
      '.tw-in:focus{outline:2px solid var(--tw-p);outline-offset:1px;border-color:transparent}' +
      '.tw-err{color:var(--tw-a);font-size:13px;margin:-4px 0 8px;min-height:1em}' +
      '.tw-fine{font-size:11px;opacity:.6;margin-top:10px;text-align:center}' +
      '.tw-code{display:flex;align-items:center;justify-content:space-between;gap:8px;border:2px dashed var(--tw-p);border-radius:var(--tw-r);padding:10px 12px;margin:8px 0 4px;font-weight:700;font-size:18px;letter-spacing:1px}' +
      '.tw-code button{font-size:12px;padding:6px 10px}' +
      /* wheel */
      '.tw-wheel-wrap{position:relative;width:260px;height:260px;margin:0 auto 18px}' +
      '.tw-wheel{width:100%;height:100%;border-radius:50%;transition:transform 4.5s cubic-bezier(.17,.67,.12,.99);box-shadow:0 0 0 6px var(--tw-p)}' +
      '.tw-pin{position:absolute;top:-10px;left:50%;transform:translateX(-50%);width:0;height:0;border-left:14px solid transparent;border-right:14px solid transparent;border-top:24px solid var(--tw-a);filter:drop-shadow(0 2px 2px rgba(0,0,0,.3));z-index:2}' +
      '.tw-hub{position:absolute;top:50%;left:50%;width:36px;height:36px;margin:-18px 0 0 -18px;border-radius:50%;background:var(--tw-bg);box-shadow:0 0 0 4px var(--tw-p)}' +
      /* low stock */
      '.tw-stock{display:flex;align-items:center;gap:8px;margin:10px 0;font-size:14px;font-weight:600;color:var(--tw-a)}' +
      '.tw-stock-bar{flex:1;max-width:160px;height:6px;border-radius:3px;background:rgba(0,0,0,.08);overflow:hidden}' +
      '.tw-stock-bar i{display:block;height:100%;background:var(--tw-a);border-radius:3px}' +
      /* size chart */
      '.tw-sz-link{display:inline-block;margin:8px 0;background:none;border:0;padding:0;font:inherit;font-size:14px;text-decoration:underline;cursor:pointer;color:inherit}' +
      '.tw-modal.wide{max-width:560px}.tw-tbl{width:100%;border-collapse:collapse;font-size:14px}' +
      '.tw-tbl th,.tw-tbl td{padding:10px 8px;text-align:center;border-bottom:1px solid #eee}' +
      '.tw-tbl th{background:var(--tw-p);color:var(--tw-pt);font-weight:600}.tw-tbl th:first-child{border-top-left-radius:8px}.tw-tbl th:last-child{border-top-right-radius:8px}' +
      '.tw-tbl tr:nth-child(even) td{background:rgba(0,0,0,.025)}' +
      /* whatsapp */
      '.tw-wa{position:fixed;z-index:99970;display:flex;align-items:center;gap:10px;transition:bottom .25s}' +
      '.tw-wa.right{right:20px;flex-direction:row-reverse}.tw-wa.left{left:20px}' +
      '.tw-wa a{width:56px;height:56px;border-radius:50%;background:#25d366;display:flex;align-items:center;justify-content:center;box-shadow:0 6px 18px rgba(0,0,0,.2);transition:transform .15s}' +
      '.tw-wa a:hover{transform:scale(1.07)}' +
      '.tw-wa-tip{background:var(--tw-bg);color:var(--tw-t);font-size:13px;padding:8px 12px;border-radius:10px;box-shadow:0 4px 14px rgba(0,0,0,.12);white-space:nowrap}' +
      '@media(max-width:767px){.tw-wa-tip{display:none}}' +
      /* toast compras */
      '.tw-toast{position:fixed;bottom:20px;z-index:99975;display:flex;gap:12px;align-items:center;background:var(--tw-bg);border-radius:var(--tw-r);box-shadow:0 8px 28px rgba(0,0,0,.15);padding:10px 14px 10px 10px;max-width:330px;font-size:13px;line-height:1.35;opacity:0;transform:translateY(16px);transition:opacity .3s,transform .3s;text-decoration:none;color:var(--tw-t)}' +
      '.tw-toast.on{opacity:1;transform:none}.tw-toast.left{left:20px}.tw-toast.right{right:20px}' +
      '.tw-toast img{width:52px;height:52px;object-fit:cover;border-radius:8px;flex:none}' +
      '.tw-toast small{display:block;opacity:.6;margin-top:2px}' +
      '@media(max-width:767px){.tw-toast{left:10px!important;right:10px!important;max-width:none}}';
    document.head.appendChild(el('style', { id: 'tw-css', text: css }));
  }

  function root(node) { node.classList.add('tw-root'); document.body.appendChild(node); return node; }

  /* Modal reutilizable */
  function openModal(content, opts) {
    opts = opts || {};
    var modal = el('div', { 'class': 'tw-modal' + (opts.wide ? ' wide' : ''), role: 'dialog', 'aria-modal': 'true' });
    var ov = root(el('div', { 'class': 'tw-ov' }, [modal]));
    function close() {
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

  /* Ajusta elementos fijos inferiores para que no se pisen */
  var bottomStack = { sticky: 0, countdown: 0 };
  function relayoutBottom() {
    var off = bottomStack.sticky + bottomStack.countdown;
    var wa = $('.tw-wa');
    if (wa) wa.style.bottom = (C.whatsapp.bottomOffset + off) + 'px';
    $$('.tw-toast').forEach(function (t) { t.style.bottom = (20 + off) + 'px'; });
  }

  /* ------------------------------------------------------------------ */
  /* 1. Barra countdown                                                  */
  /* ------------------------------------------------------------------ */
  function countdown() {
    var cfg = C.countdown;
    if (!cfg.enabled || store.get('cd_closed') === cfg.text) return;

    var end;
    if (cfg.mode === 'fixed') {
      end = new Date(cfg.endDate).getTime();
    } else {
      var saved = store.get('cd_end');
      if (!saved || saved.minutes !== cfg.minutes) {
        saved = { end: Date.now() + cfg.minutes * 60000, minutes: cfg.minutes };
        store.set('cd_end', saved);
      }
      end = saved.end;
    }
    if (isNaN(end)) return;
    if (end <= Date.now() && !cfg.expiredText) return;

    var parts = cfg.text.split('{timer}');
    var timer = el('span', { 'class': 'tw-cd-t' });
    var inner = el(cfg.link ? 'a' : 'span', cfg.link ? { href: cfg.link } : {},
      [parts[0] || '', parts.length > 1 ? timer : null, parts[1] || '']);
    var bar = root(el('div', { 'class': 'tw-cd ' + cfg.position, role: 'status' }, [inner]));
    bar.style.background = cfg.background;
    bar.style.color = cfg.color;

    var bodyProp = cfg.position === 'top' ? 'paddingTop' : 'paddingBottom';
    var originalPad = parseFloat(getComputedStyle(document.body)[bodyProp]) || 0;
    function fit() {
      var h = bar.offsetHeight;
      document.body.style[bodyProp] = (originalPad + h) + 'px';
      if (cfg.position === 'bottom') { bottomStack.countdown = h; relayoutBottom(); }
    }
    function remove() {
      bar.remove();
      document.body.style[bodyProp] = originalPad + 'px';
      bottomStack.countdown = 0; relayoutBottom();
      clearInterval(iv);
    }
    if (cfg.dismissible) {
      bar.appendChild(el('button', { 'class': 'tw-x', 'aria-label': 'Cerrar', text: '×', onclick: function () {
        store.set('cd_closed', cfg.text); remove();
      } }));
    }

    function pad(n) { return (n < 10 ? '0' : '') + n; }
    function tick() {
      var left = Math.max(0, end - Date.now());
      if (left === 0) {
        if (cfg.expiredText) { inner.textContent = cfg.expiredText; clearInterval(iv); }
        else remove();
        return;
      }
      var s = Math.floor(left / 1000);
      var d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
      var seg = (d > 0 ? [d + 'd', pad(h), pad(m), pad(sec)] : [pad(h), pad(m), pad(sec)]);
      timer.innerHTML = seg.map(function (x) { return '<span>' + x + '</span>'; }).join(':');
    }
    var iv = setInterval(tick, 1000);
    tick(); fit();
    window.addEventListener('resize', fit);
  }

  /* ------------------------------------------------------------------ */
  /* 2. Barra sticky de agregar al carrito                               */
  /* ------------------------------------------------------------------ */
  function stickyCart() {
    var cfg = C.stickyCart;
    if (!cfg.enabled || !isProductPage()) return;
    if (isMobile() ? !cfg.showOnMobile : !cfg.showOnDesktop) return;
    var original = $(C.selectors.addToCart);
    if (!original || !('IntersectionObserver' in window)) return;

    var priceEl = el('div', { 'class': 'tw-sticky-price' });
    var btn = el('button', { 'class': 'tw-btn', type: 'button', text: cfg.buttonText, onclick: function () {
      // Usamos el botón original para respetar la variante elegida.
      var o = $(C.selectors.addToCart);
      if (!o) return;
      if (o.disabled || o.classList.contains('disabled')) {
        o.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      o.click();
      emit('sticky_add', { product: productId() });
    } });
    var bar = root(el('div', { 'class': 'tw-sticky' }, [
      el('div', { 'class': 'tw-sticky-info' }, [el('div', { 'class': 'tw-sticky-name', text: productName() }), priceEl]),
      btn
    ]));

    function syncPrice() {
      var p = $(C.selectors.productPrice);
      priceEl.textContent = p ? p.textContent.trim() : '';
      var o = $(C.selectors.addToCart);
      var disabled = o && (o.disabled || o.classList.contains('disabled'));
      btn.textContent = disabled ? (o.value || o.textContent || 'Sin stock').trim() : cfg.buttonText;
    }
    syncPrice();
    document.addEventListener('change', function () { setTimeout(syncPrice, 150); });

    new IntersectionObserver(function (entries) {
      var hidden = !entries[0].isIntersecting && entries[0].boundingClientRect.top < 0;
      bar.classList.toggle('on', hidden);
      bottomStack.sticky = hidden ? bar.offsetHeight : 0;
      relayoutBottom();
    }).observe(original);
  }

  /* ------------------------------------------------------------------ */
  /* 3. Popup de captura de email (cupón o ruleta)                       */
  /* ------------------------------------------------------------------ */
  function pickPrize(prizes) {
    var total = prizes.reduce(function (a, p) { return a + (p.weight || 0); }, 0);
    var r = Math.random() * total;
    for (var i = 0; i < prizes.length; i++) {
      r -= prizes[i].weight || 0;
      if (r < 0) return i;
    }
    return prizes.length - 1;
  }

  function wheelSVG(prizes) {
    var n = prizes.length, R = 130, cx = 130, cy = 130, a = 2 * Math.PI / n;
    var svg = '<svg viewBox="0 0 260 260" class="tw-wheel" xmlns="http://www.w3.org/2000/svg">';
    prizes.forEach(function (p, i) {
      // Segmento i centrado en el ángulo i*a (0 = arriba, sentido horario)
      var s = i * a - a / 2 - Math.PI / 2, e = s + a;
      var x1 = cx + R * Math.cos(s), y1 = cy + R * Math.sin(s);
      var x2 = cx + R * Math.cos(e), y2 = cy + R * Math.sin(e);
      svg += '<path d="M' + cx + ',' + cy + ' L' + x1 + ',' + y1 + ' A' + R + ',' + R + ' 0 ' + (a > Math.PI ? 1 : 0) + ',1 ' + x2 + ',' + y2 + ' Z" fill="' + escapeHtml(p.color || (i % 2 ? '#444' : '#888')) + '" stroke="#fff" stroke-width="2"/>';
      var mid = i * a * 180 / Math.PI;
      svg += '<text x="' + cx + '" y="' + (cy - R + 30) + '" transform="rotate(' + mid + ' ' + cx + ' ' + cy + ')" fill="#fff" font-size="' + (p.label.length > 12 ? 10 : 13) + '" font-weight="700" text-anchor="middle" font-family="inherit">' + escapeHtml(p.label) + '</text>';
    });
    return svg + '</svg>';
  }

  function sendLead(data) {
    emit('lead', data);
    if (SERVER) postJSON('/api/lead', data).catch(function () {});
    var url = C.popup.webhookUrl;
    if (!url) return;
    try {
      // text/plain evita el preflight CORS (compatible con Google Apps Script)
      fetch(url, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(data) });
    } catch (e) {}
  }

  function codeBox(code) {
    var b = el('div', { 'class': 'tw-code' }, [el('span', { text: code })]);
    b.appendChild(el('button', { 'class': 'tw-btn', type: 'button', text: 'Copiar', onclick: function (e) {
      var t = e.currentTarget;
      var done = function () { t.textContent = '¡Copiado!'; };
      if (navigator.clipboard) navigator.clipboard.writeText(code).then(done, done); else done();
    } }));
    return b;
  }

  function emailPopup(force) {
    var cfg = C.popup;
    if (!cfg.enabled) return;
    if (!force) {
      if (store.get('pop_done')) return;
      var last = store.get('pop_seen');
      if (last && Date.now() - last < cfg.showEveryDays * 86400000) return;
    }

    var shown = false;
    function show() {
      if (shown) return; shown = true;
      store.set('pop_seen', Date.now());
      emit('popup_view', {});

      var isWheel = cfg.mode === 'wheel' && cfg.prizes && cfg.prizes.length > 1;
      var body = el('div');
      var wheelWrap;
      if (isWheel) {
        wheelWrap = el('div', { 'class': 'tw-wheel-wrap', html: '<div class="tw-pin"></div>' + wheelSVG(cfg.prizes) + '<div class="tw-hub"></div>' });
        body.appendChild(wheelWrap);
      }
      body.appendChild(el('h3', { text: cfg.title }));
      body.appendChild(el('p', { text: cfg.subtitle }));

      var form = el('form', { novalidate: 'novalidate' });
      var nameIn = cfg.askName ? el('input', { 'class': 'tw-in', type: 'text', name: 'name', placeholder: 'Tu nombre', autocomplete: 'given-name' }) : null;
      var emailIn = el('input', { 'class': 'tw-in', type: 'email', name: 'email', placeholder: 'Tu email', autocomplete: 'email', required: 'required' });
      var err = el('div', { 'class': 'tw-err', 'aria-live': 'polite' });
      var submit = el('button', { 'class': 'tw-btn', type: 'submit', text: cfg.buttonText, style: 'width:100%' });
      [nameIn, emailIn, err, submit, el('div', { 'class': 'tw-fine', text: cfg.privacyText })].forEach(function (n) { if (n) form.appendChild(n); });
      body.appendChild(form);

      var m = openModal(body);
      setTimeout(function () { try { emailIn.focus({ preventScroll: true }); } catch (e) {} }, 250);

      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var email = emailIn.value.trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { err.textContent = 'Revisá el email.'; emailIn.focus(); return; }
        err.textContent = '';
        submit.disabled = true;

        function finish(prize) {
          store.set('pop_done', true);
          sendLead({
            email: email,
            name: nameIn ? nameIn.value.trim() : '',
            prize: prize ? prize.label : '',
            code: prize ? prize.code : cfg.couponCode,
            page: location.href,
            date: new Date().toISOString()
          });
          form.remove();
          var title = body.querySelector('h3'), sub = body.querySelector('p');
          if (prize && !prize.code) {
            title.textContent = '¡Casi!';
            sub.textContent = 'Esta vez no hubo premio, pero vas a recibir nuestras novedades y descuentos.';
            return;
          }
          var code = prize ? prize.code : cfg.couponCode;
          title.textContent = prize ? '¡Ganaste ' + prize.label + '!' : '¡Listo!';
          sub.textContent = (prize ? 'Tu código de descuento:' : cfg.couponText) + ' (ingresalo al finalizar la compra)';
          body.appendChild(codeBox(code));
          body.appendChild(el('button', { 'class': 'tw-btn', type: 'button', text: 'Seguir comprando', style: 'width:100%;margin-top:12px', onclick: m.close }));
        }

        if (!isWheel) { finish(null); return; }
        var idx = pickPrize(cfg.prizes);
        var n = cfg.prizes.length, seg = 360 / n;
        var jitter = (Math.random() - 0.5) * seg * 0.6;
        var deg = 360 * 6 - idx * seg + jitter;
        var wheel = wheelWrap.querySelector('.tw-wheel');
        wheel.style.transform = 'rotate(' + deg + 'deg)';
        submit.textContent = 'Girando…';
        setTimeout(function () { finish(cfg.prizes[idx]); }, 4700);
      });
    }

    if (force) return show();
    if (cfg.trigger === 'exit' && !isMobile()) {
      document.addEventListener('mouseout', function (e) { if (!e.relatedTarget && e.clientY <= 0) show(); });
      setTimeout(show, 45000); // respaldo
    } else if (cfg.trigger === 'scroll') {
      window.addEventListener('scroll', function onS() {
        var h = document.documentElement;
        var pct = (h.scrollTop + window.innerHeight) / h.scrollHeight * 100;
        if (pct >= cfg.scrollPercent) { window.removeEventListener('scroll', onS); show(); }
      }, { passive: true });
    } else {
      setTimeout(show, cfg.delaySeconds * 1000);
    }
  }

  /* ------------------------------------------------------------------ */
  /* 4. Stock bajo (lee el stock real de Tiendanube)                     */
  /* ------------------------------------------------------------------ */
  function currentVariant() {
    var vs = LS().variants;
    if (!Array.isArray(vs) || !vs.length) return null;
    if (vs.length === 1) return vs[0];
    var selects = $$(C.selectors.variantSelects);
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

  function lowStock() {
    var cfg = C.lowStock;
    if (!cfg.enabled || !isProductPage()) return;
    var form = $(C.selectors.productForm);
    var anchor = $(C.selectors.addToCart);
    if (!form && !anchor) return;
    var box = el('div', { 'class': 'tw-stock tw-root', 'aria-live': 'polite', style: 'display:none' });
    var target = anchor || form;
    target.parentNode.insertBefore(box, target);

    function update() {
      var v = currentVariant();
      var stock = v ? v.stock : null;
      // stock null/undefined = ilimitado en Tiendanube
      if (stock == null || stock <= 0 || stock > cfg.threshold) { box.style.display = 'none'; return; }
      var pct = Math.max(8, Math.round(stock / cfg.threshold * 100));
      box.innerHTML = '<span>' + escapeHtml(stock === 1 ? cfg.textOne : cfg.text.replace('{stock}', stock)) + '</span>' +
        '<span class="tw-stock-bar"><i style="width:' + pct + '%"></i></span>';
      box.style.display = 'flex';
    }
    update();
    document.addEventListener('change', function (e) {
      if (e.target && e.target.matches && e.target.matches(C.selectors.variantSelects)) setTimeout(update, 50);
    });
    // Algunos temas cambian variantes con botones, no selects
    document.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('.js-insta-variant, [data-option]')) setTimeout(update, 120);
    });
  }

  /* ------------------------------------------------------------------ */
  /* 4b. Avisame cuando vuelva (productos o variantes sin stock)         */
  /* ------------------------------------------------------------------ */
  function variantLabel(v) {
    var parts = [];
    for (var j = 0; j < 3; j++) if (v && v['option' + j] != null && v['option' + j] !== '') parts.push(v['option' + j]);
    if (!parts.length) $$(C.selectors.variantSelects).forEach(function (s) { if (s.value) parts.push(s.value); });
    return parts.join(' / ');
  }

  function restock() {
    var cfg = C.restock;
    if (!cfg.enabled || !SERVER || !isProductPage()) return;
    var anchor = $(C.selectors.addToCart) || $(C.selectors.productForm);
    if (!anchor) return;
    var btn = el('button', { 'class': 'tw-btn tw-restock-btn tw-root', type: 'button', text: cfg.buttonText, style: 'display:none;width:100%;margin-top:10px' });
    anchor.parentNode.insertBefore(btn, anchor.nextSibling);
    var current = null, lastSeen = null;

    function update() {
      var v = currentVariant();
      current = v;
      var out = v && v.stock != null && Number(v.stock) <= 0;
      btn.style.display = out ? '' : 'none';
      if (out && lastSeen !== v.id) { lastSeen = v.id; emit('restock_view', null); }
    }

    btn.addEventListener('click', function () {
      var v = current;
      if (!v) return;
      var label = variantLabel(v);
      var pname = productName();
      var body = el('div');
      body.appendChild(el('h3', { text: cfg.title }));
      body.appendChild(el('p', { text: cfg.subtitle.replace('{product}', pname + (label ? ' (' + label + ')' : '')) }));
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
        var email = emailIn ? emailIn.value.trim() : '';
        var phone = phoneIn ? phoneIn.value.trim() : '';
        if (!email && !phone) { err.textContent = 'Completá al menos un dato.'; return; }
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { err.textContent = 'Revisá el email.'; return; }
        err.textContent = '';
        submit.disabled = true;
        postJSON('/api/restock', {
          product_id: productId(), variant_id: v.id, product_name: pname, variant_label: label,
          url: location.href.split('?')[0], email: email || null, phone: phone || null
        }).then(function () {
          form.remove();
          body.querySelector('p').textContent = cfg.successText;
          body.appendChild(el('button', { 'class': 'tw-btn', type: 'button', text: 'Cerrar', style: 'width:100%', onclick: m.close }));
        }).catch(function (x) {
          submit.disabled = false;
          err.textContent = x.message || 'No pudimos guardar tus datos. Probá de nuevo.';
        });
      });
    });

    update();
    document.addEventListener('change', function (e) {
      if (e.target && e.target.matches && e.target.matches(C.selectors.variantSelects)) setTimeout(update, 60);
    });
    document.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('.js-insta-variant, [data-option]')) setTimeout(update, 120);
    });
  }

  /* Métrica: agregar al carrito desde el formulario del tema */
  function trackAddToCart() {
    if (!isProductPage()) return;
    document.addEventListener('submit', function (e) {
      if (e.target && e.target.matches && e.target.matches(C.selectors.productForm)) {
        track('add_to_cart', { product: productId() });
      }
    }, true);
  }

  /* ------------------------------------------------------------------ */
  /* 5. Compras recientes (solo con datos reales de tu endpoint)         */
  /* ------------------------------------------------------------------ */
  function recentSales() {
    var cfg = C.recentSales;
    if (!cfg.enabled || !cfg.feedUrl || !window.fetch) return;
    fetch(cfg.feedUrl, { credentials: 'omit' }).then(function (r) { return r.json(); }).then(function (items) {
      if (!Array.isArray(items) || !items.length) return;
      var i = 0, count = 0;
      function ago(min) {
        if (min == null) return '';
        if (min < 60) return 'hace ' + Math.max(1, Math.round(min)) + ' min';
        if (min < 1440) return 'hace ' + Math.round(min / 60) + ' h';
        return 'hace ' + Math.round(min / 1440) + ' días';
      }
      function next() {
        if (count >= cfg.maxPerVisit) return;
        var it = items[i++ % items.length]; count++;
        var who = escapeHtml(it.name || 'Alguien') + (it.city ? ' de ' + escapeHtml(it.city) : '');
        var t = root(el(it.url ? 'a' : 'div', it.url ? { 'class': 'tw-toast ' + cfg.position, href: it.url } : { 'class': 'tw-toast ' + cfg.position }));
        t.innerHTML = (it.image ? '<img src="' + escapeHtml(it.image) + '" alt="">' : '') +
          '<div><b>' + who + '</b> compró <b>' + escapeHtml(it.product || '') + '</b><small>' + ago(it.minutesAgo) + '</small></div>';
        relayoutBottom();
        requestAnimationFrame(function () { t.classList.add('on'); });
        setTimeout(function () { t.classList.remove('on'); setTimeout(function () { t.remove(); }, 400); }, cfg.displaySeconds * 1000);
        setTimeout(next, cfg.intervalSeconds * 1000);
      }
      setTimeout(next, cfg.firstDelaySeconds * 1000);
    }).catch(function () {});
  }

  /* ------------------------------------------------------------------ */
  /* 6. Tabla de talles                                                  */
  /* ------------------------------------------------------------------ */
  function sizeChart() {
    var cfg = C.sizeChart;
    if (!cfg.enabled || !isProductPage()) return;
    var key = cfg.byProductId[productId()];
    if (!key) {
      var name = productName().toLowerCase();
      for (var i = 0; i < cfg.byKeyword.length; i++) {
        if (name.indexOf(String(cfg.byKeyword[i].match).toLowerCase()) !== -1) { key = cfg.byKeyword[i].chart; break; }
      }
    }
    key = key || cfg.defaultChart;
    var chart = key && cfg.charts[key];
    if (!chart) return;

    var anchor = $(C.selectors.productForm) || $(C.selectors.addToCart);
    if (!anchor) return;
    var link = el('button', { 'class': 'tw-sz-link tw-root', type: 'button', text: cfg.linkText, onclick: function () {
      var html = '<h3>' + escapeHtml(chart.title || 'Tabla de talles') + '</h3><div style="overflow-x:auto"><table class="tw-tbl"><thead><tr>' +
        chart.columns.map(function (c) { return '<th>' + escapeHtml(c) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        chart.rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + escapeHtml(c) + '</td>'; }).join('') + '</tr>'; }).join('') +
        '</tbody></table></div>' + (chart.note ? '<p style="margin-top:12px">' + escapeHtml(chart.note) + '</p>' : '');
      openModal(el('div', { html: html }), { wide: true });
      emit('size_chart_open', { chart: key });
    } });
    anchor.parentNode.insertBefore(link, anchor);
  }

  /* ------------------------------------------------------------------ */
  /* 7. Botón de WhatsApp                                                */
  /* ------------------------------------------------------------------ */
  function whatsapp() {
    var cfg = C.whatsapp;
    if (!cfg.enabled || !cfg.phone) return;
    function href() {
      var msg = isProductPage()
        ? cfg.productMessage.replace('{product}', productName()).replace('{url}', location.href.split('?')[0])
        : cfg.message;
      return 'https://wa.me/' + String(cfg.phone).replace(/\D/g, '') + '?text=' + encodeURIComponent(msg);
    }
    var a = el('a', { href: href(), target: '_blank', rel: 'noopener', 'aria-label': 'Escribinos por WhatsApp',
      html: '<svg width="30" height="30" viewBox="0 0 32 32" fill="#fff" aria-hidden="true"><path d="M16 3C8.8 3 3 8.7 3 15.8c0 2.5.7 4.9 2 7L3 29l6.4-2c2 1.1 4.3 1.7 6.6 1.7 7.2 0 13-5.7 13-12.8S23.2 3 16 3zm0 23.4c-2.1 0-4.1-.6-5.8-1.7l-.4-.2-3.8 1.2 1.2-3.7-.3-.4c-1.2-1.8-1.8-3.8-1.8-5.9C5.1 10 10 5.2 16 5.2S26.9 10 26.9 15.8 22 26.4 16 26.4zm6-7.9c-.3-.2-1.9-.9-2.2-1-.3-.1-.5-.2-.7.2-.2.3-.8 1-1 1.2-.2.2-.4.2-.7.1-.3-.2-1.4-.5-2.6-1.6-1-.9-1.6-1.9-1.8-2.2-.2-.3 0-.5.1-.7l.5-.6c.2-.2.2-.3.3-.6.1-.2 0-.4 0-.6l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4-.3.3-1.2 1.1-1.2 2.7s1.2 3.1 1.4 3.4c.2.2 2.4 3.6 5.7 5 .8.3 1.4.5 1.9.7.8.3 1.5.2 2.1.1.6-.1 1.9-.8 2.2-1.5.3-.7.3-1.4.2-1.5-.1-.2-.3-.3-.6-.4z"/></svg>',
      onclick: function () { a.href = href(); emit('whatsapp_click', {}); } });
    var wrap = root(el('div', { 'class': 'tw-wa ' + cfg.position }, [a, cfg.tooltip ? el('span', { 'class': 'tw-wa-tip', text: cfg.tooltip }) : null]));
    wrap.style.bottom = cfg.bottomOffset + 'px';
    if (cfg.position === 'right' && C.recentSales.position === 'right') C.recentSales.position = 'left';
  }

  /* ------------------------------------------------------------------ */
  /* Arranque                                                            */
  /* ------------------------------------------------------------------ */
  function init() {
    injectCSS();
    track('pageview', isProductPage() ? { product: productId() } : null);
    [countdown, whatsapp, stickyCart, lowStock, restock, trackAddToCart, sizeChart, emailPopup, recentSales].forEach(function (fn) {
      try { fn(); } catch (e) { if (window.console) console.warn('[tienda-widgets]', fn.name, e); }
    });
    relayoutBottom();
  }

  // API mínima para pruebas desde la consola
  window.TiendaWidgets = {
    config: C,
    showPopup: function () { emailPopup(true); },
    reset: function () { ['cd_end', 'cd_closed', 'pop_seen', 'pop_done'].forEach(function (k) { try { localStorage.removeItem('tw_' + k); } catch (e) {} }); }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
