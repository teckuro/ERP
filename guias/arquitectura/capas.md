# Capas y arranque

## Arranque

`src/main.ts` no arranca Angular de inmediato: primero carga la configuración runtime.

```mermaid
flowchart TD
  A[main.ts] --> B["loadRuntimeConfig()<br/>fetch /app-config.json"]
  B --> C{"¿getConfigLoadError()?"}
  C -- sí --> D["renderConfigErrorScreen()<br/>pantalla HTML sin Angular"]
  C -- no --> E["initVercelAnalytics()"]
  E --> F["bootstrapApplication(App, appConfig)"]
  F --> G["SUPABASE_CLIENT<br/>createSupabaseClient()"]
```

- `public/app-config.json` lo genera `scripts/generate-app-config.mjs` desde `.env.staging` o `.env` (ver `npm run start` / `start:prod`).
- `validarAppConfig()` (`config/runtime-config.ts`) rechaza URLs de ejemplo, claves `sb_secret_` y claves anon incompletas **antes** de crear el cliente.
- El campo `ambiente` (`'dev' | 'prod'`) controla la franja DEV / PRODUCCIÓN del shell.

### Cliente Supabase

```ts
// core/services/supabase.service.ts
export const SUPABASE_CLIENT = new InjectionToken<SupabaseClient<Database>>('SupabaseClient');

export function createSupabaseClient(): SupabaseClient<Database> {
  const config = getAppConfig();
  return createClient<Database>(config.supabaseUrl, config.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: 'angular-erp-auth' },
  });
}

export function injectSupabase(): SupabaseClient<Database> {
  return inject(SUPABASE_CLIENT);
}
```

El cliente está tipado con `Database` (`core/models/database.types.ts`, generado con `npm run types:supabase`).

## Capas de la aplicación

```mermaid
flowchart TB
  subgraph Navegador
    R[Router<br/>app.routes.ts] --> S[LayoutShellComponent]
    S --> P[pages/*.page.ts]
    P --> C[Container<br/>features/*/containers]
    C --> CP[Components<br/>features/*/components]
    C --> UI[shared/components/ui]
    CP --> UI
    C --> SV[Service / Facade]
    SV --> RU[rules/*.rules.ts<br/>funciones puras]
    SV --> RP[Repository<br/>data-access]
    C --> CORE[core: Auth, permisos,<br/>EmpresaActiva, PeriodoActivo]
  end
  RP -->|supabase-js| SB[(Supabase<br/>Postgres + RLS + RPC)]
  CORE -->|supabase-js| SB
  CORE -->|functions.invoke| EF[Edge Functions]
```

| Capa | Regla |
|------|-------|
| Page | Solo monta el container y fija el `:host` a altura completa. Ej.: `pages/licencias-medicas.page.ts`. |
| Container | Estado con `signal()`/`computed()`, llama a services, traduce errores. |
| Component | Presentación: `input()` / `output()`, sin acceso a datos. |
| Service / Facade | API del módulo. La facade coordina varios services del mismo u otro módulo. |
| Rules | Lógica de negocio pura y testeable (cálculos, validaciones, estados). |
| Repository | Único lugar que usa `injectSupabase()` dentro de un feature (ver [Consultas a Supabase](../consultas-supabase.md)). |

### Ejemplo real: licencias médicas

| Capa | Archivo |
|------|---------|
| Page | `pages/licencias-medicas.page.ts` |
| Container | `features/licencias-medicas/containers/licencias-medicas-container/licencias-medicas-container.ts` |
| Component | `features/licencias-medicas/components/panel-licencia/panel-licencia.component.ts` |
| Facade | `features/licencias-medicas/facade/licencias-medicas-novedades.orquestador.ts` (usa `NovedadesMensualesService` de `nomina-mensual`) |
| Service | `features/licencias-medicas/services/licencias-medicas.service.ts` |
| Rules | `features/licencias-medicas/rules/licencia-medica-novedades.rules.ts`, `licencia-formulario.rules.ts` |
| Repository | `features/licencias-medicas/data-access/licencias-medicas.repository.ts` (RPC `listar_licencias_medicas`, `confirmar_licencia_medica`, …) |

## Shell

`layout/layout-shell.component.ts` envuelve todas las rutas privadas.

```
app-layout-shell
├── app-sidebar          navegación (SHELL_NAV_SECTIONS), ancho 220 px
├── app-header           barra superior, alto 52 px
└── main.erp-shell-main
    ├── franja DEV / PRODUCCIÓN   (según ambiente)
    ├── <app-franja-mes>          (avance del mes, solo dentro de una nómina abierta)
    └── router-outlet
```

| Archivo | Responsabilidad |
|---------|-----------------|
| `shell-navigation.config.ts` | Secciones del menú, ícono y `modulo` de permiso de cada ítem; medidas `SHELL_NAV_WIDTH_PX`, `SHELL_HEADER_HEIGHT_PX`. |
| `shell-nav-ui.service.ts` | Estado del menú móvil (`mobileNavOpen`, `closeNav`). |
| `shell-route-context.config.ts` + `shell-page-context.service.ts` | Título y contexto que cada ruta muestra en el header. |
| `remuneraciones-outlet.component.ts` | `router-outlet` flexible para las rutas hijas de `/remuneraciones`. |

El menú solo lista: Resumen, Empleados, Administrador de nóminas, Liquidaciones, Libro de remuneraciones, Parámetros, Movimientos, Conceptos, Licencias médicas, Reportes y (pie, solo `admin_sistema`) Administrador.
Previred, Haberes y descuentos, Empresas y Preguntor no tienen ítem propio en el menú.

## Servicios globales (`core/`)

| Servicio | Estado que expone | Notas |
|----------|-------------------|-------|
| `AuthService` | `currentUser`, `currentEmail`, `isAuthenticated`, `isReady`, `isPasswordRecovery` | Login con enfriamiento tras 5 fallos (45 s), recuperación de contraseña. |
| `ErpPermisosRemuneracionesService` | `rol`, `permisosModulos`, `permisosNomina`, `esSoloConsulta` | Ver [Flujo de datos y seguridad](flujo-datos.md). |
| `EmpresaActivaService` | `empresa`, `empresaActivaId`, `empresaActivaNombre`, `isLoading`, `motivoSinEmpresa` | Lee `id_empresa` del JWT y carga la fila de `empresa`. |
| `PeriodoActivoService` | `periodoYm` (`'YYYY-MM'`), `etiqueta`, `primerDiaSql` | Período de trabajo compartido; arranca en el mes actual. |
| `UsuarioPreferenciaUiService` | — | Preferencias de UI por usuario (claves en `core/constants/usuario-preferencia-ui.claves.ts`). |
| `DocumentoLiquidacionService` | — | Configuración del documento de liquidación. |
| `AsistentePreguntorService` | — | Llama a la Edge Function del asistente. |

`core/errors/erp-supabase-user-message.ts` traduce errores de Supabase a mensajes para el usuario; lo usan también `main.ts` y los containers.
