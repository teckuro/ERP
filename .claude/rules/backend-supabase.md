---
paths:
  - 'supabase/**'
  - 'src/servidor/**'
  - 'src/app/**/data-access/**'
  - 'scripts/**'
---

# Backend: Postgres (Supabase) y Edge Functions

Este repo no tiene backend PHP/Laravel. El servidor es Postgres con RLS y RPC (`supabase/migrations/`) y Edge Functions en Deno (`supabase/functions/`). El motor de cálculo compartido está en `src/servidor/`. Aquí está la validación y autorización real del sistema.

## Migraciones

- Todo cambio de esquema es una migración nueva en `supabase/migrations/` con nombre `AAAAMMDDHHMMSS_descripcion.sql`. Nunca se edita una migración ya aplicada.
- Palabras clave, tipos y funciones nativas de SQL en MAYÚSCULAS; identificadores en minúsculas.
- Se prueba primero en staging (`npm run db:dev -- <archivo>`). En producción solo con OK explícito del usuario, en el release. **Pedir confirmación antes de aplicar cualquier migración.**
- Después de un cambio de esquema: `npm run types:supabase` para regenerar `database.types.ts` (lee el esquema de staging).

## Autorización (equivalente a Policies/Gates)

- Tabla nueva: `ALTER TABLE … ENABLE ROW LEVEL SECURITY` y políticas explícitas para `SELECT`, `INSERT`, `UPDATE` y `DELETE`, filtradas por la empresa y el rol del JWT (`app_metadata`). Sin políticas `USING (true)` en tablas con datos de empresa.
- Función `SECURITY DEFINER`: con `SET search_path` fijo (patrón del repo), comprobación de rol y empresa **dentro** de la función, y `REVOKE EXECUTE … FROM PUBLIC, anon` + `GRANT` solo a `authenticated`. Si no necesita saltarse RLS, `SECURITY INVOKER`.
- Edge Function: `verify_jwt = true` en `supabase/config.toml`; identificar al llamador con `auth.getUser()` usando su header `Authorization` y leer rol y empresa de `app_metadata` (patrón de `admin-usuarios/index.ts`). La `service_role` se usa solo después de autorizar, y solo sobre la empresa del llamador.

## Validación (equivalente a Form Requests)

- Constraints, `CHECK`, `NOT NULL`, `UNIQUE` y claves foráneas para lo que protege integridad (unicidad de nómina por período, estados válidos, montos no negativos).
- RPC y Edge Functions validan cada campo del body o de los parámetros (tipo, rango, formato de RUT y período) antes de usarlo; lo desconocido se rechaza con 400.
- Los montos y totales se calculan o verifican en el servidor; no se aceptan tal como los manda el cliente (CALC-SRV-03).

## Consultas (equivalente a Eloquent con bindings)

- Desde el frontend: builder de supabase-js, columnas explícitas y sin concatenar texto del usuario en filtros (`guias/consultas-supabase.md`).
- En PL/pgSQL: parámetros; SQL dinámico solo con `format('%I', …)` y `%L` o `EXECUTE … USING`.
- En scripts Node (`scripts/`): consultas parametrizadas (`$1`, `$2`), nunca plantillas de texto con valores.

## Abuso y CORS (equivalente a rate limiting y CSRF)

- Edge Functions costosas o administrativas con `checkRateLimit` de `_shared/rate-limit.ts` (SEC-06), con clave por usuario.
- CORS con `_shared/cors.ts` y `ERP_ALLOWED_ORIGIN`; en producción no queda en `*`. La autenticación va por header `Authorization` (no por cookie), por eso no se usa token CSRF; no cambiar a cookies sin rediseñar eso.

## Respuestas y logs

- Las respuestas devuelven solo lo que la pantalla usa. Nunca `service_role`, hashes, tokens, ni datos de otra empresa.
- Errores al cliente con mensaje genérico y código; el detalle técnico queda en el log del servidor **sin datos personales** (sin RUT, nombres, sueldos ni cuerpos completos de la petición).

## Producción

`npm run db:prod` solo dentro de `BEGIN READ ONLY; … ROLLBACK;`. Los scripts `apply:*`, `seed:*`, `repair:*`, `reparar:*`, `limpiar:*`, `rollback:*` y los deploys de funciones escriben en una base: se ejecutan solo con OK del usuario y nunca contra producción por defecto.
