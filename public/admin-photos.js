/* Panel → Fotos: portada, galería y foto de cada color de un producto. Lo abre admin.html con window.NBPhotos(ctx).
   Cada cambio se guarda en el momento (no usa la barra "Guardar cambios"). El servidor está en src/photoPanel.js. */
(function () {
  'use strict';
  var CSS = '.ph-search{margin-bottom:16px;max-width:420px}' +
    '.ph-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:14px}' +
    '.ph-p{display:block;background:var(--card);border:1px solid var(--line);border-radius:var(--r);overflow:hidden;color:inherit;text-decoration:none}.ph-p:hover{border-color:#b9b5aa}' +
    '.ph-p img,.ph-no{width:100%;aspect-ratio:3/4;object-fit:cover;display:block;background:#eceae4}' +
    '.ph-p div{padding:10px 12px}.ph-p b{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:13px;line-height:1.35}.ph-p small{color:var(--muted);font-size:12px;display:block;margin-top:4px}' +
    '.ph-h{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:18px}.ph-h h1{margin:0;flex:1 1 260px}' +
    '.ph-cover{display:grid;grid-template-columns:minmax(0,260px) 1fr;gap:22px;align-items:start}.ph-cover>img{width:100%;aspect-ratio:3/4;object-fit:cover;border-radius:10px;background:#eceae4}' +
    '.ph-cover p{margin:0 0 14px;line-height:1.5}.ph-acts{display:flex;gap:8px;flex-wrap:wrap}' +
    '.ph-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:14px}' +
    '.ph-t{border:1px solid var(--line);border-radius:10px;overflow:hidden;background:#fff;display:flex;flex-direction:column}.ph-t img{width:100%;aspect-ratio:3/4;object-fit:contain;background:#eceae4;display:block}' +
    '.ph-t .in{padding:10px;display:flex;flex-direction:column;gap:8px;font-size:12px}.ph-mv{display:flex;gap:6px;align-items:center}.ph-mv span{flex:1;font-weight:600;font-size:13px}' +
    '.ph-mv button{width:36px;height:36px;border:1px solid var(--line);border-radius:8px;background:#fff;font-size:17px;cursor:pointer}.ph-mv button:disabled{opacity:.3;cursor:default}' +
    '.ph-t .btn{justify-content:center}.ph-del{background:none;border:0;color:var(--red);font:inherit;font-size:13px;font-weight:600;cursor:pointer;padding:6px}.ph-del:disabled{opacity:.4}' +
    '.ph-c{display:flex;align-items:center;gap:14px;padding:12px 0;border-top:1px solid var(--line)}.ph-c img,.ph-c .ph-no{width:60px;height:80px;aspect-ratio:auto;object-fit:cover;border-radius:8px;flex:none}.ph-c>div:nth-child(2){flex:1}.ph-c small{display:block;color:var(--muted);margin-top:3px;line-height:1.4}' +
    '.ph-busy{pointer-events:none;opacity:.55}.ph-order{display:flex;gap:10px;align-items:center;flex-wrap:wrap;background:#fffbea;border:1px solid #f3e3a6;border-radius:10px;padding:10px 14px;margin-bottom:14px}.ph-order b{flex:1 1 180px}' +
    '.ph-frame{position:relative;width:min(330px,100%,calc((100vh - 330px)*.75));min-width:210px;aspect-ratio:3/4;overflow:hidden;margin:0 auto;border-radius:8px;background:#ddd;cursor:grab;touch-action:none}.ph-frame img{position:absolute;left:0;top:0;transform-origin:0 0;max-width:none;user-select:none;-webkit-user-drag:none}' +
    '.ph-zoom{display:flex;gap:12px;align-items:center;max-width:330px;margin:14px auto 0;font-weight:600;font-size:13px}.ph-zoom input{padding:0;flex:1}' +
    '.ph-pick{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:10px}.ph-pick button{border:2px solid var(--line);border-radius:10px;overflow:hidden;padding:0;background:#fff;cursor:pointer}.ph-pick button:hover,.ph-pick button:focus-visible{border-color:var(--ink)}.ph-pick img{width:100%;aspect-ratio:3/4;object-fit:cover;display:block}' +
    '.ph-foot{display:flex;gap:8px;justify-content:flex-end;padding:14px 20px;border-top:1px solid #eee}' +
    '@media(max-width:860px){.ph-list,.ph-g{grid-template-columns:1fr 1fr;gap:10px}.ph-cover{grid-template-columns:1fr}.ph-cover>img{max-width:260px}.ph-acts .btn{flex:1 1 100%;justify-content:center;min-height:44px}.ph-mv button{width:42px;height:42px}.ph-t .btn{white-space:normal;min-height:40px}}';
  var W = 1200, SOFT = 800; // ancho de la portada; por debajo de SOFT se avisa que puede verse borrosa
  var query = '';

  window.NBPhotos = function (ctx) {
    var h = ctx.h, view = ctx.view, root = '/stores/' + ctx.store.id + '/photos', D = null, order = null;
    if (!document.getElementById('ph-css')) document.head.appendChild(h('style', { id: 'ph-css', text: CSS }));
    // Al salir de la sección, lo que llegue tarde no pisa la pantalla nueva
    var box = h('div', {}); view.innerHTML = ''; view.appendChild(box);
    function alive() { return box.isConnected; }
    function fatal(e) { if (alive()) { box.innerHTML = ''; box.appendChild(h('div', { 'class': 'empty' }, [h('b', { text: 'No se pudieron cargar las fotos' }), h('p', { text: e.message }), h('button', { 'class': 'btn ghost', type: 'button', text: 'Reintentar', onclick: function () { window.NBPhotos(ctx); } })])); } }

    /* ---------- lista ---------- */
    function list() {
      box.appendChild(h('h1', { text: 'Fotos' }));
      box.appendChild(h('p', { 'class': 'sub', text: 'Elegí un producto para cambiar su portada, su galería o la foto de cada color.' }));
      var q = h('input', { type: 'search', 'class': 'ph-search', placeholder: 'Buscar por nombre o código', 'aria-label': 'Buscar producto', value: query, oninput: function () { query = q.value; draw(); } });
      var grid = h('div', { 'class': 'ph-list' }), msg = h('div', { 'class': 'empty', text: 'Cargando productos…' }), all = null;
      box.appendChild(q); box.appendChild(msg); box.appendChild(grid);
      function norm(s) { return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
      function draw() {
        if (!all) return;
        var ws = norm(query).split(/\s+/).filter(Boolean), l = all.filter(function (p) { var t = norm(p.name + ' ' + p.find); return ws.every(function (w) { return t.indexOf(w) > -1; }); });
        grid.innerHTML = ''; msg.style.display = l.length ? 'none' : ''; msg.textContent = 'No hay productos con "' + query + '"';
        l.forEach(function (p) {
          grid.appendChild(h('a', { 'class': 'ph-p', href: '#/photos/' + p.id }, [
            p.thumb ? h('img', { src: p.thumb, alt: '', loading: 'lazy' }) : h('span', { 'class': 'ph-no' }),
            h('div', {}, [h('b', { text: p.name }), h('small', { text: (p.count === 1 ? '1 foto' : p.count + ' fotos') + (p.published ? '' : ' · Oculto en la tienda') })])]));
        });
      }
      ctx.api(root).then(function (l) { all = l; draw(); }).catch(fatal);
    }

    /* ---------- archivos ---------- */
    function load(src, cors) {
      return new Promise(function (ok, no) {
        var i = new Image(); if (cors) i.crossOrigin = 'anonymous';
        i.onload = function () { ok(i); }; i.onerror = function () { no(new Error('No se pudo abrir la foto. Probá con un archivo JPG o PNG.')); };
        i.src = cors ? src + (src.indexOf('?') < 0 ? '?' : '&') + 'nb=1' : src;
      });
    }
    function paint(img, sx, sy, sw, sh, w, hh) {
      var c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(hh);
      var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high';
      g.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
      return new Promise(function (ok, no) { c.toBlob(function (b) { if (b) ok(b); else no(new Error('No se pudo preparar la foto')); }, 'image/jpeg', 0.9); });
    }
    function upload(blob) {
      return fetch('/admin/api/stores/' + ctx.store.id + '/media/upload', { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: blob, credentials: 'same-origin' })
        .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'No se pudo subir la foto'); return j.url; }); });
    }
    function uploadFile(f) {
      var u = URL.createObjectURL(f);
      return load(u).then(function (i) { var k = Math.min(1, 2000 / Math.max(i.naturalWidth, i.naturalHeight)); return paint(i, 0, 0, i.naturalWidth, i.naturalHeight, i.naturalWidth * k, i.naturalHeight * k); })
        .then(upload).finally(function () { URL.revokeObjectURL(u); });
    }
    function fileBtn(text, cls, many, fn) {
      var inp = h('input', { type: 'file', accept: 'image/*', multiple: many, style: 'position:absolute;opacity:0;width:1px;height:1px', onchange: function () { var l = [].slice.call(inp.files); inp.value = ''; if (l.length) fn(l); } });
      return h('label', { 'class': cls, style: 'position:relative;cursor:pointer' }, [text, inp]);
    }

    /* ---------- guardar ---------- */
    function run(work, done) {
      if (box.classList.contains('ph-busy')) return Promise.resolve();
      box.classList.add('ph-busy'); ctx.toast('Guardando…');
      return Promise.resolve().then(work).then(function (d) { if (d) D = d; order = null; ctx.toast(done || 'Listo. En la tienda se ve en unos 2 minutos'); }, function (e) { ctx.toast(e.message); })
        .then(function () { box.classList.remove('ph-busy'); if (alive()) detail(); });
    }
    function send(body) { return ctx.api(root + '/' + ctx.pid, { method: 'POST', body: body }); }

    /* ---------- ventanas ---------- */
    function modal(title, body, foot) {
      var back = document.activeElement, x = h('button', { type: 'button', 'class': 'pv-x', 'aria-label': 'Cerrar', text: '×', onclick: close });
      var ov = h('div', { 'class': 'pv-ov' }, [h('div', { 'class': 'pv-box', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, style: 'width:min(620px,100%)' }, [h('div', { 'class': 'pv-head' }, [h('b', { text: title }), x]), h('div', { 'class': 'pv-body' }, body), foot ? h('div', { 'class': 'ph-foot' }, foot) : null])]);
      function key(e) { if (e.key === 'Escape') close(); }
      function close() { ov.remove(); document.removeEventListener('keydown', key); window.removeEventListener('hashchange', close); if (back && back.focus) back.focus(); }
      document.addEventListener('keydown', key); window.addEventListener('hashchange', close);
      document.body.appendChild(ov); x.focus();
      return close;
    }
    function pick(title, fn) {
      var close = modal(title, [h('div', { 'class': 'ph-pick' }, D.images.map(function (i, k) { return h('button', { type: 'button', 'aria-label': 'Foto ' + (k + 1), onclick: function () { close(); fn(i); } }, [h('img', { src: i.sm, alt: '' })]); }))]);
    }
    // Encuadre 3:4: lo que se ve en el marco es lo que ven las clientas
    function crop(src, cors) {
      return load(src, cors).then(function (img) {
        var iw = img.naturalWidth, ih = img.naturalHeight, z = 1, cx = iw / 2, cy = ih / 2, fw = 0;
        var cw = Math.min(iw, ih * 3 / 4); // ancho del recorte con zoom 1, en píxeles de la foto
        var pic = h('img', { src: img.src, alt: '', crossorigin: cors ? 'anonymous' : null }), frame = h('div', { 'class': 'ph-frame' }, [pic]);
        var warn = h('div', { 'class': 'pv-warn', style: 'max-width:330px;margin:12px auto 0', text: 'Con este encuadre la foto queda chica y puede verse borrosa. Bajá el zoom o usá una foto más grande.' });
        var zoom = h('input', { type: 'range', min: 1, max: 4, step: 0.01, value: 1, 'aria-label': 'Zoom', oninput: function () { z = Number(zoom.value); draw(); } });
        function draw() {
          var w = cw / z, hh = w * 4 / 3; fw = frame.clientWidth || fw;
          cx = Math.max(w / 2, Math.min(iw - w / 2, cx)); cy = Math.max(hh / 2, Math.min(ih - hh / 2, cy));
          pic.style.transform = 'scale(' + fw / w + ') translate(' + -(cx - w / 2) + 'px,' + -(cy - hh / 2) + 'px)';
          warn.style.display = w < SOFT ? '' : 'none';
        }
        var last = null;
        frame.addEventListener('pointerdown', function (e) { last = [e.clientX, e.clientY]; frame.setPointerCapture(e.pointerId); e.preventDefault(); });
        frame.addEventListener('pointermove', function (e) { if (!last) return; var k = cw / z / fw; cx -= (e.clientX - last[0]) * k; cy -= (e.clientY - last[1]) * k; last = [e.clientX, e.clientY]; draw(); });
        ['pointerup', 'pointercancel'].forEach(function (n) { frame.addEventListener(n, function () { last = null; }); });
        frame.addEventListener('wheel', function (e) { e.preventDefault(); z = Math.max(1, Math.min(4, z * (e.deltaY < 0 ? 1.06 : 0.94))); zoom.value = z; draw(); }, { passive: false });
        var save = h('button', { 'class': 'btn', type: 'button', text: 'Usar como portada', onclick: function () {
          var w = cw / z, hh = w * 4 / 3, x = cx - w / 2, y = cy - hh / 2, big = Math.min(W, w), sm = Math.min(480, w);
          close();
          run(function () {
            return Promise.all([paint(img, x, y, w, hh, big, big * 4 / 3), paint(img, x, y, w, hh, sm, sm * 4 / 3)])
              .then(function (b) { return Promise.all(b.map(upload)); }).then(function (u) { return send({ op: 'cover', src: u[0], sm: u[1] }); });
          });
        } });
        var close = modal('Acomodá la portada', [h('p', { 'class': 'muted', style: 'margin:0 0 14px;text-align:center', text: 'Arrastrá la foto y usá el zoom. Que se vea bien la prenda entera.' }), frame, h('label', { 'class': 'ph-zoom' }, ['Zoom', zoom]), warn],
          [h('button', { 'class': 'btn ghost', type: 'button', text: 'Cancelar', onclick: function () { close(); } }), save]);
        draw();
      }).catch(function (e) { ctx.toast(e.message); });
    }

    /* ---------- un producto ---------- */
    var KIND = {
      panel: 'La elegiste desde acá.',
      app: 'Es la que trae NubeBoost para este producto.',
      tiendanube: 'Es la primera foto de la galería.',
      none: 'Este producto todavía no tiene fotos.'
    };
    function detail() {
      box.innerHTML = '';
      box.appendChild(h('a', { href: '#/photos', 'class': 'back', style: 'display:inline-block;text-decoration:none', text: '← Todos los productos' }));
      box.appendChild(h('div', { 'class': 'ph-h' }, [h('h1', { text: D.name }), /^https:\/\//.test(D.url) ? h('a', { 'class': 'btn ghost', href: D.url, target: '_blank', rel: 'noopener', text: 'Ver en la tienda' }) : null]));

      // Portada
      var c = D.cover;
      box.appendChild(h('div', { 'class': 'card' }, [h('h2', { text: 'Portada' }), h('div', { 'class': 'ph-cover' }, [
        c.src ? h('img', { src: c.src, alt: 'Portada actual' }) : h('span', { 'class': 'ph-no' }),
        h('div', {}, [
          h('p', { text: 'Es la foto grande de la página del producto y la de los listados. ' + KIND[c.kind] }),
          h('div', { 'class': 'ph-acts' }, [
            fileBtn('Subir una foto', 'btn', false, function (l) { var u = URL.createObjectURL(l[0]); crop(u); }),
            D.images.length ? h('button', { 'class': 'btn ghost', type: 'button', text: 'Elegir de la galería', onclick: function () { pick('Elegí la portada', function (i) { crop(i.src, true); }); } }) : null,
            c.kind !== 'tiendanube' && D.images.length ? h('button', { 'class': 'btn ghost', type: 'button', text: 'Usar la primera de la galería', onclick: function () { run(function () { return send({ op: 'cover-first' }); }); } }) : null,
            c.kind === 'panel' || D.hidden ? h('button', { 'class': 'btn ghost', type: 'button', text: 'Volver a la original', onclick: function () { run(function () { return send({ op: 'cover-reset' }); }); } }) : null
          ])])])]));

      // Galería
      var ids = order || D.images.map(function (i) { return i.id; }), by = {}; D.images.forEach(function (i) { by[i.id] = i; });
      var g = h('div', { 'class': 'ph-g' });
      function move(k, d) { order = ids.slice(); var x = order.splice(k, 1)[0]; order.splice(k + d, 0, x); if (order.every(function (id, n) { return id === D.images[n].id; })) order = null; var y = window.scrollY; detail(); window.scrollTo(0, y); }
      ids.forEach(function (id, k) {
        var i = by[id], used = D.colors.filter(function (x) { return x.imageId === id; }).map(function (x) { return x.name; });
        g.appendChild(h('div', { 'class': 'ph-t' }, [h('img', { src: i.sm, alt: 'Foto ' + (k + 1), loading: 'lazy' }), h('div', { 'class': 'in' }, [
          h('div', { 'class': 'ph-mv' }, [h('span', { text: k ? 'Foto ' + (k + 1) : 'Primera' }),
            h('button', { type: 'button', text: '←', 'aria-label': 'Mover antes la foto ' + (k + 1), disabled: !k, onclick: function () { move(k, -1); } }),
            h('button', { type: 'button', text: '→', 'aria-label': 'Mover después la foto ' + (k + 1), disabled: k === ids.length - 1, onclick: function () { move(k, 1); } })]),
          used.length ? h('span', { 'class': 'muted', text: 'Foto del color ' + used.join(', ') }) : null,
          h('button', { 'class': 'btn ghost small', type: 'button', text: 'Usar como portada', disabled: !!order, onclick: function () { crop(i.src, true); } }),
          order ? null : fileBtn('Reemplazar', 'btn ghost small', false, function (l) { run(function () { return uploadFile(l[0]).then(function (u) { return send({ op: 'replace', imageId: id, src: u }); }); }); }),
          h('button', { 'class': 'ph-del', type: 'button', text: 'Borrar', disabled: !!order, onclick: function () { if (confirm('¿Borrar esta foto de Tiendanube? Queda una copia en "Fotos anteriores" por si la querés volver a poner.')) run(function () { return send({ op: 'delete', imageId: id }); }, 'Foto borrada'); } })
        ])]));
      });
      box.appendChild(h('div', { 'class': 'card' }, [
        h('div', { 'class': 'row', style: 'margin-bottom:6px' }, [h('h2', { style: 'margin:0', text: 'Galería' }), h('span', { 'class': 'sp' }),
          order ? null : fileBtn('Agregar fotos', 'btn', true, function (l) {
            run(function () { return l.reduce(function (p, f) { return p.then(function () { return uploadFile(f); }).then(function (u) { return send({ op: 'add', src: u }); }).then(function (d) { D = d; return d; }); }, Promise.resolve()); });
          })]),
        h('p', { 'class': 'muted', style: 'margin:0 0 14px;line-height:1.5', text: 'Son las fotos de Tiendanube. La primera es la que sale al compartir el link del producto.' }),
        order ? h('div', { 'class': 'ph-order' }, [h('b', { text: 'Cambiaste el orden' }),
          h('button', { 'class': 'btn ghost small', type: 'button', text: 'Descartar', onclick: function () { order = null; detail(); } }),
          h('button', { 'class': 'btn small', type: 'button', text: 'Guardar orden', onclick: function () { var o = order; run(function () { return send({ op: 'order', ids: o }); }); } })]) : null,
        D.images.length ? g : h('div', { 'class': 'empty', text: 'Todavía no hay fotos' })]));

      // Colores
      if (D.colors.length && D.images.length) {
        var cc = h('div', { 'class': 'card' }, [h('h2', { text: 'Foto de cada color' }), h('p', { 'class': 'muted', style: 'margin:0 0 12px;line-height:1.5', text: 'Aparece cuando la clienta elige ese color. Vale para todos los talles.' })]);
        D.colors.forEach(function (x) {
          var src = x.app || (by[x.imageId] || {}).sm;
          cc.appendChild(h('div', { 'class': 'ph-c' }, [src ? h('img', { src: src, alt: '' }) : h('span', { 'class': 'ph-no' }),
            h('div', {}, [h('b', { text: x.name }), h('small', { text: [x.mixed ? 'Hay talles con fotos distintas' : !src ? 'Sin foto elegida' : '', x.soldOut ? 'Sin stock' : ''].filter(Boolean).join(' · ') })]),
            h('button', { 'class': 'btn ghost small', type: 'button', text: 'Cambiar', 'aria-label': 'Cambiar la foto del color ' + x.name, onclick: function () { pick('Elegí la foto del color ' + x.name, function (i) { run(function () { return send({ op: 'color', color: x.name, imageId: i.id }); }); }); } })]));
        });
        box.appendChild(cc);
      }

      // Anteriores
      if (D.history.length) {
        var hg = h('div', { 'class': 'ph-g' });
        D.history.forEach(function (x) {
          hg.appendChild(h('div', { 'class': 'ph-t' }, [h('img', { src: x.sm || x.src, alt: '', loading: 'lazy' }), h('div', { 'class': 'in' }, [
            h('span', { 'class': 'muted', text: (x.kind === 'portada' ? 'Era la portada · ' : 'Era de la galería · ') + new Date(x.created_at).toLocaleDateString('es-AR') }),
            h('button', { 'class': 'btn ghost small', type: 'button', text: x.kind === 'portada' ? 'Usar de portada' : 'Volver a sumarla', onclick: function () {
              run(function () { return send(x.kind === 'portada' ? { op: 'cover', src: x.src, sm: x.sm || x.src } : { op: 'add', src: x.src }); });
            } })])]));
        });
        box.appendChild(h('div', { 'class': 'card' }, [h('h2', { text: 'Fotos anteriores' }), hg]));
      }
    }
    if (!ctx.pid) return list();
    box.appendChild(h('div', { 'class': 'empty', text: 'Cargando fotos…' }));
    ctx.api(root + '/' + ctx.pid).then(function (d) { if (!alive()) return; D = d; detail(); }).catch(fatal);
  };
})();
