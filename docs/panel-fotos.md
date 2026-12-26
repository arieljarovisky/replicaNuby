# Panel → Fotos

- **Portada**: foto grande de la ficha y de los listados. Se guarda en `config.photoCovers[id] = { src, sm, off, own }` y no toca Tiendanube. Manda sobre `public/fotos`. `off`: usa la primera de Tiendanube. `own`: colores que usan la foto de su variante y no la de `public/fotos`.
- **Galería y foto por color**: se cambian en Tiendanube.
- Antes de borrar o reemplazar se guarda una copia en `/data/media` y en la tabla `photo_history`. Si el inicio usaba esa foto, pasa a usar la copia.
- `PUT /config` conserva siempre las portadas de la base: un panel abierto de antes no las pisa.
- Código: `public/admin-photos.js`, `src/photoPanel.js`, `NB.face` en `public/skins-tienda.js`. Pruebas: `test/photoPanel.test.js`.
