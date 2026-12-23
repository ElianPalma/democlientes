# Plantilla maestra de demos (tienda online y web de servicios)

Sitio estático (un solo `index.html`) con tienda, asistente de IA simulado, panel y flujo.

## Archivos
- `index.html` — la plantilla completa.
- `og-preview.jpg` — imagen de vista previa al compartir por LinkedIn, WhatsApp, etc. (1200×630).
- `netlify/edge-functions/og.js` — personaliza la vista previa de los enlaces con parámetros (`?marca=...&producto=...&img_prod=...`).
- `netlify.toml` — publica la raíz del repositorio, sin paso de compilación.

## Publicar
1. Sube esta carpeta a un repositorio de GitHub.
2. En Netlify: Add new site → Import an existing project → elige el repositorio. Sin comando de compilación y con el directorio de publicación en `.`.
3. Si tu dirección no es `https://demoelianpalma.netlify.app`, cambia `og:url`, `og:image` y `twitter:image` en el `<head>` de `index.html`.

## Compartir
- LinkedIn guarda la vista previa en caché: usa el Post Inspector para actualizarla.
- WhatsApp también: si sigue saliendo la versión vieja, añade `?v=2` al enlace.

## Apartados puntuales (tienda personalizada por cliente)

En el panel `⚙️ Personalizar demo` hay un botón **✨ Apartados puntuales**: abre un mini-CMS donde se rellena la
identidad de marca, la portada, el catálogo de productos (con foto, categoría, precio, tallas y descripción),
el contacto y el aviso de stock sincronizado con el TPV.

- Se guarda **dentro de la misma configuración** de Supabase, en la clave `custom_store`. No hace falta
  ninguna columna nueva y las demos antiguas (sin esa clave) siguen funcionando exactamente igual.
- Al activarlo, la pestaña **Tienda** pasa a mostrar una tienda editorial mobile-first (portada, catálogo con
  filtros, ficha de producto con tallas, cesta lateral y checkout en un paso con Bizum, tarjeta, Apple/Google
  Pay y PayPal; el NIF solo aparece si el cliente marca «Necesito factura»).
- Las pestañas **Panel del asistente** y **Cómo funciona** no cambian: el Agente IA sigue siendo un extra opcional.
- Si no se activa, la plantilla se comporta como siempre.

## Tipo de demo: tienda online o web informativa

Dentro de **Apartados puntuales**, lo primero que aparece es **Tipo de demo**, con dos botones:

| | Tienda online | Web informativa |
|---|---|---|
| Qué vende | Productos con precio y tallas | Servicios con precio «desde» y lo que incluyen |
| Menú | Inicio · Tienda · Blog · Contacto | Inicio · Servicios · Blog · Contacto |
| Cesta | Sí (carrito, checkout, cupones, Bizum) | No: desaparece de la cabecera |
| Llamada a la acción | Añadir a la cesta | Solicitar presupuesto · Preguntar por WhatsApp |
| Sedes | Tiendas físicas | Oficinas y sedes |
| Ficha | Tallas, guía de tallas, cantidad | «Qué incluye» en bullets, sin tallas ni cantidad |
| Blog | Cuatro artículos de tienda | Cuatro artículos de servicios |
| Panel del asistente | Carritos, ventas, pagos | Presupuestos, reuniones, importe presupuestado |

Se puede cambiar de tipo en cualquier momento: las categorías que no existen en el otro
tipo se reasignan solas y la barra superior se actualiza si no la has tocado.
El tipo se guarda en `custom_store.kind` (`tienda` por defecto), así que **las demos
anteriores siguen funcionando exactamente igual** sin tocar nada en Supabase.

En modo servicios, el botón **Solicitar presupuesto** lleva a Contacto con el motivo y el
mensaje ya rellenados con el nombre del servicio, y las rutas de carrito y checkout
redirigen a Contacto.

### Categorías y áreas libres

El campo de categoría (tienda) y de área (servicios) es un cuadro de texto con
sugerencias: puedes escribir las del cliente («Odoo · ERP», «Web & CMS») o elegir
una de la lista. Los filtros del listado se generan solos con lo que escribas.

En «Qué incluye» separa con **punto y coma** cuando un punto lleve comas dentro:
`Revisión de procesos, datos e integraciones; Informe de diagnóstico; Plan priorizado`.
Si no hay ningún `;` ni salto de línea, se sigue partiendo por comas, como antes.

### El asistente también cambia

En una web de servicios el chat no habla de carritos. Los tres agentes pasan a ser
**Presupuesto sin cerrar**, **Cliente nuevo** y **Proyecto en marcha**, y las opciones
rápidas son: pedir presupuesto, agendar una llamada, ver servicios, cómo trabajamos,
opiniones y estado del proyecto.

Este guion es **local**: no llama a `netlify/functions/agente`, así que responde siempre,
aunque la función de Gemini esté caída o no exista. Si más adelante quieres conectar
Gemini también en servicios, hay que añadir a esa función los tres agentes nuevos
(`lead`, `nuevo`, `cliente`) y quitar el `if (SRV)` de `start()`, `startLocal()` y `respond()`.

El botón **Pedir presupuesto** del chat abre el formulario de Contacto con el servicio
ya elegido, igual que el botón de la ficha: ambos pasan por `window.BQS.presupuesto()`.

## Demos personalizadas (gestor de clientes)

En el panel `⚙️ Personalizar demo` → **📁 Demos personalizadas** se abre la lista de todos los clientes
guardados en Supabase: marca, enlace público, fecha y visitas, con buscador y cuatro acciones por fila
(**Abrir**, **Copiar link**, **Editar** y **Eliminar**).

«Editar» carga toda la configuración del cliente en el formulario y abre sus «Apartados puntuales»
precargados; al guardar se actualiza esa misma demo (no se crea un duplicado).

Requiere ejecutar una vez `supabase-gestor-demos.sql` en el SQL Editor de Supabase: añade las funciones
`listar_demos(p_pin)` y `borrar_demo(p_slug, p_pin)`. No toca tus tablas ni tus funciones actuales y
reutiliza tu propia validación de PIN. Mientras no se ejecute, el gestor avisa y muestra como respaldo
las demos guardadas desde ese navegador.

## Vista pública: Inicio · Tienda · Contacto

Cuando una demo tiene «Apartados puntuales» activos, la pestaña de tienda se divide en tres vistas dentro
de la misma página (sin recargar), accesibles desde el menú y desde el menú lateral en móvil:

- **Inicio** — hero con pase automático de slides (5 s, pausa al pasar el cursor, flechas, indicadores y
  gesto táctil), barra de beneficios, selección destacada, bloque de tiendas físicas y reseñas.
- **Tienda** — catálogo completo con filtros de categoría, talla y orden de precio, y contador de resultados.
- **Contacto** — formulario completo con aceptación obligatoria de la Política de Privacidad y confirmación
  visual, datos clicables (teléfono, correo, WhatsApp, Instagram) y listado de tiendas físicas.

El header incluye un buscador en vivo (lupa) que filtra por nombre, categoría o talla y abre la ficha del
producto directamente. Las pestañas del Agente IA («Panel del asistente» y «Cómo funciona») siguen
accesibles, en un grupo discreto a la derecha del menú.

El pie se organiza en cuatro columnas e incluye Aviso Legal, Política de Privacidad, Política de Cookies y
Condiciones de Compra, Envíos y Devoluciones. Son textos modelo que se generan con los datos guardados
(razón social, NIF, dirección, correo y teléfono) y llevan una nota para revisarlos con una asesoría antes
de publicarlos en una tienda real.

Todo ello (slides, tiendas, reseñas y datos legales) se edita desde «Apartados puntuales» y se guarda en la
misma clave `custom_store`: **no hace falta ningún cambio de esquema en Supabase**.

## Ficha de producto (página completa)

Al pulsar cualquier tarjeta —desde Inicio, Tienda o los resultados del buscador— se abre la página del
producto en `#producto-N`, con scroll arriba automático, migas de pan (Inicio / Tienda / Categoría /
Producto) y botón «Volver a la tienda». La categoría de las migas lleva a la Tienda ya filtrada, y el botón
Atrás del navegador funciona porque cada ficha es una entrada de historial.

Dos columnas en escritorio y una en móvil: a la izquierda la galería (miniaturas si el producto tiene varias
fotos, con zoom sutil al pasar el cursor); a la derecha categoría, título limpio, precio con «IVA incluido»,
aviso de stock sincronizado con TPV, selector de tallas con guía de equivalencias XS–XXL, selector de
cantidad, «Añadir al carrito» (abre el carrito lateral) y «Consultar talla por WhatsApp» con el nombre del
producto y la talla elegida en el mensaje. Debajo, tres acordeones de confianza y un bloque «También te
puede interesar» con otros cuatro productos del catálogo.

Las fotos adicionales se añaden en «Apartados puntuales» → Catálogo → *Más fotos para la ficha*, una URL
por línea. Un producto con una sola foto sigue funcionando igual.

## Tipografía y buscador

La tienda del cliente usa **Plus Jakarta Sans** para la interfaz y los títulos de producto (15–16 px, peso
600), y reserva **Playfair Display** (peso 600) para los titulares grandes: el H1 del hero y los H2 de
sección. El título de la ficha de producto va también en la sans, a tamaño grande.

El buscador aparece en escritorio como una barra tipo píldora en la cabecera (con atajo de teclado `/`) y en
móvil como icono de lupa que despliega la barra a ancho completo. Al abrirlo muestra accesos rápidos
clicables y, al escribir, filtra en tiempo real por nombre, categoría, descripción o talla, resaltando la
coincidencia. Cada resultado abre la ficha o se añade a la cesta con el botón `+`. Se cierra con `Esc` o
pulsando fuera.

Los accesos rápidos se escriben en «Apartados puntuales» → Catálogo → *Accesos rápidos del buscador*
(separados por comas). Si se dejan vacíos, se generan solos con las categorías del catálogo y un tramo de
precio calculado a partir de los precios guardados.

## Portadas, carrito y checkout

**Portadas (Hero Slider).** El apartado 2 de «Apartados puntuales» muestra bloques numerados: *Portada 1* y
*Portada 2* siempre visibles, más «+ Añadir otra portada» (las adicionales sí se pueden eliminar). Cada una
tiene URL de imagen, etiqueta superior, título principal, subtítulo, texto del botón y categoría destino del
botón (Todo / Mujer / Hombre / Calzado / Complementos), que lleva a la Tienda ya filtrada. Todo se guarda en
el array `slides` del mismo `custom_store`, se precarga completo al pulsar «Editar» y, al guardar, la Portada
1 se refleja también en `hero` para que la vista previa al compartir (`og.js`) siga funcionando. Con una sola
portada rellena se muestra fija; con dos o más, pase automático cada 5 segundos con flechas y puntos.

**Mi carrito** (`#carrito`) y **Checkout** (`#checkout`) son páginas completas de la SPA, con su cabecera y su
pie. El carrito lateral se mantiene como vista rápida y ahora lleva dos botones: «Finalizar compra» y «Ver
página del carrito».

La página de carrito tiene barra de progreso de envío gratis desde 50 €, líneas editables (cantidad y
eliminar) y resumen con cupón (`BIJOUX10` o `BIENVENIDA10`, −10 %), envío (gratis desde 50 €, si no 3,95 €)
y total con IVA incluido.

El checkout pide datos de contacto y envío con provincia española, **sin DNI/NIF obligatorio** (solo la
casilla «Necesito factura»), permite elegir entre envío a domicilio o recogida gratuita en una de las tiendas
del cliente, y despliega los campos de cada método de pago: Bizum (recomendado), tarjeta, PayPal y Apple/Google
Pay. Al confirmar muestra una página de pedido con referencia del tipo `#BM-2026-8421`, el método de pago, la
dirección o tienda elegida y el total, y vacía el carrito.

Todos los cambios de vista hacen `scrollTo(0, 0)` y cierran el carrito lateral, el menú y el buscador.

## Mapa en la página de Contacto

Debajo del bloque «Nuestras tiendas» se muestra un mapa de Google Maps embebido (`iframe` responsive, 300 px
de alto, esquinas de 16 px y `loading="lazy"`) y un enlace «Cómo llegar en Google Maps ↗» que abre la
ubicación en una pestaña nueva.

La dirección no está escrita a mano: se arma con los datos guardados de la primera tienda física del cliente
(nombre + dirección) y, si no hay tiendas, con la dirección del apartado de contacto. Si el cliente no tiene
ninguna dirección, el mapa no se dibuja. No requiere clave de API de Google.

## Aviso de cookies

La tienda del cliente muestra un aviso de cookies la primera visita, con tres opciones de igual peso:
**Aceptar todas**, **Rechazar** y **Configurar**. El panel de configuración distingue cookies técnicas
(siempre activas y no desactivables), de preferencias y analíticas, y enlaza con la Política de Cookies del
pie. La decisión se guarda en el navegador y el aviso no vuelve a aparecer, pero puede cambiarse en cualquier
momento desde «Preferencias de cookies», en la columna de Información legal del pie.

## Blog

Nueva vista `#blog` con listado de artículos y página individual por artículo (`#post-N`), con migas de pan
Inicio / Blog / Artículo, botón «Volver al blog» y bloque «Sigue leyendo».

Si el cliente no escribe nada, el blog muestra **cuatro artículos de ejemplo** listos para enseñar (guía de
tallas, fondo de armario, cuidado de prendas y stock sincronizado con tienda), fechados de forma relativa a
hoy para que nunca queden desfasados.

Los artículos propios se escriben en «Apartados puntuales» → *5 · Blog (artículos)*: título, categoría, fecha,
imagen de portada opcional, entradilla y cuerpo. El cuerpo acepta párrafos separados por una línea en blanco,
subtítulos con `## ` y listas con `- `, además de **negritas** con dobles asteriscos. Si un artículo no lleva
imagen, se genera una portada tipográfica con el color de la marca, así que nunca hay huecos rotos.

## Panel del asistente con el catálogo del cliente

Cuando la demo tiene «Apartados puntuales», el Panel del asistente deja de usar los productos de ejemplo de
la plantilla y se construye con el catálogo real guardado en Supabase:

- **Conversaciones** con los nombres, precios y tallas reales: consulta de talla de madrugada, comprobación
  de stock en una tienda concreta, carrito abandonado, pedido de empresa escalado a una persona, incidencia
  de calidad y seguimiento de pedido.
- **Carritos recuperados** con los importes exactos del catálogo, con céntimos.
- **Tickets** propios de una tienda de moda (cambio de talla, factura con NIF, reserva para recoger).
- **Base de conocimiento** con los documentos de la marca, incluido el catálogo sincronizado con el TPV.
- Un indicador más, «Consultas de talla resueltas», y las ventas calculadas sobre el ticket medio real.

Si la demo no tiene apartados puntuales, el panel sigue mostrando exactamente el contenido de siempre.
