---
name: pixel-perfecto
description: Criterios medibles, ejemplos y un medidor para que una pantalla quede precisa al píxel (escala, alineación, letra, color, estados). Úsela al maquetar, al llevar una maqueta a código o al revisar estilos, en cualquier proyecto.
---

# Pixel perfecto

La composición puede ser atrevida; la ejecución, exacta. Una pantalla se ve cuidada cuando cada medida se repite por una razón y nada queda «casi» alineado.

Si el proyecto tiene sus propios valores, mandan los suyos. Los de aquí son el punto de partida cuando no los hay.

## 1. Decida antes de dibujar

**Tres perillas, de 1 a 10.** Fíjelas con el encargo y escríbalas en la hoja de traspaso; evitan que cada pantalla salga con otro carácter.

| Perilla    | Bajo (1 a 3)                          | Alto (8 a 10)                        | Herramienta de trabajo | Página que presenta algo |
| ---------- | ------------------------------------- | ------------------------------------ | ---------------------- | ------------------------ |
| Densidad   | Aire de 32 a 96, un mensaje por vista | Filas de 32 a 40, espacios de 8 a 24 | 7 a 8                  | 2 a 4                    |
| Variación  | Rejilla pareja, sin sorpresas         | Asimetría y escalas extremas         | 3 a 5                  | 6 a 9                    |
| Movimiento | Solo cursor, foco y abrir o cerrar    | Coreografía entre escenas            | 2 a 4                  | 4 a 8                    |

**Cuando dos reglas chocan**, gana la de más arriba: 1) que se pueda leer y usar con teclado, 2) que se pueda tocar, 3) que nada quede tapado ni se salga, 4) jerarquía y letra, 5) movimiento, 6) adorno.

**Los valores.** Escriba estos valores como variables al inicio del CSS y no use otros. Si le falta uno, revise primero la composición.

| Qué      | Punto de partida                                                      | Tope                          |
| -------- | --------------------------------------------------------------------- | ----------------------------- |
| Espacio  | 4 · 8 · 12 · 16 · 24 · 32 · 48 (2 y 6 solo dentro de una pieza chica) | Un valor por relación         |
| Letra    | 12/16 · 14/20 · 16/24 · 20/24 · 28/32 (tamaño/interlínea)             | 5 tamaños, enteros            |
| Peso     | 400 texto · 500 etiqueta · 600 título y dato principal                | 3                             |
| Alto     | Control 36, y 44 en celular · fila 40, o 56 con dos líneas            | Un alto de control por tamaño |
| Radio    | 6 control · 12 ventana o panel flotante                               | 4                             |
| Color    | Tinta, gris de texto, línea, borde de control, una acción, una alerta | Un solo color de acción       |
| Sombra   | Ninguna en lo que está apoyado; una para lo que flota                 | 3                             |
| Duración | 120 cursor y foco · 200 aparecer · 320 viajar                         | 400 ms                        |

Medio píxel de letra (14,5) o pesos intermedios (550, 640) casi nunca se notan como decisión: se notan como descuido.

## 2. Reglas que se pueden medir

**Alineación**

- Cada zona tiene un borde izquierdo, y todo parte ahí: título, texto, tabla y botones. Dos bordes a 1, 2 o 3 px son siempre un error; o calzan o se separan 8 o más.
- El título de una columna parte donde parten sus datos. Los montos y su título terminan en el mismo borde derecho, con `font-variant-numeric: tabular-nums` y los mismos decimales.
- Los controles de una misma fila miden lo mismo de alto, incluido el borde.
- Compense a ojo solo al final y hasta 2 px: una flecha o un triángulo dentro de un círculo, o el lado del ícono en un botón. Deje escrito el motivo.

**Espacio**

- Lo que va junto está más cerca que lo que va aparte, y la diferencia es de al menos el doble: 4 entre etiqueta y dato, 16 entre datos, 24 entre grupos. Un título queda más cerca de lo que encabeza que de lo anterior.
- El espacio de afuera es igual o mayor que el de adentro.
- Separe primero con espacio, luego con una línea fina y solo al final con una caja. Nunca una caja dentro de otra.

**Jerarquía**

- Tres niveles de texto bastan: principal (tinta, 600), normal (tinta, 400) y de apoyo (gris). Si todo está en negrita, nada lo está.
- Para destacar algo, primero apague lo que compite. La etiqueta es más tenue que su dato.
- El menú y los marcos pesan menos que el contenido.

**Color**

- Texto 4,5:1 (3:1 desde 24 px, o desde 18,66 en negrita). Bordes de controles, íconos con significado y foco, 3:1.
- El color fuerte marca la acción principal o lo que pide algo. Un estado normal va en gris. Nunca el color como única señal.
- **La paleta es sofisticada siempre:** pocos tonos, apagados y con oficio fijo. Cómo armarla, repartirla y revisar el detalle está en `color.md`; léalo antes de elegir o repartir un color.
- Los grises llevan un poco del color de la marca o del fondo. Sobre un fondo de color, el texto de apoyo es un tono de ese fondo, no gris con transparencia.

**Forma**

- Curvas concéntricas: radio de adentro = radio de afuera − separación. Un panel de 12 con 4 de margen lleva piezas de 8. Si la separación iguala o supera el radio, las curvas son independientes.
- Un solo juego de íconos, mismo trazo, 16 junto a texto de 14 y 20 si van solos.
- Un borde o una sombra para lo mismo, no los dos compitiendo.

**Estados**

- Cada control dibuja: normal, cursor encima, foco, presionado, deshabilitado y cargando. Cada paso cambia algo visible, y el foco se distingue del cursor.
- Ningún estado mueve lo de al lado: reserve el lugar del ícono de carga y del error, y no engrose bordes ni letras al elegir.
- Cada lista dibuja: cargando, vacía, sin resultados, con error y llena. La vacía y la sin resultados dicen qué hacer; el error ofrece reintentar.
- Si una espera pasa de 300 ms, se nota: el control que la causó lo muestra, y lo que llega ocupa un lugar ya reservado.
- Zona de clic de 24 × 24 como mínimo, y 44 de alto en celular, aunque el dibujo sea más chico.

**Contenido**

- Pruebe el nombre más largo, el monto más grande, el dato que falta y una sola fila. Si un texto se corta, tiene que haber una forma de leerlo entero.
- Nada fijo tapa contenido: ni la cabecera, ni la barra de abajo, ni una columna fija. Si la tabla no cabe, esconda o junte columnas; la columna principal se ve siempre entera.
- Un aviso destacado que sale en la mayoría de las filas ya no avisa. Júntelo en un solo lugar o déjelo en gris.
- Texto corrido entre 65 y 75 caracteres por línea.
- La tableta vertical es donde más se rompe: tiene ancho de celular grande y tabla de PC. Mírela siempre.
- Celular no es PC angosto: en 390 una fila de tabla se arma de nuevo en dos líneas. En los campos, letra de 16 para que el teléfono no acerque la página.

## 3. Lo que delata una plantilla

Si aparece algo de esto sin una razón propia de la pantalla, cámbielo:

- Degradado morado o rosado, brillo de neón, vidrio esmerilado sobre fondos planos.
- Emojis como íconos, o íconos de juegos distintos.
- Fila de tarjetas con número gigante, ícono en un círculo de color y porcentaje inventado.
- Todo centrado, todo con la misma sombra, todo con la misma curva grande.
- Un color por categoría, o el mismo caso marcado con punto, barra y texto a la vez.
- Tarjetas que crecen al pasar el cursor.
- Portada con titular y dos botones en una herramienta que se usa todos los días.

## 4. Vea un ejemplo

`ejemplos/antes.html` y `ejemplos/despues.html` son la misma pantalla con el mismo contenido. Lea el CSS de ambas antes de su primera maqueta. Mire el oficio, no lo copie: el color, la letra y la composición son de cada proyecto. `referentes.md` dice qué aprender de productos conocidos y de dónde sale cada regla.

## 5. Mida

```
node <carpeta de esta skill>/medir.mjs maqueta.html --capturas <carpeta>
node <carpeta de esta skill>/medir.mjs maqueta.html --clic ".abrir-panel" --zona ".panel"
node <carpeta de esta skill>/medir.mjs "file:///ruta/completa/maqueta.html#error"
```

Sin opciones mide 1366 × 768, 768 × 1024 y 390 × 844. Si la aplicación pide entrar, pase `--sesion` con una sesión guardada de Playwright, de una cuenta de prueba, fuera del repositorio. Mida también cada panel o ventana abierta, y pase `--escala` si el proyecto usa otros espacios.

- **Debe corregirse:** se arregla hasta llegar a cero. Si un caso está bien como está, anótelo con su motivo.
- **Conviene:** se corrige o se justifica en una línea.

El medidor no ve los íconos ni los bordes con poco contraste, los márgenes, el texto sobre degradados ni los estados con el cursor encima. Tampoco dice si la pantalla es buena: cero errores es el piso.

## 6. Mire

Amplíe las capturas al 200 % y revise, en este orden:

1. **Ojos entrecerrados:** ¿lo que más pesa es lo más importante?
2. **Bordes:** siga con una regla el borde izquierdo de arriba abajo. ¿Cuántos hay?
3. **Ritmo:** ¿las separaciones iguales significan lo mismo?
4. **Esquinas e íconos:** curvas, trazos y centros.
5. **Quite una cosa:** una línea, un fondo, una negrita. Si no se pierde nada, sobraba.
