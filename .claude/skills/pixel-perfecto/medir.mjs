#!/usr/bin/env node
/**
 * Mide una pantalla en el navegador y dice qué no calza. No edita nada.
 *
 *   node medir.mjs <archivo.html | dirección> [opciones]
 *
 *   --tamanos 1366x768,390x844   tamaños que se miden (estos son los que usa si no se indica)
 *   --zona ".panel"              mide solo dentro de ese elemento
 *   --clic "button.abrir"        pulsa antes de medir (se puede repetir; sirve para abrir un panel)
 *   --escala 0,2,4,8,12,16,24    espacios permitidos, en px
 *   --capturas carpeta           guarda una captura por tamaño
 *   --json                       entrega el detalle completo
 *
 * Termina con código 1 si hay algo en «Debe corregirse» y 2 si no pudo medir.
 * Requiere Playwright. CHROMIUM_PATH indica otro navegador.
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

function leerOpciones(argumentos) {
  const opciones = {
    destino: '',
    tamanos: '1366x768,390x844',
    zona: 'body',
    clics: [],
    escala: '0,1,2,4,6,8,10,12,16,20,24,32,40,48,64,80',
    capturas: '',
    json: false,
  };
  const conValor = {
    '--tamanos': 'tamanos',
    '--zona': 'zona',
    '--escala': 'escala',
    '--capturas': 'capturas',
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
        const bordes = [...celda.querySelectorAll('svg, img, input')].filter((x) => estilos.has(x));
        const cajas = [
          ...interior.map((t) =>
            color(t.estilo.backgroundColor)[3] > 0 && t.el !== celda
              ? t.el.getBoundingClientRect()
              : t.r,
          ),
          ...bordes.map((x) => x.getBoundingClientRect()),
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
      const donde = titulo ? `columna «${titulo.texto}»` : `columna de ${nombre(cuerpo[0].celda)}`;
      const sonMontos = montos.length >= 2 && montos.length === cuerpo.length;
      if (sonMontos) {
        if (mide(montos, 'derecha') > 1)
          anotar('debe', 'cifras', donde, 'los montos no terminan en el mismo borde derecho');
        if (montos.some((d) => !d.estilo.fontVariantNumeric.includes('tabular-nums'))) {
          anotar('conviene', 'cifras', donde, 'sin font-variant-numeric: tabular-nums');
        }
      }
      const lado =
        mide(cuerpo, 'derecha') <= 1 && mide(cuerpo, 'izquierda') > 1 ? 'derecha' : 'izquierda';
      if (titulo && mide(cuerpo, lado) <= 1) {
        const corrido = titulo[lado] - cuerpo[0][lado];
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

  // 5. Contraste
  let sinFondo = 0;
  for (const { el, estilo } of textos) {
    if (el.closest(':disabled, [aria-disabled=true]')) continue;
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

  // 6. Zona de clic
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
        `${n(r.height)} px de alto; en celular conviene 44`,
      );
    }
  }

  // 7. Curvas una dentro de otra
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

  // 8. Valores en uso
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

  // 9. Movimiento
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

  return { hallazgos, valores, textos: textos.length, controles: controles.length, sinFondo };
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
    `\nEn uso: letra ${junta(valores.letras)} | peso ${junta(valores.pesos)} | radio ${junta(valores.radios) || 'ninguno'} | ${valores.coloresTexto.length} colores de texto | ${valores.sombras.length} sombras`,
  );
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
  const ejecutable = process.env.CHROMIUM_PATH;
  const navegador = await cargarChromium().launch(ejecutable ? { executablePath: ejecutable } : {});
  const resultados = [];
  try {
    for (const [width, height] of opciones.tamanos) {
      const tactil = width < 900;
      const contexto = await navegador.newContext({
        viewport: { width, height },
        deviceScaleFactor: 2,
        isMobile: tactil,
        hasTouch: tactil,
        reducedMotion: 'reduce',
      });
      const pagina = await contexto.newPage();
      await pagina.goto(direccion, { waitUntil: 'load' });
      await pagina.evaluate(() => document.fonts.ready);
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
      resultados.push({ tamano, medida });
      await contexto.close();
    }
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
