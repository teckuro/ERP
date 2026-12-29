# UI UX Pro Max: qué se tomó

Contraste entre estas guías y el catálogo **UI UX Pro Max**, para saber de dónde sale cada regla y por qué no se copió todo.

| | |
|---|---|
| Repositorio | [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) |
| Versión leída | `968fb3156775cd86f2b2be8652fa25971b9ecacd` (28-11-2026) |
| Licencia | MIT |
| Leído | `quick-reference.md`, `pro-rules.md`, `ux-guidelines.csv`, `stacks/angular.csv`, y las referencias de tokens y estados de `design-system` |
| Instalado | No. Es un catálogo general (web, móvil, landing). Si algún día se instala, estas guías tienen prioridad. |

El 29-12-2026 se volvió a revisar para el agente `maquetador`. Lo que sirve en cualquier proyecto quedó en `.claude/skills/pixel-perfecto/`; en este ERP, lo de abajo y las [reglas](reglas.md) mandan sobre esa skill.

Las reglas están redactadas para este ERP; no son una traducción literal.

## Adoptado

| Tema del catálogo | Aquí |
|-------------------|------|
| Prioridad por gravedad | Niveles B, C y S; orden del checklist |
| Foco en diálogos, visible y no tapado | A-6, A-7, A-10 |
| Objetivo de 24 px, alternativa al arrastre (WCAG 2.2) | A-9, A-14 |
| Contraste de controles e íconos | A-12 |
| Anuncios con contexto | A-11 |
| Validación no prematura, error que se limpia, resumen de errores | F-1, F-2, F-4 |
| Guardar no se deshabilita de antemano | F-3 (cambia la regla anterior I-7) |
| Conservar lo escrito, errores persistentes, formatos tolerantes, pegar | F-5, F-6, F-7 |
| No repetir datos | F-8 |
| Guardia de cambios sin guardar | F-13 |
| URL propia, estado al volver, modal no es navegación | N-1, N-2, N-3 |
| Movimiento con propósito, reducido y cancelable | M-1 a M-6 |
| Recorte de textos, textos largos, cifras tabulares | D-1, D-2, D-3 |
| Gráficos: tipo, alternativa en tabla, no solo color | D-5 a D-8 |
| Semántica de badge y chip | V-16 |
| Matriz de estados | [Estados de un control](componentes.md#estados-de-un-control) |
| Angular: formularios tipados, `toSignal`, `@defer`, carga diferida | C-15 a C-18 de [Patrones de código](../patrones-codigo.md#reglas) |

## Adaptado

| El catálogo dice | Aquí | Por qué |
|------------------|------|---------|
| Texto de 16 px en móvil | 12 px como mínimo | ERP denso de escritorio. A cambio: contraste (A-1), zoom de 200 % (R-2) y tamaño base en porcentaje (G-12). En iPhone, un campo de menos de 16 px provoca zoom al enfocarlo. |
| Objetivos táctiles de 44–48 | 24 px | 44–48 es de iOS y Android; en web el mínimo AA es 24 px. |
| Diseñar primero para móvil | Primero 1366 px | El CSS usa `max-width` y el uso es de oficina. |
| Breakpoints 375 / 768 / 1024 / 1440 | 1024 / 760 / 640 | Son los más usados en el código. |
| Espacios múltiplos de 4 u 8 | 2, 4, 6, 8, 10, 12, 16, 24 | 6 y 10 px están entre los más usados; la densidad los necesita. |
| Virtualizar desde 50 filas | Paginar en el servidor desde 200 | `app-data-grid` ya muestra de 10 a 100 por página. |
| Avisos que se cierran a los 3–5 s | F-6 | Un aviso que desaparece se pierde. No se agrega un sistema de toasts sin acordarlo. |
| Deshacer las acciones destructivas | Confirmar (I-4) | Tienen efecto legal y auditoría; deshacer exige una RPC por cada una. |
| Escala de z-index de 0 a 1000 | La escala [vigente](tokens.md#capas-z-index) | Cambiarla toca todos los compartidos a la vez. |
| Tokens primitivo → semántico → componente | Global → módulo → uso | Misma idea sin tocar estilos globales. G-11 completa el nivel semántico. |

## Descartado

| El catálogo propone | Por qué no |
|---------------------|------------|
| Estilos de catálogo (glassmorphism, bento, neón) y modo oscuro para finanzas | Contradicen la idea base, V-6 y V-10. |
| Animar cifras, escalar al presionar, entradas escalonadas, parallax | M-1 y M-7: en remuneraciones la cifra debe ser estable y legible. |
| Abreviar números (1,2 K) | El monto exacto es el dato. |
| Fechas relativas («hace 2 horas») como formato principal | La fecha exacta tiene valor legal. Pueden ir como complemento. |
| Fuentes de Google | Se usa IBM Plex Sans, guardada en `public/fuentes`, sin dependencia externa. |
| Angular Material, NgRx, Spectator, SSR, `NgOptimizedImage` | No están en el proyecto ni resuelven un problema actual. |
| `jasmine.createSpyObj` | El proyecto usa Vitest. |
| Ambientes con `fileReplacements` | Aquí la configuración es runtime (`app-config.json`). |
| Dividir si el template pasa de 50 líneas | Poco realista en pantallas densas; rige C-13. |
| Gestos, háptica, áreas seguras, barras inferiores, mapas, visionOS | No aplican. |
