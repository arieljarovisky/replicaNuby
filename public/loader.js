/* NubeBoost loader: lo inyecta Tiendanube en la tienda y carga los widgets desde el servidor de la app */
(function () {
  try {
    if (window.__TW_LOADED || window.__TW_LOADER) return;
    window.__TW_LOADER = true;
    var store = null;
    var me = document.currentScript;
    if (me && me.src) {
      var m = me.src.match(/[?&]store=(\d+)/);
      if (m) store = m[1];
    }
    if (!store && window.LS && window.LS.store && window.LS.store.id) store = String(window.LS.store.id);
    if (!store) return;
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://app-production-3035d0da.up.railway.app/w/' + store + '.js';
    (document.head || document.documentElement).appendChild(s);
  } catch (e) { /* nunca romper la tienda */ }
})();
