# Mejoras globales

Incumplimientos que ya existen. **No se copian** en código nuevo. Los de la primera tabla tocan componentes compartidos o estilos globales: se hacen solo con el OK explícito del usuario, uno por cambio.

Medición sobre `008be11` (29-11-2026), sin contar specs.

## Componentes y estilos compartidos

| Código | Qué pasa hoy | Regla | Cambio propuesto | Alcance |
|--------|--------------|-------|------------------|---------|
| G-4 | `app-message-box mode="modal"` pone y devuelve el foco y cierra con Escape, pero Tab sale del modal. No hay trampa de foco en toda la app. | A-6 | Trampa de foco propia y reutilizable (no está instalado `@angular/cdk`). | Un archivo; cubre los 82 usos con `mode="modal"` |
| G-5 | Anillo de foco `--erp-primary-ring`: 1,3:1 sobre blanco. | A-7 | [Receta de foco](tokens.md#foco) en botones, campos y grilla. | Componentes compartidos |
| G-6 | Bordes de campos entre 1,2:1 y 1,5:1 (`#e5e7eb`, `#d7dde5`, `#cbd5e1`). | A-12 | Token `--erp-field-border` de 3:1 o más (por ejemplo `#7c8798`, 3,6:1). | Global: cambia el aspecto de todos los formularios |
| G-7 | Ningún `canDeactivate` ni `beforeunload`: al cambiar de ruta o cerrar la pestaña se pierden los cambios. | F-13 | Guard funcional compartido con una interfaz `tieneCambiosSinGuardar()`. | `core/` y rutas con formulario |
| G-9 | No hay enlace «Saltar al contenido», y el foco no va al contenido al cambiar de ruta. | A-5 | Enlace en el shell y `tabindex="-1"` en `main`. | `layout-shell` |
| G-10 | El título de la pestaña del navegador es siempre «Demo ERP Remuneraciones». | N-1 | Actualizarlo con el `pageTitle` del shell. | `layout/` |
| G-11 | Los colores de estado no tienen token global; cada módulo los repite. | V-2 | `--erp-ok-*`, `--erp-review-*`, `--erp-danger-*` e `--erp-info-*` en `:root`. | Global |
| G-14 | `app-search-select`: al elegir con teclado el foco queda en `body`, y Escape no cierra el panel si el foco está en el disparador. | A-5 | Devolver el foco al disparador al cerrar con teclado, y atender Escape ahí. | Un archivo |

Orden sugerido:

1. **G-14** — pequeño y sin cambio visual.
2. **G-4, G-7** — evitan perder datos y quedar fuera del modal.
3. **G-5, G-9, G-10, G-11** — cambios visibles y acotados.
4. **G-6** — cambia el aspecto de todos los formularios; conviene ver una muestra antes.

## Hechas

Los códigos no se reutilizan.

| Código | Qué cambió |
|--------|------------|
| G-1 | En `app-search-select` y `app-calendar-input` el `id` queda solo en el control interno. Antes se repetía en el host y ningún `<label for>` llegaba al control. El placeholder solo hace de nombre si no hay label ni `ariaLabel`. |
| G-2 | Ambos emiten `aria-invalid` y aceptan `ariaDescribedby`. El disparador del selector es `role="combobox"`. |
| G-3 | Limpiar es un botón propio, alcanzable con Tab, y devuelve el foco al campo. |
| G-8 | `app-workspace-loading`, `app-page-actions` y `login.page.ts` respetan el movimiento reducido. `app-search-select` se había listado por error: no tiene `@keyframes`. |
| G-12 | Tamaño base `93.75%` en lugar de `15px`. |
| G-13 | `aria-sort` está en el `<th>`. |

## Deuda por módulo

Se corrige al trabajar en esa pantalla.

| Dónde | Incumple |
|-------|----------|
| `admin-nominas-modal-rectificacion.component.css` y `admin-nominas-modal-cadena-rectificacion.component.css`: usan `--erp-border`, `--erp-surface-soft` y `--erp-muted`, que ningún ancestro define. Los bordes no se dibujan. | V-3 |
| `liquidaciones-modal-historial-trabajador.component.css`: 5 usos de `--erp-ink-muted`, que no existe. `liquidaciones-oficiales-container.css`: `--erp-text`, que tampoco. | V-3 |
| `liquidaciones-oficiales-container.css`: redefine tokens con nombre global (`--erp-primary`, `--erp-border`…) en vez de un prefijo propio. | V-2 |
| `ficha-empleado-presentacion.facade.ts`: 2 `window.confirm`. | I-3 |
| `contacto.css` (empleados): `outline: 0` sin estilo de foco en el mismo archivo. | A-7 |
| 16 plantillas con `role="dialog"` en `features/`: 14 no mueven el foco y 9 no manejan Escape en su propia plantilla o clase (revisar si lo hace el container). | A-6 |
| 4 archivos en uso animan `width`: `form-empleado.css`, `parametros-workspace-container.css`, el paso Cierre de nómina v2 y el modal de nueva nómina. | M-2 |
| 8 archivos con `100vh`, entre ellos `layout-shell` y `sidebar`. | R-3 |
| Copias sueltas en la raíz de `shared/components/ui/`. | [Rutas vigentes](componentes.md#rutas-vigentes) |
