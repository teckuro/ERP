# Reglas de diseño

Reglas para **código nuevo** y para las líneas que se tocan en un cambio. El código antiguo no se migra sin pedirlo: se corrige cuando se trabaja en esa pantalla.

Cada regla tiene un código para citarla en revisiones («esto incumple V-3») y un nivel:

| Nivel | Significa |
|-------|-----------|
| **B** Bloquea | No se aprueba el cambio: alguien no puede usar la pantalla, se pierden datos o se engaña al usuario. |
| **C** Corregir | Se corrige en el mismo cambio, o se explica por qué no. |
| **S** Sugerida | Mejora la calidad; no detiene el cambio. |

### Fijas y preferidas

- **Fijas:** todas las de Accesibilidad (A) y todas las de nivel **B**. Protegen a las personas, los datos o el cumplimiento de la ley. No se negocian en un cambio.
- **Preferidas:** el resto. Son la mejor decisión de hoy, no un techo. Si una estorba a una tarea concreta, se propone cambiarla con un antes y un después, y decide el dueño del proyecto. Si acepta, esta guía se actualiza en el mismo cambio. Nadie se la salta en silencio.

La guía también se equivoca: si contradice a una pantalla aprobada, **gana la pantalla** y se corrige la guía.

Temas: [A Accesibilidad](#a--accesibilidad) · [F Formularios](#f--formularios) · [I Interacción](#i--interacción) · [N Navegación](#n--navegación) · [V Visual](#v--visual) · [M Movimiento](#m--movimiento) · [D Datos y gráficos](#d--datos-y-gráficos) · [R Adaptación y rendimiento](#r--adaptación-y-rendimiento) · [T Textos](#t--textos)

Si una regla choca con `docs/codex/` o `.cursor/` (documentación local), **gana esta guía**: ver [Diferencias conocidas](#diferencias-conocidas). Las reglas se contrastaron con el catálogo [UI UX Pro Max](ui-ux-pro-max.md).

## Idea base

Cada pantalla responde cuatro preguntas: **qué pasa, qué falta, qué está listo y qué acción sigue**. Es una herramienta de trabajo de RRHH: compacta, sobria y trazable. No es un dashboard ni una landing.

## A · Accesibilidad

Referencia: WCAG 2.2, nivel AA.

| Código | Nivel | Regla |
|--------|-------|-------|
| A-1 | B | Contraste de texto de 4,5:1 o más. `#94a3b8` y `#9ca3af` (2,5:1 sobre blanco) solo en íconos decorativos o campos deshabilitados. Texto secundario: `#4d596b` (7,1:1). |
| A-2 | B | El color nunca es la única señal: el estado lleva texto, y el punto o ícono es `aria-hidden="true"`. |
| A-3 | B | Todo campo tiene un label visible y asociado. El placeholder no reemplaza al label. |
| A-4 | B | Botón solo con ícono: `type="button"`, `aria-label` y `title`. |
| A-5 | B | Acciones en `<button>`, navegación en `<a routerLink>`. Nada de `(click)` en un `<div>` como único acceso. Todo se puede hacer con teclado, y el orden de Tab sigue el orden visual. |
| A-6 | B | Modal propio: `role="dialog"`, `aria-modal="true"`, `aria-labelledby`; recibe el foco al abrir, **Tab no sale del modal**, Escape cierra y el foco vuelve a quien lo abrió. |
| A-7 | B | Foco visible con contraste de 3:1. El anillo `--erp-primary-ring` **solo** da 1,3:1: no basta. Usar la [receta de foco](tokens.md#foco). |
| A-8 | C | El error va junto al campo, con `aria-invalid` y `aria-describedby`. Ver [Formularios](componentes.md#formularios). |
| A-9 | C | Todo objetivo de clic mide 24 × 24 px, o su centro queda a 24 px o más de los vecinos. Un ícono de 14 px se agranda con padding. |
| A-10 | C | Encabezados y pies fijos no tapan el elemento con foco: `scroll-padding` del alto del elemento fijo. |
| A-11 | C | Los cambios asíncronos se anuncian sin mover el foco: `role="status"` para avances, `role="alert"` para errores. El anuncio es una frase («3 trabajadores seleccionados»), no un número suelto. |
| A-12 | C | Los límites de un control y los íconos con significado tienen 3:1 contra el fondo. |
| A-13 | B | `app-search-select` y `app-calendar-input` llevan `id` y un `<label for>` con ese `id`. Sin label visible (por ejemplo, un filtro), el selector lleva `ariaLabel`. |
| A-14 | C | Lo que se arrastra también se puede hacer con botones. |
| A-15 | C | Un solo `h1` (lo pone el shell con `pageTitle`); las secciones son `h2` y `h3`, sin saltos. |

## F · Formularios

| Código | Nivel | Regla |
|--------|-------|-------|
| F-1 | C | Se valida al salir del campo o al guardar. No se marca error en un campo que nadie ha tocado. |
| F-2 | C | El error, su estilo y `aria-invalid` desaparecen apenas el valor es válido, mientras se escribe. |
| F-3 | C | «Guardar» **no** se deshabilita porque falten datos: al pulsarlo se muestra qué corregir. Solo se deshabilita mientras guarda. |
| F-4 | C | Al fallar con dos o más errores: resumen arriba, enfocable, con acceso a cada campo. Con uno, el foco va al campo. Los errores por campo se mantienen. |
| F-5 | B | Un guardado fallido conserva todo lo escrito. |
| F-6 | B | Los errores quedan a la vista hasta corregirlos o cerrarlos. Solo puede desaparecer sola una confirmación sin importancia. |
| F-7 | C | Formatos tolerantes: RUT con o sin puntos y guion, espacios sobrantes, tildes y apóstrofos en nombres. Se normaliza al guardar. Nunca se bloquea el pegado. |
| F-8 | C | No se pide dos veces el mismo dato en un proceso: se trae de la ficha o del paso anterior. |
| F-9 | S | `type` e `inputmode` según el dato (`email`, `tel`, `numeric`, `decimal`) y `autocomplete` cuando corresponde. |
| F-10 | C | Solo lectura se ve distinto de deshabilitado, y su texto se puede seleccionar y copiar. |
| F-11 | C | Grupos de radios o checks en `<fieldset>` con `<legend>`. |
| F-12 | C | Los obligatorios se marcan. Si casi todos lo son, se marcan los opcionales con «(opcional)». |
| F-13 | B | Salir, cerrar o cancelar con cambios sin guardar pide confirmación. Si nada cambió, no pregunta. Cubre también el cambio de ruta y cerrar la pestaña. |
| F-14 | B | Un doble clic no guarda dos veces: botón deshabilitado en vuelo y unicidad en la base. |

## I · Interacción

| Código | Nivel | Regla |
|--------|-------|-------|
| I-1 | C | **Una** acción principal por zona. No repetir la misma acción en el header, la grilla y el contenido. |
| I-2 | C | Título, migas y subtítulo los muestra el shell con `bindShellPageContext`. No se repiten dentro de la página. |
| I-3 | B | Confirmaciones y mensajes con `app-message-box`. Prohibido `window.alert` y `window.confirm`. |
| I-4 | C | Confirmar solo lo que destruye, cierra o no se puede deshacer. El botón lleva el verbo («Desactivar», «Cerrar nómina»), nunca «Sí» o «Aceptar». |
| I-5 | B | Toda vista con datos resuelve cuatro estados: **cargando, error con reintento, vacío y con datos**. El vacío por filtros lleva un texto distinto del vacío real. |
| I-6 | C | El cargando ocupa solo la zona que espera (ver [Componentes](componentes.md#cargando)). |
| I-7 | C | Una acción de proceso bloqueada (calcular, cerrar, exportar) puede estar deshabilitada, con **el motivo visible** y cómo resolverlo. Un tooltip solo no basta: un botón deshabilitado no recibe foco. En formularios rige F-3. |
| I-8 | B | Las acciones de escritura se ocultan sin permiso (`*erpPuedeEscribir="'<modulo>'"`), no se muestran deshabilitadas. |
| I-9 | C | Todo control resuelve sus estados: normal, hover, foco, presionado, deshabilitado y cargando (ver [Estados de un control](componentes.md#estados-de-un-control)). |
| I-10 | C | Acciones de fila con `app-acciones-fila`: solo íconos, cada uno siempre en el mismo lugar (con un hueco si no aplica), ver primero y eliminar al final. |
| I-11 | C | Lo que aparece con hover también aparece con foco. Nada importante depende solo del hover. |
| I-12 | C | Una acción que termina bien lo dice: mensaje breve o cambio visible en el dato. |
| I-13 | C | Una acción masiva informa cuántos se procesaron, cuántos no y por qué. |
| I-14 | C | Lo destructivo se separa de la acción principal y usa `danger`. |
| I-15 | C | Un aviso o una explicación va en un ícono de información junto a lo que explica (`app-aviso-info`) y se lee al apretarlo, no en un bloque de color sobre el contenido. Quedan a la vista los errores al guardar y lo que impide seguir (I-7). |
| I-16 | C | Las acciones de cabecera y la principal van sólidas con ícono. Las demás, ícono y texto en verde petróleo, sin fondo ni borde (ver [Botones](componentes.md#botones)). |

## N · Navegación

| Código | Nivel | Regla |
|--------|-------|-------|
| N-1 | C | Cada pantalla y cada registro abierto tienen URL propia. La pestaña o el período que se quiera compartir va en `queryParams`. |
| N-2 | C | Volver a un listado conserva filtros, página y posición. |
| N-3 | C | Un modal no reemplaza a una pantalla: si tiene pasos, secciones o se quiere compartir, es una ruta. Un `app-panel-lateral` con dirección propia (`/empleados/:id`) cumple. |
| N-4 | B | Todo modal, drawer y paso tiene una salida visible (Cerrar, Volver, Cancelar). |
| N-5 | C | La ubicación actual se marca con más que color, y con `aria-current` (el menú ya lo hace). |
| N-6 | S | Si un destino no está disponible, se explica por qué. Excepción: sin permiso, se oculta (I-8). |

## V · Visual

| Código | Nivel | Regla | Motivo |
|--------|-------|-------|--------|
| V-1 | B | No modificar `src/styles.css` ni `src/styles/*` sin pedido explícito. Los estilos van en el CSS del componente. Si el mismo arreglo hace falta en **dos o más pantallas**, no se copia: se propone el cambio común en [Mejoras globales](mejoras-globales.md) y se pide el OK. | Son globales: afectan a todas las pantallas. Copiar el arreglo es lo que las separó. |
| V-2 | C | Colores por token. En el `:host` del container se declaran tokens del módulo que apuntan a los globales: `--xx-primary: var(--erp-primary);`. El resto del CSS usa `var(--xx-…)`. | Hubo 197 colores escritos a mano en `src/app`; ya no queda ninguno fuera de las hojas impresas y las pantallas que cargan antes que los estilos. |
| V-3 | B | Todo `var()` debe resolver: token definido en `src/styles.css`, en el propio `:host`, o con valor de respaldo. | Sin definición ni respaldo, el navegador descarta la declaración completa. |
| V-4 | C | El verde petróleo (`--erp-primary`) es solo para la acción principal, el foco y los enlaces de acción. | Si todo es verde petróleo, nada es principal. |
| V-5 | C | Verde = listo, ámbar = revisar, rojo = bloqueo o error. Siempre junto a un texto. | Ver A-2. |
| V-6 | C | Sin gradientes, sombras decorativas ni barras laterales gruesas (`border-left: 3px…`). Sombra solo en lo flotante, con las [dos elevaciones](tokens.md#elevación). | Ruido visual sin función. |
| V-7 | C | Una card solo si el bloque tiene identidad, estado o acción propios. Nunca card dentro de card. | El marco no reemplaza a la jerarquía. |
| V-8 | C | Tamaños, pesos, radios, espacios, duraciones y breakpoints de la escala de [Tokens](tokens.md). | Hubo 64 medidas de letra distintas; quedan seis. |
| V-9 | C | No usar clases `blue-*` de Tailwind (`bg-blue-600`, `text-blue-600`) ni `bg-primary`. | Los nombres de Tailwind apuntan a la paleta del ERP para no romper código antiguo, así que `blue-600` se ve verde petróleo y confunde. `--primary` es casi negro. |
| V-10 | C | No usar `dark:` ni diseñar modo oscuro. | Ninguna parte de la app activa la clase `.dark`. |
| V-11 | C | `::ng-deep` solo bajo `:host` y solo para ajustar `app-data-grid` en el patrón de listado. Sin `ViewEncapsulation.None` en componentes nuevos. | Filtra estilos a otras pantallas. |
| V-12 | B | El CSS de un componente se mantiene bajo 20 kB; a los 32 kB falla `npm run build`. Se divide el componente; no se mueve CSS a global ni se sube el límite. | Budget `anyComponentStyle` de `angular.json`. |
| V-13 | C | Clases con prefijo del módulo y BEM: `adm-nom__chip--success`. Sin muros de utilidades Tailwind si el módulo usa CSS local. | Se busca y se borra con seguridad. |
| V-14 | C | Un solo set de íconos (lucide), mismo trazo y tamaño por nivel. Sin emojis. | Coherencia. |
| V-15 | C | La jerarquía se logra con tamaño, peso y espacio antes que con color o cajas. | Se lee de un vistazo. |
| V-16 | C | Badge = estado, no se pulsa. Chip = valor que se quita o se pulsa, y es un `<button>`. | Que se vea lo que se puede hacer. |

## M · Movimiento

| Código | Nivel | Regla |
|--------|-------|-------|
| M-1 | C | Se anima solo para explicar un cambio (abrir, cerrar, seleccionar). Duraciones de [Tokens](tokens.md#movimiento). |
| M-2 | C | Solo `opacity`, `transform` y color. Una barra de avance usa `transform: scaleX()`, no `width`. |
| M-3 | B | Todo archivo con `animation` incluye `@media (prefers-reduced-motion: reduce)`. |
| M-4 | C | Animación infinita solo en spinner y skeleton. |
| M-5 | C | Una animación no bloquea la entrada ni decide el estado: el estado final se fija sin esperar `animationend`. |
| M-6 | C | El hover no mueve el contenido vecino. |
| M-7 | B | Los montos no se animan ni «cuentan» hasta su valor: se muestra la cifra final. |

## D · Datos y gráficos

| Código | Nivel | Regla |
|--------|-------|-------|
| D-1 | B | Nombres, montos, RUT, acciones y errores no se recortan sin forma de ver el texto completo con mouse y teclado. Se prefiere pasar a otra línea. |
| D-2 | C | Textos largos sin espacios (URL, correo, código): `overflow-wrap: anywhere` y `min-width: 0` en el hijo flex o grid. Nunca `word-break: break-all` en prosa. |
| D-3 | C | Cifras en columna: a la derecha (`align: 'right'`, `type: 'number'`) y con `font-variant-numeric: tabular-nums`. |
| D-4 | C | Columna ordenable en una tabla propia: `<button>` dentro del `<th>` y `aria-sort` en el `<th>`. |
| D-5 | C | Gráfico según la pregunta: evolución → línea; comparación → barras; composición → barra apilada. Torta solo hasta 5 partes. |
| D-6 | B | Todo gráfico tiene un resumen en texto y los datos en tabla o lista. Las series se distinguen por algo más que el color. |
| D-7 | C | Ejes con unidad y formato `es-CL`; etiqueta directa si hay pocos datos. Un eje de barras parte en cero. |
| D-8 | C | Sin datos, el gráfico muestra texto, no ejes vacíos. Si falla, error con reintento. |
| D-9 | C | Un KPI dice período y unidad, y lleva al detalle que lo explica. |

## R · Adaptación y rendimiento

| Código | Nivel | Regla |
|--------|-------|-------|
| R-1 | C | Se diseña para 1366 px. A 1024 px funciona completo; en celular (390 px) se consulta y se resuelven las tareas simples. Nunca scroll horizontal de página ni columnas tapadas. |
| R-2 | C | Con zoom de 200 % no se pierde ni se tapa texto: sin alturas fijas en contenedores con texto. |
| R-3 | C | `100dvh`, no `100vh`. |
| R-4 | C | Lo que llega después reserva su espacio: el contenido no salta. |
| R-5 | C | Grilla que puede pasar de 200 filas: `serverSide` con RPC paginada. |
| R-6 | C | Una búsqueda que va al servidor espera 300 ms sin teclear y descarta respuestas viejas. |
| R-7 | C | Rutas nuevas con `loadComponent` o `loadChildren`. Lo pesado y secundario, con `@defer`. |
| R-8 | S | Un solo scroll por pantalla; si hay dos, se distingue cuál es cuál. |

## T · Textos

| Código | Nivel | Regla | Sí | No |
|--------|-------|-------|----|----|
| T-1 | C | Tratar de **usted**. | «Seleccione un período» | «Selecciona un período» |
| T-2 | B | Palabras de RRHH, no de base de datos. | «En proceso» | `EN_PROCESO`, `id_nomina_periodo` |
| T-3 | B | El error dice qué pasó y cómo arreglarlo. Nunca `err.message` crudo: `mensajeErrorSupabaseParaUsuario(err, 'cargar el listado')`. | «No se pudo cargar el listado. Intente de nuevo.» | `PGRST205`, «Valor inválido» |
| T-4 | C | El vacío dice qué falta y qué hacer. | «Aún no hay empresas. Cree la primera para configurar contratos.» | «Sin datos» |
| T-5 | C | Botón con verbo en infinitivo y objeto si hace falta. | «Crear empleado» | «OK», «¡Comenzar!» |
| T-6 | C | Mayúscula solo inicial. | «Nómina mensual» | «Nómina Mensual» |
| T-7 | C | Un dato ausente es `—`, o un texto con sentido («No aplica», «Pendiente»). | `—` | `null`, vacío, `NaN` |
| T-8 | C | Booleanos con palabras. | «Sí / No», «Vigente» | `true`, `1`, `S` |
| T-9 | C | La misma cosa se llama igual en el menú, el título, el botón y el mensaje. | «Nómina» siempre | «Nómina», «Proceso», «Período» |
| T-10 | S | Texto corrido de hasta 75 caracteres por línea. | `max-width: 72ch` | de lado a lado |
| T-11 | B | Lo que genera el asistente se identifica como generado por IA. | «Respuesta del asistente» | presentado como dato oficial |
| T-12 | C | Sin punto y coma en textos visibles, documentos ni mensajes de la base: dos frases cortas. | «Se hace ahí. Aquí solo queda anotado.» | «Se hace ahí; aquí solo queda anotado.» |

### Formatos

| Dato | Formato | Cómo |
|------|---------|------|
| Pesos | `$1.234.567` | `formatearClp()` de `shared/dominio/moneda.ts` |
| Pesos con decimales | `$38.123,45` | `formatearClpDecimal()` |
| Porcentaje | `10,00 %` | `es-CL`, dos decimales |
| UF, UTM, UTA | con la unidad escrita | nunca `$` para UF |
| Fecha | `dd-mm-aaaa` en pantalla (`dd-mm-aaaa hh:mm` con hora); ISO en el modelo | pipe `fecha` (`fecha: 'hora'`) de `shared/pipes/`; en TypeScript, `formatearFecha()` / `formatearFechaHora()` de `shared/dominio/fecha.ts` |
| Período | «Noviembre 2026» en pantalla; `aaaa-mm` en el modelo | pipe `periodo` de `shared/pipes/`; en TypeScript, `formatearPeriodo()` de `shared/dominio/periodo.ts` |

Los montos no se abrevian («1,2 M»): se muestran completos. Los archivos de exportación (Previred, LRE) tienen su propio formato legal y no usan estos helpers.

## Antes de cerrar un cambio visual

**Se mira.** Saque capturas en PC (1366 × 768), tableta (768 × 1024) y celular (390 × 844) con `scripts/capturas.mjs` y ábralas. Póngalas al lado de dos pantallas de referencia de [`PROYECTO.md`](../../PROYECTO.md) y pregunte: ¿hay algo tapado o cortado?, ¿parece del mismo sistema?, ¿se ve primero lo que importa? Leer el texto de la página no reemplaza esto. Si no pudo sacarlas, dígalo al entregar.

En este orden: los primeros bloques son los que más daño hacen si fallan.

**Se puede usar**

- [ ] Recorrí la pantalla **solo con teclado**: llego a todo, veo dónde estoy y salgo de los modales (A-5, A-6, A-7).
- [ ] Cada campo y botón tiene nombre, incluidos los `app-search-select` (A-3, A-4, A-13).
- [ ] Perfil de solo consulta: no ve acciones de escritura (I-8).

**No se pierde nada**

- [ ] Provoqué un error al guardar: lo escrito sigue y el mensaje dice qué hacer (F-5, F-6, T-3).
- [ ] Salí con cambios sin guardar (F-13) e hice doble clic en guardar (F-14).

**Se entiende**

- [ ] Estados cargando, error, vacío y con datos (I-5).
- [ ] Una acción principal por zona (I-1). Textos de usted, sin términos técnicos (T-1, T-2).

**Es del sistema**

- [ ] Copié la estructura de la [pantalla de referencia](patrones-pantalla.md) y usé los [componentes compartidos](componentes.md).
- [ ] Sin hex nuevos fuera del `:host`, y todo `var()` resuelve (V-2, V-3).
- [ ] Movimiento reducido (M-3), zoom de 200 % (R-2) y ancho de 1024 px (R-1).
- [ ] `npm run typecheck` y specs del módulo.

Búsquedas útiles (sirven en PowerShell y en bash):

```powershell
git diff develop -G"#[0-9a-fA-F]{6}" --stat -- "src/app/*.css" "src/app/*.html"
```

```powershell
git grep -nE "window\.(alert|confirm)\(" -- "src/app"
```

## Diferencias conocidas

Medición sobre `008be11` (29-11-2026), con neutros y azul revisados sobre `acb28a0` (25-12-2026). El código manda; la tabla explica qué seguir.

| Tema | Documentación local | Código | Regla vigente |
|------|---------------------|--------|---------------|
| `app-page-frame` | «Obligatorio en toda pantalla nueva» | 0 usos; administrador de nóminas lo descartó porque rompía la cadena flex | No usar. Seguir el [patrón de listado](patrones-pantalla.md#listado). |
| Migas y título | «Header dentro de cada pantalla» | Los publica el shell; 19 archivos llaman a `bindShellPageContext` | I-2 |
| Botones | «Fuente de verdad: `ui/button.component.ts`» | Es una copia idéntica de `ui/primitives/button.component.ts` | Importar de `primitives/` |
| MessageBox | «Acento lateral por estado»; variantes `error` / `confirm` | Ambas variantes están `@deprecated` | `danger` / `decision` |
| Carpeta `store/` | «Señales en store» | Solo `.gitkeep` | Signals en el container o en un facade |
| Neutros | `#E5E7EB`, `#F8FAFC` | `app-data-grid` y los paneles usan grises fríos propios | [Tokens](tokens.md#color) |
| Color principal | `#2563EB` | Verde petróleo `#0f6068` desde el 28-12-2026 | [Tokens](tokens.md#color) |

Los incumplimientos actuales y los cambios que necesitan aprobación están en [Mejoras globales](mejoras-globales.md).
