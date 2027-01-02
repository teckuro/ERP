# Patrones de pantalla

Antes de diseñar una pantalla, identificar su tipo y **copiar la estructura de la referencia**. No se parte de cero.

| Tipo | Para | Copiar de |
|------|------|-----------|
| [Listado](#listado) | Buscar y abrir registros | `features/empresas/containers/listado-empresas-container/` (el más simple), `features/nomina-mensual/containers/administrador-nominas-container/` (con KPI) |
| [Ficha](#ficha) | Ver y editar una entidad | `features/empleados/containers/ficha-empleado-container/` |
| [Proceso por pasos](#proceso-por-pasos) | Avanzar un flujo con cierre | `features/nomina-mensual/generador/containers/nomina-mensual-v2-container/` |
| [Configuración](#configuración) | Editar valores por período | `features/parametros-generales/containers/parametros-container/` |
| [Exportación](#exportación) | Revisar y generar un archivo legal | `features/declaraciones/containers/declaraciones-container/` |
| [Resumen](#resumen) | Ver el estado general y entrar al detalle | `features/resumen/containers/resumen-container/` |
| [Diálogo o drawer](#diálogo-o-drawer) | Editar sin salir de la pantalla | `features/licencias-medicas/components/panel-licencia/` |

Cinco preguntas antes de empezar. Si alguna no tiene respuesta, se pregunta antes de codificar:

1. ¿Quién la usa y para decidir qué?
2. ¿Cuál es la acción principal?
3. ¿Qué puede editar y qué es solo lectura?
4. ¿Qué es irreversible?
5. ¿Qué ve un perfil de solo consulta?

## Base común

- El container publica título y migas con `bindShellPageContext`, en el constructor:

  ```ts
  constructor() {
    bindShellPageContext(this.destroyRef, () => ({
      breadcrumbs: [{ label: 'Empresas' }],
      pageTitle: 'Empresas',
      pageSubtitle: this.subtitulo(),
    }));
  }
  ```

  Se pasa una **función**: al leer signals dentro, el header se actualiza solo.

- `:host` a altura completa. Si hay una page entre la ruta y el container, su `:host` lleva lo mismo:

  ```css
  :host {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    width: 100%;
    min-width: 0;
    min-height: 0;
    height: 100%;
    overflow: hidden;
    box-sizing: border-box;
  }
  ```

- Un solo scroll por pantalla, en la zona de contenido. Si hay encabezado o pie fijo, esa zona lleva `scroll-padding` (A-10).
- Primero lo necesario para decidir; el resto, en un disclosure o drawer.

## Listado

```
:host
└── section.xx__page                 columna, height 100%, overflow hidden
    └── div.xx__grid-shell           flex 1, min-height 0
        ├── section.xx__franja       flex 0 0 auto: una línea de contexto o KPI
        └── app-data-grid            [gridHeight]="'100%'"
```

- La grilla ocupa todo el alto restante: sin padding alrededor y sin bordes laterales ni inferior (`cardClassName="… erp-fullscreen-grid-card"`).
- **Todos** los contenedores intermedios llevan `min-height: 0`. Si falta en uno, el scroll se va a la página.
- La acción de crear va en `primaryActionLabel` de la grilla, vacía si no hay permiso.
- El error de carga va en `[mensajeError]` de la grilla, como en `tabla-empleados.html`. El listado de empresas todavía usa un MessageBox aparte con la variante obsoleta `error`: copiar su estructura, no ese bloque ni sus hex.
- KPI solo si cambian lo que el usuario hace; en línea, no como cards.

## Ficha

- Orden: identidad → estado → secciones → historial.
- Se abre en `app-panel-lateral` sobre el listado, con sus secciones en pestañas. Cada pestaña dice cuántos datos le faltan.
- Lectura por defecto. Se edita una pestaña a la vez.
- Guardar y cancelar en el pie del panel. Cancelar con cambios pide confirmación.
- Lo que se abre desde Empleados (alta, contrato, anexo, finiquito, certificado, movimientos fijos, vacaciones) va en una ventana grande y centrada sobre el listado, con dirección propia: `enVentana(...)` en `empleados.routes.ts`. Al cerrarla se vuelve a la ficha.
- Lo pendiente se lista con un enlace que lleva al campo.
- Salir con cambios pide confirmación, también al cambiar de ruta (F-13).

## Proceso por pasos

- Visible sin scroll: paso actual, estado y acción principal.
- Un paso bloqueado explica **qué falta y dónde se completa**.
- La acción del paso va en un solo lugar.
- El avance dice «Paso 2 de 5», con `aria-current="step"` en el actual. Se puede volver a un paso anterior sin perder datos.
- Cerrar, aprobar, emitir y reabrir se confirman con `decision` e indican el efecto legal o en otros módulos.
- El estado compartido entre pasos vive en un facade u orquestador del módulo, no en los componentes de paso.

## Configuración

- Separar a la vista lo oficial (solo lectura) de lo editable. Un campo bloqueado se ve distinto de uno deshabilitado.
- Agrupar por tema. Cada valor lleva su unidad (`$`, `%`, UF).
- Antes de guardar: qué cambia y desde qué período.
- Los errores de guardado quedan visibles; no bastan como aviso pasajero.

## Exportación

- Una fila por persona con su estado (corregir, revisar, listo). Lo que falta se corrige en el panel lateral, sin salir de la pantalla.
- Las observaciones se separan en «bloquea» y «revisar».
- Generar queda deshabilitado mientras haya bloqueos, con el motivo visible.
- Generar deja registro: se confirma y se muestra quién y cuándo generó.

## Resumen

- Empieza por el calendario: de cada plazo cuelga lo que falta para cumplirlo, en orden. Punto lleno, se puede hacer hoy; hueco, espera a otra tarea. Solo el plazo elegido lleva botón. Debajo, los recordatorios, el costo y los datos del mes.
- Lo pendiente es siempre lo de hoy: las flechas del mes cambian solo el costo y los datos.
- Lo que se acumula (recordatorios) ocupa una línea de alto fijo y el resto va en un panel lateral.
- Lo que necesita atención (pendientes, bloqueos, plazos) va antes que las cifras.
- Cada cifra dice período y unidad, y lleva al listado filtrado que la explica (D-9).
- Pocos gráficos, uno por pregunta, con resumen en texto y datos en tabla (D-5, D-6).
- Cada bloque carga y falla por separado: un error no vacía la pantalla.

## Vencimientos

- El calendario se corre y de cada día cuelga un punto por pendiente: grande, de la empresa; chico, de una persona; hueco, recordatorio. Con muchos, una barra con el número.
- Se elige un día y su hilo baja hasta los nombres; solo ese día lleva botón. Varias personas con lo mismo van en una fila que abre sus nombres en el panel.
- Lo atrasado lleva un solo hilo rojo. Con más de cuatro atrasos de la empresa, se ordenan en una tabla por mes.
- En celular el calendario va de pie, con una sección por fecha. La grilla completa está en la vista «Lista».

## Avisos de la pantalla

- Lo que impide avanzar se publica como `aviso` en el contexto de la cabecera (`bindShellPageContext`): en escritorio va arriba en el panel de la campana y en móvil, además, en una franja bajo la cabecera. No se dibuja una franja propia en la pantalla.
- `null` significa «se revisó y no hay avisos»; sin definir, la pantalla no usa avisos. La campana aparece igual en todas las pantallas.
- Un aviso por pantalla, con una sola acción que lleva a resolverlo.
- Bajo el aviso, la campana lista las tareas con plazo de la empresa (de hoy, de los próximos 9 días y vencidas, estas desde la más reciente). Salen de los mismos datos y permisos que Vencimientos (`notificaciones-vencimientos.service.ts`) y desaparecen al quedar hechas. Para notificar algo nuevo se agrega como vencimiento, no en la campana.
- Un aviso que ya es una de esas tareas lleva `yaEnCampana: true`, para no repetirlo.
- Si la pantalla ya muestra arriba lo mismo que el aviso, lleva `sinFranja: true`: sigue en la campana, sin franja en celular.

## Diálogo o drawer

| Usar | Cuando |
|------|--------|
| `app-message-box` | Confirmar o avisar |
| Diálogo propio | Formulario corto (hasta unos 8 campos) |
| Ventana centrada | Una decisión de mucha relevancia, ordenada por grupos. Ejemplo: `features/empresa-uso/components/ventana-centrada/` |
| Drawer | Revisar un detalle sin perder el listado |
| Pantalla | Más campos, secciones o pasos |

- Es un componente de presentación: recibe `input()` y emite `output()`. El container decide y guarda.
- Estructura: título, cuerpo con scroll y pie fijo con secundaria y primaria.
- Accesibilidad según [A-6](reglas.md#a--accesibilidad); capa 1200 según [Tokens](tokens.md#capas-z-index).
- Con cambios sin guardar, el fondo pregunta antes de cerrar (F-13).
- El error de guardado se muestra **dentro** del diálogo, sin cerrarlo ni perder lo escrito.

## Estados

| Estado | Listado | Ficha y proceso |
|--------|---------|-----------------|
| Cargando | `[loading]` de la grilla | `app-workspace-loading scope="shell"` |
| Error | `[mensajeError]` + `(retry)` | `app-message-box` inline con «Reintentar» |
| Vacío real | `emptyTitle`, `emptyDescription` + acción principal | Qué falta y enlace para completarlo |
| Vacío por filtros | `emptyTitleWhenFiltered` | — |
| Recargando | Se mantienen las filas | Overlay `[fill]` sobre la zona |
| Solo consulta | Sin acciones de escritura | Campos en lectura, no deshabilitados |
