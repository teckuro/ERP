@AGENTS.md
@PROYECTO.md

# ERP de remuneraciones (Chile): guía para Claude Code

Maneja datos personales y de remuneraciones: la seguridad y la exactitud de los cálculos están por sobre la velocidad.

`AGENTS.md` (importado arriba) manda en ramas, ambientes, producción y backlog. `PROYECTO.md` dice qué es, quién lo usa y qué decidió el dueño. Este archivo agrega el stack, los comandos y el flujo de trabajo. Las reglas por tema están en `.claude/rules/` y las guías largas en `guias/`.

## Stack

| Pieza                                                       | Versión                                                                              |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Angular (standalone, signals, zoneless: sin zone.js)        | 21.2 (`@angular/*` ^21.2.18)                                                         |
| TypeScript                                                  | 5.9 (`strict`, `strictTemplates`, `noImplicitReturns`)                               |
| Node.js                                                     | 22+ (probado con 24.14)                                                              |
| Supabase: Postgres + RLS + RPC, Auth, Edge Functions (Deno) | supabase-js ^2.103, CLI ^2.91                                                        |
| Estilos                                                     | Tailwind CSS 4.2 + tokens propios (`src/styles/`), íconos `lucide-angular`           |
| Pruebas unitarias                                           | Vitest 4 vía `ng test` (`@angular/build:unit-test`)                                  |
| E2E y visuales                                              | Playwright 1.59+ (contra staging)                                                    |
| Formato                                                     | Prettier 3 (`.prettierrc`: 100 columnas, comillas simples, parser `angular` en HTML) |
| Despliegue                                                  | Vercel (`main` → producción, `develop` → preview)                                    |

No hay backend PHP/Laravel ni ESLint en este repo.

## Comandos

| Para                          | Comando                                                                                                                                                                    |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Desarrollo (base de staging)  | `npm run start` → http://localhost:4200                                                                                                                                    |
| Tipos (app y specs)           | `npm run typecheck`                                                                                                                                                        |
| Pruebas de un módulo          | `npx ng test --watch=false --include='**/<modulo>/**/*.spec.ts'`                                                                                                           |
| Todas las unitarias           | `npx ng test --watch=false`                                                                                                                                                |
| Higiene de textos visibles    | `npm run lint:texto`                                                                                                                                                       |
| Reglas de nómina              | `npm run lint:nomina-rules`                                                                                                                                                |
| Formato de lo tocado          | `npx prettier --check --end-of-line auto <archivos>` (sin `--end-of-line auto`, todo archivo CRLF sale como error)                                                         |
| Secretos antes de commitear   | `npm run check:secretos` (`-- --todo` para todo el repo)                                                                                                                   |
| Dependencias                  | `npm audit` y `npm audit --omit=dev`                                                                                                                                       |
| Build desarrollo / producción | `npx ng build --configuration development` / `npm run build` (hoy pasa con una advertencia de tamaño ya existente: el CSS de data-grid) |
| E2E (escriben en staging)     | `npm run test:e2e:<modulo>`, `npm run test:gate:<modulo>`                                                                                                                  |

`npm test` a secas queda en modo watch: usar `npx ng test --watch=false`.

## Estructura

```
src/
  app/
    core/        sesión, permisos (auth/), empresa y período activos, errores, database.types.ts
    shared/      componentes UI (components/ui), dominio y pipes sin feature
    features/<modulo>/
      data-access/  *.repository.ts (único lugar con injectSupabase)
      services/     *.service.ts
      containers/   *-container.ts (estado con signals)
      components/   *.component.ts (solo reciben y emiten)
      rules/        *.rules.ts (lógica pura + spec)
      mappers/ presenters/ models/ facade/ utils/
    layout/ pages/ config/
  servidor/      motor de cálculo de nómina que también corre en la Edge Function
  styles/        tokens y Tailwind (globales: no tocar sin OK)
supabase/
  migrations/    esquema, RLS y RPC (AAAAMMDDHHMMSS_*.sql)
  functions/     Edge Functions (Deno) + _shared/ (cors, rate-limit)
scripts/         utilidades Node: config, db:dev/db:prod, seeds, smokes, chequeos
tests/           E2E y visuales de Playwright
guias/           documentación versionada (arquitectura, código, diseño)
```

## Convenciones

- Código y nombres del dominio en español (`cargarEmpleados`); sufijos técnicos en inglés (`Container`, `Service`); archivos en kebab-case.
- Dónde va cada cosa y reglas C-1…C-19: `guias/patrones-codigo.md`. Acceso a datos: `guias/consultas-supabase.md`. UI: `guias/diseno/reglas.md`.
- Textos visibles en español de Chile, tratando de usted.
- Muchos archivos son CRLF: no cambiar finales de línea. El hook de formato solo formatea archivos nuevos o que ya cumplían Prettier, para no inflar diffs.

## Flujo de trabajo

1. **Entender antes de tocar.** Confirmar el alcance (pantalla o módulo concreto). Leer solo los archivos necesarios; los de más de 1000 líneas, por rangos.
2. **Plan antes de cambios grandes.** Si el cambio toca más de un módulo, el esquema, permisos o cálculos de remuneraciones, proponer un plan corto y esperar el OK.
3. **Cambios pequeños** y con el patrón que ya usa el módulo. Nada de refactors ni reformateos fuera del alcance.
4. **Pruebas con cada cambio de lógica**, incluidos casos de error y permisos (`.claude/rules/testing.md`).
5. **Antes de dar algo por terminado:** `npm run typecheck`, los specs del módulo `npm run lint:texto` si cambió texto visible y capturas en los tres tamaños si cambió algo visual. Informar qué se corrió y el resultado real.
6. **Secretos:** nunca leer, mostrar ni editar `.env*` reales, llaves, certificados ni credenciales (los bloquean `permissions.deny` y un hook). Las plantillas `*.example` sí.
7. **Pedir confirmación antes de:** aplicar migraciones o scripts que escriben en una base (`db:*`, `apply:*`, `seed:*`, `repair:*`), hacer commit o push, e instalar, actualizar o quitar dependencias. `.claude/settings.json` ya pide confirmación para esos comandos; igual se anuncian antes.
8. **Producción:** solo lectura, y solo si el usuario lo pide (ver `AGENTS.md`).

## Configuración de Claude Code en este repo

- `.claude/settings.json`: permisos (deny/ask/allow para Bash y PowerShell), bypass deshabilitado y hooks. Ajustes personales en `.claude/settings.local.json` (no se versiona).
- `.claude/hooks/proteger-archivos.mjs`: bloquea secretos y archivos protegidos (lockfiles, `.git`, `node_modules`, `vendor`, config generada).
- `.claude/hooks/formatear.mjs`: Prettier tras editar, solo en archivos nuevos o ya formateados.
- `.claude/agents/`: `maquetador`, `disenador-portafolios`, `constructor-interfaz`, `revisor-css`, `revisor-uso` y `revisor-codigo`. La skill `equipo-interfaz` dice cómo repartirles el trabajo, y `galeria-maquetas` trae los ejemplos, la base y el revisor del maquetador. Son generales: no nombran el ERP y toman lo propio de `PROYECTO.md`. Un dato del ERP va en la ficha o en `guias/`, nunca en el agente.
- En las sesiones en la nube, los permisos y hooks de `settings.json` no se aplican: las reglas de secretos y de confirmación se cumplen igual, por disciplina.
- `.claude/rules/`: `seguridad.md` y `testing.md` siempre; `angular.md`, `ux-ui.md` y `backend-supabase.md` según la ruta del archivo.
