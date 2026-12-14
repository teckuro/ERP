# Flujo de datos y seguridad

## Lectura típica (container → Supabase)

```mermaid
sequenceDiagram
  participant U as Usuario
  participant C as Container
  participant S as Service
  participant R as Repository
  participant SB as Supabase (PostgREST + RLS)

  U->>C: abre la pantalla
  C->>C: cargando.set(true)
  C->>S: listar(filtros)
  S->>R: listar(filtros)
  R->>SB: .rpc('listar_licencias_medicas', …) / .from(tabla).select(…)
  SB-->>R: { data, error } (filtrado por RLS)
  R->>R: si error → throw; mapRowTo…(fila)
  R-->>S: modelo del dominio
  S-->>C: modelo
  C->>C: datos.set(…); cargando.set(false)
  Note over C: en catch: mensajeErrorSupabaseParaUsuario(err, 'acción')
```

Detalle de cada capa, con código: [Consultas a Supabase](../consultas-supabase.md).

## Estado

No hay librería de estado (NgRx u otra). El estado vive en **signals**:

| Alcance | Dónde | Ejemplos |
|---------|-------|----------|
| Global | Servicios `providedIn: 'root'` en `core/` | `AuthService.currentUser`, `EmpresaActivaService.empresa`, `PeriodoActivoService.periodoYm` |
| Módulo | `facade/` del feature (orquestadores) | `features/empleados/facade/empleado-alta-modal.orquestador.ts`, `features/parametros-generales/facade/parametros-workspace.orquestador.ts` |
| Pantalla | Container | `signal()` / `computed()` locales |

## Sesión y autenticación

```mermaid
flowchart TD
  L[LoginPage] -->|AuthService.login| SA[Supabase Auth]
  SA -->|sesión JWT<br/>storageKey 'angular-erp-auth'| AS[AuthService.sessionState]
  AS --> G{authChildGuard}
  G -- sin sesión --> LOGIN["/login?returnUrl=…"]
  G -- con sesión --> SH[LayoutShellComponent]
```

- `authChildGuard` (`core/auth/auth.guard.ts`) protege todas las rutas hijas del shell.
- Rutas públicas: `/login`, `/recuperar-contrasena`, `/actualizar-contrasena`.
- `AuthService.login` bloquea el formulario 45 s después de 5 intentos fallidos (estado en `sessionStorage`).

## Rol, empresa y permisos

### Origen de los datos

| Dato | Fuente | Código |
|------|--------|--------|
| Rol | `app_metadata.role` (o `rol`) del JWT | `resolverRolRemuneracionesDesdeUser` → `resolverRolRemuneracionesDesdeClaims` |
| Empresa | `app_metadata.id_empresa` del JWT, luego fila de `empresa` | `EmpresaActivaService.resolverIdEmpresaDesdeJwt` / `cargar` |
| Ajustes finos por módulo | RPC `obtener_perfil_acceso_actual` (`perfil_acceso.permisos`, jsonb) | `ErpPermisosRemuneracionesService.asegurarPermisosPerfil` |

Roles lógicos (`core/auth/erp-rol-remuneraciones.models.ts`):
`admin_sistema`, `admin_remuneraciones`, `operador_remuneraciones`, `consulta_remuneraciones`, `sin_sesion`.

Módulos de permiso (`core/auth/erp-permisos-modulos.rules.ts`):
`empleados`, `nominas`, `liquidaciones`, `parametros`, `conceptos`, `movimientos`, `licencias`, `empresas`, `reportes`, `administracion`. Cada uno tiene `{ ver, editar }`.

```mermaid
flowchart LR
  JWT[app_metadata.role] --> ROL[rol]
  ROL --> DEF[permisosPorDefectoDesdeRol]
  RPC[obtener_perfil_acceso_actual] --> FINOS[permisosFinosState]
  DEF --> COMB[combinarPermisosPerfil]
  FINOS --> COMB
  COMB --> PM[permisosModulos]
  PM --> GUARD[crearModuloPermisoGuard]
  PM --> DIR["*erpPuedeEscribir"]
```

Si la RPC falla o el usuario no tiene perfil, se usan los permisos por defecto del rol (fallback silencioso).

### Tres capas de control

| Capa | Mecanismo | Archivo |
|------|-----------|---------|
| Ruta | `crearModuloPermisoGuard(modulo, 'ver' \| 'editar')`, `adminSistemaGuard`; sin permiso redirige a `/?acceso=denegado` | `core/auth/remuneraciones-permisos.guard.ts`, `core/auth/admin-sistema.guard.ts` |
| Interfaz | `*erpPuedeEscribir="'<modulo>'"` oculta acciones de escritura; franja "Modo consulta" en el shell | `core/auth/puede-escribir.directive.ts`, `layout/layout-shell.component.ts` |
| Base de datos | RLS de lectura/escritura por módulo y empresa (SEC-07, SEC-08) | `supabase/migrations/20261117120000_sec07_…sql`, `20261117130000_sec08_…sql` |

Las dos primeras capas son de experiencia de usuario. **La que protege los datos es RLS.**

```html
<!-- Uso real de la directiva -->
<button *erpPuedeEscribir="'nominas'" (click)="calcular()">Calcular</button>
```

## Edge Functions

| Función | Uso | Autenticación |
|---------|-----|---------------|
| `admin-usuarios` | Listar, crear, asignar perfil, desactivar y reactivar usuarios de la misma empresa (Admin API) | JWT con rol admin del sistema en `app_metadata.role` |
| `super-service` | Asistente preguntor (`{ pregunta }`); límite persistido de 10 consultas por minuto y usuario (ASIS-01) | JWT del usuario y permiso «asistente» |
| `erp-asistente-preguntor` | Fuente del asistente; su README indica que se despliega como `super-service` (los dos `index.ts` son idénticos) | — |
| `licencia-medica-inbound` | Webhook de correos reenviados con licencias médicas | Secreto `x-lm-webhook-secret` (`--no-verify-jwt`) |
| `_shared/` | `cors.ts`, `origenes.ts`, `rate-limit.ts` | — |

Las Edge Functions rechazan `localhost` por CORS: no se pueden probar en local.

## Backend en cifras

| Elemento | Cantidad | Fuente |
|----------|----------|--------|
| Tablas tipadas | 104 | `core/models/database.types.ts` |
| Funciones RPC tipadas | 116 | `core/models/database.types.ts` |
| Migraciones | 70 | `supabase/migrations/` |
| Edge Functions | 4 (+ `_shared`) | `supabase/functions/` |

## Observaciones (sin cambios aplicados)

| # | Observación |
|---|------------|
| F-1 | `EmpresaActivaService.resolverIdEmpresaDesdeJwt` usa `user_metadata.id_empresa` como respaldo si falta en `app_metadata`. `AGENTS.md` (SEC-07) indica leer la empresa solo de `app_metadata`. |
| F-2 | `resolverRolRemuneracionesDesdeClaims` también lee `user_metadata.role`, pero solo puede **restringir** a `consulta_remuneraciones`, nunca elevar. |
| F-3 | `/empleados/nuevo` exige permiso `editar`. `/empresas/nueva` ya no existe: redirige al listado. |
| F-4 | Fuera de los repositorios y de `core/`, dos services usan el cliente directo: `features/nomina-mensual/services/nomina-periodo.service.ts` y `proceso-mensual.service.ts`. |
