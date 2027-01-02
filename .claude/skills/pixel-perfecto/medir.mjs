#!/usr/bin/env node
/**
 * Mide una pantalla en el navegador y dice qué no calza. No edita nada.
 *
 *   node medir.mjs <archivo.html | dirección> [opciones]
 *
 *   --tamanos 1366x768,390x844   tamaños que se miden (sin esto: PC, tableta y celular)
 *   --zona ".panel"              mide solo dentro de ese elemento
 *   --clic "button.abrir"        pulsa antes de medir (se puede repetir; sirve para abrir un panel)
 *   --sesion estado.json         entra con una sesión guardada (storageState de Playwright);
 *                                guárdela fuera del repositorio y bórrela al terminar
 *   --escala 0,2,4,8,12,16,24    espacios permitidos, en px
 *   --capturas carpeta           guarda una captura por tamaño
 *   --json                       entrega el detalle completo
 *
 * Termina con código 1 si hay algo en «Debe corregirse» y 2 si no pudo medir.
 * Requiere Playwright. Si falta su navegador, usa el del equipo; CHROMIUM_PATH indica otro.
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

function leerOpciones(argumentos) {
  const opciones = {
    destino: '',
    tamanos: '1366x768,768x1024,390x844',
    zona: 'body',
    clics: [],
    escala: '0,1,2,4,6,8,10,12,16,20,24,32,40,48,64,80',
    capturas: '',
    sesion: '',
    json: false,
  };
  const conValor = {
    '--tamanos': 'tamanos',
    '--zona': 'zona',
    '--escala': 'escala',
    '--capturas': 'capturas',
    '--sesion': 'sesion',
  };
  for (let i = 0; i < argumentos.length; i++) {
    const actual = argumentos[i];
    if (actual === '--json') opciones.json = true;
    else if (actual === '--clic') opciones.clics.push(argumentos[++i]);
    else if (conValor[actual]) opciones[conValor[actual]] = argumentos[++i];
    else if (actual.startsWith('--')) throw new Error(`No conozco la opción ${actual}`);
    else opciones.destino = actual;
  }
  const tamanos = String(opciones.tamanos)
    .split(',')
    .map((t) => t.split('x').map(Number));
  const escala = String(opciones.escala).split(',').map(Number);
  if (!opciones.destino) throw new Error('Falta el archivo o la dirección');
  if (tamanos.some((t) => t.length !== 2 || t.some((n) => !(n > 0)))) {
    throw new Error('--tamanos se escribe así: 1366x768,390x844');
  }
  if (escala.some((n) => !Number.isFinite(n))) throw new Error('--escala lleva números con coma');
  return { ...opciones, tamanos, escala };
}

function cargarChromium() {
  for (const base of [path.join(process.cwd(), 'x.js'), import.meta.url]) {
    try {
      return createRequire(base)('playwright').chromium;
    } catch {
      // Se prueba la base siguiente.
    }
  }
  throw new Error('No encuentro Playwright. Ejecute desde un proyecto que lo tenga instalado.');
}

/** Usa CHROMIUM_PATH, el navegador de Playwright o, si esa versión no está bajada, el del equipo. */
async function abrirNavegador() {
  const chromium = cargarChromium();
  const carpeta = process.env.PLAYWRIGHT_BROWSERS_PATH;
  const delEquipo = [carpeta && path.join(carpeta, 'chromium'), '/opt/pw-browsers/chromium'].find(
    (ruta) => ruta && fs.existsSync(ruta),
  );
  const propio = fs.existsSync(chromium.executablePath()) ? undefined : delEquipo;
  const executablePath = process.env.CHROMIUM_PATH || propio;
  return chromium.launch(executablePath ? { executablePath } : {});
}

/** Corre dentro de la página. */
function medirEnPagina({ selectorZona, escala, tactil }) {
  const zona = document.querySelector(selectorZona);
  if (!zona) return { falta: true };
  const hallazgos = [];
  const anotar = (nivel, regla, donde, detalle) => hallazgos.push({ nivel, regla, donde, detalle });
  const n = (valor) => Math.round(valor * 10) / 10;
  const px = (valor) => parseFloat(valor) || 0;

  const nombre = (el) => {
    const clase = typeof el.className === 'string' ? el.className.trim().split(/\s+/)[0] : '';
    const texto = (el.getAttribute('aria-label') || el.textContent || '')
      .trim()
      .replace(/\s+/g, ' ');
    const base = el.tagName.toLowerCase() + (el.id ? `#${el.id}` : clase ? `.${clase}` : '');
    return texto ? `${base} «${texto.slice(0, 28)}${texto.length > 28 ? '…' : ''}»` : base;
  };

  const lienzo = document.createElement('canvas');
  lienzo.width = lienzo.height = 1;
  const pincel = lienzo.getContext('2d', { willReadFrequently: true });
  const memoriaColor = new Map();
  const color = (css) => {
    if (!memoriaColor.has(css)) {
      pincel.clearRect(0, 0, 1, 1);
      pincel.fillStyle = css;
      pincel.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = pincel.getImageData(0, 0, 1, 1).data;
      memoriaColor.set(css, [r, g, b, a / 255]);
    }
    return memoriaColor.get(css);
  };
  const mezclar = (arriba, abajo) => {
    const a = arriba[3];
    return [0, 1, 2].map((i) => arriba[i] * a + abajo[i] * (1 - a)).concat(1);
  };
  const luz = (c) => {
    const [r, g, b] = c.slice(0, 3).map((v) => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contraste = (a, b) => {
    const [mayor, menor] = [luz(a), luz(b)].sort((x, y) => y - x);
    return (mayor + 0.05) / (menor + 0.05);
  };
  /** Fondo real detrás de un elemento; null si hay una imagen o degradado y no se puede calcular. */
  const fondoDe = (el) => {
    const capas = [];
    for (let actual = el; actual; actual = actual.parentElement) {
      const estilo = getComputedStyle(actual);
      if (estilo.backgroundImage !== 'none') return null;
      const capa = color(estilo.backgroundColor);
      if (capa[3] > 0) capas.push(capa);
      if (capa[3] === 1) break;
    }
    return capas.reverse().reduce((abajo, arriba) => mezclar(arriba, abajo), [255, 255, 255, 1]);
  };

  const enPantalla = (r) =>
    r.top < innerHeight && r.bottom > 0 && r.left < innerWidth && r.right > 0;
  const visible = (el) => {
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    if (!enPantalla(r)) return true;
    const x = Math.min(Math.max(r.left + r.width / 2, 1), innerWidth - 1);
    const y = Math.min(Math.max(r.top + r.height / 2, 1), innerHeight - 1);
    const encima = document.elementFromPoint(x, y);
    return !encima || el.contains(encima) || encima.contains(el);
  };

  const todos = [zona, ...zona.querySelectorAll('*')].filter(
    (el) => !(el instanceof SVGElement && el.tagName !== 'svg') && visible(el),
  );
  const estilos = new Map(todos.map((el) => [el, getComputedStyle(el)]));

  /** Recorta un rectángulo con los antepasados que esconden lo que se sale. */
  const recortar = (el, r) => {
    let [left, top, right, bottom] = [r.left, r.top, r.right, r.bottom];
    for (let a = el; a && a !== document.body; a = a.parentElement) {
      const e = getComputedStyle(a);
      if (e.display === 'inline' || (e.overflowX === 'visible' && e.overflowY === 'visible'))
        continue;
      const c = a.getBoundingClientRect();
      [left, top] = [Math.max(left, c.left), Math.max(top, c.top)];
      [right, bottom] = [Math.min(right, c.right), Math.min(bottom, c.bottom)];
    }
    return { left, top, right, bottom, width: right - left, height: bottom - top };
  };

  /** Elementos con texto propio, medidos por sus letras y no por su caja. */
  const textos = todos.flatMap((el) => {
    const nodos = [...el.childNodes].filter((h) => h.nodeType === 3 && h.textContent.trim());
    if (nodos.length === 0) return [];
    const rango = document.createRange();
    rango.setStartBefore(nodos[0]);
    rango.setEndAfter(nodos[nodos.length - 1]);
    const r = recortar(el, rango.getBoundingClientRect());
    return r.width > 0 && r.height > 0
      ? [{ el, r, estilo: estilos.get(el), texto: el.textContent.trim() }]
      : [];
  });
  const esControl = (el) =>
    el.matches(
      'button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=tab], [role=checkbox], [role=switch]',
    );
  const controles = todos.filter(esControl);

  // 1. Desborde y textos cortados o montados
  const sobra = document.documentElement.scrollWidth - document.documentElement.clientWidth;
  if (sobra > 1) anotar('debe', 'desborde', 'página', `se desplaza ${sobra} px hacia el lado`);
  for (const { el, estilo } of textos) {
    if (estilo.overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 1) {
      const conPuntos = estilo.textOverflow === 'ellipsis';
      if (!conPuntos && ['auto', 'scroll'].includes(estilo.overflowX)) continue;
      if (conPuntos && el.title) continue;
      anotar(
        conPuntos ? 'conviene' : 'debe',
        'texto cortado',
        nombre(el),
        `faltan ${el.scrollWidth - el.clientWidth} px${conPuntos ? '; el texto completo no se puede ver' : ''}`,
      );
    }
  }
  const aLaVista = textos.filter((t) => enPantalla(t.r));
  for (let i = 0; i < aLaVista.length; i++) {
    for (let j = i + 1; j < aLaVista.length; j++) {
      const [a, b] = [aLaVista[i], aLaVista[j]];
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const ancho = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const alto = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (ancho > 2 && alto > Math.min(a.r.height, b.r.height) * 0.35) {
        anotar(
          'debe',
          'textos montados',
          nombre(a.el),
          `se cruza ${n(ancho)} × ${n(alto)} px con ${nombre(b.el)}`,
        );
      }
    }
  }

  // 2. Bordes izquierdos que casi calzan
  const bloque = (el) =>
    el.closest('form, table, aside, dialog, header, footer, nav, section, main, [role=dialog]') ??
    zona;
  const porBloque = new Map();
  for (const t of textos) {
    if (t.el.closest('td, th, [role=cell], [role=gridcell], button, svg')) continue;
    if (!['start', 'left'].includes(t.estilo.textAlign)) continue;
    const lista = porBloque.get(bloque(t.el)) ?? [];
    lista.push(t);
    porBloque.set(bloque(t.el), lista);
  }
  for (const lista of porBloque.values()) {
    const primeros = lista.filter(
      (t) =>
        !lista.some(
          (o) => o !== t && o.r.right <= t.r.left && o.r.top < t.r.bottom && o.r.bottom > t.r.top,
        ),
    );
    const bordes = [];
    for (const t of primeros.sort((a, b) => a.r.left - b.r.left)) {
      const ultimo = bordes[bordes.length - 1];
      if (ultimo && t.r.left - ultimo.x <= 0.5) ultimo.items.push(t);
      else bordes.push({ x: t.r.left, items: [t] });
    }
    for (let i = 1; i < bordes.length; i++) {
      const salto = bordes[i].x - bordes[i - 1].x;
      if (salto <= 3) {
        anotar(
          'debe',
          'borde izquierdo',
          nombre(bordes[i].items[0].el),
          `parte en ${n(bordes[i].x)} y ${nombre(bordes[i - 1].items[0].el)} en ${n(bordes[i - 1].x)}: ${n(salto)} px de diferencia`,
        );
      }
    }
  }

  // 3. Filas: altos de controles y centro del ícono con su texto
  for (const fila of todos) {
    const estilo = estilos.get(fila);
    if (!estilo.display.includes('flex') || !estilo.flexDirection.startsWith('row')) continue;
    const hijos = [...fila.children].filter((h) => estilos.has(h));
    const cajas = hijos.filter((h) =>
      h.matches('button, input:not([type=checkbox]):not([type=radio]), select'),
    );
    const alturas = cajas.map((h) => h.getBoundingClientRect().height);
    const distancia = Math.max(...alturas) - Math.min(...alturas);
    if (cajas.length > 1 && distancia > 0.5 && distancia <= 8) {
      anotar(
        'debe',
        'alto de controles',
        nombre(fila),
        `miden ${[...new Set(alturas.map(n))].join(', ')} px en la misma fila`,
      );
    }
    const icono = hijos.find((h) => h.tagName === 'svg');
    const texto = textos.find((t) => t.el === fila || hijos.includes(t.el));
    if (
      icono &&
      texto &&
      estilo.alignItems === 'center' &&
      texto.r.height < px(texto.estilo.fontSize) * 2
    ) {
      const caja = icono.getBoundingClientRect();
      const corrido = caja.top + caja.height / 2 - (texto.r.top + texto.r.height / 2);
      if (Math.abs(corrido) > 1)
        anotar(
          'conviene',
          'ícono y texto',
          nombre(fila),
          `el ícono está ${n(corrido)} px corrido del centro`,
        );
    }
  }

  // 4. Tablas: encabezado sobre su columna y cifras
  const esMonto = /^[-−(]?\s*\$?\s*[-−]?\d{1,3}(?:[.,]\d{3})*(?:[.,]\d+)?\s*%?\)?$/;
  for (const tabla of todos.filter((el) => el.matches('table, [role=table], [role=grid]'))) {
    const filas = [...tabla.querySelectorAll('tr, [role=row]')].filter((f) => estilos.has(f));
    const columnas = new Map();
    for (const fila of filas) {
      [...fila.children].forEach((celda, i) => {
        const interior = textos.filter((t) => celda.contains(t.el));
        if (interior.length === 0 || celda.colSpan > 1) return;
        // Un ícono o una etiqueta con fondo también marcan el borde de la columna.
        const conCaja = (x) => {
          const e = estilos.get(x);
          return color(e.backgroundColor)[3] > 0 || px(e.borderTopWidth) > 0;
        };
        const adornos = [...celda.querySelectorAll('*')].filter(
          (x) =>
            estilos.has(x) &&
            (x.matches('svg, img, input') || (!x.textContent.trim() && conCaja(x))),
        );
        const cajas = [
          ...interior.map((t) =>
            t.el !== celda && conCaja(t.el) ? t.el.getBoundingClientRect() : t.r,
          ),
          ...adornos.map((x) => x.getBoundingClientRect()),
        ];
        const dato = {
          celda,
          texto: celda.textContent.trim(),
          estilo: interior[0].estilo,
          izquierda: Math.min(...cajas.map((c) => c.left)),
          derecha: Math.max(...cajas.map((c) => c.right)),
          encabezado: celda.matches('thead th, [role=columnheader]'),
        };
        columnas.set(i, [...(columnas.get(i) ?? []), dato]);
      });
    }
    for (const datos of columnas.values()) {
      const cuerpo = datos.filter((d) => !d.encabezado);
      const titulo = datos.find((d) => d.encabezado);
      if (cuerpo.length < 2) continue;
      const montos = cuerpo.filter((d) => esMonto.test(d.texto));
      const mide = (lista, lado) =>
        Math.max(...lista.map((d) => d[lado])) - Math.min(...lista.map((d) => d[lado]));
      const donde = titulo
        ? `columna «${titulo.texto.replace(/\s*\?$/, '')}»`
        : `columna de ${nombre(cuerpo[0].celda)}`;
      const sonMontos = montos.length >= 2 && montos.length === cuerpo.length;
      if (sonMontos) {
        if (mide(montos, 'derecha') > 1)
          anotar('debe', 'cifras', donde, 'los montos no terminan en el mismo borde derecho');
        if (montos.some((d) => !d.estilo.fontVariantNumeric.includes('tabular-nums'))) {
          anotar('conviene', 'cifras', donde, 'sin font-variant-numeric: tabular-nums');
        }
      }
      // Con todos los datos iguales calzan los dos lados: vale el que esté más cerca del título.
      const lados = ['izquierda', 'derecha'].filter((l) => mide(cuerpo, l) <= 1);
      if (titulo && lados.length) {
        const distancia = (l) => titulo[l] - cuerpo[0][l];
        const lado = lados.sort((a, b) => Math.abs(distancia(a)) - Math.abs(distancia(b)))[0];
        const corrido = distancia(lado);
        if (Math.abs(corrido) > 1) {
          anotar(
            'debe',
            'encabezado',
            donde,
            `el título está ${n(corrido)} px corrido del borde ${lado === 'derecha' ? 'derecho' : 'izquierdo'} de sus datos`,
          );
        }
      }
    }
  }

  // 5. Tablas: columnas tapadas o fuera de la vista, y avisos que se repiten
  let filasALaVista = 0;
  for (const tabla of todos.filter((el) => el.matches('table, [role=table], [role=grid]'))) {
    const filas = [...tabla.querySelectorAll('tr, [role=row]')].filter((f) => estilos.has(f));
    const caja = [
      ...(function* () {
        for (let a = tabla; a; a = a.parentElement) yield a;
      })(),
    ].find((a) => ['auto', 'scroll', 'hidden'].includes(getComputedStyle(a).overflowX));
    const limite = Math.min(innerWidth, caja ? caja.getBoundingClientRect().right : innerWidth);
    const titulos = [
      ...(filas.find((f) => f.querySelector('th, [role=columnheader]'))?.children ?? []),
    ];
    const cuerpo = filas.filter((f) => f.querySelector('td, [role=cell], [role=gridcell]'));
    filasALaVista += cuerpo.filter((f) => {
      const c = f.getBoundingClientRect();
      return c.top >= 0 && c.bottom <= innerHeight;
    }).length;
    const tapadas = new Map();
    const afuera = new Set();
    const repetidos = new Map();
    for (const fila of cuerpo) {
      const celdas = [...fila.children];
      const fijas = celdas.filter((c) => {
        const e = getComputedStyle(c);
        return e.position === 'sticky' && (e.left !== 'auto' || e.right !== 'auto');
      });
      celdas.forEach((celda, i) => {
        const texto = celda.textContent.trim().replace(/\s+/g, ' ');
        if (!texto || fijas.includes(celda) || !celda.checkVisibility()) return;
        const rango = document.createRange();
        rango.selectNodeContents(celda);
        const t = rango.getBoundingClientRect();
        const titulo = titulos[i]?.textContent.trim().replace(/\s*\?$/, '') || `${i + 1}`;
        const cubre = Math.max(
          0,
          ...fijas.map((f) => {
            const c = f.getBoundingClientRect();
            return Math.min(t.right, c.right) - Math.max(t.left, c.left);
          }),
        );
        if (cubre > 2) tapadas.set(titulo, Math.max(cubre, tapadas.get(titulo) ?? 0));
        else if (t.left >= limite) afuera.add(titulo);
        const llamativo = textos.find((x) => {
          if (!celda.contains(x.el)) return false;
          const [r, g, b] = color(x.estilo.color);
          return (
            Math.max(r, g, b) - Math.min(r, g, b) > 60 || color(x.estilo.backgroundColor)[3] > 0
          );
        });
        if (llamativo) {
          const clave = `${titulo}|${llamativo.texto}`;
          repetidos.set(clave, (repetidos.get(clave) ?? 0) + 1);
        }
      });
    }
    for (const [titulo, ancho] of tapadas) {
      anotar(
        'debe',
        'columna tapada',
        `columna «${titulo}»`,
        `una columna fija le cubre ${n(ancho)} px`,
      );
    }
    if (afuera.size) {
      anotar(
        'conviene',
        'columnas fuera',
        nombre(tabla).split(' «')[0],
        `hay que desplazar para ver: ${[...afuera].join(', ')}`,
      );
    }
    for (const [clave, veces] of repetidos) {
      const [titulo, texto] = clave.split('|');
      if (cuerpo.length >= 6 && veces >= cuerpo.length * 0.6) {
        anotar(
          'conviene',
          'aviso repetido',
          `columna «${titulo}»`,
          `«${texto.slice(0, 40)}» destaca en ${veces} de ${cuerpo.length} filas: ya no avisa`,
        );
      }
    }
  }

  // 6. Nombres de los controles y emojis usados como íconos
  for (const el of controles) {
    if (el.closest('[aria-hidden=true]')) continue;
    const conNombre =
      el.getAttribute('aria-label')?.trim() ||
      el.getAttribute('aria-labelledby') ||
      el.title ||
      [...(el.labels ?? [])].some((l) => l.textContent.trim() || l.getAttribute('aria-label')) ||
      (!el.matches('input, select, textarea') &&
        (el.textContent.trim() || el.querySelector('img[alt]:not([alt=""]), svg title'))) ||
      el.matches('input[type=submit], input[type=button]');
    if (conNombre) continue;
    if (el.placeholder)
      anotar(
        'debe',
        'sin nombre',
        `${nombre(el)} «${el.placeholder}»`,
        'el texto de ejemplo desaparece al escribir; falta una etiqueta',
      );
    else anotar('debe', 'sin nombre', nombre(el), 'un lector de pantalla no puede decir qué es');
  }
  const emojis = textos.filter((t) =>
    /\p{Emoji_Presentation}/u.test(
      [...t.el.childNodes]
        .filter((h) => h.nodeType === 3)
        .map((h) => h.textContent)
        .join(''),
    ),
  );
  if (emojis.length)
    anotar(
      'conviene',
      'emoji',
      nombre(emojis[0].el),
      `${emojis.length} textos con emoji; cambia en cada equipo, use un ícono dibujado`,
    );

  // 7. Contraste
  let sinFondo = 0;
  for (const { el, estilo, texto } of textos) {
    if (el.closest(':disabled, [aria-disabled=true]')) continue;
    // Un separador («/», «·») es adorno: no hay nada que leer.
    if (!/[\p{L}\p{N}]/u.test(texto)) continue;
    const fondo = fondoDe(el);
    if (!fondo) {
      sinFondo++;
      continue;
    }
    let opacidad = 1;
    for (let a = el; a; a = a.parentElement) opacidad *= Number(getComputedStyle(a).opacity);
    const letra = [...color(estilo.color)];
    letra[3] *= opacidad;
    const razon = contraste(mezclar(letra, fondo), fondo);
    const tamano = px(estilo.fontSize);
    const minimo = tamano >= 24 || (tamano >= 18.66 && Number(estilo.fontWeight) >= 700) ? 3 : 4.5;
    if (razon < minimo)
      anotar('debe', 'contraste', nombre(el), `${razon.toFixed(2)}:1, y necesita ${minimo}:1`);
  }

  // 8. Zona de clic
  const zonaClic = (el) => (el.matches('input') && el.closest('label')) || el;
  const cajasClic = controles.map((el) => ({ el, r: zonaClic(el).getBoundingClientRect() }));
  for (const { el, r } of cajasClic) {
    if (estilos.get(el).display === 'inline' && el.matches('a')) continue;
    if (r.width < 23.5 || r.height < 23.5) {
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const estorba = cajasClic.some((o) => {
        if (o.el === el || o.el.contains(el) || el.contains(o.el)) return false;
        const dx = Math.max(o.r.left - cx, 0, cx - o.r.right);
        const dy = Math.max(o.r.top - cy, 0, cy - o.r.bottom);
        const chico = o.r.width < 23.5 || o.r.height < 23.5;
        const centros = Math.hypot(o.r.left + o.r.width / 2 - cx, o.r.top + o.r.height / 2 - cy);
        return Math.hypot(dx, dy) < 12 || (chico && centros < 24);
      });
      if (estorba)
        anotar(
          'debe',
          'zona de clic',
          nombre(el),
          `${n(r.width)} × ${n(r.height)} px; el mínimo es 24 × 24, o 24 px libres alrededor del centro`,
        );
    } else if (tactil && r.height < 43.5) {
      anotar(
        'conviene',
        'zona de toque',
        nombre(el),
        `${n(r.height)} px de alto; con el dedo conviene 44`,
      );
    }
  }

  // 9. Curvas una dentro de otra
  const conCuerpo = (e) =>
    color(e.backgroundColor)[3] > 0 ||
    e.backgroundImage !== 'none' ||
    px(e.borderTopWidth) > 0 ||
    e.boxShadow !== 'none';
  for (const el of todos) {
    const padre = el.parentElement;
    if (!padre || !estilos.has(padre)) continue;
    const [de, dp] = [estilos.get(el), estilos.get(padre)];
    const [ri, re] = [px(de.borderTopLeftRadius), px(dp.borderTopLeftRadius)];
    if (!ri || !re || !conCuerpo(de) || !conCuerpo(dp)) continue;
    const [a, b] = [el.getBoundingClientRect(), padre.getBoundingClientRect()];
    if (ri >= a.height / 2 || re >= b.height / 2) continue;
    const margen = Math.max(a.left - b.left, a.top - b.top);
    if (margen < 0 || margen >= re) continue;
    const ideal = re - margen;
    if (Math.abs(ri - ideal) > 2) {
      anotar(
        'conviene',
        'curvas',
        nombre(el),
        `radio ${n(ri)} a ${n(margen)} px de un borde de ${n(re)}: calza con ${n(ideal)}`,
      );
    }
  }

  // 10. Valores en uso
  const contar = (valores) => {
    const cuenta = new Map();
    for (const v of valores) cuenta.set(v, (cuenta.get(v) ?? 0) + 1);
    return [...cuenta].sort((a, b) => b[1] - a[1]).map(([valor, veces]) => ({ valor, veces }));
  };
  const espacios = todos.flatMap((el) => {
    const e = estilos.get(el);
    const lados = [e.paddingTop, e.paddingRight, e.paddingBottom, e.paddingLeft];
    if (/flex|grid/.test(e.display)) lados.push(e.rowGap, e.columnGap);
    return lados.map(px).filter((v) => v > 0);
  });
  const fuera = contar(espacios.filter((v) => !escala.some((s) => Math.abs(s - v) <= 0.3)).map(n));
  const valores = {
    letras: contar(textos.map((t) => n(px(t.estilo.fontSize)))),
    pesos: contar(textos.map((t) => Number(t.estilo.fontWeight))),
    coloresTexto: contar(textos.map((t) => t.estilo.color)),
    radios: contar(
      todos.map((el) => n(px(estilos.get(el).borderTopLeftRadius))).filter((v) => v > 0 && v < 100),
    ),
    sombras: contar(todos.map((el) => estilos.get(el).boxShadow).filter((v) => v !== 'none')),
    espaciosFuera: fuera,
  };
  const lista = (datos) => datos.map((d) => `${d.valor} (${d.veces})`).join(', ');
  const tope = (clave, maximo, regla) => {
    if (valores[clave].length > maximo) {
      anotar(
        'conviene',
        regla,
        'toda la pantalla',
        `${valores[clave].length} distintos, y bastan ${maximo}: ${lista(valores[clave].slice(0, 12))}`,
      );
    }
  };
  tope('letras', 5, 'tamaños de letra');
  tope('pesos', 3, 'pesos de letra');
  tope('radios', 4, 'radios');
  tope('sombras', 3, 'sombras');
  if (fuera.length)
    anotar(
      'conviene',
      'espacios fuera de la escala',
      'toda la pantalla',
      lista(fuera.slice(0, 12)),
    );
  const chicos = textos.filter((t) => px(t.estilo.fontSize) < 11.9);
  if (chicos.length)
    anotar('conviene', 'letra chica', nombre(chicos[0].el), `${chicos.length} textos bajo 12 px`);
  const apretados = textos.filter(
    (t) =>
      t.r.height > px(t.estilo.fontSize) * 2.2 &&
      px(t.estilo.lineHeight) > 0 &&
      px(t.estilo.lineHeight) / px(t.estilo.fontSize) < 1.2,
  );
  if (apretados.length)
    anotar(
      'conviene',
      'interlineado',
      nombre(apretados[0].el),
      `${apretados.length} textos de varias líneas bajo 1,2`,
    );

  const largos = textos.filter((t) => {
    const lineas = Math.round(
      t.r.height / (px(t.estilo.lineHeight) || px(t.estilo.fontSize) * 1.2),
    );
    return lineas >= 2 && t.texto.length / lineas > 85;
  });
  if (largos.length)
    anotar(
      'conviene',
      'líneas largas',
      nombre(largos[0].el),
      `${largos.length} textos pasan de 85 caracteres por línea; se leen bien entre 65 y 75`,
    );

  // 11. Paleta. Se mide en OKLCH: claridad, intensidad y tono como los ve el ojo.
  const oklch = ([r, g, b]) => {
    const [x, y, z] = [r, g, b].map((v) => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    const l = Math.cbrt(0.4122214708 * x + 0.5363325363 * y + 0.0514459929 * z);
    const m = Math.cbrt(0.2119034982 * x + 0.6806995451 * y + 0.1073969566 * z);
    const s = Math.cbrt(0.0883024619 * x + 0.2817188376 * y + 0.6299787005 * z);
    const claro = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
    const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
    const q = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
    return {
      claro,
      a,
      q,
      fuerza: Math.hypot(a, q),
      tono: ((Math.atan2(q, a) * 180) / Math.PI + 360) % 360,
    };
  };
  const hex = (c) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  const usos = new Map();
  const usar = (css, donde, tipo) => {
    const c = color(css);
    if (c[3] < 0.9) return; // lo transparente depende de lo que tiene detrás
    const clave = `${tipo}|${hex(c.slice(0, 3))}`;
    if (!usos.has(clave))
      usos.set(clave, { tipo, hex: hex(c.slice(0, 3)), donde, veces: 0, ...oklch(c) });
    usos.get(clave).veces++;
  };
  for (const t of textos) usar(t.estilo.color, nombre(t.el), 'texto');
  for (const el of todos) {
    const e = estilos.get(el);
    if (color(e.backgroundColor)[3] > 0) usar(e.backgroundColor, nombre(el), 'fondo');
    if (px(e.borderTopWidth) > 0) usar(e.borderTopColor, nombre(el), 'línea');
    if (el.tagName !== 'svg') continue;
    for (const figura of el.querySelectorAll('path, rect, circle, line, polyline, polygon')) {
      const f = getComputedStyle(figura);
      if (f.fill !== 'none') usar(f.fill, nombre(el), 'dibujo');
      if (f.stroke !== 'none') usar(f.stroke, nombre(el), 'dibujo');
    }
  }
  const pintados = [...usos.values()];
  const conColor = pintados.filter((u) => u.fuerza >= 0.045).sort((a, b) => a.tono - b.tono);
  const familias = [];
  for (const u of conColor) {
    const ultima = familias.at(-1);
    if (ultima && u.tono - ultima.at(-1).tono < 22) ultima.push(u);
    else familias.push([u]);
  }
  // El rojo queda a los dos lados del cero.
  if (familias.length > 1 && familias[0][0].tono + 360 - familias.at(-1).at(-1).tono < 22)
    familias[0].unshift(...familias.pop());
  const muestra = (lista) => [...new Set(lista.map((u) => u.hex))].slice(0, 6).join(', ');
  valores.familiasColor = familias.map((f) => muestra(f));
  if (familias.length > 3)
    anotar(
      'conviene',
      'paleta',
      'toda la pantalla',
      `${familias.length} colores distintos compiten, y bastan 3 (acción, señal y error): ${familias.map((f) => f[0].hex).join(', ')}`,
    );
  const estridentes = conColor.filter((u) => u.fuerza > 0.18);
  if (estridentes.length)
    anotar(
      'conviene',
      'color estridente',
      estridentes[0].donde,
      `baje la intensidad de ${muestra(estridentes)}`,
    );
  const puros = pintados.filter(
    (u) => (u.tipo === 'texto' || u.tipo === 'fondo') && u.fuerza < 0.002 && u.claro < 0.985,
  );
  if (puros.length)
    anotar(
      'conviene',
      'gris sin tono',
      puros[0].donde,
      `${muestra(puros)}: los grises llevan un poco del color de la pantalla`,
    );
  const parecidos = [];
  for (const [i, u] of pintados.entries())
    for (const o of pintados.slice(i + 1))
      if (
        u.tipo === o.tipo &&
        u.hex !== o.hex &&
        Math.hypot(u.claro - o.claro, u.a - o.a, u.q - o.q) < 0.008
      )
        parecidos.push(`${u.hex} y ${o.hex}`);
  if (parecidos.length)
    anotar(
      'conviene',
      'colores casi iguales',
      'toda la pantalla',
      `${parecidos.slice(0, 4).join('; ')}: deje uno`,
    );
  const sueltos = textos.filter((t) => !t.el.closest('button, a, input, select, nav, [role=tab]'));
  const pintado = sueltos.filter((t) => {
    const c = oklch(color(t.estilo.color));
    return c.fuerza >= 0.06 && c.claro < 0.9;
  });
  if (sueltos.length >= 10 && pintado.length > sueltos.length * 0.15)
    anotar(
      'conviene',
      'mucho texto en color',
      nombre(pintado[0].el),
      `${pintado.length} de ${sueltos.length} textos: el color ya no destaca nada`,
    );

  // 12. Movimiento
  const mueve = todos.filter((el) => {
    const e = estilos.get(el);
    return px(e.transitionDuration) > 0 && e.transitionProperty.split(', ').includes('all');
  });
  if (mueve.length)
    anotar(
      'conviene',
      'movimiento',
      nombre(mueve[0]),
      `${mueve.length} elementos con transition: all; nombre las propiedades`,
    );

  return {
    hallazgos,
    valores,
    filasALaVista,
    textos: textos.length,
    controles: controles.length,
    sinFondo,
  };
}

/** Recorre con Tab y devuelve los controles que no cambian al recibir el foco. */
async function revisarFoco(pagina, limite = 30) {
  await pagina.addStyleTag({ content: '*, ::before, ::after { transition: none !important; }' });
  await pagina.evaluate(() => document.activeElement?.blur?.());
  const sinFoco = [];
  let vistos = 0;
  for (let i = 0; i < limite; i++) {
    await pagina.keyboard.press('Tab');
    const resultado = await pagina.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      if (el.dataset.medirVisto) return { repetido: true };
      el.dataset.medirVisto = 'si';
      const cadena = [
        el,
        el.nextElementSibling,
        el.parentElement,
        el.parentElement?.parentElement,
        // En una fila de lista el foco suele dibujarse en la fila, no en su botón.
        el.closest('tr, li, [role=row], [role=option]'),
      ].filter(Boolean);
      const foto = () =>
        cadena
          .flatMap((x) => [null, '::before', '::after'].map((p) => getComputedStyle(x, p)))
          .map(
            (e) =>
              `${e.outlineStyle === 'none' ? '' : e.outline}|${e.boxShadow}|${e.borderColor}|${e.backgroundColor}`,
          )
          .join('/');
      const con = foto();
      const previo = el.style.cssText;
      el.blur();
      const sin = foto();
      el.style.cssText = previo;
      el.focus({ focusVisible: true, preventScroll: true });
      const texto = (el.getAttribute('aria-label') || el.textContent || el.id || '')
        .trim()
        .replace(/\s+/g, ' ')
        .slice(0, 28);
      return { igual: con === sin, nombre: `${el.tagName.toLowerCase()} «${texto}»` };
    });
    if (!resultado || resultado.repetido) break;
    vistos++;
    if (resultado.igual) sinFoco.push(resultado.nombre);
  }
  return { sinFoco, vistos };
}

function imprimir({ tamano, medida }) {
  const { hallazgos, valores } = medida;
  console.log(
    `\n== ${tamano} · ${medida.textos} textos, ${medida.controles} controles, ${medida.focos} recorridos con Tab`,
  );
  for (const [nivel, titulo] of [
    ['debe', 'Debe corregirse'],
    ['conviene', 'Conviene'],
  ]) {
    const grupo = hallazgos.filter((h) => h.nivel === nivel);
    console.log(`\n${titulo}: ${grupo.length}`);
    const porRegla = Map.groupBy(grupo, (h) => h.regla);
    for (const [regla, casos] of porRegla) {
      // Lo que se repite en cada fila es una sola causa: se muestra una vez, con su cantidad.
      const causas = [
        ...Map.groupBy(casos, (h) =>
          h.donde.startsWith('columna') ? h.donde : h.donde.split(' «')[0],
        ).values(),
      ];
      for (const iguales of causas.slice(0, 6)) {
        const veces = iguales.length > 1 ? ` (${iguales.length} casos)` : '';
        console.log(`  [${regla}] ${iguales[0].donde}: ${iguales[0].detalle}${veces}`);
      }
      if (causas.length > 6)
        console.log(`  [${regla}] y ${causas.length - 6} causas más (use --json)`);
    }
  }
  const junta = (datos) => datos.map((d) => d.valor).join(' · ');
  console.log(
    `\nEn uso: letra ${junta(valores.letras)} | peso ${junta(valores.pesos)} | radio ${junta(valores.radios) || 'ninguno'} | ${valores.coloresTexto.length} colores de texto | ${valores.familiasColor.length} familias de color | ${valores.sombras.length} sombras`,
  );
  if (medida.filasALaVista)
    console.log(`Filas de tabla completas a la vista: ${medida.filasALaVista}`);
  if (medida.sinFondo)
    console.log(
      `Sin medir: el contraste de ${medida.sinFondo} textos sobre imagen o degradado. Mírelos.`,
    );
}

async function principal() {
  const opciones = leerOpciones(process.argv.slice(2));
  const esDireccion = /^(https?|file):/.test(opciones.destino);
  if (!esDireccion && !fs.existsSync(opciones.destino))
    throw new Error(`No existe ${opciones.destino}`);
  const direccion = esDireccion
    ? opciones.destino
    : pathToFileURL(path.resolve(opciones.destino)).href;
  const navegador = await abrirNavegador();
  let resultados = [];
  try {
    const medirTamano = async ([width, height]) => {
      const tactil = width < 900;
      const contexto = await navegador.newContext({
        viewport: { width, height },
        deviceScaleFactor: 2,
        isMobile: tactil,
        hasTouch: tactil,
        reducedMotion: 'reduce',
        ...(opciones.sesion ? { storageState: opciones.sesion } : {}),
      });
      const pagina = await contexto.newPage();
      await pagina.goto(direccion, { waitUntil: 'load' });
      await pagina.evaluate(() => document.fonts.ready);
      if (/^http/.test(direccion)) {
        await pagina.waitForLoadState('networkidle', { timeout: 12_000 }).catch(() => undefined);
      }
      await pagina.waitForTimeout(400);
      for (const selector of opciones.clics) {
        await pagina.locator(selector).first().click({ timeout: 5000 });
        await pagina.waitForTimeout(500);
      }
      const tamano = `${width}x${height}`;
      if (opciones.capturas) {
        fs.mkdirSync(opciones.capturas, { recursive: true });
        await pagina.screenshot({ path: path.join(opciones.capturas, `${tamano}.png`) });
      }
      const medida = await pagina.evaluate(medirEnPagina, {
        selectorZona: opciones.zona,
        escala: opciones.escala,
        tactil,
      });
      if (medida.falta) throw new Error(`No encuentro ${opciones.zona} en ${tamano}`);
      const foco = await revisarFoco(pagina);
      medida.focos = foco.vistos;
      for (const donde of foco.sinFoco) {
        medida.hallazgos.push({
          nivel: 'debe',
          regla: 'foco',
          donde,
          detalle: 'no cambia al llegar con Tab',
        });
      }
      await contexto.close();
      return { tamano, medida };
    };
    resultados = await Promise.all(opciones.tamanos.map(medirTamano));
  } finally {
    await navegador.close();
  }
  if (opciones.json) console.log(JSON.stringify(resultados, null, 2));
  else resultados.forEach(imprimir);
  process.exitCode = resultados.some((r) => r.medida.hallazgos.some((h) => h.nivel === 'debe'))
    ? 1
    : 0;
}

principal().catch((error) => {
  console.error(
    `No se pudo medir: ${error instanceof Error ? error.message.split('\n')[0] : 'error desconocido'}`,
  );
  process.exitCode = 2;
});
