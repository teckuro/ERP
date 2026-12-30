# Demo para clientes

Un cliente entra a «Usar demo», llena un formulario y recibe su propia empresa ficticia por 14 días. Por ahora vive en **dev** (`erp-staging`). No existe en producción: las rutas exigen el ambiente `dev`, la función responde 404 fuera de él y el SQL no es una migración.

En producción, «Usar demo» (junto a «Ayuda») lleva a la rama `demo`: una copia exacta de `main` que Vercel publica con las variables de Preview (base de pruebas). Así un cambio a medio probar en `develop` no llega al cliente. La dirección la fija `ERP_DEMO_URL` en Vercel; sin ella se usa la de `scripts/generate-app-config.mjs`.

La copia la actualiza `.github/workflows/actualizar-demo.yml` en cada publicación. Si falla, por ejemplo porque la publicación cambió un workflow, se hacen a mano los mismos pasos. Vercel no publica dos veces un mismo commit, así que `demo` lleva uno propio con los archivos de `main`. Nunca se trabaja en `demo`.

La base sí es compartida con `develop`: una migración aplicada en dev debe seguir funcionando con el código de `main`, o la demo se rompe hasta la siguiente publicación.

## Recorrido

1. `/usar-demo`: nombre, empresa, correo, teléfono opcional y aceptación del uso de sus datos.
2. La función `demo` registra la solicitud y entrega un enlace (`/abrir-demo#<token>`), válido por 3 días para abrirlo la primera vez.
3. «Empezar» crea la empresa con 12 trabajadores, sus saldos de vacaciones y una cuenta para pagar, e inicia la sesión. El mismo enlace sirve para volver hasta el vencimiento.
4. Cada hora se borran las demos vencidas con todo lo suyo. Los documentos subidos quedan sin registro, así que nadie los ve, y la función `demo` los elimina de Storage en su siguiente llamada. Queda la solicitud, para que el mismo correo no pida otra (12 meses).

**Entrega del enlace.** Sin `RESEND_API_KEY` y `ERP_DEMO_REMITENTE`, el enlace se muestra en pantalla: el correo no queda comprobado, y quien escriba el de otra persona puede abrir su demo. Con esos dos secretos en la función, se envía por correo y no hay que cambiar código.

## Límites

Están en `demo_limite()` (`supabase/demo/demo.sql`): 5 solicitudes por IP, 3 por correo y 80 en total cada 24 horas; 50 demos abiertas; 30 trabajadores por empresa y 50 cálculos al día. La IP se guarda cifrada sin vuelta atrás.

La demo no edita parámetros, conceptos ni empresas (son comunes a toda la base) y no usa el asistente.

## Instalar o actualizar (solo dev)

```
psql "$STAGING_DB_URL" -v ON_ERROR_STOP=1 -c "set erp.es_base_demo = 'si'" -f supabase/demo/demo.sql
psql "$STAGING_DB_URL" -f supabase/demo/prueba-demo.sql   # se revierte sola
npx supabase functions deploy demo --project-ref <ref de staging>
```

## Administrar

```sql
select correo, nombre, empresa, telefono, estado, vence_en from demo_solicitud order by creada_en desc;
select demo_borrar(id_solicitud, 'cortada') from demo_solicitud where correo = '…';  -- cortar una
delete from demo_solicitud where correo = '…' and estado <> 'activa';                -- permitirle otra
```

## Límites conocidos

- `persona.rut` es único en toda la base: dos demos no pueden ingresar el mismo RUT.
- Mientras haya demos abiertas, dev tiene más de una empresa. `empresa:verificar` reclamará que las de demo no tienen administrador.
