# Mejoras globales

Incumplimientos que ya existen. **No se copian** en código nuevo. Los de la primera tabla tocan componentes compartidos o estilos globales: se hacen solo con el OK explícito del usuario, uno por cambio.

Medición sobre `008be11` (29-11-2026), sin contar specs. G-6, G-7, G-18 y G-19 se midieron sobre `acb28a0` (25-12-2026).

## Componentes y estilos compartidos

| Código | Qué pasa hoy | Regla | Cambio propuesto | Alcance |
|--------|--------------|-------|------------------|---------|
| G-5 | Anillo de foco `--erp-primary-ring`: 1,3:1 sobre blanco. | A-7 | [Receta de foco](tokens.md#foco) en botones, campos y grilla. | Componentes compartidos |
| G-6 | Bordes de campos por debajo de 3:1: `#98a3b3` (2,6:1) en filtros y formularios, y restos de `#e5e7eb` y `#cbd5e1`. | A-12 | Token `--erp-field-border` con `#7c8798` (3,6:1), que ya usan los botones del panel. | Global: cambia el aspecto de todos los formularios |
| G-7 | Solo Empresas y Administrador tienen `canDeactivate`. En las demás, al cambiar de ruta se pierden los cambios. | F-13 | Guard funcional compartido con una interfaz `tieneCambiosSinGuardar()`. | `core/` y rutas con formulario |
| G-9 | No hay enlace «Saltar al contenido», y el foco no va al contenido al cambiar de ruta. | A-5 | Enlace en el shell y `tabindex="-1"` en `main`. | `layout-shell` |
| G-10 | El título de la pestaña del navegador es siempre «Demo ERP Remuneraciones». | N-1 | Actualizarlo con el `pageTitle` del shell. | `layout/` |
| G-11 | Los colores de estado no tienen token global; cada módulo los repite. | V-2 | `--erp-ok-*`, `--erp-review-*`, `--erp-danger-*` e `--erp-info-*` en `:root`. | Global |
| G-15 | `app-search-select`: al recorrer la lista con flechas, la opción activa no se anuncia (falta `aria-activedescendant`). | A-11 | Darle `id` a cada opción y enlazar la activa desde la búsqueda. | Un archivo |
| G-16 | El paso Cierre de nómina v2 importa la copia antigua `ui/message-box.component.ts`: sus 5 MessageBox no reciben las mejoras (G-4). | A-6 | Cambiar el import a `ui/feedback/message-box/` y revisar las diferencias. | Un archivo |
| G-18 | El diseño aprobado no tiene tokens: `#1f4e8c` está escrito a mano 218 veces en `src/app` (61 usos de `--erp-primary`), y letras, grises y alto de campos (36 px) se repiten en cada módulo. Los tokens globales guardan los valores anteriores. | V-2, V-8 | Actualizar los tokens globales con los valores de [Tokens](tokens.md) y reemplazar los escritos a mano, módulo por módulo, con capturas de antes y después. | Global |
| G-19 | `styles.css` quita el marco de las grillas con una lista de nombres de pantalla. Las nuevas (Pagos, Vacaciones, Finiquitos, Vencimientos, Reportes) no están en ella. | V-1 | Que lo resuelva `app-data-grid`, y borrar la lista. | Componente compartido |
| G-17 | Con dos MessageBox abiertos, Escape cierra ambos. | A-6 | Atender Escape solo en el último abierto, con la misma pila de `trampa-foco.util.ts`. | Dos archivos |

Orden sugerido:

1. **G-15, G-16, G-17** — pequeños y sin cambio visual.
2. **G-7** — evita perder datos.
3. **G-5, G-9, G-10, G-11** — cambios visibles y acotados.
4. **G-19 y G-18** — unifican las pantallas; G-18 incluye a G-11.
5. **G-6** — cambia el aspecto de todos los formularios; conviene ver una muestra antes.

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
| G-4 | `app-message-box mode="modal"` retiene Tab con `retenerFoco()` (`ui/feedback/trampa-foco.util.ts`). Con varios abiertos, solo el último. Sin botones, el foco queda en el panel. |
| G-14 | En `app-search-select`, al elegir, Escape y Tab devuelven el foco al campo. Escape cierra solo la lista, no el modal que la contiene. |

## Deuda por módulo

Se corrige al trabajar en esa pantalla.

| Dónde | Incumple |
|-------|----------|
| 16 plantillas con `role="dialog"` en `features/`: 14 no mueven el foco y 9 no manejan Escape en su propia plantilla o clase (revisar si lo hace el container). | A-6 |
| El modal de nueva nómina anima `width`. | M-2 |
| 4 archivos con `100vh`. | R-3 |
| Copias sueltas en la raíz de `shared/components/ui/`. | [Rutas vigentes](componentes.md#rutas-vigentes) |
