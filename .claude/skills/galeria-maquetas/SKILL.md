---
name: galeria-maquetas
description: Maquetas de ejemplo que funcionan, una base para partir y un revisor que recorre todos los estados. Úsela al maquetar una pantalla nueva o un rediseño, en cualquier proyecto, junto con pixel-perfecto.
---

# Galería de maquetas

`pixel-perfecto` dice si una pantalla está bien ejecutada. Esta skill ayuda a que valga la pena: cómo encontrar la idea, con qué forma mostrarla y cómo comprobar que está completa.

## 1. Elija qué abrir

Lea **uno o dos** ejemplos, los que se parezcan a su tarea. Abrir los seis gasta contexto y mezcla ideas. Cada archivo empieza con su idea en un comentario.

| Si la pantalla es…                   | Abra                       | Fíjese en                                                                                                                        |
| ------------------------------------ | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Listado, búsqueda, elegir varios     | `ejemplos/listado.html`    | 12.480 filas sin trabarse, filtros con cantidad, detalle al lado sin perder el lugar, acciones para varios sin que nada se corra |
| Trámite, cierre, asistente por pasos | `ejemplos/tramite.html`    | Una sola tarea a la vista, el dato dibujado mientras se escribe, qué pasa si no cuadra y qué se ve al terminar                   |
| Ficha o formulario largo             | `ejemplos/formulario.html` | Grupos que dicen qué les falta, errores junto al campo, pie que aparece solo con cambios, versión de solo consulta               |
| Resumen, comparación, «qué cambió»   | `ejemplos/resumen.html`    | La respuesta en una frase, la cuenta dibujada por causa, cambio de mes, y cómo el gráfico se acuesta en celular                  |
| Agenda, turnos, plazos               | `ejemplos/turnos.html`     | Una medida que manda en todo, choques que se ven, arreglo propuesto con «Deshacer», y horas que bajan en celular                 |
| Algo que no calza con ninguna        | `ejemplos/resumen.html`    | Cómo se pasa de un contenido a una idea (punto 3)                                                                                |

**Mire la decisión, no el aspecto.** Colores, letra, medidas y textos son de otro negocio. Para el color, `pixel-perfecto/color.md` y sus seis paletas. Si su maqueta se reconoce como una copia de un ejemplo, no resolvió la suya. Los patrones del proyecto mandan sobre los de la galería.

## 2. Encuentre la idea

1. **La pregunta.** Escriba lo que la persona se pregunta al abrir la pantalla, con sus palabras: «¿por qué gastamos más?», «¿qué se me acaba?».
2. **El dato que responde.** Casi nunca es el que viene en la tabla. En `listado.html` viene «unidades»; lo que sirve es «alcanza para 3 días y el pedido llega en 5».
3. **Tres formas distintas de mostrarlo**, una línea cada una. Distintas de verdad: que cambie la estructura, no el color. Una puede ser la habitual.
4. **Elija con tres preguntas:** ¿se entiende en cinco segundos sin leyenda?, ¿funciona con el caso vacío, el enorme y el negativo?, ¿cabe en 390 px? Si empatan, la más simple.

Formas según lo que se pregunta:

| La persona pregunta…     | Forma que responde                                               | En vez de                     |
| ------------------------ | ---------------------------------------------------------------- | ----------------------------- |
| ¿Por qué cambió?         | Escalones: cada causa parte donde terminó la anterior            | Dos totales y un porcentaje   |
| ¿Alcanza? ¿Cuánto falta? | Una cinta con lo que hay y una marca en lo que se necesita       | Número con etiqueta de color  |
| ¿Dónde voy?              | Camino con los pasos, el actual abierto y el siguiente anunciado | Barra con porcentaje          |
| ¿Cuándo? ¿Qué choca?     | El tiempo como medida: el largo es la duración                   | Tabla con «desde» y «hasta»   |
| ¿Cuál es distinto?       | Todos en gris y solo el distinto con color                       | Un color por categoría        |
| ¿Cuál elijo?             | Lo que difiere lado a lado; lo igual, una vez abajo              | Dos tarjetas completas        |
| ¿Cuadra?                 | Las dos sumas enfrentadas y la diferencia en su lugar            | Aviso «hay diferencias»       |
| ¿Qué hago ahora?         | Una frase con su botón, en el orden en que conviene              | Lista de alertas con contador |

Una forma que exagera miente. Si el eje no parte en cero, se marca el corte, como en `resumen.html`.

## 3. De plantilla a idea

`ejemplos/resumen-plantilla.html` y `ejemplos/resumen.html` tienen el mismo contenido. La primera pasa el medidor sin errores y aun así no sirve:

| En la plantilla                                               | En la idea                                                     |
| ------------------------------------------------------------- | -------------------------------------------------------------- |
| Cuatro tarjetas iguales: nada es más importante               | Una frase grande; todo lo demás la explica                     |
| «Diferencia» y «+25,2 %» repiten lo que ya dicen dos tarjetas | Cada número aparece una vez                                    |
| «Distribución» dice en qué se gastó, no qué cambió            | Cada causa, con su monto y su dirección                        |
| «Alertas: 2» obliga a ir a buscarlas                          | Las dos cosas por hacer, escritas y con su botón               |
| «Bienvenido», íconos en círculos, morado                      | Nada que no responda la pregunta                               |
| En celular, las mismas tarjetas en fila                       | En celular la escalera se acuesta: cambia la forma, no la idea |

Haga esta prueba con la suya: **tape el título y el menú**. Si podría ser de cualquier otro sistema, vuelva al punto 2.

## 4. Parta de la base

Copie `base.html` y cambie los valores por los del proyecto. Trae botones con todos sus estados, panel con foco y Esc, esqueleto de carga, movimiento reducido y estas piezas:

- `viajar(cambio)`: lo que tenga `view-transition-name` viaja de un lugar a otro. Sin soporte, cambia directo. El nombre es único por elemento.
- `listaLarga(caja, { total, alto, fila, arriba })`: dibuja solo lo visible, con miles de filas. `alto` puede ser una función si unas filas tienen dos líneas. Dentro de ella, mueva filas con `animate`, no con `viajar`.
- `azar(semilla)`: datos ficticios que salen iguales cada vez, para comparar capturas.

**Estados:** se anotan en `<html data-estados="inicial cargando error">` y cada uno se abre con `#error`. Nombre los que su pantalla tendrá de verdad: además de cargando, vacía, sin resultados y error, los del trabajo, como «no cuadra», «a medio guardar», «solo consulta» o «cerrado».

**Datos:** ponga en la primera pantalla la mezcla real: casi todo normal y unos pocos casos que piden algo. Si todo está en rojo, la maqueta no demuestra nada.

## 5. Recorra

```
node <carpeta de esta skill>/recorrer.mjs maqueta.html --salida <carpeta> --escala <espacios del proyecto>
node <carpeta de esta skill>/recorrer.mjs maqueta.html --salida <carpeta> --cuadros ".cerrar" --desde detalle --tamano celular
```

Abre cada estado en PC, tableta y celular, los mide con `pixel-perfecto` y avisa si hay errores de JavaScript, si algo se pide a otro servidor o si un estado no está dibujado. Deja una **lámina por tamaño** con todos los estados juntos: es la forma más rápida de ver lo que no calza. `--cuadros` pulsa ese elemento y muestra cinco momentos de la animación; con `--desde` parte de otro estado, para ver cerrar o volver. Si copió el menú y la cabecera del proyecto, mida solo lo suyo con `--zona main`. Mientras corrige, use `--estados error` para revisar solo uno.

**Úsela también.** `uso.test.mjs` hace con Playwright la tarea completa de cada ejemplo: escribir mal, corregir, guardar, cerrar con Esc y volver al mismo lugar. Copie el caso que más se parezca y cámbielo para su maqueta. Encuentra lo que una captura no muestra, como un foco que se pierde al cerrar.

En las láminas aparece lo que ninguna medida ve. Estos casos salieron así al hacer la galería, todos con cero errores:

- Todas las filas de la primera pantalla en rojo: el aviso ya no avisaba.
- El buscador de 88 px en celular, con el botón de filtros solo en otra línea.
- Un contenedor lleno al 98,7 %: la diferencia, que era la idea, no se veía.
- Una línea de «ahora» que cruzaba los textos.
- El mismo horario escrito dos veces por una regla de CSS que no se aplicaba.

## 6. Póngale nota

De 1 a 5, con una razón por línea, como si la maqueta fuera de otro. Menos de 4 en algo, se corrige.

| Qué        | 2                                      | 4                                                      | 5                                                        |
| ---------- | -------------------------------------- | ------------------------------------------------------ | -------------------------------------------------------- |
| Respuesta  | Hay que leer varias partes y deducir   | La respuesta se ve primero                             | Se entiende con los ojos entrecerrados                   |
| Propia     | Con otro logo sirve igual              | La forma principal sale del dato                       | Alguien la describiría de memoria al día siguiente       |
| Calma      | Varias cosas piden atención            | Una manda y el resto acompaña                          | No queda nada por quitar                                 |
| Color      | Varios tonos compiten, o todo en gris  | Uno manda, otro avisa, y los neutros llevan su tono    | La paleta es propia del asunto y no sobra ni un valor    |
| Detalle    | Valores sueltos, bordes que no calzan  | La pasada de detalle de `color.md` sin pendientes      | Aguanta la captura al 200 % en todos sus estados         |
| Uso        | Se ve, pero la tarea no se puede hacer | La tarea principal se hace entera, también con teclado | El paso siguiente ya está propuesto                      |
| Casos      | Solo el caso bonito                    | Vacío, error, largo, enorme y solo consulta            | También lo que pasa a medias: se corta, se repite, choca |
| Celular    | PC apretado                            | Composición propia                                     | Se usa con una mano                                      |
| Movimiento | Adorna, o no hay                       | Explica de dónde vino cada cosa                        | Se nota solo si se quita                                 |
