# Color: una paleta sofisticada

Sofisticado es poco color, elegido y siempre con el mismo oficio. Si el proyecto ya tiene paleta, esa manda: aquí se aprende a repartirla, no a cambiarla.

## Arme la paleta

Doce valores con oficio fijo. Ninguno se usa para otra cosa y ninguno queda suelto en el CSS.

| Oficio                 | Claridad e intensidad (OKLCH)  | Dónde                            |
| ---------------------- | ------------------------------ | -------------------------------- |
| Fondo, suave, línea    | 0,99 · 0,97 · 0,90; hasta 0,01 | Casi toda la pantalla            |
| Borde, gris, tinta     | 0,60 · 0,45 · 0,24; 0,02       | Controles, texto de apoyo, texto |
| Acción y acción encima | 0,33 a 0,44; 0,02 a 0,09       | Botón principal, enlace, foco    |
| Medio y elegido        | 0,64 y 0,95, mismo tono        | Gráficos y fila elegida          |
| Señal y su texto       | 0,60 y 0,43; 0,09 a 0,11       | Lo que pide algo a la persona    |

- **Un tono manda y otro avisa.** El error usa un rojo ladrillo solo si la señal no lo cubre. Un cuarto color necesita un motivo escrito.
- **Los neutros llevan el tono de la acción.** Negro puro, `#333` o `#f5f5f5` se ven ajenos al resto.
- **Oscuro y apagado antes que brillante.** Intensidad bajo 0,12 en lo grande y nunca sobre 0,18.
- **Misma claridad para colores del mismo rango.** Si uno salta más que su vecino, parece más importante.
- **El tono sale del asunto o de la marca**, no de la costumbre. Morado eléctrico, azul de plantilla y crema con terracota son lo primero que sale: elíjalos solo con una razón.

`ejemplos/paletas.html` trae seis completas sobre la misma pantalla, con los contrastes resueltos: musgo y terracota, tinta y cobre, ciruela y oliva, arcilla y azul humo, grafito y mostaza, pino y vino.

## Repártala

- De cada 100 partes, unas 90 son neutras, hasta 8 de la acción y sus tonos, y 1 o 2 de señal.
- **Un caso se marca una sola vez:** el punto, la barra o el texto, no los tres. El motivo se escribe en tinta; la marca ya lo señaló.
- Un título no lleva una palabra en color si el color ya está en lo que nombra.
- Dos cantidades opuestas se distinguen por posición y signo; el color acompaña con dos tonos del mismo color. Rojo y verde solo si uno es malo de verdad: un descuento legal no es un error.
- En un gráfico, gris para el conjunto y color para el caso. Las líneas que unen van en neutro.
- Un fondo de color pide que lo de adentro se calle: texto en tinta y sin otra marca.
- Sombras y velos toman el tono de la tinta, no negro.

## Cuide el detalle

Última pasada, con la captura al 200 %:

1. Cada borde, ícono, punto y línea usa un valor de la paleta. Dos casi iguales son un descuido: deje uno.
2. Ícono y texto de un mismo botón tienen el mismo color; los íconos sueltos, todos el mismo gris.
3. Cursor encima, presionado, foco, elegido y deshabilitado se distinguen entre sí y son del mismo tono.
4. Las líneas se ven apenas, y pesan igual las que dicen lo mismo.
5. Nada roza un borde: entre una franja de color y el texto que sigue hay al menos 12 px.
6. También los casos raros (vacío, error, cargando, celular) usan la misma paleta.
7. Entrecierre los ojos: lo primero que se ve es la respuesta. En gris, se sigue entendiendo.

`medir.mjs` avisa si compiten más de tres colores, si uno es estridente, si hay grises sin tono, colores casi iguales o demasiado texto pintado. No sabe si la paleta es bonita: eso se mira.
