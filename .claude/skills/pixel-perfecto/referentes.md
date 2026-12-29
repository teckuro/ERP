# Referentes

Qué aprender de cada uno. No se copia su aspecto: se copia la decisión. Consultados en diciembre de 2026.

| Referente                                                                                      | Qué hace bien                                                                                                                                                          | Cómo se aplica                                                                            |
| ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| [Linear, rediseño](https://linear.app/now/how-we-redesigned-the-linear-ui)                     | Alineó etiquetas, íconos y botones de la barra lateral y las pestañas, y redujo el tema a tres datos: base, acento y contraste.                                        | Pocas variables que generan el resto. Alinear también lo chico.                           |
| [Linear, ajuste posterior](https://linear.app/now/behind-the-latest-design-refresh)            | Bajó el tono del menú, suavizó líneas y usó menos íconos y más chicos. «La estructura se siente, no se ve».                                                            | Apagar el marco antes de encender el contenido.                                           |
| [Carbon, tablas](https://carbondesignsystem.com/components/data-table/style)                   | Altos de fila fijos: 24, 32, 40, 48 y 64. El encabezado mide lo mismo que la fila, con 16 a cada lado de la celda. Letra de 14, 600 en el encabezado y 400 en la fila. | Elegir un alto y respetarlo; 64 solo si hay dos líneas.                                   |
| [Atlassian, espacio](https://atlassian.design/foundations/spacing)                             | Tres rangos: 0 a 8 dentro de una pieza, 12 a 24 entre piezas, 32 a 80 entre zonas.                                                                                     | El tamaño del espacio dice qué tan relacionadas están dos cosas.                          |
| [Atlassian, letra](https://atlassian.design/foundations/typography)                            | Tamaño e interlínea van en pareja, en múltiplos de 4: 12/16, 14/20, 16/24, 20/24, 24/28.                                                                               | Los bloques de texto calzan con la escala de espacio.                                     |
| [Vercel, interfaz web](https://github.com/vercel-labs/web-interface-guidelines)                | Todo se alinea con algo a propósito; el ajuste a ojo es de 1 px. Curvas concéntricas, más contraste al interactuar, nada de `transition: all`.                         | Es casi una lista de control: varias de sus reglas las mide `medir.mjs`.                  |
| [Refactoring UI, resumen](https://rjseymour66.github.io/webdev/refactoring-ui/)                | Jerarquía con peso y color antes que con tamaño; partir con espacio de más y quitar.                                                                                   | Dos o tres pesos resuelven casi todo.                                                     |
| [Josh Comeau, perfección al píxel](https://joshwcomeau.com/css/pixel-perfection/)              | Medir hasta la letra y no hasta su caja, y comparar maqueta y resultado lado a lado.                                                                                   | `medir.mjs` mide las letras. La meta es ser fiel y coherente, no idéntico en cada equipo. |
| [WCAG 2.2, zona de clic](https://www.w3.org/WAI/WCAG22/understanding/target-size-minimum.html) | 24 × 24, o un círculo de 24 libre alrededor del centro.                                                                                                                | Así lo calcula `medir.mjs`.                                                               |

## UI UX Pro Max

[nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill), licencia MIT. Es un catálogo de estilos, paletas y letras con un buscador en Python. Se leyeron su guía actual y el código del paquete `uipro-cli` 2.2.3: solo lee sus tablas y, si se le pide, escribe archivos; no usa la red.

- **Se tomó, con redacción propia:** las tres perillas, el orden cuando dos reglas chocan, lo que delata una plantilla, el largo de línea, los estados de espera y vacío, y revisar varios anchos.
- **No se tomó:** el generador de diseño. Elige por palabras sueltas: con «payroll dashboard internal tool», esa versión propuso una portada con llamado a la acción, fondo casi negro y letra de programación. Tampoco sus letras remotas, animar cifras ni abreviar montos.

Los topes de la guía (cinco tamaños de letra, tres pesos, cuatro radios) son criterio propio, no una norma.

## Recetas

**Centrar un texto por sus letras y no por su caja.** Es una mejora: el navegador que no la conoce la ignora. Va en el elemento que tiene el texto.

```css
.etiqueta {
  text-box: trim-both cap alphabetic;
}
```

**Ícono chico con zona de clic grande**, sin cambiar el dibujo ni mover nada:

```css
.icono {
  position: relative;
  width: 20px;
  height: 20px;
}
.icono::after {
  content: '';
  position: absolute;
  inset: -12px;
} /* 44 × 44 */
```

Revise que dos zonas vecinas no se monten. El medidor ve la caja del botón, no esta ampliación.

**Elegir sin que nada se mueva:**

```css
/* Mal: el borde nuevo empuja el contenido 2 px. */
.fila.elegida {
  border-left: 2px solid var(--accion);
}
/* Bien: se dibuja encima. */
.fila.elegida {
  box-shadow: inset 2px 0 0 var(--accion);
}
```

**Curvas concéntricas que se calculan solas:**

```css
.menu {
  --radio: 12px;
  --margen: 4px;
  padding: var(--margen);
  border-radius: var(--radio);
}
.menu > * {
  border-radius: calc(var(--radio) - var(--margen));
}
```
