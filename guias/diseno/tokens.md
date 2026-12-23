# Tokens

Valores permitidos en código nuevo. Definidos en `src/styles.css` (`:root`) y `src/styles/theme.css`; no se modifican sin pedido explícito ([V-1](reglas.md#v--visual)).

## Las tres capas

```
1. Global    src/styles.css           --bitacora-*  --erp-*
                  ▼
2. Módulo    :host del container      --adm-nom-border: var(--bitacora-border)
                  ▼
3. Uso       clases del módulo        border: 1px solid var(--adm-nom-border)
```

Ejemplo de mapeo correcto: `features/empleados/styles/empleado-expediente-tokens.css`.

```css
:host {
  --xx-surface: var(--bitacora-surface);
  --xx-surface-soft: var(--bitacora-surface-soft);
  --xx-border: var(--bitacora-border);
  --xx-ink: var(--bitacora-text);
  --xx-muted: var(--bitacora-muted);
  --xx-primary: var(--erp-primary);
  --xx-primary-hover: var(--erp-primary-hover);
}
```

Los tokens del módulo llevan **prefijo propio**. No redefinir `--erp-*` ni `--bitacora-*` en un `:host`, salvo los de medida que los componentes compartidos leen a propósito (`--erp-select-panel-z`, `--erp-floating-ui-z`).

## Color

| Rol | Token | Valor |
|-----|-------|-------|
| Fondo de página | `--bitacora-bg` | `#f6f7f4` |
| Superficie | `--bitacora-surface` | `#ffffff` |
| Superficie suave | `--bitacora-surface-soft` | `#fafaf7` |
| Encabezado de grilla | `--data-grid-head-bg` (lo fija `app-data-grid`) | `#f4f6f9` |
| Borde | `--bitacora-border` | `#dadfd7` |
| Texto | `--bitacora-text` | `#172033` (16,3:1) |
| Texto secundario | `--bitacora-muted` | `#647084` (5,0:1) |
| Acción principal, foco | `--erp-primary` | `#2563eb` (5,2:1) |
| Acción principal al pasar el cursor | `--erp-primary-hover` | `#1d4ed8` |
| Selección suave | `--erp-primary-soft` | `#eff6ff` |
| Anillo de foco | `--erp-primary-ring` | `rgba(37, 99, 235, 0.18)` |

### Estados

No tienen token global. Se usan estos valores, los mismos de `app-badge` y de `novedades-mensuales-container.css`, declarados en el `:host`:

| Estado | Texto | Fondo | Borde | Contraste |
|--------|-------|-------|-------|-----------|
| Listo | `#166534` | `#f0fdf4` | `#bbf7d0` | 6,8:1 |
| Revisar | `#a16207` | `#fffbeb` | `#fde68a` | 4,8:1 |
| Bloqueo, error | `#b91c1c` | `#fef2f2` | `#fecaca` | 5,9:1 |
| Informativo | `#1e40af` | `#eff6ff` | `#bfdbfe` | 8,0:1 |
| Neutro | `--bitacora-muted` | `--bitacora-surface-soft` | `--bitacora-border` | 4,8:1 |

### No usar

| Token | Por qué |
|-------|---------|
| `--primary`, `--accent`, `--secondary`, `--chart-*`, `--sidebar-*` | Restos de la plantilla inicial; no son la paleta del ERP. |
| `--erp-border`, `--erp-ink`, `--erp-muted`, `--erp-surface-soft`, `--erp-text-muted` | No son globales: existen solo dentro de liquidaciones oficiales, o en ninguna parte. Sus valores de respaldo cambian según el archivo. |
| `--emp-*`, `--form-*`, `--employee-exp-*` | Propios del módulo empleados. |
| `--erp-color-primary` | No existe; es `--erp-primary`. |

## Tipografía

Familia única: `--erp-font-sans`, que es **Archivo** servida por la propia app (`public/fuentes/archivo-latin.woff2`, licencia OFL) con respaldo del sistema. Sin fuentes remotas ni CDN. Tiene ancho variable: los datos de grilla usan `font-stretch: 98%` y los textos chicos `96%`.

**`1rem` = 15 px**, no 16: `html` usa `--font-size: 93.75%`. Es un porcentaje para respetar el tamaño de letra configurado en el navegador.

| Token | Valor | Equivale | Uso |
|-------|-------|----------|-----|
| `--erp-text-xs` | 0.665rem | 10 px | Etiqueta o metadato breve. Nunca el dato que se vino a buscar. |
| `--erp-text-sm` | 0.72rem | 10,8 px | Celdas, controles, labels |
| `--erp-text-md` | 0.8rem | 12 px | Texto base (`body`) |
| `--erp-title-sm` | 0.92rem | 13,8 px | Título de sección |
| `--erp-title-md` | 1.08rem | 16,2 px | Título de pantalla o modal. Es el máximo. |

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
| Campo de formulario | `var(--erp-control-height)` = 21 px. Cumple A-9 porque el label separa las filas; no apilar campos de 21 px sin label entre ellos. |
| Objetivo de clic | 24 × 24 px, o centros separados 24 px ([A-9](reglas.md#a--accesibilidad)) |
| Campo en filtros de grilla | lo fija `app-data-grid` |
| Ancho de campo | entre `--erp-field-min-width` (190 px) y `--erp-field-max-width` (260 px) |
| Botón `app-button` | `sm` 2rem (30 px), `md` y `lg` 2.5rem (37,5 px) |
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

5,2:1 sobre blanco. En un campo donde el contorno no cabe: borde `var(--erp-primary)` **más** el anillo `box-shadow: 0 0 0 2px var(--erp-primary-ring)`. El anillo solo no alcanza 3:1.

## Elevación

| Nivel | Valor | Uso |
|-------|-------|-----|
| 0 | `none` | Paneles, cards, grillas |
| 1 | `0 4px 12px rgba(15, 23, 42, 0.1)` | Menú, popover, panel de select |
| 2 | `0 12px 32px rgba(15, 23, 42, 0.18)` | Modal, drawer |

## Movimiento

| Cambio | Duración | Curva |
|--------|----------|-------|
| Color, borde, fondo (hover, selección) | 120 ms | `ease` |
| Abrir menú, popover, acordeón | 160 ms | `ease-out` |
| Abrir modal, drawer | 180 ms | `ease-out` |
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
| `max-width: 1024px` | Paneles laterales pasan abajo; formularios a 2 columnas |
| `max-width: 760px` | Formularios a 1 columna |
| `max-width: 640px` | Móvil: botones a ancho completo, franjas apiladas |

Se escribe desktop primero (`max-width`), como el resto del código.

## Capas (z-index)

| Capa | Valor | Quién |
|------|-------|-------|
| Dentro de un componente | 1–20 | Encabezados fijos, overlay `[fill]` |
| Modal o drawer de módulo | **1200** | Código nuevo |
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
