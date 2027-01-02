# Ficha del proyecto

Lo propio de este proyecto en una página. La leen los agentes de `.claude/agents/`, que son generales y no conocen el ERP. Si algo de aquí contradice a la pantalla real, avise antes de seguir.

## Qué es y quién lo usa

ERP de remuneraciones para empresas chilenas. Es una herramienta de trabajo diaria: compacta, sobria y trazable.

| Persona                      | Qué necesita                                                                 |
| ---------------------------- | ---------------------------------------------------------------------------- |
| Encargada de remuneraciones  | Cerrar el mes sin errores: movimientos, nómina, liquidaciones, pagos, envíos |
| Administradora de la empresa | Fichas y contratos al día, parámetros y permisos                             |
| Perfil de solo consulta      | Encontrar un dato o un documento sin poder cambiar nada                      |

## Tareas para probar el uso

1. Encontrar a una persona y saber su sueldo, su contrato y qué falta en su ficha.
2. Registrar un movimiento del mes y verlo reflejado en la nómina.
3. Calcular la nómina del mes, entender qué cambió y cerrarla.
4. Pagar los sueldos y saber quién falta.
5. Preparar Previred y el Libro de remuneraciones, y corregir lo que bloquea.
6. Saber qué vence esta semana.

## Cómo verlo

- Local: `npm run start` (base de pruebas; requiere `.env.staging`).
- Sin credenciales: la versión de `develop` desplegada, con la cuenta demo de solo consulta que usa `scripts/capturas.mjs`, o con «Usar demo» para una empresa ficticia propia. El repositorio es público, así que la dirección la entrega quien hace el encargo.
- Capturas: `ERP_CAPTURAS_URL=<dirección> node scripts/capturas.mjs /empleados /pagos`. Quedan en `tmp/capturas/`, en PC (1366 × 768), tableta (768 × 1024) y celular (390 × 844). En la nube agregue `ERP_CHROMIUM=/opt/pw-browsers/chromium`.
- Medidas: `node scripts/medir-pantalla.mjs /empleados`, con las mismas variables. Avisa de medidas con fracción de píxel, letras fuera de escala y desbordes.
- **Nunca** en producción: ver o imprimir una liquidación oficial ya deja un registro.

## Dónde está la verdad

| Tema                                       | Archivo                                                  |
| ------------------------------------------ | -------------------------------------------------------- |
| Reglas de diseño, fijas y preferidas       | `guias/diseno/reglas.md`                                 |
| Colores, letras, medidas                   | `guias/diseno/tokens.md`                                 |
| Componentes que ya existen                 | `guias/diseno/componentes.md`                            |
| Estructura de cada tipo de pantalla        | `guias/diseno/patrones-pantalla.md`                      |
| Problemas conocidos de los estilos comunes | `guias/diseno/mejoras-globales.md`                       |
| Código y capas                             | `guias/patrones-codigo.md`                               |
| Datos y permisos                           | `guias/consultas-supabase.md`                            |
| Seguridad y pruebas                        | `.claude/rules/seguridad.md`, `.claude/rules/testing.md` |

**Pantallas de referencia** (diseño aprobado): Empleados, Nóminas, Liquidaciones, Pagos y Vacaciones.

## Para maquetar

Lo que necesita una maqueta para parecer de este ERP, sin leer nada más:

- **Valores:** de `guias/diseno/tokens.md`, solo «Color», «Tipografía», «Espacio», «Medidas», «Radio», «Foco», «Elevación» y «Movimiento». Mandan sobre los de la skill `pixel-perfecto`.
- **Letra:** IBM Plex Sans, `public/fuentes/ibm-plex-sans-latin.woff2`. Va incrustada en el HTML (`base64`), para que la maqueta se vea igual en cualquier equipo.
- **Íconos:** los de Lucide, copiados como SVG desde `node_modules/lucide-angular`.
- **Medidor:** `--escala 0,1,2,4,6,8,10,12,16,24`, tanto en `medir.mjs` como en `recorrer.mjs`. `scripts/medir-pantalla.mjs` es para la app ya construida, no para maquetas.
- **Marco:** el menú lateral y la cabecera se dibujan como en la captura, con sus medidas; se maqueta lo de adentro. Los 18 y 28 px que el medidor avise ahí son del marco y están bien.
- **Referencia:** capturas de Empleados y Liquidaciones, más la pantalla actual.
- **Dónde queda:** `tmp/maquetas/<pantalla>/`, fuera de git. Quien hizo el encargo la entrega al dueño.

## Qué no se toca sin el OK del dueño

- Estilos comunes: `src/styles.css`, `src/styles/` y los componentes de `src/app/shared/components/ui/`.
- Cálculo de remuneraciones, permisos, migraciones y cualquier dato de producción.
- El menú lateral: se conservan sus opciones y su orden.
- Funciones que hoy existen: rediseñar no es quitar. Antes de cambiar una pantalla se anota todo lo que hace.

## Decisiones del dueño

- Trato de usted, textos cortos y con tildes. Nada de títulos gigantes ni colores neón.
- La paleta siempre es sofisticada y el detalle se cuida: pocos colores, apagados y con un solo oficio cada uno.
- Color principal verde petróleo y letra IBM Plex Sans, en seis tamaños (`guias/diseno/tokens.md`).
- En las tablas, el líquido y los montos principales llevan color de fondo; los íconos y los estados, no.
- El detalle va en un panel lateral, no en bloques apilados.
- Lo de mucha relevancia, como configurar la empresa, va en una ventana centrada y ordenada por grupos.
- Acciones de fila: solo íconos, siempre en el mismo lugar.
- Los íconos van solos, sin cuadro ni color de fondo.
- Las acciones van con ícono y texto en verde petróleo, sin fondo ni borde. Las de cabecera y la principal son sólidas, también con ícono.
- Los avisos y explicaciones van en un ícono de información que se lee al apretarlo, no en bloques de color.
- Los paneles y ventanas se cierran con una X, nunca con la palabra «Salir».
- El logo es la espiral: doce meses que crecen hasta la moneda del día de pago (`public/logo.svg` y `public/favicon.svg`). Su dorado, `#b8893f`, es solo del logo.
- El sello del ERP es el calendario de plazos: una línea con los próximos 35 días en Resumen, Vencimientos y Liquidaciones.
- Las medidas son exactas al píxel (`node scripts/medir-pantalla.mjs`).
- El mes se cambia con las flechas de la cabecera.
- Los listados se diseñan para miles de registros.
- Un dato no se repite encima de la grilla si ya está dentro.
- Una mejora solo vale si dice qué persona, en qué tarea y qué gana.

## Cómo comprobar un cambio

`npm run typecheck`, los specs del módulo, `npm run lint:texto` si cambió un texto y capturas en los tres tamaños si cambió algo visible.
