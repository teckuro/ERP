---
paths:
  - 'src/**/*.html'
  - 'src/**/*.css'
  - 'src/**/*.scss'
  - 'src/app/**/components/**/*.ts'
  - 'src/app/**/containers/**/*.ts'
  - 'src/app/**/presenters/**/*.ts'
  - 'src/app/layout/**/*.ts'
  - 'src/app/pages/**/*.ts'
  - 'src/app/shared/components/**/*.ts'
---

# UX/UI y accesibilidad

**Obligatorio:** `guias/diseno/reglas.md` (reglas con código y nivel B/C/S; unas son fijas y otras se pueden cuestionar con un antes y un después) y su checklist «Antes de cerrar un cambio visual». Tokens en `guias/diseno/tokens.md`, componentes en `guias/diseno/componentes.md`, pantallas en `guias/diseno/patrones-pantalla.md`. Una regla de nivel **B** incumplida bloquea el cambio.

Es una herramienta de trabajo de RRHH: compacta, sobria y trazable. Cada pantalla responde qué pasa, qué falta, qué está listo y qué acción sigue.

## WCAG 2.2 AA (mínimos)

- **Contraste:** texto 4,5:1; bordes de controles e íconos con significado 3:1 (A-1, A-12). Texto secundario con `#4d596b`, no `#94a3b8`.
- **Foco visible** con 3:1 usando la receta de foco de `tokens.md`; `--erp-primary-ring` solo no alcanza (A-7). El foco no queda tapado por encabezados fijos (A-10).
- **Teclado:** acciones en `<button type="button">`, navegación en `<a routerLink>`; nada de `(click)` en un `<div>`. Orden de Tab = orden visual. Modales con foco atrapado, Escape y retorno del foco (A-5, A-6).
- **Labels:** todo campo con `<label for>` visible; el placeholder no es label (A-3, A-13). Grupos en `<fieldset>` + `<legend>` (F-11).
- **ARIA solo cuando el HTML nativo no alcanza:** `aria-label` + `title` en botones solo con ícono (A-4); `aria-invalid` y `aria-describedby` en errores (A-8); `role="status"` / `role="alert"` para avisos asíncronos (A-11); íconos decorativos con `aria-hidden="true"`. No agregar roles que dupliquen la semántica nativa.
- **Objetivos táctiles de 24 × 24 px** como mínimo, o 24 px entre centros (A-9).
- El color nunca es la única señal (A-2).

## Estados

- Toda vista con datos resuelve **cargando, error con reintento, vacío y con datos**; el vacío por filtros tiene un texto distinto del vacío real (I-5, T-4).
- El cargando ocupa solo la zona que espera y el contenido no salta (I-6, R-4).
- Cada control resuelve normal, hover, foco, presionado, deshabilitado y cargando (I-9).
- Una acción que termina bien lo dice (I-12); una masiva informa cuántos sí, cuántos no y por qué (I-13).

## Formularios y mensajes (en español)

- Trato de **usted**, palabras de RRHH y no de base de datos, mayúscula solo inicial (T-1, T-2, T-6).
- El error dice qué pasó y cómo arreglarlo, junto al campo: «Ingrese un RUT válido, por ejemplo 12.345.678-5», no «Campo inválido» (T-3, A-8).
- Validar al salir del campo o al guardar; el error se quita apenas el valor es válido (F-1, F-2). «Guardar» no se deshabilita por datos faltantes: al pulsarlo muestra qué corregir (F-3). Con dos o más errores, resumen enfocable arriba (F-4).
- Un guardado fallido conserva lo escrito (F-5). Salir con cambios sin guardar pide confirmación (F-13). Doble clic no guarda dos veces (F-14).
- Confirmaciones con `app-message-box` y el verbo de la acción, nunca `window.confirm` ni «Aceptar» (I-3, I-4).

## Responsive

Se diseña para 1366 px, funciona completo a 1024 px y en celular (corte en 767 px) se consulta y se resuelven las tareas simples; nunca scroll horizontal de página (R-1). Zoom 200 % sin perder texto (R-2). `100dvh`, no `100vh` (R-3).

## Consistencia con el sistema de diseño

- Valores de `guias/diseno/tokens.md`; íconos de `lucide-angular`. Sin colores, sombras ni radios fuera de esa lista.
- Componentes compartidos antes que nuevos: `app-data-grid`, `app-message-box`, `app-search-select`, `app-calendar-input` (`guias/diseno/componentes.md`).
- Acciones de grilla: **solo ícono**, con `aria-label` y `title`, siempre en el mismo lugar, con `app-acciones-fila` (A-4, I-10).
- Sin bloques apilados ni repetidos: una acción principal por zona y el detalle en panel lateral (I-1). Sin estética neón ni efectos llamativos.
- Las acciones de escritura se ocultan sin permiso, no se deshabilitan (I-8).
- **No tocar estilos globales** (`src/styles/`, `src/styles.css`) ni las mejoras de `guias/diseno/mejoras-globales.md` sin OK explícito. Si el mismo arreglo hace falta en dos o más pantallas, se propone el cambio común en vez de copiarlo (V-1).

## Verificación

Al cerrar un cambio visual, **mirar capturas** en PC, tableta y celular (`scripts/capturas.mjs`) y compararlas con dos pantallas de referencia de `PROYECTO.md`. Durante el desarrollo basta leer texto y el árbol de accesibilidad. Recorrer la pantalla con Tab y Escape.
