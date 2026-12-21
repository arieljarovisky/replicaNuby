# NubeBoost como app en el celular (PWA)

Aprobado el 21/12/2026. Es para uso propio (el panel), no para las clientas de la tienda.

**Para qué:** ver las ventas y los carritos desde el celular y enterarse sin tener que entrar al panel.

## Opciones consideradas
1. **PWA sobre el panel actual (elegida):** mismo código y misma contraseña, se instala desde el navegador.
2. App aparte para el celular: duplica pantallas y mantenimiento.
3. App nativa (App Store / Play): cuentas, revisión y costo que no se justifican para uso propio.

## Qué incluye
- **Instalación:** manifest, íconos, `/sw.js` con alcance `/admin`, y la pantalla "App y avisos" con botón o pasos para iPhone.
- **Celular:** barra superior, menú lateral y accesos abajo (Inicio, Carritos, Campañas, Ofertas, Más).
- **Inicio:** tarjeta "Hoy" con ventas, conversión y carritos, comparada con ayer a la misma hora (`GET /admin/api/stores/:id/today`).
- **Avisos (`src/alerts.js`):** cada celular tiene sus propios interruptores.
  - Venta pagada: por el webhook `order/paid`, con revisión cada 5 minutos como respaldo.
  - Carrito abandonado de monto alto: desde $80.000 (editable), una hora después, si no hizo un pedido.
  - Resumen del día: a las 21 h (editable).
  - Los avisos no llevan nombre, mail ni teléfono de clientes: se ven con el celular bloqueado.
- **Sin conexión:** último Inicio con su hora. Solo lectura. No se guardan datos de clientes en el celular.
- **Cerrar sesión** apaga los avisos de ese celular y borra lo guardado.

## Reglas
- Un aviso sale una sola vez por celular (`push_log`), aunque haya dos servidores durante un deploy.
- Al prender un aviso no llegan los anteriores a ese momento.
- Si el envío falla se reintenta; si el celular se dio de baja (404/410) se borra.
- Las claves de los avisos se generan solas y quedan en la base (`app_settings`): no hay variables nuevas en Railway.
- La tienda (widget.js) no cambia.

## Pruebas
`DATABASE_URL=... npm test` (usa una base vacía de prueba).
