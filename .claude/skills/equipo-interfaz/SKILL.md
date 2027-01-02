---
name: equipo-interfaz
description: Reparte un trabajo de interfaz entre agentes con poco contexto cada uno (maquetador, constructor, revisores). Úsela para rediseñar una pantalla, crear una nueva o revisar una existente con más de un agente.
---

# Equipo de interfaz

Quien coordina reparte y decide; no maqueta, no programa y no revisa. Cada agente hace una sola cosa, recibe solo lo que necesita y deja su resultado en archivos.

## Quién hace qué

| Agente                 | Recibe                                           | Entrega                                | No lee                        |
| ---------------------- | ------------------------------------------------ | -------------------------------------- | ----------------------------- |
| `revisor-uso`          | Tareas y dirección de la app                     | Dónde se traba la persona              | Código, guías, otros informes |
| `maquetador`           | Persona, contenido, acciones, capturas y valores | Maqueta que se usa, láminas y traspaso | Código y guías                |
| `constructor-interfaz` | Maqueta aprobada o un hallazgo, y la pantalla    | Código funcionando y capturas          | Otras pantallas               |
| `revisor-css`          | Rutas de la pantalla y dos de referencia         | Diferencias medidas                    | Lógica y datos                |
| `revisor-codigo`       | El cambio (`git diff`)                           | Errores demostrados                    | Maqueta y estilos             |

Para un portafolio o una página de presentación, el lugar del `maquetador` lo toma `disenador-portafolios`: recibe a quién se presenta, a quién convencer y el sitio actual, y entrega una maqueta que funciona, probada con clics.

## Según el pedido

- **Pantalla nueva o rediseño:** `revisor-uso` (si ya existe) → `maquetador` → **OK del dueño** → `constructor-interfaz` → `revisor-css` y `revisor-codigo` a la vez.
- **Arreglo visual puntual:** `constructor-interfaz` → `revisor-css`.
- **«¿Qué está mal aquí?»:** los tres revisores a la vez. Si dos coinciden por caminos distintos, va primero.

No use todo el equipo para algo chico. Una pantalla por encargo: si son tres, son tres encargos.

## El encargo

Preciso y corto. Lo que no se dice, el agente lo sale a buscar, y ahí se gasta el contexto.

```
Pantalla: <ruta y nombre>
Persona y tarea: <quién, para qué>
Volumen: <cuántos registros habrá de verdad>
Qué hacer: <una sola cosa>
Hoy tiene: <para rediseños: todo lo que la pantalla hace, también lo plegado: filtros, menús, columnas>
Qué es raro: <cuándo un dato pide atención y cuántos casos hay en un mes normal>
Lea solo: <archivos o secciones exactas, con rangos si son largos>
Valores: <sección con letra, colores y medidas del proyecto; para maquetador y revisor-css. Se omite si PROYECTO.md trae «Para maquetar»>
No toque: <límites>
Deje el resultado en: <carpeta>
Listo cuando: <cómo se comprueba>
```

- Pase rutas, no contenido pegado. Un agente le pasa el trabajo a otro con archivos, no con un resumen de la conversación.
- Dé a cada uno lo suyo. Al constructor no le sirve el informe completo de uso: déle el hallazgo que resuelve.
- No le cuente a un revisor qué espera encontrar.
- Si un agente vuelve con una duda, mejore el encargo; no agregue más lectura.

## Al recibir

Una maqueta llega con el resultado de `pixel-perfecto`; si trae algo en «Debe corregirse» sin motivo, devuélvala. Abra las capturas y compruebe los hallazgos graves antes de informarlos. Junte los que tienen la misma causa. Al dueño le llega un solo mensaje: qué se ve distinto, qué debe decidir y qué falta probar.
