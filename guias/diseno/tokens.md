# Tokens

Valores permitidos en código nuevo. Los tokens globales no se modifican sin pedido explícito ([V-1](reglas.md#v--visual)).

## Las tres capas

```
1. Global    src/styles.css           --bitacora-*  --erp-*
                  ▼
2. Módulo    :host del container      --adm-nom-primary: var(--erp-primary)
                  ▼
3. Uso       clases del módulo        border: 1px solid var(--adm-nom-linea)
```

El módulo declara sus nombres en el `:host` y apunta a los globales:

```css
:host {
  --xx-surface: var(--bitacora-surface);
  --xx-ink: var(--bitacora-text);
  --xx-muted: var(--erp-tinta-2);
  --xx-linea: var(--erp-linea);
  --xx-campo-borde: var(--erp-borde);
  --xx-primary: var(--erp-primary);
  --xx-primary-hover: var(--erp-primary-hover);
}
```

Los tokens del módulo llevan **prefijo propio**. No redefinir `--erp-*` ni `--bitacora-*` en un `:host`, salvo los de medida que los componentes compartidos leen a propósito (`--erp-control-height`, `--erp-select-panel-z`, `--erp-floating-ui-z`).

## Color

Paleta verde petróleo, elegida por el dueño el 28-12-2026. Todos los colores están en `src/styles.css`; en un componente se escribe el token, nunca el valor.

| Rol | Token | Valor |
|-----|-------|-------|
| Superficie | `--bitacora-surface` | `#ffffff` |
| Acción principal, foco, enlace | `--erp-primary` | `#0f6068` (7,3:1) |
| Acción principal al pasar el cursor | `--erp-primary-hover` | `#0b4c53` (9,7:1) |
| Franja del mes en celular, marca | `--erp-marca` | `#0d3b42` (12,2:1) |
| Fondo suave de la paleta y columna del monto | `--erp-primary-soft` | `#eaf4f5` |
| Encabezado de la columna del monto | `--erp-monto-cabeza` | `#d9e9eb` |
| Elegido en menú y listas | `--erp-elegido` | `#e0eef0` |
| Borde sobre lo elegido | `--erp-primary-linea` | `#bfd8db` |
| Trazo intermedio en gráficos | `--erp-primary-medio` | `#5c9aa1` |
| Texto | `--erp-tinta` | `#14232a` (16,1:1) |
| Texto secundario | `--erp-tinta-2` | `#47565c` (7,6:1) |
| Ícono y pestaña sin elegir | `--erp-tinta-3` | `#56666c` (6,0:1) |
| Borde de un control | `--erp-borde` | `#74868c` (3,8:1) |
| Punto neutro, ícono apagado. No es para textos | `--erp-neutro` | `#93a3a8` |
| Línea marcada | `--erp-linea-fuerte` | `#c5d1d4` |
| Línea entre zonas | `--erp-linea` | `#dce4e6` |
| Línea entre filas | `--erp-linea-suave` | `#e9eff0` |
| Fondo al pasar el cursor | `--erp-fondo-2` | `#edf3f4` |
| Fondo del menú y encabezado de grilla | `--erp-fondo-suave` | `#f6f9f9` |
| Monto que descuenta | `--erp-descuento` | `#9c5223` (5,8:1) |

Los grises son **fríos**, con un poco del verde petróleo. Las hojas impresas (liquidación, certificado, finiquito y comprobante de vacaciones) conservan sus propios colores y letra.

### Estados

En una fila se usa `app-estado-fila`, y en un panel, las notas de `panel-piezas.css`. En una fila el estado es un punto y un texto, sin fondo. Los íconos nunca llevan fondo.

| Estado | Punto | Texto | Fondo de una nota | Línea |
|--------|-------|-------|-------|-------|
| Listo | `--erp-listo` `#3a8a47` | `--erp-listo-texto` `#1f5a2c` (8,2:1) | `--erp-listo-fondo` | `--erp-listo-linea` |
| Pendiente, revisar | `--erp-aviso` `#c27a12` | `--erp-aviso-texto` `#6b4409` (8,6:1) | `--erp-aviso-fondo` | `--erp-aviso-linea` |
| Crítico, error | `--erp-error` `#b3372f` | `--erp-error-texto` `#8c2626` (8,7:1) | `--erp-error-fondo` | `--erp-error-linea` |
| En curso | `--erp-primary` | `--erp-tinta` | — | — |
| Neutro | `--erp-neutro` | `--erp-tinta` | — | — |

El verde de «listo» es más amarillo que el petróleo a propósito, para no confundirlos. El estado siempre lleva texto.

El fondo de color se reserva para lo que pide algo a la persona. Si casi todas las filas lo llevan, deja de avisar.

### No usar

| Token | Por qué |
|-------|---------|
| `--primary`, `--accent`, `--secondary`, `--chart-*`, `--sidebar-*` | Restos de la plantilla inicial; no son la paleta del ERP. |
| `--erp-border`, `--erp-ink`, `--erp-muted`, `--erp-surface-soft`, `--erp-text-muted` | No son globales y no están definidos en ninguna parte. Sus valores de respaldo cambian según el archivo. |
| `--emp-*`, `--form-*`, `--employee-exp-*` | Propios del módulo empleados. |
| `--erp-color-primary` | No existe; es `--erp-primary`. |

## Tipografía

Familia única: `--erp-font-sans`, que es **IBM Plex Sans** servida por la propia app (`public/fuentes/ibm-plex-sans-latin.woff2`, licencia OFL) con respaldo del sistema. Sin fuentes remotas ni CDN. Es algo más ancha que la anterior: revise que los textos quepan en tableta.

**`1rem` = 15 px**, no 16: `html` usa `--font-size: 93.75%`. Es un porcentaje para respetar el tamaño de letra configurado en el navegador.

**Toda medida cae en un píxel entero.** Como `1rem` son 15 px, `0.25rem` da 3,75 px y el navegador reparte la diferencia: líneas borrosas y textos a medio píxel de su vecino. En `rem` se escribe el píxel que se quiere dividido por 15, `calc(12rem / 15)`, y el alto de línea como píxeles sobre la letra, `calc(18 / 13)`. Los espacios de Tailwind ya vienen exactos (`p-4` son 16 px). Se comprueba con `node scripts/medir-pantalla.mjs /ruta`.

Una sola cifra por pantalla puede salir de la escala: el monto principal del Resumen, de 40 px (32 en celular).

Solo hay seis tamaños:

| Token | Equivale | Uso |
|-------|----------|-----|
| `--erp-letra-12` | 12 px | Encabezado de grilla y metadato breve. Nunca el dato que se vino a buscar. |
| `--erp-letra-13` | 13 px | Texto secundario, estados y ayudas |
| `--erp-letra-14` | 14 px | Texto base: celdas, campos, labels, botones, pestañas y título de sección (peso 600) |
| `--erp-letra-16` | 16 px | Ruta de la cabecera (14 px en tableta y celular), título de panel o modal, y campos en celular |
| `--erp-letra-18` | 18 px | Mensaje principal de una franja o pantalla |
| `--erp-letra-24` | 24 px | La cifra principal de un resumen |

`--erp-text-*` (12 px) y `--erp-title-*` son nombres anteriores y no se usan en código nuevo. `body` todavía parte de `--erp-text-md` (12 px): declare el tamaño en el `:host`.

Ningún texto de la app baja de 12 px: lo revisa `npm run lint:letra`. La única excepción es el documento de la liquidación, que es una hoja impresa.

Pesos: **400** texto, **500** labels, **600** títulos, botones y dato protagonista, **700** excepcional. Sin intermedios (450, 650, 750).

Interlineado, siempre sin unidad: 1.5 en texto corrido, 1.35 en celdas y mensajes, 1.2 en títulos.

Números en columnas: `font-variant-numeric: tabular-nums`.

## Espacio

Escala: **2, 4, 6, 8, 10, 12, 16, 24 px**.

| Zona | Valor |
|------|-------|
| Entre ícono y texto | 6–8 px |
| Entre campos de un formulario | 8–12 px |
| Padding de panel | `10px 12px` a `12px 16px` |
| Franja sobre una grilla | `10px 14px` (patrón actual de los listados) |
| Entre secciones | 12–16 px; 24 px como máximo |

## Medidas

| Elemento | Valor |
|----------|-------|
| Campo de formulario | 36 px, y 44 px en celular: `--erp-control-height: 36px` en el `:host`, como `form-empleado-shared.css`. El valor global (21 px) es del diseño anterior. |
| Botón | 36 a 40 px, y 44 px en celular |
| Objetivo de clic | 24 × 24 px, o centros separados 24 px ([A-9](reglas.md#a--accesibilidad)) |
| Campo en filtros de grilla | lo fija `app-data-grid` |
| Ancho de campo | entre `--erp-field-min-width` (190 px) y `--erp-field-max-width` (260 px) |
| Header del shell | 52 px (`--erp-shell-header-height`) |
| Menú lateral | 248 px (`--erp-shell-nav-width`) |

## Radio

| Valor | Uso |
|-------|-----|
| 0 | Grilla a pantalla completa |
| 4 px | Chip, detalle pequeño |
| 6 px | Campo y botón nativo |
| 8 px | Panel, modal, menú |
| 999 px | Píldora de estado, punto |

## Foco

```css
.xx__control:focus-visible {
  outline: 2px solid var(--erp-primary);
  outline-offset: 2px;
}
```

7,3:1 sobre blanco. En un campo donde el contorno no cabe: borde `var(--erp-primary)` **más** el anillo `box-shadow: 0 0 0 2px var(--erp-primary-ring)`. El anillo solo no alcanza 3:1.

## Elevación

| Nivel | Valor | Uso |
|-------|-------|-----|
| 0 | `none` | Paneles, cards, grillas |
| 1 | `0 4px 12px rgba(13, 40, 46, 0.1)` | Menú, popover, panel de select |
| 2 | `0 12px 32px rgba(13, 40, 46, 0.18)` | Modal |
| Panel | `-12px 0 32px rgba(13, 40, 46, 0.16)` | Lo pone `app-panel-lateral` |

## Movimiento

| Cambio | Duración | Curva |
|--------|----------|-------|
| Color, borde, fondo (hover, selección) | 120 ms | `ease` |
| Abrir menú, popover, acordeón | 160 ms | `ease-out` |
| Abrir modal o panel | 180–220 ms | `ease-out` |
| Cerrar | 120 ms | `ease-in` |
| Spinner | 850 ms | `linear`, infinito |

```css
@media (prefers-reduced-motion: reduce) {
  .xx__panel {
    animation: none;
    transition: none;
  }
}
```

Con movimiento reducido el spinner puede quedar quieto: el texto del cargando ya informa.

## Breakpoints

| Ancho | Cambio |
|-------|--------|
| `max-width: 1024px` | Tableta: menú contraído, formularios a 2 columnas |
| `max-width: 767px` | Celular: grillas en tarjetas, paneles a pantalla completa, controles de 44 px, formularios a 1 columna |

`767px` es el corte del shell y de `app-data-grid`. Otro valor (760, 720, 640) deja un tramo donde la pantalla y el shell no coinciden.

Se escribe desktop primero (`max-width`), como el resto del código.

## Capas (z-index)

| Capa | Valor | Quién |
|------|-------|-------|
| Dentro de un componente | 1–20 | Encabezados fijos, overlay `[fill]` |
| Panel lateral | 900 | `app-panel-lateral` |
| Modal de módulo | **1200** | Código nuevo |
| Cargando de página | 11000 | `app-workspace-loading scope="shell"` |
| Panel flotante (select, calendario, tooltip) | 11060 | Componentes compartidos |
| Cargando de ventana | 12000 | `scope="viewport"` |
| MessageBox | 13000 | `app-message-box` |

`scope="shell"` tapa un modal de módulo: dentro de un modal se usa `[fill]="true"`.

## Íconos

`lucide-angular`. En código nuevo, `[img]` con el ícono importado; `name="…"` solo funciona si el ícono está registrado en `app.config.ts`.

```ts
import { PowerOff } from 'lucide-angular/src/icons';
readonly powerOffIcon = PowerOff;
```

```html
<lucide-icon [img]="powerOffIcon" aria-hidden="true"></lucide-icon>
```

Tamaño por CSS: 14 px en celdas y botones compactos, 16 px en botones y encabezados. Sin `margin-top` para alinear: `styles.css` ya centra `lucide-icon`.
