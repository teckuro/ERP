# Seguridad

Se aplica a todo el repo. Este ERP procesa **datos personales y de remuneraciones** de trabajadores chilenos: RUT, nombre, sueldo, cotizaciones (AFP, salud, AFC), cargas familiares, cuentas de pago y **licencias médicas (dato de salud: sensible)**. Marco legal: Ley 19.628 sobre protección de la vida privada, modificada por la Ley 21.719. Ante la duda, se trata como dato sensible.

## Principios

- **La seguridad vive en el servidor.** El "servidor" de este repo es Postgres (RLS, constraints, RPC) y las Edge Functions de `supabase/functions/`. Guards, `*erpPuedeEscribir` y validaciones de la UI son comodidad, no protección (C-14 de `guias/patrones-codigo.md`).
- **Autorización en cada punto de entrada:** cada tabla nueva con RLS habilitado y políticas; cada RPC y cada Edge Function revisa rol y empresa. Rol y empresa salen solo de `app_metadata` del JWT (SEC-07), nunca de `user_metadata`, del body ni de un parámetro.
- **Validación en servidor:** todo dato que protege la integridad (montos, estados, fechas de período, unicidad) se valida con constraint, `CHECK`, RPC o Edge Function, además de la UI.
- **Fallar cerrado:** si no se puede comprobar un permiso o un dato, se rechaza.

## OWASP Top 10:2025 en este stack

| Riesgo                                     | Qué hacer aquí                                                                                                                                                                                                   |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A01 Broken Access Control                  | RLS en toda tabla con datos de empresa. No usar `.eq('id_empresa', …)` como medida de seguridad (`guias/consultas-supabase.md` §5). Probar con el usuario `consulta` que la escritura devuelve `42501`.          |
| A02 Security Misconfiguration              | CORS de Edge Functions con `_shared/cors.ts` (lista de orígenes, no `*` en producción). Cabeceras de `vercel.json` (CSP, `X-Frame-Options`): no relajarlas sin OK.                                               |
| A03 Software Supply Chain Failures         | No agregar dependencias sin OK del usuario. Antes de proponer una: mantenimiento, licencia y `npm audit`. Imports de Deno con versión fija.                                                                      |
| A04 Cryptographic Failures                 | Solo HTTPS. No inventar cifrado ni hashes propios: Supabase Auth y Postgres. Ningún secreto en el bundle del frontend.                                                                                           |
| A05 Injection                              | Consultas con el builder de supabase-js, sin concatenar texto del usuario en `.or()`, `.filter()` ni `.textSearch()`. SQL dinámico solo con `format('%I', …)` / `%L` o parámetros. Sin `eval` ni `new Function`. |
| A06 Insecure Design                        | Reglas de negocio puras en `rules/` y repetidas en la base cuando protegen datos. Cálculo de nómina solo en el servidor (CALC-SRV-03).                                                                           |
| A07 Authentication Failures                | Solo Supabase Auth. Sin tokens ni sesiones propias. No registrar contraseñas, tokens ni enlaces de recuperación.                                                                                                 |
| A08 Software or Data Integrity Failures    | No confiar en totales, estados ni montos que manda el cliente: se recalculan o verifican en el servidor. Migraciones versionadas en `supabase/migrations/`.                                                      |
| A09 Security Logging and Alerting Failures | Las acciones sobre liquidaciones y nóminas dejan auditoría en la base. Los logs nunca llevan datos personales ni secretos.                                                                                       |
| A10 Mishandling of Exceptional Conditions  | `catch (error: unknown)`. Al usuario, `mensajeErrorSupabaseParaUsuario`; nunca `error.message`, `details`, `hint` ni stack. Un error no deja datos a medio escribir (transacción o RPC).                         |

## Secretos

- Nunca leer, imprimir, copiar ni editar `.env`, `.env.*` reales, llaves, certificados privados, `auth.json`, `.npmrc` ni `*.empresa.json`. Los bloquean `permissions.deny` y `.claude/hooks/proteger-archivos.mjs`. Si una tarea los necesita, pedir al usuario que lo haga.
- Sí se pueden leer las plantillas: `.env.example`, `.env.staging.example`, `public/app-config.example.json`.
- El frontend solo conoce la clave publicable (`anon` / `sb_publishable_`). La `service_role` y `SUPABASE_DB_URL` viven en `.env` local, secretos de GitHub o variables de Vercel. Jamás en `src/`, `public/` ni en un log.
- Al conectar con psql, no imprimir errores sin filtrar: pueden mostrar la URL con contraseña. Usar `npm run db:dev` / `db:prod`, que la ocultan.
- Antes de proponer un commit: `npm run check:secretos`.

## Datos personales

- No escribir datos personales en `console.*`, mensajes de error, nombres de archivo, URLs ni query params. Para depurar, usar ids internos.
- Fixtures y seeds con datos **ficticios** (RUT de prueba válidos, nombres inventados). Si se copian datos de producción a dev, se anonimizan antes (RUT, nombres, sueldos).
- Exportaciones (Previred, LRE, liquidaciones): contienen todo el detalle; no dejarlas en `tmp/`, `test-results/` ni adjuntarlas en respuestas.
- Mostrar solo lo necesario para la tarea: un listado no trae columnas sensibles que la pantalla no usa (consultas con columnas explícitas).
- **Producción:** no guardar, confirmar, emitir ni eliminar. Ver o imprimir una liquidación oficial registra una emisión. psql siempre en `BEGIN READ ONLY; … ROLLBACK;`.

## Dependencias

- Auditoría: `npm audit` (todo) y `npm audit --omit=dev` (lo que llega al navegador). Reportar hallazgos `high`/`critical` con el paquete y la ruta de dependencia; no ejecutar `npm audit fix` sin OK (cambia el lockfile).
- No hay backend PHP en este repo, así que `composer audit` no aplica. Si se agrega, se audita igual.
- Instalar, actualizar o quitar paquetes siempre con OK explícito del usuario.

## Incidentes

Si aparece un secreto en el código, en un commit o en un log: detenerse, no copiarlo a ningún lado, avisar al usuario y recomendar rotarlo. Responsable: el dueño del repositorio (`teckuro`). Canal: reporte privado de GitHub (**Security → Report a vulnerability**), descrito en `.github/SECURITY.md`. Nunca un issue público ni datos personales reales en el reporte.
