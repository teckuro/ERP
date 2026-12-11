---
paths:
  - 'src/**/*.ts'
  - 'src/**/*.html'
  - 'src/**/*.css'
  - 'src/**/*.scss'
---

# Angular 21 (frontend)

Angular 21.2 standalone, TypeScript 5.9 con `strict` y `strictTemplates`. La referencia completa es `guias/patrones-codigo.md` (reglas C-1 a C-19) y `guias/consultas-supabase.md`; aquí va lo que más se olvida y lo de seguridad.

## Componentes y estado

- Standalone siempre (no hay NgModules). `ChangeDetectionStrategy.OnPush`, `inject()`, `input()` / `output()`, `@if` / `@for` con `track` por id (C-5, C-18).
- Estado con `signal()`, derivados con `computed()`; `effect()` solo para efectos externos (C-6). No llamar métodos que calculan desde la plantilla (C-7).
- Observables: `toSignal()` o `takeUntilDestroyed()`; nada de `subscribe()` suelto (C-16).
- Capas en un solo sentido: container → service → repository. Solo los repositorios usan `injectSupabase()` (C-1, C-2). Lógica de negocio pura en `rules/`, con spec (C-3).
- Formularios reactivos tipados y validadores `ValidatorFn` apoyados en `rules/` (C-15).
- Rutas nuevas con `loadComponent` / `loadChildren`; lo pesado con `@defer` (C-17).

## Tipado estricto

- Sin `any`, ni explícito ni implícito (C-10). Filas con `Tables<'x'>` de `core/models/database.types.ts`; errores capturados como `unknown`.
- Sin `// @ts-ignore`, `@ts-expect-error` para callar errores, `as unknown as X` ni `!` para forzar un null. Si el tipo no calza, se arregla el tipo o se valida el dato.
- Estados de la base como unión de literales, traducidos a texto en un presenter (C-9).

## Seguridad en el navegador

- **Prohibido** `bypassSecurityTrustHtml`, `bypassSecurityTrustUrl`, `bypassSecurityTrustResourceUrl`, `bypassSecurityTrustScript` y `bypassSecurityTrustStyle`.
- Sin `[innerHTML]` con datos que no sean constantes del código. Si es inevitable, pasar por `DomSanitizer.sanitize(SecurityContext.HTML, …)`. Manipulación directa del DOM solo con texto escapado (patrón `escapeHtml` de `config/render-config-error-screen.ts`).
- Sin `eval`, `new Function`, `setTimeout` con string, ni URLs `javascript:`. `window.open` con `noopener,noreferrer`.
- **Almacenamiento:** la sesión de Supabase vive en `localStorage` (`storageKey: 'angular-erp-auth'`, `core/services/supabase.service.ts`) porque supabase-js la necesita en una SPA; cambiarla es una decisión aparte. No guardar **ningún otro** token, dato personal ni dato de remuneraciones en `localStorage`, `sessionStorage` ni IndexedDB. Solo banderas y preferencias de UI (patrón de `core/auth/auth.service.ts`).
- Al cambiar de usuario se limpia el estado en memoria (`core/auth/limpiar-al-cambiar-usuario.ts`): todo servicio con caché de datos se engancha ahí.
- Errores al usuario solo con `mensajeErrorSupabaseParaUsuario(err, 'acción')`; nunca `err.message` crudo.

## Autenticación, permisos y errores HTTP

- Hoy el acceso a datos es solo con supabase-js: el cliente agrega el JWT y renueva la sesión. No se arma `Authorization` a mano.
- Si se introduce `HttpClient`, se registra con `provideHttpClient(withInterceptors([...]))` en `app.config.ts`, con interceptores funcionales (`HttpInterceptorFn`) para el token y la traducción de errores. No se repite esa lógica en cada llamada.
- Rutas protegidas con los guards de `core/auth/` (`auth.guard.ts`, `remuneraciones-permisos.guard.ts`, `admin-sistema.guard.ts`). Botones de escritura con `*erpPuedeEscribir="'<modulo>'"`. Ninguno reemplaza a RLS.

## Al terminar

`npm run typecheck` y `npx ng test --watch=false --include='**/<modulo>/**/*.spec.ts'`. Los archivos de más de 1000 líneas (ver `AGENTS.md`) se leen por rangos.
