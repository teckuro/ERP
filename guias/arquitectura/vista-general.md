# Vista general

ERP de remuneraciones para Chile: nóminas mensuales, liquidaciones, Previred y Libro de Remuneraciones Electrónico (LRE).
Frontend Angular que habla directo con un proyecto Supabase alojado (no hay servidor propio).

## Stack

| Capa | Tecnología | Dónde se ve |
|------|-----------|-------------|
| Framework | Angular 21, componentes standalone, signals | `package.json`, `src/app/app.config.ts` |
| Lenguaje | TypeScript 5.9 | `tsconfig.json` |
| Estilos | Tailwind 4 + CSS propio con variables | `src/styles/`, `src/styles.css` |
| Iconos | `lucide-angular` (registrados con `LucideAngularModule.pick`) | `src/app/app.config.ts` |
| Posicionamiento flotante | `@floating-ui/dom` | `shared/components/ui/tooltip/` |
| Datos y auth | `@supabase/supabase-js` (Postgres + RLS + RPC + Auth) | `core/services/supabase.service.ts` |
| Funciones servidor | Supabase Edge Functions (Deno) | `supabase/functions/` |
| Tests unitarios | Vitest + jsdom (`ng test`) | `*.spec.ts` junto a cada archivo |
| Tests e2e / visuales | Playwright | `tests/`, `playwright.config.ts` |
| Hosting | Vercel + `@vercel/analytics` | `vercel.json`, `config/vercel-analytics.ts` |

Locale fijo: `LOCALE_ID = 'es-CL'` y `DEFAULT_CURRENCY_CODE = 'CLP'` (`app.config.ts`).

## Estructura de `src/app/`

```
src/app/
├── config/     Config runtime (app-config.json), pantalla de error de arranque, analytics
├── core/       Transversal: auth, guards, permisos, cliente Supabase, servicios globales, tipos de BD
├── layout/     Shell: header, sidebar, configuración de navegación, contexto de página
├── pages/      Páginas finas: cada una monta el container de un feature
├── shared/     Biblioteca UI (`components/ui`) y hoja de liquidación imprimible
└── features/   Módulos de negocio (uno por carpeta)
```

### Anatomía de un feature

No todos los módulos usan todas las carpetas; esta es la lista completa que aparece en el repo:

| Carpeta | Contenido |
|---------|-----------|
| `containers/` | Componentes con estado (signals) que llaman a services. Un container por pantalla. |
| `components/` | Componentes de presentación: reciben `input()` y emiten `output()`. |
| `data-access/` | Repositorios (`*.repository.ts`): única capa que consulta Supabase. Mappers fila ↔ modelo. |
| `services/` | API del módulo para los containers; delegan o combinan repositorios. |
| `facade/` | Orquestadores y facades de presentación: coordinan services y guardan el estado compartido del módulo (p. ej. `licencias-medicas-novedades.orquestador.ts`, `parametros-workspace.orquestador.ts`). |
| `store/` | Reservada: en `empleados` y `parametros-generales` solo contiene `.gitkeep`. |
| `rules/` | Funciones puras con la lógica de negocio (`*.rules.ts`). Sin Angular ni red. |
| `models/` | Tipos del dominio. |
| `mappers/`, `presenters/` | Transformaciones para vistas (formato, etiquetas, agrupaciones). |
| `utils/`, `catalogs/`, `testing/` | Utilidades, catálogos estáticos y helpers de test. |

## Módulos

| Feature | Ruta | Permiso (`crearModuloPermisoGuard`) | Qué hace |
|---------|------|------|----------|
| `resumen` | `/` | (solo sesión) | Dashboard inicial |
| `empleados` | `/empleados`, `/empleados/nuevo`, `/empleados/:id` | `empleados` (`nuevo` exige `editar`) | Listado, alta y ficha de trabajadores |
| `nomina-mensual` | `/remuneraciones/nominas`, `/remuneraciones/novedades-mensuales` | `nominas`, `movimientos` | Administrador de nóminas (bandeja) y novedades del mes |
| `nomina-mensual/generador` | `/remuneraciones/nominas/:nominaPeriodoId` | `nominas` | Generador de una nómina: pasos dotación → movimientos → parámetros → cálculo → cierre |
| `haberes-descuentos` | `/remuneraciones/haberes-descuentos`, `/remuneraciones/conceptos` | `movimientos`, `conceptos` | Catálogo de conceptos y asignaciones |
| `movimientos-variables` | (redirige a novedades-mensuales) | — | Diálogos de alta/anulación de movimientos usados por otros módulos |
| `liquidaciones-oficiales` | `/remuneraciones/liquidaciones` (`/:id` abre esa liquidación) | `liquidaciones` | Autorizar, registrar pagos, imprimir, versiones e historial |
| `declaraciones` | `/remuneraciones/declaraciones?pestana=lre\|previred` | `liquidaciones` | Pantalla única de Previred y Libro de remuneraciones: corregir, descargar y registrar el envío |
| `previred` | `/remuneraciones/previred` (redirige a declaraciones) | `liquidaciones` | Reglas y archivo de Previred |
| `lre` | `/remuneraciones/lre` (redirige a declaraciones) | `liquidaciones` | Reglas y archivo del Libro de Remuneraciones Electrónico |
| `remuneraciones-salidas` | — | — | Nóminas que se pueden declarar y registro de descargas y envíos |
| `licencias-medicas` | `/licencias-medicas` | `licencias` | Revisión de licencias y vínculo con la nómina |
| `parametros-generales` | `/parametros` | `parametros` | Parámetros legales por período (AFP, salud, tramos, topes…) |
| `empresas` | `/empresas`, `/empresas/:id` | `empresas` | Ficha de empresa |
| `administracion` | `/administracion` | `adminSistemaGuard` | Usuarios, perfiles de acceso, documento de liquidación |
| `asistente-preguntor` | `/preguntor` | (solo sesión) | Asistente de preguntas vía Edge Function |

Las rutas antiguas (`/liquidaciones`, `/proceso-remuneraciones`, `/movimientos-variables`, etc.) redirigen a `/remuneraciones/*` (`app.routes.ts`).

## Tamaño relativo (líneas sin specs)

`nomina-mensual` (~45,5 k, de ellas ~11,5 k en `generador/`) y `empleados` (~20 k) concentran más de la mitad del código.
Le sigue `parametros-generales` (~8,5 k).

## Seguir leyendo

- [Capas y arranque](capas.md)
- [Dependencias entre módulos](dependencias.md)
- [Flujo de datos y seguridad](flujo-datos.md)
- [Consultas a Supabase](../consultas-supabase.md)
