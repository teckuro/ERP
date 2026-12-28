# Tokens

Valores permitidos en código nuevo. Corresponden al diseño aprobado en diciembre de 2026 y se midieron en el código el 25-12-2026 (`acb28a0`).

Parte de ellos todavía no tiene token en `src/styles.css`: se declaran en el `:host` del módulo hasta que se haga [G-18](mejoras-globales.md). Los tokens globales no se modifican sin pedido explícito ([V-1](reglas.md#v--visual)).

## Las tres capas

```
1. Global    src/styles.css           --bitacora-*  --erp-*
                  ▼
2. Módulo    :host del container      --adm-nom-primary: var(--erp-primary)
                  ▼
3. Uso       clases del módulo        border: 1px solid var(--adm-nom-linea)
```

Un valor sin token global se declara una sola vez, en el `:host`:

```css
:host {
  --xx-surface: var(--bitacora-surface);
  --xx-ink: var(--bitacora-text);
  --xx-muted: #4d596b;
  --xx-linea: #d5dbe3;
  --xx-campo-borde: #7c8798;
  --xx-primary: var(--erp-primary);
  --xx-primary-hover: var(--erp-primary-hover);
}
```

Los tokens del módulo llevan **prefijo propio**. No redefinir `--erp-*` ni `--bitacora-*` en un `:host`, salvo los de medida que los componentes compartidos leen a propósito (`--erp-control-height`, `--erp-select-panel-z`, `--erp-floating-ui-z`).

## Color

| Rol | Token | Valor |
|-----|-------|-------|
| Superficie | `--bitacora-surface` | `#ffffff` |
| Encabezado de grilla | `--data-grid-head-bg` (lo fija `app-data-grid`) | `#f4f6f9` |
| Columna del monto principal | `--data-grid-monto-bg` (lo fija `app-data-grid`) | `#eaf1f8` |
| Línea entre zonas | sin token | `#d5dbe3` |
| Línea entre filas | sin token | `#e2e8f0` |
| Borde de un control | sin token | `#7c8798` (3,6:1). `#98a3b3` se usa mucho, pero da 2,6:1 e incumple A-12 |
| Texto | `--bitacora-text` | `#172033` (16,3:1) |
| Texto secundario | sin token | `#4d596b` (7,1:1) |
| Ícono y pestaña sin elegir | sin token | `#5b6678` (5,8:1) |
| Acción principal, foco, enlace | `--erp-primary` | `#1f4e8c` (8,3:1) |
| Acción principal al pasar el cursor | `--erp-primary-hover` | `#193f72` |
| Elegido | sin token | `#e4ecf5` |
| Monto que descuenta | sin token | `#9c5223` (5,8:1) |

Los grises son **fríos**. `--bitacora-bg`, `--bitacora-surface-soft` y `--bitacora-border` son cálidos y vienen del diseño anterior: no se usan en pantallas nuevas.

### Estados

En una fila se usa `app-estado-fila`, y en un panel, las notas de `panel-piezas.css`. No se copian sus colores. Si hace falta uno propio, estos son los valores (sin borde):

| Estado | Texto | Fondo | Punto | Contraste del texto |
|--------|-------|-------|-------|---------------------|
| Listo | `#172033` | — | `#3f7d5c` | 16,3:1 |
| En curso | `#172033` | — | `#1f4e8c` | 16,3:1 |
| Pendiente, revisar | `#6b4409` | `#fbf0d9` | — | 7,6:1 |
| Crítico, error | `#8c2626` | `#f9e9e7` | — | 7,4:1 |
| Neutro | `#172033` | — | `#98a3b3` | 16,3:1 |

El fondo de color se reserva para lo que pide algo a la persona. Si casi todas las filas lo llevan, deja de avisar.

### No usar

| Token | Por qué |
|-------|---------|
| `--primary`, `--accent`, `--secondary`, `--chart-*`, `--sidebar-*` | Restos de la plantilla inicial; no son la paleta del ERP. |
| `--erp-border`, `--erp-ink`, `--erp-muted`, `--erp-surface-soft`, `--erp-text-muted` | No son globales y no están definidos en ninguna parte. Sus valores de respaldo cambian según el archivo. |
| `--emp-*`, `--form-*`, `--employee-exp-*` | Propios del módulo empleados. |
| `--erp-color-primary` | No existe; es `--erp-primary`. |

## Tipografía

Familia única: `--erp-font-sans`, que es **Archivo** servida por la propia app (`public/fuentes/archivo-latin.woff2`, licencia OFL) con respaldo del sistema. Sin fuentes remotas ni CDN. Tiene ancho variable: los datos de grilla usan `font-stretch: 98%` y los textos chicos `96%`.

**`1rem` = 15 px**, no 16: `html` usa `--font-size: 93.75%`. Es un porcentaje para respetar el tamaño de letra configurado en el navegador.

| Equivale | Valor | Uso |
|----------|-------|-----|
| 12 px | 0.8rem | Metadato breve, el mínimo de la app. Nunca el dato que se vino a buscar. |
| 13 px | 0.867rem | Texto secundario, estados, encabezado de grilla |
| 14 px | 0.934rem | Texto base: celdas, campos, labels, botones, pestañas y cuerpo de un panel |
| 14 px, peso 600 | 0.934rem | Título de sección |
| 16 px, peso 600 | 1.067rem | Título de panel o modal. Es el máximo. |

Los tokens `--erp-text-*` y `--erp-title-*` (12 px en textos) son del diseño anterior y no se usan en código nuevo. `body` todavía parte de `--erp-text-md` (12 px): declare el tamaño en el `:host`.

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
| Menú lateral | 220 px (`--erp-shell-nav-width`) |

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

8,3:1 sobre blanco. En un campo donde el contorno no cabe: borde `var(--erp-primary)` **más** el anillo `box-shadow: 0 0 0 2px var(--erp-primary-ring)`. El anillo solo no alcanza 3:1.

## Elevación

| Nivel | Valor | Uso |
|-------|-------|-----|
| 0 | `none` | Paneles, cards, grillas |
| 1 | `0 4px 12px rgba(15, 23, 42, 0.1)` | Menú, popover, panel de select |
| 2 | `0 12px 32px rgba(15, 23, 42, 0.18)` | Modal |
| Panel | `-12px 0 32px rgba(20, 48, 79, 0.16)` | Lo pone `app-panel-lateral` |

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
