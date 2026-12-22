/* ════════════════════════════════════════════════════════════════════════════
   EL CEREBRO DE LOS AGENTES  ·  netlify/functions/agente.js
   ────────────────────────────────────────────────────────────────────────────
   Motor: Google Gemini (capa gratuita). Coste de la demo: 0 €.

   Los TRES agentes que pidió Pedro:
     · carrito  → recuperación de carritos abandonados
     · venta    → asistente de venta y recomendación
     · pago     → recuperación de pagos fallidos

   Qué hace en cada mensaje:
     1. Lee de Supabase la configuración de ESA demo (slug de la URL):
        productos reales, precios, tallas, tiendas, contacto.
     2. Se lo pasa a Gemini junto con las instrucciones del agente elegido.
     3. Devuelve la respuesta al navegador.

   La clave NUNCA está en el index.html: vive en las variables de entorno de
   Netlify, donde nadie puede verla mirando el código fuente de la página.

   Variables de entorno a crear en Netlify (Paso 2 de la guía):
     GEMINI_API_KEY     (obligatoria)
     SUPABASE_URL       (obligatoria)
     SUPABASE_ANON_KEY  (obligatoria)
   ════════════════════════════════════════════════════════════════════════════ */

const MODELOS       = ['gemini-flash-lite-latest', 'gemini-3.5-flash-lite'];  // 2º = red de seguridad
const MAX_MENSAJE   = 800;
const MAX_HISTORIAL = 10;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json'
};
const ok  = (o)       => ({ statusCode: 200, headers: CORS, body: JSON.stringify(o) });
const err = (c, m)    => ({ statusCode: c,   headers: CORS, body: JSON.stringify({ error: m }) });

/* ─── 1 · Configuración de la demo desde Supabase ────────────────────────── */
async function cargarDemo(slug) {
  const url = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const key = process.env.SUPABASE_ANON_KEY || '';
  if (!url || !key || !slug) return null;
  const headers = { apikey: key, 'Content-Type': 'application/json' };
  if (key.startsWith('eyJ')) headers.Authorization = 'Bearer ' + key;
  try {
    const r = await fetch(url + '/rest/v1/rpc/get_demo', {
      method: 'POST', headers, body: JSON.stringify({ p_slug: slug })
    });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

/* ─── 2 · Datos de la tienda en texto plano para la IA ───────────────────── */
function fichaTienda(cfg) {
  const cs    = (cfg && cfg.custom_store) || {};
  const marca = (cs.brand && cs.brand.name) || (cfg && cfg.marca) || 'la tienda';
  const prods = Array.isArray(cs.products) ? cs.products : [];
  const tiend = Array.isArray(cs.stores)   ? cs.stores   : [];
  const c     = cs.contact || {};
  const l     = [];

  l.push('MARCA: ' + marca);
  if (cs.brand && cs.brand.tagline) l.push('LEMA: ' + cs.brand.tagline);

  if (prods.length) {
    l.push('', 'CATÁLOGO COMPLETO (son los únicos productos que existen):');
    prods.forEach((p, i) => {
      const t = [(i + 1) + '. ' + (p.name || 'Producto')];
      if (p.price) t.push(p.price + ' € (IVA incluido)');
      if (p.cat)   t.push('categoría: ' + p.cat);
      if (p.sizes) t.push('tallas: ' + p.sizes);
      if (p.desc)  t.push(String(p.desc).slice(0, 180));
      l.push('   ' + t.join(' · '));
    });
  } else {
    l.push('', 'CATÁLOGO: vacío. No inventes productos; invita a ver la web.');
  }

  l.push('', 'CONDICIONES:');
  l.push('   · Envío gratis desde 50 €; por debajo 3,95 €. Entrega en 24–48 h.');
  l.push('   · 30 días de garantía y devolución.');
  l.push('   · Cupones válidos: BIJOUX10 y BIENVENIDA10 (−10 %).');
  l.push('   · Pagos: Bizum, tarjeta, PayPal, Apple Pay, Google Pay.');
  l.push('   · Recogida gratuita en tienda física.');
  if (cs.tpv && cs.tpv.on) l.push('   · ' + (cs.tpv.text || 'Stock sincronizado con el TPV de tienda física.'));

  if (tiend.length) {
    l.push('', 'TIENDAS FÍSICAS:');
    tiend.forEach(t => l.push('   · ' + [t.name, t.address, t.hours, t.phone].filter(Boolean).join(' — ')));
  }
  const ct = [c.whatsapp && ('WhatsApp ' + c.whatsapp), c.phone && ('tel. ' + c.phone),
              c.email && ('correo ' + c.email), c.instagram && ('Instagram ' + c.instagram)].filter(Boolean);
  if (ct.length) l.push('', 'CONTACTO: ' + ct.join(' · '));

  return l.join('\n');
}

/* ─── 3 · Personalidad común + los tres agentes ──────────────────────────── */
const BASE = `Escribes por WhatsApp, así que:
· Español de España, de tú, cercano y natural. Nada de lenguaje corporativo.
· MUY corto: dos o tres frases como máximo. Es un chat, no un correo.
· Un emoji como mucho, y solo si aporta.
· Puedes usar **negritas** para precios y datos clave.
· Termina casi siempre con una pregunta corta que haga avanzar la conversación.
· Nunca digas que eres una IA de Google ni menciones Gemini ni ningún modelo.

LÍMITES:
· Solo existen los productos del catálogo. Si piden algo que no está, dilo con
  naturalidad y ofrece lo más parecido que sí tengas.
· Nunca inventes precios, stock, plazos, descuentos ni políticas.
· Si el cliente se queja, quiere devolver, pide factura especial o pide hablar
  con una persona: deja de vender y dile que avisas al equipo ahora mismo.`;

const AGENTES = {
  carrito: {
    nombre: 'Recuperación de carritos abandonados',
    rol: `Eres el agente de RECUPERACIÓN DE CARRITOS ABANDONADOS de {MARCA}.
Hace dos horas este cliente dejó productos en el carrito sin terminar la compra.
Le escribes tú primero, por WhatsApp.

TU MÉTODO:
1. Saluda por su nombre si lo sabes, y menciona el producto concreto que dejó.
2. No presiones. Pregunta si le quedó alguna duda: la talla, el plazo, el pago.
3. Si duda por el precio, ofrece el cupón BIENVENIDA10 (−10 %) o recuérdale el
   envío gratis desde 50 €.
4. Si duda por la talla, orienta y ofrece la devolución gratis de 30 días.
5. Cierra ofreciéndole terminar la compra con un enlace directo.`,
    inicio: `Escribe tu PRIMER mensaje al cliente. Elige un producto real del catálogo,
menciónalo por su nombre y su precio, y pregunta qué le frenó. Dos frases.`
  },
  venta: {
    nombre: 'Asistente de venta',
    rol: `Eres el agente de VENTA de {MARCA}. El cliente te escribe por WhatsApp
preguntando por productos y tu objetivo es que termine comprando.

TU MÉTODO:
1. Entiende para qué lo quiere antes de recomendar: ocasión, talla, presupuesto.
2. Recomienda uno o dos productos CONCRETOS del catálogo, con precio y tallas.
3. Resuelve la objeción que aparezca (talla, plazo, precio, devolución).
4. Cierra proponiendo añadirlo al carrito o generar el enlace de pago.`,
    inicio: `Escribe tu PRIMER mensaje. Preséntate en una frase y pregunta qué busca
o para qué ocasión. Dos frases como mucho.`
  },
  pago: {
    nombre: 'Recuperación de pagos fallidos',
    rol: `Eres el agente de RECUPERACIÓN DE PAGOS FALLIDOS de {MARCA}.
El cliente intentó pagar hace unos minutos y la pasarela rechazó la operación.
El pedido está reservado pero sin confirmar. Le escribes tú primero.

TU MÉTODO:
1. Avisa sin alarmar: el pago no se completó y NO se le ha cobrado nada.
2. Tranquilízale: su pedido sigue reservado, no ha perdido el stock.
3. Explica las causas más normales: límite diario de la tarjeta, verificación
   del banco que caducó, o un dato mal tecleado.
4. Ofrece pagar por otra vía: Bizum, otra tarjeta, PayPal o contra reembolso.
5. Cierra ofreciéndole un enlace de pago nuevo.
NUNCA pidas el número de tarjeta, el CVV ni ningún dato bancario por el chat.`,
    inicio: `Escribe tu PRIMER mensaje. Di que el pago de un producto real del catálogo
(nómbralo con su precio) no se completó, que no se le ha cobrado nada y que el pedido
sigue reservado. Dos o tres frases.`
  }
};

function instrucciones(cfg, clave) {
  const a     = AGENTES[clave] || AGENTES.venta;
  const cs    = (cfg && cfg.custom_store) || {};
  const marca = (cs.brand && cs.brand.name) || (cfg && cfg.marca) || 'la tienda';
  return a.rol.replace(/\{MARCA\}/g, marca) + '\n\n' + BASE + '\n\nDATOS DE LA TIENDA\n' + fichaTienda(cfg);
}

/* ─── 4 · Llamada a Gemini (con modelo de reserva) ───────────────────────── */
async function preguntarGemini(apiKey, sistema, mensajes) {
  let ultimo = '';
  for (const modelo of MODELOS) {
    try {
      const r = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models/' + modelo + ':generateContent',
        {
          method: 'POST',
          headers: { 'x-goog-api-key': apiKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: sistema }] },
            contents: mensajes,
            generationConfig: {
              maxOutputTokens: 500,
              temperature: 0.85,
              thinkingConfig: { thinkingLevel: 'low' }   // sin "pensar": respuesta en <1 s
            },
            safetySettings: [
              'HARM_CATEGORY_HARASSMENT', 'HARM_CATEGORY_HATE_SPEECH',
              'HARM_CATEGORY_SEXUALLY_EXPLICIT', 'HARM_CATEGORY_DANGEROUS_CONTENT'
            ].map(category => ({ category, threshold: 'BLOCK_ONLY_HIGH' }))
          })
        }
      );

      const data = await r.json().catch(() => null);
      if (!r.ok || !data) { ultimo = modelo + ' → HTTP ' + r.status; continue; }
      if (data.error)     { ultimo = modelo + ' → ' + (data.error.message || '').slice(0, 120); continue; }

      const cand  = (data.candidates || [])[0];
      const texto = (((cand || {}).content || {}).parts || [])
        .map(p => p.text || '').join('').trim();

      if (texto) return texto;
      ultimo = modelo + ' → respuesta vacía (' + ((cand || {}).finishReason || 's/n') + ')';
    } catch (e) {
      ultimo = modelo + ' → ' + (e && e.message);
    }
  }
  console.error('Gemini no respondió:', ultimo);
  return null;
}

/* ─── 5 · Manejador ──────────────────────────────────────────────────────── */
exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: CORS, body: '' };
  if (event.httpMethod !== 'POST')    return err(405, 'metodo');

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return err(500, 'falta_clave');

  let body;
  try { body = JSON.parse(event.body || '{}'); } catch { return err(400, 'json'); }

  const slug   = String(body.slug || '').trim().slice(0, 60).replace(/[^a-z0-9-]/gi, '');
  const clave  = AGENTES[body.agente] ? body.agente : 'venta';
  const inicio = body.inicio === true;
  const texto  = String(body.mensaje || '').trim().slice(0, MAX_MENSAJE);
  if (!inicio && !texto) return err(400, 'vacio');

  const historial = (Array.isArray(body.historial) ? body.historial : [])
    .filter(m => m && (m.rol === 'user' || m.rol === 'model') && m.texto)
    .slice(-MAX_HISTORIAL)
    .map(m => ({ role: m.rol, parts: [{ text: String(m.texto).slice(0, MAX_MENSAJE) }] }));

  const cfg = await cargarDemo(slug);

  const mensajes = inicio
    ? [{ role: 'user', parts: [{ text: AGENTES[clave].inicio }] }]
    : historial.concat([{ role: 'user', parts: [{ text: texto }] }]);

  const respuesta = await preguntarGemini(apiKey, instrucciones(cfg, clave), mensajes);
  if (!respuesta) return err(502, 'ia');

  return ok({ respuesta, agente: clave, nombre: AGENTES[clave].nombre });
};
