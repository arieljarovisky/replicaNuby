# NubeBoost

App propia para Tiendanube que reemplaza apps pagas de conversión:

- **Widgets**: cuenta regresiva, barra fija de compra, aviso de stock bajo, tabla de talles, botón de WhatsApp.
- **Popup de email** con cupón o ruleta de premios. Los leads se guardan en la base y se exportan a CSV.
- **Avisame cuando vuelva**: botón en variantes sin stock; avisa por email y/o WhatsApp cuando se repone (webhook `product/updated` + revisión periódica).
- **Carritos abandonados por WhatsApp** (Cloud API de Meta, plantillas aprobadas). Detecta las compras recuperadas y suma la facturación.
- **Ofertas relámpago**: cada día a la medianoche elige solos unos productos con descuento (mucho stock y poca venta, muy vistos y poco agregados, y un más vendido como gancho), los muestra en el inicio, en la ficha y en los listados, y cobra el descuento en el carrito con la promoción de la promo por cantidad (nunca se suman: cada línea lleva el mayor). Si se marca en el panel la prenda que ganó la votación del canal de Instagram, al día siguiente ocupa hasta la mitad de las ofertas. Código en `src/flash.js`.
- **Panel** con métricas (visitantes únicos, popups, leads, clics, ventas recuperadas).

## Stack

Node 20+, Express, PostgreSQL. Sin build. Pensado para Railway.

## Variables de entorno

| Variable | Obligatoria | Para qué |
|---|---|---|
| `DATABASE_URL` | sí | Postgres (en Railway: `${{Postgres.DATABASE_URL}}`) |
| `ADMIN_PASSWORD` | sí | Contraseña del panel `/admin` |
| `SESSION_SECRET` | recomendada | Firma de la sesión del panel (texto largo al azar) |
| `PUBLIC_URL` | no | URL pública. En Railway se detecta sola |
| `TN_APP_ID`, `TN_CLIENT_SECRET` | para conectar la tienda | Datos de la app creada en partners.tiendanube.com |
| `CONTACT_EMAIL` | recomendada | Va en el User-Agent que exige la API de Tiendanube |
| `WA_TOKEN`, `WA_PHONE_NUMBER_ID` | para WhatsApp | Token permanente y número de WhatsApp Cloud API |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | para emails de reposición | Cualquier SMTP (Gmail con contraseña de aplicación, Brevo, etc.) |
| `JOB_INTERVAL_MINUTES` | no | Cada cuánto revisa carritos y stock (por defecto 10) |

## Puesta en marcha

1. Deploy en Railway con Postgres y las variables de arriba.
2. En partners.tiendanube.com crear una app con:
   - URL de redirección: `https://TU-APP/oauth/callback`
   - Permisos: `read_products`, `read_orders`
   - Webhooks de privacidad: `https://TU-APP/webhooks/store-redact`, `/webhooks/customers-redact`, `/webhooks/customers-data-request`
3. Entrar a `https://TU-APP/admin` → Instalación → **Conectar con Tiendanube**.
4. Pegar en `layout.tpl` (antes de `</body>`) el script que muestra el panel:
   `<script src="https://TU-APP/w/ID_TIENDA.js" async></script>`

## Desarrollo local

```bash
npm install
DATABASE_URL=postgres://... ADMIN_PASSWORD=algo npm run dev
```

## Diseño nuevo de la tienda

`public/skins.js` (ficha) y `public/skins-tienda.js` (menú, inicio, categorías y pie) se anteponen a `public/widget.js` en `/w/:storeId.js`. Un solo interruptor, en Widgets → Diseño nuevo:

- **Apagado**: la tienda queda como la arma el tema.
- **Solo yo** (valor inicial): se ve abriendo la tienda con `?nb_test=1`.
- **Mitad y mitad**: cada persona ve siempre la misma versión en todas las páginas; el resultado sale en Inicio ("Diseño nuevo contra actual").
- **Todos**.

El CSS cuelga de clases en `<html>`: `nb-tienda` (menú, pie y tarjetas), `nb-home`, `nb-cat` y `nb-ficha`. Si falla algo al armar una parte, se quita su clase y esa parte vuelve a la del tema. El menú y las subcategorías salen del menú de Tiendanube. Pruebas: `test/skins.test.js`, `test/skins-tienda.test.js` y `test/skins.stats.test.js` (esta última necesita `DATABASE_URL`).
