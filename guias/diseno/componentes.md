# Componentes compartidos

Qué componente usar, desde dónde importarlo y qué evitar. Viven en `src/app/shared/components/ui/`.

**Antes de crear uno nuevo:** buscar aquí y luego en los módulos hermanos. Un componente sube a `shared/` cuando lo usan dos módulos o más y no conoce el dominio (no importa de `features/`).

## Cuál usar

Archivos de `features/`, `pages/` y `layout/` que lo usan, medidos el 25-12-2026.

| Necesito | Usar | Archivos |
|----------|------|------|
| Listar registros con filtros, orden o paginación | `app-data-grid` | 27 |
| Confirmar, avisar o informar un error | `app-message-box` | 38 |
| Ver un registro sin salir del listado | `app-panel-lateral` | 43 |
| Confirmar en una línea algo que salió bien | `app-aviso-breve` | 17 |
| Decir que no hay datos, fuera de una grilla | `app-estado-vacio` | 3 |
| Mostrar una carga | `app-workspace-loading` | 8 |
| Elegir de un catálogo (más de 5 opciones) | `app-search-select` | 17 |
| Elegir entre 5 opciones o menos | `<select>` nativo | — |
| Fecha | `app-calendar-input` | 16 |
| Mes de remuneración | `app-periodo-mensual-input` | 1 |
| Ayuda de un campo | `app-field-help-tip` | 3 |
| Explicar un dato o avisar un problema junto a él | `app-aviso-info` | 21 |
| Explicar un control | `app-tooltip` | 1 |
| Mostrar los plazos de los próximos 35 días | `app-regla-dias` | 3 |
| Botón fuera de una grilla | `app-button` | 2 |
| Agrupar una entidad con identidad propia | `app-card` | 8 |
| Estado en una celda de grilla | `app-estado-fila` | 22 |
| Estado breve fuera de una grilla | `app-badge` | 1 |

Sin uso hoy fuera de `shared/` (no adoptar sin acordarlo): `app-page-frame`, `app-page-title`, `app-record-breadcrumb`, `app-record-editor-header`, `app-tabbar`, `app-tabbar-folder`, `app-tabs`, `app-stepper`.

## Rutas vigentes

Los archivos sueltos en la raíz de `ui/` (`ui/button.component.ts`, `ui/message-box.component.ts`…) son **copias antiguas**; varias ya difieren de la versión vigente. Importar siempre desde la subcarpeta:

| Subcarpeta | Contiene |
|------------|----------|
| `ui/primitives/` | button, badge, card, icono-accion |
| `ui/forms/` | search-select, calendar-input, periodo-mensual-input, field-help-tip |
| `ui/feedback/` | message-box, panel-lateral, aviso-breve, franja-aviso, estado-vacio, workspace-loading |
| `ui/layout/` | page-actions |
| `ui/data-grid` | data-grid, directivas y tipos (por `index.ts`) |
| `ui/tooltip/` | tooltip |

Quedan dos imports antiguos: `acta-operativa-periodo.component.ts` (badge) y `nomina-mensual-v2-paso-cierre.component.ts` (message-box).

## `app-data-grid`

```html
<app-data-grid
  title="Empresas"
  primaryActionLabel="Nueva empresa"
  (primaryAction)="irNuevaEmpresa()"
  [columns]="columns"
  [rows]="filas()"
  [filters]="filters"
  [filtersEnabled]="true"
  [trackBy]="trackEmpresa"
  [persistenceKey]="persistenceKey"
  [gridHeight]="'100%'"
  [loading]="cargando()"
  loadingLabel="Cargando empresas…"
  [mensajeError]="mensajeError() ?? ''"
  (retry)="cargar()"
  (refresh)="cargar()"
  emptyTitle="Sin empresas registradas"
  emptyDescription="Cree la primera empresa para configurar contratos."
  emptyTitleWhenFiltered="No hay empresas que coincidan con los filtros."
  emptyDescriptionWhenFiltered="Ajuste la búsqueda o limpie los filtros."
>
  <ng-template appDataGridCell="estado" let-fila>…</ng-template>
</app-data-grid>
```

- Columnas y filtros como constantes en `columnas-<entidad>.ts`, junto a la tabla, no en el container. Ejemplo: `features/empresas/components/tabla-empresas/columnas-empresas.ts`.
- `trackBy` y `persistenceKey` siempre. La clave es única por grilla y no se cambia después: cambiarla borra las preferencias guardadas. Para claves nuevas: `<modulo>.data-grid.preferences`.
- `field` es una propiedad del modelo, no una columna de la base.
- `format` para texto simple; `appDataGridCell` solo si la celda necesita HTML.
- El error de carga va en `[mensajeError]` con `(retry)`, no en un MessageBox sobre la grilla.
- Los filtros se aplican solos al elegir o al dejar de escribir: no hay botón «Buscar». Se ven los cuatro primeros y el resto queda tras «Más filtros», así que se ordenan por uso.
- Las vistas del listado (Todas, Requieren acción…) son un filtro con `presentacion: 'pestanas'` y `count` en cada opción. Una sola por grilla.
- Si la pantalla filtra las filas por su cuenta, las vistas van con `<app-grid-pestanas erpGridPestanas>`.
- Junto al nombre de la pestaña va `count` o, si dice más, una `nota` corta («vence el 13», «enviado»).
- Si la misma grilla muestra otra lista, cambie también `persistenceKey`: así aparecen las columnas de esa lista.
- Un ícono propio de la pantalla en la barra (importar) va en `<button erpGridHerramientas title="…">`, justo antes del botón principal.
- `destacada: true` marca la columna del monto principal. Una por grilla; en móvil pasa arriba a la derecha de la fila.
- `sinTituloEnMovil: true` quita el título de la columna en la tarjeta de móvil, cuando el dato se entiende solo.
- `total: (filas) => string` agrega el total de la columna al pie, con todas las filas del filtro. En modo servidor no aparece, porque la grilla tiene una sola página, salvo que la pantalla entregue el total de todas y ponga `[totalesCompletos]="true"`.
- Estado de una fila: `<app-estado-fila [tono]="…">`. Punto y texto si solo informa; fondo de color (`pendiente`, `critico`) si pide algo a la persona.
- Acciones de una fila: íconos dentro de `<app-acciones-fila>`, con `<span class="hueco"></span>` donde una acción no aplica, para que las demás no se corran.
- `ayuda` en una columna o filtro agrega un «?» con la explicación, para términos que no se entienden solos.
- El menú de acciones de una fila abre con Enter o Espacio, se recorre con flechas, cierra con Escape y devuelve el foco al botón.
- Una acción masiva informa con `[bulkActionResult]` cuántos se procesaron (I-13).
- Orden de columnas: identificador humano, nombre, tipo, período, valor, estado, acciones.
- Con volumen alto, `[serverSide]="true"`, `[totalRowCount]` y `(serverQueryChange)` contra una RPC paginada (`listar_*`). Ejemplo: paso Dotación de `nomina-mensual/generador`.
- Con más de dos acciones masivas la barra usa una lista «Cambiar estado a» y «Aplicar».
- `[accionesSeleccion]` arma las acciones según las filas elegidas («Autorizar 3», «Registrar 2 pagos») y `[resumenSeleccion]`, el texto de la barra (cuántas y cuánto suman). Ejemplo: `tabla-liquidaciones`.
- Acciones masivas: `bulkActions` confirma por defecto. `skipConfirm` solo si el container muestra su propia confirmación.

## `app-message-box`

| Variante | Cuándo |
|----------|--------|
| `info` | Informar sin urgencia |
| `success` | Terminó bien y conviene decirlo |
| `warning` | Se puede seguir, pero hay que mirar algo |
| `danger` | Falló, o la acción destruye algo |
| `decision` | Hay que elegir |
| `blocked` | No se puede seguir hasta resolver algo |

`error` y `confirm` están obsoletas (usar `danger` y `decision`). `loading` no se usa para cargas.

`mode="modal"` para decidir; `mode="inline"` para avisar dentro del flujo.

```html
@if (confirmacion(); as c) {
  <app-message-box
    mode="modal"
    variant="decision"
    title="Desactivar empleado"
    [message]="c.mensaje"
    [sections]="c.secciones"
    primaryLabel="Desactivar"
    secondaryLabel="Volver"
    (action)="desactivar()"
    (secondary)="cerrarConfirmacion()"
    (dismiss)="cerrarConfirmacion()"
  ></app-message-box>
}
```

Las `sections` se arman con los builders de `message-box.builders.ts`:

| Builder | Para |
|---------|------|
| `buildMsgboxErrorSimple` | Error con una acción recomendada |
| `buildMsgboxDecisionCompacta` | Decisión de dos bloques |
| `buildMsgboxDecisionGuiada` | Pendiente, impacto y acción |
| `buildMsgboxDiagnostico` | Lista de problemas encontrados |

Se crea dentro de un `@if`: toma el foco al crearse, retiene Tab, cierra con Escape y devuelve el foco al destruirse.

Un modal propio retiene Tab con la misma función. El contenedor lleva `tabindex="-1"`:

```ts
private readonly panel = viewChild.required<ElementRef<HTMLElement>>('panel');
private soltarFoco?: () => void;

ngAfterViewInit(): void {
  this.soltarFoco = retenerFoco(this.panel().nativeElement);
}

ngOnDestroy(): void {
  this.soltarFoco?.();
}
```

## `app-panel-lateral`

```html
<app-panel-lateral titulo="Ana Rojas" subtitulo="12.345.678-5" (cerrar)="cerrar()">
  <app-grid-pestanas pestanas … />
  <!-- contenido -->
  <div pie><!-- botones --></div>
</app-panel-lateral>
```

- Para ver o corregir un registro sin perder el listado. Ocupa la pantalla completa en móvil.
- `[amplio]="true"` pasa de 460 a 760 px, para formularios con muchos campos. La ficha del trabajador lo usa solo al editar.
- `[conVolver]="true"` y `(volver)` agregan una flecha junto al título, cuando el panel se abrió desde otro (del trabajador a uno de sus movimientos).
- Dentro de la ventana grande de Empleados sale centrado, porque esa ventana provee `PANEL_CENTRADO`. En las demás pantallas sigue a la derecha.
- El contenido usa las piezas de `panel-piezas.css` (pares, bloques, notas, listas y botones del pie), agregado a `styleUrls`.
- Cierra con la X o Escape, retiene el foco y lo devuelve al cerrar. Si hay un MessageBox encima, Escape es para ese MessageBox.
- `[conCambios]` y `[ocupado]` (guardando) son obligatorios si el panel tiene un formulario (F-13): con cambios, la X, el fondo, Escape, volver y salir de la pantalla preguntan antes; guardando, no se cierra. El «Cancelar» del pie llama a `panel.pedirCerrar()`, con `#panel` en el componente. Ejemplo: `panel-envio`.
- No escriba otra ventana de «¿Descartar?»: hay una sola, en el marco. Un formulario fuera del panel se anota con `inject(CambiosSinGuardarService).registrar(() => hayCambios)` y usa `antesDePerder(...)` en sus botones. Ejemplo: `administracion-container`.

## `app-franja-aviso`

Aviso de una línea sobre un listado («También falta pagar»). Siempre trae una X para quitarlo. Sin `claves` vuelve la próxima vez que la pantalla lo muestre. Con `[claves]`, una por cada cosa pendiente (solo ids internos), sigue cerrado durante la sesión hasta que aparezca un pendiente nuevo.

## `app-regla-dias`

Calendario de una línea: hoy en blanco y los plazos marcados. Con `compacta` va sobre la tabla de un proceso; sin ella, en el Resumen. Los plazos se piden a `PlazosService.leer()`, que comparte la lectura con la campana. `marcas` en `null` significa «cargando»; si la lectura falla, el calendario se oculta en vez de mostrarse sin plazos. En celular no se dibuja.

## `app-aviso-breve`

`<app-aviso-breve [texto]="aviso()" (cerrar)="aviso.set('')" />` confirma en una línea lo que salió bien («Movimiento registrado para 3 personas») y se va a los 5 segundos. Los errores no van aquí: se quedan a la vista en el panel o en un MessageBox. `[elevado]="true"` lo sube cuando hay un panel con dos filas de botones.

## Cabecera: mes e íconos

La pantalla los publica en su contexto (`bindShellPageContext`):

- `mes`: `{ etiqueta, anterior, siguiente }` pone flechas junto al mes, que es el último nivel de la ruta. `null` deja la flecha apagada. Si la pantalla usa el período de trabajo, publicar `mesDeTrabajo(periodoActivo, guardando)` (`src/app/layout/shell-mes.util.ts`), que lo cambia para todo el ERP. No hay otro selector de período en la cabecera.
- `vistas`: dos formas de ver lo mismo («Calendario» y «Lista»). Van juntas a la derecha; en celular, en la franja. No son pestañas: no filtran.
- `iconos`: acciones de toda la pantalla (imprimir todas, versiones), antes de la campana.

- `accionesEnFranja: true`: en móvil la acción principal y los íconos van en la franja, para pantallas con franja propia.

En móvil ambos van en la franja y el título es el nombre de la pantalla. Ejemplo: `liquidaciones-oficiales-container`.

## Acceso

Ingresar, recuperar y crear contraseña comparten `app-acceso-marco` (`src/app/pages/`): `titulo`, `bajada` y `error`, con el formulario adentro. Las piezas están en `acceso.css`.

## `app-estado-vacio`

Texto centrado en un recuadro: `titulo` dice qué no hay y el contenido, qué hacer. `class="estado-vacio--compacto"` dentro de paneles. Sin ícono ni antetítulo.

## Cargando

| Qué espera | Usar |
|------------|------|
| La página completa, primera carga | `<app-workspace-loading scope="shell" message="Cargando ficha…" />` |
| Un panel, paso o modal ya visible | `<app-workspace-loading [fill]="true" message="…" />` en un padre con `position: relative` |
| Un listado | `[loading]` de `app-data-grid` |
| Un guardado | Estado dentro del botón, que queda deshabilitado |
| Toda la ventana, fuera del shell | `scope="viewport"` |

## Formularios

```html
<div class="form-field">
  <div class="field-label-row">
    <label for="xx-cargo">Cargo</label>
    <span class="field-required" aria-hidden="true">*</span>
  </div>
  <app-search-select
    id="xx-cargo"
    formControlName="cargo"
    [options]="cargos()"
    [invalid]="cargoInvalido()"
    ariaDescribedby="xx-cargo-error"
  ></app-search-select>
  <p class="field-message" id="xx-cargo-error">{{ errorCargo() }}</p>
</div>
```

Campo nativo:

```html
<input
  id="xx-correo"
  type="email"
  autocomplete="email"
  formControlName="correo"
  aria-describedby="xx-correo-error"
  [attr.aria-invalid]="correoInvalido()"
/>
<p class="field-message" id="xx-correo-error">{{ errorCorreo() }}</p>
```

- En `app-search-select` y `app-calendar-input`, `id` y `ariaDescribedby` llegan al control interno ([A-13](reglas.md#a--accesibilidad)). `ariaLabel` solo si no hay label visible.
- La etiqueta, su «(opcional)» y su ícono de ayuda caben en una línea: si se parten, el campo baja y queda desalineado del vecino. En la ficha, con tres columnas, hay 179 px. Si no caben, se acorta el texto. `medir-pantalla.mjs` lo avisa.
- El error se muestra si el control es inválido **y** fue tocado o se intentó guardar. Se oculta apenas es válido (F-1, F-2).

- `form-field`, `field-label-row`, `field-required` y `field-message` son clases globales (`theme.css`). `field-message` reserva su alto: el formulario no salta al mostrar un error.
- Un mensaje de campo que puede quedar vacío se escribe `<p class="field-message" [textContent]="error()"></p>`. Con `{{ }}` en otra línea queda un espacio, `:empty` no lo oculta y el formulario gana 22 px.
- Formularios reactivos (`FormBuilder`). Los selectores compartidos implementan `ControlValueAccessor`: funcionan con `formControlName`.
- Hasta 4 columnas en escritorio, 2 a 1024 px y 1 a 767 px.
- No estirar los campos al 100 % del ancho: respetar los anchos de [Tokens](tokens.md#medidas).
- No cambiar un `formControlName` en un cambio visual: el guardado depende de él.

### Al guardar

```
¿válido? ── no ──▶ markAllAsTouched()
   │                 ├─ 1 error   → foco al campo
   │                 └─ 2 o más   → foco al resumen
   sí
   ▼
guardando = true ──▶ service ──▶ éxito: recargar, avisar, limpiar «hay cambios»
(botón deshabilitado)       └──▶ error: mensaje persistente, datos intactos
```

```html
@if (errores().length > 1) {
  <section class="xx__resumen-errores" role="alert" tabindex="-1" #resumen>
    <h2>Hay {{ errores().length }} datos por corregir</h2>
    <ul>
      @for (e of errores(); track e.id) {
        <li><button type="button" (click)="enfocar(e.id)">{{ e.campo }}: {{ e.mensaje }}</button></li>
      }
    </ul>
  </section>
}
```

Se usa un botón y no `href="#id"`: con `<base href="/">`, un ancla relativa navega fuera de la pantalla.

## Estados de un control

Si coinciden varios, gana el de más arriba.

| Estado | Se ve | Semántica |
|--------|-------|-----------|
| Deshabilitado | Opacidad 0,5 y `cursor: not-allowed` | `disabled` |
| Cargando | Spinner en lugar del ícono; el texto no cambia | `disabled` y `aria-busy="true"` |
| Error | Borde y mensaje en rojo, con texto | `aria-invalid="true"` |
| Presionado | Fondo un paso más oscuro, sin mover nada | — |
| Foco | [Receta de foco](tokens.md#foco) | `:focus-visible` |
| Hover | Cambio leve de fondo o borde | — |
| Seleccionado | Fondo suave y marca visible | `aria-selected`, `aria-pressed` o `aria-current` |
| Solo lectura | Sin borde de campo; texto seleccionable | `readonly` o texto plano |

## Botones

| Variante | Uso |
|----------|-----|
| `primary` | La acción de la zona; una sola |
| `outline`, `secondary` | Volver, modificar, sincronizar (en código nuevo, el estilo de abajo) |
| `danger` | Destruye o anula |
| `ghost` | Acción de bajo énfasis |

- **Botones de cabecera y acción principal:** sólidos, color `--erp-primary`, con ícono y texto. La cabecera de la pantalla y la barra de la grilla ya ponen el ícono.
- **Las demás acciones, sean botón o enlace:** ícono de 16 px y texto de peso 600 en `--erp-primary`, sin fondo ni borde. Al pasar el mouse se subraya. Lo que destruye usa el mismo estilo con `--erp-error-texto`.
- **El ícono** sale del texto: `<app-icono-accion de="Guardar" />` o `[de]="etiqueta()"`, justo antes del texto. Así un verbo lleva el mismo ícono en todo el ERP. Un verbo nuevo se agrega en `icono-accion.rules.ts`.
- Dentro de una frase o un aviso, el enlace va subrayado y sin ícono.
- Orden: secundaria a la izquierda, primaria a la derecha.
- `app-button` siempre genera `type="button"`: para enviar un formulario, usar `(click)`.
- Dentro de celdas, filas y menús se usa `<button type="button">` con la clase del módulo.
