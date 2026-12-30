# Instrucciones para agentes

La documentación operativa del proyecto (`docs/`, `.cursor/`) es **local** y no forma parte del repositorio público.

Antes de cambiar código:

1. Leer [`PROYECTO.md`](PROYECTO.md): quién lo usa, pantallas de referencia, qué no se toca y decisiones del dueño.
2. Confirmar alcance con el usuario (pantalla/módulo concreto).
3. Preferir diff mínimo y patrones ya usados en el módulo tocado.
4. No commitear secretos (`.env`, `app-config.json` con claves, service role).
5. No tocar estilos globales ni SQL de producción sin pedirlo explícitamente.

`docs/codex/` y `.cursor/` (sistema «NOIA») describen un diseño anterior. Si contradicen a `PROYECTO.md` o a `guias/`, no se siguen.

## Cursor Cloud / entorno local

ERP remuneraciones Chile: Angular 21 standalone + Supabase alojado. No requiere base local ni Docker.

| Servicio | Comando | URL |
|----------|---------|-----|
| Dev server | `npm run start` | http://localhost:4200 |

- Config runtime: `public/app-config.json` (gitignored). Si no existe, copiar desde `public/app-config.example.json`.
- Typecheck: `npm run typecheck` (app y specs). `npx tsc --noEmit` a secas no revisa ningún archivo: el `tsconfig.json` raíz solo tiene `references`.
- Unit: `npx ng test --watch=false` · E2E/visual: según scripts `test:e2e:*` / `test:visual` del `package.json`
- Build dev: `npx ng build --configuration development` · prod: `npm run build` (pasa con advertencias de tamaño)
- Node.js 22+ (Angular 21). Desactivar analytics CLI: `npx ng analytics disable --global`

## Trabajo por backlog (ahorro de contexto)

- El backlog está en `docs/backlog.md`, que existe solo en el computador del dueño. En la nube no está: se trabaja con el pedido del hilo y la memoria del proyecto. Lee **solo el ítem pedido** y los archivos que indica. No leas los PDFs de `docs/` ni explores el repo completo.
- Los archivos de más de 1000 líneas (`form-empleado.ts`, `novedades-mensuales-container.ts`, `empleados.repository.ts`, `data-grid.component.ts`, `database.types.ts`) se leen por rangos (`grep -n` + offset), nunca enteros.
- Verifica de la forma más barata posible: `npm run typecheck` y luego `npx ng test --watch=false --include='**/<modulo>/**/*.spec.ts'`. La suite completa y el navegador, solo al cerrar el bloque. Si cambió algo visible, el cierre incluye mirar capturas en PC, tableta y celular (`scripts/capturas.mjs`).
- Al terminar, marca el ítem en `docs/backlog.md` si lo tienes y responde en 3 líneas (qué cambió, cómo se verificó, qué falta).

## Ramas y despliegues

| Rama | Base de datos | Despliegue |
|------|---------------|------------|
| `main` | Producción | Vercel Production (`erp-beta-bay.vercel.app`) |
| `develop` | Dev (`erp-staging`) | Vercel Preview de la rama `develop` (URL fija `…-git-develop-…`) |
| `demo` | Dev | Copia de `main` para la demo de clientes. La actualiza `actualizar-demo.yml`; nadie trabaja en ella |
| `fix/*`, `feat/*`, `chore/*` | Dev | Vercel Preview del PR |

- Toda rama de trabajo sale de **`develop`** y vuelve a `develop` por PR. La rama por defecto del repo es `main`: al abrir un PR, elegir **`develop` como base** (`gh pr create --base develop`).
- **Release:** PR `develop → main` cuando lo probado en dev está listo. `main` está protegida: solo recibe PRs.
- **Migraciones:** se aplican en dev al mergear a `develop` (`npm run db:dev -- <archivo>`) y en producción al hacer el release, con el OK explícito del usuario.
- En Vercel, las variables de **Preview** apuntan a dev (con `ERP_AMBIENTE=dev`, que activa la franja DEV) y las de **Production** a producción.
- El workflow de parámetros (`sync-parametros-v611`) tiene dos jobs. `generar` no usa secretos y se puede correr desde cualquier rama (`aplicar=false`). `aplicar` escribe en **producción** con `SUPABASE_DB_URL`, que vive en el Environment `produccion-db` y solo se entrega a `main`. La corrida programada usa `main` por ser la rama por defecto.

## Guías (versionadas en `guias/`)

Lee solo la guía del tema que vas a tocar.

- [Consultas a Supabase](guias/consultas-supabase.md): repository → service → container, errores, RLS y tests.
- [Patrones de código](guias/patrones-codigo.md): dónde va cada cosa, reglas C-1…C-19, escritura y pruebas.
- [Reglas de diseño](guias/diseno/reglas.md): obligatoria si tocas HTML, CSS o textos visibles. Enlaza tokens, componentes, patrones de pantalla y mejoras globales pendientes (estas no se tocan sin OK).
- [Crear una empresa](guias/crear-empresa.md): `npm run empresa:crear` y `empresa:verificar`, por qué no se hace desde la pantalla.
- [Demo para clientes](guias/demo-clientes.md): formulario, empresa ficticia de 14 días, límites y cómo se administra.

## Convenciones del repo

- Muchos archivos usan **CRLF**: al reemplazar texto con scripts, normaliza `\r\n` y restáuralo al escribir.
- En los specs que inyectan permisos, usa `provideErpPermisosStub({ soloConsulta? })` de `src/app/core/auth/testing/erp-permisos.stub.ts` (evita NG0201 por `SupabaseClient`).
- Para ocultar botones de escritura según el perfil, usa `*erpPuedeEscribir="'<modulo>'"`. La base valida igual con RLS (SEC-08).
- El rol y la empresa se leen solo de `app_metadata` (SEC-07). Nunca de `user_metadata`.
- **Ambientes:** `npm run start` usa **staging** (proyecto Supabase `erp-staging`, credenciales en `.env.staging`, fuera de git). `npm run start:prod` usa **producción** (`.env`). `npm run config:staging` / `config:prod` solo regeneran `public/app-config.json`.
  - En **staging** se puede guardar, confirmar y probar flujos completos. Usuarios de prueba: `admin@erp-staging.test` (admin_sistema) y `consulta@erp-staging.test` (consulta); las contraseñas las tiene el usuario.
  - En **producción**: no guardes, confirmes, emitas ni elimines nada. Ver o imprimir una liquidación oficial registra una emisión. Las consultas con psql van dentro de `begin read only; … rollback;`.
  - Al conectar a cualquier base con psql, no imprimas errores sin filtrar: pueden mostrar partes de la URL (contraseña).
- SQL desde la terminal: `npm run db:dev -- <archivo.sql>` (o `--sql "..."`) contra dev/staging; `npm run db:prod -- …` contra producción, **siempre en una transacción de solo lectura con rollback** (el pooler ignora PGOPTIONS, por eso no se usa). Ambos ocultan la URL en los errores. `start:dev` y `config:dev` son alias de staging.
- **Scripts y E2E que inician sesión o escriben** (smokes, seeds, fixtures, limpieza, Playwright): llaman a `cargarEntornoStaging()` de `scripts/lib/entorno-staging.mjs`, nunca a `dotenv` directo. Lee solo `.env.staging`, fija ahí también la conexión de `psql` y no corre si `app-config.json` apunta a otra base. Prueba: `node --test scripts/lib/entorno-staging.test.mjs`.
- **Producción, solo a propósito:** `npm run start:prod` / `config:prod` exigen `ERP_CONFIRMO_PROD=si`. La app muestra una franja **DEV** (azul) contra la base de pruebas y **PRODUCCIÓN** (roja) si se usa la base real desde localhost.
- **Clonar el repo no trae nada de producción:** sin `.env.staging` la app no arranca (copiar `.env.staging.example` y completar con credenciales de **dev**). Las credenciales de producción solo las tiene el dueño (`.env` local, secreto de GitHub y variables de Vercel).
- **Antes de commitear:** `npm run check:secretos` (o `-- --todo` para todo el repo) busca contraseñas en URLs, claves `sb_secret_`, JWT, tokens `sbp_` y el id del proyecto de producción.
- **Datos:** la base dev se clonó con datos ficticios. Si producción llega a tener trabajadores reales, no se copian tal cual a dev: se anonimizan (RUT, nombres, sueldos).
- Las migraciones se prueban primero en **staging** (`STAGING_DB_URL`) y se aplican en producción solo con el OK explícito del usuario.
- Los cambios de esquema van como migración en `supabase/migrations/`, y se aplican en producción solo con el OK explícito del usuario.
- CORS de las Edge Functions: `ERP_ALLOWED_ORIGIN` es una lista separada por comas. En producción `localhost` se rechaza siempre; en staging se acepta porque tiene `ERP_AMBIENTE=dev`. Prueba: `npm run test:edge`.
